// ── Wie war dein Tag? ─────────────────────────────────────────────────────────
// One tap in the evening: five faces, from rough to lovely. It is stored for
// the day on this phone and sent to Fionn through the same prompt-answer
// endpoint the capsule reactions use (a row in the sheet and a mail), so he
// sees it in the Eingänge without any backend change. Tapping another face
// the same day changes it; the last one wins.
import { state } from "./state.js";
import { getToken, dateKeyInTimezone } from "./utils.js";
import { haptic } from "./haptic.js";
import { showToast } from "./toast.js";

export const TAG_KEY = "affektions-gacha:tag:v1";
export const TAG_MOODS = ["😫", "😕", "🙂", "😊", "🥰"];
const THANKS = [
  "Das tut mir leid. Fionn weiss Bescheid und denkt an dich. 💚",
  "Nicht dein leichtester Tag. Fionn weiss Bescheid. 💚",
  "Ein ganz normaler Tag, auch gut. 💚",
  "Schön. Fionn freut sich mit dir. 💚",
  "Das freut mich so. Fionn auch. 💚"
];

function today() {
  return dateKeyInTimezone((state.theme && state.theme.timezone) || "Europe/Zurich");
}

export function readTag() {
  try {
    const raw = window.localStorage.getItem(TAG_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && p.day === today() && Number.isInteger(p.mood) && p.mood >= 0 && p.mood < TAG_MOODS.length ? p : null;
  } catch (_e) { return null; }
}

function writeTag(mood) {
  try { window.localStorage.setItem(TAG_KEY, JSON.stringify({ day: today(), mood })); } catch (_e) {}
}

// Sends one answer to Fionn through the same endpoint as reactions.
export function postAnswer(prompt, answer) {
  try {
    const cfg = state.backup;
    if (!cfg || !cfg.enabled || !cfg.endpointUrl) return;
    const body = JSON.stringify({ type: "prompt-answer", token: getToken(), day: today(), prompt, answer });
    const opts = { method: "POST", mode: "cors", credentials: "omit", cache: "no-store", headers: { "Content-Type": "text/plain;charset=utf-8" }, body };
    fetch(cfg.endpointUrl, opts).catch(() => { fetch(cfg.endpointUrl, { ...opts, mode: "no-cors" }).catch(() => {}); });
  } catch (_e) {}
}

function sendTag(mood) {
  try {
    const cfg = state.backup;
    if (!cfg || !cfg.enabled || !cfg.endpointUrl) return;
    const body = JSON.stringify({ type: "prompt-answer", token: getToken(), day: today(), prompt: "Wie war dein Tag?", answer: TAG_MOODS[mood] });
    const opts = { method: "POST", mode: "cors", credentials: "omit", cache: "no-store", headers: { "Content-Type": "text/plain;charset=utf-8" }, body };
    fetch(cfg.endpointUrl, opts).catch(() => { fetch(cfg.endpointUrl, { ...opts, mode: "no-cors" }).catch(() => {}); });
  } catch (_e) {}
}

export function renderTag() {
  const card = document.querySelector("[data-ag-tag-card]");
  if (!card) return;
  const cur = readTag();
  card.querySelectorAll("[data-ag-tag-mood]").forEach((b) => {
    b.classList.toggle("is-on", cur !== null && Number(b.getAttribute("data-ag-tag-mood")) === cur.mood);
  });
  const note = card.querySelector("[data-ag-tag-note]");
  if (note) note.textContent = cur ? THANKS[cur.mood] : "Ein Tipp genügt. Fionn sieht es.";
}

export function bindTag() {
  const card = document.querySelector("[data-ag-tag-card]");
  if (!card) return;
  card.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ag-tag-mood]");
    if (!b) return;
    const mood = Number(b.getAttribute("data-ag-tag-mood"));
    if (!(mood >= 0 && mood < TAG_MOODS.length)) return;
    writeTag(mood);
    sendTag(mood);
    haptic(12);
    renderTag();
  });
  renderTag();
}
