const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

const icon = (name) => {
  const paths = {
    undo: '<path d="M4 8h7a8 8 0 1 1-7 12M4 8l5-5M4 8l5 5"/>',
    home: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
    pause: '<rect x="5" y="3" width="5" height="18" rx="1.3" fill="currentColor" stroke="none"/><rect x="14" y="3" width="5" height="18" rx="1.3" fill="currentColor" stroke="none"/>',
    play: '<path d="m7 3 15 9-15 9z" fill="currentColor" stroke="none"/>',
    tools: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'
  };
  return `<svg class="arena-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
};

const disabled = (enabled) => enabled ? "" : " disabled";

export function isFinalBreakCountdown(milliseconds) {
  return Number.isFinite(milliseconds) && milliseconds >= 0 && milliseconds <= 10000;
}

function inactiveMarkup(match) {
  if (!match) return "";
  return `<section class="arena-inactive" aria-label="${escape(match.label || "Game 2")}, inactive">
    <div class="arena-inactive-heading"><strong>${escape(match.label || "Game 2")}</strong><span>${match.finishReason==="MERCY_RULE"?"Mercy rule · final":match.complete?"Final":"Inactive"}</span></div>
    <div class="arena-inactive-match">
      <div class="arena-inactive-team"><span title="${escape(match.leftName)}">${escape(match.leftName)}</span><strong>${escape(match.leftScore)}</strong></div>
      <span class="arena-inactive-clock" aria-label="Remaining game time ${escape(match.clock)}">${escape(match.clock)}</span>
      <div class="arena-inactive-team arena-inactive-team-right"><span title="${escape(match.rightName)}">${escape(match.rightName)}</span><strong>${escape(match.rightScore)}</strong></div>
    </div>
  </section>`;
}

function teamMarkup(side, active, view) {
  const left = side === "left";
  const name = left ? active.leftName : active.rightName;
  const pit = (left ? active.pitLeft : active.pitRight) || (left ? "Pit 1" : "Pit 2");
  const score = left ? active.leftScore : active.rightScore;
  const minusOverride = left ? view.scoreMinusLeftEnabled : view.scoreMinusRightEnabled;
  const canScore = Boolean(view.scoreEnabled && !view.settled);
  const canSubtract = canScore && (minusOverride ?? Number(score) > 0);
  const button = (operation) => {
    const plus = operation === "plus";
    return `<button type="button" class="arena-button arena-score-button" data-action="score-${operation}" data-side="${side}" aria-label="${plus ? "Add" : "Subtract"} one point ${plus ? "to" : "from"} ${escape(name)}, ${escape(pit)}"${disabled(plus ? canScore : canSubtract)}><span aria-hidden="true">${plus ? "+" : "−"}</span></button>`;
  };
  const longName = String(name ?? "").length > 18;
  const reviewing=view.phase==="POINT_STOPPED_WAITING_DECISION",chosen=reviewing&&view.selectedTeam===side;
  const end=(left?active.leftStartingEnd:active.rightStartingEnd)||side;
  const teamContent=`<div class="arena-pit"><i aria-hidden="true"></i><span>${escape(pit)}</span></div>
    <h3 class="arena-team-name${longName?" arena-team-name-long":""}" title="${escape(name)}">${escape(name)}</h3><small class="arena-starting-end">Starting end: ${escape(end)}</small>
    <strong class="arena-score"${Number(score)>=100?" data-long-score":""} aria-label="${escape(name)} score ${escape(score)}">${escape(score)}</strong>`;
  return `<section class="arena-team arena-team-${side}" aria-label="${escape(pit)}, ${escape(name)}">
    ${reviewing?`<button type="button" class="arena-point-team${chosen?" is-selected":""}" data-action="select-point-team" data-side="${side}" aria-pressed="${chosen}" aria-label="Select ${escape(name)} to receive the point"${disabled(view.typeEnabled&&!view.settled)}>${teamContent}<small>${chosen?"SELECTED · +1":"SELECT TEAM"}</small></button>`:`${teamContent}<div class="arena-score-controls">${button("minus")+button("plus")}</div>`}
  </section>`;

}

/**
 * Render the live controller without coupling presentation to clock or match state.
 * completionMarkup is trusted markup supplied by the app, never user-entered text.
 */
export function renderControllerView(view) {
  const active = view.active || {};
  const canUndo = Boolean(view.undoEnabled && !view.settled);
  const selectedType = ["approve", "reverse", "none"].includes(view.selectedType) ? view.selectedType : null;
  const breakEditable = view.breakEditable !== false && !view.settled;
  const types = [["approve", "Approve"], ["reverse", "Reverse"], ["none", "No point"]];
  const reviewing = view.phase === "POINT_STOPPED_WAITING_DECISION";
  const changes = ["left", "right"].flatMap(side => {
    const delta = (active[side+"Preview"] ?? active[side+"Score"]) - active[side+"Score"];
    return delta ? [escape(active[side+"Name"]) + " " + (delta > 0 ? "+" : "") + delta] : [];
  });
  const hasPreview = selectedType === "none" || changes.length > 0;
  function pitCalls(side) {
    const name = escape(active[side+"Name"]);
    const left = active[side+"Timeouts"] ?? 0;
    return `<div class="arena-pit-actions"><strong>${name}</strong>
      ${view.hasTimeouts ? `<button type="button" class="arena-button arena-pit-timeout" data-action="team-timeout" data-side="${side}" aria-label="${name} timeout"${disabled(view.timeoutEnabled && left > 0 && !view.settled)}>Timeout<small>${escape(left)} left</small></button>` : ""}
      <button type="button" class="arena-button arena-towel" data-action="manual-towel" data-side="${side}" aria-label="Concede point for ${name}"${disabled(view.towelEnabled && !view.settled)}>Concede point</button>
    </div>`;
  }
  const headerAction = view.practiceTools ? '<a class="arena-event-code" style="text-decoration:none;text-align:center" target="_blank" rel="noopener" href="'+escape(view.practiceTools)+'"><strong>Test controls</strong></a>' : view.eventCode ? `<button type="button" class="arena-event-code" data-action="copy-event-code" aria-label="Copy event code ${escape(view.eventCode)}"><small>Event code</small><strong>${escape(view.eventCode)}</strong></button>` : `<button type="button" class="arena-header-undo" data-action="undo" aria-label="Undo last controller action"${disabled(canUndo)}>${icon("undo")}</button>`;
  return `<div class="arena-controller${view.inactive ? " arena-split" : " arena-single"}${view.completionMarkup ? " arena-complete" : ""}" data-controller-phase="${escape(view.phase)}">
  <div class="arena-atmosphere" aria-hidden="true"><i class="arena-bunker arena-bunker-one"></i><i class="arena-bunker arena-bunker-two"></i><i class="arena-bunker arena-bunker-three"></i><i class="arena-bunker arena-bunker-four"></i></div>
  <header class="arena-header"><span class="arena-brand" aria-label="PBN">PBN</span><div class="arena-heading"><h1>${escape(view.title || "Match Controller")}</h1>${view.syncMarkup || ""}</div>${headerAction}</header>
  ${view.preMatchFocus ? `<aside class="companion-notice" aria-label="Pre-match reminder" data-prematch-focus>
    <div><strong>Turn on Do Not Disturb before the match</strong>
      <p>Calls and notifications on this device can interrupt the start horn, announcements, and music.</p>
      <div data-focus-action>${view.preMatchFocus}</div>
    </div></aside>` : ""}
  ${inactiveMarkup(view.inactive)}
  <section class="arena-active" aria-label="${escape(active.label || "Game 1")}, active">
    <div class="arena-active-heading"><h2>${escape(active.label || "Game 1")}</h2><span>${view.settled ? "Final" : "Active"}</span></div>
    <div class="arena-scoreboard${view.sideSwapFading ? " is-swapping" : ""}">${teamMarkup("left", active, view)}<div class="arena-clock-stack">
      <span class="arena-clock-label">${view.gameEditable ? "Edit game time" : "Game time"}</span>
      ${view.gameEditable ? `<button type="button" id="gameClock" class="arena-game-clock" data-action="set-game-time" style="min-height:44px;border-color:var(--lime);color:var(--lime)" aria-label="Edit game time, ${escape(active.gameClock)}">${escape(active.gameClock)}</button>` : `<strong id="gameClock" class="arena-game-clock${active.gameClock==="Untimed" ? " untimed" : ""}">${escape(active.gameClock)}</strong>`}
      <div class="arena-break-stack"><span>${["POINT_LIVE","GAME_PAUSED","POINT_STOPPED_WAITING_DECISION"].includes(view.phase) ? "Next break" : "Break"}</span><button type="button" id="breakClock" class="arena-break-clock${view.breakWarning ? " warning" : ""}" data-action="set-break" aria-label="Set break clock, ${escape(active.breakClock)}"${disabled(breakEditable)}>${escape(active.breakClock)}</button></div>
      ${active.raceTo ? `<small class="arena-race">Race to ${escape(active.raceTo)}</small>` : ""}
    </div>
    ${teamMarkup("right", active, view)}</div>
    <p class="arena-clock-status" role="status">${escape(active.status || "Clock stopped")}</p>
    <div class="arena-clock-controls">
      <button type="button" class="arena-button arena-clock-button" data-action="base"${disabled(view.baseEnabled && !view.settled)}>Base</button>
      <button type="button" class="arena-button arena-clock-button" data-action="pause"${disabled(view.pauseEnabled && !view.settled)}>${icon(view.paused ? "play" : "pause")}<span>${view.paused ? "Resume" : "Pause"}</span></button>
    </div>
    <div class="arena-towel-controls" role="group" aria-label="Pit controls">${pitCalls("left")}${pitCalls("right")}</div>
    ${view.towelNotice ? `<p class="arena-towel-notice" role="alert">${escape(view.towelNotice)}</p>` : ""}
    ${view.fieldConnections===false?"":'<button type="button" class="arena-button arena-connections" data-action="field-connections">TV pit monitor</button>'}
    <div class="arena-point-type"><p id="arenaPointTypeLabel">Point type</p><div class="arena-type-options" role="group" aria-labelledby="arenaPointTypeLabel">${types.map(([kind, label]) => `<button type="button" class="arena-button arena-type-button${selectedType === kind ? " is-selected" : ""}" data-action="point-type" data-kind="${kind}" aria-pressed="${selectedType === kind}"${disabled(view.typeEnabled && !view.settled && (kind==="none"||["left","right"].includes(view.selectedTeam)))}>${label}</button>`).join("")}</div></div>

    ${reviewing?`<div class="arena-review" role="status"><strong>${view.selectedTeam?"Award 1 point to "+escape(active[view.selectedTeam+"Name"]):"Select the team receiving the point, or choose No point."}</strong></div>`:""}
    ${view.completionMarkup ? `<section class="arena-completion" aria-label="Match result">${view.completionMarkup}</section>` : ""}
    ${!reviewing?`<button type="button" class="arena-button arena-start-break" data-action="start-break"${disabled(view.startBreakEnabled && !view.settled)}>${icon("play")}<span>Start</span></button>`:""}
  </section>
  <footer class="arena-footer${view.hasEventTools ? " arena-footer-with-tools" : ""}">
    <button type="button" class="arena-footer-button arena-undo" data-action="undo"${disabled(canUndo)}>${icon("undo")}<span>Undo last action</span></button>
    ${view.hasEventTools ? `<button type="button" class="arena-footer-button arena-tools" data-action="event-tools" aria-label="Event tools, schedule and match rules">${icon("tools")}<span>Event tools</span></button>` : ""}
    <button type="button" class="arena-footer-button arena-home" data-route="command-home">${icon("home")}<span>Home</span></button>
  </footer>
</div>`;
}

