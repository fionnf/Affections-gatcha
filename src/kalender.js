// ── Kalender ──────────────────────────────────────────────────────────────────
// What is coming: trips and dates from config/kalender.json, behind the
// Kalender chip. A month grid with the days of an event marked, and under it
// the next events as a list. Read-only; edit the file, no rebuild.
//
// An event is { date, end?, title, note? } with ISO dates. `end` is inclusive.
import { state } from "./state.js";
import { escapeHtml, dateKeyInTimezone } from "./utils.js";
import { haptic } from "./haptic.js";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const DOW = ["M", "D", "M", "D", "F", "S", "S"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let viewYear = null;
let viewMonth = null; // 0-11

export function validEvents(cfg) {
  const list = cfg && Array.isArray(cfg.events) ? cfg.events : [];
  return list
    .filter((e) => e && typeof e.title === "string" && e.title.trim() && typeof e.date === "string" && DATE_RE.test(e.date)
      && (e.end === undefined || (typeof e.end === "string" && DATE_RE.test(e.end) && e.end >= e.date)))
    .map((e) => ({ date: e.date, end: e.end || e.date, title: e.title, note: typeof e.note === "string" ? e.note : "" }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function pad(n) { return String(n).padStart(2, "0"); }
function keyOf(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }

// Which events cover a given day key.
export function eventsOn(events, day) {
  return events.filter((e) => day >= e.date && day <= e.end);
}

// The grid for one month: Monday first, blanks before the 1st.
export function monthCells(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(keyOf(year, month, d));
  return cells;
}

function longDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return `${d}. ${MONTHS[m - 1].slice(0, 3)}${y !== new Date().getUTCFullYear() ? " " + y : ""}`;
}

function rangeLabel(e) {
  return e.end === e.date ? longDate(e.date) : `${longDate(e.date)} – ${longDate(e.end)}`;
}

export function renderKalender() {
  const body = document.getElementById("ag-kalender-body");
  if (!body) return;
  const fromChallenges = (state.challenges && Array.isArray(state.challenges.challenges) ? state.challenges.challenges : [])
    .filter((c) => c && c.title && c.start && c.end)
    .map((c) => ({ date: c.start, end: c.end, title: c.title + " 🏁", note: "Challenge für zwei" }));
  const events = validEvents({ events: ((state.kalender && state.kalender.events) || []).concat(fromChallenges) });
  const tz = (state.theme && state.theme.timezone) || "Europe/Zurich";
  const today = dateKeyInTimezone(tz);
  if (viewYear === null) {
    const [ty, tm] = today.split("-").map(Number);
    viewYear = ty; viewMonth = tm - 1;
  }
  const cells = monthCells(viewYear, viewMonth).map((key) => {
    if (!key) return `<span class="ag-kal-d ag-kal-blank"></span>`;
    const here = eventsOn(events, key);
    const cls = ["ag-kal-d"];
    if (here.length) cls.push("is-trip");
    if (key === today) cls.push("is-today");
    return `<span class="${cls.join(" ")}"${here.length ? ` title="${escapeHtml(here.map((e) => e.title).join(", "))}"` : ""}>${Number(key.slice(8))}</span>`;
  }).join("");
  const upcoming = events.filter((e) => e.end >= today);
  const list = upcoming.length
    ? upcoming.map((e) => `
      <li class="ag-kal-item">
        <div><p class="ag-kal-title">${escapeHtml(e.title)}</p>${e.note ? `<p class="ag-kal-note">${escapeHtml(e.note)}</p>` : ""}</div>
        <span class="ag-kal-when">${escapeHtml(rangeLabel(e))}</span>
      </li>`).join("")
    : `<li class="ag-kal-empty">Gerade steht nichts an.</li>`;
  body.innerHTML = `
    <div class="ag-kal-head">
      <button class="ag-kal-nav" type="button" data-ag-kal="-1" aria-label="Voriger Monat">‹</button>
      <h3 class="ag-kal-month">${MONTHS[viewMonth]} ${viewYear}</h3>
      <button class="ag-kal-nav" type="button" data-ag-kal="1" aria-label="Nächster Monat">›</button>
    </div>
    <div class="ag-kal-grid">${DOW.map((d) => `<span class="ag-kal-dw">${d}</span>`).join("")}${cells}</div>
    <ul class="ag-kal-list">${list}</ul>`;
}

export function shiftMonth(delta) {
  if (viewYear === null) return;
  const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
  viewYear = d.getUTCFullYear();
  viewMonth = d.getUTCMonth();
  renderKalender();
}

export function openKalenderPanel() {
  const panel = document.getElementById("ag-kalender-panel");
  if (!panel) return;
  viewYear = null;
  panel.hidden = false;
  renderKalender();
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  haptic(10);
}

export function closeKalenderPanel() {
  const panel = document.getElementById("ag-kalender-panel");
  if (panel) panel.hidden = true;
}

export function bindKalender() {
  document.getElementById("ag-kalender-body")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ag-kal]");
    if (btn) shiftMonth(Number(btn.getAttribute("data-ag-kal")));
  });
}
