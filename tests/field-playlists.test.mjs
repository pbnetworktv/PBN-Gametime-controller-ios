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

async function playback(t, shuffle = false) {
  const tracks = ['a','b','c'].map(id => ({
    id, title:'Song '+id, genre:'Dance', playbackUrl:'https://media.invalid/'+id+'.m3u8',
    durationSeconds:210, start30Seconds:43.76, start60Seconds:24.36, start120Seconds:12
  }));
  let playlists = [{id:'p', name:'House Mix', trackIds:['a','missing','b','c'], shuffle},
    {id:'p2', name:'Other', trackIds:['b']}];
  const h = await controllerHarness(req => {
    if (!req.path.endsWith('/field-playlists')) return;
    if (req.method === 'POST') playlists = req.body.playlists;
    return response({playlists, tracks, version:1});
  });
  t.after(h.close);
  h.api.route('field-playlists');
  await settle();
  const {window} = h;
  const q = selector => window.document.querySelector(selector);
  const audio = q('.fp-player audio');
  let paused = true, ended = false;
  Object.defineProperties(audio,{
    paused:{get:()=>paused}, ended:{get:()=>ended},
    readyState:{get:()=>audio.hasAttribute('src') ? 4 : 0},duration:{get:()=>210}
  });
  const fire = (node,type) => node.dispatchEvent(new window.Event(type,{bubbles:true}));
  audio.canPlayType = () => 'probably';
  audio.load = () => { audio.currentTime=0; ended=false; };
  audio.play = async () => {
    if (!audio.dataset.started || audio.dataset.started !== audio.src) {
      audio.dataset.started=audio.src;
      fire(audio,'loadedmetadata');
    }
    paused=false;ended=false;fire(audio,'playing');
  };
  audio.pause = () => { paused=true;fire(audio,'pause'); };
  const slider = q('.fp-player input');
  const seek = n => {slider.value=String(n);fire(slider,'input');fire(slider,'change');};
  const finish = () => {ended=true;paused=true;fire(audio,'ended');};
  const tap = name => q('[data-transport="'+name+'"]').click();
  return {h,q,audio,slider,seek,finish,tap,fire};
}

test('seek, pause, resume, row selection, previous, next and end of queue',async t=>{
  const {q,audio,slider,seek,finish,tap,fire} = await playback(t);
  assert.equal(audio.hasAttribute('src'),false);
  assert.ok(q('[data-id="missing"][data-op="track"]').disabled);
  seek(25); tap('play'); assert.equal(audio.currentTime,25);
  audio.currentTime=65;fire(audio,'timeupdate');
  assert.equal(q('[data-elapsed]').textContent,'1:05');
  tap('play');seek(76.5);assert.ok(audio.paused);assert.equal(audio.currentTime,76.5);
  tap('forward');assert.equal(audio.currentTime,86.5);
  tap('back');assert.equal(slider.value,'76.5');
  tap('play');assert.equal(audio.currentTime,76.5);assert.ok(!audio.paused);
  tap('next');assert.match(audio.src,/b\.m3u8$/);
  tap('prev');assert.match(audio.src,/a\.m3u8$/);
  q('[data-id="b"][data-op="track"]').click();
  assert.equal(q('[data-playing]').textContent,'Song b');
  finish();assert.match(audio.src,/c\.m3u8$/);
  assert.ok(q('[data-transport=next]').disabled);
  finish();assert.equal(q('[data-transport=play]').ariaLabel,'Replay');
  tap('play');assert.match(audio.src,/a\.m3u8$/);
});

test('seek and replay are relative to each preview and never start another song',async t=>{
  const {q,audio,slider,seek,tap,fire} = await playback(t);
  for(const [seconds,start] of [[30,43.76],[60,24.36],[120,12]]){
    q('[data-op="'+seconds+'"]').click();
    assert.equal(Number(slider.max),seconds);
    assert.equal(audio.currentTime,start);
    seek(5);tap('back');assert.equal(audio.currentTime,start);
    seek(seconds-1);tap('forward');
    assert.equal(audio.currentTime,start+seconds);
    fire(audio,'timeupdate');assert.ok(audio.paused);
    tap('play');assert.equal(audio.currentTime,start);
    assert.equal(q('[data-transport=next]').disabled,true);
    tap('close');delete audio.dataset.started;
    assert.equal(audio.hasAttribute('src'),false);
  }
});

test('shuffle navigation is stable through edits and changing playlists stops the old audio',async t=>{
  const {q,audio,seek,tap,fire,h} = await playback(t,true);
  tap('play');const first=audio.src;
  tap('next');const second=audio.src;
  tap('next');assert.equal(new Set([first,second,audio.src]).size,3);
  tap('prev');assert.equal(audio.src,second);seek(37);
  q('[data-op="down"][data-id="a"]').click();await settle();
  assert.equal(audio.src,second);assert.equal(audio.currentTime,37);
  tap('prev');assert.equal(audio.src,first);
  q('[data-list]').value='p2';fire(q('[data-list]'),'change');
  assert.ok(audio.paused);assert.ok(!audio.hasAttribute('src'));
  tap('play');h.api.route('settings');await settle();
  assert.ok(audio.paused);assert.ok(!audio.hasAttribute('src'));
  assert.deepEqual(h.errors,[]);
});

test('late play rejection cannot cancel a newer track and errors can be retried',async t=>{
  const {q,audio,tap,fire} = await playback(t);
  const play = audio.play;
  let reject;
  audio.play = () => new Promise((_,fail)=>{reject=fail});
  tap('play');audio.play=play;tap('next');
  reject(Error('Interrupted'));await settle();
  assert.ok(!audio.paused);assert.equal(q('.fp-error').textContent,'');
  fire(audio,'error');assert.match(q('.fp-error').textContent,/retry/);
  tap('play');assert.equal(q('.fp-error').textContent,'');assert.ok(!audio.paused);
});
