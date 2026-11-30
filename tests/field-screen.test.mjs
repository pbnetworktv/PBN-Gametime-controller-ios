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
test('operator manual towel stops the point without changing either score',async()=>{
  const h=await controllerHarness();try{const s=h.local();s.controller.phase='POINT_LIVE';s.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:600000};h.api.route('live-controller');
    h.window.document.querySelector('[data-action="manual-towel"][data-side="left"]').click();
    assert.equal(s.controller.phase,'POINT_STOPPED_WAITING_DECISION');assert.equal(s.controller.activeMatch.leftScore,0);assert.equal(s.controller.activeMatch.rightScore,0);assert.equal(s.controller.lastTowel.teamName,'Alpha');assert.match(h.window.document.querySelector('.arena-towel-notice').textContent,/TOWEL.*Alpha/);
  }finally{h.close();}
});
