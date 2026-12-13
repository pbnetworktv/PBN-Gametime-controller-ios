import { mountPlaylistPlayer, playlistIcon } from './field-playlist-player.js';

// Mounted inside Field Manager so account requests use the active controller session.
export function mountFieldPlaylists(root, request, escapeHtml, ownedFields) {
  const path = '/api/game-time/player/field-playlists';
  let tracks = [], playlists = [], version = 0, selected = '', filter = '';
  let busy = false, closed = false, loaded = false;
  let houseByField = {}, houseField = 'operator';
  let venues = ownedFields || [];
  const h = value => escapeHtml(String(value));
  root.innerHTML = `
    <div class="desk-page-heading"><h1>Field playlists</h1></div>
    <p role="status" data-notice>Loading anthems…</p>
    <button type="button" class="secondary" data-retry hidden>Retry</button>
    <div data-editor hidden>
      <section class="fp-player" aria-label="Music player" hidden></section>
      <section class="fm-panel fp-controls">
        <label>Playlist<select data-list aria-label="Playlist"></select></label>
        <details class="fp-create"><summary>New playlist</summary><form data-create><label>Playlist name<input name="name" required placeholder="Playlist name"></label><button class="primary">Create playlist</button></form></details>
        <label>House playlist for<select data-house-field></select></label>
        <div class="fp-house"><button type="button" class="secondary" data-house>Use as house playlist</button>
        <button type="button" class="secondary fp-shuffle" data-shuffle aria-label="Shuffle play" aria-pressed="false">Shuffle play <span data-shuffle-state>Off</span></button></div>
        <div data-order></div>
      </section>
      <section class="fm-panel"><div class="fp-library"><h2>Anthems</h2><label>Filter<select data-filter aria-label="Filter"></select></label></div><div class="fp-tracks" data-tracks></div></section>
    </div>`;
  const find = selector => root.querySelector(selector);
  const player = mountPlaylistPlayer(root);
  const notice = message => { find('[data-notice]').textContent = message; };
  const list = () => playlists.find(item => item.id === selected);
  const byId = id => tracks.find(track => track.id === id);
  const option = (id, name) => '<option value="' + h(id) + '">' + h(name) + '</option>';
  const button = (op, id, label, disabled = false) => '<button type="button" class="secondary" data-op="' + op +
    '" data-id="' + h(id) + '"' + (disabled ? ' disabled' : '') + '>' + h(label) + '</button>';
  const rowButton = (op, id, label, disabled = false) =>
    '<button type="button" data-op="' + op + '" data-id="' + h(id) + '" aria-label="' + h(label) + '" title="' + h(label) +
    '"' + (disabled ? ' disabled' : '') + '>' + playlistIcon(op === 'track' ? 'play' : op) + '</button>';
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
      '<ol class="fp-order">' + ids.map((id, i) => {
        const song = byId(id), title = song?.title || 'Unavailable track';
        return '<li>' + rowButton('track', id, 'Play ' + title, !song) + '<span class="fp-title">' + h(title) + '</span>' +
          rowButton('up', id, 'Move ' + title + ' up', i === 0) + rowButton('down', id, 'Move ' + title + ' down', i === ids.length - 1) +
          rowButton('remove', id, 'Remove ' + title) + '</li>';
      }).join('') + '</ol>' : '<p>Add an anthem below to start this playlist.</p>') : '';
    player.sync(current, tracks);
    if (!playlists.length) find('.fp-create').open = true;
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
  root.onchange = event => {
    if (!event.target.matches('[data-list],[data-filter],[data-house-field]')) return;
    if (busy) { find('[data-list]').value = selected; find('[data-filter]').value = filter; return; }
    if (event.target.matches('[data-list]')) {
      selected = event.target.value;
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
    if (await save([...playlists, entry], entry.id)) {
      input.value = '';
      find('.fp-create').open = false;
    }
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
    if (!action) return;
    const { op, id } = action.dataset;
    const current = list();
    if (op === 'track') {
      player.select(id);
    } else if (['full', '30', '60', '120'].includes(op)) {
      const song = byId(id);
      if (song) player.preview(song, op === 'full' ? 0 : Number(op));
    } else if (current && !busy) {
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
    player.destroy();
    root.onclick = root.onsubmit = root.onchange = null;
  };
}
