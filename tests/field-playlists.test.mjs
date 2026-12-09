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

test('house shuffle opens on the assigned playlist and persists after leaving the editor', async t => {
  let playlists = [
    {id:'warmup', name:'Warmup', trackIds:['a']},
    {id:'finals', name:'Finals', trackIds:['b','a']}
  ];
  let version = 4;
  const h = await controllerHarness(req => {
    if (!req.path.endsWith('/field-playlists')) return;
    if (req.method === 'POST') {
      assert.equal(req.body.version, version);
      playlists = req.body.playlists;
      version++;
    }
    return response({playlists, version, tracks:[], houseByField:{operator:'finals'}});
  });
  t.after(h.close);
  const doc = h.window.document;
  const open = async () => {h.api.route('field-playlists'); await settle();};
  const toggle = () => doc.querySelector('[data-shuffle]');
  await open();
  assert.equal(doc.querySelector('[data-list]').value, 'finals');
  assert.equal(toggle().getAttribute('aria-pressed'), 'false');
  toggle().click(); await settle();
  assert.equal(playlists[1].shuffle, true);
  assert.deepEqual(playlists[1].trackIds, ['b','a']);
  assert.equal(playlists[0].shuffle, undefined);
  h.api.route('settings'); await open();
  assert.equal(toggle().getAttribute('aria-pressed'), 'true');
  toggle().click(); await settle();
  assert.equal(playlists[1].shuffle,false);
});
