import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { controllerHarness, response, settle, deferred } from "./companion-harness.mjs";
import { createFieldManager, belongsToField, managerMatchesView } from "../src/field-manager.js";

const fieldA = { id: 'field-a', name: 'Test Field', city: 'Test City', state: 'MO' };
const fieldB = { id: 'field-b', name: 'Test Field', city: 'Another City', state: 'MO' };
const baseHub = () => ({ fields: [fieldA, fieldB], owned: [fieldA], claims: [], posts: [] });
function hubServer(initial = baseHub(), feed = [], remote = []) {
  const hub = structuredClone(initial);
  return request => {
    if (request.path.endsWith('/controller-events')) return response(remote);
    if (request.path.endsWith('/field-community')) return response({ events: feed });
    if (request.path !== '/api/fields/hub') return;
    if (request.method === 'GET') return response(hub);
    const body = request.body;
    if (body.action === 'REQUEST_CLAIM') {
      const claim = { id: 'claim-a', fieldId: body.fieldId, fieldName: 'Test Field', state: 'PENDING' };
      hub.claims.push(claim); return response(claim);
    }
    if (body.action === 'SAVE_POST') {
      const old = hub.posts.find(post => post.id === body.id);
      const post = { ...old, ...body, id: old?.id || 'post-a', version: (old?.version || 0) + 1, fieldName: 'Test Field', createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
      hub.posts = hub.posts.filter(item => item.id !== post.id).concat(post);
      return response(post);
    }
    throw Error('Unexpected field mutation');
  };
}
function fill(harness, selector, value) {
  const input = harness.window.document.querySelector(selector);
  assert.ok(input, selector); input.value = value;
  input.dispatchEvent(new harness.window.Event('input', { bubbles: true }));
}
const submit = (harness, selector) => harness.window.document.querySelector(selector).dispatchEvent(new harness.window.Event('submit', { bubbles: true, cancelable: true }));
const posts = harness => harness.requests.filter(request => request.path === '/api/fields/hub' && request.method === 'POST');

test('Match Control only asks for agreements that are still active', () => {
  const waiting = { id: 'waiting', kind: 'SCRIMMAGE', name: 'Coach confirmation needed', status: 'AWAITING_CONFIRMATION', statusLabel: 'Waiting for coach confirmation', canControl: false, visibility: 'COMMUNITY', gameTimePath: '/scrimmages?event=waiting' };
  const closed = ['CLOSED', 'WITHDRAWN', 'CANCELED', 'VOIDED', 'SETTLED', 'READY', 'REVIEW'].map(status => ({ ...waiting, id: status, status, name: 'Ended ' + status }));
  const render = pending => managerMatchesView({ state: {}, rows: [], pending, eventSummary: () => '', savedSummary: () => '' });
  const html = render([waiting, ...closed]);
  assert.ok(html.includes('Coach confirmation needed'));
  for (const item of closed) assert.ok(!html.includes(item.name));
  assert.ok(!render(closed).includes('Waiting for an agreement'));
  const ownClosed={...closed[2],canDelete:true};assert.ok(render([ownClosed]).includes('data-delete-id="'+ownClosed.id+'"'));assert.ok(render([ownClosed]).includes(ownClosed.name));
});

function communityServer(upcoming = []) {
  const board = { canPost:true, field:fieldA, viewer:{name:'Operator A',imageUrl:null}, followed:true, showBannerName:true, officialPosts:[], communityPosts:[] };
  const hub = hubServer();
  return req => {
    if (req.path === '/api/game-time/field-community/field-a/activity') return response({section:'upcoming',teams:[],upcoming,unavailableSources:[]});
    if (req.path === '/api/game-time/field-community/field-a') {
      if(req.method==='POST') return response({});
      return response(board);
    }
    return hub(req);
  };
}

test('verified field owners compose a community update before posting with native authentication',async t=>{
  const h=await controllerHarness(communityServer(),{liveBoard:true});t.after(h.close);
  h.api.route('field-hub');await settle();
  const doc=h.window.document;
  assert.ok(doc.querySelector('.fm-field-cards').textContent.includes('Test Field'));
  await waitForBoard(doc,'.gt-social-prompt-photo');
  doc.querySelector('.gt-social-prompt-photo').click();await waitForBoard(doc,'dialog textarea');
  const text=doc.querySelector('dialog textarea');
  Object.getOwnPropertyDescriptor(h.window.HTMLTextAreaElement.prototype,'value').set.call(text,'Friday night <img src=x>');
  text.dispatchEvent(new h.window.Event('input',{bubbles:true}));await settle();
  const writes=()=>h.requests.filter(r=>r.method==='POST' && r.path.endsWith('/field-a'));
  assert.equal(writes().length,0);assert.equal(doc.querySelector('img[src=x]'),null);
  doc.querySelector('dialog.gt-new-post button[type=submit]').click();await settle();
  assert.equal(writes().length,1);
  assert.equal(writes()[0].body.body,'Friday night <img src=x>');assert.equal(writes()[0].body.action,'COMMUNITY_POST');
  assert.equal(writes()[0].headers.authorization,'Bearer local-test-token');assert.equal(writes()[0].headers['x-pbn-native-client'],'game-time-controller');
  assert.deepEqual(h.errors,[]);
});

test('a field claim remains pending and never grants publishing access in the client', async t => {
  const hub = baseHub(); hub.owned = [];
  const h = await controllerHarness(hubServer(hub)); t.after(h.close);
  h.api.route('field-hub'); await settle();
  const doc = h.window.document;
  assert.equal(doc.querySelector('[data-fm-action="new-post"]'), null);
  doc.querySelector('[data-fm-action="claim"]').click();
  for (const [name, value] of Object.entries({ fieldId: 'field-a', businessName: 'Test Field LLC', businessEmail: 'owner@example.invalid', businessPhone: '5555551212', relationship: 'Field owner' })) fill(h, '#fmClaimForm [name="' + name + '"]', value);
  submit(h, '#fmClaimForm'); await settle();
  assert.equal(posts(h).length, 1);
  assert.equal(posts(h)[0].body.action, 'REQUEST_CLAIM');
  assert.equal(posts(h)[0].body.fieldId, 'field-a');
  assert.ok(doc.querySelector('.fm-claim-status').textContent.includes('PENDING'));
  assert.equal(doc.querySelector('[data-fm-action="new-post"]'), null);
  assert.equal(doc.querySelector('#fmPostForm'), null);
  assert.deepEqual(h.errors, []);
});

test('editing and unpublishing carry the saved post version instead of creating a new post', async t => {
  const hub = baseHub();
  hub.posts = [{ id: 'draft-a', version: 4, fieldId: fieldA.id, fieldName: fieldA.name, kind: 'UPDATE', title: 'Weekend hours', body: 'Original hours', endsAt: '2099-12-05T20:00:00Z', state: 'DRAFT', updatedAt: '2099-01-01T00:00:00Z' }];
  const h = await controllerHarness(hubServer(hub)); t.after(h.close);
  h.api.route('field-hub'); await settle();h.api.route('settings');await settle();
  const doc = h.window.document;
  doc.querySelector('[data-fm-action="edit"]').click(); await settle();
  fill(h, '#fmPostForm [name="body"]', 'Updated opening hours');
  submit(h, '#fmPostForm');
  doc.querySelector('[data-fm-action="publish"]').click(); await settle();
  assert.equal(posts(h)[0].body.id, 'draft-a'); assert.equal(posts(h)[0].body.version, 4);
  doc.querySelector('[data-fm-action="hide"]').click(); await settle();
  assert.equal(posts(h).length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(posts(h)[1].body)), { action: 'SAVE_POST', id: 'draft-a', version: 5, fieldId: 'field-a', state: 'HIDDEN' });
  assert.ok(doc.querySelector('.fm-post').textContent.includes('Unpublished'));
  assert.deepEqual(h.errors, []);
});

test('late field ownership replies cannot cross an account change', async t => {
  const dom = new JSDOM('<main id="app"></main>'); t.after(() => dom.window.close());
  const stale = deferred(); let actor = 'account-a', draws = 0;
  const manager = createFieldManager({
    root: dom.window.document.querySelector('#app'), stamp: () => actor, changed: () => { draws++; }, navigate: () => {}, events: () => [],
    request: path => path.endsWith('/field-community') ? Promise.resolve({ events: [] }) : actor === 'account-a' ? stale.promise : Promise.resolve({ fields: [], owned: [], claims: [], posts: [] })
  });
  const old = manager.load(); actor = 'account-b';
  assert.equal(manager.snapshot().hub, null);
  await manager.load();
  stale.resolve({ ...baseHub(), owned: [{ ...fieldA, name: 'Previous account private field' }] });
  await old;
  assert.equal(manager.snapshot().hub.owned.length, 0);
  assert.equal(manager.fieldsView().includes('Previous account private field'), false);
  assert.equal(draws, 1);
});

test('venue events and Event Control use shared workspaces while preserving a running match', async t => {
  const remote = [
    { id: 'cup-a', name: 'League A Cup', eventType: 'Paintball tournament', visibility: 'PUBLIC', startDate: '2099-12-05', registrationProfile: { leagueName: 'League A', leagueId: 'league-a' } },
    { id: 'cup-b', name: 'League B Cup', eventType: 'Paintball tournament', visibility: 'PRIVATE', startDate: '2099-12-06', registrationProfile: { leagueName: 'League B', leagueId: 'league-b' } },
    { id: 'challenge-a', name: 'Alpha vs Bravo', eventType: 'Paintball challenge', visibility: 'PRIVATE', startDate: '2099-12-07', canViewEventCode: false, eventCode: 'PRIVATE-INVITE' }
  ];
  const h = await controllerHarness(hubServer(baseHub(), [], remote)); t.after(h.close);
  h.api.route('all-events'); await settle();
  const doc = h.window.document;
  assert.ok(doc.querySelector('[data-event-id="cup-a"]'));assert.ok(doc.querySelector('[data-event-id="cup-b"]'));
  const state=h.local('practice-active'),before=structuredClone(state.controller);
  h.api.route('match-control');await settle();
  assert.equal(doc.querySelector('.desk-page-heading h1').textContent,'Event Control');
  assert.equal(doc.querySelector('[data-event-id="challenge-a"]'),null);
  assert.ok(!doc.body.textContent.includes('PRIVATE-INVITE'));
  doc.querySelector('[data-action="resume-saved-session"][data-event-id="practice-active"]').click();
  assert.ok(doc.querySelector('.arena-controller'));
  assert.equal(state.controller.gameMs, before.gameMs);
  assert.equal(state.controller.phase, before.phase);
  assert.equal(state.controller.activeMatch.leftScore, before.activeMatch.leftScore);
  assert.equal(state.controller.activeMatch.rightScore, before.activeMatch.rightScore);
  assert.deepEqual(h.errors, []);
});

test('the venue Upcoming tab lists each scheduled event with a read-only link', async t => {
  const upcoming = ['My Cup','Visiting League Cup'].map((name,i)=>({id:'event-'+i,name,dateLabel:'Dec 5',startsAt:'2099-12-05T10:00:00Z',eventType:'Tournament',url:'/game-time/app/events/community/'+i}));
  const h=await controllerHarness(communityServer(upcoming),{liveBoard:true});t.after(h.close);
  h.api.route('field-hub');await settle();
  const doc=h.window.document;
  await waitForBoard(doc,'#gt-field-tab-upcoming');
  doc.querySelector('#gt-field-tab-upcoming').click();await waitForBoard(doc,'.gt-venue-event-link');
  const links=[...doc.querySelectorAll('.gt-venue-event-link')];
  assert.equal(links.length,2);assert.match(links[1].href,/community\/1$/);
  assert.equal(doc.querySelectorAll('[data-action="open-remote-event"]').length,0);
  assert.match(doc.body.textContent,/Visiting League Cup/);
  assert.equal(belongsToField({ venue: 'Test Field' }, fieldA, [fieldA, fieldB]), false, 'an ambiguous venue name is never enough');
  assert.deepEqual(h.errors, []);
});



// React commits may arrive after the calendar redraws the surrounding shell.
async function waitForBoard(doc, selector) {
  for(let i=0;i<100;i++){
    if(doc.querySelector(selector))return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.fail('Community did not render '+selector);
}

test('venue Home uses the selected field for its audience, composer, calendar and player page',async t=>{
  const fields=[fieldA,{...fieldB,name:'Second Venue'}];
  const h=await controllerHarness(req=>{
    if(req.path==='/api/fields/hub')return response({fields,owned:fields,claims:[],posts:[]});
    if(req.path.endsWith('/field-bookings'))return response({bookings:[],dateRequests:[]});
    const item=fields.find(f=>req.path.split('/').includes(f.id));
    if(!item)return;
    if(req.path.includes('/field-home/'))return response({...item,teams:3,players:item.id===fieldA.id?0:27});
    if(req.path.endsWith('/activity'))return response({teams:[],upcoming:[],unavailableSources:[]});
    if(req.method==='POST')return response({});
    return response({field:item,canPost:true,viewer:{name:'Tester'},officialPosts:[],communityPosts:[]});
  },{liveBoard:true,startRole:'field'});
  t.after(h.close);
  const doc=h.window.document;
  await waitForBoard(doc,'.vh-compose:not([hidden])');
  assert.equal(doc.querySelector('[data-switch=players] b').textContent,'0');
  const picker=doc.querySelector('[data-home-picker]');
  picker.value='FIELD:field-b';
  picker.dispatchEvent(new h.window.Event('change',{bubbles:true}));
  await waitForBoard(doc,'[data-venue-home=field-b] .vh-compose:not([hidden])');
  assert.equal(doc.querySelector('[data-switch=players] b').textContent,'27');
  assert.equal(doc.querySelector('.vh-tools a').pathname,'/game-time/app/map/communities/field-b');
  assert.equal(doc.querySelector('.vh-community [data-home-id]').dataset.homeId,'field-b');
  doc.querySelector('[data-switch=teams]').click();
  await waitForBoard(doc,'.gt-teams-heading');
  doc.querySelector('.vh-back').click();
  await waitForBoard(doc,'.vh-compose:not([hidden])');
  doc.querySelector('[data-write=post]').click();
  await waitForBoard(doc,'dialog.gt-new-post textarea');
  const input=doc.querySelector('dialog.gt-new-post textarea');
  Object.getOwnPropertyDescriptor(h.window.HTMLTextAreaElement.prototype,'value').set.call(input,'Open play Sunday');
  input.dispatchEvent(new h.window.Event('input',{bubbles:true}));await settle();
  doc.querySelector('dialog.gt-new-post button[type=submit]').click();await settle();
  assert.deepEqual(h.requests.filter(r=>r.method==='POST').map(r=>r.path),['/api/game-time/field-community/field-b']);
  assert.deepEqual(h.errors,[]);
});

test('league Home posts and starts events for the chosen league, never the selected venue', async t => {
  const league = {id:'league-b',name:'Valley League'};
  const h = await controllerHarness(req => {
    if (req.path === '/api/fields/hub') return response(baseHub());
    if (req.path.endsWith('/organizers')) return response({fields:[fieldA],leagues:[{id:'league-a',name:'Other'},league],programs:[]});
    if (req.path.endsWith('/field-bookings')) return response({bookings:[],dateRequests:[
      {id:'confirmed',date:'2099-01-08',status:'Approved',title:'Winter Cup',fieldName:'The Ranch',start:'09:00'},
    ]});
    if (req.path.endsWith('/field-home/league-b')) return response({...league,isLeague:true,players:22,teams:4});
    if (req.path.includes('/field-community/league-')) return response({
      isLeague:true,field:league,canPost:true,viewer:{name:'Tester'},officialPosts:[],communityPosts:[],
    });
  }, {liveBoard:true,startRole:'league'});
  t.after(h.close);
  const doc = h.window.document;
  const picker = doc.querySelector('[data-home-picker]');
  picker.value='LEAGUE:league-b';
  picker.dispatchEvent(new h.window.Event('change',{bubbles:true}));
  await waitForBoard(doc,'[data-venue-home=league-b] .vh-compose:not([hidden])');
  assert.equal(doc.querySelector('.vh-id h1').textContent,'Valley League');
  assert.equal(doc.querySelectorAll('[data-photo]:enabled').length,2);
  assert.deepEqual([...doc.querySelectorAll('.vh-stats b')].map(b=>b.textContent),['22','4','1']);
  assert.match(doc.querySelector('.vh-next').textContent,/Winter Cup.*The Ranch/);
  assert.equal(doc.querySelector('[data-booking-request]').dataset.homeId,'league-b');
  assert.equal(doc.querySelector('.vh-tools a').pathname,'/game-time/app/map/communities/league-b');
  assert.ok(!doc.querySelector('[data-write=poll]'));
  doc.querySelector('[data-write=post]').click();
  const editor=doc.querySelector('dialog.op-panel[open] form');
  assert.equal(editor.elements.author.value,'LEAGUE:league-b');
  editor.elements.search.value='Test City';
  editor.elements.search.dispatchEvent(new h.window.Event('input',{bubbles:true}));
  editor.querySelector('[data-venue=field-a]').click();
  assert.match(editor.querySelector('.op-byline').textContent,/Valley League at Test Field/);
  editor.elements.body.value='Registration opens Friday';
  editor.querySelector('button[type=submit]').click();await settle();
  const writes=h.requests.filter(r=>r.method==='POST');
  assert.deepEqual(writes.map(r=>r.path),['/api/game-time/field-community/league-b']);
  assert.equal(writes[0].body.taggedVenueId,'field-a');
  assert.equal(writes[0].body.body,'Registration opens Friday');
  assert.equal(writes[0].headers.Authorization,'Bearer local-test-token');
  await waitForBoard(doc,'.vh-compose:not([hidden])');
  doc.querySelector('[data-write=event]').click();
  await settle();
  assert.equal(doc.querySelector('#newEventRegistration-organizerKey').value,'LEAGUE:league-b');
  assert.deepEqual(h.errors,[]);
});

test('a returning manager opens the saved league feed even when there are no bookings', async t => {
  const leagues=[{id:'league-a',name:'Example League'},{id:'league-b',name:'Burrball'}];
  const h=await controllerHarness(req=>{
    if(req.path==='/api/fields/hub')return response(baseHub());
    if(req.path.endsWith('/organizers'))return response({fields:[fieldA],leagues,programs:[]});
    if(req.path.endsWith('/field-bookings'))return response({bookings:[],dateRequests:[],customers:[]});
    const item=[...leagues,fieldA].find(x=>req.path.endsWith('/'+x.id));
    if(!item)return;
    const isLeague=item!==fieldA;
    if(req.path.includes('/field-home/'))return response({...item,isLeague,players:2,teams:1});
    const post={id:'post-'+item.id,body:item.name+' news',kind:'OFFICIAL',createdAt:'2026-12-12T18:00:00Z',photoUrls:[],comments:[]};
    return response({field:item,isLeague,canPost:true,viewer:{name:'Tester'},officialPosts:[],communityPosts:[post]});
  },{liveBoard:true,startRole:'league'});
  t.after(h.close);
  const doc=h.window.document;
  const tap=selector=>{
    const button=doc.querySelector(selector);
    assert.ok(button,selector);
    button.click();
  };
  await waitForBoard(doc,'[data-venue-home="league-a"] .vh-compose:not([hidden])');
  assert.deepEqual([...doc.querySelectorAll('.desk-bottom-nav button')].map(b=>b.textContent),['Home','Calendar','Events']);
  tap('.op-header [data-op="menu"]');
  assert.ok(doc.querySelector('.op-drawer [data-op="league"]'));
  assert.ok(doc.querySelector('.op-drawer [data-op="venue"]'));
  tap('.op-shortcuts [data-key="LEAGUE:league-b"]');
  await waitForBoard(doc,'[data-venue-home="league-b"] .vh-compose:not([hidden])');
  assert.equal(h.window.localStorage.getItem('pbn:home-workspace:operator-a'),'LEAGUE:league-b');
  tap('.desk-bottom-nav [data-route="field-bookings"]');
  await waitForBoard(doc,'[data-booking-desk] select[name=scope]');
  assert.equal(doc.querySelector('[data-booking-desk] select').value,'all');
  tap('.desk-bottom-nav [data-route="all-events"]');
  await settle();
  assert.equal(h.api.state.route,'all-events');
  await h.api.ready();
  await waitForBoard(doc,'[data-venue-home="league-b"] .vh-compose:not([hidden])');
  assert.match(doc.querySelector('[data-community-feed-slot]').textContent,/Burrball news/);
  assert.doesNotMatch(doc.querySelector('#app').textContent,/Plan your next event|No confirmed bookings yet|Example League news/);
  tap('.op-header [data-op="menu"]');
  tap('.op-drawer [data-op="all"]');
  await waitForBoard(doc,'[data-op-feed] .op-card');
  assert.match(doc.querySelector('[data-op-feed]').textContent,/Burrball news/);
  assert.match(doc.querySelector('[data-op-feed]').textContent,/Example League news/);
  assert.ok(h.requests.every(r=>r.method==='GET'));
  assert.deepEqual(h.errors,[]);
});
