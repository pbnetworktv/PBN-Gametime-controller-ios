import { htmlText as h } from "./companion-view.js";
import { eventListingControls } from "./event-listing-controls.js";
import { managerLeagueTools, managerLeagueKey, managerDashboardTools } from "./field-manager.js";
import { calendarEventDate, calendarEventTime, deskCalendarView } from "./desk-calendar.js";

const gameTime = "https://www.pbnetwork.tv/game-time/app";
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  scrimmage: '<path d="m5 3 16 16-2 2L3 5V3h2Zm14 0L3 19l2 2L21 5V3h-2ZM5 16l3 3m8-14 3 3"/>',
  staff: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  account: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 0 1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/>',
};

export function deskIcon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.calendar}</svg>`;
}

var destinations = [
  ["command-home", "Dashboard", "Home", "home"],
  ["field-hub", "Venues", "Venues", "home"],
  ["all-events", "Events", "Events", "calendar"],
  ["event-library", "Leagues", "Leagues", "calendar"],
  ["match-control", "Event Control", "Control", "clock"],
  ["settings", "Settings", "More", "more"]
];

function activeDestination(route) {
  return destinations.some(([target]) => target === route) ? route : ["scrimmage-library","live-controller","event-dashboard","event-settings","master-schedule","schedule-builder","standings","playoffs","teams","divisions","fields","staff","publishing","activity"].includes(route) ? "match-control" : route === "join-staff" || route === "learning-center" ? "settings" : "event-library";
}

export function deskNavigation(route, mobile = false) {
  return `<nav class="${mobile ? "bottom-nav desk-bottom-nav" : "desk-desktop-nav"}" aria-label="${mobile ? "Primary" : "Dashboard"} navigation">${destinations.map(([target, label, short, icon]) => `<button type="button" data-route="${target}"${activeDestination(route) === target ? ' class="active" aria-current="page"' : ""}>${mobile ? deskIcon(icon) : ""}<span>${mobile ? short : label}</span></button>`).join("")}</nav>`;
}
export function deskHeader(state) {
  if (state.route === "role-choice") return '<header class="desk-header fm-role-header"><div class="desk-header-inner"><div class="desk-brand"><span class="desk-logo-art"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" width="1080" height="1023"></span><span class="desk-controller-word">Field Manager</span></div><button type="button" class="fw-tools" data-action="select-start-role" data-start-role="overview"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="2" width="6" height="6" rx="1"/><rect x="12" y="2" width="6" height="6" rx="1"/><rect x="2" y="12" width="6" height="6" rx="1"/><rect x="12" y="12" width="6" height="6" rx="1"/></svg>All tools</button></div></header>';
  const name = state.member?.screenName || state.member?.firstName || "Your account";
  return `<header class="desk-header"><div class="desk-header-inner"><button type="button" class="desk-brand" data-route="command-home" aria-label="GameTime Field Manager dashboard"><span class="desk-logo-art"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" width="1080" height="1023" decoding="async"></span><span class="desk-controller-word">Field Manager</span></button>${deskNavigation(state.route)}<button type="button" class="fm-role-change" data-route="role-choice" aria-label="Choose a different workspace">Switch role</button><button type="button" class="desk-account" data-route="settings" aria-label="Account settings for ${h(name)}">${deskIcon("account")}</button></div></header>`;
}

export function deskDate(event) {
  const raw = calendarEventDate(event);
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(raw + "T12:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return null;
  return { raw, day: raw.slice(8), month: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }), label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) };
}
export function deskPublication(event) {
  if (event.visibility === "UNLISTED") return { key: "unlisted", label: "Unlisted" };
  if (event.publishedToGameTime === true || event.visibility === "PUBLIC") return { key: "published", label: "Published" };
  return { key: "drafts", label: event.source === "local" || /^draft$/i.test(event.status || "") ? "Draft" : "Private" };
}
export function deskTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value || "")) return value || "";
  const [hours, minutes] = value.split(":").map(Number);
  if (hours > 23 || minutes > 59) return value;
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}
function isScrimmage(event, workspace) {
  return Boolean(/scrimmage|challenge|practice/i.test(event.eventType || event.kind || "") || event.coinChallenge || workspace?.session?.type === "scrimmage");
}
export function deskItems(state, view = "dashboard") {
  const setups = state.remoteSetups || [];
  const deleted = new Set(setups.filter(item => item.visibility === "DELETED").map(item => item.id));
  const rows = (state.remoteEvents || []).filter(event => event.visibility !== "DELETED" && !deleted.has(event.id)).map(event => ({ id: event.id, event, local: false }));
  const seen = new Set(rows.map(item => item.id));
  const workspaces = { ...(state.eventWorkspaces || {}) };
  if (state.event?.id && state.event.source !== "PBN") workspaces[state.event.id] = { ...workspaces[state.event.id], event: state.event, session: state.session, controller: state.controller };
  for (const [id, workspace] of Object.entries(workspaces)) {
    if (!workspace?.event || !id || seen.has(id) || deleted.has(id) || workspace.event.visibility === "DELETED" || workspace.event.source === "PBN" || workspace.event.source === "demo" || id === "event-demo") continue;
    rows.push({ id, event: workspace.event, workspace, local: true });
    seen.add(id);
  }
  return rows.filter(item => view === "dashboard" || isScrimmage(item.event, item.workspace) === (view === "scrimmages")).sort((a, b) => (deskDate(a.event)?.raw || "9999").localeCompare(deskDate(b.event)?.raw || "9999") || String(a.event.name || "").localeCompare(String(b.event.name || "")));
}
export function deskEventRow({ event, attributes = "", details, label = "Open", note = "", href = "", badge }) {
  const date = deskDate(event), publication = badge || deskPublication(event);
  const tag = href ? "a" : "button";
  const control = href ? `href="${h(href)}" target="_blank" rel="noreferrer"` : 'type="button"';
  return `<${tag} ${control} class="event-summary desk-event-row" ${attributes}><span class="desk-date" aria-hidden="true">${date ? `<small>${h(date.month)}</small><strong>${h(date.day)}</strong>` : deskIcon("calendar")}</span><span class="desk-event-name"><strong>${h(event.name)}</strong><small>${h(details || [date?.label, event.venue].filter(Boolean).join(" · "))}</small>${note ? `<small>${h(note)}</small>` : ""}</span><span class="desk-event-meta"><span class="desk-badge ${publication.key}">${h(publication.label)}</span><span class="desk-row-label">${h(label)}</span></span></${tag}>`;
}
const gameTimeLink = path => gameTime + (typeof path === "string" && /^\/(?!\/)/.test(path) ? path : "/events/mine");

export function deskScheduleItems(state, view = "dashboard") {
  const rows = deskItems(state, view), seen = new Set(rows.map(item => item.id));
  for (const event of state.remoteSetups || []) {
    if (!event.id || seen.has(event.id) || event.visibility === "DELETED" || view !== "dashboard" && isScrimmage(event) !== (view === "scrimmages")) continue;
    rows.push({ id: event.id, event, pending: true });
    seen.add(event.id);
  }
  return rows;
}

function companionHomeView({ state, staff, loading, error, eventSummary, savedSummary, listingBusy = false, view = "dashboard", filter = "all", calendar = {}, manager = {}, leagueFilter = "" }) {
  const setups = state.remoteSetups || [], session = state.session || {};
  const rows = deskItems(state, view).filter((row) => view !== "events" || row.event.registrationProfile?.organizerType === "LEAGUE" || !row.event.registrationProfile?.organizerType && Boolean(row.event.registrationProfile?.leagueId || row.event.registrationProfile?.leagueName));
  const sharedIds = new Set((state.remoteEvents || []).map((event) => event.id));
  const pending = setups.filter((item) => item.visibility !== "DELETED" && !sharedIds.has(item.id) && (view === "dashboard" || isScrimmage(item) === (view === "scrimmages")));
  const deleted = setups.filter((item) => item.visibility === "DELETED" && item.canManageListing);
  const titles = { dashboard: "Dashboard", events: "League events", scrimmages: "Scrimmages & challenges" };
  const inLeague = (item) => view !== "events" || !leagueFilter || managerLeagueKey(item.event) === leagueFilter;
  const visible = rows.filter((item) => inLeague(item) && (filter === "all" || deskPublication(item.event).key === filter));
  const summary = (item) => item.local ? savedSummary(item.id, item.workspace) : eventSummary(item.event);
  const scheduleSummary = (item) => item.pending ? deskEventRow({ event: item.event, details: [deskTime(calendarEventTime(item.event)), item.event.venue, item.event.statusLabel].filter(Boolean).join(" \xB7 "), label: "Review", href: gameTimeLink(item.event.gameTimePath), badge: { key: "pending", label: "Pending" } }) : item.local ? savedSummary(item.id, item.workspace) : eventSummary(item.event, "Open");
  if (view === "dashboard" && !loading && !error && !rows.length && !pending.length && !deleted.length && !session.active && !staff?.active && manager.hub) {
    const owned = manager.hub.owned;
    const venue = owned.find(field => field.id === manager.selected) || owned[0];
    const awaiting = manager.hub.claims?.some(claim => claim.state === "PENDING");
    const title = venue ? "Create your first event" : awaiting ? "Check your venue request" : "Set up your venue";
    const detail = venue ? "Choose a date and format for your first tournament at " + h(venue.name) + "." : awaiting ? "Open Venues to see your verification status." : "Find your field and request access to manage it.";
    const control = venue ? 'data-org-action="event" data-org-type="FIELD" data-org-id="' + h(venue.id) + '"' : 'data-route="field-hub"';
    return '<div class="desk-overview" data-desk-view="dashboard"><h1>Dashboard</h1><section class="fm-panel"><p class="fm-kicker">NEXT STEP</p><h2>' + title + '</h2><p>' + detail + '</p><button type="button" class="primary" ' + control + '>' + (venue ? "Create event" : awaiting ? "View request" : "Find my field") + '</button></section><details class="fm-panel"><summary>More tools</summary>' + managerDashboardTools(manager) + '<button type="button" class="secondary" data-learning-action="hub">Help &amp; walkthroughs</button></details></div>';
  }
  const calendarHtml = view === "dashboard" ? deskCalendarView({ items: deskScheduleItems(state), selectedDate: calendar.selectedDate, mode: calendar.mode, loading, renderEvent: scheduleSummary }) : "";
  return `<div class="desk-overview"><div class="desk-page-heading" data-desk-view="${view}"><div><h1>${titles[view]}</h1><p>${view === "dashboard" ? "Your fields, leagues and game day in one place." : view === "events" ? "Create tournaments, manage registrations and publish to Game Time." : "Arrange play in Game Time, then run the agreed match in Match Control."}</p></div></div>
${session.active && state.event?.visibility !== "DELETED" ? `<section class="desk-next desk-resume"><div><span class="desk-match-marker" aria-hidden="true"></span><span><small>Current match</small><h2>${h(session.label || "Controller session")}</h2></span></div><button type="button" class="desk-navy-button" data-route="live-controller">Resume</button></section>` : ""}
<div class="desk-heading-actions"><a class="secondary" href="${gameTime}/scrimmages" target="_blank" rel="noreferrer">${deskIcon("scrimmage")}New scrimmage</a><button type="button" class="primary" data-action="open-new-event">${deskIcon("calendar")}Create event</button></div></div>
${error ? `<p class="desk-error form-error" role="alert">${h(error)} Your saved events are still available.</p>` : ""}
<div class="desk-columns"><div class="desk-primary">${calendarHtml}<section class="desk-events" aria-labelledby="desk-events-title"><div class="desk-section-heading"><h2 id="desk-events-title">${view === "scrimmages" ? "Your matches" : "Your events"}</h2>${state.authMode === "member" ? `<button type="button" class="desk-refresh" data-action="refresh-events" aria-label="${error ? "Retry loading events" : "Refresh events"}"${loading ? " disabled" : ""}>${deskIcon("refresh")}<span>${loading ? "Updating\u2026" : error ? "Retry" : "Refresh"}</span></button>` : ""}</div>
${view === "events" ? managerLeagueTools(rows, leagueFilter) : ""}
<div class="desk-filters" role="group" aria-label="Event visibility">${[["all", "All"], ["published", "Published"], ["drafts", "Drafts"]].map(([key, label]) => `<button type="button" data-action="filter-desk-events" data-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join("")}</div>
<div class="desk-event-list"${loading ? ' aria-busy="true"' : ""}>${rows.map((item) => `<div class="desk-record" data-desk-event="${h(item.id)}"${!inLeague(item) || filter !== "all" && deskPublication(item.event).key !== filter ? " hidden" : ""}>${summary(item)}${eventListingControls(setups.find((setup) => setup.id === item.id), listingBusy)}</div>`).join("")}${!visible.length ? `<div class="desk-empty">${deskIcon("calendar")}<h3>${loading && !rows.length ? "Loading your events\u2026" : filter !== "all" ? `No ${filter === "drafts" ? "draft" : "published"} events` : view === "scrimmages" ? "No matches yet" : "No events yet"}</h3><p>${filter !== "all" ? "Choose All to see the rest of your events." : view === "scrimmages" ? "Agree a scrimmage in GameTime, or open a practice clock." : "Create your first event. Your drafts and GameTime matches will appear here."}</p></div>` : ""}</div>
${deleted.length ? `<details class="deleted-listings"><summary>Deleted listings (${deleted.length})</summary>${deleted.map((item) => `<section class="setup-pending"><h3>${h(item.name)}</h3><p>Hidden from public events and your active dashboard.</p><small>${h(item.venue)}</small>${eventListingControls(item, listingBusy)}</section>`).join("")}</details>` : ""}</section></div>
<aside class="desk-sidebar"><section class="desk-sidebar-section"><h2>Your workspace</h2>${managerDashboardTools(manager)}</section>${pending.length ? `<section class="desk-sidebar-section"><h2>From GameTime</h2>${pending.map((item) => `<article class="setup-pending desk-incoming"><div>${deskIcon(isScrimmage(item) ? "scrimmage" : "calendar")}<span><h3>${h(item.name)}</h3><p>${h(item.statusLabel || "Waiting for confirmation")}</p>${item.venue ? `<small>${h(item.venue)}</small>` : ""}</span></div><a class="secondary" href="${h(gameTimeLink(item.gameTimePath))}" target="_blank" rel="noreferrer">View in GameTime</a>${eventListingControls(item, listingBusy)}</article>`).join("")}</section>` : ""}
${staff?.active ? `<section class="desk-sidebar-section desk-staff"><h2>Your staff role</h2><p>${h(staff.active.day)}</p><button type="button" class="secondary" data-action="resume-staff-role">Return to role</button></section>` : ""}
<section class="desk-sidebar-section desk-tools"><h2>Game day tools</h2><button type="button" data-route="scrimmage-library"><span><strong>My scrimmages & challenges</strong><small>Shared matches and invitations</small></span></button><button type="button" data-action="open-practice">${deskIcon("clock")}<span><strong>Practice clock</strong><small>Single or split deck</small></span></button><button type="button" data-route="join-staff" aria-label="Join event staff">${deskIcon("staff")}<span><strong>Join staff</strong><small>Use your organizer\u2019s invite code</small></span></button><a class="desk-challenges-link" href="${gameTime}/coin-challenges" target="_blank" rel="noreferrer">${deskIcon("scrimmage")}<span><strong>Challenges</strong><small>Manage invitations in GameTime</small></span></a><a class="desk-text-link" href="${gameTime}/events/mine" target="_blank" rel="noreferrer">My GameTime events</a></section>
<section class="desk-connection${error ? " needs-update" : ""}">${deskIcon("link")}<div><strong>${state.authMode !== "member" ? "Saved on this device" : error ? "GameTime update unavailable" : loading ? "Updating GameTime" : "GameTime connected"}</strong><p>${state.authMode === "member" ? "Published events appear in GameTime." : "Sign in to connect your GameTime events."}</p></div></section></aside></div>`;
}

export { companionHomeView };

