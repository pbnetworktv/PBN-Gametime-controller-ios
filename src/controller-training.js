import { renderControllerView, isFinalBreakCountdown } from './controller-view.js';
import { beginPointDraft, resolveSelectedPoint, startingEnd } from './point-flow.js';
import { htmlText as h } from './companion-view.js';

const format = ms => { const seconds = Math.ceil(Math.max(0, ms) / 1000); return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0'); };
const lessons = [
  ['start', 'Start your practice break', 'Tap Start. This test uses a three-second break so you can learn quickly. The game clock begins automatically when the break reaches zero.', '[data-action="start-break"]'],
  ['countdown', 'The break starts the point', 'Watch the break count down, or tap Start test point now. In a real match, use the break duration agreed for that event.', '#breakClock'],
  ['pause', 'Pause the game', 'Tap Pause to stop the game clock. Pausing does not award a point.', '[data-action="pause"]'],
  ['resume', 'Resume play', 'Tap Resume. The game clock continues from the time you paused it.', '[data-action="pause"]'],
  ['base', 'A team reaches the base', 'Tap Base to stop the clock and open the point decision. Base alone does not change either score.', '[data-action="base"]'],
  ['select', 'Select the team', 'Tap the team that reached the base.', '[data-action="select-point-team"]'],
  ['approve', 'Approve the point', 'Tap Approve to award one point and start the next break.', '[data-action="point-type"][data-kind="approve"]'],
  ['sides', 'Teams change ends', 'Check the starting end on each team card. Each team keeps its pit and score.', '.arena-scoreboard'],
  ['base-none', 'Try a point with no score', 'When the next point is live, tap Base again. You can skip this short test countdown with Start test point now.', '[data-action="base"]'],
  ['none', 'Record No points', 'Tap No points. This keeps both scores the same and the teams stay in their current pits.', '[data-action="point-type"][data-kind="none"]'],
  ['undo', 'Undo a mistaken action', 'Tap Undo last action. This returns to the pending decision so you can correct it.', '[data-action="undo"]'],
  ['select-reverse', 'Choose the receiving team', 'Tap the team that should receive the reversed point.', '[data-action="select-point-team"]'],
  ['reverse', 'Reverse the decision', 'Tap Reverse to award the point to the selected team.', '[data-action="point-type"][data-kind="reverse"]'],
  ['done', 'You are ready to practice', 'You have used the clocks, Base, all three point decisions, team scoring and Undo. Keep practicing, replay the guide or return to your saved workspace.', null]
];

export function presetTestScrimmage() {
  const id = 'pbn-training-scrimmage', matchId = id + '-match';
  const match = { id: matchId, eventId: id, gameNumber: 1, leftTeamId: 'training-blue', rightTeamId: 'training-red', leftTeam: 'Blue Squad', rightTeam: 'Red Squad', leftPhysicalTeamId: 'training-blue', rightPhysicalTeamId: 'training-red', leftPhysicalTeam: 'Blue Squad', rightPhysicalTeam: 'Red Squad', leftScore: 0, rightScore: 0, gameMs: 180000 };
  return { id, name: 'Test scrimmage', source: 'TRAINING', controller: { eventId: id, phase: 'READY', gameMs: 180000, breakMs: 3000, breakDefaultMs: 3000, activeAnchor: null, activeMatch: match, inactiveMatch: null, pointDraft: null, pointHistory: [], undoStack: [], pendingBaseSide: null } };
}

// A separate controller instance: no event store, API transport or app workspace is supplied.
export function createControllerTraining({ root, display, onExit, onComplete, clock = () => Date.now(), requestFrame = cb => requestAnimationFrame(cb), cancelFrame = id => cancelAnimationFrame(id), announce = () => {}, stopAudio = () => {} }) {
  let model = null, step = 0, guided = true, active = false, frame = null, error = '', notified = false, lastLesson = null;
  const current = () => lessons[step][0];
  const remaining = anchor => Math.max(0, anchor.startingMs - (clock() - anchor.startedAt));
  function checkpoint() { const { undoStack, ...controller } = model.controller; model.controller.undoStack.push(structuredClone(controller)); if (model.controller.undoStack.length > 20) model.controller.undoStack.shift(); }
  function anchor(kind, ms) { model.controller.activeAnchor = { kind, startingMs: ms, startedAt: clock() }; }
  function advance(key) { if (guided && current() === key) { step++; if (current() === 'done' && !notified) { notified = true; onComplete?.(); } } }
  function startPoint() {
    const c = model.controller; c.breakMs = 0; c.phase = 'POINT_LIVE'; anchor('game', c.gameMs); advance('countdown'); announce('Game started'); render();
  }
  function update() {
    if (!active || !model) return;
    const c = model.controller;
    if (c.activeAnchor?.kind === 'break') {
      c.breakMs = remaining(c.activeAnchor);
      if (!c.breakMs) { startPoint(); return; }
      const el = root.querySelector('.training-session #breakClock');
      if (el) { el.textContent = format(c.breakMs); el.classList.toggle('warning', isFinalBreakCountdown(c.breakMs)); }
    } else if (c.activeAnchor?.kind === 'game') {
      c.gameMs = remaining(c.activeAnchor); c.activeMatch.gameMs = c.gameMs;
      const el = root.querySelector('.training-session #gameClock'); if (el) el.textContent = format(c.gameMs);
      if (!c.gameMs) { checkpoint(); model.controller = beginPointDraft(c, 0); announce('Game stopped'); render(); }
    }
  }
  function animate() { if (!active) return; update(); frame = requestFrame(animate); }
  function render() {
    if (!active) return;
    const c = model.controller, match = c.activeMatch, pending = c.phase === 'POINT_STOPPED_WAITING_DECISION';
    const editable = ['READY', 'GAME_PAUSED', 'BREAK_PAUSED', 'MATCH_COMPLETE'].includes(c.phase);
    const lesson = lessons[step];
    const view = {
      active: { label: 'Blue Squad vs Red Squad · race to 3', leftName: match.leftTeam, rightName: match.rightTeam, leftScore: match.leftScore, rightScore: match.rightScore, leftStartingEnd: startingEnd(match,'left'), rightStartingEnd: startingEnd(match,'right'), raceTo: 3, pitLeft: 'Pit 1', pitRight: 'Pit 2', gameClock: format(c.gameMs), breakClock: format(c.breakMs), status: ({READY:'Ready to practice',POINT_LIVE:'Game playing',GAME_PAUSED:'Game paused',BREAK_RUNNING:'Break running',BREAK_PAUSED:'Break paused',POINT_STOPPED_WAITING_DECISION:'Choose a point decision',MATCH_COMPLETE:'Practice match complete'})[c.phase] },
      phase: c.phase, selectedTeam: c.selectedPit, selectedType: c.pointDraft?.kind, baseEnabled: ['POINT_LIVE','GAME_PAUSED'].includes(c.phase), pauseEnabled: ['POINT_LIVE','GAME_PAUSED','BREAK_RUNNING','BREAK_PAUSED'].includes(c.phase), paused: c.phase.endsWith('PAUSED'), scoreEnabled: editable, scoreMinusLeftEnabled: editable && match.leftScore > 0, scoreMinusRightEnabled: editable && match.rightScore > 0, typeEnabled: pending, startBreakEnabled: c.phase === 'READY', undoEnabled: c.undoStack.length > 0, breakEditable: false, breakWarning: isFinalBreakCountdown(c.breakMs), hasEventTools: false,
      completionMarkup: c.phase === 'MATCH_COMPLETE' ? '<h3>Practice match complete</h3><p>Restart this test scrimmage to try again.</p>' : ''
    };
    display(`<div class="training-session"><header class="training-banner"><div><strong>TEST SCRIMMAGE</strong><span>Training only · sample teams</span></div><button type="button" data-training-action="exit">Exit training</button></header><section class="training-lesson" aria-label="Controller practice guide"><div><span>${guided ? 'STEP ' + (step + 1) + ' OF ' + lessons.length : 'FREE PRACTICE'}</span><button type="button" data-training-action="${guided ? 'free' : 'guide'}">${guided ? 'Skip guide' : 'Restart guide'}</button></div><h2 tabindex="-1">${h(guided ? lesson[1] : 'Explore the controller')}</h2><p aria-live="polite">${h(error || (guided ? lesson[2] : 'Use the clocks and scoring buttons. These sample scores do not publish to GameTime. Exit whenever you are ready.'))}</p><div class="training-extra-actions">${c.phase === 'BREAK_RUNNING' ? '<button type="button" data-training-action="skip-countdown">Start test point now</button>' : ''}${guided && current() === 'sides' ? '<button type="button" data-training-action="continue">Next lesson</button>' : ''}${guided && current() === 'done' ? '<button type="button" data-training-action="free">Keep practicing</button><button type="button" data-training-action="exit">Finish training</button>' : ''}<button type="button" data-training-action="restart">Restart test</button></div></section>${renderControllerView(view)}</div>`);
    if (guided && lesson[3]) {
      const target = root.querySelector('.training-session ' + lesson[3]);
      target?.classList.add('training-target');
      if (lastLesson !== current()) target?.scrollIntoView?.({block:'center',behavior:'auto'});
    }
    lastLesson = guided ? current() : null;
  }
  function commit(kind) {
    const c = model.controller, result = resolveSelectedPoint(c, kind, c.selectedPit);
    checkpoint(); result.controller.undoStack = c.undoStack; model.controller = result.controller;
    const next = model.controller, match = next.activeMatch;
    if (['approve','reverse'].includes(result.decision.kind)) {
      [match.leftPhysicalTeamId,match.rightPhysicalTeamId] = [match.rightPhysicalTeamId,match.leftPhysicalTeamId];
      [match.leftPhysicalTeam,match.rightPhysicalTeam] = [match.rightPhysicalTeam,match.leftPhysicalTeam];
    }
    match.gameMs = next.gameMs;
    match.complete = Math.max(match.leftScore,match.rightScore) >= 3 && match.leftScore !== match.rightScore || next.gameMs <= 0;
    next.selectedPit = null; next.pointDraft = null; next.pointConfirmation = null;
    next.phase = match.complete ? 'MATCH_COMPLETE' : 'BREAK_RUNNING'; next.breakMs = 3000;
    next.activeAnchor = null; if (!match.complete) anchor('break',3000);
    advance(kind);
    announce(result.voice);
  }
  function action(name, button) {
    error = ''; update();
    const c = model.controller;
    if (name === 'start-break') {
      if (c.phase === 'READY') { checkpoint(); c.phase = 'BREAK_RUNNING'; anchor('break',c.breakMs); advance('start'); }
    } else if (name === 'pause') {
      if (!['POINT_LIVE','GAME_PAUSED','BREAK_RUNNING','BREAK_PAUSED'].includes(c.phase)) return;
      checkpoint(); const game = c.phase.startsWith('GAME') || c.phase === 'POINT_LIVE', paused = c.phase.endsWith('PAUSED');
      const key = game ? 'gameMs' : 'breakMs'; c[key] = c.activeAnchor ? remaining(c.activeAnchor) : c[key];
      c.activeAnchor = null; c.phase = game ? paused ? 'POINT_LIVE' : 'GAME_PAUSED' : paused ? 'BREAK_RUNNING' : 'BREAK_PAUSED';
      if (paused) anchor(game ? 'game' : 'break',c[key]);
      if (game) { advance(paused ? 'resume' : 'pause'); announce(paused ? 'Game started' : 'Game stopped'); }
    } else if (name === 'base') {
      checkpoint(); const next = beginPointDraft(c,c.gameMs); next.undoStack = c.undoStack; model.controller = next;
      advance(current() === 'base-none' ? 'base-none' : 'base'); announce('Base');
    } else if (name === 'select-point-team' && c.phase === 'POINT_STOPPED_WAITING_DECISION') {
      c.selectedPit = button.dataset.side;
      advance(current() === 'select-reverse' ? 'select-reverse' : 'select');
    } else if (name === 'point-type' && c.phase === 'POINT_STOPPED_WAITING_DECISION') {
      commit(button.dataset.kind);
    } else if (name === 'score-plus' || name === 'score-minus') {
      const delta = name === 'score-plus' ? 1 : -1, side = button.dataset.side;
      if (['READY','GAME_PAUSED','BREAK_PAUSED','MATCH_COMPLETE'].includes(c.phase)) { checkpoint(); const team = side === 'left' ? c.activeMatch.leftTeamId : c.activeMatch.rightTeamId, key = team === c.activeMatch.leftTeamId ? 'leftScore' : 'rightScore'; c.activeMatch[key] = Math.max(0,Math.min(1000,c.activeMatch[key]+delta)); }
    } else if (name === 'undo') {
      const previous = c.undoStack.pop(); if (previous) { model.controller = { ...previous, undoStack: c.undoStack }; const next = model.controller; if (next.activeAnchor) anchor(next.activeAnchor.kind,next.activeAnchor.kind === 'game' ? next.gameMs : next.breakMs); advance('undo'); }
    }
    render();
  }
  function start() { stopAudio(); if (frame !== null) cancelFrame(frame); model = presetTestScrimmage(); step = 0; guided = true; active = true; error = ''; notified = false; lastLesson = null; render(); frame = requestFrame(animate); }
  function stop() { if (!active && frame === null) return; active = false; if (frame !== null) cancelFrame(frame); frame = null; stopAudio(); model = null; }
  root.addEventListener('click', event => {
    if (!active || !event.target.closest('.training-session')) return;
    const button = event.target.closest('button');
    if (!button) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (button.disabled) return;
    const name = button.dataset.trainingAction;
    if (name === 'exit' || button.dataset.route) { stop(); onExit(); }
    else if (name === 'restart' || name === 'guide') start();
    else if (name === 'free') { guided = false; render(); }
    else if (name === 'continue') { advance('sides'); render(); }
    else if (name === 'skip-countdown' && model.controller.phase === 'BREAK_RUNNING') startPoint();
    else if (button.dataset.action) { try { action(button.dataset.action,button); } catch (cause) { error = cause.message; render(); } }
  }, true);
  return { start, stop, render, get active() { return active; }, snapshot: () => model ? structuredClone(model) : null };
}
