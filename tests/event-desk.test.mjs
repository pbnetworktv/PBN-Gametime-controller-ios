import assert from "node:assert/strict";
import test from "node:test";
import { controllerHarness, response, settle } from "./companion-harness.mjs";
import { deskDate, deskPublication } from "../src/companion-home.js";

const events = [
  { id: "published-cup", name: "Published Cup", eventType: "Paintball tournament", visibility: "PUBLIC", startDate: "2030-12-12", venue: "Home field" },
  { id: "private-cup", name: "Private Cup", eventType: "Paintball tournament", visibility: "PRIVATE", status: "Published", startDate: "2030-12-10" },
  { id: "ready-match", name: 'Alpha <img src=x> vs Bravo', eventType: "Paintball scrimmage", visibility: "PRIVATE", startDate: "2030-12-05", eventCode: "SECRET", canViewEventCode: false },
  { id: "deleted-cup", name: "Deleted Cup", eventType: "Paintball tournament", visibility: "DELETED" },
];
const server = request => request.path.endsWith("/controller-events") ? response(events) : undefined;
const visibleIds = document => [...document.querySelectorAll(".desk-record:not([hidden])")].map(row => row.dataset.deskEvent);

test("Event Desk filters actual public listings and keeps account collections navigable", async t => {
  const h = await controllerHarness(server); t.after(h.close);
  const state = h.local("local-cup");
  state.event.eventType = "Paintball tournament"; state.session.active = false; state.session.type = "event";
  h.api.route("account-activity"); await settle();
  const doc = h.window.document;
  assert.equal(doc.querySelector(".desk-page-heading h1").textContent, "Dashboard");
  assert.equal(doc.querySelectorAll('[data-desk-event="local-cup"]').length, 1, "the current device draft appears once");
  assert.ok(!visibleIds(doc).includes("deleted-cup"));
  assert.equal(doc.querySelector("img[src=x]"), null);
  assert.ok(!doc.body.textContent.includes("SECRET"));
  doc.querySelector('[data-filter="published"]').click();
  assert.deepEqual(visibleIds(doc), ["published-cup"]);
  await h.api.refreshRemoteEvents(); await settle();
  assert.deepEqual(visibleIds(doc), ["published-cup"], "a refresh preserves the selected filter");
  doc.querySelector('[data-filter="drafts"]').click();
  assert.ok(visibleIds(doc).includes("private-cup"), "publishing a match schedule does not make its event a public listing");
  doc.querySelector('[data-route="event-library"]').click(); await settle();
  assert.equal(doc.querySelector(".desk-page-heading h1").textContent, "Leagues");
  assert.deepEqual(visibleIds(doc).sort(), []);
  doc.querySelector('.op-header [data-op="menu"]').click();
  doc.querySelector('.op-drawer [data-route="match-control"]').click(); await settle();
  assert.ok(!visibleIds(doc).includes("ready-match"));assert.ok(doc.querySelector('[data-event-id="local-cup"]'));
  assert.equal(h.api.state.route, "match-control");
  assert.equal(doc.querySelector(".desk-page-heading h1").textContent, "Event Control");
  assert.equal(doc.querySelector(".op-panel").open, false);
  assert.ok(h.requests.every(request => request.method === "GET"));
  assert.deepEqual(h.errors, []);
});

test("Event Desk opens creation and resumes an unchanged live match", async t => {
  const h = await controllerHarness(request => request.path.endsWith("/organizers") ? response({fields:[],leagues:[{id:"test-league",name:"Test league"}],programs:[]}) : undefined); t.after(h.close);
  const state = h.local("active-match"), before = structuredClone(state.controller);
  h.api.route("account-activity"); await settle();
  const doc = h.window.document;
  assert.equal(doc.body.classList.contains("event-desk"), true);
  h.api.route('event-library'); await settle();doc.querySelector('[data-org-action="event"]').click();
  await settle();
  assert.equal(doc.querySelector("dialog").open, true);
  assert.ok(doc.querySelector("#newEventName"));
  doc.querySelector("dialog").close();
  h.api.route('match-control'); doc.querySelector('[data-action="resume-saved-session"]').click();
  assert.ok(doc.querySelector(".arena-controller"));
  assert.equal(doc.body.classList.contains("event-desk"), false);
  assert.equal(state.controller.activeMatch.leftScore, before.activeMatch.leftScore);
  assert.equal(state.controller.activeMatch.rightScore, before.activeMatch.rightScore);
  assert.equal(state.controller.gameMs, before.gameMs);
  assert.equal(state.controller.breakMs, before.breakMs);
  assert.equal(state.controller.phase, before.phase);
  h.api.route("event-dashboard");
  assert.equal(doc.body.classList.contains("event-desk"), true);
  assert.ok(doc.querySelector('.desk-event-nav [data-route="master-schedule"]'));
  await settle();
  assert.deepEqual(h.errors, []);
});

test("Event Desk handles missing dates and unlisted events without inventing details", () => {
  assert.equal(deskDate({}), null);
  assert.equal(deskDate({ startDate: "2030-02-31" }), null);
  assert.equal(deskDate({ startDate: "2030-12-05" }).day, "05");
  assert.deepEqual(deskPublication({ visibility: "UNLISTED", publishedToGameTime: true }), { key: "unlisted", label: "Unlisted" });
});

