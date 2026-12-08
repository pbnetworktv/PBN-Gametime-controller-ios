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
test('field TV opens at event scope without loading team assignments or creating per-team links',async()=>{
 const h=await controllerHarness(r=>r.path.endsWith('/connections')?response({links:[],requests:[]}):undefined);
 try {
  const s=h.local('shared-tournament'), doc=h.window.document;
  s.event.source='PBN';s.event.privateShowcase=true;
  h.api.route('live-controller');await settle();
  doc.querySelector('[data-action="field-connections"]').click();
  const panel=doc.querySelector('#modalBody');
  const link=panel.querySelector('a');
  assert.equal(new URL(link.href).search,'?event=shared-tournament');
  assert.equal(new URL(link.href).pathname,'/game-time/pit-monitor');
  assert.equal(panel.querySelector('select, [data-action="create-field-link"], [data-action="load-tv-links"]'),null);
  assert.ok(!h.requests.some(r=>r.path.endsWith('/registrations')||r.body?.action==='CREATE'));
  doc.querySelector('#modal').close();
  doc.querySelector('[data-action="event-tools"]').click();
  assert.ok(panel.querySelector('[data-action="captain-access"]'));
 } finally {h.close();}
});
test('an operator can connect a Roku directly from the pit monitor with the code on the TV',async()=>{
 const h=await controllerHarness(r=>r.path==='/api/game-time/operator-monitor'?response({claimed:true}):undefined);
 try {
  const s=h.local('field-demo'), doc=h.window.document;
  s.event.source='PBN';s.event.privateShowcase=true;
  h.api.route('live-controller');await settle();
  doc.querySelector('[data-action="field-connections"]').click();
  const input=doc.querySelector('#rokuCode'), connect=doc.querySelector('[data-action="connect-roku"]');
  input.value='123';connect.click();
  assert.match(doc.querySelector('#rokuStatus').textContent,/six-digit/);
  input.value='012345';input.dispatchEvent(new h.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await settle();
  const calls=h.requests.filter(r=>r.path==='/api/game-time/operator-monitor');
  assert.equal(calls.length,1);assert.equal(new URL(calls[0].url).search,'?event=field-demo');
  assert.deepEqual(calls[0].body,{action:'PAIR_ROKU',code:'012345'});
  assert.match(doc.querySelector('#rokuStatus').textContent,/Press OK/);
  assert.equal(input.value,'');
 } finally {h.close();}
});
