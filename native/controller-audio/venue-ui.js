const key = "pbn.venue.audio.v1";
const defaults = { gain: 0.5, music: 1, announcement: 1, duck: 0.2 };
export function venuePreferences() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
  const result = { ...defaults };
  for (const name of Object.keys(defaults)) {
    if (Number.isFinite(stored?.[name])) result[name] = Math.max(0, Math.min(1, stored[name]));
  }
  return result;
}

const labels = { gain: "Microphone gain", music: "Music volume", announcement: "Game announcement volume", duck: "Music level while speaking" };
const svg = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/></svg>';
const style = `
:host{display:block;color:#eef5f3;font:600 14px/1.35 system-ui;margin:.45rem 0;min-width:0}
.bar{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem}button{appearance:none;cursor:pointer;color:inherit;background:#172630;border:1px solid #70818a;border-radius:8px;min-height:44px;padding:6px 12px;font:inherit}
button:focus-visible,input:focus-visible{outline:3px solid #b6eb6e;outline-offset:2px}button:disabled{opacity:.55;cursor:default}
[data-talk]{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;display:inline-flex;align-items:center;gap:7px;font-weight:750}
[data-talk][aria-pressed=true]{background:#ab1327;border-color:#ff7081;color:#fff}svg{width:17px;height:20px}
meter{width:48px;height:10px}section{padding:12px;background:#111f29;border:1px solid #445862;border-radius:10px;margin-top:6px;max-width:32rem}
h3{margin:0 0 8px;font:700 1rem system-ui}p{margin:6px 0}label{display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px;margin:10px 0}
input{grid-column:1/-1;width:100%;height:44px;min-width:0;touch-action:none;cursor:pointer;margin:0;accent-color:#b7d884}small{color:#c6d1d4}p:empty{display:none}[hidden]{display:none!important}
`;
const browserNote = "Live PA requires the updated iPhone app. This browser cannot keep microphone audio on an external speaker.";

export function mountVenueAudio(host, { native = null, authorized, testBuzzer, settingsOnly = false, onMusic = () => {} }) {
  const scope = crypto.randomUUID(), prefs = venuePreferences();
  const dom = host.shadowRoot || host.attachShadow({mode: "open"});
  const listeners = new AbortController(), options = { signal: listeners.signal };
  const nativeListeners = [];
  let disposed = false, supported = false, external = false, press = null, holdTimer, heartbeat, activeHold = "";
  dom.innerHTML = `<style>${style}</style><div class="bar"><button type="button" data-talk hidden aria-pressed="false">${svg} Hold to talk <meter aria-label="Microphone input level" min="0" max="1" value="0"></meter></button>
    <button type="button" data-settings aria-expanded="false">Venue Audio</button></div>
    <section hidden aria-label="Venue Audio settings"><h3>Venue Audio</h3><p data-output></p><button type="button" data-select hidden>Choose output</button>
    <p data-compat></p>${Object.entries(labels).map(([name,label])=>`<label data-label="${name}">${label}<output>${Math.round(prefs[name]*100)}%</output><input type="range" aria-label="${label}" name="${name}" min="0" max="100" value="${Math.round(prefs[name]*100)}"></label>`).join("")}
    <div class="bar"><button type="button" data-talk hidden aria-pressed="false">${svg} Hold to test mic <meter aria-label="Test input level" min="0" max="1" value="0"></meter></button><button type="button" data-test>Test buzzer</button></div></section><p role="status" aria-live="polite"></p>`;
  const $ = selector => dom.querySelector(selector);
  const talks = [...dom.querySelectorAll("[data-talk]")];
  const status = message => { if (!disposed) $('[role=status]').textContent = message; };
  const paint = active => {
    activeHold = active ? press?.id || "" : "";
    onMusic(prefs.music * (activeHold ? prefs.duck : 1));
    for (const button of talks) {
      button.setAttribute("aria-pressed", String(Boolean(activeHold)));
      if (!activeHold) button.querySelector("meter").value = 0;
    }
  };
  function release() {
    const previous = press;
    press = null;
    clearTimeout(holdTimer);
    clearInterval(heartbeat);
    paint(false);
    if (previous?.sent) void native.releaseMic({hold: previous.id}).catch(()=>{});
  }
  function setState(state) {
    if (disposed) return;
    external = state.external;
    $("[data-output]").textContent = "Output · " + (state.output || "System default");
    for (const [index,button] of talks.entries()) {
      button.hidden = !supported || (index === 0 && settingsOnly);
      button.disabled = !external;
    }
    $("[data-compat]").textContent = external ? "Use the device microphone. Release to mute." : "Connect a Bluetooth or wired speaker to use the microphone.";
    if (state.message) status(state.message);
    if ((activeHold && (!state.active || state.hold !== activeHold)) || (!external && press)) {
      release();
      if (!state.message) status("Microphone muted");
    }
  }
  function allowed() { return !disposed && host.isConnected && !document.hidden && authorized(); }
  function start(button, pointer) {
    if (!allowed() || !supported || !external || press) return;
    const current = {id:crypto.randomUUID(), button, pointer, sent:false};
    press = current;
    holdTimer = setTimeout(async () => {
      if (press !== current || !allowed()) { release(); return; }
      current.sent = true;
      try {
        const state = await native.beginMic({scope,hold:current.id});
        if (press !== current || !allowed()) { await native.releaseMic({hold:current.id}); return; }
        if (!state.active || state.hold !== current.id) { release(); return; }
        paint(true);
        status("Microphone live");
        heartbeat = setInterval(async () => {
          if (press !== current || !allowed()) { release(); return; }
          try {
            const latest = await native.renewMic({hold:current.id});
            if (press === current && !latest.active) release();
          } catch { if (press === current) release(); }
        }, 300);
      } catch (error) {
        if (press === current) { release(); status(error.message || "Microphone unavailable."); }
      }
    }, 140);
  }
  const finish = () => { const live = !!activeHold; release(); if (live) status("Microphone muted"); };
  for (const button of talks) {
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || press) return;
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      start(button, event.pointerId);
    },options);
    button.addEventListener("pointermove", event => {
      if (!press || event.pointerId !== press.pointer) return;
      const r = button.getBoundingClientRect();
      if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) finish();
    },options);
    button.addEventListener("keydown", event => {
      if (![" ","Enter"].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) start(button,event.key);
    },options);
    button.addEventListener("lostpointercapture", e => { if (press?.pointer === e.pointerId) finish(); },options);
    button.addEventListener("blur", finish,options);
    button.addEventListener("contextmenu", e=>e.preventDefault(),options);
  }
  for (const name of ["pointerup","pointercancel"]) window.addEventListener(name,e=>{if (press?.pointer === e.pointerId) finish();},{capture:true,...options});
  window.addEventListener("keyup",e=>{if (press?.pointer === e.key) finish();},{capture:true,...options});
  for (const name of ["blur","pagehide"]) window.addEventListener(name,finish,options);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)finish();},options);
  function settings(open) {
    finish();
    $("section").hidden = !open;
    $("[data-settings]").setAttribute("aria-expanded",String(open));
  }
  $("[data-settings]").onclick = () => settings($("section").hidden);
  $("[data-select]").onclick = () => { if(allowed()) void native.chooseOutput({scope}).catch(e=>status(e.message)); };
  $("[data-test]").onclick = () => {
    if (!allowed()) return;
    finish();
    void Promise.resolve(supported ? native.testBuzzer({scope}) : testBuzzer()).catch(e=>status(e.message || "Buzzer unavailable."));
  };
  function sendSettings() {
    if (supported) void native.venueSettings({...prefs,scope}).catch(e=>status(e.message));
    onMusic(prefs.music * (activeHold ? prefs.duck : 1));
  }
  // Capture horizontal drags inside the scrolling iPhone controller. Keyboard
  // and assistive input still use the browser's native range input event.
  for (const slider of dom.querySelectorAll('input[type="range"]')) {
    let pointer = null;
    function move(e) {
      if (pointer !== e.pointerId || !allowed()) return;
      const rect = slider.getBoundingClientRect();
      if (!rect.width) return;
      const next = Math.round(100 * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
      if (next === Number(slider.value)) return;
      slider.value = String(next);
      slider.dispatchEvent(new Event("input", {bubbles:true}));
    }
    slider.addEventListener("pointerdown", e => {
      if (pointer !== null || e.button !== 0 || !allowed() || !slider.setPointerCapture) return;
      try { slider.setPointerCapture(e.pointerId); } catch { return; }
      pointer = e.pointerId;
      e.preventDefault();
      e.stopPropagation();
      slider.focus({preventScroll:true});
      move(e);
    }, options);
    slider.addEventListener("pointermove", move, options);
    for (const name of ["pointerup","pointercancel","lostpointercapture"]) {
      slider.addEventListener(name, e => {
        if (pointer !== e.pointerId) return;
        if (name === "pointerup") move(e);
        pointer = null;
      }, options);
    }
  }
  dom.addEventListener("input",e=>{
    if (!allowed() || e.target.tagName !== "INPUT") return;
    prefs[e.target.name] = Number(e.target.value)/100;
    e.target.parentNode.querySelector("output").textContent=e.target.value+"%";
    try { localStorage.setItem(key,JSON.stringify(prefs)); } catch { status("Audio settings could not be saved on this device."); }
    sendSettings();
  },options);
  function compatibility() {
    $("[data-output]").textContent="Output · System sound settings";
    $("[data-compat]").textContent=browserNote;
    for(const name of ["gain","duck"]) $(`[data-label="${name}"]`).hidden=true;
    if (native) $("[data-compat]").textContent="Update the iPhone app to use live PA.";
    $("[data-settings]").title = $("[data-compat]").textContent;
  }
  compatibility();
  if (settingsOnly) settings(true);
  if (native && allowed()) void (async()=>{
    try {
      const state = await native.openVenue({scope});
      if (disposed || state.version !== 1) return;
      supported=true;
      setState(state);
      for(const name of ["gain","duck"]) $(`[data-label="${name}"]`).hidden=false;
      $("[data-select]").hidden=false;
      $("[data-settings]").removeAttribute("title");
      sendSettings();
      for (const [name,listener] of [
        ["venueState",setState],
        ["venueLevel",event=>{if(activeHold && !disposed) for(const button of talks)button.querySelector("meter").value=event.level;}]
      ]) {
        const handle = await native.addListener(name,listener);
        if (disposed) { await handle.remove(); return; }
        nativeListeners.push(handle);
      }
      if (!disposed) setState(await native.venueStatus());
    } catch { if(!disposed)compatibility(); }
  })();
  onMusic(prefs.music * (activeHold ? prefs.duck : 1));
  return () => {
    finish();
    disposed=true;
    listeners.abort();
    for (const handle of nativeListeners) void handle.remove();
    if (native?.closeVenue) void native.closeVenue({scope}).catch(()=>{});
    dom.replaceChildren();
    onMusic(prefs.music);
  };
}
