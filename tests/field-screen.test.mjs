import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountFieldScreen} from '../src/field-screen.js';
import {controllerHarness} from './companion-harness.mjs';
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
test('phone offers only permitted actions and cancels a held gesture on backgrounding',async()=>{
  const dom=new JSDOM('<main id="fieldScreen"></main>',{url:'https://pbn-test.invalid/field-screen.html#event=event1&key=synthetic'}),win=dom.window,calls=[];
  const board={serverNow:Date.now(),operatorAt:Date.now(),role:'TOWEL',teamId:'a',eventName:'Test event',active:{left:{id:'a',name:'Alpha',score:0},right:{id:'b',name:'Bravo',score:0}},phase:'BREAK_RUNNING',pointKey:'m1:break',online:true,canTowel:false,canTimeout:true,timeoutsRemaining:1,timeoutSeconds:60,gameMs:600000,breakMs:120000,next:[]};
  const close=mountFieldScreen({root:win.document.querySelector('main'),win,fetcher:async(url,options)=>{const body=options.body?JSON.parse(options.body):null;calls.push(body);return {ok:true,json:async()=>({data:body?.action==='BEGIN'?{holdId:'hold1'}:body?.action==='CANCEL'?{canceled:true}:board})};}});
  await settle();const towel=win.document.querySelector('#towel'),timeout=win.document.querySelector('#timeout');assert.equal(towel.disabled,true);assert.equal(timeout.disabled,false);
  timeout.dispatchEvent(new win.KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}));await settle();assert.ok(calls.some(c=>c?.action==='BEGIN'&&c.control==='TIMEOUT'));assert.equal(win.document.querySelector('#countdown').textContent,'TIMEOUT IN 4…');
  win.dispatchEvent(new win.Event('blur'));await settle();assert.ok(calls.some(c=>c?.action==='CANCEL'));assert.equal(win.document.querySelector('#countdown').textContent,'');assert.ok(!calls.some(c=>c?.action==='COMMIT'));close();win.close();
});
test('operator concession stops play, immediately awards the opponent and changes starting ends',async()=>{
 const h=await controllerHarness();try{const s=h.local();s.controller.phase='POINT_LIVE';s.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:600000};h.api.route('live-controller');
 h.window.document.querySelector('[data-action="manual-towel"][data-side="left"]').click();
 assert.equal(s.controller.phase,'BREAK_RUNNING');assert.equal(s.controller.activeAnchor.kind,'break');assert.equal(s.controller.activeMatch.leftScore,0);assert.equal(s.controller.activeMatch.rightScore,1);assert.equal(s.controller.lastTowel.teamName,'Alpha');assert.equal(s.controller.pointHistory.length,1);
 assert.match(h.window.document.querySelector('.arena-team-left').textContent,/Alpha.*Starting end: right/is);
 }finally{h.close();}
});
test('Base, choose fixed pit, Reverse and No point resolve directly',async()=>{
 const h=await controllerHarness();try{const s=h.local();s.controller.phase='POINT_LIVE';s.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:600000};h.api.route('live-controller');
 const click=selector=>h.window.document.querySelector(selector).click();
 click('[data-action="base"]');assert.equal(s.controller.phase,'POINT_STOPPED_WAITING_DECISION');
 assert.equal(h.window.document.querySelector('[data-kind="approve"]').disabled,true);
 assert.equal(h.window.document.querySelector('[data-kind="none"]').disabled,false);
 click('[data-action="select-point-team"][data-side="right"]');
 assert.equal(h.window.document.querySelector('[data-kind="reverse"]').disabled,false);
 click('[data-kind="reverse"]');assert.equal(s.controller.activeMatch.rightScore,1);assert.equal(s.controller.phase,'BREAK_RUNNING');assert.equal(s.controller.pointHistory.length,1);
 s.controller.phase='POINT_LIVE';s.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:s.controller.gameMs};h.api.route('live-controller');
 click('[data-action="base"]');click('[data-kind="none"]');assert.equal(s.controller.activeMatch.rightScore,1);assert.equal(s.controller.activeMatch.leftScore,0);assert.equal(s.controller.pointHistory.length,2);
 }finally{h.close();}
});

test('mercy rule ends the match through normal point approval and restores on undo',async()=>{
 const h=await controllerHarness();try{
 const s=h.local();s.event.matchTerms={mode:'TIMED',matchMinutes:10,breakSeconds:120,timeoutSeconds:60,timeoutsPerTeam:1,mercyRuleLead:4};s.controller.activeMatch.leftScore=5;s.controller.activeMatch.rightScore=2;
 s.controller.phase='POINT_LIVE';s.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:550000};h.api.route('live-controller');
 const click=selector=>h.window.document.querySelector(selector).click();
 click('[data-action="base"]');click('[data-action="select-point-team"][data-side="left"]');click('[data-kind="approve"]');
 assert.equal(s.controller.phase,'MATCH_COMPLETE');assert.equal(s.controller.activeMatch.leftScore,6);assert.equal(s.controller.activeMatch.rightScore,2);assert.equal(s.controller.activeMatch.finishReason,'MERCY_RULE');assert.equal(s.controller.activeAnchor,null);assert.ok(s.controller.gameMs>540000);
 assert.match(h.window.document.querySelector('.arena-result').textContent,/Mercy rule/);
 click('[data-action="undo"]');assert.equal(s.controller.activeMatch.leftScore,5);assert.equal(s.controller.activeMatch.finishReason,undefined);
 }finally{h.close();}
});
