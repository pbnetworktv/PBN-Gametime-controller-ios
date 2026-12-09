import test from 'node:test';
import assert from 'node:assert/strict';
import { controllerHarness, response, settle } from './companion-harness.mjs';

test('a signed-in operator opens playlists in Field Manager and saves the selected anthems', async t => {
  const track = { id: 'track-1', title: 'Midnight Money', genre: 'Electronic', staffPick: true, start30Seconds: 16 };
  let version = 0, playlists = [];
  const h = await controllerHarness(req => {
    if (!req.path.endsWith('/field-playlists')) return;
    assert.equal(req.headers.Authorization, 'Bearer local-test-token');
    if (req.method === 'GET') return response({ tracks: [track], version, playlists });
    assert.equal(req.body.version, version);
    playlists = req.body.playlists;
    return response({ playlists, version: ++version });
  });
  t.after(h.close);
  const doc = h.window.document;
  h.api.route('settings');
  doc.querySelector('[data-route="field-playlists"]').click();
  await settle();
  assert.equal(h.api.state.route, 'field-playlists');
  assert.equal(doc.querySelector('.fp-track h3').textContent, track.title);
  const form = doc.querySelector('[data-create]');
  form.elements.name.value = 'Morning session';
  form.dispatchEvent(new h.window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  doc.querySelector('[data-op="add"]').click();
  await settle();
  assert.equal(playlists.length, 1);
  assert.equal(playlists[0].name, 'Morning session');
  assert.deepEqual(playlists[0].trackIds, [track.id]);
  assert.equal(doc.querySelector('[data-op="add"]').disabled, true);
});
