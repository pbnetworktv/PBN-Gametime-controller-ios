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
    tick('BREAK_RUNNING',14000); assert.equal(media.volume,0.8);
    let announce; music.during(new Promise(resolve => {announce=resolve;}));
    tick('BREAK_RUNNING',74000); assert.equal(media.volume,0.16);
    announce(); await finishLoad(); assert.equal(media.volume,1);
    tick('BREAK_RUNNING',300000); assert.equal(plays.length,before);
    media.currentTime=42; media.ontimeupdate(); assert.equal(media.src,'h1.mp3');
    media.onended(); assert.equal(media.src,'h2.mp3');
    tick('BREAK_RUNNING',10000); assert.equal(media.paused,true); assert.equal(media.volume,0);
    tick('BREAK_RUNNING',300000); assert.equal(media.src,'h2.mp3');
    tick('POINT_LIVE',200000); assert.equal(media.src,undefined);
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
