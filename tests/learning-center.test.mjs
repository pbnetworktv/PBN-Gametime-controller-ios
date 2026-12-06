import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createLearningCenter, WALKTHROUGHS } from '../src/learning-center.js';
import { createControllerTraining } from '../src/controller-training.js';
import { controllerHarness, settle } from './companion-harness.mjs';

function click(harness, selector) {
  const node = harness.window.document.querySelector(selector);
  assert.ok(node, selector); assert.equal(node.disabled, false, selector + ' must be enabled'); node.click();
}
const text = harness => harness.window.document.querySelector('.training-lesson h2')?.textContent;
const phase = harness => harness.window.document.querySelector('[data-controller-phase]')?.dataset.controllerPhase;
const score = (harness, side) => harness.window.document.querySelector('.arena-team-' + side + ' .arena-score').textContent;

test('first-run role selection leads to optional walkthroughs in Settings', async t => {
  const h = await controllerHarness(undefined,{startRole:null}); t.after(h.close);
  assert.ok(h.window.document.querySelector('.fm-role-intro'));
  assert.equal(h.window.document.querySelector('dialog').open,false);
  click(h,'[data-start-role="league"]');await settle();
  h.api.route('settings'); click(h, '[data-learning-action="hub"]');
  assert.equal(h.window.document.querySelectorAll('.learning-guide').length, 3);
  assert.ok(h.window.document.querySelector('[data-learning-action="training"]'));
  h.api.route('command-home'); assert.equal(h.window.document.querySelector('.learning-welcome'), null);
  assert.deepEqual(h.errors, []);
});

test('each role walkthrough visits the real pages, highlights controls, and completes without writes', async t => {
  const h = await controllerHarness(); t.after(h.close);
  for (const [id, guide] of Object.entries(WALKTHROUGHS)) {
    h.api.route('learning-center'); click(h, '[data-learning-guide="' + id + '"]'); await settle();
    for (let step = 0; step < guide.steps.length; step++) {
      assert.equal(h.api.state.route, guide.steps[step].route);
      assert.equal(h.window.document.querySelector('[data-learning-title]').textContent, guide.steps[step].title);
      assert.ok(h.window.document.querySelector('.learning-target'));
      click(h, '[data-learning-action="' + (step === guide.steps.length - 1 ? 'finish' : 'next') + '"]'); await settle();
    }
    assert.equal(h.api.state.route, 'learning-center');
    assert.match(h.window.document.querySelector('[data-learning-guide="' + id + '"]').textContent, /Replay/);
  }
  assert.equal(h.requests.filter(r => ['POST','PUT','PATCH','DELETE'].includes(r.method)).length, 0);
  assert.deepEqual(h.errors, []);
});

test('skipped guides resume their saved step and completion is isolated by member', () => {
  const dom = new JSDOM('<main></main>', {url:'https://learning.example.invalid'}), root = dom.window.document.querySelector('main');
  let member = 'member-a', route = 'learning-center';
  const learning = createLearningCenter({root,memberId:()=>member,navigate:value=>{route=value;},changed:()=>{},startTraining:()=>{}});
  const act = (action, id) => {
    root.innerHTML = '<button data-learning-action="' + action + '" ' + (id ? 'data-learning-guide="' + id + '"' : '') + '>Action</button>';
    learning.handleClick({target:root.firstChild,preventDefault(){}});
  };
  act('start','league'); act('next'); act('close'); act('start','league');
  assert.match(learning.tourView(route), /2 of 5/);
  member='member-b'; assert.ok(learning.welcome()); assert.doesNotMatch(learning.hub(), /Continue walkthrough/);
  member='member-a'; act('start','league'); assert.match(learning.tourView(route), /2 of 5/);
  dom.window.close();
});

test('unavailable local storage never blocks optional guides or completion', () => {
  const dom = new JSDOM('<main></main>'), root = dom.window.document.querySelector('main');
  const storage = {getItem(){throw Error('Unavailable');},setItem(){throw Error('Unavailable');}};
  const learning = createLearningCenter({root,storage,memberId:()=> 'member',navigate:()=>{},changed:()=>{},startTraining:()=>{}});
  assert.ok(learning.welcome()); assert.ok(learning.hub()); assert.doesNotThrow(()=>learning.trainingComplete()); dom.window.close();
});

test('test scrimmage teaches real point decisions and never changes or publishes the saved workspace', async t => {
  const h = await controllerHarness(); t.after(h.close); h.local(); h.api.route('learning-center');
  const original = structuredClone({event:h.api.state.event,controller:h.api.state.controller,activeEventId:h.api.state.activeEventId,sync:h.api.state.sync});
  const log = h.window.localStorage.getItem('pbn_game_time_action_log_v1:operator-a');
  click(h,'[data-learning-action="training"]');
  assert.equal(phase(h),'READY'); assert.match(text(h),/Start your practice break/);
  click(h,'[data-action="start-break"]'); assert.equal(phase(h),'BREAK_RUNNING');
  click(h,'[data-training-action="skip-countdown"]'); assert.equal(phase(h),'POINT_LIVE');
  click(h,'[data-action="pause"]'); assert.equal(phase(h),'GAME_PAUSED');
  click(h,'[data-action="pause"]'); assert.equal(phase(h),'POINT_LIVE');
  click(h,'[data-action="base"]'); assert.equal(phase(h),'POINT_STOPPED_WAITING_DECISION'); assert.equal(score(h,'left'),'0');
  click(h,'[data-action="point-type"][data-kind="approve"]'); click(h,'[data-action="score-plus"][data-side="left"]');
  assert.equal(score(h,'left'),'0'); assert.match(h.window.document.querySelector('.arena-review').textContent,/Blue Squad \+1/); click(h,'[data-action="start-break"]');
  assert.equal(h.window.document.querySelector('.arena-team-right h3').textContent,'Blue Squad'); assert.equal(score(h,'right'),'1');
  click(h,'[data-training-action="continue"]'); click(h,'[data-training-action="skip-countdown"]');
  click(h,'[data-action="base"]'); click(h,'[data-action="point-type"][data-kind="none"]'); click(h,'[data-action="start-break"]');
  assert.equal(h.window.document.querySelector('.arena-team-right h3').textContent,'Blue Squad'); assert.equal(score(h,'right'),'1');
  click(h,'.arena-footer [data-action="undo"]'); assert.equal(phase(h),'POINT_STOPPED_WAITING_DECISION');
  click(h,'[data-action="point-type"][data-kind="reverse"]'); click(h,'[data-action="score-plus"][data-side="left"]'); click(h,'[data-action="start-break"]');
  assert.match(text(h),/ready to practice/);
  click(h,'[data-training-action="exit"]'); assert.equal(h.api.state.route,'learning-center');
  assert.deepEqual(JSON.parse(JSON.stringify({event:h.api.state.event,controller:h.api.state.controller,activeEventId:h.api.state.activeEventId,sync:h.api.state.sync})),original);
  assert.equal(h.window.localStorage.getItem('pbn_game_time_action_log_v1:operator-a'),log);
  assert.equal(h.requests.filter(r=>['POST','PUT','PATCH','DELETE'].includes(r.method)).length,0);
  assert.doesNotMatch(h.window.localStorage.getItem('pbn_game_time_controller_v3:operator-a'),/pbn-training-scrimmage|training-blue|training-red/);
  assert.match(h.window.document.querySelector('.learning-demo-card button').textContent,/Replay/); assert.deepEqual(h.errors,[]);
});

test('a running real match must be paused before opening training', async t => {
  const h=await controllerHarness();t.after(h.close);h.local();
  h.api.state.controller.activeAnchor={kind:'game',startedAt:Date.now(),startingMs:600000}; h.api.state.controller.phase='POINT_LIVE';
  h.api.route('learning-center');click(h,'[data-learning-action="training"]');
  assert.equal(h.api.state.route,'learning-center');assert.equal(h.window.document.querySelector('.training-session'),null);assert.match(h.window.document.querySelector('#toast').textContent,/Pause your current match/);
});

test('training countdown runs automatically, restarts cleanly, and stops on exit', () => {
  const dom=new JSDOM('<main></main>'),root=dom.window.document.querySelector('main');let time=0,tick,exits=0,cancels=0;
  const training=createControllerTraining({root,display:html=>{root.innerHTML=html;},clock:()=>time,requestFrame:callback=>{tick=callback;return 1;},cancelFrame:()=>{cancels++;},onExit:()=>{exits++;}});
  training.start();root.querySelector('[data-action="start-break"]').click();time=3100;tick();assert.equal(training.snapshot().controller.phase,'POINT_LIVE');
  root.querySelector('[data-training-action="free"]').click();assert.match(root.textContent,/FREE PRACTICE/);
  root.querySelector('[data-training-action="restart"]').click();assert.equal(training.snapshot().controller.phase,'READY');assert.equal(training.snapshot().controller.activeMatch.leftScore,0);
  root.querySelector('[data-training-action="exit"]').click();assert.equal(exits,1);assert.equal(training.active,false);assert.equal(training.snapshot(),null);assert.ok(cancels>0);dom.window.close();
});
