import assert from "node:assert/strict";
import test from "node:test";
import { controllerHarness, response, settle, deferred } from "./companion-harness.mjs";
import { controllerEventFromLink } from "../src/controller-handoff.js";
import { eventStandings, nextEventMatch } from "../src/event-progress.js";
import { staffJoinView, organizerStaffView } from "../src/companion-view.js";

test("failed creation retries the original request and carries newer local scores into one shared event", async t => {
  let attempts = 0, opening, saved;
  const harness = await controllerHarness(request => {
    if (request.path.endsWith("/controller-events") && request.method === "POST") {
      attempts++;
      if (!opening) opening = request.body;
      else assert.deepEqual(request.body, opening);
      if (attempts === 1) throw Error("Test network interruption");
      saved = { ...structuredClone(opening.snapshot), eventId: "shared-test", event: { ...opening.snapshot.event, id: "shared-test", source: "PBN" } };
      saved.controller.eventId = "shared-test";
      return response({ id: "shared-test" }, 201);
    }
    if (saved && request.path.endsWith("/controller-events")) return response([{ ...saved.event, eventCode: "ABC123", canViewEventCode: true, schedule: saved.schedule, teams: saved.teams }]);
    if (request.path.endsWith("/controller/shared-test")) return response({ revision: 1, snapshot: saved });
  }); t.after(harness.close);
  const state = harness.local();
  await harness.api.publishCurrentEvent();
  assert.equal(state.event.source, "local");
  assert.equal(Object.keys(state.pendingCreations).length, 1);
  assert.match(harness.window.document.body.textContent, /RETRY SAVE/);
  state.controller.activeMatch.leftScore = 2;
  state.controller.phase = "GAME_PAUSED";
  harness.api.save();
  await harness.api.publishCurrentEvent();
  assert.equal(state.event.source, "PBN");
  assert.equal(state.activeEventId, "shared-test");
  assert.equal(state.controller.activeMatch.leftScore, 2);
  assert.equal(state.controller.eventId, "shared-test");
  assert.equal(state.session.eventId, "shared-test");
  assert.equal(state.schedule[0].eventId, "shared-test");
  assert.equal(state.sync.pending, 1);
  assert.equal(Object.keys(state.pendingCreations).length, 0);
  assert.equal(attempts, 2);
  assert.deepEqual(harness.errors, []);
});

const houseMusic = () => response({
  house: ["house"], tracks: [{ id: "house", playbackUrl: "house.mp3" }], victory: {}
});

function trackBreakPlayback(harness) {
  const played = [];
  harness.window.Audio = class {
    canPlayType() { return "probably"; }
    play() { played.push(this.src); return Promise.resolve(); }
    pause() { played.push("paused:" + this.src); }
    load() {}
    hasAttribute(name) { return Boolean(this[name]); }
    removeAttribute(name) { delete this[name]; }
  };
  return played;
}

test("lost save responses retry the same mutation before saving a newer score", async t => {
  const writes = []; let fail = true;
  const harness = await controllerHarness(request => {
    if (request.path.endsWith("/break-music")) return houseMusic();
    if (request.path.endsWith("/controller/shared-test") && request.method === "PUT") {
      writes.push(request.body);
      if (fail) { fail = false; throw Error("Response lost after server save"); }
      return response({ revision: writes.length === 2 ? 2 : 3 });
    }
  }); t.after(harness.close);
  const played = trackBreakPlayback(harness);
  const state = harness.local("shared-test"); state.event.source = "PBN";
  state.remoteEvents = [{ ...state.event }];
  state.controller.phase = "BREAK_RUNNING";
  state.controller.breakMs = 120000;
  harness.api.route("live-controller");
  harness.window.document.body.click();
  await settle();
  assert.equal(played.filter(src => src === "house.mp3").length, 1);
  harness.api.logAction("SCORE_UPDATED");
  await harness.api.flushControllerSync();
  assert.equal(state.sync.pending, 1);
  assert.ok(state.sync.inFlight.mutationId);
  state.controller.activeMatch.leftScore = 2;
  harness.api.logAction("SCORE_UPDATED");
  await harness.api.flushControllerSync();
  assert.deepEqual(writes[0], writes[1]);
  assert.equal(state.sync.pending, 1);
  await harness.api.flushControllerSync();
  assert.notEqual(writes[1].mutationId, writes[2].mutationId);
  assert.equal(writes[2].snapshot.controller.activeMatch.leftScore, 2);
  assert.equal(writes[2].revision, 2);
  assert.equal(state.sync.pending, 0);
  assert.ok(!state.sync.conflict);
  assert.equal(played.filter(src => src === "house.mp3").length, 1);
  assert.ok(!played.includes("paused:house.mp3"));
});

test("reviewing a lost receipt preserves the break, its clock, and newer device edits", async t => {
  let sent, rejectReceipt = true;
  const harness = await controllerHarness(request => {
    if (request.path.endsWith("/break-music")) return houseMusic();
    if (!request.path.endsWith("/controller/shared-test")) return;
    if (request.method === "GET") return response({ operatorId: "operator-a", mutationId: sent.mutationId, revision: 2, snapshot: sent.snapshot });
    if (!request.body.verifyReceipt) {
      sent = request.body;
      return response(null, 409);
    }
    const { verifyReceipt, ...original } = request.body;
    assert.deepEqual(original, sent);
    return rejectReceipt ? response(null, 409) : response({ revision: 2 });
  });
  t.after(harness.close);
  const played = trackBreakPlayback(harness);
  const state = harness.local("shared-test");
  state.event.source = "PBN";
  state.remoteEvents = [{ ...state.event }];
  state.controller.phase = "BREAK_RUNNING";
  const anchor = { kind: "break", startedAt: Date.now(), startingMs: 120000 };
  state.controller.activeAnchor = anchor;
  harness.api.route("live-controller");
  harness.api.logAction("SCORE_UPDATED");
  await harness.api.flushControllerSync();
  assert.equal(state.sync.conflict, true);
  const doc = harness.window.document;
  const review = async () => { doc.querySelector('[data-action="review-sync"]').click(); await settle(); };
  await review();
  assert.equal(doc.querySelector("dialog").open, true);
  assert.equal(state.sync.conflict, true);
  assert.ok(!played.includes("house.mp3"));
  doc.querySelector("dialog").close();
  rejectReceipt = false;
  state.controller.activeMatch.leftScore = 3;
  state.sync.localVersion++;
  await review();
  assert.equal(doc.querySelector("dialog").open, false);
  assert.equal(state.sync.conflict, false);
  assert.equal(state.sync.inFlight, undefined);
  assert.equal(state.sync.revision, 2);
  assert.equal(state.sync.pending, 1);
  assert.equal(state.controller.activeMatch.leftScore, 3);
  assert.deepEqual(state.controller.activeAnchor, anchor);
  assert.ok(played.includes("house.mp3"));
});

test("a competing shared score requires review and keeps the device score", async t => {
  let saved;
  const harness = await controllerHarness(request => request.path.endsWith("/controller/shared-test") ? response({ revision: 3, snapshot: saved }) : undefined);
  t.after(harness.close);
  const state = harness.local("shared-test"); state.event.source = "PBN";
  state.controller.activeMatch.leftScore = 1;
  harness.api.logAction("SCORE_UPDATED");
  saved = structuredClone(state.eventWorkspaces["shared-test"]);
  saved.controller.activeMatch.leftScore = 2;
  await harness.api.restoreControllerWorkspace("shared-test");
  assert.equal(state.controller.activeMatch.leftScore, 1);
  assert.equal(state.sync.conflict, true);
  await harness.api.flushControllerSync();
  assert.equal(harness.requests.filter(request => request.method === "PUT").length, 0);
});

test("account switching ignores a late event creation response and hides the previous account's matches", async t => {
  const pending = deferred(); let waiting = false;
  const harness = await controllerHarness(request => {
    if (request.path.endsWith("/controller-events") && request.method === "POST") { waiting = true; return pending.promise; }
  }); t.after(harness.close);
  harness.local();
  const publishing = harness.api.publishCurrentEvent();
  await settle(); assert.equal(waiting, true);
  harness.api.selectMemberWorkspace({ id: "operator-b", screenName: "Operator B" });
  pending.resolve(response({ id: "late-shared-test" }, 201));
  await publishing;
  assert.equal(harness.api.state.ownerUserId, "operator-b");
  assert.equal(harness.api.state.activeEventId, null);
  assert.deepEqual([...harness.api.state.teams], []);
  assert.equal(harness.api.state.remoteEvents.length, 0);
  assert.equal(harness.api.state.eventWorkspaces["late-shared-test"], undefined);
});

test("switching back to an account restores its saved match without storing its sign-in token in the workspace", async t => {
  const harness = await controllerHarness(); t.after(harness.close);
  const state = harness.local(); state.controller.activeMatch.leftScore = 2;
  harness.api.save();
  const stored = harness.window.localStorage.getItem("pbn_game_time_controller_v3:operator-a");
  assert.equal(JSON.parse(stored).controller.activeMatch.leftScore, 2);
  assert.doesNotMatch(stored, /local-test-token/);
  harness.api.selectMemberWorkspace({ id: "operator-b", screenName: "Operator B" });
  assert.equal(harness.api.state.activeEventId, null);
  harness.api.selectMemberWorkspace({ id: "operator-a", screenName: "Operator A" });
  assert.equal(harness.api.state.activeEventId, "local-scrimmage-test");
  assert.equal(harness.api.state.controller.activeMatch.leftScore, 2);
});

test("opening a shared event restores its real match and does not queue a score change merely for viewing", async t => {
  let saved;
  const harness = await controllerHarness(request => request.path.endsWith("/controller/shared-test") ? response({ revision: 1, snapshot: saved }) : undefined);
  t.after(harness.close);
  const state = harness.local("shared-test"); state.event.source = "PBN";
  state.controller.activeMatch.leftScore = 2;
  harness.api.save();
  saved = structuredClone(state.eventWorkspaces["shared-test"]); delete saved.sync;
  harness.local("local-other-test");
  await harness.api.activateRemoteEvent({ ...saved.event, teams: saved.teams, schedule: saved.schedule, eventCode: "ABC123", canViewEventCode: true }, { openControl: false });
  assert.equal(state.activeEventId, "shared-test");
  assert.equal(state.controller.activeMatch.leftScore, 2);
  assert.equal(state.event.eventCode, "ABC123");
  assert.equal(state.sync.pending, 0);
  assert.deepEqual([...state.teams], ["Alpha", "Bravo"]);
});

test("opening as another operator removes a previously cached creator code", async t => {
  let saved;
  const harness = await controllerHarness(request => request.path.endsWith("/controller/shared-test") ? response({ revision: 1, snapshot: saved }) : undefined);
  t.after(harness.close);
  const state = harness.local("shared-test"); state.event.source = "PBN";
  state.event.eventCode = "ABC123"; state.event.canViewEventCode = true;
  harness.api.save();
  saved = structuredClone(state.eventWorkspaces["shared-test"]); delete saved.sync;
  harness.local("local-other-test");
  await harness.api.activateRemoteEvent({ ...saved.event, canViewEventCode: false, eventCode: undefined, teams: saved.teams, schedule: saved.schedule }, { openControl: false });
  assert.equal(state.event.eventCode, undefined);
  assert.equal(state.event.canViewEventCode, false);
  assert.doesNotMatch(harness.window.document.body.textContent, /ABC123|Copy code/);
});

test("native staff claims request a fresh precise location and reuse the claim ID after a lost response", async t => {
  const claims = []; let fail = true;
  const harness = await controllerHarness(request => {
    if (request.path.endsWith("/staff/claim")) {
      claims.push(request.body);
      if (fail) { fail = false; throw Error("Response lost"); }
      return response({ code: "ABC123", configured: true, roles: [], days: [] });
    }
  }); t.after(harness.close);
  harness.api.setStaff({ code: "ABC123", configured: true, roles: [], days: [] }, "2026-11-22");
  await harness.api.claimStaffRole("controller");
  await harness.api.claimStaffRole("controller");
  assert.equal(claims.length, 2);
  assert.equal(claims[0].requestId, claims[1].requestId);
  assert.equal(claims[1].location.accuracy, 5);
  assert.equal(harness.locationRequests[0].maximumAge, 0);
  assert.equal(harness.locationRequests[0].enableHighAccuracy, true);
  assert.equal(harness.requests.find(request => request.path.endsWith("/staff/claim")).headers.Authorization, "Bearer local-test-token");
});

test("denied location leaves the role unclaimed and gives a useful retry message", async t => {
  const harness = await controllerHarness(); t.after(harness.close);
  harness.window.__qa.location = async () => { throw Error("Location permission denied"); };
  harness.api.setStaff({ code: "ABC123", configured: true, roles: [], days: [] }, "2026-11-22");
  await harness.api.claimStaffRole("controller");
  assert.equal(harness.requests.filter(request => request.path.endsWith("/staff/claim")).length, 0);
  assert.match(harness.api.staffError, /Allow Precise Location/);
});

test("Controller links accept the intended event and reject unrelated or malformed links", () => {
  assert.equal(controllerEventFromLink("pbngametimecontroller://event/open?event=match-1"), "match-1");
  assert.equal(controllerEventFromLink("https://www.pbnetwork.tv/game-time/controller?event=match-1", "https://www.pbnetwork.tv"), "match-1");
  assert.equal(controllerEventFromLink("https://other.example/game-time/controller?event=match-1", "https://www.pbnetwork.tv"), null);
  assert.equal(controllerEventFromLink("https://www.pbnetwork.tv/game-time-controller/index.html?event=match-1", "https://www.pbnetwork.tv"), "match-1");
  for (const link of ["https://other.example/game-time-controller/index.html?event=match-1", "pbngametimecontroller://staff/open?event=match-1", "pbngametimecontroller://event/open?event=../match"]) assert.equal(controllerEventFromLink(link, "https://www.pbnetwork.tv"), null);
});

test("event standings count completed matches and a corrected unfinished match returns to the schedule", () => {
  const first = { id: "m1", leftTeam: "Alpha", rightTeam: "Bravo", leftScore: 3, rightScore: 1, complete: true };
  const controller = { completedMatches: { m1: first }, activeMatch: { id: "m2", leftTeam: "Alpha", rightTeam: "Bravo", leftScore: 9, rightScore: 0 } };
  assert.deepEqual(eventStandings(["Alpha", "Bravo"], controller).map(row => [row.w, row.l, row.diff]), [[1, 0, 2], [0, 1, -2]]);
  assert.equal(nextEventMatch([{ id: "m1" }, { id: "m2" }], controller).id, "m2");
  controller.activeMatch = { ...first, complete: false };
  assert.equal(nextEventMatch([{ id: "m1" }, { id: "m2" }], controller).id, "m1");
});

test("staff views escape names, preserve dated days and disable occupied roles", () => {
  const view = { name: '<img src=x onerror="alert(1)">', venue: "Field", code: "ABC123", days: [{ date: "2026-11-22", weekday: "Sun" }], configured: true, roles: [{ id: "controller", name: "Controller", occupied: true }], rate: 100, policy: { paintballsPerHour: 100 }, selectedDay: "2026-11-22", availableRoles: [] };
  const joined = staffJoinView({ view, code: view.code, day: view.selectedDay, busy: false });
  assert.doesNotMatch(joined, /<img/);
  assert.match(joined, /value="2026-11-22" selected/);
  assert.match(joined, /data-role-id="controller" disabled/);
  const managed = organizerStaffView({ view, fields: [], busy: false });
  assert.match(managed, /ENABLE STAFFING|SAVE STAFF SETTINGS/);
  assert.doesNotMatch(managed, /<img/);
});



const leagueSetup = req => req.path.endsWith('/organizers') ? response({leagues:[{id:'demo-league',name:'Test league'}],fields:[],programs:[]}) : undefined;
async function openTournament(h){
  h.api.route('event-library'); await settle();
  h.window.document.querySelector('[data-org-action="event"]').click(); await settle();
  const type=h.window.document.querySelector('#newEventRegistration-competitionType');
  type.value='PRACTICE';type.dispatchEvent(new h.window.Event('change',{bubbles:true}));
}
test('commissioner imports a private tournament without publishing it', async t => {
  const harness=await controllerHarness(leagueSetup);t.after(harness.close);
  const doc=harness.window.document;await openTournament(harness);
  for(const [id,value] of Object.entries({newEventName:'Private Cup',eventStartDate:'2030-06-05',newEventStartTime:'09:00'}))doc.getElementById(id).value=value;
  doc.querySelector('#eventStartDate').dispatchEvent(new harness.window.Event('change',{bubbles:true}));
  doc.querySelector('[data-plan-manual]').value='Alpha\nBravo\nCharlie\nDelta';
  doc.querySelector('[data-plan-fields]').value=doc.querySelector('[data-plan-key=fieldNames]').value='Field 1, Field 2';
  doc.querySelector('[data-plan-key=matchesPerTeam]').value=doc.querySelector('[data-plan-key=matchesPerDay]').value='3';
  const venue=doc.getElementById('eventVenue');venue.innerHTML='<option value="Home Field">Home Field</option>';venue.value='Home Field';
  assert.equal(doc.getElementById('newEventRegistration-competitionType').value,'PRACTICE');doc.querySelector('[data-action="create-local-event"]').click();await settle();
  assert.equal(harness.api.state.event.visibility,'PRIVATE');assert.equal(harness.api.state.teams.length,4);
  assert.equal(harness.api.state.schedule.length,6);assert.equal(harness.api.state.fields.length,2);
  assert.equal(harness.requests.filter(r=>r.method==='POST' && /controller-events|controller-setups/.test(r.path)).length,0);
});

test('public listing is explicit and registered teams are reviewed before changing the draw',async t=>{
 let published=0;
 const harness=await controllerHarness(request=>{
  if(request.path.endsWith('/events/shared-test/registration-setup'))return response({...request.body,revision:1});
  if(request.path.endsWith('/events/shared-test/details'))return response({websiteUrl:'https://example.com/',paypalUrl:'',layouts:[]});
  if(request.path.endsWith('/events/shared-test/publish')){published++;return response({fieldId:'test-field'});}
  if(request.path.endsWith('/community-events/shared-test/registrations'))return response({entries:[{kind:'TEAM',name:'Charlie'},{kind:'TEAM',name:'Delta'},{kind:'TEAM',name:'Echo'}]});
 });t.after(harness.close);
 const state=harness.local('shared-test');state.event.source='PBN';state.event.eventType='Paintball tournament';state.session.active=false;state.controller.activeMatch=null;
 state.event.startDate='2030-06-05';state.event.startTime='09:00';state.scheduleDraft={days:1,start:'09:00',matchMinutes:20,restSlots:1,version:1};
 harness.api.route('publishing');const doc=harness.window.document;
 assert.equal(doc.getElementById('publicationRegistration-competitionType').value,'PRACTICE');assert.equal(published,0);doc.querySelector('[data-action="publish-public-event"]').click();await settle();
 assert.equal(published,1);assert.equal(state.event.publishedToGameTime,true);
 harness.api.route('teams');doc.querySelector('[data-action="edit-tournament-draw"]').click();
 doc.querySelector('[data-action="load-registered-teams"]').click();await settle();
 assert.deepEqual(state.teams,['Alpha','Bravo']);assert.equal(doc.querySelector('#drawTeams').value,'Charlie\nDelta\nEcho');
 doc.querySelector('[data-action="save-tournament-draw"]').click();await settle();
 assert.deepEqual(Array.from(state.teams),['Charlie','Delta','Echo']);assert.equal(state.schedule.length,3);
 assert.equal(state.scheduleDraft.published,false);
 assert.deepEqual(harness.errors,[]);
});


test('saved Controller accounts cannot load matches or resume a deep link before signing',async t=>{
 const h=await controllerHarness(req=>req.path.endsWith('/nda')?response({version:'1.0',hash:'fixture',document:'# Test NDA\nComplete test agreement.',acknowledgement:'I agree.',guardianRequired:false,receipt:null}):undefined,{waitForReady:false});t.after(h.close);
 assert.match(h.window.document.body.textContent,/THIS IS AN NDA/);
 assert.equal(h.requests.filter(r=>r.path.endsWith('/controller-events')||r.path.endsWith('/staff/mine')).length,0);
 h.api.route('live-controller');await settle();
 assert.match(h.window.document.body.textContent,/Sign NDA & Continue/);
 assert.ok(!h.window.document.querySelector('[data-action="start-game"]'));
 const buttons=[...h.window.document.querySelectorAll('button')];buttons.find(b=>b.textContent==='Decline & sign out').click();await settle();
 assert.match(h.window.document.body.textContent,/SIGN IN TO YOUR ACCOUNT/);
});

test('registration-first tournament retains timing rules and initializes a match from them', async t => {
 const h=await controllerHarness(leagueSetup);t.after(h.close);const d=h.window.document;
 await openTournament(h);
 for(const [id,value] of Object.entries({newEventName:'Registration Cup',eventStartDate:'2030-06-05',newEventStartTime:'09:00',newEventMatchMinutes:'12',newEventBreakSeconds:'90',newEventBetweenMatchesSeconds:'240',newEventTimeoutSeconds:'45',newEventTimeoutsPerTeam:'2'}))d.getElementById(id).value=value;
 d.querySelector('#eventStartDate').dispatchEvent(new h.window.Event('change',{bubbles:true}));
 const venue=d.getElementById('eventVenue');venue.innerHTML='<option value="Home Field">Home Field</option>';venue.value='Home Field';
 assert.equal(d.getElementById('newEventRegistration-competitionType').value,'PRACTICE');d.querySelector('[data-action="create-local-event"]').click();await settle();
 const s=h.api.state;assert.equal(s.teams.length,0);assert.equal(s.schedule.length,0);assert.equal(s.event.matchTerms.matchMinutes,12);assert.equal(s.scheduleDraft.matchMinutes,16);
 assert.ok(d.querySelector('[data-route="publishing"]'));assert.equal(d.querySelector('[data-action="run-event"]'),null);assert.equal(d.querySelector('.event-next-action button').dataset.route,'teams');assert.match(d.querySelector('.event-next-action').textContent,/Add teams & divisions/);assert.equal(d.querySelector('.event-management').open,false);
 h.api.route('teams');d.querySelector('[data-action="edit-tournament-draw"]').click();d.querySelector('#drawTeams').value='Alpha\nBravo';d.querySelector('[data-action="save-tournament-draw"]').click();await settle();
 h.api.route('event-dashboard');d.querySelector('[data-action="run-event"]').click();await settle();
 assert.equal(s.controller.gameMs,720000);assert.equal(s.controller.breakDefaultMs,90000);
 const board=d.querySelector('.arena-scoreboard');assert.ok(board);assert.equal(board.children[0].classList.contains('arena-team-left'),true);assert.equal(board.children[2].classList.contains('arena-team-right'),true);
 d.querySelector('.arena-pit-actions [data-action="team-timeout"][data-side="left"]').click();await settle();assert.equal(s.controller.breakMs,135000);
 h.api.route('event-settings');d.querySelector('#eventMatchMinutes').value='9';d.querySelector('#eventSettingsForm').dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 assert.equal(s.event.matchTerms.matchMinutes,9);assert.equal(s.controller.matchTerms.matchMinutes,12);assert.equal(s.controller.gameMs,720000);
 assert.deepEqual(h.errors,[]);
});

test('division draws keep teams separated and share the same field schedule',async t=>{
 const h=await controllerHarness();t.after(h.close);const state=h.local();state.event.eventType='Paintball tournament';state.session.active=false;state.controller.activeMatch=null;state.event.startDate='2030-06-05';state.event.startTime='09:00';state.divisions=[{id:'d5',name:'D5',teamNames:['Alpha','Bravo'],teams:2},{id:'d6',name:'D6',teamNames:[],teams:0}];state.scheduleDraft={days:1,start:'09:00',matchMinutes:15,restSlots:0};
 h.api.route('teams');const d=h.window.document;d.querySelector('[data-action="edit-tournament-draw"]').click();const select=d.querySelector('#drawDivision');select.value='d6';select.dispatchEvent(new h.window.Event('change',{bubbles:true}));d.querySelector('#drawTeams').value='Charlie\nDelta';d.querySelector('[data-action="save-tournament-draw"]').click();await settle();
 assert.equal(state.schedule.length,2);assert.deepEqual(Array.from(state.schedule,m=>[m.left,m.right,m.divisionId,m.time]),[['Alpha','Bravo','d5','09:00'],['Charlie','Delta','d6','09:15']]);assert.equal(state.divisions[0].teams,2);assert.equal(state.divisions[1].teams,2);
});

