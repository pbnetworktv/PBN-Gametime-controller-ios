import { htmlText as h } from './companion-view.js';

export const WALKTHROUGHS = {
  player: {
    title: 'Players & match operators', description: 'Find your games, set up free practice and join an event crew.',
    steps: [
      { route: 'command-home', title: 'Start with your dashboard', target: '.desk-columns', body: 'Your schedule, saved events and accepted GameTime matches come together here. Open an event to continue its setup, or use Resume to return to a paused match.' },
      { route: 'match-control', title: 'Arrange a match, then control it', target: '.fm-match-actions', body: 'Arrange scrimmages and challenges in GameTime. Both teams agree the rules there. The ready match then appears in Match Control with its teams and rules already loaded.' },
      { route: 'command-home', title: 'Create a free practice tournament', target: '[data-action="open-new-event"]', body: 'Choose Create event and use Personal event. Standard members can create free, one-off practice tournaments. League or verified venue ownership is required for ranked events, series and seasons.' },
      { route: 'match-control', title: 'Learn the controller before game day', target: '[data-action="open-practice"]', body: 'Practice clock is for running your own device-only session. Our preset test scrimmage teaches the clocks, Base, point decisions, score changes and Undo. For event staff, use Join event staff with your organizer’s invite and complete field check-in.' }
    ]
  },
  venue: {
    title: 'Venue owners', description: 'Request PBN verification, manage your venue and keep players informed.',
    steps: [
      { route: 'field-hub', title: 'Your venue starts here', target: '.fm-onboarding, .fm-field-picker, .fm-panel', body: 'Venues is your field’s home. Find an existing location or request a new one. Running an event at a location does not give an account ownership of that venue.' },
      { route: 'field-hub', title: 'Request PBN verification', target: '[data-fm-action="claim"], .fm-claim-status, .fm-onboarding', body: 'Choose Request venue verification and provide the venue and business contact details. PBN reviews ownership before management is enabled. A pending request does not allow venue updates or ranked events under that venue.' },
      { route: 'field-hub', title: 'Keep the community up to date', target: '.fm-field-content, .fm-panel, .fm-onboarding', body: 'After approval, select your venue to create an update or community event. Save a draft, review the preview, then publish when it is ready. Published posts appear in GameTime; you can edit or unpublish your own posts.' },
      { route: 'field-hub', title: 'Build events under your venue', target: '.fm-program-actions, .fm-onboarding', body: 'Verified venue owners can create one-off events, saved series and saved seasons. Add each tournament to the correct organizer and competition. Ranked tournaments may have entry fees; practice tournaments always stay free.' },
      { route: 'match-control', title: 'Take the event onto the field', target: '.fm-match-actions', body: 'Finish the tournament’s teams, rules and schedule, then open the ready match in Match Control. Venue management and match operation stay in their own areas. Try the test scrimmage to learn the controls first.' }
    ]
  },
  league: {
    title: 'League owners', description: 'Create your league identity, group competitions and publish tournaments.',
    steps: [
      { route: 'event-library', title: 'Create your league once', target: '[data-org-action="league"]', body: 'Choose Create league and enter its name and contact details. The app saves a permanent league ID. Use that saved league for future events instead of recreating the league each time.' },
      { route: 'event-library', title: 'Keep a season or series together', target: '.fm-program-actions, .fm-leagues', body: 'Under your league, choose Create series or Create season to save a competition. Use Add event on that saved competition so its tournaments share the correct ID. You can also create a one-off event.' },
      { route: 'event-library', title: 'Set the tournament rules', target: '[data-org-action="event"], .fm-leagues', body: 'Choose the saved league and event structure, then select Ranked or Practice. Add the venue, date, format, divisions, team size, roster limit and registration deadlines. Practice events cannot collect entry fees or payments.' },
      { route: 'event-library', title: 'Publish when registration is ready', target: '.desk-events', body: 'A saved draft remains private until you publish its listing. Players can then find the tournament in GameTime and register. Manage your own listing here to publish, unlist, delete or restore it.' },
      { route: 'match-control', title: 'Move from registration to game day', target: '.fm-match-actions', body: 'Review registered teams and verified payments, add teams to the draw and generate the schedule. Open each ready match in Match Control. Share staff invites with your crew yourself; the creator’s event code stays private to the creator.' }
    ]
  }
};

const progressKey = id => 'pbn_field_manager_learning_v1:' + encodeURIComponent(id);

export function createLearningCenter({ root, memberId, navigate, changed, startTraining, storage }) {
  let owner, data, tour = null, focusStep = false;
  function sync() {
    const id = memberId();
    if (id !== owner || !data) {
      owner = id; tour = null;
      try { data = JSON.parse((storage || root.ownerDocument.defaultView.localStorage).getItem(progressKey(id))) || {}; } catch { data = {}; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
      data.completed = Array.isArray(data.completed) ? data.completed.filter(id => WALKTHROUGHS[id]) : [];
      data.progress = data.progress && typeof data.progress === 'object' ? data.progress : {};
    }
    return data;
  }
  function persist() { if (owner) { try { (storage || root.ownerDocument.defaultView.localStorage).setItem(progressKey(owner), JSON.stringify(data)); } catch {} } }
  function remember() { data.progress[tour.id] = tour.step; persist(); }
  function openStep() { focusStep = true; navigate(WALKTHROUGHS[tour.id].steps[tour.step].route); }
  const button = (action, label, extra = '') => `<button type="button" class="secondary" data-learning-action="${action}" ${extra}>${label}</button>`;
  function welcome() {
    const saved = sync();
    if (saved.dismissed) return '';
    return `<section class="learning-welcome" aria-labelledby="learning-welcome-title"><div><span class="learning-kicker">GET STARTED AT YOUR PACE</span><h2 id="learning-welcome-title">Make Field Manager your own.</h2><p>Pick a walkthrough for your role, or learn the controller with a ready-to-play test scrimmage.</p></div><div class="learning-actions">${button('hub', 'Choose a walkthrough')}${button('training', 'Try test scrimmage')}${button('dismiss', 'Not now')}</div></section>`;
  }
  function entry(kind) {
    sync();
    return `<div class="learning-entry"><span>Need a hand?</span>${button('start', 'Show me around', `data-learning-guide="${kind}"`)}${kind === 'player' ? button('training', 'Try test scrimmage') : ''}</div>`;
  }
  function hub() {
    const saved = sync();
    return `<header class="desk-page-heading"><div><p class="learning-kicker">LEARN GAMETIME FIELD MANAGER</p><h1>Help & walkthroughs</h1><p>Choose the parts you need. Every guide is optional and can be replayed.</p></div></header><section class="learning-guides" aria-label="Role walkthroughs">${Object.entries(WALKTHROUGHS).map(([id, guide]) => {
      const done = saved.completed.includes(id), started = Number.isInteger(saved.progress[id]);
      return `<article class="fm-panel learning-guide"><span class="fm-status">${done ? 'Completed' : started ? 'In progress' : guide.steps.length + ' short steps'}</span><h2>${guide.title}</h2><p>${guide.description}</p>${button('start', done ? 'Replay walkthrough' : started ? 'Continue walkthrough' : 'Start walkthrough', `data-learning-guide="${id}"`)}</article>`;
    }).join('')}</section><section class="learning-demo-card"><span class="learning-kicker">HANDS-ON CONTROLLER PRACTICE</span><h2>Your first point starts here.</h2><p>Blue Squad vs Red Squad. Three-minute game clock, three-second practice breaks and a race to three. Follow the guide or explore the controls yourself.</p><p>Training scores stay in this practice session. Your saved matches are kept.</p>${button('training', saved.trainingCompleted ? 'Replay test scrimmage' : 'Open test scrimmage')}</section>`;
  }
  function tourView(route) {
    sync();
    if (!tour) return '';
    const guide = WALKTHROUGHS[tour.id], step = guide.steps[tour.step];
    if (route !== step.route) return '';
    return `<aside class="learning-tour" aria-label="${h(guide.title)} walkthrough"><div class="learning-tour-heading"><span>${h(guide.title)} · ${tour.step + 1} of ${guide.steps.length}</span>${button('close', 'Skip walkthrough')}</div><progress value="${tour.step + 1}" max="${guide.steps.length}" aria-label="Walkthrough progress"></progress><h2 tabindex="-1" data-learning-title>${h(step.title)}</h2><p>${h(step.body)}</p><div class="learning-actions">${tour.step ? button('back', 'Back') : ''}${button(tour.step + 1 === guide.steps.length ? 'finish' : 'next', tour.step + 1 === guide.steps.length ? 'Finish walkthrough' : 'Next')}${tour.step + 1 === guide.steps.length ? button('training', 'Try test scrimmage') : ''}</div></aside>`;
  }
  function afterRender(route) {
    if (!tour) return;
    const step = WALKTHROUGHS[tour.id].steps[tour.step];
    if (step.route !== route) return;
    const target = root.querySelector(step.target) || root.querySelector('.desk-page-heading, .fm-leagues');
    target?.classList.add('learning-target');
    if (focusStep) { root.querySelector('[data-learning-title]')?.focus({ preventScroll: true }); focusStep = false; }
  }
  function handleClick(event) {
    const control = event.target.closest('[data-learning-action]');
    if (!control || control.disabled) return false;
    sync(); event.preventDefault();
    const action = control.dataset.learningAction;
    if (action === 'hub') { tour = null; navigate('learning-center'); }
    else if (action === 'dismiss') { data.dismissed = true; persist(); changed(); }
    else if (action === 'training') { tour = null; data.dismissed = true; persist(); startTraining(); }
    else if (action === 'start' && WALKTHROUGHS[control.dataset.learningGuide]) {
      const id = control.dataset.learningGuide, saved = data.completed.includes(id) ? 0 : data.progress[id];
      tour = { id, step: Number.isInteger(saved) && saved >= 0 && saved < WALKTHROUGHS[id].steps.length ? saved : 0 };
      data.dismissed = true; remember(); openStep();
    } else if (tour && action === 'next') { tour.step = Math.min(tour.step + 1, WALKTHROUGHS[tour.id].steps.length - 1); remember(); openStep(); }
    else if (tour && action === 'back') { tour.step = Math.max(0, tour.step - 1); remember(); openStep(); }
    else if (tour && action === 'finish') { data.completed = [...new Set([...data.completed, tour.id])]; delete data.progress[tour.id]; persist(); tour = null; navigate('learning-center'); }
    else if (action === 'close') { tour = null; changed(); }
    return true;
  }
  return { welcome, hub, entry, tourView, afterRender, handleClick, reset() { owner = undefined; data = undefined; tour = null; }, close() { tour = null; }, trainingComplete() { sync(); data.trainingCompleted = true; persist(); } };
}
