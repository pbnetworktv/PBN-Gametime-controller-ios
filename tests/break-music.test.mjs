import test from 'node:test';
import assert from 'node:assert/strict';
import {createBreakMusic} from '../src/break-music.js';

test('winner clips yield to the field rotation and clock edits preserve the current song', async () => {
  const previous = {Audio:globalThis.Audio, window:globalThis.window, document:globalThis.document};
  let media, plays = [], loads = 0;
  globalThis.window = {};
  globalThis.document = new EventTarget();
  globalThis.Audio = class {
    constructor() { media = this; }
    canPlayType() { return 'probably'; }
    play() { plays.push(this.src); this.onplaying?.(); return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    hasAttribute(name) { return !!this[name]; }
    removeAttribute(name) { delete this[name]; }
  };
  const finishLoad = () => new Promise(resolve => setImmediate(resolve));
  const track = id => ({id,playbackUrl:id+'.mp3',start30Seconds:12,start60Seconds:20,start120Seconds:null});
  const music = createBreakMusic({load: async () => {
    loads++; return {tracks:['win','win2','h1','h2'].map(track),house:['missing','h1','h2'],victory:{'entry:red':['win','win2']}};
  },loadHls:async () => { throw Error('Unexpected HLS request'); }});
  const match = {id:'m',leftTeamId:'a',leftEntryId:'red',rightTeamId:'b'};
  const tick = (phase,ms) => music.sync('event','field',false,phase,ms);
  const award = id => music.award({pointId:id,matchId:'m',scoringTeamId:'a'},match);
  try {
    tick('READY',60000); music.unlock(); await finishLoad();
    award('p1'); tick('BREAK_RUNNING',60000);
    assert.equal(media.src,'win.mp3');
    media.onloadedmetadata(); assert.equal(media.currentTime,12);
    const before = plays.length;
    tick('BREAK_RUNNING',14000); assert.ok(Math.abs(media.volume-.64)<1e-6);
    music.level(.25); assert.ok(Math.abs(media.volume-.16)<1e-6);
    music.level(0); assert.equal(media.volume,0); assert.equal(media.muted,true);
    music.level(1); assert.equal(media.muted,false);
    let announce; music.during(new Promise(resolve => {announce=resolve;}));
    tick('BREAK_RUNNING',74000); assert.equal(media.volume,0.16);
    announce(); await finishLoad(); assert.equal(media.volume,1);
    tick('BREAK_RUNNING',300000); assert.equal(plays.length,before);
    media.currentTime=42; media.ontimeupdate(); assert.equal(media.src,'h1.mp3');
    media.onended(); assert.equal(media.src,'h2.mp3');
    tick('BREAK_RUNNING',10000); assert.equal(media.paused,true); assert.equal(media.volume,0);
    tick('BREAK_RUNNING',300000); assert.equal(media.src,'h2.mp3');
    tick('POINT_LIVE',200000); assert.equal(media.src,undefined);
    const livePlays=plays.length;
    music.unlock(); music.level(.8); await finishLoad();
    assert.equal(plays.length,livePlays,'unlock and volume changes cannot start a live track');
    tick('BREAK_RUNNING',60000); assert.equal(media.src,'h1.mp3');
    tick('POINT_LIVE',100000); award('p2'); tick('BREAK_RUNNING',60000); assert.equal(media.src,'win2.mp3');
    media.error = Error('unavailable'); media.onerror(); assert.equal(media.src,'h2.mp3');
    media.onerror(); assert.equal(media.src,'h1.mp3');
    media.onerror(); assert.equal(media.src,undefined);
    tick('BREAK_RUNNING',45000); assert.equal(media.src,undefined);
    assert.equal(loads,1);
  } finally {
    music.dispose(); Object.assign(globalThis,previous);
  }
});

test('a browser advertising native HLS uses Media Source for the PA fade and reschedules a timeout', async () => {
  const previous = {Audio:globalThis.Audio, window:globalThis.window, document:globalThis.document};
  const gains = [], attached = [];
  let media, context;
  class Engine {
    constructor() { context = this; this.currentTime = 10; this.state = 'running'; }
    createGain() {
      const events = [];
      const gain = {connect(){},disconnect(){},gain:{
        cancelScheduledValues: t => events.push(['cancel',t]),
        setTargetAtTime(){},
        setValueAtTime: (v,t) => events.push(['set',v,t]),
        linearRampToValueAtTime: (v,t) => events.push(['ramp',v,t])
      }};
      gains.push(events);
      return gain;
    }
    createMediaElementSource() {return {connect(){},disconnect(){}};}
    async close() {}
  }
  class Hls {
    static isSupported() { return true; }
    static Events = {ERROR:'error'};
    on() {}
    loadSource() {}
    attachMedia(audio) { attached.push(audio); }
    destroy() {}
  }
  globalThis.window = {ManagedMediaSource:class {}, AudioContext:Engine};
  globalThis.document = new EventTarget();
  globalThis.Audio = class {
    constructor() { media=this; }
    canPlayType() {return 'probably';}
    play() {return Promise.resolve();}
    pause() {}
    load() {}
    hasAttribute(name) {return !!this[name];}
    removeAttribute(name) {delete this[name];}
  };
  const music = createBreakMusic({load:async()=>({tracks:[{id:'a',playbackUrl:'house.m3u8'}],house:['a'],victory:{}}),loadHls:async()=>Hls});
  try {
    const sync = ms => music.sync('event','field',false,'BREAK_RUNNING',ms);
    sync(20000); music.unlock(); await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(attached,[media]);
    const fade=gains[1];
    assert.deepEqual([fade.at(-21),fade.at(-11),fade.at(-1)],[['set',1,15],['ramp',.25,17.5],['ramp',0,20]]);
    const scheduled=fade.length;
    context.currentTime=17;sync(13000);assert.equal(fade.length,scheduled);
    sync(73000);
    assert.deepEqual([fade.at(-21),fade.at(-11),fade.at(-1)],[['set',1,75],['ramp',.25,77.5],['ramp',0,80]]);
    assert.equal(attached.length,1);
  } finally {music.dispose();Object.assign(globalThis,previous);}
});

test('shuffled house cycles play every available song once and resume after a victory clip', async t => {
  const previous = {Audio:globalThis.Audio, window:globalThis.window, document:globalThis.document};
  const played = [];
  let media;
  globalThis.window = {};
  globalThis.document = new EventTarget();
  globalThis.Audio = class {
    constructor() { media = this; }
    canPlayType() { return 'probably'; }
    play() { if (this.src.endsWith('.mp3')) played.push(this.src); return Promise.resolve(); }
    pause() {}
    load() {}
    hasAttribute(key) { return !!this[key]; }
    removeAttribute(key) { delete this[key]; }
  };
  const house = ['b','gone','c','a'];
  const tracks = ['a','b','c','winner'].map(id => ({id,playbackUrl:id+'.mp3'}));
  const music = createBreakMusic({load:async()=>({tracks,house,houseShuffle:true,victory:{'entry:red':['winner']}})});
  t.after(() => {music.dispose(); Object.assign(globalThis,previous);});
  const tick = ms => music.sync('event','field',false,'BREAK_RUNNING',ms);
  tick(60000); music.unlock();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(played,['b.mp3']);
  music.award({pointId:'p',matchId:'m',scoringTeamId:'t'},{id:'m',leftTeamId:'t',leftEntryId:'red'});
  media.onended();assert.equal(media.src,'winner.mp3');
  tick(14000); tick(74000);
  assert.deepEqual(played,['b.mp3','winner.mp3']);
  media.onended(); media.onended();
  assert.deepEqual(played.slice(-2),['c.mp3','a.mp3']);
  for(let cycle=0;cycle<6;cycle++) {
    const previousLast=media.src;
    media.onended(); assert.notEqual(media.src,previousLast);
    media.onended(); media.onended();
    assert.deepEqual(played.slice(-3).sort(),['a.mp3','b.mp3','c.mp3']);
  }
});

test('a captain timeout during the fade keeps the decoded song advancing underneath the announcement', async t => {
  const previous = {Audio:globalThis.Audio, window:globalThis.window, document:globalThis.document, fetch:globalThis.fetch};
  const starts = [], stops = [], fetched = [], gains = [];
  const context = {
    state:'running', currentTime:0, destination:{},
    createGain() {
      const events = [];
      gains.push(events);
      return {connect(){},disconnect(){},gain:{cancelScheduledValues(){},
        setValueAtTime:(level,at) => events.push([level,at]),
        linearRampToValueAtTime:(level,at) => events.push([level,at]),
        setTargetAtTime:(level) => events.push(level)}};
    },
    createBufferSource() {
      return {connect(){},disconnect(){},start:(at,offset) => starts.push(offset),stop:() => stops.push(context.currentTime)};
    },
    decodeAudioData:async () => ({duration:150})
  };
  globalThis.document = new EventTarget();
  globalThis.window = {};
  globalThis.Audio = class {
    canPlayType(){return 'probably';} play(){return Promise.resolve();} pause(){} load(){}
    hasAttribute(name){return !!this[name];} removeAttribute(name){delete this[name];}
  };
  globalThis.fetch = async url => { fetched.push(url); return {ok:true,arrayBuffer:async () => new ArrayBuffer(1)}; };
  const track = {id:'song',playbackUrl:'https://stream.mux.com/abc123.m3u8'};
  const music = createBreakMusic({getContext:() => context,load:async () => ({house:['song'],tracks:[track],victory:{}})});
  t.after(() => { music.dispose(); Object.assign(globalThis,previous); });
  const tick = remaining => music.sync('event','field',false,'BREAK_RUNNING',remaining);
  tick(20000);music.unlock();await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(fetched,['https://stream.mux.com/abc123/audio.m4a']);
  context.currentTime=7;tick(13000);
  let finishVoice;
  music.during(new Promise(resolve => {finishVoice=resolve;}));tick(73000);
  assert.deepEqual(starts,[0]);assert.deepEqual(stops,[]);
  assert.equal(gains[0].at(-1),.16);
  assert.deepEqual([gains[1].at(-21),gains[1].at(-1)],[[1,65],[0,70]]);
  finishVoice();await new Promise(resolve => setImmediate(resolve));
  assert.equal(gains[0].at(-1),1);
  context.currentTime=70;tick(10000);assert.deepEqual(stops,[70]);
  // A delayed, valid timeout can still arrive after the cutoff.
  tick(69500);assert.deepEqual(starts,[0,70]);assert.equal(fetched.length,1);
});

test('return from background resumes the decoded house song at its offset only with break time left', async t => {
  const original = {Audio:globalThis.Audio,document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch};
  globalThis.document = new EventTarget();
  globalThis.window = {};
  const starts = [];
  let resumes = 0, loads = 0;
  const context = {state:'running',currentTime:0,destination:{},
    resume:async()=>{ resumes++; context.state='running'; },
    createGain:()=>({connect(){},disconnect(){},gain:{cancelScheduledValues(){},setValueAtTime(){},setTargetAtTime(){},linearRampToValueAtTime(){}}}),
    createBufferSource:()=>({connect(){},disconnect(){},start:(_,offset)=>starts.push(offset),stop(){}}),
    decodeAudioData:async()=>({duration:100})};
  globalThis.Audio=class {
    canPlayType(){return 'probably'} play(){return Promise.resolve()} pause(){} load(){}
    hasAttribute(name){return !!this[name]} removeAttribute(name){delete this[name]}
  };
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});
  const music=createBreakMusic({getContext:()=>context,load:async()=>{loads++;return {tracks:[{id:'a',playbackUrl:'a.mp3'}],house:['a'],victory:{}}}});
  t.after(()=>{music.dispose();Object.assign(globalThis,original)});
  const sync=(ms,phase='BREAK_RUNNING')=>music.sync('ranch','main',false,phase,ms);
  sync(80000);music.unlock();await new Promise(r=>setImmediate(r));
  context.currentTime=7;
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  context.state='interrupted';music.suspend();
  document.hidden=false;sync(44000);
  assert.deepEqual(starts,[0]);
  music.recover();music.recover();
  assert.deepEqual(starts,[0,7]);assert.equal(resumes,1);assert.equal(loads,1);
  music.suspend();sync(9500);music.recover();
  music.suspend();sync(60000,'POINT_LIVE');music.recover();
  music.suspend();sync(60000,'BREAK_PAUSED');music.recover();
  assert.deepEqual(starts,[0,7]);
  sync(60000);await new Promise(r=>setImmediate(r));assert.deepEqual(starts,[0,7,0]);
});
