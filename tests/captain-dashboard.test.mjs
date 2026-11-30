import test from 'node:test';
import assert from 'node:assert/strict';
import {controllerHarness,response,settle} from './companion-harness.mjs';
test('scheduled registration identities survive match creation even with renamed display labels',async()=>{
 const h=await controllerHarness();try{const s=h.local();Object.assign(s.schedule[0],{leftEntryId:'entry-alpha',rightEntryId:'entry-bravo'});
 const match=h.api.scrimmageMatch('match-1','Renamed Alpha','Renamed Bravo');assert.equal(match.leftEntryId,'entry-alpha');assert.equal(match.rightEntryId,'entry-bravo');assert.notEqual(match.leftTeamId,match.rightTeamId);
 const other=h.api.scrimmageMatch('unscheduled','Alpha','Bravo');assert.equal(other.leftEntryId,null);assert.equal(other.rightEntryId,null);
 }finally{h.close();}
});
test('shared Match Control connects automatically without opening equipment setup',async()=>{
 const h=await controllerHarness(request=>{
  if(request.path.endsWith('/connections'))return response({requests:[],links:[]});
  if(request.path.includes('/controller/')&&request.method==='PUT')return response({revision:request.body.revision+1});
 });try{const s=h.local('pbn-event');s.event.source='PBN';delete s.connection.fieldDevices;s.sync.pending=0;s.sync.error=null;s.sync.conflict=false;
 h.api.route('live-controller');await settle();await new Promise(r=>setTimeout(r,1600));
 assert.ok(h.requests.some(r=>r.path.endsWith('/connections')&&r.body?.action==='POLL'));
 assert.equal(h.window.document.querySelector('[data-action="create-field-link"][data-role="TOWEL"]'),null);
 }finally{h.close();}
});
