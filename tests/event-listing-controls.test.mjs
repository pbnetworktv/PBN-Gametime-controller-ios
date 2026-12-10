import assert from "node:assert/strict";
import test from "node:test";
import { controllerHarness, response, settle, deferred } from "./companion-harness.mjs";

const id = "owned-cup";
function listingServer({ fail = false, hold } = {}) {
  let visibility = "PUBLIC";
  const item = () => ({ id, kind: "TOURNAMENT", eventType: "Paintball tournament", name: "Owner <Cup>", venue: "Home field", status: "DRAFT", visibility, canManageListing: true, canControl: visibility !== "DELETED", gameTimePath: "/events/community/" + id });
  const other = { ...item(), id: "staff-cup", name: "Staff Cup", canManageListing: false };
  return {
    get visibility() { return visibility; },
    set visibility(value) { visibility = value; },
    handler: async request => {
      if (request.path.endsWith("/controller-events")) return response([...(visibility === "DELETED" ? [] : [item()]), other]);
      if (request.path.endsWith("/controller-setups")) return response({ items: [item(), other] });
      if (request.path.endsWith("/events/" + id + "/listing")) {
        assert.equal(request.method, "POST");
        assert.equal(request.body.expectedVisibility, visibility);
        if (hold) await hold.promise;
        if (fail) return { status: 409, data: JSON.stringify({ error: "This listing changed. Refresh before trying again." }) };
        if (request.body.action === "DELETE") assert.equal(request.body.confirmed, true);
        visibility = request.body.action === "DELETE" ? "DELETED" : request.body.action === "RELIST" ? "PUBLIC" : "UNLISTED";
        return response({ id, visibility });
      }
    }
  };
}
const button = (h, action) => h.window.document.querySelector(`[data-listing-action="${action}"]`);
const mutations = h => h.requests.filter(request => request.path.endsWith("/listing"));

test("Controller owners can unlist, republish, confirm deletion and restore from the home dashboard", async t => {
  const server = listingServer(), h = await controllerHarness(server.handler); t.after(h.close);
  h.api.route("account-activity"); await settle();
  const document = h.window.document;
  assert.equal(document.querySelectorAll(".listing-controls").length, 1);
  assert.equal(document.querySelector(".listing-controls").getAttribute("aria-label"), "Listing controls for Owner <Cup>");
  assert.equal(document.querySelector("Cup"), null);
  button(h, "UNLIST").click(); await settle();
  assert.equal(server.visibility, "UNLISTED");
  assert.ok(button(h, "RELIST"));
  button(h, "RELIST").click(); await settle();
  assert.equal(server.visibility, "PUBLIC");
  button(h, "DELETE").click(); await settle();
  assert.equal(mutations(h).length, 2);
  assert.match(document.querySelector("dialog").textContent, /Registrations, payments, and scores are kept/);
  document.querySelector("dialog").close();
  assert.equal(server.visibility, "PUBLIC");
  button(h, "DELETE").click(); await settle();
  document.querySelector('[data-action="confirm-listing-action"]').click(); await settle();
  assert.equal(server.visibility, "DELETED");
  assert.equal(document.querySelector('[data-action="open-remote-event"][data-event-id="owned-cup"]'), null);
  assert.match(document.querySelector(".deleted-listings").textContent, /Deleted listings \(1\).*RESTORE LISTING/);
  assert.equal(document.querySelector(".deleted-listings a"), null);
  button(h, "RESTORE").click(); await settle();
  assert.equal(server.visibility, "UNLISTED");
  assert.equal(document.querySelector(".deleted-listings"), null);
  assert.ok(button(h, "RELIST"));
  assert.deepEqual(h.errors, []);
});

test("listing changes submit once and a stale response keeps the event and allows retry", async t => {
  const hold = deferred(), server = listingServer({ fail: true, hold });
  const h = await controllerHarness(server.handler); t.after(h.close);
  h.api.route("account-activity"); await settle();
  button(h, "UNLIST").click(); await settle();
  button(h, "UNLIST").click(); await settle();
  assert.equal(mutations(h).length, 1);
  assert.equal(button(h, "DELETE").disabled, true);
  hold.resolve(); await settle();
  assert.equal(server.visibility, "PUBLIC");
  assert.ok(h.window.document.querySelector('[data-action="open-remote-event"][data-event-id="owned-cup"]'));
  assert.equal(button(h, "UNLIST").disabled, false);
  assert.match(h.window.document.body.textContent, /This listing changed/);
});

test("deleting the current paused tournament parks it while preserving the saved scores", async t => {
  const server = listingServer(), h = await controllerHarness(server.handler); t.after(h.close);
  const state = h.local(id);
  Object.assign(state.event, { source: "PBN", eventType: "Paintball tournament", visibility: "PUBLIC", name: "Owner Cup" });
  state.controller.activeMatch.leftScore = 4;
  state.controller.activeMatch.rightScore = 2;
  state.controller.phase = "GAME_PAUSED";
  state.controller.activeAnchor = null;
  h.api.route("event-dashboard");
  button(h, "DELETE").click();
  h.window.document.querySelector('[data-action="confirm-listing-action"]').click(); await settle();
  assert.equal(state.route, "command-home");
  assert.equal(state.session.active, false);
  assert.equal(state.event.visibility, "DELETED");
  assert.equal(state.eventWorkspaces[id].controller.activeMatch.leftScore, 4);
  assert.equal(state.eventWorkspaces[id].controller.activeMatch.rightScore, 2);
  h.api.route("live-controller");
  assert.equal(state.route, "command-home");
});

test("an old account's pending listing request cannot change the next account", async t => {
  const hold = deferred(), server = listingServer({ hold });
  const h = await controllerHarness(server.handler); t.after(h.close);
  h.api.route("account-activity"); await settle();
  button(h, "UNLIST").click(); await settle();
  h.api.selectMemberWorkspace({ id: "other-user" });
  hold.resolve(); await settle();
  assert.equal(h.api.state.ownerUserId, "other-user");
  assert.equal(h.api.state.remoteSetups?.some(item => item.id === id) ?? false, false);
});

test("refreshing a listing deleted on another device clears its current-match shortcut and keeps local scores", async t => {
  const server = listingServer(), h = await controllerHarness(server.handler); t.after(h.close);
  const state = h.local(id);
  Object.assign(state.event, { source: "PBN", visibility: "PUBLIC" });
  state.controller.activeMatch.leftScore = 3;
  server.visibility = "DELETED";
  h.api.route("account-activity"); await settle();
  assert.equal(state.session.active, false);
  assert.equal(state.event.visibility, "DELETED");
  assert.equal(h.window.document.querySelector(".active-session"), null);
  assert.equal(state.eventWorkspaces[id].controller.activeMatch.leftScore, 3);
  assert.equal(mutations(h).length, 0);
});
