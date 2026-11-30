import test from 'node:test';
import assert from 'node:assert/strict';
import {controllerHarness,response,settle,deferred} from './companion-harness.mjs';

const event={id:'owned-event',kind:'TOURNAMENT',eventType:'Paintball tournament',name:'Owner <Cup>',venue:'Home field',visibility:'PUBLIC',status:'DRAFT',canManageListing:true,canDelete:true,canControl:true};
const click=(h,selector)=>{const node=h.window.document.querySelector(selector);assert.ok(node,selector);node.click();};
function confirm(h,text='DELETE'){const input=h.window.document.querySelector('[data-delete-confirm]');assert.ok(input);input.value=text;input.dispatchEvent(new h.window.Event('input',{bubbles:true}));}
function server({hold,fail=false}={}){
 let deleted=false;const writes=[];
 return {writes,handler:async r=>{
  if(r.path.endsWith('/controller-events'))return response(deleted?[]:[event]);
  if(r.path.endsWith('/controller-setups'))return response({items:deleted?[]:[event],deletedEventIds:deleted?[event.id]:[]});
  if(r.path.endsWith('/permanent-deletions')){
   writes.push(r.body);
   if(r.body.action==='PREVIEW')return response({type:r.body.type,id:r.body.id,name:event.name,token:'server-preview-token',eventIds:[event.id],counts:{events:1,registrations:2}});
   if(hold)await hold.promise;
   if(fail)return {status:409,data:JSON.stringify({error:'This item changed. Review the updated deletion preview.'})};
   assert.equal(r.body.confirmation,'DELETE');assert.equal(r.body.token,'server-preview-token');deleted=true;return response({deleted:true,eventIds:[event.id],programIds:[]});
  }
 }};
}

test('permanent deletion previews linked data, supports cancel, and requires the exact confirmation',async t=>{
 const s=server(),h=await controllerHarness(s.handler);t.after(h.close);h.api.route('command-home');await settle();
 click(h,'[data-delete-type="EVENT"]');await settle();
 const doc=h.window.document;assert.match(doc.querySelector('dialog').textContent,/2 registrations/);assert.ok(doc.querySelector('h2').textContent);assert.equal(doc.querySelector('Cup'),null);
 confirm(h,'delete');assert.equal(doc.querySelector('[data-delete-commit]').disabled,true);
 click(h,'[data-delete-cancel]');assert.equal(doc.querySelector('dialog').open,false);assert.equal(s.writes.filter(w=>w.action==='DELETE').length,0);
 click(h,'[data-delete-type="EVENT"]');await settle();confirm(h);click(h,'[data-delete-commit]');await settle();
 assert.equal(s.writes.filter(w=>w.action==='DELETE').length,1);assert.equal(h.api.state.remoteSetups.length,0);assert.equal(doc.querySelector('[data-delete-type="EVENT"]'),null);assert.deepEqual(h.errors,[]);
});

test('deleting the current shared match removes its device data instead of recreating the active workspace',async t=>{
 const s=server(),h=await controllerHarness(s.handler);t.after(h.close);const state=h.local(event.id);Object.assign(state.event,{...event,source:'PBN'});h.api.route('event-dashboard');
 click(h,'[data-delete-type="EVENT"]');await settle();confirm(h);click(h,'[data-delete-commit]');await settle();
 assert.equal(state.activeEventId,null);assert.equal(state.eventWorkspaces[event.id],undefined);assert.equal(state.session.active,false);assert.equal(state.controller.activeMatch,null);assert.equal(state.route,'match-control');
 const stored=JSON.parse(h.window.localStorage.getItem('pbn_game_time_controller_v3:operator-a'));assert.equal(stored.eventWorkspaces[event.id],undefined);assert.equal(stored.activeEventId,null);assert.deepEqual(h.errors,[]);
});

test('a saved local practice can be permanently removed without sending a shared deletion request',async t=>{
 const h=await controllerHarness();t.after(h.close);const state=h.local('device-practice');h.api.route('match-control');
 click(h,'[data-delete-type="LOCAL"]');await settle();confirm(h);click(h,'[data-delete-commit]');await settle();
 assert.equal(state.eventWorkspaces['device-practice'],undefined);assert.equal(state.activeEventId,null);assert.equal(h.requests.some(r=>r.path.endsWith('/permanent-deletions')),false);assert.deepEqual(h.errors,[]);
});

test('a running practice must be paused before permanent deletion',async t=>{
 const h=await controllerHarness();t.after(h.close);const state=h.local();state.controller.activeAnchor={kind:'game',remainingMs:10000,startedAt:Date.now()};h.api.route('match-control');
 click(h,'[data-delete-type="LOCAL"]');await settle();confirm(h);click(h,'[data-delete-commit]');await settle();
 assert.match(h.window.document.querySelector('[data-delete-error]').textContent,/Pause the match clock/);assert.ok(state.eventWorkspaces[state.activeEventId]);assert.equal(h.window.document.querySelector('[data-delete-commit]').disabled,false);
});

test('a deletion is submitted once and a stale preview leaves all records available',async t=>{
 const hold=deferred(),s=server({hold,fail:true}),h=await controllerHarness(s.handler);t.after(h.close);h.api.route('command-home');await settle();
 click(h,'[data-delete-type="EVENT"]');await settle();confirm(h);click(h,'[data-delete-commit]');click(h,'[data-delete-commit]');await settle();
 assert.equal(s.writes.filter(w=>w.action==='DELETE').length,1);hold.resolve();await settle();
 assert.match(h.window.document.querySelector('[data-delete-error]').textContent,/changed/);assert.equal(h.window.document.querySelector('[data-delete-commit]').disabled,true);assert.ok(h.api.state.remoteSetups.some(e=>e.id===event.id));assert.deepEqual(h.errors,[]);
});

test('an old account’s delayed deletion cannot modify the next account’s workspace',async t=>{
 const hold=deferred(),s=server({hold}),h=await controllerHarness(s.handler);t.after(h.close);h.api.route('command-home');await settle();
 click(h,'[data-delete-type="EVENT"]');await settle();confirm(h);click(h,'[data-delete-commit]');await settle();
 h.api.selectMemberWorkspace({id:'other-user'});const state=h.local('next-account-practice');hold.resolve();await settle();
 assert.equal(state.ownerUserId,'other-user');assert.ok(state.eventWorkspaces['next-account-practice']);assert.equal(state.activeEventId,'next-account-practice');assert.deepEqual(h.errors,[]);
});

test('deletion on another device also clears an active draft already linked to the deleted event',async t=>{
 const h=await controllerHarness(r=>r.path.endsWith('/controller-setups')?response({items:[],deletedEventIds:[event.id]}):undefined);t.after(h.close);
 const state=h.local('pending-local');state.pendingCreations['pending-local']={requestId:'pending-request',createdId:event.id};h.api.save();h.api.route('command-home');await settle();
 assert.equal(state.activeEventId,null);assert.equal(state.eventWorkspaces['pending-local'],undefined);assert.equal(state.pendingCreations['pending-local'],undefined);assert.deepEqual(h.errors,[]);
});

test('an already deleted shared event cannot trap its leftover device draft',async t=>{
 const h=await controllerHarness(r=>r.path.endsWith('/permanent-deletions')?{status:404,data:JSON.stringify({error:'This item was permanently deleted.'})}:undefined);t.after(h.close);
 const state=h.local('orphan-draft');state.pendingCreations['orphan-draft']={requestId:'pending-request',createdId:event.id};h.api.save();h.api.route('match-control');
 click(h,'[data-delete-type="LOCAL"]');await settle();assert.match(h.window.document.querySelector('dialog').textContent,/from this device/);confirm(h);click(h,'[data-delete-commit]');await settle();
 assert.equal(state.activeEventId,null);assert.equal(state.eventWorkspaces['orphan-draft'],undefined);assert.equal(h.requests.filter(r=>r.path.endsWith('/permanent-deletions')&&r.body.action==='DELETE').length,0);assert.deepEqual(h.errors,[]);
});
