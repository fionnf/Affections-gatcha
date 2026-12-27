// ── Challenges für zwei ───────────────────────────────────────────────────────
// A small joint project over a few weeks, from config/challenges.json. Each
// step is ticked on this phone and sent to Fionn through the answer endpoint.
// The current challenge is the one whose dates cover today, or the next one.
import { state } from "./state.js";
import { escapeHtml, dateKeyInTimezone } from "./utils.js";
import { haptic } from "./haptic.js";
import { postAnswer } from "./tag.js";

export const CHALLENGE_KEY = "affektions-gacha:challenge:v1";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validChallenges(cfg) {
  const list = cfg && Array.isArray(cfg.challenges) ? cfg.challenges : [];
  return list.filter((c) => c && typeof c.id === "string" && typeof c.title === "string"
    && DATE_RE.test(c.start || "") && DATE_RE.test(c.end || "") && c.end >= c.start
    && Array.isArray(c.steps) && c.steps.length)
    .sort((a, b) => (a.start < b.start ? -1 : 1));
}

export function pickCurrent(list, today) {
  return list.find((c) => today >= c.start && today <= c.end)
    || list.find((c) => c.start > today)
    || list[list.length - 1] || null;
}

function readDone() {
  try { const r = JSON.parse(window.localStorage.getItem(CHALLENGE_KEY) || "{}"); return r && typeof r === "object" ? r : {}; }
  catch (_e) { return {}; }
}
function writeDone(o) { try { window.localStorage.setItem(CHALLENGE_KEY, JSON.stringify(o)); } catch (_e) {} }

function todayKey() { return dateKeyInTimezone((state.theme && state.theme.timezone) || "Europe/Zurich"); }

function dayLabel(key) {
  const [y, m, d] = key.split("-").map(Number);
  return `${d}.${m}.${y}`;
}

export function renderChallenge() {
  const body = document.getElementById("ag-challenge-body");
  if (!body) return;
  const list = validChallenges(state.challenges);
  const c = pickCurrent(list, todayKey());
  if (!c) { body.innerHTML = `<p class="ag-mini-copy">Gerade läuft keine Challenge.</p>`; return; }
  const done = readDone()[c.id] || [];
  const pct = Math.round((done.length / c.steps.length) * 100);
  const upcoming = c.start > todayKey();
  body.innerHTML = `
    <h3 class="ag-ch-title">${escapeHtml(c.title)}</h3>
    <p class="ag-ch-when">${upcoming ? "Startet am " : ""}${dayLabel(c.start)} – ${dayLabel(c.end)}</p>
    <p class="ag-mini-copy">${escapeHtml(c.intro || "")}</p>
    <div class="ag-ch-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <ol class="ag-ch-steps">${c.steps.map((s, i) => `
      <li><button type="button" class="ag-ch-step${done.includes(i) ? " is-done" : ""}" data-ag-ch="${i}" aria-pressed="${done.includes(i)}">
        <span class="ag-ch-check" aria-hidden="true">${done.includes(i) ? "✓" : ""}</span><span>${escapeHtml(s)}</span></button></li>`).join("")}</ol>
    <p class="ag-ch-foot">${done.length === c.steps.length ? "Geschafft. Das war unseres. 💚" : `${done.length} von ${c.steps.length} Schritten`}</p>`;
}

export function openChallengePanel() {
  const panel = document.getElementById("ag-challenge-panel");
  if (!panel) return;
  panel.hidden = false;
  renderChallenge();
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  haptic(10);
}
export function closeChallengePanel() {
  const panel = document.getElementById("ag-challenge-panel");
  if (panel) panel.hidden = true;
}

export function bindChallenge() {
  document.getElementById("ag-challenge-body")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ag-ch]");
    if (!b) return;
    const c = pickCurrent(validChallenges(state.challenges), todayKey());
    if (!c) return;
    const i = Number(b.getAttribute("data-ag-ch"));
    if (!(i >= 0 && i < c.steps.length)) return;
    const all = readDone();
    const cur = new Set(all[c.id] || []);
    const nowDone = !cur.has(i);
    if (nowDone) cur.add(i); else cur.delete(i);
    all[c.id] = [...cur].sort((a, b2) => a - b2);
    writeDone(all);
    if (nowDone) postAnswer("Challenge: " + c.title, "✓ " + c.steps[i]);
    haptic(nowDone ? 14 : 8);
    renderChallenge();
  });
}
