import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import {mountNdaGate} from '../src/nda-ui.js';
import {controllerHarness,deferred,response,settle} from './companion-harness.mjs';

const unsigned={version:'1.0',hash:'fixture',document:'# Test agreement\nRead this complete agreement.',acknowledgement:'I agree.',guardianRequired:false,receipt:null};
function gate(t,request,options={}){
 const dom=new JSDOM('<main id="root"></main>'),previous=globalThis.document;
 globalThis.document=dom.window.document;
 const root=document.getElementById('root'),accepted=[];
 const observed=[];const observer=new dom.window.MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)observed.push(node.textContent);});
 observer.observe(root,{subtree:true,childList:true});
 const destroy=mountNdaGate(root,{request,onAccepted:receipt=>accepted.push(receipt),onDeclined:()=>{},product:'controller',...options});
 t.after(()=>{destroy();observer.disconnect();dom.window.close();globalThis.document=previous;});
 return {root,accepted,observed,destroy};
}

test('a slow signed-account check shows the filling Field Manager clock and never inserts NDA content',async t=>{
 const pending=deferred(),h=gate(t,()=>pending.promise);
 assert.ok(h.root.querySelector('[role="progressbar"]'));
 assert.match(h.root.textContent,/FIELD MANAGER/);assert.doesNotMatch(h.root.textContent,/THIS IS AN NDA|YOUR SIGNED NDA|Sign NDA/);
 pending.resolve({...unsigned,receipt:{id:'saved-receipt'}});await settle();
 assert.equal(h.accepted.length,1);assert.equal(h.root.querySelector('.pbn-nda'),null);
 assert.ok(h.observed.every(text=>!/THIS IS AN NDA|YOUR SIGNED NDA|Sign NDA/.test(text)));
});
test('only a confirmed missing signature opens the actual signing form',async t=>{
 const pending=deferred(),h=gate(t,()=>pending.promise);
 assert.equal(h.root.querySelector('form'),null);
 pending.resolve(unsigned);await settle();
 assert.match(h.root.querySelector('h1').textContent,/THIS IS AN NDA/);
 assert.ok(h.root.querySelector('form'));assert.equal(h.accepted.length,0);
});
test('failed or incomplete checks stay on the clock, support retry and do not invent a signing requirement',async t=>{
 let attempts=0;const h=gate(t,async()=>{if(++attempts===1)throw Error('Offline');return {...unsigned,receipt:{id:'saved'}};});await settle();
 assert.match(h.root.querySelector('[role="alert"]').textContent,/Offline/);
 assert.equal(h.root.querySelector('.pbn-nda'),null);
 h.root.querySelector('[data-access-retry]').click();await settle();
 assert.equal(h.accepted.length,1);assert.equal(attempts,2);
});
test('destroyed checks cannot reopen a signing form after an account changes',async t=>{
 const pending=deferred(),h=gate(t,()=>pending.promise);h.destroy();
 pending.resolve(unsigned);await settle();assert.equal(h.root.childElementCount,0);assert.equal(h.accepted.length,0);
});
test('explicit receipt review still opens the saved agreement',async t=>{
 const h=gate(t,async()=>({...unsigned,receipt:{id:'saved',document:unsigned.document,signerName:'Test Signer',signedAt:'2026-11-28T12:00:00Z',version:'1.0'}}),{review:true});await settle();
 assert.match(h.root.querySelector('h1').textContent,/YOUR SIGNED NDA/);assert.equal(h.accepted.length,0);
});
test('Controller holds its loading clock until event and staff reads finish',async t=>{
 const events=deferred(),staff=deferred();
 const h=await controllerHarness(req=>req.path.endsWith('/controller-events')?events.promise:req.path.endsWith('/staff/mine')?staff.promise:undefined,{waitForReady:false});t.after(h.close);
 assert.ok(h.window.document.querySelector('.pbn-access-clock'));
 assert.equal(h.window.document.querySelector('[data-action="open-new-event"]'),null);
 events.resolve(response([]));await settle();
 assert.match(h.window.document.body.textContent,/Loading your event roles/);
 assert.equal(h.window.document.querySelector('[data-action="open-new-event"]'),null);
 staff.resolve(response({active:null}));await h.ready;await settle();
 assert.ok(h.window.document.querySelector('[data-action="open-new-event"]'));assert.equal(h.window.document.querySelector('.pbn-access-loading'),null);
});



test('failed account verification returns Field Manager to login and clears the saved credential',async t=>{
 const h=await controllerHarness(req=>req.path.endsWith('/nda')?{status:403,data:JSON.stringify({error:'This email needs beta approval.',code:'BETA_REQUIRED'})}:undefined);t.after(h.close);
 await settle();
 assert.equal(h.api.state.authenticated,false);
 assert.equal(h.api.state.route,'login');
 assert.ok(h.window.document.querySelector('#signInForm'));
 assert.equal(h.window.document.querySelector('.pbn-access-loading'),null);
 assert.match(h.window.document.querySelector('#authError').textContent,/beta approval/);
 assert.ok(!h.requests.some(req=>req.path.endsWith('/controller-events')));
});
