/* Web-only venue profile editor. The owner-facing controls belong in
   Field Manager, never in the player-facing GameTime field board. */
(() => {
  'use strict';
  const root = document.getElementById('app');
  if (!root) return;
  let currentField = '';
  let serial = 0, scheduled = false;
  const dataByField = new Map();
  function preview(panel, data, scene) {
    const portrait = panel.querySelector('[data-scene-preview]');
    if (!scene) { portrait.hidden = true; return; }
    portrait.hidden = false;
    portrait.style.aspectRatio = scene.width + ' / ' + scene.height;
    portrait.querySelector('[data-scene-photo]').src = scene.url;
    const sign = portrait.querySelector('[data-scene-sign]');
    Object.assign(sign.style, {
      left: scene.sign.x + '%', top: scene.sign.y + '%', width: scene.sign.width + '%',
      height: scene.sign.height + '%', transform: 'translate(-50%, -50%) skewY(' + scene.sign.tilt + 'deg)',
    });
    const logo = sign.querySelector('img');
    logo.hidden = !data.field.logoUrl;
    if (data.field.logoUrl) logo.src = data.field.signLogoUrl || data.field.logoUrl;
    else logo.removeAttribute('src');
    const name = sign.querySelector('span');
    name.textContent = data.field.name;
    name.hidden = !data.field.name?.trim() || !panel.querySelector('[data-profile-name]').checked;
  }

  function updateSceneControls(panel, data) {
    const form = panel.querySelector('[data-scene-form]');
    const select = form.elements.scene;
    const options = data.bannerSceneOptions || [];
    const pending = select.dataset.dirty === 'true' ? select.value : '';
    select.replaceChildren(...options.map(scene => new Option(scene.label, scene.id)));
    select.value = options.some(scene => scene.id === pending) ? pending : data.bannerScene?.id || '';
    form.hidden = !data.canPost || !options.length;
    const selected = options.find(scene => scene.id === select.value);
    preview(panel, data, selected);
    form.querySelector('button').disabled = !selected || selected.id === data.bannerScene?.id;
  }

  async function json(response) {
    let payload;
    try { payload = await response.json(); } catch { throw Error('Field Manager could not read that response.'); }
    if (!response.ok) throw Error(payload.error || 'Could not save venue settings.');
    return payload.data;
  }
  function notice(panel, text, error = false) {
    const target = panel.querySelector('[data-profile-status]');
    if (target) {
      target.textContent = text;
      target.classList.toggle('fm-profile-error', error);
    }
  }
  async function load(fieldId, panel, loadSerial) {
    try {
      const data = await json(await fetch('/api/game-time/field-community/' + encodeURIComponent(fieldId), {
        credentials: 'same-origin', cache: 'no-store',
      }));
      if (!panel.isConnected || serial !== loadSerial || currentField !== fieldId) return;
      panel.hidden = !data.canPost;
      dataByField.set(fieldId, data);
      const image = panel.querySelector('[data-profile-logo]');
      const empty = panel.querySelector('[data-profile-placeholder]');
      if (image && empty) {
        if (data.field.logoUrl) {
          image.src = data.field.logoUrl;
          image.hidden = false;
          empty.hidden = true;
        } else {
          image.removeAttribute('src'); image.hidden = true; empty.hidden = false;
        }
      }
      const toggle = panel.querySelector('[data-profile-name]');
      if (toggle) { toggle.checked = data.showBannerName; toggle.disabled = !data.canPost; }
      panel.querySelector('[data-profile-controls]').disabled = !data.canPost;
      updateSceneControls(panel, data);
      notice(panel, data.field.coverUrl ? 'Choosing a field scene will replace your cover photo. Edit your cover from Home.' : 'Profile ready. Changes appear on the GameTime field banner.');
    } catch (error) {
      if (panel.isConnected) notice(panel, error.message || 'Could not load venue profile.', true);
    }
  }
  function mount() {
    const host = root.querySelector('[data-venue-brand-settings]');
    if (!host) { currentField = ''; return; }
    const fieldId = host.dataset.venueBrandSettings;
    if (!/^[A-Za-z0-9_-]{1,160}$/.test(fieldId || '')) return;
    const existing = root.querySelector('[data-field-profile-panel]');
    if (existing && existing.dataset.fieldProfilePanel === fieldId) return;
    existing?.remove();
    currentField = fieldId;
    const loadSerial = ++serial;
    const section = document.createElement('details');
    section.className = 'fm-panel fm-venue-profile';
    section.dataset.fieldProfilePanel = fieldId;
    section.innerHTML = '<summary>Venue logo &amp; banner</summary><div class="fm-section-head"><div>' +
      '<p>Customize how your venue appears to GameTime players.</p></div>' +
      '<a class="secondary fm-profile-preview" target="_blank" rel="noopener noreferrer" href="/game-time/fields/' +
      encodeURIComponent(fieldId) + '">View public field page</a></div>' +
      '<fieldset class="fm-profile-controls" data-profile-controls disabled><div class="fm-profile-content"><div class="fm-profile-logo-box">' +
      '<img hidden data-profile-logo alt="Current venue logo"><span data-profile-placeholder>VENUE LOGO</span></div>' +
      '<form class="fm-profile-upload" data-profile-form><label>Field logo' +
      '<input name="file" type="file" accept="image/png,image/jpeg,image/webp" required></label>' +
      '<p class="fm-section-note">PNG, JPEG or WebP, up to 4 MB. Solid-black logo backgrounds are cleaned when possible.</p>' +
      '<button class="primary" type="submit">Save field logo</button></form></div>' +
      '<form class="fm-profile-scene" data-scene-form hidden>' +
      '<div class="fm-profile-portrait" data-scene-preview aria-hidden="true"><img data-scene-photo alt="">' +
      '<div data-scene-sign><img alt=""><span></span></div></div>' +
      '<div><label>Field board background<select name="scene"></select></label>' +
      '<button class="primary" type="submit" disabled>Save background</button></div></form>' +
      '<label class="fm-profile-name-toggle"><input data-profile-name type="checkbox" disabled>' +
      '<span><strong>Show field name with logo</strong>' +
      '<small>Displays the venue name under the logo on the pro-shop sign.</small></span></label></fieldset>' +
      '<p class="fm-section-note" data-profile-status role="status" aria-live="polite">Loading venue profile…</p>';
    host.append(section);
    const controls = section.querySelector('[data-profile-controls]');
    const form = section.querySelector('[data-profile-form]');
    form?.addEventListener('submit', async event => {
      event.preventDefault();
      const input = form.querySelector('input[type="file"]');
      const file = input?.files?.[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) {
        notice(section, 'Choose a PNG, JPEG or WebP file under 4 MB.', true); return;
      }
      const button = form.querySelector('button[type="submit"]');
      controls.disabled = button.disabled = true; notice(section, 'Saving venue logo…');
      try {
        const upload = new FormData(); upload.append('file', file);
        await json(await fetch('/api/game-time/field-logo/' + encodeURIComponent(fieldId), {
          method: 'POST', credentials: 'same-origin', body: upload,
        }));
        if (!section.isConnected) return;
        input.value = '';
        await load(fieldId, section, loadSerial);
        document.dispatchEvent(new CustomEvent('venue-brand-updated',{detail:fieldId}));
        notice(section, 'Field logo saved and updated on GameTime.');
      } catch (error) {
        notice(section, error.message || 'Could not save logo.', true);
      } finally { controls.disabled = button.disabled = false; }
    });
    const sceneForm = section.querySelector('[data-scene-form]');
    const select = sceneForm.elements.scene;
    function refreshPreview() {
      const data = dataByField.get(fieldId);
      if (!data) return;
      const scene = data.bannerSceneOptions?.find(item => item.id === select.value);
      preview(section, data, scene);
      sceneForm.querySelector('button').disabled = !scene || scene.id === data.bannerScene?.id;
    }
    select.addEventListener('change', () => {
      select.dataset.dirty = 'true';
      refreshPreview();
    });
    sceneForm.addEventListener('submit', async event => {
      event.preventDefault();
      const button = sceneForm.querySelector('button');
      controls.disabled = select.disabled = button.disabled = true;
      notice(section, 'Saving field background…');
      try {
        const saved = await json(await fetch('/api/fields/hub', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'SET_BANNER_SCENE', fieldId, scene: select.value }),
        }));
        if (!section.isConnected) return;
        const data = dataByField.get(fieldId);
        data.bannerScene = saved.bannerScene;
        select.dataset.dirty = 'false';
        notice(section, 'Field board background saved.');
      } catch (error) {
        notice(section, error.message || 'Could not save field background.', true);
      } finally { controls.disabled = select.disabled = false; refreshPreview(); }
    });
    const toggle = section.querySelector('[data-profile-name]');
    toggle?.addEventListener('change', async () => {
      controls.disabled = toggle.disabled = true; refreshPreview(); notice(section, 'Saving banner preference…');
      try {
        await json(await fetch('/api/fields/hub', {
          method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'SET_BANNER_NAME',fieldId,showName:toggle.checked}),
        }));
        dataByField.get(fieldId).showBannerName=toggle.checked;
        document.dispatchEvent(new CustomEvent('venue-brand-updated',{detail:fieldId}));
        notice(section, toggle.checked ? 'Field name and logo saved.' : 'Logo-only sign preference saved.');
      } catch (error) {
        toggle.checked = !toggle.checked;
        notice(section, error.message || 'Could not save banner preference.', true);
      } finally { controls.disabled = toggle.disabled = false; refreshPreview(); }
    });
    void load(fieldId, section, loadSerial);
  }
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; mount(); });
  });
  observer.observe(root, {childList:true,subtree:true});
  mount();
})();