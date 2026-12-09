import { shuffledHouseOrder } from './house-order.js';

// Only the operator's controller owns this player. Clock edits never change song identity.
export function createBreakMusic({load, loadHls, onActive = (_playing) => {}}) {
  let scope = '', data, retryAt = 0, loading = false, generation = 0;
  let queue = [], houseQueue = [], lastHouseId = null, winnerTurns = new Map(), failed = new Set();
  let audio, player, current, clipEnd = Infinity, playing = false, unlocked = false;
  let running = false, remaining = 0, volume = 1, calls = 0, blocked = false;
  let context, gain, fadeGain, fadeDeadline, source, disposed = false;
  const quiet = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

  function setPlaying(value) {
    if (playing !== value) { playing = value; onActive(value); }
  }
  function fadeFraction() {
    return Math.min(1, Math.max(0, (remaining - 10000) / 5000));
  }
  function mix() {
    const level = volume * (calls ? 0.16 : 1);
    if (gain) gain.gain.setTargetAtTime(level, context.currentTime, 0.035);
    else if (audio) audio.volume = level * fadeFraction();
  }
  function scheduleFade() {
    if (!fadeGain) { mix(); return; }
    const now = context.currentTime;
    const end = now + (remaining - 10000) / 1000;
    // Let the audio clock finish the fade even between UI ticks. Re-anchor on
    // a timeout, pause, clock edit or a resumed audio context.
    if (running && fadeDeadline != null && Math.abs(end - fadeDeadline) < 0.08) return;
    const param = fadeGain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(fadeFraction(), now);
    fadeDeadline = running ? end : null;
    if (!running || end <= now) return;
    if (end - 5 > now) param.setValueAtTime(1, end - 5);
    param.linearRampToValueAtTime(0, end);
  }
  function stopTrack() {
    generation++;
    current = null;
    clipEnd = Infinity;
    if (audio && (audio.hasAttribute('src') || player)) {
      audio.onended = audio.onerror = audio.ontimeupdate = audio.onloadedmetadata = audio.onplaying = null;
      audio.pause();
      player?.destroy();
      player = null;
      audio.removeAttribute('src');
      audio.load();
    }
    setPlaying(false);
  }
  function clear() {
    scope = '';
    loading = false;
    data = null;
    retryAt = 0;
    queue = [];
    winnerTurns.clear();
    failed.clear();
    houseQueue = [];
    lastHouseId = null;
    running = false;
    fadeDeadline = null;
    stopTrack();
  }
  function pick() {
    while (queue.length) {
      const {keys} = queue.shift();
      const key = keys.find(k => data.victory[k]?.length);
      if (!key) continue;
      const ids = data.victory[key].filter(id => data.tracks.has(id) && !failed.has(id));
      if (!ids.length) continue;
      const index = winnerTurns.get(key) || 0;
      winnerTurns.set(key, index + 1);
      const track = data.tracks.get(ids[index % ids.length]);
      const duration = [120,60,30].find(n => remaining >= (n + 10) * 1000 && track['start'+n+'Seconds'] != null) || 30;
      return { track, start: track['start'+duration+'Seconds'] ?? 0, duration };
    }
    const available = id => data.tracks.has(id) && !failed.has(id);
    while (houseQueue.length && !available(houseQueue[0])) houseQueue.shift();
    if (!houseQueue.length) {
      const ids = data.house.filter(available);
      houseQueue = data.houseShuffle && lastHouseId !== null ? shuffledHouseOrder(ids, lastHouseId) : ids;
    }
    const id = houseQueue.shift();
    if (id !== undefined) {
      lastHouseId = id;
      return { track: data.tracks.get(id), start: 0, duration: Infinity };
    }
  }
  function failedPlayback(token, error) {
    if (token !== generation || (error?.name === 'AbortError' && !current?.started)) return;
    if (error?.name === 'NotAllowedError') { blocked = true; setPlaying(false); return; }
    failed.add(current.track.id);
    stopTrack();
    pump();
  }
  function play(token) {
    // Set before play() to avoid scheduling duplicate attempts while its promise is pending.
    current.started = true;
    audio.play().catch(error => failedPlayback(token,error));
  }
  async function begin(item) {
    const token = ++generation;
    current = item;
    const {track,start,duration} = item;
    // The short unlock sound can end while the HLS module is still loading.
    if (audio.src === quiet) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    const finish = () => { if (token === generation && item.ready) { stopTrack(); pump(); } };
    clipEnd = start + duration;
    audio.onended = finish;
    audio.onerror = () => { if (item.ready && audio.error) failedPlayback(token); };
    audio.ontimeupdate = () => { if (audio.currentTime >= clipEnd) finish(); };
    audio.onloadedmetadata = () => { if (token === generation && start) audio.currentTime = start; };
    audio.onplaying = () => { if (token === generation) setPlaying(true); };
    mix();
    try {
      const nativeHls = audio.canPlayType('application/vnd.apple.mpegurl');
      const mediaSource = window.ManagedMediaSource || window.MediaSource;
      let Hls;
      if (/\.m3u8(?:\?|$)/i.test(track.playbackUrl) && (mediaSource || !nativeHls)) {
        // Native HLS on Safari can play outside the Web Audio gain graph.
        try { Hls = await loadHls(); }
        catch (error) { if (!nativeHls) throw error; }
        if (token !== generation) return;
        if (!Hls?.isSupported() && !nativeHls) throw Error('HLS unavailable');
      }
      if (Hls?.isSupported()) {
        player = new Hls();
        player.on(Hls.Events.ERROR, (_,error) => { if (error.fatal) failedPlayback(token); });
        player.attachMedia(audio);
        player.loadSource(track.playbackUrl);
      } else audio.src = track.playbackUrl;
      item.ready = true;
      pump();
    } catch (error) { failedPlayback(token,error); }
  }
  function pump() {
    if (!audio || !unlocked || !data || !running || remaining <= 10000 || blocked || disposed || document.hidden) return;
    if (current) { if (current.ready && !current.started) play(generation); return; }
    const item = pick();
    if (item) void begin(item);
  }
  function unlock() {
    if (disposed) return;
    if (!audio) {
      const element = new Audio();
      if (!element.canPlayType('audio/mpeg') && !element.canPlayType('application/vnd.apple.mpegurl')) return;
      audio = element; audio.crossOrigin = 'anonymous'; audio.preload = 'auto';
      // Web Audio also provides a controllable PA gain on iOS.
      try {
        const Engine = window.AudioContext || window.webkitAudioContext;
        context = new Engine();
        gain = context.createGain();
        fadeGain = context.createGain();
        gain.connect(fadeGain);
        fadeGain.connect(context.destination);
        source = context.createMediaElementSource(audio);
        source.connect(gain);
        scheduleFade();
        mix();
      } catch { gain = fadeGain = null; }
      audio.src = quiet; audio.play().catch(() => {});
    }
    if (context && ['suspended', 'interrupted'].includes(context.state)) void context.resume().catch(() => {});
    unlocked = true;
    if (blocked && current) current.started = false;
    blocked = false; pump();
  }
  function suspend() {
    if (current?.started) { current.started = false; audio.pause(); setPlaying(false); }
  }
  function visibility() { if (document.hidden) suspend(); }
  document.addEventListener('visibilitychange',visibility);
  let requestSequence = 0;
  function sync(event, field, local, phase, ms) {
    if (disposed) return;
    const key = JSON.stringify([event,field,local]);
    if (key !== scope) { clear(); scope = key; }
    if (!data && !loading && Date.now() >= retryAt) {
      loading = true;
      const seq = ++requestSequence;
      Promise.resolve().then(() => load(local ? '' : event,field)).then(result => {
        if (key !== scope || seq !== requestSequence) return;
        data = {house:result.house, houseShuffle:result.houseShuffle === true, victory:result.victory, tracks:new Map(result.tracks.map(t => [t.id,t]))};
        loading = false; pump();
      }).catch(() => { if (key === scope && seq === requestSequence) { loading=false; retryAt=Date.now()+30000; } });
    }
    running = phase === 'BREAK_RUNNING';
    remaining = ms;
    if (!running && phase !== 'BREAK_PAUSED') {
      if (current) stopTrack();
      if (phase === 'POINT_LIVE') queue = [];
      return;
    }
    scheduleFade();
    if ((!running || ms <= 10000) && current?.started) {
      current.started = false; audio.pause(); setPlaying(false);
    }
    pump();
  }
  return {
    sync, unlock, clear,
    award(point,match) {
      if (!point?.scoringTeamId || point.matchId !== match?.id) return;
      const side = point.scoringTeamId === match.leftTeamId ? 'left' : point.scoringTeamId === match.rightTeamId ? 'right' : null;
      if (!side) return;
      queue.push({id:point.pointId, keys:['entry:'+match[side+'EntryId'],'side:'+(side === 'left' ? 0 : 1),'team:'+match[side+'Team']]});
    },
    undo() { queue = []; stopTrack(); },
    level(value) { volume = Math.max(0, Math.min(1, value)); mix(); },
    during(promise) { calls++; mix(); const done = () => { calls--; mix(); }; Promise.resolve(promise).then(done,done); },
    dispose() { disposed=true; document.removeEventListener('visibilitychange',visibility); clear(); source?.disconnect(); gain?.disconnect(); fadeGain?.disconnect(); if (context) void context.close().catch(() => {}); }
  };
}
