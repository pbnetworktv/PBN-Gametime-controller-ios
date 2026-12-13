import { shuffledHouseOrder } from './house-order.js';

const paths = {
  play: '<path d="M6 4.5a1 1 0 0 1 1.5-.87l13 7.5a1 1 0 0 1 0 1.74l-13 7.5A1 1 0 0 1 6 19.5z"/>',
  pause: '<rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/>',
  prev: '<path d="M4 5h3v14H4zM20 4v16L8 12z"/>',
  next: '<path d="M17 5h3v14h-3zM4 4v16l12-8z"/>',
  back: '<path d="M5 7a9 9 0 1 1-1.9 8M5 2v5h5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/>',
  note: '<path d="M9 4v11a4 3 0 1 0 2 2.6V9l8-2v6a4 3 0 1 0 2 2.6V1z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  remove: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>',
};
export function playlistIcon(name) {
  const path = name === 'forward' ? '<g transform="translate(24 0) scale(-1 1)">' + paths.back + '</g>' :
    name === 'down' ? '<g transform="rotate(180 12 12)">' + paths.up + '</g>' : paths[name];
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">' + path + '</svg>';
}
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
const control = (name, label) => '<button type="button" data-transport="' + name + '" aria-label="' + label + '">' +
  playlistIcon(name) + (name === 'back' || name === 'forward' ? '<b aria-hidden="true">10</b>' : '') + '</button>';

export function mountPlaylistPlayer(root) {
  const panel = root.querySelector('.fp-player');
  panel.innerHTML = `
    <audio preload="metadata"></audio>
    <div class="fp-now">
      <div class="fp-art">${playlistIcon('note')}<img alt="" hidden></div>
      <div class="fp-song" aria-live="polite"><small data-context></small><strong data-playing></strong></div>
      ${control('close', 'Close preview')}
    </div>
    <div class="fp-progress">
      <span data-elapsed>0:00</span>
      <input type="range" min="0" max="0" value="0" step="0.1" aria-label="Seek in track" disabled>
      <span data-duration>–:––</span>
    </div>
    <div class="fp-transport">
      ${control('prev', 'Previous track')}${control('back', 'Back 10 seconds')}${control('play', 'Play playlist')}
      ${control('forward', 'Forward 10 seconds')}${control('next', 'Next track')}
    </div>
    <div role="status" class="fp-error"></div>`;
  const find = selector => panel.querySelector(selector);
  const btn = name => find('[data-transport="' + name + '"]');
  const audio = find('audio'), slider = find('input'), cover = find('img'), error = find('.fp-error');
  let queue = [], index = 0, playlist, preview = null;
  let hls, generation = 0, attempt = 0, attached = false, playing = false, ended = false;
  let offset = 0, dragging = false;
  const track = () => preview?.track || queue[index];
  const start = () => preview?.start || 0;
  const length = () => {
    const duration = attached && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track()?.durationSeconds;
    const seconds = preview?.seconds;
    return duration ? Math.max(0, Math.min(duration - start(), seconds || Infinity)) : seconds || 0;
  };
  cover.onerror = () => { cover.hidden = true; };

  function progress() {
    const total = length();
    const position = Math.max(0, Math.min(offset, total || Infinity));
    slider.disabled = btn('back').disabled = btn('forward').disabled = !total;
    slider.max = String(total);
    if (!dragging) slider.value = String(position);
    const elapsed = clock(position), duration = total ? clock(total) : '–:––';
    slider.style.setProperty('--progress', (total ? position / total * 100 : 0) + '%');
    slider.setAttribute('aria-valuetext', total ? elapsed + ' of ' + duration : elapsed);
    find('[data-elapsed]').textContent = elapsed;
    find('[data-duration]').textContent = duration;
  }
  function label(button, text, active) {
    button.setAttribute('aria-label', text);
    if (button.dataset.playing !== String(active)) {
      button.dataset.playing = String(active);
      button.innerHTML = playlistIcon(active ? 'pause' : 'play');
    }
  }
  function draw() {
    const song = track();
    panel.hidden = !song;
    btn('close').hidden = !preview;
    btn('prev').disabled = !!preview || index === 0;
    btn('next').disabled = !!preview || index >= queue.length - 1;
    const context = preview ? (preview.seconds ? preview.seconds + ' sec preview' : 'Full song preview') :
      playlist?.name + ' · ' + (index + 1) + ' of ' + queue.length;
    find('[data-context]').textContent = context;
    find('[data-playing]').textContent = song?.title || '';
    if (cover.getAttribute('src') !== (song?.artworkUrl || null)) {
      cover.hidden = !song?.artworkUrl;
      if (song?.artworkUrl) cover.src = song.artworkUrl;
      else cover.removeAttribute('src');
    }
    label(btn('play'), playing ? 'Pause' : ended ? 'Replay' : attached ? 'Resume' : preview ? 'Play preview' : 'Play playlist', playing);
    for (const button of root.querySelectorAll('[data-op="track"]')) {
      const current = !preview && song?.id === button.dataset.id;
      button.closest('li').classList.toggle('fp-current', current);
      const title = button.closest('li').querySelector('.fp-title').textContent;
      label(button, (current && playing ? 'Pause ' : 'Play ') + title, current && playing);
    }
    progress();
  }

  // Keep one audio element for iOS. Invalidate pending imports and play promises on a source change.
  function reset() {
    generation++;
    attempt++;
    audio.onloadedmetadata = audio.ondurationchange = audio.ontimeupdate = null;
    audio.onpause = audio.onplaying = audio.onended = audio.onerror = null;
    if (attached) {
      audio.pause();
      hls?.destroy();
      hls = null;
      audio.removeAttribute('src');
      audio.load();
    }
    attached = playing = ended = dragging = false;
    offset = 0;
    error.textContent = '';
  }
  function seek(value) {
    const wasEnded = ended;
    offset = Math.max(0, Math.min(value, length()));
    ended = false;
    if (attached && audio.readyState >= 1) audio.currentTime = start() + offset;
    if (wasEnded) draw();
    else progress();
  }
  function pause() {
    attempt++;
    playing = false;
    audio.pause();
    draw();
  }
  function finish() {
    if (ended) return;
    if (!preview && index + 1 < queue.length) return choose(index + 1);
    ended = true;
    offset = length();
    pause();
  }
  function fail(id) {
    if (id !== generation) return;
    reset();
    error.textContent = 'Could not play this song. Tap play to retry.';
    draw();
  }
  async function resume() {
    const id = generation, token = ++attempt;
    playing = true;
    draw();
    try {
      await audio.play();
    } catch {
      if (token === attempt) fail(id);
    }
  }
  async function play() {
    if (!track()) return;
    if (ended && !preview) return choose(0);
    if (ended || (length() && offset >= length())) seek(0);
    if (attached) return resume();
    const id = generation;
    const url = track().playbackUrl;
    error.textContent = '';
    playing = true;
    draw();
    try {
      let Hls;
      if (/\.m3u8(?:\?|$)/i.test(url) && !audio.canPlayType('application/vnd.apple.mpegurl')) {
        const moduleUrl = new URL('/game-time/field-playlists/player.mjs', window.location.href);
        Hls = (await import(moduleUrl.href)).default;
        if (id !== generation) return;
        if (!Hls.isSupported()) return fail(id);
      }
      attached = true;
      audio.onloadedmetadata = () => {
        if (start() || offset) audio.currentTime = start() + offset;
        progress();
      };
      audio.ondurationchange = progress;
      audio.ontimeupdate = () => {
        if (ended || audio.readyState < 1) return;
        const elapsed = Math.max(0, audio.currentTime - start());
        if (preview?.seconds && audio.currentTime >= start() + preview.seconds) return finish();
        if (dragging) return;
        offset = elapsed;
        progress();
      };
      audio.onended = () => { if (audio.ended) finish(); };
      audio.onpause = () => { if (audio.paused && playing) { playing = false; draw(); } };
      audio.onplaying = () => { if (!audio.paused && !playing) { playing = true; draw(); } };
      audio.onerror = () => fail(id);
      if (Hls) {
        hls = new Hls();
        hls.on(Hls.Events.ERROR, (_, e) => { if (e.fatal) fail(id); });
        hls.attachMedia(audio);
        hls.loadSource(url);
      } else audio.src = url;
      if (id === generation) await resume();
    } catch { fail(id); }
  }
  function choose(i) {
    if (!queue[i]) return;
    reset();
    preview = null;
    index = i;
    void play();
  }
  function toggle() {
    if (!playing) void play();
    else if (attached) pause();
    else { reset(); draw(); }
  }
  panel.onclick = event => {
    switch (event.target.closest('button')?.dataset.transport) {
      case 'play': toggle(); break;
      case 'prev': choose(index - 1); break;
      case 'next': choose(index + 1); break;
      case 'back': seek(offset - 10); break;
      case 'forward': seek(offset + 10); break;
      case 'close': reset(); preview = null; draw(); break;
    }
  };
  slider.oninput = () => { dragging = true; offset = slider.valueAsNumber; progress(); };
  slider.onchange = () => { dragging = false; seek(slider.valueAsNumber); };
  slider.onpointercancel = slider.onblur = () => { if (dragging) slider.onchange(); };
  return {
    sync(current, tracks) {
      const changed = playlist?.id !== current?.id;
      const oldId = queue[index]?.id;
      const available = new Map(tracks.map(t => [t.id, t]));
      const ids = (current?.trackIds || []).filter(id => available.has(id));
      if (changed) { reset(); preview = null; }
      if (changed || current?.shuffle !== playlist?.shuffle ||
          ids.length !== playlist?.ids.length || ids.some((id, i) => id !== playlist.ids[i])) {
        const keep = !changed && ids.includes(oldId) && (attached || playing || offset || preview);
        if (!keep && !preview && !changed) reset();
        let order = ids;
        if (current?.shuffle) {
          const retained = !changed && playlist?.shuffle ? queue.map(t => t.id).filter(id => ids.includes(id)) : [];
          order = [...retained, ...shuffledHouseOrder(ids.filter(id => !retained.includes(id)))];
          if (keep && !retained.length) order = [oldId, ...order.filter(id => id !== oldId)];
        }
        queue = order.map(id => available.get(id));
        index = keep ? order.indexOf(oldId) : 0;
        playlist = { ...current, ids };
      }
      draw();
    },
    select(id) {
      const i = queue.findIndex(t => t.id === id);
      if (i === index && !preview && !ended) toggle();
      else choose(i);
    },
    preview(song, seconds) {
      reset();
      preview = { track:song, seconds, start:seconds ? song['start' + seconds + 'Seconds'] : 0 };
      void play();
    },
    destroy() {
      reset();
      panel.onclick = slider.oninput = slider.onchange = slider.onpointercancel = slider.onblur = null;
    },
  };
}
