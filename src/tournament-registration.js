
  var h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var options = (values, value) => values.map((item) => {
    const [id, label] = Array.isArray(item) ? item : [item, item];
    return `<option value="${h(id)}"${String(id) === String(value) ? " selected" : ""}>${h(label)}</option>`;
  }).join("");
  function newRegistrationDivision(name = "Open", date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
    const day = (offset) => new Date(Date.parse(date + "T12:00:00Z") + offset * 864e5).toISOString().slice(0, 10) + "T23:59";
    return { id: "division-" + crypto.randomUUID(), name, format: "Race-to", teamSize: 5, maxRoster: 8, markerType: "Electronic", registrationKind: "TEAM", capacity: 24, earlyPriceCents: 0, regularPriceCents: 0, latePriceCents: 0, earlyEndsAt: day(-30), regularEndsAt: day(-7), registrationClosesAt: day(-2), rosterLocksAt: day(-1) };
  }
  function defaultRegistrationProfile(date) {
    return { competitionType: "PRACTICE", eventScope: "ONE_OFF", organizerType: "PERSONAL", organizerId: "", leagueId: "", leagueName: "", seriesId: null, seriesName: "", seasonId: null, seasonName: "", timeZone: "America/Chicago", seriesPoints: [100, 80, 60, 40, 20, 10], registrationNotes: "", revision: 0, divisions: [newRegistrationDivision("Open", date)] };
  }
  function registrationIdentity(profile = {}, context = {}) {
    const league = (context.leagues || []).find((item) => item.id === profile.organizerId || !profile.organizerType && item.id === profile.leagueId);
    const field = profile.organizerType === "FIELD" && (context.fields || []).find((item) => item.id === profile.organizerId);
    const type = profile.organizerType || (league ? "LEAGUE" : "PERSONAL"), id = profile.organizerId || (type === "LEAGUE" ? profile.leagueId : "");
    return { ...profile, organizerType: type, organizerId: id, competitionType: profile.competitionType || (type === "PERSONAL" ? "PRACTICE" : "RANKED"), eventScope: profile.eventScope || (profile.seriesId ? "SERIES" : "ONE_OFF"), organizerName: league?.name || field?.name || profile.organizerName || "", leagueName: league?.name || field?.name || profile.leagueName || "" };
  }
  function local(value, zone) {
    if (!value || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return value || "";
    try {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
      const p = (k) => parts.find((p2) => p2.type === k).value;
      return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}`;
    } catch {
      return "";
    }
  }
if(typeof document!=='undefined')document.addEventListener('change',event=>{
  if(event.target.matches?.('[data-pit-limit]'))event.target.closest('.field').querySelector('[data-staff-count]').disabled=!event.target.checked;
});
  function registrationFields(prefix, profile, context = {}) {
    const p = registrationIdentity(profile || defaultRegistrationProfile(), context), personal = p.organizerType === "PERSONAL", ranked = !personal && p.competitionType === "RANKED";
    const input2 = (key, label, value, type = "text", extra = "") => `<div class="field"><label for="${prefix}-${key}">${label}</label><input id="${prefix}-${key}" data-registration="${key}" type="${type}" value="${h(value)}" ${extra}></div>`;
    const select2 = (key, label, values, value, extra = "") => `<div class="field"><label for="${prefix}-${key}">${label}</label><select id="${prefix}-${key}" data-registration="${key}" ${extra}>${options(values, value)}</select></div>`;
    const organizerKey = personal ? "PERSONAL" : p.organizerType + ":" + p.organizerId;
    const organizers = [...window.pbnControllerProduct === "FIELD_MANAGER" ? [] : [["PERSONAL", "Personal \xB7 free practice event"]], ...(context.leagues || []).map((l) => ["LEAGUE:" + l.id, "League \xB7 " + l.name]), ...(context.fields || []).map((f2) => ["FIELD:" + f2.id, "Verified venue \xB7 " + f2.name])];
    if (!personal && !organizers.some(([id]) => id === organizerKey)) organizers.push([organizerKey, "Saved organizer \xB7 " + (p.organizerName || p.leagueName || p.organizerId)]);
    const programs = (context.programs || []).filter((item) => item.organizerType === p.organizerType && item.organizerId === p.organizerId && item.kind === p.eventScope);
    const programKey = p.eventScope === "SEASON" ? "seasonId" : "seriesId", currentId = p[programKey];
    const programOptions = [["", "Choose a " + p.eventScope.toLowerCase()], ...programs.map((item) => [item.id, item.name])];
    if (currentId && !programOptions.some(([id]) => id === currentId)) programOptions.push([currentId, p.seasonName || p.seriesName || "Saved competition"]);
    return `<section class="setup-full registration-setup" data-registration-prefix="${prefix}"><h3>Organizer & tournament</h3><div class="field-grid">${select2("organizerKey", "Organize as", organizers, organizerKey)}${select2("competitionType", "Tournament type", personal ? [["PRACTICE", "Practice \xB7 free and unranked"]] : [["RANKED", "Ranked tournament"], ["PRACTICE", "Practice \xB7 free and unranked"]], personal ? "PRACTICE" : p.competitionType)}${personal ? '<p class="form-note setup-full">Personal events are one-off practice tournaments. To run ranked tournaments, a series or a season, create a league or use a venue verified by PBN.</p>' : select2("eventScope", "Event structure", [["ONE_OFF", "One-off event"], ["SERIES", "Round in a series"], ["SEASON", "Event in a season"]], p.eventScope)}${!personal && p.eventScope !== "ONE_OFF" ? select2(programKey, p.eventScope === "SEASON" ? "Season" : "Series", programOptions, currentId || "", "required") + '<p class="form-note setup-full">Create a series or season in your league or venue area, then add events to that saved competition.</p>' : ""}${select2("timeZone", "Venue time zone", ["America/Chicago", "America/New_York", "America/Denver", "America/Los_Angeles", "America/Phoenix", "Pacific/Honolulu", "America/Anchorage", "UTC"], p.timeZone)}${ranked && p.eventScope !== "ONE_OFF" ? input2("seriesPoints", "Standings points by place (1st, 2nd, 3rd\u2026)", (p.seriesPoints || []).join(", "), "text", 'required maxlength="450"') : ""}${!ranked ? '<p class="fm-notice setup-full">Free practice tournament. Entry fees, payment links and ranked standings are unavailable.</p>' : ""}</div>
 ${p.divisions.map((d, index) => `<fieldset class="registration-division" data-registration-division="${h(d.id)}"><legend>Division ${index + 1}</legend><div class="field-grid">${input2(index + "-name", "Division", d.name, "text", 'required maxlength="60"')}${select2(index + "-format", "Game format", ["Race-to", "Xball", "Capture the flag", "Elimination", "Center flag", "Other"], d.format)}${input2(index + "-teamSize", "Players on field per team (5 = 5v5)", d.teamSize, "number", 'min="1" max="20" required')}${input2(index + "-maxRoster", "Maximum roster size", d.maxRoster, "number", 'min="1" max="40" required')}<div class="field"><label><input type="checkbox" data-pit-limit ${d.maxStaff!=null?'checked':''}> Limit pit staff per team</label><input aria-label="Maximum pit staff" data-staff-count type="number" min="0" step="1" required value="${h(d.maxStaff??2)}" ${d.maxStaff==null?'disabled':''}></div>${select2(index + "-markerType", "Marker type", ["Electronic", "Mechanical", "Pump", "Mixed"], d.markerType)}${select2(index + "-registrationKind", "Register as", ["TEAM", "PLAYER"], d.registrationKind)}${input2(index + "-capacity", "Maximum entries", d.capacity, "number", 'min="1" max="256" required')}
 ${ranked ? [["earlyPriceCents", "Early entry fee (USD)"], ["regularPriceCents", "On-time entry fee (USD)"], ["latePriceCents", "Late entry fee (USD)"]].map(([key, label]) => input2(index + "-" + key, label, (d[key] / 100).toFixed(2), "number", 'min="0" max="100000" step="0.01" required')).join("") : ""}
 ${[["earlyEndsAt", "Early price ends"], ["regularEndsAt", "On-time price ends"], ["registrationClosesAt", "Online registration closes"], ["rosterLocksAt", "Rosters lock"]].filter(([key]) => ranked || !["earlyEndsAt", "regularEndsAt"].includes(key)).map(([key, label]) => input2(index + "-" + key, label, local(d[key], p.timeZone), "datetime-local", "required")).join("")}</div><p class="muted">${ranked ? "Enter $0 for free registration. " : ""}Registration closes before rosters lock; only the organizer can add late entries.</p>${p.divisions.length > 1 ? `<button type="button" class="secondary" data-action="remove-registration-division" data-division="${h(d.id)}">REMOVE DIVISION</button>` : ""}</fieldset>`).join("")}
 <div class="field"><label for="${prefix}-registrationNotes">Registration information & rules</label><textarea id="${prefix}-registrationNotes" data-registration="registrationNotes" maxlength="2000" rows="4">${h(p.registrationNotes)}</textarea></div></section>`;
  }
  function readRegistrationFields(prefix, previous = {}, context = {}) {
    const section = document.querySelector(`[data-registration-prefix="${prefix}"]`), read = (key2, fallback = "") => section.querySelector(`[data-registration="${key2}"]`)?.value ?? fallback;
    const key = read("organizerKey", "PERSONAL"), split = key.indexOf(":"), organizerType = split < 0 ? "PERSONAL" : key.slice(0, split), organizerId = split < 0 ? "" : key.slice(split + 1);
    const personal = organizerType === "PERSONAL", competitionType = personal ? "PRACTICE" : read("competitionType", "PRACTICE"), eventScope = personal ? "ONE_OFF" : read("eventScope", "ONE_OFF");
    const org = (organizerType === "LEAGUE" ? context.leagues || [] : context.fields || []).find((item) => item.id === organizerId);
    const programId = eventScope === "SERIES" ? read("seriesId") : eventScope === "SEASON" ? read("seasonId") : null, program = (context.programs || []).find((item) => item.id === programId);
    const leagueId = personal ? "" : organizerType === "FIELD" ? "field:" + organizerId : organizerId, leagueName = personal ? "" : org?.name || previous.leagueName || "";
    return { ...previous, organizerType, organizerId, organizerName: org?.name || "", competitionType, eventScope, leagueId, leagueName, seriesId: eventScope === "SERIES" ? programId : null, seriesName: eventScope === "SERIES" ? program?.name || previous.seriesName || "" : "", seasonId: eventScope === "SEASON" ? programId : null, seasonName: eventScope === "SEASON" ? program?.name || previous.seasonName || "" : "", timeZone: read("timeZone", "America/Chicago"), seriesPoints: read("seriesPoints", (previous.seriesPoints || [100, 80, 60, 40, 20, 10]).join(",")).split(",").map((x) => Number(x.trim())), registrationNotes: read("registrationNotes"), divisions: [...section.querySelectorAll("[data-registration-division]")].map((node, i) => ({ ...previous.divisions?.find((d) => d.id === node.dataset.registrationDivision) || {}, id: node.dataset.registrationDivision,maxStaff:node.querySelector('[data-pit-limit]')?.checked?node.querySelector('[data-staff-count]').valueAsNumber:null, ...Object.fromEntries(["name", "format", "markerType", "registrationKind", "registrationClosesAt", "rosterLocksAt"].map((k) => [k, read(i + "-" + k)])), ...Object.fromEntries(["earlyEndsAt", "regularEndsAt"].map((k) => [k, read(i + "-" + k, read(i + "-registrationClosesAt"))])), ...Object.fromEntries(["teamSize", "maxRoster", "capacity"].map((k) => [k, Number(read(i + "-" + k))])), ...Object.fromEntries(["earlyPriceCents", "regularPriceCents", "latePriceCents"].map((k) => [k, competitionType === "PRACTICE" ? 0 : Math.round(Number(read(i + "-" + k)) * 100)])) })) };
  }

  
export {newRegistrationDivision, defaultRegistrationProfile, registrationIdentity, registrationFields, readRegistrationFields};
