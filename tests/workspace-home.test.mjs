import test from "node:test";
import assert from "node:assert/strict";
import { controllerHarness, response, settle } from "./companion-harness.mjs";

test("Home selects authorized organizers and opens the agreement for the chosen venue", async (t) => {
  const field = { id: "field-a", name: "North Field" },
    league = { id: "league-b", name: "Valley League" };
  const pending = {
    id: "pending",
    date: "2030-05-20",
    status: "Pending",
    leagueName: league.name,
    fieldName: field.name,
    title: "Spring opener",
    start: "08:00",
    end: "17:00",
  };
  const confirmed = {
    ...pending,
    id: "confirmed",
    date: "2030-05-12",
    status: "Approved",
    title: "Practice day",
  };
  const h = await controllerHarness((req) => {
    if (req.path === "/api/fields/hub")
      return response({
        owned: [field],
        fields: [{ id: "old", name: "Transferred Ranch" }],
        claims: [],
        posts: [],
      });
    if (req.path.endsWith("/organizers"))
      return response({ fields: [field], leagues: [league], programs: [] });
    if (req.path.endsWith("/field-bookings"))
      return response({
        bookings: [],
        customers: [],
        dateRequests: [pending, confirmed],
      });
  });
  t.after(h.close);
  const doc = h.window.document;
  const picker = doc.querySelector("[data-home-picker]");
  assert.equal(picker.value, "LEAGUE:league-b");
  assert.ok(doc.querySelector("[data-booking-request]"));
  assert.ok(!doc.body.textContent.includes("Transferred Ranch"));
  picker.value = "FIELD:field-a";
  picker.dispatchEvent(new h.window.Event("change", { bubbles: true }));
  await settle();
  assert.match(
    doc.querySelector(".fm-home-card").textContent,
    /Valley League.*Spring opener/,
  );
  assert.match(doc.querySelector(".fm-home-next").textContent, /Practice day/);
  doc.querySelector("[data-booking-agreement]").click();
  await settle();
  assert.ok(
    h.requests.some(
      (req) =>
        req.url.includes("id=field-a") && req.url.includes("agreement=pending"),
    ),
  );
});
