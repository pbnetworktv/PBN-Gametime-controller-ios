import assert from 'node:assert/strict';
import test from 'node:test';
import { controllerHarness, response, settle } from './companion-harness.mjs';

test('league-only operators can open bookings from the dashboard and keep a draft during a refresh', async t => {
  const server = req => {
    if (req.path.endsWith('/organizers')) return response({fields:[],leagues:[{id:'airsoft-series',name:'Airsoft Series'}]});
    if (req.path.includes('/field-bookings')) return response({bookings:[],customers:[],sharing:'',next:''});
  };
  const h = await controllerHarness(server);
  t.after(h.close);
  const doc = h.window.document;
  h.api.route('command-home');
  await settle();
  doc.querySelector('.fm-home-up [data-route="field-bookings"]').click();
  await settle();
  assert.match(doc.querySelector('[data-booking-desk]').textContent, /Airsoft Series/);
  doc.querySelector('[data-crm="new"]').click();
  const draft=doc.querySelector('[data-booking] [name="title"]');
  draft.value='Airsoft finals';
  await h.api.refreshRemoteEvents();
  await settle();
  assert.equal(doc.querySelector('[data-booking] [name="title"]').value,'Airsoft finals');
  assert.equal(doc.querySelector('[data-booking] [name="kind"]').value,'Tournament');
});
