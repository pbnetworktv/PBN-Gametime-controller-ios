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

test('verified field owners preview a community update before publishing with native authentication', async t => {
  const h = await controllerHarness(hubServer()); t.after(h.close);
  h.api.route('field-hub'); await settle();
  let doc = h.window.document;
  assert.equal(doc.querySelector('.desk-page-heading h1').textContent, 'Venues & community');
  assert.ok(doc.querySelector('.fm-field-cards').textContent.includes('Test Field'));
  doc.querySelector('[data-fm-action="new-post"]').click();
  fill(h, '#fmPostForm [name="title"]', 'Friday night <img src=x>');
  fill(h, '#fmPostForm [name="body"]', 'Open play & community news.');
  fill(h, '#fmPostForm [name="endsAt"]', '2099-12-05T20:00');
  submit(h, '#fmPostForm');
  assert.ok(doc.querySelector('.fm-publish-review'));
  assert.equal(posts(h).length, 0, 'reviewing does not publish');
  assert.equal(doc.querySelector('img[src=x]'), null);
  doc.querySelector('[data-fm-action="publish"]').click();
  await settle();
  assert.equal(posts(h).length, 1);
  const saved = posts(h)[0];
  assert.equal(saved.body.action, 'SAVE_POST');
  assert.equal(saved.body.fieldId, fieldA.id);
  assert.equal(saved.body.kind, 'UPDATE');
  assert.equal(saved.body.state, 'PUBLISHED');
  assert.equal(saved.body.startsAt, null);
  assert.equal(saved.headers.Authorization, 'Bearer local-test-token');
  assert.equal(saved.headers['X-PBN-Native-Client'], 'game-time-controller');
  assert.ok(doc.querySelector('.fm-post').textContent.includes('Friday night <img src=x>'));
  assert.equal(doc.querySelector('img[src=x]'), null);
  assert.deepEqual(h.errors, []);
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
  h.api.route('field-hub'); await settle();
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

test('league filters and Match Control use shared workspaces while preserving a running match', async t => {
  const remote = [
    { id: 'cup-a', name: 'League A Cup', eventType: 'Paintball tournament', visibility: 'PUBLIC', startDate: '2099-12-05', registrationProfile: { leagueName: 'League A', leagueId: 'league-a' } },
    { id: 'cup-b', name: 'League B Cup', eventType: 'Paintball tournament', visibility: 'PRIVATE', startDate: '2099-12-06', registrationProfile: { leagueName: 'League B', leagueId: 'league-b' } },
    { id: 'challenge-a', name: 'Alpha vs Bravo', eventType: 'Paintball challenge', visibility: 'PRIVATE', startDate: '2099-12-07', canViewEventCode: false, eventCode: 'PRIVATE-INVITE' }
  ];
  const h = await controllerHarness(hubServer(baseHub(), [], remote)); t.after(h.close);
  h.api.route('event-library'); await settle();
  const doc = h.window.document;
  doc.querySelector('[data-action="filter-manager-league"][data-league="league-a"]').click();
  assert.deepEqual([...doc.querySelectorAll('.desk-record:not([hidden])')].map(row => row.dataset.deskEvent), ['cup-a']);
  const state = h.local('practice-active'), before = structuredClone(state.controller);
  h.api.route('match-control'); await settle();
  assert.equal(doc.querySelector('.desk-page-heading h1').textContent, 'Match Control');
  doc.querySelector('[data-action="filter-manager-matches"][data-kind="challenge"]').click();
  assert.deepEqual([...doc.querySelectorAll('[data-manager-match]')].map(row => row.dataset.managerMatch), ['challenge-a']);
  assert.ok(!doc.body.textContent.includes('PRIVATE-INVITE'));
  doc.querySelector('.desk-resume [data-route="live-controller"]').click();
  assert.ok(doc.querySelector('.arena-controller'));
  assert.equal(state.controller.gameMs, before.gameMs);
  assert.equal(state.controller.phase, before.phase);
  assert.equal(state.controller.activeMatch.leftScore, before.activeMatch.leftScore);
  assert.equal(state.controller.activeMatch.rightScore, before.activeMatch.rightScore);
  assert.deepEqual(h.errors, []);
});

test('field schedules keep other organizers read-only and avoid duplicating an owned event', async t => {
  const own = { id: 'mine', name: 'My Cup', fieldId: 'field-a', venue: 'Test Field', eventType: 'Paintball tournament', startDate: '2099-12-05', startTime: '10:00', visibility: 'PRIVATE' };
  const feed = [
    { id: 'pbn:mine', name: 'My Cup', fieldId: 'field-a', startsAt: '2099-12-05T10:00:00', eventUrl: 'https://www.pbnetwork.tv/game-time/app/events/community/mine' },
    { id: 'pbn:public', name: 'Visiting League Cup', fieldId: 'field-a', startsAt: '2099-12-06T10:00:00', eventUrl: 'https://www.pbnetwork.tv/game-time/app/events/community/public' },
    { id: 'pbn:elsewhere', name: 'Other Venue Cup', fieldId: 'field-b', startsAt: '2099-12-06T10:00:00' }
  ];
  const h = await controllerHarness(hubServer(baseHub(), feed, [own])); t.after(h.close);
  h.api.route('field-hub'); await settle();
  const doc = h.window.document;
  assert.equal(doc.querySelectorAll('.fm-field-event').length, 2);
  assert.equal(doc.querySelectorAll('.fm-field-event [data-action="open-remote-event"]').length, 1);
  assert.equal(doc.querySelector('.fm-field-event [data-event-id="public"]'), null);
  assert.ok(doc.querySelector('.fm-field-event a[href$="/public"]'));
  assert.equal(doc.querySelector('.fm-workspace').textContent.includes('Other Venue Cup'), false);
  assert.equal(belongsToField({ venue: 'Test Field' }, fieldA, [fieldA, fieldB]), false, 'an ambiguous venue name is never enough');
  assert.deepEqual(h.errors, []);
});

