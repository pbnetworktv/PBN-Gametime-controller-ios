import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { controllerHarness } from './companion-harness.mjs';

const ui = await readFile(new URL('../native/controller-audio/venue-ui.js', import.meta.url), 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function setup(t, plugin) {
  const dom = new JSDOM('<main></main>', { url: 'https://field.test', runScripts: 'outside-only', pretendToBeVisual: true });
  const win = dom.window;
  const host = win.document.querySelector('main');
  const events = new Map();
  const state = { version: 1, external: true, output: 'Test PA', active: false };
  const calls = [];
  const native = {
    openVenue: async () => state, venueStatus: async () => state, venueSettings: async () => {},
    addListener: async (key, handler) => { events.set(key, handler); return { remove() { events.delete(key); } }; },
    beginMic: async ({hold}) => { calls.push('begin'); return {...state, active: true, hold}; },
    releaseMic: async () => { calls.push('release'); }, closeVenue: async () => { calls.push('close'); },
    ...plugin
  };
  const mount = win.eval(ui.replaceAll('export function','function') + '\nmountVenueAudio');
  const close = mount(host, { native: plugin === null ? null : native, authorized: () => true, testBuzzer: async () => {} });
  t.after(() => { close(); win.close(); });
  const button = host.shadowRoot.querySelector('[data-talk]');
  function key(type) { button.dispatchEvent(new win.KeyboardEvent(type, {key:' ', bubbles:true, composed:true})); }
  return {calls, win, state, events, button, host, key};
}

test('operator hold transmits, displays input level and releases on blur or loss of the speaker', async t => {
  const h = setup(t);
  await wait(0);
  assert.equal(h.button.hidden, false);
  assert.deepEqual(h.calls, []);
  h.key('keydown'); await wait(180);
  assert.equal(h.button.getAttribute('aria-pressed'), 'true');
  h.events.get('venueLevel')({level:0.7});
  assert.equal(h.button.querySelector('meter').value, 0.7);
  h.win.dispatchEvent(new h.win.Event('blur'));
  assert.deepEqual(h.calls, ['begin','release']);
  assert.equal(h.button.querySelector('meter').value, 0);
  h.key('keydown'); await wait(180);
  h.events.get('venueState')({...h.state, external:false, output:'iPhone'});
  assert.ok(h.button.disabled);
  assert.equal(h.button.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(h.calls, ['begin','release','begin','release']);
});

test('a response arriving after release never reopens the mic', async t => {
  let answer;
  const h=setup(t,{beginMic:({hold})=>new Promise(resolve=>{answer=()=>resolve({...h.state,active:true,hold});})});
  await wait(0);
  h.key('keydown'); h.key('keyup'); await wait(180);
  assert.equal(answer, undefined);
  h.key('keydown'); await wait(180); h.key('keyup');
  assert.deepEqual(h.calls,['release']);
  answer(); await wait(0);
  assert.equal(h.button.getAttribute('aria-pressed'),'false');
});

test('web explains native PA support and never opens a microphone', t => {
  const h = setup(t,null);
  h.host.shadowRoot.querySelector('[data-settings]').click();
  assert.match(h.host.shadowRoot.querySelector('[data-compat]').textContent,/iPhone app/);
  assert.ok(h.button.hidden);
});

test('Field Manager mounts venue controls only in an authorized workspace',async t=>{
  const h=await controllerHarness();t.after(h.close);
  h.local(); h.api.route('live-controller');
  const controls=()=>[...h.window.document.querySelectorAll('div')].some(node=>node.shadowRoot?.querySelector('[data-settings]'));
  assert.ok(controls());
  h.api.state.authMode='practice'; h.api.route('live-controller');
  assert.equal(controls(),false);
  h.api.route('learning-center'); assert.equal(controls(),false);
});

test('slider responds to touch drags, releases capture, saves mute and supports keyboard', async t=>{
 const levels=[];
 const h=setup(t,{venueSettings:async prefs=>levels.push(prefs.music)});
 await wait(0);
 const root=h.host.shadowRoot;
 root.querySelector('[data-settings]').click();
 const slider=root.querySelector('input[name=music]');
 slider.getBoundingClientRect=()=>({left:20,width:200});
 slider.setPointerCapture=()=>{};
 const send=(name,x)=>slider.dispatchEvent(Object.assign(new h.win.MouseEvent(name,{clientX:x,bubbles:true,cancelable:true}),{pointerId:1}));
 send('pointerdown',70);assert.equal(levels.at(-1),.25);
 send('pointermove',170);assert.equal(levels.at(-1),.75);
 send('pointerup',0);send('pointermove',220);assert.equal(levels.at(-1),0);
 assert.equal(JSON.parse(h.win.localStorage.getItem('pbn.venue.audio.v1')).music,0);
 slider.value='40';slider.dispatchEvent(new h.win.Event('input',{bubbles:true}));
 assert.equal(levels.at(-1),.4);
});

test('a late frame charges elapsed point time once and keeps the break deadline',async t=>{
 const h=await controllerHarness();t.after(h.close);
 const s=h.local();h.api.route('live-controller');
 const start=h.window.Date.now();
 h.window.Date.now=()=>start+10723;
 Object.assign(s.controller,{phase:'BREAK_RUNNING',gameMs:60000,breakMs:200,activeAnchor:{kind:'break',startedAt:start,startingMs:10000}});
 h.api.updateClocks();
 assert.equal(s.controller.phase,'POINT_LIVE');
 assert.equal(s.controller.activeAnchor.startedAt,start+10000);
 assert.equal(s.controller.gameMs,59277);
 h.api.updateClocks();assert.equal(s.controller.gameMs,59277);
});
