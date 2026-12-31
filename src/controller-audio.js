import { venuePreferences } from "@pbnetwork/controller-audio";
export const VOICE_ASSETS = Object.freeze({
  "30 seconds": "audio/break-time-0030.mp3",
  "20 seconds": "audio/break-time-0020.mp3",
  "10 seconds": "audio/break-time-0010.mp3",
  "team timeout": "audio/voice-timeout.mp3",
  base: "audio/voice-base.mp3",
  "point approved": "audio/voice-point-approved.mp3",
  "point reversed": "audio/voice-point-reversed.mp3",
  "game stopped": "audio/voice-game-stopped.mp3"
});

export const isAudioCancellation = (error) => ["CANCELLED", "INTERRUPTED", "canceled", "interrupted"].includes(error?.code || error?.error);
const failure = (message, code = "PLAYBACK_ERROR") => Object.assign(new Error(message), { code });
const voiceKey = (text) => String(text).trim().replace(/[.!]+$/, "").toLowerCase();

// Retain one media element per channel. Unlocking or changing a countdown sound
// must never pause a newer voice or prevent a horn's completion from settling.
function createMediaChannel({ createAudio, setTimer, clearTimer }) {
  let player;
  let active;
  let revision = 0;
  let unlocked = false;
  function getPlayer(asset) {
    if (!player) {
      player = createAudio();
      player.preload = "auto";
      player.setAttribute("playsinline", "");
    }
    const path = `./${asset}`;
    if (player.getAttribute("src") !== path) {
      player.src = path;
      player.load();
    }
    return player;
  }
  function stop() {
    revision += 1;
    const previous = active;
    active = null;
    if (previous) {
      clearTimer(previous.timer);
      previous.reject(failure("Audio cancelled", "CANCELLED"));
    }
    if (player) {
      player.onended = null;
      player.onerror = null;
      player.pause();
    }
  }
  function unlock(asset) {
    if (unlocked || active) return Promise.resolve();
    const token = revision;
    try {
      const audio = getPlayer(asset);
      audio.volume = 0;
      return Promise.resolve(audio.play()).then(() => {
        unlocked = true;
        if (token !== revision) return;
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1;
      }, () => { if (token === revision) audio.volume = 1; });
    } catch { return Promise.resolve(); }
  }
  function play(asset, timeoutMs) {
    stop();
    return new Promise((resolve, reject) => {
      let audio;
      const job = { resolve, reject, timer: null };
      active = job;
      const finish = (error) => {
        if (active !== job) return;
        active = null;
        clearTimer(job.timer);
        audio.onended = null;
        audio.onerror = null;
        if (error) audio.pause();
        if (error) reject(error); else resolve();
      };
      try {
        audio = getPlayer(asset);
        audio.currentTime = 0;
        audio.volume = venuePreferences().announcement;
        audio.onended = () => finish();
        audio.onerror = () => finish(failure(`Could not load ${asset}`));
        job.timer = setTimer(() => finish(failure(`Playback timed out: ${asset}`, "PLAYBACK_TIMEOUT")), timeoutMs);
        Promise.resolve(audio.play()).then(() => { unlocked = true; }, finish);
      } catch (error) {
        active = null;
        clearTimer(job.timer);
        reject(error);
      }
    });
  }
  return { play, stop, unlock, busy: () => Boolean(active) };
}

// Recorded PA cues share the music output so a timeout never takes audio focus
// from the song. Each channel cancels only its own pending or playing source.
function createBufferChannel(getContext, loadBuffer, fallback, setTimer, clearTimer) {
  let active = null;
  function stop() {
    if (active) active.finish(failure("Audio cancelled", "CANCELLED"));
    fallback.stop();
  }
  function play(asset, timeoutMs) {
    stop();
    const context = getContext();
    if (!context) return fallback.play(asset, timeoutMs);
    return new Promise((resolve, reject) => {
      const job = {source:null, gain:null, timer:null, finish(error) {
        if (active !== job) return;
        active = null;
        clearTimer(job.timer);
        if (job.source) {
          job.source.onended = null;
          if (error) job.source.stop();
          job.source.disconnect();
          job.gain.disconnect();
        }
        if (error) reject(error); else resolve();
      }};
      active = job;
      job.timer = setTimer(() => job.finish(failure("PA cue timed out", "PLAYBACK_TIMEOUT")), timeoutMs);
      loadBuffer(context, asset).then(buffer => {
        if (job !== active) return;
        job.gain = context.createGain();
        job.gain.gain.value = venuePreferences().announcement;
        job.source = context.createBufferSource();
        job.source.buffer = buffer;
        job.source.connect(job.gain);
        job.gain.connect(context.destination);
        job.source.onended = () => job.finish();
        job.source.start();
      }).catch(error => job.finish(error));
    });
  }
  function unlock(asset) {
    const context = getContext();
    return context ? loadBuffer(context, asset).then(() => {}, () => {}) : fallback.unlock(asset);
  }
  return {play, stop, unlock, busy: () => Boolean(active) || fallback.busy()};
}

export function createControllerAudio({
  native = null,
  createAudio = () => new Audio(),
  getContext,
  speech = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
  onError = () => {}
} = {}) {
  const decodedCues = new Map();
  const buffers = new Map();
  function loadBuffer(context, asset) {
    if (!buffers.has(asset)) {
      const pending = fetch('./' + asset).then(response => {
        if (!response.ok) throw failure('Could not load ' + asset);
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
        decodedCues.set(asset,buffer);
        return buffer;
      }).catch(error => {
        buffers.delete(asset);
        throw error;
      });
      buffers.set(asset, pending);
    }
    return buffers.get(asset);
  }
  function channel() {
    if (native) return null;
    const media = createMediaChannel({ createAudio, setTimer, clearTimer });
    return getContext ? createBufferChannel(getContext, loadBuffer, media, setTimer, clearTimer) : media;
  }
  const voice = channel(), cue = channel(), test = channel();
  // Render ticks can stall while persisting a match. Queue the final nine
  // beeps against the same deadline, independently of speech and the horn.
  let countdown, countdownRetrying = false;
  function cancelCountdown() {
    if (!countdown) return;
    for (const node of countdown.nodes) {
      node.onended = null;
      try { node.stop(); } catch {}
      node.disconnect();
    }
    countdown.output.disconnect();
    countdown = null;
  }
  function scheduleCountdown(ms, name, last) {
    const asset = 'audio/' + name + '.mp3';
    if (native || !getContext || ms <= 0 || ms > 12000) { cancelCountdown(); return false; }
    const context = getContext();
    if (!context || context.state !== 'running') { cancelCountdown(); return false; }
    const buffer = decodedCues.get(asset);
    if (!buffer) {
      cancelCountdown();
      if (!buffers.has(asset) && ms > 10000 && !countdownRetrying) {
        countdownRetrying = true;
        void loadBuffer(context,asset).catch(()=>{}).finally(()=>{countdownRetrying=false;});
      }
      return false;
    }
    const now = context.currentTime, end = now + ms / 1000;
    if (countdown?.asset === asset && Math.abs(end - countdown.end) < .08) {
      if (now >= countdown.readVolumeAt) {
        countdown.output.gain.value = venuePreferences().announcement;
        countdown.readVolumeAt = now + .25;
      }
      return true;
    }
    cancelCountdown();
    try {
      const output = context.createGain(), nodes = new Set();
      countdown = {asset,end,output,nodes,readVolumeAt:now+.25};
      output.gain.value = venuePreferences().announcement;
      output.connect(context.destination);
      for (let second = Math.min(9, Math.ceil(ms / 1000)); second > 0; --second) {
        if (second === last) continue;
        if (end - second < now - .15) { cancelCountdown(); return false; }
        const node = context.createBufferSource();
        nodes.add(node);
        node.buffer = buffer;
        node.connect(output);
        node.onended = () => { nodes.delete(node); node.disconnect(); };
        node.start(Math.max(now, end - second));
      }
      return true;
    } catch { cancelCountdown(); return false; }
  }
  let utteranceJob = null;
  let queue = [];
  let active = null;
  let stopCount = 0;

  function report(error, label) {
    if (!isAudioCancellation(error)) onError(error, label);
  }
  function stopWebSpeech() {
    const previous = utteranceJob;
    utteranceJob = null;
    if (previous) {
      clearTimer(previous.timer);
      previous.utterance.onend = null;
      previous.utterance.onerror = null;
      previous.reject(failure("Speech cancelled", "CANCELLED"));
      speech?.cancel();
    }
  }
  function webSpeak(text) {
    return new Promise((resolve, reject) => {
      if (!speech || !Utterance) return reject(failure("Speech is not supported on this device", "UNAVAILABLE"));
      // Retain the utterance until completion; mobile speech engines may otherwise
      // release it while speaking. Asynchronous errors are surfaced to the app.
      const utterance = new Utterance(text);
      const job = { utterance, reject, timer: null };
      utteranceJob = job;
      const finish = (error) => {
        if (utteranceJob !== job) return;
        utteranceJob = null;
        clearTimer(job.timer);
        utterance.onend = null;
        utterance.onerror = null;
        if (error?.code === "PLAYBACK_TIMEOUT") speech.cancel();
        if (error) reject(error); else resolve();
      };
      utterance.lang = "en-US";
      const voices = (speech.getVoices?.() || []).filter(v => /^en[-_]US$/i.test(v.lang));
      const female = voices.find(v => /\bSamantha\b/i.test(v.name)) ||
        voices.find(v => /\b(Ava|Allison|Susan|Joelle|Zira|Aria|Jenny|Female)\b/i.test(v.name));
      if (female) utterance.voice = female;
      utterance.rate = .86;
      utterance.volume = venuePreferences().announcement;
      utterance.onend = () => finish();
      utterance.onerror = (event) => finish(failure("Voice announcement failed", event.error || "SPEECH_ERROR"));
      job.timer = setTimer(() => finish(failure("Voice announcement timed out", "PLAYBACK_TIMEOUT")), Math.max(8000, text.length * 150));
      try {
        if (speech.paused) speech.resume();
        speech.speak(utterance);
      } catch (error) { finish(error); }
    });
  }
  function synthesize(text) {
    return native ? native.speak({ text, rate: .86, volume: 1 }) : webSpeak(text);
  }
  function announce(job) {
    const text = job.text;
    const asset = VOICE_ASSETS[voiceKey(text)];
    if (!asset) return synthesize(text);
    // Keep the voice call independent of the 9-to-1 cue channel.
    if (/^(10|20|30) seconds$/.test(voiceKey(text))) {
      return synthesize(text).catch(error => {
        if (active !== job || isAudioCancellation(error)) throw error;
        return native ? native.play({ asset, channel: "voice", volume: 1 }) : voice.play(asset, 8000);
      });
    }
    const playback = native ? native.play({ asset, channel: "voice", volume: 1 }) : voice.play(asset, 8000);
    return Promise.resolve(playback).catch(error => {
      if (active !== job || isAudioCancellation(error)) throw error;
      return synthesize(text);
    });
  }
  function pump() {
    if (active || stopCount || !queue.length) return;
    const job = queue.shift();
    active = job;
    let label = `“${job.text}” announcement`;
    const finish = (error) => {
      if (active !== job) return;
      active = null;
      job.resolve(!error);
      if (error) report(error, label);
      pump();
    };
    try { Promise.resolve(announce(job)).then(async () => {
      for (let tick = 0; tick < job.beeps; tick += 1) {
        if (active !== job || stopCount) return;
        label = `Beep after “${job.text}”`;
        const asset = "audio/field-reference-beep.mp3";
        await (native ? native.play({ asset, channel: "voice", volume: 1 }) : voice.play(asset, 1800));
        if (tick + 1 < job.beeps && active === job) await new Promise(resolve => setTimer(resolve, 100));
      }
      finish();
    }, finish).catch(finish); }
    catch (error) { finish(error); }
  }
  function clearAnnouncements(allChannels = false) {
    const previous = active;
    active = null;
    previous?.resolve(false);
    queue.splice(0).forEach(job => job.resolve(false));
    stopCount += 1;
    const done = () => { stopCount -= 1; pump(); };
    try {
      const stopping = native
        ? (allChannels ? native.stop() : native.stopSpeech())
        : (() => { voice.stop(); stopWebSpeech(); if (allChannels) cue.stop(); })();
      // Web calls remain synchronous inside the user's tap, preserving activation.
      if (stopping?.then) return stopping.then(done, error => { report(error, "Stopping PA audio"); done(); });
      done();
    } catch (error) { report(error, "Stopping PA audio"); done(); }
    return Promise.resolve();
  }
  function say(text, { interrupt = true, beeps = 0 } = {}) {
    test?.stop();
    const message = String(text || "").trim();
    if (!message) return Promise.resolve(false);
    return new Promise(resolve => {
      if (interrupt) clearAnnouncements();
      queue.push({ text: message, beeps: Math.min(3, Math.max(0, Math.floor(beeps))), resolve });
      pump();
    });
  }
  return {
    say,
    scheduleCountdown, cancelCountdown,
    stop: () => { cancelCountdown(); test?.stop(); return clearAnnouncements(true); },
    stopSpeech: () => clearAnnouncements(),
    prepare: (countdownName = "field-reference-beep") => {
      if (native) return native.prepare().catch(error => report(error, "PA audio setup"));
      const context = getContext?.();
      if (context) {
        // Fetch and decode short official cues before the clock needs them.
        // A failed preload is evicted by loadBuffer and retried on playback.
        const assets = new Set([...Object.values(VOICE_ASSETS), "audio/field-reference-beep.mp3", `audio/${countdownName}.mp3`]);
        return Promise.allSettled([...assets].map(asset => loadBuffer(context, asset)));
      }
      return Promise.all([voice.unlock(VOICE_ASSETS.base), cue.unlock(`audio/${countdownName}.mp3`)]);
    },
    testBuzzer: async () => {
      if (!test || active || cue.busy()) throw new Error("Wait for the official announcement to finish.");
      try { await test.play("audio/field-reference-beep.mp3", 1800); }
      catch (error) { if (!isAudioCancellation(error)) throw error; }
    },
    playCue: (name) => {
      test?.stop();
      return native
      ? native.play({ asset: `audio/${name}.mp3`, channel: "cue", volume: 1 })
      : cue.play(`audio/${name}.mp3`, name === "game-start-horn" ? 4500 : 1800);
    }
  };
}
