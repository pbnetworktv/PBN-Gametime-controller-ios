import assert from "node:assert/strict";
import test from "node:test";
import { calendarDate, calendarEventDate, calendarEventTime, calendarMonthDate, calendarEntries, initialCalendarDate, shiftCalendarDay, shiftCalendarMonth } from "../src/desk-calendar.js";
import { controllerHarness, response, settle } from "./companion-harness.mjs";

test("calendar dates preserve a venue day and convert absolute timestamps in its time zone", () => {
  assert.equal(calendarEventDate({ startDate: "2026-12-05", startsAt: "2026-12-06T03:00:00Z" }), "2026-12-05");
  assert.equal(calendarEventDate({ startsAt: "2026-12-05T02:30:00Z", timezone: "America/Chicago" }), "2026-12-04");
  assert.equal(calendarEventTime({ startsAt: "2026-12-05T02:30:00Z", timezone: "America/Chicago" }), "8:30 PM");
  assert.equal(calendarEventDate({ startsAt: "2026-12-05T09:00:00" }), "2026-12-05");
  assert.equal(calendarEventDate({ startsAt: "2026-02-30T09:00:00Z" }), null);
  assert.equal(calendarEventDate({ startsAt: "invalid" }), null);
  assert.equal(calendarDate("2026-02-29"), null);
  assert.equal(calendarMonthDate("2028-02", 31), "2028-02-29");
  assert.equal(calendarMonthDate("2026-02", 31), "2026-02-28");
  assert.equal(calendarMonthDate("2026-13"), null);
  assert.equal(shiftCalendarDay("2026-12-30", 5), "2027-01-04");
  assert.equal(shiftCalendarDay("2026-03-07", 2), "2026-03-09");
  assert.equal(shiftCalendarMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(shiftCalendarMonth("2026-01-31", -1), "2025-12-31");
});

test("calendar covers each tournament day, carries events across a month boundary, and excludes canceled or deleted entries", () => {
  const event = (id, startDate, endDate, extra = {}) => ({ id, event: { name: id, startDate, endDate, ...extra } });
  const items = [event("weekend", "2026-11-30", "2026-12-02"), event("later", "2026-12-05", "2026-12-05"), event("deleted", "2026-12-01", "2026-12-01", { visibility: "DELETED" }), event("canceled", "2026-12-01", "2026-12-01", { status: "CANCELLED" }), event("undated", "", "")];
  assert.deepEqual(calendarEntries(items, "2026-12-01").map(item => item.id), ["weekend"]);
  assert.deepEqual(calendarEntries(items, "2026-12-10", "list").map(item => item.id), ["weekend", "later"]);
  assert.equal(initialCalendarDate(items, "2026-12-01"), "2026-12-01");
  assert.equal(initialCalendarDate(items, "2026-12-03"), "2026-12-05");
  assert.equal(initialCalendarDate([], "2026-12-03"), "2026-12-03");
});

test("dashboard calendar changes days, months, and list views without changing a match or submitting requests", async t => {
  const events = [
    { id: "weekend", name: "Weekend Cup", startDate: "2030-12-05", endDate: "2030-12-07", startTime: "09:00", eventType: "Paintball tournament", visibility: "PUBLIC" },
    { id: "later", name: "Later Cup", startDate: "2030-12-10", eventType: "Paintball tournament", visibility: "PRIVATE" },
  ];
  const pending = { id: "pending", name: "Awaiting coaches", kind: "SCRIMMAGE", startsAt: "2030-12-05T15:00:00Z", statusLabel: "Waiting for coach confirmation", gameTimePath: "/scrimmages?event=pending", eventCode: "PRIVATE-CODE" };
  const h = await controllerHarness(request => request.path.endsWith("/controller-events") ? response(events) : request.path.endsWith("/controller-setups") ? response({ items: [pending] }) : undefined); t.after(h.close);
  const state = h.local(), before = JSON.stringify(state.controller);
  h.api.route("account-activity"); await settle();
  const doc = h.window.document;
  const agendaIds = () => [...doc.querySelectorAll("[data-calendar-event]")].map(item => item.dataset.calendarEvent);
  assert.deepEqual(agendaIds(), ["weekend", "pending"]);
  assert.equal(doc.querySelector('[data-date="2030-12-05"]').getAttribute("aria-pressed"), "true");
  assert.match(doc.querySelector('[data-calendar-event="pending"] a').href, /scrimmages\?event=pending$/);
  assert.equal(doc.querySelector('[data-calendar-event="pending"] [data-action="open-remote-event"]'), null);
  assert.ok(!doc.body.textContent.includes("PRIVATE-CODE"));
  doc.querySelector('[data-date="2030-12-06"]').click();
  assert.deepEqual(agendaIds(), ["weekend"], "the second day of a tournament remains scheduled");
  doc.querySelector('[data-action="desk-calendar-shift"][data-days="5"]').click();
  assert.equal(agendaIds().length, 0);
  doc.querySelector('[data-action="desk-calendar-mode"][data-mode="list"]').click();
  assert.deepEqual(agendaIds(), ["weekend", "pending", "later"]);
  doc.querySelector('[aria-label="Next month"]').click();
  assert.equal(doc.querySelector("[data-desk-month]").value, "2031-01");
  assert.equal(agendaIds().length, 0);
  doc.querySelector('[aria-label="Previous month"]').click();
  assert.deepEqual(agendaIds(), ["weekend", "pending", "later"]);
  const month = doc.querySelector("[data-desk-month]");
  month.value = "2030-11"; month.dispatchEvent(new h.window.Event("change", { bubbles: true }));
  assert.equal(agendaIds().length, 0);
  await h.api.refreshRemoteEvents(); await settle();
  assert.equal(doc.querySelector("[data-desk-month]").value, "2030-11");
  assert.equal(doc.querySelector('[data-action="desk-calendar-mode"][data-mode="list"]').getAttribute("aria-pressed"), "true");
  assert.equal(JSON.stringify(state.controller), before);
  assert.ok(h.requests.every(request => request.method === "GET"));
  assert.deepEqual(h.errors, []);
});
