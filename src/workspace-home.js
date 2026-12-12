import { htmlText as h } from "./companion-view.js";
import { deskIcon, deskTime } from "./companion-home.js";

const dateLabel = (day, format) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-US", format);
const sorted = (items) =>
  items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.start || "").localeCompare(b.start || ""),
  );
const hours = (start, end) =>
  [start, end].filter(Boolean).map(deskTime).join(" – ");
const scopeKey = (s) => s.type + ":" + s.id;

function scopedEvent(event, scope) {
  const p = event.registrationProfile || {};
  const ids =
    scope.type === "FIELD"
      ? [event.fieldId, event.venueId, p.fieldId, p.venueId]
      : [event.leagueId, p.leagueId];
  return (
    ids.includes(scope.id) ||
    (p.organizerType === scope.type && p.organizerId === scope.id)
  );
}

export async function readHomeCalendar(request, scope, stillCurrent) {
  const bookings = [],
    seen = new Set();
  let after = "",
    agreements = [];
  do {
    const query = new URLSearchParams({
      type: scope.type,
      id: scope.id,
      after,
    });
    const result = await request(
      "/api/game-time/player/field-bookings?" + query,
    );
    if (!stillCurrent()) return;
    if (!after) agreements = result.dateRequests || [];
    bookings.push(
      ...(result.bookings || []).filter(
        (b) => b.status === "Confirmed" || b.status === "Checked in",
      ),
    );
    after = result.next || "";
    if (after && seen.has(after))
      throw Error("Could not finish loading the calendar.");
    seen.add(after);
  } while (after);
  return { bookings, agreements };
}

export function workspaceHome({
  scopes,
  scope,
  calendar,
  events,
  today,
  role,
  staff,
  session,
  ownerError,
  eventsError,
  generation,
}) {
  const select =
    scopes.length > 1
      ? '<select aria-label="Managing workspace" data-home-picker>' +
        scopes
          .map(
            (s) =>
              '<option value="' +
              h(scopeKey(s)) +
              '"' +
              (scopeKey(s) === scopeKey(scope) ? " selected" : "") +
              ">" +
              h(s.name) +
              " · " +
              (s.type === "FIELD" ? "Venue" : "League") +
              "</option>",
          )
          .join("") +
        "</select>"
      : "<strong>" + h(scope?.name || "My workspace") + "</strong>";
  const intro =
    '<div class="fm-focus-home" data-desk-view="dashboard"><div class="fm-managing"><small>Managing</small>' +
    select +
    "</div><h1>Home</h1>";
  const button = (attrs, label) =>
    '<button type="button" class="fm-home-action" ' +
    attrs +
    ">" +
    h(label) +
    ' <span aria-hidden="true">→</span></button>';
  const card = (kind, title, detail, attrs, label, when = "") =>
    '<section class="fm-home-card"><div class="fm-home-kind">' +
    h(kind) +
    "</div><h2>" +
    h(title) +
    "</h2>" +
    (detail ? "<p>" + h(detail) + "</p>" : "") +
    when +
    button(attrs, label) +
    "</section>";
  if (!scope) {
    let field = role === "field",
      league = role === "league";
    return (
      intro +
      card(
        ownerError ? "Workspace unavailable" : "Your workspace",
        ownerError
          ? "Could not load your workspaces"
          : session?.active
            ? "Your current match"
            : staff?.active
              ? "Your event assignment"
              : league
                ? "Manage your league"
                : field
                  ? "Manage a venue"
                  : "Choose a workspace",
        "",
        ownerError
          ? 'data-action="retry-home-scopes"'
          : session?.active
            ? 'data-route="live-controller"'
            : staff?.active
              ? 'data-action="resume-staff-role"'
              : league
                ? 'data-route="event-library"'
                : field
                  ? 'data-route="field-hub"'
                  : 'data-route="role-choice"',
        ownerError
          ? "Try again"
          : session?.active
            ? "Resume controller"
            : staff?.active
              ? "Open staff workspace"
              : league
                ? "Open Leagues"
                : field
                  ? "Open Venues"
                  : "Choose workspace",
      ) +
      "</div>"
    );
  }
  const book =
    'data-route="field-bookings" data-home-type="' +
    scope.type +
    '" data-home-id="' +
    h(scope.id) +
    '"';
  const agreements = calendar?.agreements || [];
  const confirmed = sorted(
    [
      ...agreements
        .filter((r) => r.status === "Approved")
        .map((r) => ({ ...r, venue: r.fieldName })),
      ...(calendar?.bookings || []).map((b) => ({
        ...b,
        venue: scope.type === "FIELD" ? scope.name : b.area,
      })),
    ].filter((r) => r.date && (r.endDate || r.date) >= today),
  );
  const request = sorted(
    agreements
      .filter(
        (r) =>
          (r.status === "Pending" || (r.status === "Approved" && r.offer)) &&
          (r.due || (r.status === "Pending" ? "FIELD" : "")) === scope.type,
      )
      .map((r) => ({ ...r, ...r.offer, id: r.id }))
      .filter((r) => r.date),
  )[0];
  const upcoming = sorted(
    events
      .filter(
        (e) =>
          scopedEvent(e, scope) &&
          e.startDate &&
          (e.endDate || e.startDate) >= today &&
          !/cancel|deleted|completed|final/i.test(e.status || "") &&
          e.visibility !== "DELETED",
      )
      .map((e) => ({ ...e, date: e.startDate, start: e.startTime })),
  );
  const live = upcoming.find(
    (e) => e.date <= today && e.schedule?.length && e.canControl !== false,
  );
  const build =
    scope.type === "LEAGUE" &&
    upcoming.find(
      (e) =>
        !e.schedule?.length &&
        e.registrationProfile?.divisions?.length &&
        e.registrationProfile.divisions.every(
          (d) => Date.parse(d.registrationClosesAt) <= Date.now(),
        ),
    );
  const when = (date, start, end) =>
    '<div class="fm-home-when">' +
    deskIcon("calendar") +
    "<div><strong>" +
    h(dateLabel(date, { weekday: "long", month: "long", day: "numeric" })) +
    "</strong><small>" +
    h(hours(start, end)) +
    "</small></div></div>";
  const open = (e, task) =>
    'data-action="open-remote-event" data-event-id="' +
    h(e.id) +
    '" data-league-task="' +
    task +
    '"';
  let primary;
  if (live)
    primary = card(
      "Game day",
      live.name,
      live.venue,
      open(live, "control"),
      "Open Event Control",
    );
  else if (request)
    primary = card(
      scope.type === "FIELD" ? "Date request" : "Proposed changes",
      scope.type === "FIELD" ? request.leagueName : request.fieldName,
      request.title,
      book + ' data-booking-agreement="' + h(request.id) + '"',
      scope.type === "FIELD" ? "Review" : "Review date request",
      when(request.date, request.start, request.end),
    );
  else if (build)
    primary = card(
      "Registration closed",
      build.name,
      build.venue,
      open(build, "schedule"),
      "Build schedule",
    );
  else if (calendar?.error)
    primary = card(
      "Calendar unavailable",
      "Could not load your calendar",
      "",
      'data-action="retry-home-calendar"',
      "Try again",
    );
  else if (!calendar) primary = '<p role="status">Loading your calendar…</p>';
  else if (scope.type === "LEAGUE")
    primary = card(
      "League calendar",
      "Plan your next event",
      "",
      book + ' data-booking-request="1"',
      "Request a field date",
    );
  else
    primary = card(
      "Venue calendar",
      "Plan your next event",
      "",
      'data-org-action="event" data-org-type="FIELD" data-org-id="' +
        h(scope.id) +
        '"',
      "Create an event",
    );
  const linked = new Set(confirmed.map((item) => item.eventId).filter(Boolean));
  const published = upcoming.filter(
    (e) =>
      (e.publishedToGameTime || e.visibility === "PUBLIC") && !linked.has(e.id),
  );
  const next = sorted([
    ...confirmed,
    ...published.map((e) => ({ ...e, title: e.name })),
  ])[0];
  const row = next
    ? '<div class="fm-home-next"><div class="fm-home-tile"><small>' +
      h(dateLabel(next.date, { month: "short" })) +
      "</small><strong>" +
      h(next.date.slice(-2)) +
      "</strong></div><div><strong>" +
      h(next.title) +
      "</strong><small>" +
      h([deskTime(next.start), next.venue].filter(Boolean).join(" · ")) +
      "</small><small>Confirmed</small></div></div>"
    : calendar && !calendar.error
      ? "<p>No confirmed bookings yet.</p>"
      : "";
  if (scope.type === 'FIELD') {
    const switching = scopes.length > 1 ? select : '<span>Venue home</span>';
    const calendarLink = '<button type="button" '+book+'>Bookings</button>';
    const attention = live || request || calendar?.error ? primary : '';
    const reminder = next && !live ? '<div class="vh-next"><span>Up next</span>'+row+'</div>' : '';
    return '<div class="venue-home" data-desk-view="dashboard" data-venue-home="'+h(scope.id)+'" data-venue-name="'+h(scope.name)+'" data-home-generation="'+h(String(generation))+'">'+
      '<div class="vh-tools">'+switching+'<a target="_blank" rel="noopener" href="/game-time/app/map/communities/'+encodeURIComponent(scope.id)+'">Player view</a></div>'+
      '<div data-home-banner></div>'+
      '<div class="vh-alerts">'+attention+(eventsError?'<p role="status">Event updates unavailable. <button data-action="refresh-events">Retry</button></p>':'')+'</div>'+
      '<div class="vh-community"><h2>Community</h2><button class="vh-back" type="button" hidden>← Community</button>'+calendarLink+'</div>'+
      '<div data-home-composer></div><div data-community-feed-slot></div>'+reminder+'</div>';
  }
  return (
    intro +
    primary +
    (eventsError
      ? '<p role="status">Event updates unavailable. <button data-action="refresh-events">Retry</button></p>'
      : "") +
    '<section class="fm-home-up"><header><h2>Up next</h2><button ' +
    book +
    ">View calendar</button></header>" +
    row +
    "</section></div>"
  );
}
