import assert from 'node:assert/strict';
import test from 'node:test';
import {controllerHarness, response, settle} from './companion-harness.mjs';

test('private game day reviews two decks and saves without publishing', async t => {
  const h = await controllerHarness();
  t.after(h.close);
  const doc = h.window.document;
  doc.querySelector('[data-action="game-day"]').click();
  const root = doc.querySelector('dialog[open] > div').shadowRoot;
  const field = id => root.getElementById(id);
  field('name').value = 'Practice Cup';
  field('venue').value = 'Home field';
  field('start').value = '09:00';
  field('mode').value = 'pairs';
  field('mode').dispatchEvent(new h.window.Event('change'));
  field('draw').value = 'D4: North vs South | D5: East vs West';
  field('submit').click();
  assert.match(field('review').textContent, /North vs South/);
  field('submit').click();
  await settle();
  const s = h.api.state;
  assert.equal(s.event.name, 'Practice Cup', field('issue').textContent);
  assert.equal(s.event.visibility, 'PRIVATE');
  assert.deepEqual(Array.from(s.schedule, m=>m.deck), ['A','B']);
  assert.ok(doc.querySelector('[data-action="run-event"]'));
  assert.ok(h.requests.every(r=>r.method==='GET'));
  assert.deepEqual(h.errors, []);
});

test('schedule library reads through signed-in native transport', async t => {
  const path = '/api/game-time/player/schedule-library';
  const h = await controllerHarness(req=>req.path===path ? response({items:[],version:1}) : undefined);
  t.after(h.close);
  h.window.document.querySelector('[data-action="schedule-library"]').click();
  await settle();
  assert.ok(h.requests.some(r=>r.path===path && r.method==='GET'));
  assert.deepEqual(h.errors, []);
});
