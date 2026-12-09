import {deleteResourceButton} from './permanent-deletion.js';
import { htmlText as h } from "./companion-view.js";

const managerBase = 'https://www.pbnetwork.tv/game-time/app';
const cleanName = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const timeInput = value => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
};
const niceTime = value => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
};
function managerEventKind(event) {
  return event.coinChallenge || event.kind === 'CHALLENGE' || /challenge/i.test(event.eventType || '') ? 'challenge' : /scrimmage|practice/i.test(event.eventType || event.kind || '') ? 'scrimmage' : 'tournament';
}
function managerLeagueKey(event) {
  const profile = event.registrationProfile;
  return profile?.leagueName ? String(profile.leagueId || 'name:' + cleanName(profile.leagueName)) : '';
}
function managerLeagueTools(rows, selected = '') {
  const leagues = new Map();
  const eventCount = rows.filter(row => managerEventKind(row.event) === 'tournament').length;
  for (const { event } of rows) {
    const key = managerLeagueKey(event);
    if (!key || managerEventKind(event) !== 'tournament') continue;
    const league = leagues.get(key) || { key, name: event.registrationProfile.leagueName, count: 0 };
    league.count++; leagues.set(key, league);
  }
  if (!leagues.size) return '<p class="fm-section-note">Your league appears here when you save a tournament’s league and registration details.</p>';
  return '<section class="fm-league-picker" aria-label="Your leagues"><h2>Your leagues</h2><div class="fm-league-options"><button type="button" data-action="filter-manager-league" data-league="" aria-pressed="' + !selected + '"><strong>All leagues</strong><span>' + eventCount + ' event' + (eventCount === 1 ? '' : 's') + '</span></button>' +
    [...leagues.values()].sort((a, b) => a.name.localeCompare(b.name)).map(league => '<button type="button" data-action="filter-manager-league" data-league="' + h(league.key) + '" aria-pressed="' + (selected === league.key) + '"><strong>' + h(league.name) + '</strong><span>' + league.count + ' event' + (league.count === 1 ? '' : 's') + '</span></button>').join('') + '</div></section>';
}
function managerDashboardTools(manager = {}) {
  const owned = manager.hub?.owned || [];
  return '<section class="fm-dashboard-tools" aria-label="Field Manager tools"><button type="button" data-route="field-hub"><span class="fm-tool-symbol" aria-hidden="true">\u25A7</span><span><strong>Venues & community</strong><small>' + (owned.length ? owned.length + " verified field" + (owned.length === 1 ? "" : "s") + " \xB7 Post an update" : "Manage a field and share community updates") + '</small></span></button><button type="button" data-route="event-library"><span class="fm-tool-symbol" aria-hidden="true">\u25A4</span><span><strong>Leagues</strong><small>Create your league, series, seasons and events</small></span></button><button type="button" data-route="match-control"><span class="fm-tool-symbol" aria-hidden="true">\u25F7</span><span><strong>Event Control</strong><small>Run venue and league tournament matches</small></span></button><button type="button" data-route="field-playlists"><span class="fm-tool-symbol" aria-hidden="true">♫</span><span><strong>Field playlists</strong><small>Choose anthems for your field</small></span></button></section>';
}

function managerMatchesView({ state, rows, pending = [], eventSummary, savedSummary, filter = 'all', loading = false, error = '' }) {
  const visible = rows.filter(row => filter === 'all' || managerEventKind(row.event) === filter);
  const awaiting = pending.filter(item => item.canControl !== true && item.visibility !== 'DELETED' && item.kind !== 'TOURNAMENT' && (item.canDelete === true || ['AWAITING_CONFIRMATION', 'AWAITING_OPPONENT', 'HOST_FUNDING', 'AWAY_FUNDING'].includes(item.status)));
  return '<div class="desk-page-heading"><div><p class="fm-kicker">GAME DAY</p><h1>Match Control</h1><p>Open a match, run a practice clock or check in with event staff.</p></div></div>' +
    (state.session?.active && state.event?.visibility !== 'DELETED' ? '<section class="desk-next desk-resume"><div><span><small>Current match</small><h2>' + h(state.session.label || state.event.name) + '</h2></span></div><button type="button" class="desk-navy-button" data-route="live-controller">Resume match</button></section>' : '') +
    '<div class="fm-match-actions"><button type="button" class="primary" data-action="open-new-event">Create practice tournament</button><button type="button" class="primary" data-action="open-practice">Practice clock</button><button type="button" class="secondary" data-route="join-staff">Join event staff</button><a class="secondary" href="' + managerBase + '/scrimmages" target="_blank" rel="noreferrer">Arrange a scrimmage</a><a class="secondary" href="' + managerBase + '/coin-challenges" target="_blank" rel="noreferrer">Arrange a challenge</a></div>' +
    (error ? '<p class="form-error" role="alert">' + h(error) + '</p>' : '') +
    '<section class="desk-events"><div class="desk-section-heading"><h2>Your control workspaces</h2><button type="button" class="desk-refresh" data-action="refresh-events"' + (loading ? ' disabled' : '') + '>' + (loading ? 'Updating…' : 'Refresh') + '</button></div><div class="desk-filters" role="group" aria-label="Match type">' +
    [['all', 'All'], ['tournament', 'Tournaments'], ['scrimmage', 'Scrimmages'], ['challenge', 'Challenges']].map(([key, label]) => '<button type="button" data-action="filter-manager-matches" data-kind="' + key + '" aria-pressed="' + (filter === key) + '">' + label + '</button>').join('') +
    '</div><div class="desk-event-list">' + visible.map(row => '<div class="desk-record" data-manager-match="' + h(row.id) + '"><span class="fm-match-type">' + h(managerEventKind(row.event)) + '</span>' + (row.local ? savedSummary(row.id, row.workspace) : eventSummary(row.event, 'Open workspace')) + '</div>').join('') +
    (!visible.length ? '<div class="desk-empty"><h3>' + (loading ? 'Loading your matches…' : 'No ' + (filter === 'all' ? 'matches' : filter + 's') + ' yet') + '</h3><p>Agreed Game Time matches and your saved tournaments appear here. You can open a practice clock at any time.</p></div>' : '') + '</div></section>' +
    (awaiting.length ? '<section class="fm-pending"><h2>Game Time matches & requests</h2><p>Review the agreement or permanently delete a match you created.</p>' + awaiting.map(item => '<article><div><strong>' + h(item.name) + '</strong><p>' + h(item.statusLabel) + '</p></div><a class="secondary" href="' + managerBase + h(/^\/(?!\/)/.test(item.gameTimePath || '') ? item.gameTimePath : '/events/mine') + '" target="_blank" rel="noreferrer">Review agreement</a>' + (item.canDelete?deleteResourceButton('EVENT',item.id,item.name):'') + '</article>').join('') + '</section>' : '');
}
function belongsToField(event, field, directory) {
  const id = event.fieldId || event.matchTerms?.fieldId;
  if (id) return id === field.id;
  return cleanName(event.venue || event.venueName) === cleanName(field.name) && directory.filter(item => cleanName(item.name) === cleanName(field.name)).length === 1;
}
function createFieldManager({ root, stamp, request, changed, navigate, notify, events }) {
  let identity, generation = 0, pending = null;
  let model;
  function reset() {
    generation++;
    pending = null;
    model = { hub: null, feed: [], loading: false, busy: false, error: "", notice: "", selected: "", mode: "", editing: null, draft: null, claim: {}, preview: false };
  }
  reset();
  function sync() {
    const current = stamp();
    if (identity !== current) {
      identity = current;
      reset();
    }
    return current;
  }
  function snapshot() {
    sync();
    return model;
  }
  const ownedField = (id) => model.hub?.owned?.find((field) => field.id === id);
  const update = () => changed();
  async function load(force = false) {
    const actor = sync();
    if (pending) return pending;
    if (model.hub && !force) return model.hub;
    const run = generation;
    model.loading = true;
    model.error = "";
    pending = (async () => {
      const result = await Promise.allSettled([request("/api/fields/hub"), request("/api/game-time/player/field-community")]);
      if (stamp() !== actor || generation !== run) return;
      if (result[0].status === "rejected") {
        model.error = result[0].reason.message || "Could not load field access.";
        return;
      }
      const hub = result[0].value;
      model.hub = { eventDrafts:hub.eventDrafts || {}, fields: Array.isArray(hub.fields) ? hub.fields : [], owned: Array.isArray(hub.owned) ? hub.owned : [], claims: Array.isArray(hub.claims) ? hub.claims : [], posts: Array.isArray(hub.posts) ? hub.posts : [] };
      if (!ownedField(model.selected)) model.selected = model.hub.owned[0]?.id || "";
      model.feed = result[1].status === "fulfilled" && Array.isArray(result[1].value?.events) ? result[1].value.events : [];
    })().catch((error) => {
      if (stamp() === actor && generation === run) model.error = error.message;
    }).finally(() => {
      if (stamp() === actor && generation === run) {
        model.loading = false;
        pending = null;
        update();
      }
    });
    return pending;
  }
  function newPost(post = null, inProfile = false) {
    sync();
    const field = ownedField(post?.fieldId || model.selected);
    if (!field) {
      model.error = "Verified field ownership is required to post updates.";
      update();
      return;
    }
    model.selected = field.id;
    model.editing = post;
    model.mode = inProfile ? "profile-post" : "post";
    model.preview = false;
    model.error = "";
    model.notice = "";
    model.draft = { fieldId: field.id, kind: post?.kind || "UPDATE", title: post?.title || "", body: post?.body || "", startsAt: timeInput(post?.startsAt), endsAt: timeInput(post?.endsAt || Date.now() + 7 * 864e5), flyerId:post?.flyerId || null, linkUrl: post?.linkUrl || "" };
    if (inProfile) update();
    else navigate("field-hub");
  }
  const capture = (form) => Object.fromEntries(new FormData(form));
  async function mutation(body, success) {
    const actor = sync();
    if (model.busy) return;
    const run = ++generation;
    pending = null;
    model.loading = false;
    model.busy = true;
    model.error = "";
    update();
    try {
      const value = await request("/api/fields/hub", { method: "POST", body: JSON.stringify(body) });
      if (stamp() !== actor || generation !== run) return;
      success?.(value);
      model.notice = body.action === "REQUEST_CLAIM" ? "Verification requested. PBN will review your field access." : value.state === "PUBLISHED" ? "Published to your field\u2019s community board in Game Time." : value.state === "HIDDEN" ? "Post unpublished from Game Time." : "Draft saved.";
      await load(true);
    } catch (error) {
      if (stamp() === actor && generation === run) model.error = error.message || "Could not save. Please try again.";
    } finally {
      if (stamp() === actor && generation === run) {
        model.busy = false;
        update();
      }
    }
  }
  function postBody(state) {
    const d = model.draft;
    if (!d || !ownedField(d.fieldId)) throw Error("Verified field ownership is required to publish.");
    if (!d.title?.trim() || !d.body?.trim()) throw Error("Add a title and details.");
    const endsAt = new Date(d.endsAt);
    if (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= Date.now()) throw Error("Choose a future expiry time.");
    let startsAt = null;
    if (d.kind === "EVENT") {
      const start = new Date(d.startsAt);
      if (!Number.isFinite(start.getTime()) || start > endsAt) throw Error("Choose a start time before the event ends.");
      startsAt = start.toISOString();
    }
    if (d.linkUrl) {
      const url = new URL(d.linkUrl);
      if (url.protocol !== "https:" || url.username || url.password) throw Error("Use an HTTPS link.");
    }
    return { action: "SAVE_POST", ...d, state, startsAt, endsAt: endsAt.toISOString(), ...model.editing ? { id: model.editing.id, version: model.editing.version } : {} };
  }
  function postManagementView() {
    const model = snapshot(), selected = ownedField(model.selected);
    if (!selected) return "";
    const busy = model.busy;
    const mine = model.hub.posts.filter(post => post.fieldId === selected.id)
      .sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const editing = model.mode === "profile-post" && model.draft;
    const feedback = model.error ? '<p role="alert">' + h(model.error) + '</p>' :
      model.notice ? '<p role="status">' + h(model.notice) + '</p>' : '';
    return '<details data-post-management="' + h(selected.id) + '"' + (editing || busy || feedback ? ' open' : '') +
      '><summary>Manage posts and drafts</summary>' + feedback + (editing ? editorView() :
      mine.length ? mine.map((post) => '<article class="fm-post"><div><span class="fm-status">' + h(post.state === "PUBLISHED" && Date.parse(post.endsAt) <= Date.now() ? "Expired" : post.state === "PUBLISHED" ? "Published" : post.state === "HIDDEN" ? "Unpublished" : "Draft") + "</span><h3>" + h(post.title) + "</h3><p>" + h(post.body) + "</p><small>" + h(post.kind === "EVENT" ? niceTime(post.startsAt) : "Field update") + " \xB7 Expires " + h(niceTime(post.endsAt)) + '</small></div><div class="fm-post-actions"><button type="button" class="secondary" data-fm-action="edit" data-post-id="' + h(post.id) + '"' + (busy ? " disabled" : "") + ">Edit</button>" + (post.state === "PUBLISHED" ? '<button type="button" class="secondary" data-fm-action="hide" data-post-id="' + h(post.id) + '"' + (busy ? " disabled" : "") + ">Unpublish</button>" : "") + deleteResourceButton("POST", post.id, post.title, busy) + "</div></article>").join("") : '<p>No posts or drafts to manage.</p>') + '</details>';
  }
  function fieldsView() {
    sync();
    const hub = model.hub, selected = ownedField(model.selected), busy = model.busy;
    let html = selected && model.mode !== 'claim' && !model.error ? '' : '<div class="desk-page-heading"><div><p class="fm-kicker">FIELD OWNERS</p><h1>Venues & community</h1><p>Manage your field and keep players up to date in Game Time.</p></div><button type="button" class="secondary" data-fm-action="refresh"' + (model.loading || busy ? " disabled" : "") + ">Refresh</button></div>";
    if (model.notice) html += '<p class="fm-notice" role="status">' + h(model.notice) + "</p>";
    if (model.error) html += '<p class="form-error" role="alert">' + h(model.error) + "</p>";
    if (!hub) return html + '<section class="fm-panel"><h2>' + (model.loading ? "Loading your field access\u2026" : "Field tools are unavailable") + "</h2><p>" + (model.loading ? "Checking your verified fields and community posts." : "Refresh to try again. Your match controls remain available.") + "</p></section>";
    html += '<div class="fm-field-cards">' + hub.owned.map((field) => '<button type="button" data-fm-action="select" data-field-id="' + h(field.id) + '" aria-pressed="' + (model.selected === field.id) + '"><span class="fm-field-mark" aria-hidden="true">' + h(field.name.split(/\s+/).map((word) => word[0]).slice(0, 2).join("")) + "</span><span><strong>" + h(field.name) + "</strong><span>" + h([field.city, field.state].filter(Boolean).join(", ")) + "</span></span></button>").join("") + "</div>";
    if (!hub.owned.length) html += '<section class="fm-panel fm-onboarding"><p class="fm-kicker">GIVE YOUR FIELD A HOME</p><h2>Keep your community in the loop.</h2><p>Claim your field to publish announcements, community events and updates on the Game Time map. PBN verifies field access before posting is enabled.</p><button type="button" class="primary" data-fm-action="claim">Request venue verification</button></section>';
    if (selected && model.mode !== "post" && model.mode !== "claim") {
      html += '<div data-community-feed-slot></div>';
    }
    if (selected && model.mode === "post" && model.draft) html += editorView();
    if (model.mode === "claim") html += claimView();
    else if (!hub.owned.length) html += '<button type="button" class="fm-text-button" data-fm-action="claim">Find your field</button>';
    if ((!hub.owned.length || model.mode === "claim") && hub.claims.length) html += '<section class="fm-panel"><h2>Field verification</h2>' + hub.claims.map((claim) => '<article class="fm-claim-status"><strong>' + h(claim.fieldName) + '</strong><span class="fm-status">' + h(claim.state) + "</span>" + (claim.reviewNote ? "<p>" + h(claim.reviewNote) + "</p>" : "") + (claim.state !== "APPROVED" ? deleteResourceButton("FIELD_CLAIM", claim.id, claim.fieldName, busy) : "") + "</article>").join("") + "</section>";
    return '<div class="fm-workspace">' + html + "</div>";
  }
  function editorView() {
    const d = model.draft, field = ownedField(d.fieldId);
    if (model.preview) return '<section class="fm-panel fm-publish-review"><p class="fm-kicker">REVIEW YOUR POST</p><h2>' + h(d.title) + '</h2><p class="fm-section-note">' + h(field.name) + " \xB7 " + (d.kind === "EVENT" ? "Community event" : "Field update") + '</p><p class="fm-post-body">' + h(d.body) + "</p>" + (d.kind === "EVENT" ? "<p>Starts " + h(niceTime(d.startsAt)) + "</p>" : "") + "<p>Visible until " + h(niceTime(d.endsAt)) + "</p>" + (d.linkUrl ? "<p>" + h(d.linkUrl) + "</p>" : "") + (d.flyerId?'<img style="max-width:100%;max-height:260px;object-fit:contain" alt="Post image" src="/api/fields/flyer/'+encodeURIComponent(d.flyerId)+'">':'')+'<p class="fm-section-note">This post will appear on your field\u2019s community board in Game Time. Followers with notifications enabled may be notified.</p><div class="fm-form-actions"><button type="button" class="secondary" data-fm-action="back-to-editor"' + (model.busy ? " disabled" : "") + '>Back to edit</button><button type="button" class="primary" data-fm-action="publish"' + (model.busy ? " disabled" : "") + ">" + (model.busy ? "Publishing\u2026" : "Publish to Game Time") + "</button></div></section>";
    return '<section class="fm-panel"><div class="fm-section-head"><div><p class="fm-kicker">' + h(field.name) + "</p><h2>" + (model.editing ? "Edit field update" : "Create field update") + '</h2></div><button type="button" class="secondary" data-fm-action="cancel"' + (model.busy ? " disabled" : "") + '>Cancel</button></div><form id="fmPostForm" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + '><label>Post image (optional)<input type="file" data-field-photo accept="image/jpeg,image/png,image/webp"></label>'+(d.flyerId?'<img style="max-width:100%;max-height:180px;object-fit:contain" alt="Post image" src="/api/fields/flyer/'+encodeURIComponent(d.flyerId)+'">':'')+'<label>Post type<select name="kind"><option value="UPDATE"' + (d.kind === "UPDATE" ? " selected" : "") + '>Field update</option><option value="EVENT"' + (d.kind === "EVENT" ? " selected" : "") + '>Community event</option></select></label><label>Title<input name="title" required maxlength="160" value="' + h(d.title) + '"></label><label>Details<textarea name="body" rows="6" required maxlength="4000">' + h(d.body) + "</textarea></label>" + (d.kind === "EVENT" ? '<label>Event starts<input name="startsAt" type="datetime-local" required value="' + h(d.startsAt) + '"></label>' : "") + "<label>" + (d.kind === "EVENT" ? "Event ends" : "Update expires") + '<input name="endsAt" type="datetime-local" required value="' + h(d.endsAt) + '"></label><p class="fm-section-note">Times use your device timezone: ' + h(Intl.DateTimeFormat().resolvedOptions().timeZone) + '.</p><label>Link (optional)<input name="linkUrl" type="url" pattern="https://.*" placeholder="https://" value="' + h(d.linkUrl) + '"></label><div class="fm-form-actions">' + (model.editing?.state !== "PUBLISHED" ? '<button type="button" class="secondary" data-fm-action="save-draft">Save draft</button>' : "") + '<button type="submit" class="primary">Review & publish</button></div></fieldset></form><p class="fm-section-note">For tournament registrations, use Create tournament in Leagues & events.</p></section>';
  }
  function claimView() {
    const c = model.claim;
    return '<section class="fm-panel"><h2>Request venue verification</h2><p>Choose your field and give PBN a business contact to verify ownership. Posting is enabled after approval.</p><form id="fmClaimForm" class="fm-form"><fieldset' + (model.busy ? " disabled" : "") + '><label>Field<select name="fieldId" required><option value="">Choose a field</option>' + model.hub.fields.map((field) => '<option value="' + h(field.id) + '"' + (c.fieldId === field.id ? " selected" : "") + ">" + h(field.name + ([field.city, field.state].filter(Boolean).length ? " \xB7 " + [field.city, field.state].filter(Boolean).join(", ") : "")) + "</option>").join("") + '</select></label><label>Business / field name<input name="businessName" maxlength="160" required value="' + h(c.businessName || "") + '"></label><label>Business email<input name="businessEmail" type="email" maxlength="200" required value="' + h(c.businessEmail || "") + '"></label><label>Business phone<input name="businessPhone" type="tel" maxlength="60" required value="' + h(c.businessPhone || "") + '"></label><label>Your relationship to this field<input name="relationship" maxlength="1000" required placeholder="Owner or authorized field manager" value="' + h(c.relationship || "") + '"></label><div class="fm-form-actions"><button type="button" class="secondary" data-fm-action="cancel">Cancel</button><button type="submit" class="primary">' + (model.busy ? "Sending\u2026" : "Request verification") + '</button></div></fieldset></form><p class="fm-section-note">Field not listed? <a href="https://www.pbnetwork.tv/fields/hub" target="_blank" rel="noreferrer">Add your field by address</a>.</p></section>';
  }
  root.addEventListener("input", (event) => {
    if (event.target.closest("#fmPostForm")) model.draft = { ...model.draft, ...capture(event.target.closest("form")) };
    if (event.target.closest("#fmClaimForm")) model.claim = capture(event.target.closest("form"));
  });
  root.addEventListener("change", (event) => {
    if(event.target.matches("[data-field-photo]")){
      const file=event.target.files[0], draft=model.draft, actor=stamp();
      if(!file||!draft||model.busy)return;
      model.busy=true; model.error=""; update();
      window.uploadVenuePhoto(draft.fieldId,file).then(id=>{
        if(actor===stamp()&&draft===model.draft) draft.flyerId=id;
      }).catch(err=>{if(actor===stamp())model.error=err.message;}).finally(()=>{if(actor===stamp()){model.busy=false;update();}});
      return;
    }
    if (event.target.closest("#fmPostForm") && event.target.name === "kind") {
      model.draft = { ...model.draft, ...capture(event.target.closest("form")) };
      model.preview = false;
      update();
    }
    if (event.target.closest("#fmClaimForm")) model.claim = capture(event.target.closest("form"));
  });
  root.addEventListener("submit", (event) => {
    if (!["fmPostForm", "fmClaimForm"].includes(event.target.id)) return;
    event.preventDefault();
    event.stopPropagation();
    sync();
    if (model.busy || !event.target.reportValidity()) return;
    if (event.target.id === "fmClaimForm") {
      model.claim = capture(event.target);
      void mutation({ action: "REQUEST_CLAIM", ...model.claim }, () => {
        model.mode = "";
        model.claim = {};
      });
    } else {
      model.draft = { ...model.draft, ...capture(event.target) };
      try {
        postBody("PUBLISHED");
        model.preview = true;
        model.error = "";
      } catch (error) {
        model.error = error.message;
      }
      update();
    }
  });
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-fm-action]");
    if (!button) return;
    event.stopPropagation();
    sync();
    if (button.disabled || model.busy) return;
    const action = button.dataset.fmAction;
    if (action === "refresh") {
      void load(true);
      update();
    } else if (action === "select") {
      if (ownedField(button.dataset.fieldId)) {
        model.selected = button.dataset.fieldId;
        model.mode = "";
        model.draft = null;
        model.editing = null;
        model.error = "";
        update();
      }
    } else if (action === "new-post") newPost();
    else if (action === "claim") {
      model.mode = "claim";
      model.error = "";
      update();
    } else if (action === "cancel") {
      model.mode = "";
      model.draft = null;
      model.editing = null;
      model.preview = false;
      update();
    } else if (action === "back-to-editor") {
      model.preview = false;
      update();
    } else if (action === "edit") {
      const post = model.hub?.posts.find((item) => item.id === button.dataset.postId);
      if (post) newPost(post, Boolean(button.closest("[data-post-management]")));
    } else if (action === "hide") {
      const post = model.hub?.posts.find((item) => item.id === button.dataset.postId);
      if (post && ownedField(post.fieldId)) void mutation({ action: "SAVE_POST", id: post.id, version: post.version, fieldId: post.fieldId, state: "HIDDEN" });
    } else if (action === "save-draft" || action === "publish") {
      const form = root.querySelector("#fmPostForm");
      if (form) {
        model.draft = { ...model.draft, ...capture(form) };
        if (!form.reportValidity()) return;
      }
      try {
        const body = postBody(action === "publish" ? "PUBLISHED" : "DRAFT");
        void mutation(body, () => {
          model.mode = "";
          model.draft = null;
          model.editing = null;
          model.preview = false;
        });
      } catch (error) {
        model.error = error.message;
        update();
      }
    }
  });
  return { load, snapshot, fieldsView, postManagementView, reset: () => {
    identity = stamp();
    reset();
  }, newPost };
}

export { createFieldManager, managerEventKind, managerLeagueKey, managerLeagueTools, managerDashboardTools, managerMatchesView, belongsToField };
