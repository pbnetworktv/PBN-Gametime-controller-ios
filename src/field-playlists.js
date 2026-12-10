import { shuffledHouseOrder } from './house-order.js';

// Mounted inside Field Manager so account requests use the active controller session.
export function mountFieldPlaylists(root, request, escapeHtml, ownedFields) {
  const path = '/api/game-time/player/field-playlists';
  let tracks = [], playlists = [], version = 0, selected = '', filter = '';
  let busy = false, closed = false, loaded = false, player = null, audioGeneration = 0;
  let houseByField = {}, houseField = 'operator';
  let venues = ownedFields || [];
  let sequence = [], clipEnd = Infinity;
  const h = value => escapeHtml(String(value));
  root.innerHTML = `
    <div class="desk-page-heading"><h1>Field playlists</h1></div>
    <p role="status" data-notice>Loading anthems…</p>
    <button type="button" class="secondary" data-retry hidden>Retry</button>
    <div data-editor hidden>
      <section class="fm-panel fp-controls">
        <label>Playlist<select data-list aria-label="Playlist"></select></label>
        <form data-create><label>New playlist<input name="name" required placeholder="Playlist name"></label><button class="primary">Create playlist</button></form>
        <label>House playlist for<select data-house-field></select></label>
        <button type="button" class="secondary" data-house>Use as house playlist</button>
        <button type="button" class="secondary fp-shuffle" data-shuffle aria-label="Shuffle play" aria-pressed="false">Shuffle play <span data-shuffle-state>Off</span></button>
        <div data-order></div>
      </section>
      <section class="fm-panel fp-preview" hidden><strong data-playing></strong><audio controls preload="metadata"></audio></section>
      <section class="fm-panel"><div class="fp-library"><h2>Anthems</h2><label>Filter<select data-filter aria-label="Filter"></select></label></div><div class="fp-tracks" data-tracks></div></section>
    </div>`;
  const find = selector => root.querySelector(selector);
  const audio = find('audio');
  const notice = message => { find('[data-notice]').textContent = message; };
  const list = () => playlists.find(item => item.id === selected);
  const byId = id => tracks.find(track => track.id === id);
  const option = (id, name) => '<option value="' + h(id) + '">' + h(name) + '</option>';
  const button = (op, id, label, disabled = false) => '<button type="button" class="secondary" data-op="' + op +
    '" data-id="' + h(id) + '"' + (disabled ? ' disabled' : '') + '>' + h(label) + '</button>';
  function draw() {
    const current = list();
    find('[data-list]').innerHTML = playlists.length ? playlists.map(p => option(p.id, p.name)).join('') : option('', 'No playlists yet');
    find('[data-list]').value = selected;
    find('[data-house-field]').innerHTML = option('operator','My controllers') + venues.map(f => option(f.id,f.name)).join('');
    find('[data-house-field]').value = houseField;
    const houseId = houseByField[houseField] || (houseField === 'operator' && playlists.find(p => p.trackIds.length)?.id);
    const assigned = !!current && houseId === current.id;
    find('[data-house]').disabled = !current || assigned;
    find('[data-house]').textContent = assigned ? 'Current house playlist' : 'Use as house playlist';
    const shuffle = find('[data-shuffle]');
    shuffle.disabled = !current;
    shuffle.setAttribute('aria-pressed', String(current?.shuffle === true));
    find('[data-shuffle-state]').textContent = current?.shuffle ? 'On' : 'Off';
    const ids = current?.trackIds || [];
    find('[data-order]').innerHTML = current ? '<h2>' + h(current.name) + '</h2>' + (ids.length ?
      button('queue', '', 'Play playlist', !ids.some(byId)) + '<ol class="fp-order">' + ids.map((id, i) =>
        '<li><span>' + h(byId(id)?.title || 'Unavailable track') + '</span><div>' +
        button('up', id, 'Move up', i === 0) + button('down', id, 'Move down', i === ids.length - 1) + button('remove', id, 'Remove') + '</div></li>').join('') +
      '</ol>' : '<p>Add an anthem below to start this playlist.</p>') : '';
    const visible = tracks.filter(t => !filter || (filter === '$staff' ? t.staffPick : t.genre === filter));
    find('[data-tracks]').innerHTML = visible.map(t =>
      '<article class="fp-track">' + (t.artworkUrl ? '<img loading="lazy" alt="" src="' + h(t.artworkUrl) + '">' : '') +
      '<div><small>' + h(t.genre) + (t.staffPick ? ' · Staff Pick' : '') + '</small><h3>' + h(t.title) + '</h3><div class="fp-buttons">' +
      button('full', t.id, 'Full song') + [30, 60, 120].filter(n => t['start' + n + 'Seconds'] != null).map(n => button(String(n), t.id, n + ' sec')).join('') +
      button('add', t.id, ids.includes(t.id) ? 'Added' : 'Add to playlist', !current || ids.includes(t.id)) + '</div></div></article>').join('') ||
      '<p>No tracks match this filter.</p>';
    find('[data-editor]').hidden = false;
  }
  async function load() {
    busy = true;
    find('[data-retry]').hidden = true;
    try {
      const [data,hub] = await Promise.all([request(path + '?catalog=1'), venues.length ? null : request('/api/fields/hub').catch(() => null)]);
      if (hub?.owned) venues = hub.owned;
      houseByField = data.houseByField || {};
      if (closed) return;
      tracks = data.tracks;
      playlists = data.playlists;
      version = data.version;
      if (!list()) {
        const houseId = houseByField[houseField] || houseByField.operator;
        selected = playlists.find(p => p.id === houseId)?.id || playlists.find(p => p.trackIds.length)?.id || playlists[0]?.id || '';
      }
      find('[data-filter]').innerHTML = option('', 'All tracks') + option('$staff', 'Staff Picks') +
        [...new Set(tracks.map(t => t.genre))].sort().map(g => option(g, g)).join('');
      find('[data-filter]').value = filter;
      loaded = true;
      draw();
      notice('');
    } catch (e) {
      if (!closed) { notice(e.message || 'Could not load playlists.'); find('[data-retry]').hidden = false; }
    } finally { busy = false; }
  }
  async function save(next, nextId = selected) {
    if (!loaded || busy) return false;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    try {
      const saved = await request(path, { method: 'POST', body: JSON.stringify({ playlists: next, version }) });
      if (closed) return false;
      playlists = saved.playlists;
      version = saved.version;
      selected = nextId;
      draw();
      notice('Playlist saved.');
      return true;
    } catch (e) {
      if (closed) return false;
      if (e.status === 409) await load();
      if (!closed) notice(e.message || 'Could not save this playlist.');
      return false;
    } finally { busy = false; root.removeAttribute('aria-busy'); }
  }
  function stopAudio() {
    audioGeneration++;
    audio.onloadedmetadata = audio.onerror = null;
    audio.pause();
    player?.destroy();
    player = null;
    audio.removeAttribute('src');
    audio.load();
    clipEnd = Infinity;
  }
  async function play(track, seconds) {
    stopAudio();
    const generation = audioGeneration;
    const start = seconds ? track['start' + seconds + 'Seconds'] : 0;
    clipEnd = seconds ? start + seconds : Infinity;
    find('.fp-preview').hidden = false;
    find('[data-playing]').textContent = track.title + (seconds ? ' · ' + seconds + ' sec' : '');
    const fail = () => {
      if (closed || generation !== audioGeneration) return;
      sequence = [];
      stopAudio();
      notice('Could not play this anthem. Choose a preview to retry.');
    };
    try {
      audio.onloadedmetadata = () => { if (generation === audioGeneration) audio.currentTime = start; };
      audio.onerror = fail;
      if (/\.m3u8(?:\?|$)/i.test(track.playbackUrl) && !audio.canPlayType('application/vnd.apple.mpegurl')) {
        const moduleUrl = new URL('/game-time/field-playlists/player.mjs', window.location.href);
        const { default: Hls } = await import(moduleUrl.href);
        if (closed || generation !== audioGeneration) return;
        if (!Hls.isSupported()) { fail(); return; }
        player = new Hls();
        player.on(Hls.Events.ERROR, (_, error) => { if (error.fatal) fail(); });
        player.attachMedia(audio);
        player.loadSource(track.playbackUrl);
      } else audio.src = track.playbackUrl;
      await audio.play();
    } catch { fail(); }
  }
  audio.ontimeupdate = () => { if (audio.currentTime >= clipEnd) audio.pause(); };
  audio.onended = () => { const next = sequence.shift(); if (next) void play(next, 0); };
  root.onchange = event => {
    if (busy) { find('[data-list]').value = selected; find('[data-filter]').value = filter; return; }
    if (event.target.matches('[data-list]')) {
      selected = event.target.value;
      sequence = [];
      stopAudio();
      find('.fp-preview').hidden = true;
    }
    if (event.target.matches('[data-house-field]')) houseField = event.target.value;
    if (event.target.matches('[data-filter]')) filter = event.target.value;
    draw();
  };
  root.onsubmit = async event => {
    if (!event.target.matches('[data-create]')) return;
    event.preventDefault();
    const input = event.target.elements.name;
    const name = input.value.trim();
    if (!name || busy) return;
    const entry = { id: crypto.randomUUID(), name, trackIds: [] };
    if (await save([...playlists, entry], entry.id)) input.value = '';
  };
  root.onclick = async event => {
    if (event.target.closest('[data-shuffle]')) {
      const current = list();
      if (!busy && current) await save(playlists.map(p => p === current ? { ...p, shuffle: !p.shuffle } : p));
      return;
    }
    if (event.target.closest('[data-house]') && list() && !busy) {
      busy = true;
      try {
        const result = await request(path,{method:'POST',body:JSON.stringify({action:'set-house',fieldId:houseField,playlistId:selected,version})});
        if (!closed) { version = result.version; houseByField = result.houseByField; draw(); notice('House playlist saved.'); }
      } catch (error) { if (!closed && error.status === 409) await load(); if (!closed) notice(error.message || 'Could not set the house playlist.'); }
      finally { busy = false; }
      return;
    }
    if (event.target.closest('[data-retry]')) { if (!busy) void load(); return; }
    const action = event.target.closest('[data-op]');
    if (!action || busy) return;
    const { op, id } = action.dataset;
    const current = list();
    if (op === 'queue') {
      const ids = current?.trackIds || [];
      sequence = (current?.shuffle ? shuffledHouseOrder(ids) : ids).map(byId).filter(Boolean);
      const first = sequence.shift();
      if (first) void play(first, 0);
    } else if (['full', '30', '60', '120'].includes(op)) {
      sequence = [];
      if (byId(id)) void play(byId(id), op === 'full' ? 0 : Number(op));
    } else if (current) {
      const ids = [...current.trackIds], index = ids.indexOf(id);
      if (op === 'add' && index < 0) ids.push(id);
      else if (op === 'remove' && index >= 0) ids.splice(index, 1);
      else if (op === 'up' && index > 0) [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      else if (op === 'down' && index >= 0 && index < ids.length - 1) [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      else return;
      void save(playlists.map(p => p === current ? { ...p, trackIds: ids } : p));
    }
  };
  void load();
  return () => {
    closed = true;
    sequence = [];
    audio.onended = audio.ontimeupdate = null;
    stopAudio();
    root.onclick = root.onsubmit = root.onchange = null;
  };
}
