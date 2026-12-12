import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldWelcomeView, bindFieldWelcome } from '../src/field-welcome.js';

test('field and league workspaces are available before a demo is used', () => {
  const view = fieldWelcomeView();
  assert.match(view, /data-action="select-start-role" data-start-role="field"/);
  assert.match(view, /data-action="select-start-role" data-start-role="league"/);
  assert.match(view, /href="\/game-time\/app\/controller"/);
  assert.equal((view.match(/data-topic-key=/g) || []).length, 3);
  assert.match(view, /data-example="play">/);
  assert.match(view, /data-example="event" hidden/);
  assert.match(view, /data-example="live" hidden/);
});

test('sample choices are reversible, independent of operator state and local to a single visit', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM(fieldWelcomeView());
  const doc = dom.window.document;
  const get = selector => doc.querySelector(selector);
  const click = selector => get(selector).click();
  bindFieldWelcome(get('.fm-welcome'));
  try {
    click('[data-vote="1"]');
    assert.equal(get('[data-vote="1"] b').textContent, '9 votes');
    click('[data-vote="0"]');
    assert.equal(get('[data-vote="1"] b').textContent, '8 votes');
    assert.equal(get('[data-vote="0"] b').textContent, '17 votes');
    click('[data-vote="0"]');
    assert.match(get('[data-tally]').textContent, /^24 votes/);
    click('[data-topic-key="event"]');
    click('[data-draw]');
    assert.equal(get('.fw-draw').hidden, false);
    assert.equal(get('.fw-teams').hidden, true);
    click('[data-draw]');
    assert.equal(get('.fw-teams').hidden, false);
    click('[data-topic-key="live"]');
    click('[data-score="1"]');
    assert.equal(get('.fw-board div:last-child strong').textContent, '3');
    assert.equal(get('[data-phase]').textContent, 'Break clock');
    assert.equal(get('[data-score="0"]').disabled, true);
    click('[data-again]');
    assert.equal(get('[data-clock]').textContent, '04:32');
    click('[data-score="0"]');
    click('[data-topic-key="play"]');
    assert.equal(get('[data-phase]').textContent, 'Game clock');
    assert.equal(get('.fw-board strong').textContent, '2');
    assert.equal(get('[data-score="0"]').disabled, false);
    assert.equal(get('[data-example="play"]').hidden, false);
  } finally {
    click('[data-again]');
    dom.window.close();
  }
});
