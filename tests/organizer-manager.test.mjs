import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {controllerHarness,response,settle,deferred} from './companion-harness.mjs';
import {createOrganizerManager} from '../src/organizer-manager.js';
const league={id:'PBN-LG-TEST',name:'Example League'},field={id:'venue-a',name:'Example Venue',city:'Example City',state:'MO'};
function server(initial={leagues:[],fields:[],programs:[]}, {failFirst=false}={}){
 const data=structuredClone(initial);let failed=false;
 return req=>{
  if(req.path==='/api/fields/hub')return response({fields:[field],owned:data.fields,claims:[],posts:[]});
  if(req.path.endsWith('/organizers')){
   if(req.method==='GET')return response(data);
   const b=req.body;
   if(failFirst&&!failed){failed=true;throw Error('Connection interrupted');}
   if(b.action==='CREATE_LEAGUE'){const l={...b,id:'PBN-LG-CREATED'};data.leagues.push(l);return response(l,201);}
   if(b.action==='CREATE_PROGRAM'){const p={...b,id:'program-'+data.programs.length};data.programs.push(p);return response(p,201);}
  }
 };
}
const click=(h,selector)=>{const node=h.window.document.querySelector(selector);assert.ok(node,selector);node.click();};
function fill(h,selector,value,change=false){const node=h.window.document.querySelector(selector);assert.ok(node,selector);node.value=value;node.dispatchEvent(new h.window.Event(change?'change':'input',{bubbles:true}));}
function submit(h,selector){const form=h.window.document.querySelector(selector);assert.ok(form);form.dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));}
test('creating a league shows its permanent ID and retries the same creation request',async t=>{
 const h=await controllerHarness(server(undefined,{failFirst:true}));t.after(h.close);
 h.api.route('event-library');await settle();
 click(h,'[data-org-action="league"]');
 for(const [name,value]of Object.entries({name:'My New League',contactName:'Owner',contactEmail:'owner@example.invalid',contactPhone:'5555551234'}))fill(h,'[data-org-form="league"] [name="'+name+'"]',value);
 submit(h,'[data-org-form="league"]');await settle();
 assert.match(h.window.document.body.textContent,/Connection interrupted/);
 submit(h,'[data-org-form="league"]');await settle();
 const writes=h.requests.filter(r=>r.path.endsWith('/organizers')&&r.method==='POST');
 assert.equal(writes.length,2);assert.deepEqual(writes[0].body,writes[1].body);
 assert.equal(writes[0].body.action,'CREATE_LEAGUE');assert.ok(writes[0].body.requestId);
 assert.equal(h.window.document.querySelector('.fm-league-id').value,'PBN-LG-CREATED');
 assert.equal(h.window.document.querySelector('[data-org-form="league"]'),null);assert.deepEqual(h.errors,[]);
});
test('normal members get a free one-off practice tournament with no entry-fee fields',async t=>{
 const h=await controllerHarness(server());t.after(h.close);h.api.route('match-control');await settle();
 click(h,'[data-action="open-new-event"]');await settle();
 const doc=h.window.document;
 assert.deepEqual([...doc.querySelector('#newEventRegistration-competitionType').options].map(o=>o.value),['PRACTICE']);
 assert.equal(doc.querySelector('[data-registration="eventScope"]'),null);
 assert.equal(doc.querySelector('[data-registration$="PriceCents"]'),null);
 assert.deepEqual([...doc.querySelector('#newEventRegistration-organizerKey').options].map(o=>o.value),['PERSONAL']);
 assert.match(doc.querySelector('#modalBody').textContent,/one-off practice tournaments/);assert.deepEqual(h.errors,[]);
});
test('league owners create a saved season and add an event to its ID',async t=>{
 const h=await controllerHarness(server({leagues:[league],fields:[],programs:[]}));t.after(h.close);h.api.route('event-library');await settle();
 click(h,'[data-org-action="program"][data-kind="SEASON"]');fill(h,'[data-org-form="program"] [name="name"]','2030 Season');submit(h,'[data-org-form="program"]');await settle();
 const post=h.requests.find(r=>r.path.endsWith('/organizers')&&r.method==='POST');assert.equal(post.body.organizerId,league.id);assert.equal(post.body.kind,'SEASON');
 click(h,'[data-org-action="event"][data-program-id="program-0"]');await settle();
 const doc=h.window.document;assert.equal(doc.querySelector('#newEventRegistration-organizerKey').value,'LEAGUE:'+league.id);
 assert.equal(doc.querySelector('#newEventRegistration-eventScope').value,'SEASON');assert.equal(doc.querySelector('#newEventRegistration-seasonId').value,'program-0');
 assert.equal(doc.querySelector('#newEventRegistration-competitionType').value,'RANKED');assert.ok(doc.querySelector('[data-registration$="PriceCents"]'));
 assert.deepEqual(h.errors,[]);
});
test('switching a league tournament to practice removes fees and sends zero entry prices',async t=>{
 const h=await controllerHarness(server({leagues:[league],fields:[],programs:[]}));t.after(h.close);h.api.route('event-library');await settle();
 click(h,'[data-org-action="event"]');
 fill(h,'#newEventRegistration-0-earlyPriceCents','10');fill(h,'#newEventRegistration-0-regularPriceCents','20');fill(h,'#newEventRegistration-0-latePriceCents','30');
 fill(h,'#newEventRegistration-competitionType','PRACTICE',true);
 assert.equal(h.window.document.querySelector('[data-registration$="PriceCents"]'),null);
 fill(h,'#newEventName','Free League Practice');fill(h,'#eventStartDate','2030-06-05');
 const venue=h.window.document.querySelector('#eventVenue');venue.innerHTML='<option value="Example Venue">Example Venue</option>';venue.value='Example Venue';
 click(h,'[data-action="create-local-event"]');await settle();
 const p=h.api.state.event.registrationProfile;assert.equal(p.competitionType,'PRACTICE');assert.equal(p.eventScope,'ONE_OFF');assert.equal(p.organizerId,league.id);
 assert.deepEqual([p.divisions[0].earlyPriceCents,p.divisions[0].regularPriceCents,p.divisions[0].latePriceCents],[0,0,0]);assert.deepEqual(h.errors,[]);
});
test('verified venues get competition tools while pending venues only see verification',async t=>{
 const verified=await controllerHarness(server({leagues:[],fields:[field],programs:[]}));t.after(verified.close);verified.api.route('field-hub');await settle();
 assert.ok(verified.window.document.querySelector('[data-org-action="program"][data-kind="SERIES"]'));
 click(verified,'[data-org-action="event"]');assert.equal(verified.window.document.querySelector('#newEventRegistration-organizerKey').value,'FIELD:'+field.id);
 const pending=await controllerHarness(server());t.after(pending.close);pending.api.route('field-hub');await settle();
 assert.equal(pending.window.document.querySelector('[data-org-action="program"]'),null);
 assert.match(pending.window.document.body.textContent,/Request venue verification/);
});
test('late organizer responses and contact drafts cannot leak across account changes',async t=>{
 const dom=new JSDOM('<main></main>');t.after(()=>dom.window.close());let actor='a';const old=deferred();
 const manager=createOrganizerManager({root:dom.window.document.querySelector('main'),stamp:()=>actor,request:()=>actor==='a'?old.promise:Promise.resolve({leagues:[],fields:[],programs:[]}),changed:()=>{},openTournament:()=>{}});
 const loading=manager.load();actor='b';assert.equal(manager.snapshot().data,null);await manager.load();old.resolve({leagues:[{...league,name:'Previous account private league'}],fields:[],programs:[]});await loading;
 assert.deepEqual(manager.context().leagues,[]);assert.equal(manager.leaguesView().includes('Previous account private league'),false);
});


test('creation forms appear before existing leagues and focus the name field',async t=>{
 const h=await controllerHarness(server({leagues:Array.from({length:8},(_,i)=>({...league,id:league.id+i})),fields:[],programs:[]}));t.after(h.close);h.api.route('event-library');await settle();
 click(h,'[data-org-action="league"]');
 const doc=h.window.document,form=doc.querySelector('.fm-organizer-form'),saved=doc.querySelector('.fm-league-id');
 assert.ok(form.compareDocumentPosition(saved)&h.window.Node.DOCUMENT_POSITION_FOLLOWING);
 assert.equal(doc.activeElement,form.querySelector('[name="name"]'));
 click(h,'[data-org-action="cancel"]');
 click(h,'[data-org-action="program"][data-kind="SERIES"]');
 assert.equal(doc.activeElement,doc.querySelector('[data-org-form="program"] [name="name"]'));
 assert.deepEqual(h.errors,[]);
});
