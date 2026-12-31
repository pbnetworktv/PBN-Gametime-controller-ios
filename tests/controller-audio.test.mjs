import assert from "node:assert/strict";
import test from "node:test";
import { createControllerAudio } from "../src/controller-audio.js";

const settle = () => new Promise(resolve => setImmediate(resolve));
const error = (code) => Object.assign(new Error(code), { code });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function nativeHarness() {
  const calls = [];
  const pending = new Map();
  function cancel(channel) {
    const job = pending.get(channel);
    pending.delete(channel);
    job?.reject(error("CANCELLED"));
  }
  function begin(method, options, channel) {
    cancel(channel);
    const job = { ...deferred(), method, options };
    pending.set(channel, job);
    calls.push(job);
    return job.promise;
  }
  const native = {
    prepare: async () => { calls.push({ method: "prepare" }); },
    speak: options => begin("speak", options, "speech"),
    play: options => begin("play", options, options.channel),
    stopSpeech: async () => { calls.push({ method: "stopSpeech" }); cancel("speech"); cancel("voice"); },
    stop: async () => { calls.push({ method: "stop" }); for (const channel of ["speech", "voice", "cue"]) cancel(channel); }
  };
  function finish(channel, failure) {
    const job = pending.get(channel);
    assert.ok(job, `Expected a pending ${channel} operation`);
    pending.delete(channel);
    if (failure) job.reject(failure); else job.resolve();
  }
  return { native, calls, pending, finish };
}
function webHarness({ delayedPlay = false } = {}) {
  const players = [];
  const timers = new Map();
  const spoken = [];
  let nextTimer = 0;
  let currentUtterance = null;
  const speech = {
    getVoices: () => [{name:"Alex",lang:"en-US"},{name:"Samantha",lang:"en-US"}],
    paused: false, cancellations: 0,
    speak(utterance) { spoken.push(utterance); currentUtterance = utterance; },
    cancel() { this.cancellations += 1; currentUtterance = null; },
    resume() { this.paused = false; }
  };
  const options = {
    createAudio: () => {
      const attributes = {};
      const player = {
        volume: 1, currentTime: 0, pauses: 0, plays: [],
        setAttribute(name, value) { attributes[name] = value; },
        getAttribute(name) { return attributes[name] ?? null; },
        set src(value) { attributes.src = value; },
        get src() { return attributes.src; },
        load() {},
        pause() { this.pauses += 1; },
        play() {
          const job = { ...deferred(), src: this.src, volume: this.volume };
          this.plays.push(job);
          if (!delayedPlay) job.resolve();
          return job.promise;
        },
        end() { this.onended?.({ type: "ended" }); },
        fail() { this.onerror?.({ type: "error" }); }
      };
      players.push(player);
      return player;
    },
    speech,
    Utterance: class { constructor(text) { this.text = text; } },
    setTimer(fn, ms) { const id = ++nextTimer; timers.set(id, { fn, ms }); return id; },
    clearTimer(id) { timers.delete(id); }
  };
  function endSpeech(failure) {
    const current = currentUtterance;
    assert.ok(current, "Expected a pending web utterance");
    currentUtterance = null;
    if (failure) current.onerror?.({ error: failure }); else current.onend?.();
  }
  function fireTimer() {
    const [id, timer] = timers.entries().next().value;
    timers.delete(id);
    timer.fn();
  }
  return { options, players, timers, spoken, speech, endSpeech, fireTimer };
}

test("all native calls use the same speech queue and wait for completion", async () => {
  const h = nativeHarness();
  const audio = createControllerAudio({ native: h.native, createAudio: () => { throw new Error("Native playback must not use HTML audio"); } });
  await audio.prepare();
  const announcements = ["Base","Point approved","Point reversed","No points","Game started","Game stopped","Towel","Team timeout","2 minutes 15 seconds"];
  const results = announcements.map((text, index) => audio.say(text, { interrupt: index === 0 }));
  await settle();
  assert.equal(h.calls.filter(call => call.method === "play" || call.method === "speak").length, 1);
  for (const [index, text] of announcements.entries()) {
    const channel = "speech";
    const job = h.pending.get(channel);
    assert.ok(job, `${text} has not started`);
    assert.deepEqual(job.options, { text, rate: .86, volume: 1 });
    let finished = false;
    void results[index].then(() => { finished = true; });
    await settle();
    assert.equal(finished, false, "Starting playback is not completion");
    h.finish(channel);
    assert.equal(await results[index], true);
    await settle();
  }
  assert.equal(h.calls.filter(call => call.method === "play").length, 0);
  assert.equal(h.calls.filter(call => call.method === "speak").length, announcements.length);
  assert.equal(h.pending.size, 0);
});

test("interrupting an announcement discards stale queued work without speaking the stale result", async () => {
  const h = nativeHarness();
  const failures = [];
  const audio = createControllerAudio({ native: h.native, onError: failure => failures.push(failure) });
  const first = audio.say("Base");
  const stale = audio.say("Point approved", { interrupt: false });
  await settle();
  const replacement = audio.say("Point reversed");
  assert.deepEqual(await Promise.all([first, stale]), [false, false]);
  await settle();
  assert.equal(h.pending.get("speech").options.text, "Point reversed");
  assert.equal(h.calls.filter(call => call.method === "speak").length, 2);
  h.finish("speech");
  assert.equal(await replacement, true);
  assert.deepEqual(failures, []);
});

test("cue playback stays independent of voices and is cancelled only by a full stop", async () => {
  const h = nativeHarness();
  const audio = createControllerAudio({ native: h.native });
  const decision = audio.say("Point approved");
  await settle();
  const horn = audio.playCue("game-start-horn");
  const cancelledHorn = assert.rejects(horn, { code: "CANCELLED" });
  assert.equal(h.pending.get("cue").options.asset, "audio/game-start-horn.mp3");
  assert.ok(h.pending.has("speech"), "The horn must not cut off the point result");
  await audio.stopSpeech();
  assert.equal(await decision, false);
  assert.ok(h.pending.has("cue"), "Flushing obsolete voice must leave the horn playing");
  await audio.stop();
  await cancelledHorn;
  assert.equal(h.pending.size, 0);
});

test("a failed voice still allows the post-call signal and never replays a different voice", async () => {
  const h = nativeHarness(), failures = [];
  const audio = createControllerAudio({native:h.native,onError:error=>failures.push(error.code)});
  const call = audio.say("Base",{beeps:1});
  await settle();
  h.finish("speech",error("FEMALE_VOICE_UNAVAILABLE"));
  await settle();
  assert.equal(h.pending.get("voice").options.asset,"audio/field-reference-beep.mp3");
  h.finish("voice");
  assert.equal(await call,false);
  assert.deepEqual(failures,["FEMALE_VOICE_UNAVAILABLE"]);
  const stopped = audio.say("Game stopped",{beeps:1});
  await settle(); h.finish("speech",error("INTERRUPTED"));
  assert.equal(await stopped,false);
  assert.equal(h.pending.size,0);
  assert.equal(failures.length,1);
});

test("browser uses the countdown voice for every call", async () => {
  const h=webHarness(), audio=createControllerAudio(h.options);
  const cues=["Base","Point approved","Point reversed","No points","Game started","Game stopped","Towel","Team timeout","1 minute 20 seconds","10 seconds"];
  const results=cues.map(text=>audio.say(text,{interrupt:false}));
  for(const text of cues){
    assert.equal(h.spoken.at(-1).text,text);
    assert.equal(h.spoken.at(-1).voice.name,"Samantha");
    h.endSpeech();await settle();
  }
  assert.ok((await Promise.all(results)).every(Boolean));
  assert.equal(h.timers.size,0);
});

test("web speech errors report failure and allow the following announcement to finish", async () => {
  const h = webHarness();
  const failures = [];
  const audio = createControllerAudio({ ...h.options, onError: failure => failures.push(failure) });
  const first = audio.say("No points");
  const second = audio.say("Game started", { interrupt: false });
  h.endSpeech("not-allowed");
  assert.equal(await first, false);
  await settle();
  assert.equal(failures.length, 1);
  assert.equal(failures[0].code, "not-allowed");
  assert.equal(h.spoken[1].text, "Game started");
  h.endSpeech();
  assert.equal(await second, true);
});

test("late muted unlock completion cannot pause a newer web announcement", async () => {
  const h = webHarness({ delayedPlay: true });
  const audio = createControllerAudio(h.options);
  const preparing = audio.prepare();
  const voice = h.players[0];
  const cue = h.players[1];
  const result = audio.say("Base",{beeps:1});
  h.endSpeech(); await settle();
  const pausesAfterStart = voice.pauses;
  voice.plays[0].resolve();
  cue.plays[0].resolve();
  await preparing;
  assert.equal(voice.pauses, pausesAfterStart);
  assert.equal(voice.volume, 1);
  voice.plays[1].resolve();
  voice.end();
  assert.equal(await result, true);
});

test("a timed-out web utterance is cancelled before the next message starts", async () => {
  const h = webHarness();
  const failures = [];
  const audio = createControllerAudio({ ...h.options, onError: failure => failures.push(failure) });
  const first = audio.say("No points");
  const stale = h.spoken[0];
  const cancellationsBeforeTimeout = h.speech.cancellations;
  const second = audio.say("Game started", { interrupt: false });
  h.fireTimer();
  assert.equal(await first, false);
  await settle();
  assert.equal(h.speech.cancellations, cancellationsBeforeTimeout + 1);
  assert.equal(stale.onend, null);
  assert.equal(failures[0].code, "PLAYBACK_TIMEOUT");
  h.endSpeech();
  assert.equal(await second, true);
});

test('three announcement beeps finish before the next voice and cancellation stops remaining ticks', async () => {
  const h = nativeHarness(), delays = [];
  const audio = createControllerAudio({ native: h.native, setTimer: fn => { delays.push(fn); return delays.length; } });
  const result = audio.say('Base', { beeps: 3 });
  const next = audio.say('Point reversed', { interrupt: false });
  await settle(); h.finish('speech'); await settle();
  for (let i = 0; i < 3; i++) {
    assert.equal(h.pending.get('voice').options.asset, 'audio/field-reference-beep.mp3');
    h.finish('voice'); await settle();
    if (i < 2) { delays.shift()(); await settle(); }
  }
  assert.equal(await result, true);
  assert.equal(h.pending.get('speech').options.text, 'Point reversed');
  h.finish('speech'); assert.equal(await next, true);
  const cancelled = audio.say('Game stopped', { beeps: 3 });
  await settle(); h.finish('speech'); await settle(); h.finish('voice'); await settle();
  await audio.stopSpeech(); delays.shift()(); await settle();
  assert.equal(await cancelled, false); assert.equal(h.pending.size, 0);
});

test('native countdown uses speech and never replays a cancelled call',async()=>{
  const h=nativeHarness(), audio=createControllerAudio({native:h.native});
  for (const seconds of [30,20,10]) {
    const result=audio.say(seconds+' seconds',{interrupt:false});
    assert.equal(h.pending.get('speech').options.text,seconds+' seconds');
    assert.equal(h.pending.has('voice'),false);
    h.finish('speech');assert.equal(await result,true);
  }
  const result=audio.say('10 seconds',{interrupt:false});
  await audio.stop();assert.equal(await result,false);
  assert.equal(h.calls.filter(c=>c.method==='play').length,0);
});
test('browser countdown selects Samantha and leaves the buzzer independent',async()=>{
  const h=webHarness();
  h.options.speech.getVoices=()=>[{lang:'en-US',name:'Alex'},{lang:'en-US',name:'Samantha'}];
  const audio=createControllerAudio(h.options);
  const result=audio.say('10 seconds',{interrupt:false});
  assert.equal(h.spoken[0].voice.name,'Samantha');
  const beep=audio.playCue('field-reference-beep');
  h.players.at(-1).end();await beep;
  h.endSpeech();assert.equal(await result,true);
});

test('PA failures identify the missed voice or the following beep and ignore intentional stops', async () => {
  const h = nativeHarness(), issues = [];
  const audio = createControllerAudio({native:h.native, onError:(error, label) => issues.push([label,error.code])});
  const speech = audio.say('Game started');
  await settle(); h.finish('speech', error('AUDIO_SESSION_ERROR'));
  assert.equal(await speech, false);
  const timeout = audio.say('Team timeout', {beeps:3});
  await settle(); h.finish('speech'); await settle();
  h.finish('voice', error('PLAYBACK_TIMEOUT'));
  assert.equal(await timeout, false);
  const obsolete = audio.say('Base');
  await audio.stop(); assert.equal(await obsolete,false);
  assert.deepEqual(issues, [['“Game started” announcement','AUDIO_SESSION_ERROR'],['Beep after “Team timeout”','PLAYBACK_TIMEOUT']]);
});

test("a missing female voice is reported, and later installed voices work without a reload", async () => {
  const h=webHarness(), errors=[];
  const voices=[{lang:"en-US",name:"Alex"}];
  h.speech.getVoices=()=>voices;
  const audio=createControllerAudio({...h.options,onError:e=>errors.push(e.code)});
  assert.equal(await audio.say("10 seconds"),false);
  assert.deepEqual(errors,["FEMALE_VOICE_UNAVAILABLE"]);
  assert.equal(h.spoken.length,0);
  voices.push({lang:"en-AU",name:"Karen"});
  const call=audio.say("Base");
  assert.equal(h.spoken[0].voice.name,"Karen");
  h.endSpeech();assert.equal(await call,true);
});
