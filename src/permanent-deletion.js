import {htmlText as h} from './companion-view.js';

export function deleteResourceButton(type,id,name,busy=false){
 return '<button type="button" class="danger" data-delete-type="'+h(type)+'" data-delete-id="'+h(id)+'" aria-label="Delete '+h(name)+' permanently"'+(busy?' disabled':'')+'>Delete permanently</button>';
}

export function createPermanentDeletion({ root, modal, body, stamp, request, resolveTarget = (target) => target, beforeDelete = () => {
}, onDeleted, notify = () => {
} }) {
  let serial = 0, current = null, busy = false;
  const valid = (run) => current === run && run.actor === stamp() && modal.open;
  function error(message) {
    const node = body.querySelector("[data-delete-error]");
    if (node) node.textContent = message;
  }
  function view(run) {
    const p = run.preview, counts = Object.entries(p.counts || {}).filter(([, n]) => n > 0).map(([key, n]) => n + " " + ({ leagues: n === 1 ? "league" : "leagues", series: "series", seasons: n === 1 ? "season" : "seasons", events: n === 1 ? "event" : "events", registrations: n === 1 ? "registration" : "registrations", posts: n === 1 ? "community post" : "community posts", requests: n === 1 ? "verification request" : "verification requests" }[key] || key)).join(", ");
    body.innerHTML = '<section class="permanent-delete"><p class="fm-kicker">PERMANENT DELETION</p><h2>Delete ' + h(p.name || run.target.name) + "?</h2><p>" + (run.target.localOnly ? "This removes this saved practice or event and its scores from this device." : "This permanently removes " + h(counts || "this unfinished event") + ", including linked schedules, scores and controller data.") + "</p><p><strong>This can’t be undone.</strong></p>" + (p.counts?.events && !run.target.localOnly ? '<p class="muted">Held Paintballs are released for deleted challenges. Completed payments and wallet transactions stay unchanged. Deleting an event does not refund a PayPal payment.</p>' : "") + '<p data-delete-error class="form-error" role="alert"></p><div class="button-row"><button type="button" class="secondary" data-delete-cancel>No, keep it</button><button type="button" class="danger" data-delete-commit>Yes, delete</button></div></section>';
    body.querySelector("[data-delete-cancel]")?.focus();
  }
  async function open(type, id) {
    if (busy) return;
    const run = { serial: ++serial, actor: stamp(), target: null, preview: null };
    current = run;
    body.innerHTML = '<h2>Review permanent deletion</h2><p role="status">Checking ownership and linked items\u2026</p><p data-delete-error class="form-error" role="alert"></p><button type="button" class="secondary" data-delete-cancel>No, keep it</button>';
    if (!modal.open) modal.showModal();
    try {
      run.target = await resolveTarget({ type, id });
      if (!valid(run)) return;
      if (!run.target) throw Error("This item is unavailable. Refresh and try again.");
      const localPreview = () => ({ name: run.target.name, counts: { events: 1 }, eventIds: [run.target.id] });
      try {
        run.preview = run.target.localOnly ? localPreview() : await request("/api/game-time/player/permanent-deletions", { method: "POST", body: JSON.stringify({ action: "PREVIEW", type: run.target.type, id: run.target.id }) });
      } catch (e) {
        if (e.status === 404 && run.target.localId) {
          run.target.localOnly = true;
          run.preview = localPreview();
        } else throw e;
      }
      if (valid(run)) view(run);
    } catch (e) {
      if (valid(run)) error(e.message || "Could not load the deletion preview.");
    }
  }
  async function commit() {
    const run = current;
    if (!run?.preview || !valid(run) || busy) return;
    busy = true;
    modal.querySelectorAll("button,input").forEach((n) => n.disabled = true);
    error("");
    try {
      await beforeDelete(run.target, run.preview);
      if (!valid(run)) return;
      const result = run.target.localOnly ? { deleted: true, eventIds: [run.target.id] } : await request("/api/game-time/player/permanent-deletions", { method: "POST", body: JSON.stringify({ action: "DELETE", type: run.target.type, id: run.target.id, token: run.preview.token, confirmation: "DELETE" }) });
      if (current !== run || run.actor !== stamp()) return;
      if (modal.open) modal.close();
      current = null;
      await onDeleted(result, run.target);
      if (run.actor === stamp()) notify("Permanently deleted.");
    } catch (e) {
      if (valid(run)) {
        error(e.message || "Could not delete. Your data is kept.");
        modal.querySelectorAll("button,input").forEach((n) => n.disabled = false);
        if (e.status === 409) {
          run.preview = null;
          body.querySelector("[data-delete-commit]").disabled = true;
          notify("The item changed. Reopen Delete permanently to review the latest items.");
        }
      }
    } finally {
      if (run.serial === serial) {
        busy = false;
        modal.querySelector(".close")?.removeAttribute("disabled");
      }
    }
  }
  root.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-delete-type]");
    if (trigger) {
      event.preventDefault();
      event.stopPropagation();
      if (!trigger.disabled) void open(trigger.dataset.deleteType, trigger.dataset.deleteId);
      return;
    }
    if (event.target.closest("[data-delete-cancel]")) {
      event.preventDefault();
      if (!busy) {
        current = null;
        modal.close();
      }
      return;
    }
    if (event.target.closest("[data-delete-commit]")) {
      event.preventDefault();
      void commit();
    }
  });
  root.addEventListener("submit", (event) => {
    if (current && modal.contains(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
  modal.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
    else current = null;
  });
  return { open, reset() {
    serial++;
    current = null;
    busy = false;
    modal.querySelector(".close")?.removeAttribute("disabled");
  }, get busy() {
    return busy;
  } };
}

