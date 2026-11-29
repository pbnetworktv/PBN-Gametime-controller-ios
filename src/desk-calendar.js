import { htmlText as h } from "./companion-view.js";

const dayMs = 86400000;
const formats = new Map();
const dateFormat = options => {
  const key = JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }));
  return formats.get(key);
};

export function calendarDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}
export function calendarToday(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
export function calendarEventDate(event) {
  const explicit = event.startDate || String(event.date || "").match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (explicit) return calendarDate(explicit) ? explicit : null;
  if (typeof event.startsAt !== "string") return null;
  if (!calendarDate(event.startsAt.slice(0, 10))) return null;
  // A timestamp without an offset represents the venue's chosen wall-clock day.
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(event.startsAt)) return calendarDate(event.startsAt.slice(0, 10)) ? event.startsAt.slice(0, 10) : null;
  const date = new Date(event.startsAt);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    const timeZone = event.timezone || event.timeZone || event.registrationProfile?.timeZone;
    const parts = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", ...(timeZone ? { timeZone } : {}) }).formatToParts(date);
    const part = type => parts.find(item => item.type === type)?.value;
    const key = `${part("year")}-${part("month")}-${part("day")}`;
    return calendarDate(key) ? key : null;
  } catch { return null; }
}
export function calendarEventTime(event) {
  if (event.startTime) return event.startTime;
  if (!event.startsAt || !calendarEventDate(event)) return "";
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(event.startsAt)) return event.startsAt.slice(11, 16);
  try {
    const timeZone = event.timezone || event.timeZone || event.registrationProfile?.timeZone;
    return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", ...(timeZone ? { timeZone } : {}) }).format(new Date(event.startsAt));
  } catch { return ""; }
}
export function calendarSpan(event) {
  if (event.visibility === "DELETED" || /\b(cancelled|canceled|declined|rejected|revoked|withdrawn|closed)\b/i.test(`${event.status || ""} ${event.statusLabel || ""}`)) return null;
  const start = calendarEventDate(event);
  if (!start) return null;
  const end = calendarDate(event.endDate) && event.endDate >= start ? event.endDate : start;
  return { start, end };
}
export function shiftCalendarDay(value, amount) {
  const date = calendarDate(value);
  if (!date || !Number.isInteger(amount) || Math.abs(amount) > 366) return value;
  const next = new Date(date.getTime() + amount * dayMs).toISOString().slice(0, 10);
  return calendarDate(next) ? next : value;
}
export function calendarMonthDate(month, day = 1) {
  if (!/^[1-9]\d{3}-\d{2}$/.test(month || "")) return null;
  const [year, number] = month.split("-").map(Number);
  if (number < 1 || number > 12) return null;
  const last = new Date(Date.UTC(year, number, 0, 12)).getUTCDate();
  const key = `${month}-${String(Math.max(1, Math.min(last, day))).padStart(2, "0")}`;
  return calendarDate(key) ? key : null;
}
export function shiftCalendarMonth(value, amount) {
  const date = calendarDate(value);
  if (!date || !Number.isInteger(amount) || Math.abs(amount) > 12) return value;
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1, 12));
  return calendarMonthDate(next.toISOString().slice(0, 7), date.getUTCDate()) || value;
}
const calendarRecords = items => items.map(item => ({ item, span: calendarSpan(item.event) })).filter(record => record.span);
function recordsOnDate(records, value, mode = "calendar") {
  const selected = calendarDate(value);
  if (!selected) return [];
  const start = mode === "list" ? value.slice(0, 7) + "-01" : value;
  const end = mode === "list" ? calendarMonthDate(value.slice(0, 7), 31) : value;
  return records.filter(({ span }) => span.start <= end && span.end >= start).sort((a, b) => a.span.start.localeCompare(b.span.start) || String(a.item.event.startTime || a.item.event.startsAt || "").localeCompare(String(b.item.event.startTime || b.item.event.startsAt || "")) || String(a.item.event.name).localeCompare(String(b.item.event.name))).map(record => record.item);
}
export function calendarEntries(items, value, mode = "calendar") {
  return recordsOnDate(calendarRecords(items), value, mode);
}
export function initialCalendarDate(items, today = calendarToday()) {
  if (items.some(item => { const span = calendarSpan(item.event); return span && span.start <= today && span.end >= today; })) return today;
  return items.map(item => calendarSpan(item.event)?.start).filter(value => value && value >= today).sort()[0] || today;
}
function monthOptions(value) {
  const date = calendarDate(value);
  return Array.from({ length: 25 }, (_, index) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + index - 12, 1, 12))).map(date => {
    const key = date.toISOString().slice(0, 7);
    return `<option value="${key}"${key === value.slice(0, 7) ? " selected" : ""}>${dateFormat({ month: "long", year: "numeric" }).format(date)}</option>`;
  }).join("");
}
const chevron = direction => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction === "left" ? "m14 6-6 6 6 6" : "m10 6 6 6-6 6"}"/></svg>`;

export function deskCalendarView({ items, selectedDate, mode = "calendar", loading = false, renderEvent }) {
  const date = calendarDate(selectedDate);
  if (!date) return "";
  const today = calendarToday();
  const records = calendarRecords(items);
  const selectedItems = recordsOnDate(records, selectedDate, mode);
  const label = dateFormat(mode === "list" ? { month: "long", year: "numeric" } : { weekday: "long", month: "short", day: "numeric" }).format(date);
  const days = Array.from({ length: 5 }, (_, index) => shiftCalendarDay(selectedDate, index - 2));
  return `<section class="desk-calendar" aria-labelledby="desk-schedule-title"><div class="desk-section-heading"><h2 id="desk-schedule-title">Your schedule</h2><div class="desk-view-switch" role="group" aria-label="Schedule view">${["list", "calendar"].map(view => `<button type="button" data-action="desk-calendar-mode" data-mode="${view}" aria-pressed="${mode === view}">${view === "calendar" ? "Calendar" : "List"}</button>`).join("")}</div></div>
  <div class="desk-calendar-toolbar"><label class="desk-month"><span class="sr-only">Schedule month</span><select data-desk-month aria-label="Schedule month">${monthOptions(selectedDate)}</select></label><div class="desk-day-navigation"><button type="button" data-action="desk-calendar-today">Today</button><button type="button" data-action="desk-calendar-shift" data-days="-5" aria-label="${mode === "list" ? "Previous month" : "Previous 5 days"}">${chevron("left")}</button><button type="button" data-action="desk-calendar-shift" data-days="5" aria-label="${mode === "list" ? "Next month" : "Next 5 days"}">${chevron("right")}</button></div></div>
  ${mode === "calendar" ? `<div class="desk-days" role="group" aria-label="Choose a schedule date">${days.map(key => {
    const day = calendarDate(key), count = recordsOnDate(records, key).length;
    return `<button type="button" data-action="desk-calendar-date" data-date="${key}" aria-pressed="${key === selectedDate}"${key === today ? ' aria-current="date"' : ""} aria-label="${h(dateFormat({ weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(day))}, ${count} ${count === 1 ? "event" : "events"}"><span>${dateFormat({ weekday: "short" }).format(day)}</span><strong>${day.getUTCDate()}</strong><i class="${count ? "has-events" : ""}" aria-hidden="true"></i></button>`;
  }).join("")}</div>` : ""}
  <div class="desk-agenda-heading"><h3>${h(label)}</h3><span>${selectedItems.length} ${selectedItems.length === 1 ? "event" : "events"}</span></div><div class="desk-agenda" aria-live="polite"${loading ? ' aria-busy="true"' : ""}>${selectedItems.length ? selectedItems.map(item => `<div class="desk-agenda-record" data-calendar-event="${h(item.id)}">${renderEvent(item)}</div>`).join("") : `<div class="desk-agenda-empty"><strong>${loading ? "Updating your schedule…" : "No events scheduled"}</strong><p>${mode === "list" ? "Choose another month to see its events." : "Choose another day or switch to List to see the month."}</p></div>`}</div></section>`;
}
