import {deleteResourceButton} from './permanent-deletion.js';
import {htmlText as h} from './companion-view.js';

export function createOrganizerManager({ root, stamp, request, changed, openTournament, member = () => null }) {
  let actor, epoch = 0, pending = null;
  let model;
  function reset() {
    epoch++;
    pending = null;
    model = { data: null, loading: false, busy: false, error: "", notice: "", form: null, draft: {}, requestId: null };
  }
  reset();
  function sync() {
    const id = stamp();
    if (id !== actor) {
      actor = id;
      reset();
    }
    return id;
  }
  const snapshot = () => {
    sync();
    return model;
  };
  const context = () => snapshot().data || { leagues: [], fields: [], programs: [] };
  async function load(force = false) {
    const id = sync();
    if (pending) return pending;
    if (model.data && !force) return model.data;
    const run = epoch;
    model.loading = true;
    model.error = "";
    pending = request("/api/game-time/player/organizers").then((data) => {
      if (id !== stamp() || run !== epoch) return;
      model.data = { leagues: Array.isArray(data.leagues) ? data.leagues : [], fields: Array.isArray(data.fields) ? data.fields : [], programs: Array.isArray(data.programs) ? data.programs : [] };
    }).catch((error) => {
      if (id === stamp() && run === epoch) model.error = error.message || "Could not load organizers.";
    }).finally(() => {
      if (id === stamp() && run === epoch) {
        pending = null;
        model.loading = false;
        changed();
      }
    });
    return pending;
  }
  function formView() {
    if (!model.form) return "";
    const d = model.draft, league = model.form === "league";
    const field = (key, label, type = "text", extra = "") => "<label>" + label + '<input name="' + key + '" type="' + type + '" value="' + h(d[key] || "") + '" ' + extra + "></label>";
    return '<section class="fm-panel fm-organizer-form"><h2>' + (league ? "Create your league" : "Create a " + h(d.kind?.toLowerCase())) + "</h2><p>" + (league ? "Add a name, optional logo and organizer contact." : "Add events to this saved competition from the same organizer.") + '</p><form data-org-form="' + (league ? "league" : "program") + '" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + ">" + field("name", league ? "League name" : d.kind === "SEASON" ? "Season name" : "Series name", "text", 'required maxlength="100"') + (league ? window.leagueLogoInput + field("contactName", "Your name", "text", 'required maxlength="160"') + field("contactEmail", "Contact email", "email", 'required maxlength="200"') + field("contactPhone", "Contact phone", "tel", 'required minlength="7" maxlength="60"') + field("website", "League website (optional)", "url", 'maxlength="500" placeholder="https://"') : "") + '<div class="fm-form-actions"><button type="button" class="secondary" data-org-action="cancel">Cancel</button><button class="primary" type="submit">' + (model.busy ? "Saving\u2026" : league ? "Create league" : "Create " + h(d.kind?.toLowerCase())) + "</button></div></fieldset></form></section>";
  }
  function programsView(type, id) {
    const data = context();
    if (!data[type === "LEAGUE" ? "leagues" : "fields"].some((item) => item.id === id)) return "";
    const programs = data.programs.filter((item) => item.organizerType === type && item.organizerId === id);
    return '<div class="fm-program-actions"><button type="button" class="secondary" data-org-action="program" data-org-type="' + type + '" data-org-id="' + h(id) + '" data-kind="SERIES">Create series</button><button type="button" class="secondary" data-org-action="program" data-org-type="' + type + '" data-org-id="' + h(id) + '" data-kind="SEASON">Create season</button><button type="button" class="primary" data-org-action="event" data-org-type="' + type + '" data-org-id="' + h(id) + '">Create one-off event</button></div>' + (programs.length ? '<div class="fm-program-list">' + programs.map((p) => '<article><div><span class="fm-status">' + h(p.kind === "SERIES" ? "Series" : "Season") + "</span><h3>" + h(p.name) + '</h3></div><button type="button" class="secondary" data-org-action="event" data-org-type="' + type + '" data-org-id="' + h(id) + '" data-program-id="' + h(p.id) + '">Add event</button>' + deleteResourceButton("PROGRAM", p.id, p.name, model.busy) + "</article>").join("") + "</div>" : '<p class="fm-section-note">Create a series or season to group multiple events. </p>');
  }
  function status() {
    return (model.error ? '<p class="form-error" role="alert">' + h(model.error) + "</p>" : "") + (model.notice ? '<p class="fm-notice" role="status">' + h(model.notice) + "</p>" : "");
  }
  function leaguesView() {
    const data = context();
    return '<section class="fm-leagues"><div class="desk-page-heading"><div><p class="fm-kicker">LEAGUE ORGANIZERS</p><h1>Leagues</h1><p>Create a league once. Add tournaments or group them into a series.</p></div><button type="button" class="primary" data-org-action="league"' + (model.busy ? " disabled" : "") + ">Create league</button></div>" + status() + (model.form === "league" || model.form === "program" && model.draft.organizerType === "LEAGUE" ? formView() : "") + (model.loading && !model.data ? '<p role="status">Loading your leagues\u2026</p>' : "") + data.leagues.map((l) => '<article class="fm-panel"><div class="fm-section-head"><div><h2>' + h(l.name) + '</h2><input class="fm-league-id" type="hidden" value="' + h(l.id) + '"></div><span class="fm-status">League owner</span></div>' + programsView("LEAGUE", l.id) + deleteResourceButton("LEAGUE", l.id, l.name, model.busy) + "</article>").join("") + (!data.leagues.length && !model.loading ? '<section class="fm-panel"><h2>Give your league its own identity.</h2><p>A league can run ranked tournaments, free practice tournaments, series, seasons and one-off events. Venue ownership is managed separately and requires PBN verification.</p></section>' : "") + "</section>";
  }
  function fieldView(id) {
    const data = context();
    if (!data.fields.some((f2) => f2.id === id)) return "";
    return '<section class="fm-panel"><p class="fm-kicker">VERIFIED VENUE ORGANIZER</p><h2>Series, seasons & events</h2><p>Run ranked tournaments or free practice tournaments under your verified venue.</p>' + status() + (model.form === "program" && model.draft.organizerType === "FIELD" ? formView() : "") + programsView("FIELD", id) + "</section>";
  }
  root.addEventListener("input", (event) => {
    const form = event.target.closest("[data-org-form]");
    if (form) model.draft = { ...model.draft, ...Object.fromEntries(new FormData(form)) };
  });
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-org-action]");
    if (!button) return;
    event.stopPropagation();
    sync();
    if (model.busy || button.disabled) return;
    const action = button.dataset.orgAction;
    model.error = "";
    model.notice = "";
    if (action === "league") {
      const user = member();
      model.form = "league";
      model.draft = { contactName: user?.screenName || "", contactEmail: user?.email || "" };
      model.logoFile=null; model.requestId = crypto.randomUUID();
    } else if (action === "cancel") {
      model.form = null;
      model.draft = {};
      model.requestId = null;
    } else if (action === "program") {
      model.form = "program";
      model.logoFile=null; model.requestId = crypto.randomUUID();
      model.draft = { kind: button.dataset.kind, organizerType: button.dataset.orgType, organizerId: button.dataset.orgId };
    } else if (action === "event") {
      const p = context().programs.find((item) => item.id === button.dataset.programId);
      openTournament({ organizerType: button.dataset.orgType, organizerId: button.dataset.orgId, competitionType: "RANKED", eventScope: p?.kind || "ONE_OFF", seriesId: p?.kind === "SERIES" ? p.id : null, seriesName: p?.kind === "SERIES" ? p.name : "", seasonId: p?.kind === "SEASON" ? p.id : null, seasonName: p?.kind === "SEASON" ? p.name : "" });
      return;
    }
    changed();
    if (["league", "program"].includes(action)) {
      const input2 = root.querySelector('[data-org-form] [name="name"]');
      input2?.closest(".fm-organizer-form")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
      input2?.focus({ preventScroll: true });
    }
  });
  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-org-form]");
    if (!form) return;
    event.preventDefault();
    event.stopPropagation();
    sync();
    if (model.busy || !form.reportValidity()) return;
    model.draft = { ...model.draft, ...Object.fromEntries(new FormData(form)) };
    model.logoFile=form.querySelector("[data-league-logo]")?.files[0] || model.logoFile;
    const body = { ...model.draft, action: model.form === "league" ? "CREATE_LEAGUE" : "CREATE_PROGRAM", requestId: model.requestId };
    const id = stamp(), run = ++epoch;
    pending = null;
    model.loading = false;
    model.busy = true;
    model.error = "";
    changed();
    void window.readLeagueLogo(form.querySelector("[data-league-logo]")?.files[0] || model.logoFile).then(logo=>request("/api/game-time/player/organizers", { method:"POST",body:JSON.stringify({...body,logo}) })).then(async (value) => {
      if (id !== stamp() || run !== epoch) return;
      model.notice = body.action === "CREATE_LEAGUE" ? "League created." : (value.kind === "SEASON" ? "Season" : "Series") + " created. Add your events below.";
      model.form = null;
      model.draft = {};
      model.requestId = null;
      await load(true);
    }).catch((error) => {
      if (id === stamp() && run === epoch) model.error = error.message || "Could not save. Retry this request.";
    }).finally(() => {
      if (id === stamp() && run === epoch) {
        model.busy = false;
        changed();
      }
    });
  });
  return { snapshot, context, load, leaguesView, fieldView, reset: () => {
    actor = stamp();
    reset();
  } };
}

