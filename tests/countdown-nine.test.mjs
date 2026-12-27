import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
test('the ten-second call is voice only, with nine cue ticks before the horn',()=>{
 const state={controller:{lastAnnouncement:null}}, events=[];
 const run=new Function('state','speak','playCountdownCue','controllerAudio',
   source.slice(source.indexOf('function announceCountdown(ms)'),source.indexOf('function playCountdownCue()'))+';return announceCountdown')(
     state,text=>events.push(text),()=>events.push('beep'),{scheduleCountdown:()=>false});
 for(const initial of [10000,11000]){
  events.length=0;state.controller.lastAnnouncement=null;
  for(let ms=initial;ms>9000;ms-=25)run(ms);
  assert.deepEqual(events,['10 seconds']);
  for(let second=9;second>=1;--second){
   run(second*1000);run(second*1000-20);
   assert.equal(events.length,11-second);
   assert.equal(events.at(-1),'beep');
  }
  run(0);assert.equal(events.length,10);
 }
});
