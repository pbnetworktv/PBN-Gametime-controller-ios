import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {renderControllerView} from '../src/controller-view.js';

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'(',source.indexOf('function '+a+'(')));
function fixture(phase='GAME_PAUSED'){
 const dom=new JSDOM('<dialog><form method="dialog"><div id="body"></div></form></dialog>');
 const $=s=>dom.window.document.querySelector(s), modal=$('dialog');
 modal.showModal=()=>modal.open=true;
 modal.close=()=>modal.open=false;
 const state={activeEventId:'ranch',event:{},controller:{phase,activeMatch:{id:'a',gameMs:122100},inactiveMatch:{id:'b',gameMs:31000},gameMs:122100,breakMs:45000,undoStack:[],activeAnchor:null}};
 const actions=[];
 const make=new Function('state','modal','modalBody','$','logAction',`
 const clone=structuredClone, controllerEditingLocked=()=>state.locked,
 refreshTournament=()=>false,save=()=>{},renderController=()=>{},stopControllerAudio=()=>{},speak=()=>{},toast=()=>{},
 controllerAudio={cancelCountdown(){}},normalizeControllerState=c=>c,eventStandings=()=>[];
 ${part('formatMs','spokenDuration')}
 ${part('startAnchor','anchoredRemaining')}
 ${part('snapshotController','applyCaptainTimeout')}
 ${part('undo','showClockPicker')}
 return {open:showGameClockPicker,allowed:()=>gameClockEditable(state.controller),resume:pauseClock,undo};`);
 const controls=make(state,modal,$('#body'),$,(type,payload)=>actions.push({type,payload}));
 const set=(m,s)=>{$('#gameMinutes').value=m;$('#gameSeconds').value=s;$('#saveGameTime').click()};
 return {...controls,state,actions,modal,$,set};
}
test('exact game time stays paused, follows resume, and never changes the other deck or break',()=>{
 for(const phase of ['GAME_PAUSED','BREAK_PAUSED']){
  const f=fixture(phase), c=f.state.controller;
  f.open();assert.equal(f.$('#gameSeconds').value,'03');
  f.set('7','43');
  assert.equal(c.gameMs,463000);assert.equal(c.activeMatch.gameMs,463000);
  assert.equal(c.inactiveMatch.gameMs,31000);assert.equal(c.breakMs,45000);
  assert.equal(c.phase,phase);assert.equal(c.activeAnchor,null);
  assert.equal(f.actions[0].type,'GAME_CLOCK_ADJUSTED');
  f.resume();assert.equal(c.activeAnchor.startingMs,phase==='GAME_PAUSED'?463000:45000);
 }
});
test('edits are undoable, validated, and protected against a match changing under an open dialog',()=>{
 const f=fixture();f.open();
 for(const pair of [['1','60'],['-1','20'],['','05'],['720','01'],['1.5','00']]){
  f.set(...pair);assert(f.modal.open);assert.equal(f.actions.length,0);
 }
 f.set('0','00');assert.equal(f.state.controller.gameMs,0);f.undo();
 assert.equal(f.state.controller.gameMs,122100);assert.equal(f.state.controller.activeMatch.gameMs,122100);
 f.open();f.state.controller.activeMatch.id='new';f.set('4','30');assert.equal(f.state.controller.gameMs,122100);
});
test('only paused timed matches with controller permissions offer editing',()=>{
 for(const phase of ['READY','POINT_LIVE','BREAK_RUNNING','MATCH_COMPLETE','POINT_STOPPED_WAITING_DECISION']){
  const f=fixture(phase);f.open();assert(!f.modal.open);
 }
 const f=fixture();f.state.locked=true;assert(!f.allowed());f.state.locked=false;
 f.state.event.matchTerms={mode:'RACE_TO'};assert(!f.allowed());
 f.state.controller.regulationClock=true;assert(f.allowed());
 const html=gameEditable=>renderControllerView({active:{gameClock:'02:03'},phase:'GAME_PAUSED',gameEditable});
 assert.match(html(true),/data-action="set-game-time"/);assert.doesNotMatch(html(false),/data-action="set-game-time"/);
});
