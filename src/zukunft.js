// ── Zukunftskarten ────────────────────────────────────────────────────────────
// Cards about the life you are building together. Fionn's cards come from
// config/zukunft.json; Lennart can lay down his own, which are kept on this
// phone and sent to Fionn through the answer endpoint. One card is shown at a
// time, with a way to the next one.
import { state } from "./state.js";
import { escapeHtml } from "./utils.js";
import { haptic } from "./haptic.js";
import { postAnswer } from "./tag.js";
import { showToast } from "./toast.js";

export const ZUKUNFT_KEY = "affektions-gacha:zukunft:v1";
let idx = -1;

function readOwn() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(ZUKUNFT_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((c) => c && typeof c.text === "string" && c.text.trim()) : [];
  } catch (_e) { return []; }
}
function writeOwn(list) { try { window.localStorage.setItem(ZUKUNFT_KEY, JSON.stringify(list.slice(-60))); } catch (_e) {} }

export function allCards() {
  const base = state.zukunft && Array.isArray(state.zukunft.cards) ? state.zukunft.cards : [];
  const cards = base.filter((c) => c && c.title && c.text).map((c) => ({ title: c.title, text: c.text, own: false }));
  const own = readOwn().map((c) => ({ title: c.title || "Von dir", text: c.text, own: true }));
  return cards.concat(own);
}

export function renderZukunft() {
  const body = document.getElementById("ag-zukunft-body");
  if (!body) return;
  const cards = allCards();
  if (!cards.length) { body.innerHTML = `<p class="ag-mini-copy">Noch keine Karten.</p>`; return; }
  if (idx < 0 || idx >= cards.length) idx = 0;
  const c = cards[idx];
  const intro = state.zukunft && state.zukunft.intro ? `<p class="ag-mini-copy">${escapeHtml(state.zukunft.intro)}</p>` : "";
  body.innerHTML = `${intro}
    <div class="ag-zk-card${c.own ? " is-own" : ""}">
      <p class="ag-zk-count">${idx + 1} von ${cards.length}${c.own ? " · von dir" : ""}</p>
      <h3 class="ag-zk-title">${escapeHtml(c.title)}</h3>
      <p class="ag-zk-text">${escapeHtml(c.text)}</p>
    </div>
    <div class="ag-mini-actions">
      <button class="ag-secondary" type="button" data-ag-zk="next">Nächste Karte</button>
    </div>
    <div class="ag-zk-add">
      <label class="ag-zk-label" for="ag-zk-input">Deine eigene Karte</label>
      <textarea id="ag-zk-input" class="ag-zk-input" rows="3" maxlength="400" placeholder="Was wünschst du dir für uns?"></textarea>
      <button class="ag-button" type="button" data-ag-zk="add"><span>Karte dazulegen</span></button>
    </div>`;
}

export function openZukunftPanel() {
  const panel = document.getElementById("ag-zukunft-panel");
  if (!panel) return;
  idx = -1;
  panel.hidden = false;
  renderZukunft();
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  haptic(10);
}
export function closeZukunftPanel() {
  const panel = document.getElementById("ag-zukunft-panel");
  if (panel) panel.hidden = true;
}

export function bindZukunft() {
  document.getElementById("ag-zukunft-body")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ag-zk]");
    if (!b) return;
    if (b.getAttribute("data-ag-zk") === "next") {
      const n = allCards().length;
      idx = n ? (idx + 1) % n : 0;
      renderZukunft();
      return;
    }
    const input = document.getElementById("ag-zk-input");
    const text = input ? input.value.trim() : "";
    if (!text) return;
    const own = readOwn();
    own.push({ title: "Von dir", text, at: Date.now() });
    writeOwn(own);
    postAnswer("Zukunftskarte", text);
    haptic(14);
    try { showToast("Karte liegt bei uns beiden. 💚"); } catch (_e) {}
    idx = allCards().length - 1;
    renderZukunft();
  });
}
