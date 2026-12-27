// ── Render helpers ────────────────────────────────────────────────────────────
import { state, mount, $ } from "./state.js";
import { getToken, dateKeyInTimezone, clockReached, pinMatches, isWordPin, safeUrl, seededRandom, getPreviewDay, isVoucherEntry } from "./utils.js";
import { readHistory, writeHistory, readFavorites, writeFavorites, readTokens, resetToken, readQuestState, isPinUnlocked, persistPinUnlock, isPinRemembered, rememberPinUnlock, isMilestoneSeen, markMilestoneSeen, freikarteCount, markQuestBestanden, setBeweisUrl, setReaction, setWeather, freshWishReply, markWishReplyShown, latestWishReply } from "./storage.js";
import { uploadBeweis } from "./beweis.js";
import { computeStreak, realPulls, streakInfo, boostedCategories, streakRestoreAvailable, streakRestoresLeft, writeStreakCache, readStreakRestore, writeStreakRestore, readVacations, removeVacation } from "./streak.js";
import { fetchJson } from "./sync.js";
import { triggerConfetti } from "./confetti.js";
import { setCapsuleTone, emojiForTone } from "./pull.js";
import { TOKEN_REWARDS, tokenGoal, tokenReward } from "./constants.js";
import { backupToSheets } from "./sync.js";
import { extractDriveFileId } from "./utils.js";
import { isQuestAvailable } from "./extras.js";
import { showToast, notifyPartnerVoucherRedeemed } from "./events.js";
import { readStimmung } from "./stimmung.js";
import { isBaerlauchSaison } from "./baerlauch.js";
import { letterHintDue, LETTER_HINT } from "./extras.js";

// Module-level closures
let lightboxImgErrorHandler = null;

// Verlauf voucher filter: "all" | "vouchers" | "open" (unredeemed only)
let historyFilter = "all";
export function setHistoryFilter(value) {
  historyFilter = value === "vouchers" || value === "open" ? value : "all";
  historyShownCount = HISTORY_PAGE_SIZE; // new filter starts from the first page
  renderHistory();
}
// ── Escape / format helpers ──────────────────────────────────────────────────

import { escapeHtml as escHtml, formatHistoryDate, formatHistoryTime } from "./utils.js";
import { armConfirm } from "./confirm.js";
import { weatherText, weatherForEntry } from "./wetter.js";
import { setupInk, bindWordSave, dropCoin, bindFirefly, bindPfandDrag, flyCapsuleIntoMachine } from "./delights.js";
import { renderAufkleber } from "./aufkleber.js";
import { renderWanderweg, bindWanderwegScroll, placeHiker, climbProgress } from "./wanderweg.js";
import { renderKurs, ensureKursChip } from "./kurs.js";
import { renderListe } from "./liste.js";
import { addGlossaryWord } from "./glossary.js";
import { readHugLog, readPfand, addPfand, markPfand, pfandProgress, addToken, readFlaschenpost, markFlaschenpostDelivered } from "./storage.js";
import { PFAND_TOKEN, PFAND_EVERY } from "./constants.js";
import { haptic } from "./haptic.js";
export { escHtml };

export function formatMsg(text) {
  if (!text) return "";
  const safe = escHtml(text);
  return safe.split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
}

// ── displayNameFromToken (needed by several render functions) ────────────────

export function displayNameFromToken() {
  const token = getToken();
  return token
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase("de-CH") + part.slice(1))
    .join(" ") || state.theme.brand.displayNameDefault || "Lennart";
}

export function defaultChips() {
  return ["Bärlauch", "Rave 🪩", "Glossar 📖"];
}

// ── Today formatting ─────────────────────────────────────────────────────────

// "Mi, 30. Sept." — weekday, day, short month, no ISO on the card.
let _cardDateFmt = null;
export function formatCardDate(dayKey) {
  try {
    const [y, m, d] = dayKey.split("-").map(Number);
    _cardDateFmt ||= new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    const parts = _cardDateFmt.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
    return `${get("weekday").replace(/\.$/, "")}, ${get("day")}. ${get("month")}`;
  } catch (_e) { return dayKey; }
}

// The pill shows the machine's day, not the wall clock's — at 03:00 that is
// still yesterday. Formatting the day key at UTC noon keeps the weekday right
// without a second timezone conversion.
export function formatToday() {
  const key = dateKeyInTimezone(state.theme.timezone);
  try {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("de-CH", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  } catch (error) {
    return key;
  }
}

// ── Emoji orbit ──────────────────────────────────────────────────────────────

export const REQUIRED_EMOJIS = ["🚴", "🧄"];
export const EMOJI_POOL = [
  "🥾", "🌲", "🧗‍♂️", "✨",
  "📚", "💭", "🌙", "☕",
  "🔥", "💛", "🫶", "🌿",
  "🎿", "❄️", "😄", "🎶",
  "🌊", "🚤", "🍃", "🌍",
  "💌", "🥹", "🌈", "🕊️",
  "😏", "💫", "🧠", "⚡",
  "🍝", "🍷", "😋", "🌆",
  "🎧", "🎵", "💃", "🪩",
  "🌄", "🧭", "🚶‍♂️", "🍂",
  "💬", "👀", "🤍", "🔐",
  "🏔️", "🪨", "💪", "🌤️",
  "😂", "🤭", "🎯", "💥",
  "🛤️", "🌌", "🕯️", "📖",
  "❤️‍🔥", "😇", "😈",
  "🍓", "🍫", "😚",
  "🫂", "🌻", "🌞",
  "🐻", "🛌",
  "🎻", "👨‍❤️‍👨"
];

export function emojiSeedKey() {
  const day = dateKeyInTimezone(state.theme.timezone);
  const token = getToken();
  return `${state.theme.secret}|${token}|${day}|emoji`;
}

export function pickEmojiSet() {
  const seedBase = emojiSeedKey();
  const count = 3 + Math.floor(seededRandom(`${seedBase}|count`) * 3); // 3..5
  const pool = EMOJI_POOL.slice();
  const chosen = [];
  for (let i = 0; i < count && pool.length; i += 1) {
    const idx = Math.floor(seededRandom(`${seedBase}|pick|${i}`) * pool.length);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return [...REQUIRED_EMOJIS, ...chosen];
}

let _orbitResizeBound = false;
export function renderEmojiOrbit() {
  const orbit = $("[data-ag-emoji-orbit]");
  if (!orbit) return;
  orbit.innerHTML = "";
  const emojis = pickEmojiSet();
  const total = emojis.length;
  const seedBase = emojiSeedKey();
  // The radius used to be a percentage of the emoji's own width — about
  // 49px on every phone, which bunched the constellation around the capsule
  // once the machine grew. It is a fraction of the orbit box now, so the
  // ring scales with the machine, and it is re-laid out when the box resizes.
  const box = orbit.clientWidth || 250;
  if (!_orbitResizeBound) {
    _orbitResizeBound = true;
    let t = null;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(renderEmojiOrbit, 200); });
  }
  emojis.forEach((emoji, i) => {
    const span = document.createElement("span");
    span.className = "ag-emoji";
    span.textContent = emoji;
    const baseAngle = (360 / total) * i;
    const jitter = (seededRandom(`${seedBase}|angle|${i}`) - 0.5) * 28;
    const angle = baseAngle + jitter;
    const radiusJitter = seededRandom(`${seedBase}|radius|${i}`) * 0.1 - 0.05;   // ±5% of the box
    const duration = 16 + seededRandom(`${seedBase}|dur|${i}`) * 10; // 16..26s
    const delay = -seededRandom(`${seedBase}|delay|${i}`) * duration;
    const direction = seededRandom(`${seedBase}|dir|${i}`) > 0.5 ? 1 : -1;
    span.style.setProperty("--ag-emoji-angle", `${angle}deg`);
    span.style.setProperty("--ag-emoji-radius", `${(box * (0.42 + radiusJitter)).toFixed(1)}px`);
    span.style.setProperty("--ag-emoji-duration", `${duration.toFixed(2)}s`);
    span.style.setProperty("--ag-emoji-delay", `${delay.toFixed(2)}s`);
    span.style.setProperty("--ag-emoji-direction", direction === 1 ? "normal" : "reverse");
    // After 22:00 the orbit is fireflies; tapping one drops a word.
    bindFirefly(span);
    orbit.appendChild(span);
  });
}

// ── Streak rendering ─────────────────────────────────────────────────────────

export function renderStreak() {
  const el = $("[data-ag-streak]");
  const streak = computeStreak();

  const r = readStreakRestore();
  if (streak > (r.maxStreak || 0)) {
    writeStreakRestore({ ...r, maxStreak: streak });
  }

  if (el) {
    const info = streakInfo(streak);
    if (!info) {
      el.hidden = true;
    } else {
      el.hidden = false;
      el.textContent = `${info.emoji} ${info.label}`;
      el.dataset.agStreakTier = info.tier;
    }
  }

  renderStreakRestore();
  renderTopbar(streak);
}

// Waldlicht header: today's date and the two numbers that matter, always visible.
function renderTopbar(streak) {
  try {
    const d = $("[data-ag-topbar-date]");
    if (d) d.textContent = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "short", timeZone: state.theme?.timezone || "Europe/Zurich" }).format(new Date());
    const s = $("[data-ag-score-streak]"); if (s) s.textContent = String(streak);
    const t = $("[data-ag-score-total]"); if (t) t.textContent = String(realPulls(readHistory(), getToken()).length);
  } catch (_e) {}
}

export function renderStreakRestore() {
  const btn = $("[data-ag-streak-restore]");
  if (btn) btn.hidden = !streakRestoreAvailable();
  // The restores earned (one per twenty days of best streak) used to be
  // invisible until the day they were needed — a safety net nobody knew they
  // had. A quiet gem count beside the streak says how many are in the bank,
  // next to the rescue button on the day one of them is needed.
  const gems = $("[data-ag-streak-gems]");
  if (gems) {
    const left = streakRestoresLeft();
    gems.hidden = !(left > 0);
    gems.textContent = `💎\u2009×${left}`;
    gems.title = `${left} Streak-Retter in der Bank — springt ein, wenn mal ein Tag fehlt`;
    gems.setAttribute("aria-label", gems.title);
  }
}

// ── Umarmungs-Zähler ─────────────────────────────────────────────────────────
// Every Notfall-Umarmung ever sent, as a row of small hearts at the bottom of
// Verlauf. Grows forever, never resets. A tap on a heart says when.
export function renderHugHearts() {
  const wrap = $("[data-ag-hugs]");
  const row = $("[data-ag-hugs-row]");
  const label = $("[data-ag-hugs-label]");
  if (!wrap || !row || !label) return;
  const log = readHugLog();
  wrap.hidden = !log.length;
  if (!log.length) return;
  const first = log[0].slice(0, 10);
  label.textContent = `${log.length} ${log.length === 1 ? "Umarmung" : "Umarmungen"} seit ${formatHistoryDate(first)}`;
  row.innerHTML = log.slice(-120).map((ts) => `<button type="button" class="ag-hug-heart" data-ts="${escHtml(ts)}" aria-label="Umarmung">♥</button>`).join("");
  row.onclick = (ev) => {
    const b = ev.target.closest("[data-ts]");
    if (!b) return;
    const d = new Date(b.dataset.ts);
    let when = b.dataset.ts.slice(0, 10);
    try { when = new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: state.theme?.timezone || "UTC" }).format(d); } catch (_e) {}
    b.classList.add("is-flare");
    setTimeout(() => b.classList.remove("is-flare"), 700);
    showToast(`🫂 Umarmung am ${when}`);
  };
}

// ── Fionn's reply on a wish ──────────────────────────────────────────────────
// Closes the Wunschkapsel loop: a wish went out, nothing ever came back. Now
// the reply Fionn picks in the Eingänge sits at the top of the next capsule
// for one day, then rests. Shown even on a day already opened — the reply is
// news, the capsule is not.
export const WISH_REPLY_LABELS = {
  "erfuellt": "erfüllt 🌿",
  "irgendwann": "irgendwann 🕰",
  "lieber-nicht": "lieber nicht ✗"
};
export function wishReplyLine(reply, today) {
  const label = WISH_REPLY_LABELS[reply.status];
  if (!label) return "";
  const ageDays = Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(reply.timestamp)) / 86400000);
  const when = ageDays >= 14 ? "von neulich" : ageDays >= 6 ? "von letzter Woche" : "von dieser Woche";
  return `Dein Wunsch ${when}: ${label}`;
}
export function renderWishReply(pull) {
  const el = $("[data-ag-wish-reply]");
  if (!el) return;
  if (getPreviewDay()) { el.hidden = true; return; }
  const today = dateKeyInTimezone(state.theme?.timezone || "UTC");
  const reply = freshWishReply(today);
  const line = reply ? wishReplyLine(reply, today) : "";
  if (!line) { el.hidden = true; return; }
  el.textContent = line;
  el.title = reply.text ? `„${reply.text}"` : "";
  el.hidden = false;
  markWishReplyShown(reply.statusAt, today);
}

// ── Milestone banner ─────────────────────────────────────────────────────────

export const MILESTONE_MESSAGES = {
  7:   "🌿 Sieben Tage am Stück. Die Maschine nickt anerkennend.",
  14:  "🔥 Zwei Wochen am Stück. Offiziell notiert im Maschinenregister.",
  21:  "✨ Drei Wochen. Die Maschine neigt sich leicht. Respekt.",
  30:  "💎 Dreißig Tage. Die Maschine ist gerührt und würde applaudieren, wenn sie Hände hätte.",
  50:  "🌿 Fünfzig Tage. Ein kleines Wunder in der Praxis der Beständigkeit.",
  60:  "🔥 Sechzig Tage. Die Maschine erinnert sich an jeden davon.",
  75:  "✨ Fünfundsiebzig Tage. Dreiviertel einer Jahreszeit. Unbeirrbar.",
  100: "💎 Hundert Tage. Die Maschine schweigt kurz aus Respekt. Dann: Bravo.",
  150: "🌿 Hundertfünfzig Tage. Die meisten Dinge scheitern an weniger.",
  200: "🔥 Zweihundert Tage. Ein Name, der im Maschinenregister unterstrichen ist.",
  365: "💎 Ein ganzes Jahr. Die Maschine verbeugt sich tief."
};

export function renderMilestoneBanner(streak) {
  const el = $("[data-ag-milestone]");
  if (!el) return;
  const msg = MILESTONE_MESSAGES[streak];
  if (!msg) { el.hidden = true; return; }
  const token = getToken();
  if (isMilestoneSeen(token, streak)) { el.hidden = true; return; }
  $("[data-ag-milestone-text]").textContent = msg;
  el.hidden = false;
  markMilestoneSeen(token, streak);
}

// ── Ping banner ──────────────────────────────────────────────────────────────

// ── PIN gates ────────────────────────────────────────────────────────────────

// `prompt` is one question or several. Several render as their own labelled
// field, and the answers come back as one string with each question above its
// answer — so everything downstream (promptAnswer on the history entry, the
// PromptAnswers sheet, the email) keeps taking a single string and none of it
// had to change. A lone question still yields just the bare answer, exactly
// as before.
export function buildPromptGate(prompt, onSubmit) {
  const questions = (Array.isArray(prompt) ? prompt : [prompt])
    .map((q) => String(q || "").trim())
    .filter(Boolean);
  if (!questions.length) questions.push("");

  const wrap = document.createElement("div");
  wrap.className = "ag-prompt-gate";

  const fields = questions.map((question, idx) => {
    const field = document.createElement("div");
    field.className = "ag-prompt-field";
    const q = document.createElement("p");
    q.className = "ag-prompt-question";
    q.textContent = (idx === 0 ? "💭 " : "🌱 ") + question;
    const textarea = document.createElement("textarea");
    textarea.className = "ag-prompt-textarea";
    textarea.placeholder = "Schreib hier deine Antwort...";
    textarea.rows = questions.length > 1 ? 3 : 4;
    textarea.setAttribute("aria-label", question);
    field.appendChild(q);
    field.appendChild(textarea);
    wrap.appendChild(field);
    return { question, textarea };
  });

  const err = document.createElement("p");
  err.className = "ag-pin-err";
  err.hidden = true;
  err.textContent = questions.length > 1 ? "Bitte beide beantworten." : "Bitte erst antworten.";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ag-button";
  btn.style.cssText = "width:100%;margin-top:4px";
  btn.textContent = "Kapsel öffnen ✨";

  function attempt() {
    const empty = fields.filter((f) => !f.textarea.value.trim());
    if (empty.length) {
      err.hidden = false;
      for (const f of empty) {
        f.textarea.classList.add("ag-pin-shake");
        setTimeout(() => f.textarea.classList.remove("ag-pin-shake"), 450);
      }
      empty[0].textarea.focus();
      return;
    }
    const answer = fields.length === 1
      ? fields[0].textarea.value.trim()
      : fields.map((f) => f.question + "\n" + f.textarea.value.trim()).join("\n\n");
    onSubmit(answer);
  }

  btn.addEventListener("click", attempt);
  for (const f of fields) {
    f.textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) attempt();
    });
  }
  wrap.appendChild(err);
  wrap.appendChild(btn);
  return wrap;
}

function promptText(prompt) {
  return Array.isArray(prompt) ? prompt.join("\n") : prompt;
}

// Rides on the prompt-answer endpoint (sheet row + mail to Fionn), which the
// deployed script already knows — no redeploy needed for reactions.
function _fireReactionNotification(pull, emoji) {
  try {
    const cfg = state.backup;
    if (!cfg || !cfg.enabled || !cfg.endpointUrl) return;
    const body = JSON.stringify({ type: "prompt-answer", token: pull.token, day: pull.day, prompt: `Reaktion auf «${pull.outcome.title}»`, answer: emoji });
    const opts = { method: "POST", mode: "cors", credentials: "omit", cache: "no-store", headers: { "Content-Type": "text/plain;charset=utf-8" }, body };
    fetch(cfg.endpointUrl, opts).catch(() => { fetch(cfg.endpointUrl, { ...opts, mode: "no-cors" }).catch(() => {}); });
  } catch (_e) {}
}

function _firePromptNotification(pull, answer) {
  try {
    const cfg = state.backup;
    if (!cfg || !cfg.enabled || !cfg.endpointUrl) return;
    const body = JSON.stringify({ type: "prompt-answer", token: pull.token, day: pull.day, prompt: promptText(pull.outcome.prompt), answer });
    const opts = { method: "POST", mode: "cors", credentials: "omit", cache: "no-store", headers: { "Content-Type": "text/plain;charset=utf-8" }, body };
    fetch(cfg.endpointUrl, opts).catch(() => { fetch(cfg.endpointUrl, { ...opts, mode: "no-cors" }).catch(() => {}); });
  } catch (_e) {}
}

// opts: { hint2 } a tip shown after two wrong tries, { skip } a gentle way in
// after four (for a riddle on a morning nobody needs a riddle to fail).
export function buildPinGate(pin, onUnlock, hintText, opts = {}) {
  const word = isWordPin(pin);
  const wrap = document.createElement("div");
  wrap.className = "ag-pin-gate";
  const hint = document.createElement("p");
  hint.className = "ag-pin-hint";
  hint.textContent = hintText || "🔐 Wie viele Tage kennen wir uns? Die Zahl öffnet die Kapsel.";
  const row = document.createElement("div");
  row.className = "ag-pin-row";
  const input = document.createElement("input");
  input.type = "text";
  if (word) {
    input.className = "ag-pin-input ag-pin-input-word";
    input.maxLength = 60;
    input.placeholder = "Deine Antwort";
    input.autocapitalize = "off";
    input.spellcheck = false;
  } else {
    input.inputMode = "numeric";
    input.pattern = "[0-9]*";
    input.maxLength = 4;
    input.className = "ag-pin-input";
    input.placeholder = "_ _ _ _";
  }
  input.autocomplete = "off";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ag-secondary";
  btn.textContent = "Öffnen";
  const err = document.createElement("p");
  err.className = "ag-pin-err";
  err.hidden = true;
  err.textContent = word ? "Nicht ganz. Noch einmal." : "Falsche Zahl. Noch einmal.";
  let misses = 0;
  const extra = document.createElement("div");
  function attempt() {
    if (pinMatches(pin, input.value)) {
      persistPinUnlock(pin);
      onUnlock();
    } else {
      if (!input.value.trim()) return;
      misses += 1;
      err.hidden = false;
      input.classList.add("ag-pin-shake");
      input.value = "";
      setTimeout(() => input.classList.remove("ag-pin-shake"), 450);
      if (misses === 2 && opts.hint2 && !extra.querySelector(".ag-pin-tip")) {
        const tip = document.createElement("p");
        tip.className = "ag-pin-hint ag-pin-tip";
        tip.textContent = opts.hint2;
        extra.appendChild(tip);
      }
      if (misses === 4 && opts.skip && !extra.querySelector(".ag-pin-skip")) {
        const skip = document.createElement("button");
        skip.type = "button";
        skip.className = "ag-secondary ag-pin-skip";
        skip.textContent = "Zeig's mir einfach 💚";
        skip.addEventListener("click", () => { persistPinUnlock(pin); onUnlock(); });
        extra.appendChild(skip);
      }
    }
  }
  btn.addEventListener("click", attempt);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") attempt(); });
  row.appendChild(input);
  row.appendChild(btn);
  wrap.appendChild(hint);
  wrap.appendChild(row);
  wrap.appendChild(err);
  wrap.appendChild(extra);
  return wrap;
}

export function buildLinkPinGate(pin, linkWrap, pull) {
  const wrap = document.createElement("div");
  wrap.className = "ag-pin-gate";
  const lockLine = document.createElement("span");
  lockLine.className = "ag-outcome-link-locked";
  lockLine.textContent = `🔒 Ab ${pull.unlockTime} verfügbar`;
  const hint = document.createElement("p");
  hint.className = "ag-pin-hint";
  hint.style.marginTop = "10px";
  hint.textContent = "Oder: erste drei Buchstaben deines Ziels 🗺️";
  const row = document.createElement("div");
  row.className = "ag-pin-row";
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 3;
  input.className = "ag-pin-input";
  input.placeholder = "_ _ _";
  input.autocomplete = "off";
  input.spellcheck = false;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ag-secondary";
  btn.textContent = "Öffnen";
  const err = document.createElement("p");
  err.className = "ag-pin-err";
  err.hidden = true;
  err.textContent = "Nicht ganz. Versuch nochmal.";
  function attempt() {
    if (input.value.trim().toLowerCase() === pin.toLowerCase()) {
      persistPinUnlock("link-" + pin);
      wrap.remove();
      renderLinkInto(linkWrap, pull.outcome.link, pull.outcome.linkLabel, pull.outcome.sendTo);
    } else {
      err.hidden = false;
      input.classList.add("ag-pin-shake");
      input.value = "";
      setTimeout(() => input.classList.remove("ag-pin-shake"), 450);
    }
  }
  btn.addEventListener("click", attempt);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") attempt(); });
  row.appendChild(input);
  row.appendChild(btn);
  wrap.appendChild(lockLine);
  wrap.appendChild(hint);
  wrap.appendChild(row);
  wrap.appendChild(err);
  return wrap;
}

// ── Link / token / media ─────────────────────────────────────────────────────

function buildSpotifyEmbed(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "open.spotify.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const type = parts[0];
    const id = parts[1];
    const validTypes = ["track", "album", "playlist", "artist", "episode", "show"];
    if (!validTypes.includes(type)) return null;
    const iframe = document.createElement("iframe");
    iframe.src = `https://open.spotify.com/embed/${type}/${id}`;
    iframe.width = "100%";
    iframe.height = (type === "track" || type === "episode") ? "80" : "152";
    iframe.setAttribute("frameborder", "0");
    iframe.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    iframe.loading = "lazy";
    iframe.setAttribute("allowtransparency", "true");
    iframe.setAttribute("title", "Spotify player");
    iframe.className = "ag-spotify-iframe";
    return iframe;
  } catch (e) {
    return null;
  }
}

// `label` is the capsule's optional linkLabel ("🎞️ Zum Lugano-Tag"); without
// one the button says what it always said.
function buildGenericLink(url, label) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.target = "_blank";
  a.className = "ag-outcome-link ag-secondary";
  a.textContent = typeof label === "string" && label.trim() ? label.trim().slice(0, 40) : "🔗 Link öffnen";
  return a;
}

// A capsule can offer "send this to someone" buttons next to its link:
// sendTo: [{ label: "💌 An Natalie schicken", text: "…" }]. The phone's share
// sheet opens with the text and the link ready, and the person picks the
// chat; where sharing is not available the message is copied instead.
function buildSendButton(item, url) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ag-outcome-link ag-secondary ag-send";
  const label = item.label.trim().slice(0, 40);
  btn.textContent = label;
  btn.addEventListener("click", async () => {
    const text = String(item.text || "").trim().slice(0, 600);
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text ? `${text}\n${url}` : url);
        btn.textContent = "Kopiert ✓ Jetzt einfügen";
        setTimeout(() => { btn.textContent = label; }, 2600);
      }
    } catch (_e) { /* share sheet cancelled */ }
  });
  return btn;
}

export function renderLinkInto(container, link, label, sendTo) {
  container.innerHTML = "";
  if (!link) { container.hidden = true; return; }
  const safe = safeUrl(link);
  if (!safe) { container.hidden = true; return; }
  const spotifyEl = buildSpotifyEmbed(safe);
  container.appendChild(spotifyEl || buildGenericLink(safe, label));
  if (Array.isArray(sendTo)) {
    for (const item of sendTo.slice(0, 4)) {
      if (item && typeof item.label === "string" && item.label.trim()) container.appendChild(buildSendButton(item, safe));
    }
  }
  container.hidden = false;
}

// "Vor einem Jahr" — if this exact date has an entry from a previous year,
// show it as a quiet footnote under today's result. Pure looking-back: a
// small gift of memory, never a prompt to do anything.
export function renderMemory(pull) {
  const wrap = $("[data-ag-memory]");
  if (!wrap) return;
  wrap.hidden = true;
  if (!pull || !pull.day || getPreviewDay()) return;

  const [y, md] = [pull.day.slice(0, 4), pull.day.slice(5)];
  const thisYear = Number(y);
  const token = pull.token;
  const past = readHistory()
    .filter((e) => e.token === token && typeof e.day === "string"
      && e.day.slice(5) === md && Number(e.day.slice(0, 4)) < thisYear)
    .sort((a, b) => b.day.localeCompare(a.day));
  if (!past.length) return;

  const entry = past[0];
  const yearsAgo = thisYear - Number(entry.day.slice(0, 4));
  const labelEl = $("[data-ag-memory-label]");
  const textEl = $("[data-ag-memory-text]");
  if (labelEl) {
    labelEl.textContent = yearsAgo === 1 ? "Vor einem Jahr" : `Vor ${yearsAgo} Jahren`;
  }
  if (textEl) textEl.textContent = entry.title || "";
  wrap.hidden = false;
}

// Redeeming is the same act whether it happens on today's result card or in
// the Verlauf token bank: spend one goal's worth, back it up, tell Fionn.
export function redeemToken(emoji) {
  const goal = tokenGoal(emoji);
  const reward = tokenReward(emoji);
  resetToken(emoji, goal);
  backupToSheets();
  if (state.wishInbox && state.wishInbox.enabled) {
    const body = JSON.stringify({
      timestamp: new Date().toISOString(), token: getToken(),
      wish: `🎁 Sammelkapsel eingelöst: ${emoji} × ${goal} — ${reward}`,
      pageUrl: location.href, userAgent: navigator.userAgent
    });
    fetch(state.wishInbox.endpointUrl, { method: "POST", mode: "cors", credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, body }).catch(() => {});
  }
}

export function renderTokenInto(container, pull) {
  container.innerHTML = "";
  if (!pull.collectToken) { container.hidden = true; return; }
  const t = pull.collectToken;
  const count = readTokens()[t] || 0;
  const reward = tokenReward(t);
  const goal = tokenGoal(t);
  const redeemed = count >= goal;

  if (redeemed) {
    container.innerHTML = `
      <div style="text-align:center;padding:16px 0;animation:ag-pop-in 400ms var(--ag-ease) both">
        <div style="font-size:2.5rem;margin-bottom:8px">${t.repeat(goal)}</div>
        <p style="font-weight:700;font-size:1.1rem;margin-bottom:4px">${goal} erreicht — einlösbar!</p>
        <p style="opacity:0.8;font-size:0.9rem;margin-bottom:12px">${reward}</p>
        <button class="ag-button" type="button" id="ag-token-redeem">
          <span class="ag-button-orb" aria-hidden="true"></span>
          <span>Einlösen</span>
        </button>
      </div>`;
    container.hidden = false;
    container.querySelector("#ag-token-redeem").addEventListener("click", (ev) => {
      dropCoin(t, ev.currentTarget);
      redeemToken(t);
      container.innerHTML = `<p style="text-align:center;padding:12px;opacity:0.7;font-size:0.9rem">✅ Eingelöst! Fionn wurde informiert.</p>`;
      renderTokenBank();
    });
  } else {
    const remaining = goal - count;
    container.innerHTML = `
      <div style="text-align:center;padding:12px 0">
        <div style="font-size:1.6rem;letter-spacing:2px;margin-bottom:6px;word-break:break-all;max-width:100%">${t.repeat(count)}${"⬜".repeat(goal - count)}</div>
        <p style="opacity:0.7;font-size:0.85rem">${remaining} × ${t} bis: <em>${reward}</em></p>
      </div>`;
    container.hidden = false;
  }
}

// ── Token bank (Verlauf) ─────────────────────────────────────────────────────
// The counts come straight from readTokens(), which syncFromSheets overwrites
// with the Backup sheet's value on every sync — so this is the shared tally
// from the Sheet, not a device-local one, and it re-renders on ag-synced.
export function renderTokenBank() {
  const wrap = $("[data-ag-tokenbank]");
  if (!wrap) return;
  const owned = readTokens();
  const types = Object.keys(TOKEN_REWARDS).map((emoji) => {
    const goal = tokenGoal(emoji);
    const count = Math.min(owned[emoji] || 0, goal);
    return { emoji, goal, count, raw: owned[emoji] || 0, reward: tokenReward(emoji),
             done: (owned[emoji] || 0) >= goal };
  });

  const total = types.reduce((n, t) => n + t.raw, 0);
  const ready = types.filter((t) => t.done).length;

  // Only what has actually been collected. Twelve rows of which ten read 0/5
  // is a list of things you don't have; showing the ones you do turns the
  // panel into a collection. The hidden ones are still counted below, so the
  // set stays discoverable without being spelled out.
  const held = types.filter((t) => t.raw > 0);
  const hidden = types.length - held.length;

  // Complete first, then closest to complete.
  held.sort((a, b) => (b.done - a.done) || (b.count / b.goal - a.count / a.goal) || a.goal - b.goal);

  const head = $("[data-ag-tokenbank-head]");
  if (head) {
    const rest = hidden ? ` · ${hidden} ${hidden === 1 ? "Sorte" : "Sorten"} noch unentdeckt` : "";
    const pf = pfandProgress(readPfand().count);
    const pfand = pf.inCycle || readPfand().count ? ` · Pfand ${pf.inCycle}/${pf.every}` : "";
    head.textContent = (total === 0
      ? "Noch keine Sammeltokens — sie fallen bei etwa jeder fünften Kapsel."
      : ready
        ? `${total} Tokens · ${ready} ${ready === 1 ? "Belohnung" : "Belohnungen"} einlösbar${rest}`
        : `${total} ${total === 1 ? "Token" : "Tokens"} gesammelt${rest}`) + pfand;
  }

  wrap.innerHTML = "";
  for (const t of held) {
    const row = document.createElement("div");
    row.className = "ag-tokenrow" + (t.done ? " is-done" : "") + (t.raw === 0 ? " is-empty" : "");
    row.innerHTML = `
      <span class="ag-tokenrow-emoji" aria-hidden="true">${t.emoji}</span>
      <span class="ag-tokenrow-body">
        <span class="ag-tokenrow-reward">${escHtml(t.reward)}</span>
        <span class="ag-tokenrow-bar"><span class="ag-tokenrow-fill" style="width:${(t.count / t.goal) * 100}%"></span></span>
      </span>
      <span class="ag-tokenrow-count">${t.count}<span class="ag-tokenrow-goal">/${t.goal}</span></span>
    `;
    if (t.done) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ag-tokenrow-redeem";
      btn.textContent = "Einlösen";
      btn.addEventListener("click", () => {
        dropCoin(t.emoji, btn);
        redeemToken(t.emoji);
        haptic([12, 30, 12]);
        showToast(`${t.emoji} eingelöst — Fionn weiss Bescheid`);
        renderTokenBank();
      });
      row.appendChild(btn);
    }
    wrap.appendChild(row);
  }
}

export function renderMediaInto(container, photo) {
  container.innerHTML = "";
  if (!photo || photo.type === "video") return;
  const altText = photo.alt || "Foto von uns";
  const stage = document.createElement("div");
  stage.className = "ag-media-frame";

  const backdrop = document.createElement("div");
  backdrop.className = "ag-media-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  if (photo.type !== "video") {
    backdrop.style.backgroundImage = `url("${photo.url}")`;
  }
  stage.appendChild(backdrop);

  let mediaEl;
  if (photo.type === "video") {
    const driveId = extractDriveFileId(photo.url);
    if (driveId) {
      const wrapper = document.createElement("div");
      wrapper.className = "ag-media-content ag-drive-poster";
      wrapper.setAttribute("role", "button");
      wrapper.setAttribute("tabindex", "0");
      wrapper.setAttribute("aria-label", `${altText} abspielen`);

      const poster = document.createElement("img");
      poster.src = `https://lh3.googleusercontent.com/d/${driveId}`;
      poster.alt = altText;
      poster.loading = "lazy";
      poster.decoding = "async";
      poster.className = "ag-drive-poster-img";
      poster.addEventListener("error", () => poster.remove(), { once: true });
      wrapper.appendChild(poster);

      const playBtn = document.createElement("div");
      playBtn.className = "ag-drive-play-btn";
      playBtn.setAttribute("aria-hidden", "true");
      wrapper.appendChild(playBtn);

      const activate = () => {
        wrapper.removeEventListener("click", activate);
        wrapper.removeEventListener("keydown", onKey);
        wrapper.removeAttribute("role");
        wrapper.removeAttribute("tabindex");
        wrapper.style.cursor = "";
        wrapper.innerHTML = "";
        const iframe = document.createElement("iframe");
        iframe.src = `https://drive.google.com/file/d/${driveId}/preview?autoplay=1`;
        iframe.allow = "autoplay";
        iframe.setAttribute("allowfullscreen", "");
        iframe.setAttribute("frameborder", "0");
        iframe.setAttribute("aria-label", altText);
        iframe.className = "ag-drive-iframe";
        wrapper.appendChild(iframe);
      };
      const onKey = (e) => { if (e.key === "Enter" || e.key === " ") activate(); };
      wrapper.addEventListener("click", activate);
      wrapper.addEventListener("keydown", onKey);

      mediaEl = wrapper;
    } else {
      mediaEl = document.createElement("video");
      mediaEl.src = safeUrl(photo.url);
      mediaEl.controls = true;
      mediaEl.muted = true;
      mediaEl.playsInline = true;
      mediaEl.setAttribute("playsinline", "");
      mediaEl.setAttribute("preload", "metadata");
      mediaEl.setAttribute("aria-label", altText);
      mediaEl.className = "ag-media-content";
    }
  } else {
    mediaEl = document.createElement("img");
    mediaEl.alt = altText;
    mediaEl.loading = "eager";
    mediaEl.decoding = "auto";
    mediaEl.className = "ag-media-content";

    mediaEl.addEventListener("load", () => {
      const ratio = mediaEl.naturalWidth && mediaEl.naturalHeight
        ? mediaEl.naturalWidth / mediaEl.naturalHeight : 1;
      stage.dataset.orientation = ratio < 0.95 ? "portrait" : ratio > 1.15 ? "landscape" : "square";
    }, { once: true });

    mediaEl.addEventListener("error", () => {
      fetchJson("config/photos.json", { photos: [] }).then((fresh) => {
        const { normalizePhotos } = _getNormalizePhotos();
        const freshPhotos = normalizePhotos(fresh);
        const match =
          freshPhotos.find((p) => p.alt === photo.alt && p.type !== "video") ||
          freshPhotos.find((p) => p.type !== "video") ||
          null;
        if (match && match.url) {
          backdrop.style.backgroundImage = `url("${match.url}")`;
          mediaEl.src = safeUrl(match.url);
          state.photos = freshPhotos;
        } else {
          const wrap = mediaEl.closest("[data-ag-photo-wrap]");
          if (wrap) wrap.hidden = true;
        }
      }).catch(() => {
        const wrap = mediaEl.closest("[data-ag-photo-wrap]");
        if (wrap) wrap.hidden = true;
      });
    }, { once: true });

    mediaEl.src = safeUrl(photo.url);
  }

  stage.appendChild(mediaEl);
  container.appendChild(stage);
}

// Forward reference resolved at call time
function _getNormalizePhotos() {
  // normalizePhotos is in init.js — import it lazily
  // We use a dynamic approach since init.js imports render.js (circular)
  // Instead, inline a minimal version that mirrors the dist logic
  return {
    normalizePhotos: (photosConfig) => {
      const VIDEO_EXTS = /\.(mp4|mov|webm|m4v|avi|mkv)(\?|$)/i;
      const photos = Array.isArray(photosConfig?.photos) ? photosConfig.photos : [];
      return photos.map((photo) => {
        const isVideo = photo.type === "video" || VIDEO_EXTS.test(photo.url || "");
        return { ...photo, type: isVideo ? "video" : "image" };
      }).filter((photo) => photo.url);
    }
  };
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

export function openLightbox(url, caption, isVideo, altHint) {
  const lb = $("#ag-lightbox");
  const img = $("#ag-lightbox-img");
  const cap = $("#ag-lightbox-caption");
  const driveLink = $("#ag-lightbox-drive-link");
  if (!lb || !img) return;
  lb.querySelector(".ag-lightbox-iframe")?.remove();
  lb.querySelector(".ag-lightbox-video")?.remove();
  if (lightboxImgErrorHandler) {
    img.removeEventListener("error", lightboxImgErrorHandler);
    lightboxImgErrorHandler = null;
  }
  img.onerror = null;
  if (driveLink) driveLink.hidden = true;

  const driveId = isVideo ? extractDriveFileId(url) : null;
  if (driveId) {
    img.hidden = true;
    const iframe = document.createElement("iframe");
    iframe.src = `https://drive.google.com/file/d/${driveId}/preview`;
    iframe.allow = "autoplay";
    iframe.setAttribute("allowfullscreen", "");
    iframe.setAttribute("frameborder", "0");
    iframe.className = "ag-lightbox-iframe";
    lb.insertBefore(iframe, cap);
    if (driveLink) {
      driveLink.href = `https://drive.google.com/file/d/${driveId}/view`;
      driveLink.hidden = false;
    }
  } else if (isVideo) {
    img.hidden = true;
    const safe = safeUrl(url);
    if (!safe) return;
    const video = document.createElement("video");
    video.src = safe;
    video.controls = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.className = "ag-lightbox-video";
    video.setAttribute("aria-label", caption || "");
    lb.insertBefore(video, cap);
  } else {
    img.hidden = false;
    const safe = safeUrl(url);
    if (!safe) return;
    img.src = safe;
    img.alt = caption || "";
    lightboxImgErrorHandler = () => {
      const lookupAlt = altHint || caption;
      fetchJson("config/photos.json", { photos: [] }).then((fresh) => {
        const { normalizePhotos } = _getNormalizePhotos();
        const freshPhotos = normalizePhotos(fresh);
        const match = freshPhotos.find((p) => p.alt === lookupAlt) || null;
        if (match && match.url) {
          img.src = safeUrl(match.url);
          state.photos = freshPhotos;
        }
      }).catch(() => {});
    };
    img.addEventListener("error", lightboxImgErrorHandler, { once: true });
  }

  cap.textContent = caption || "";
  cap.hidden = !caption;
  lb.hidden = false;
  document.body.style.overflow = "hidden";
}

export function closeLightbox() {
  const lb = $("#ag-lightbox");
  if (!lb) return;
  lb.querySelector(".ag-lightbox-iframe")?.remove();
  lb.querySelector(".ag-lightbox-video")?.remove();
  const lbImg = lb.querySelector(".ag-lightbox-img");
  if (lbImg) {
    if (lightboxImgErrorHandler) {
      lbImg.removeEventListener("error", lightboxImgErrorHandler);
      lightboxImgErrorHandler = null;
    }
    lbImg.hidden = false;
  }
  lb.hidden = true;
  document.body.style.overflow = "";
}

// ── Message text (for sharing) ────────────────────────────────────────────────

export function messageText(pull) {
  const emoji = emojiForTone(pull.category.tone);
  return [
    `${emoji} ${displayNameFromToken()}s ${state.theme.brand.machineName}: ${pull.category.label}`,
    pull.outcome.title,
    pull.outcome.message,
    (pull.outcome.link && (!pull.unlockTime
      || clockReached(pull.unlockTime, pull.unlockTimezone || state.theme?.timezone || "UTC")))
      ? `🔗 ${pull.outcome.link}` : "",
    pull.photo ? `📸 ${pull.photo.caption || pull.photo.alt || "Foto-Drop"}` : "",
    `Tag: ${pull.day}`
  ]
    .filter(Boolean)
    .join("\n");
}

// The card's date line, with the sky: the pull's own weather, else the
// record's, else (today only) the current one, which is then written onto
// the pull and the record so it stays. Called again when a forecast that
// was still on its way lands after the card was drawn.
export function renderPullDate(pull, rec = readHistory().find((e) => e.day === pull.day && e.token === pull.token)) {
  let weather = pull.weather || (rec && rec.weather) || null;
  if (!weather && !getPreviewDay() && pull.day === dateKeyInTimezone(state.theme.timezone)) {
    weather = weatherForEntry(state.weather);
    if (weather) { pull.weather = weather; setWeather(pull.day, pull.token, weather); }
  }
  const wText = weatherText(weather);
  const el = $("[data-ag-date]");
  if (el) el.textContent = wText ? `${formatCardDate(pull.day)}\u2009·\u2009${wText}` : formatCardDate(pull.day);
}

// ── renderPull ────────────────────────────────────────────────────────────────

export function renderPull(pull) {
  mount.dataset.tone = pull.category.tone;
  setCapsuleTone(pull.category.tone);
  $("[data-ag-rarity]").textContent = pull.category.label;
  // The weather the capsule fell under: on the pull while it is fresh, on
  // the history entry on every later look; for today, the current sky when
  // neither has one yet.
  const rec = readHistory().find((e) => e.day === pull.day && e.token === pull.token);
  renderPullDate(pull, rec);
  $("[data-ag-title]").textContent = pull.outcome.title;
  const msgEl = $("[data-ag-message]");
  if (!msgEl) return;
  msgEl.innerHTML = formatMsg(pull.outcome.message);
  msgEl.hidden = false;
  // Geheimtinte: the text appears under a resting finger, letter by letter.
  setupInk(msgEl, pull.outcome.secret === true);
  // Lieblingswort: a long press lifts a word out of the capsule into the Glossar.
  bindWordSave(msgEl, (word) => {
    const p = state.todaysPull || pull;
    addGlossaryWord({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lang: "kapsel", word,
      meaning: `Aus der Kapsel „${p.outcome.title}“, ${formatHistoryDate(p.day)}`,
      audioUrl: null, token: getToken()
    });
    try { haptic([12, 30, 12]); } catch (_e) {}
    showToast(`„${word}“ ins Glossar gelegt 📖`);
  });
  const resultEl = $("[data-ag-result]");

  // A course under the message: one step at a time, Weiter and Zurück.
  renderKurs($("[data-ag-kurs]"), pull);
  renderListe($("[data-ag-liste]"), pull);

  // Pfand: a Niete can be returned to the machine, once; every tenth pays.
  const pfandWrap = $("[data-ag-pfand]");
  if (pfandWrap) {
    const returned = !!(rec && rec.pfand);
    const show = pull.category.id === "niete" && !getPreviewDay() && !returned;
    pfandWrap.hidden = !show;
    const handle = $("[data-ag-pfand-handle]");
    const countEl = $("[data-ag-pfand-count]");
    if (countEl) {
      const p = pfandProgress(readPfand().count);
      countEl.textContent = `${p.inCycle}/${p.every}`;
    }
    if (show && handle) {
      bindPfandDrag(handle, $("[data-ag-result]"), () => {
        if (!markPfand(pull.day, pull.token)) return;
        const result = addPfand();
        flyCapsuleIntoMachine(handle);
        pfandWrap.hidden = true;
        if (result.earned) {
          try { addToken(PFAND_TOKEN); } catch (_e) {}
          try { triggerConfetti(70); } catch (_e) {}
          showToast(`♻︎ Zehn leere Kapseln zurück — ein ${PFAND_TOKEN} dafür`);
          renderTokenBank();
        } else {
          showToast(`♻︎ Pfand ${result.inCycle}/${PFAND_EVERY} — die Maschine nickt`);
        }
        backupToSheets();
      });
    }
  }

  const freikarteWrap = $("[data-ag-freikarte-wrap]");
  if (freikarteWrap) {
    const isBadPull = pull.category.tone === "quiet" || pull.category.tone === "cursed";
    const inMachine = !!(rec && rec.pfand);   // returned as Pfand: no reroll of a capsule that is gone
    freikarteWrap.hidden = !(isBadPull && !inMachine && freikarteCount(pull.token) > 0 && !getPreviewDay());
  }

  // Beweisstück: a quest capsule gets an end state. Visibility keys off the
  // tone, not the history record — the draw flow renders the pull a few lines
  // before it records it, so requiring the record here would hide the row on
  // the one reveal where it matters most. The record gates only the marking.
  const questWrap = $("[data-ag-quest-wrap]");
  if (questWrap) {
    const isQuest = pull.category.tone === "quest" && !getPreviewDay();
    questWrap.hidden = !isQuest;
    if (isQuest) {
      const hint = $("[data-ag-quest-hint]");
      const doneBtn = $("[data-ag-quest-done]");
      const photoBtn = $("[data-ag-quest-photo]");
      const fileInput = $("[data-ag-beweis-file]");
      const thumb = $("[data-ag-beweis-thumb]");
      const questRec = readHistory().find((e) => e.day === pull.day && e.token === pull.token);
      const done = !!(questRec && questRec.bestanden);
      const proofUrl = questRec && questRec.beweisUrl;

      if (thumb) {
        thumb.hidden = !proofUrl;
        if (proofUrl) {
          thumb.src = safeUrl(proofUrl);
          thumb.onclick = () => openLightbox(proofUrl, "Beweisfoto", false);
        }
      }

      if (hint) {
        hint.textContent = done
          ? `🏆 Bestanden am ${formatHistoryDate(questRec.bestandenAt || questRec.day)}`
          : "🏆 Auftrag erledigt? Häng ein Beweisfoto an, oder schick es Fionn und hol dir den Haken.";
      }

      if (doneBtn) {
        doneBtn.hidden = done;
        doneBtn.onclick = () => {
          if (!armConfirm(doneBtn, "Wirklich geschafft? Nochmal tippen")) return;
          if (!markQuestBestanden(pull.day, pull.token)) return;
          backupToSheets();
          try { triggerConfetti(60); } catch (_e) {}
          renderPull(pull);
          if (state.activeTab === "history") renderHistory();
        };
      }

      // The photo button stays after passing (a proof can be added late, or a
      // better shot can replace the first) — it only disappears mid-upload.
      if (photoBtn && fileInput) {
        photoBtn.hidden = false;
        photoBtn.disabled = false;
        photoBtn.textContent = proofUrl ? "📸 Foto ersetzen" : "📸 Beweis anhängen";
        photoBtn.onclick = () => { fileInput.value = ""; fileInput.click(); };
        fileInput.onchange = async () => {
          const file = fileInput.files && fileInput.files[0];
          // Re-read at event time: the first render happens before the draw
          // flow records the pull, so the questRec captured above can be
          // undefined on exactly the reveal where the button gets used.
          const rec = readHistory().find((e) => e.day === pull.day && e.token === pull.token);
          if (!file || !rec) return;
          photoBtn.disabled = true;
          photoBtn.textContent = "Lädt hoch…";
          try {
            const url = await uploadBeweis(pull.day, pull.token, file);
            setBeweisUrl(pull.day, pull.token, url);
            // A proof photo IS the pass — no extra confirm on this path,
            // because picking a photo was already the deliberate act.
            markQuestBestanden(pull.day, pull.token);
            backupToSheets();
            try { triggerConfetti(60); } catch (_e) {}
            try { showToast("Beweis angenommen 🏆"); } catch (_e) {}
          } catch (err) {
            const msg = err && err.code === "old-script"
              ? "Upload noch nicht bereit — das Tabellen-Skript muss neu deployt werden."
              : err && err.code === "no-endpoint"
                ? "Sync ist aus — Beweis kann gerade nicht hochgeladen werden."
                : err && err.code === "network"
                  ? "Kein Netz — versuch es später nochmal."
                  : "Foto konnte nicht gelesen werden.";
            try { showToast(msg); } catch (_e) {}
          }
          renderPull(pull);
          if (state.activeTab === "history") renderHistory();
        };
      }
    }
  }

  // Prompt gate: inline before message (mirrors pin gate pattern)
  if (pull.outcome.prompt && !pull.promptAnswer) {
    msgEl.hidden = true;
    const oldPromptGate = resultEl ? resultEl.querySelector("[data-ag-prompt-gate]") : null;
    if (!oldPromptGate) {
      const promptGate = buildPromptGate(pull.outcome.prompt, (answer) => {
        pull.promptAnswer = answer;
        promptGate.remove();
        if (!getPreviewDay()) {
          _firePromptNotification(pull, answer);
          const hist = readHistory();
          const idx = hist.findIndex(e => e.day === pull.day && e.token === pull.token);
          if (idx !== -1) { hist[idx] = { ...hist[idx], promptAnswer: answer }; writeHistory(hist); backupToSheets(); }
        }
        renderPull(pull);
        if (state.activeTab === "history") renderHistory();
      });
      promptGate.setAttribute("data-ag-prompt-gate", "");
      msgEl.parentNode.insertBefore(promptGate, msgEl);
    }
    $("[data-ag-result]").hidden = false;
    return;
  }

  const oldGate = resultEl ? resultEl.querySelector("[data-ag-pin-gate]") : null;
  if (oldGate) oldGate.remove();

  const linkWrap = $("[data-ag-link-wrap]");

  // A riddle that is remembered once solved (outcome "pinRemember") stays
  // open for that day; the plain number gates are asked every time.
  const pinKey = `${pull.day}|${pull.outcome.pin}`;
  const pinOpen = () => isPinUnlocked(pull.outcome.pin) || (pull.outcome.pinRemember === true && isPinRemembered(pinKey));
  if (pull.outcome.pin) {
    const hasSeparateMsg = !!pull.outcome.pinMessage;
    if (!hasSeparateMsg) msgEl.hidden = !pinOpen();

    if (!pinOpen()) {
      let pinMsgEl = null;
      if (hasSeparateMsg) {
        pinMsgEl = document.createElement("div");
        pinMsgEl.className = "ag-message";
        pinMsgEl.hidden = true;
        pinMsgEl.innerHTML = formatMsg(pull.outcome.pinMessage);
        msgEl.parentNode.insertBefore(pinMsgEl, msgEl.nextSibling);
      }
      const gate = buildPinGate(pull.outcome.pin, () => {
        if (pull.outcome.pinRemember === true) rememberPinUnlock(pinKey);
        gate.remove();
        if (hasSeparateMsg) { pinMsgEl.hidden = false; }
        else { msgEl.hidden = false; }
        if (pull.outcome.link && linkWrap) renderLinkInto(linkWrap, pull.outcome.link, pull.outcome.linkLabel, pull.outcome.sendTo);
      }, pull.outcome.pinHint, { hint2: pull.outcome.pinHint2, skip: pull.outcome.pinSkip === true });
      gate.setAttribute("data-ag-pin-gate", "");
      const anchor = hasSeparateMsg ? pinMsgEl : msgEl;
      anchor.parentNode.insertBefore(gate, anchor);
    } else if (hasSeparateMsg) {
      const pinMsgEl = document.createElement("div");
      pinMsgEl.className = "ag-message";
      pinMsgEl.innerHTML = formatMsg(pull.outcome.pinMessage);
      msgEl.parentNode.insertBefore(pinMsgEl, msgEl.nextSibling);
    }
  }

  const photoWrap = $("[data-ag-photo-wrap]");
  const photoMedia = $("[data-ag-photo-media]");
  const photoCaption = $("[data-ag-photo-caption]");

  if (pull.outcome.link && pull.unlockTime) {
    // The entry's own timezone wins: "11:00" on a Sifnos capsule means 11:00
    // on Sifnos, not 11:00 in Zurich — the lock line shows the raw string,
    // so the clock it is checked against must be the clock they are reading.
    const lockTz = pull.unlockTimezone || state.theme?.timezone || "UTC";
    const lpin = pull.outcome.linkPin;
    if (lpin) {
      if (isPinUnlocked("link-" + lpin)) {
        renderLinkInto(linkWrap, pull.outcome.link, pull.outcome.linkLabel, pull.outcome.sendTo);
      } else {
        const pinAvailable = !pull.outcome.linkPinFrom || clockReached(pull.outcome.linkPinFrom, lockTz);
        if (pinAvailable) {
          const gate = buildLinkPinGate(lpin, linkWrap, pull);
          linkWrap.innerHTML = "";
          linkWrap.appendChild(gate);
          linkWrap.hidden = false;
        } else {
          const lockSpan = document.createElement("span");
          lockSpan.className = "ag-outcome-link-locked";
          lockSpan.textContent = `🔒 Ab ${pull.unlockTime} verfügbar`;
          linkWrap.innerHTML = "";
          linkWrap.appendChild(lockSpan);
          linkWrap.hidden = false;
        }
      }
    } else {
      const unlockedByTime = clockReached(pull.unlockTime, lockTz);
      if (unlockedByTime) {
        renderLinkInto(linkWrap, pull.outcome.link, pull.outcome.linkLabel, pull.outcome.sendTo);
      } else {
        const lockSpan = document.createElement("span");
        lockSpan.className = "ag-outcome-link-locked";
        lockSpan.textContent = `🔒 Ab ${pull.unlockTime} verfügbar`;
        linkWrap.innerHTML = "";
        linkWrap.appendChild(lockSpan);
        linkWrap.hidden = false;
      }
    }
  } else {
    const blockedByPin = pull.outcome.pin && !pinOpen();
    if (!blockedByPin) renderLinkInto(linkWrap, pull.outcome.link || null, pull.outcome.linkLabel, pull.outcome.sendTo);
  }

  renderTokenInto($("[data-ag-token-wrap]"), pull);
  renderMemory(pull);

  if (pull.photo) {
    renderMediaInto(photoMedia, pull.photo);
    const caption = (pull.photo.caption || "").trim();
    if (caption) {
      photoCaption.textContent = caption;
      photoCaption.hidden = false;
    } else {
      photoCaption.textContent = "";
      photoCaption.hidden = true;
    }
    // A picture waits behind the same door as the message.
    photoWrap.hidden = !!(pull.outcome.prompt && !pull.promptAnswer);
  } else {
    photoMedia.innerHTML = "";
    photoCaption.textContent = "";
    photoCaption.hidden = true;
    photoWrap.hidden = true;
  }

  const text = messageText(pull);
  const encodedSubject = encodeURIComponent("Mein Gacha-Zug");
  const encodedBody = encodeURIComponent(text);
  const sendLink = $("[data-ag-send]");
  if (state.theme.messageTarget.startsWith("mailto:")) {
    sendLink.href = `${state.theme.messageTarget}?subject=${encodedSubject}&body=${encodedBody}`;
  } else {
    sendLink.href = state.theme.messageTarget.replace("{text}", encodedBody);
  }

  const saveImgBtn = $("[data-ag-save-img]");
  if (saveImgBtn) {
    saveImgBtn.hidden = !(pull.category.id === "rare" || pull.category.id === "jackpot");
  }
  const wallpaperBtn = $("[data-ag-wallpaper]");
  if (wallpaperBtn) {
    wallpaperBtn.hidden = !(pull.photo && pull.photo.type !== "video" && pull.photo.url);
  }
  const extraRow = $("[data-ag-actions-extra]");
  if (extraRow) extraRow.hidden = !(saveImgBtn && !saveImgBtn.hidden) && !(wallpaperBtn && !wallpaperBtn.hidden);

  // Reactions: one tap, costs nothing, and gives Fionn a daily signal. The
  // chosen emoji is read back from the day's record so it survives reloads;
  // the record is re-read at click time because the first render runs
  // before the draw is recorded.
  const reactions = $("[data-ag-reactions]");
  if (reactions) {
    reactions.hidden = false;
    const rec = readHistory().find((e) => e.day === pull.day && e.token === pull.token);
    const chosen = rec && rec.reaction;
    for (const btn of reactions.querySelectorAll("[data-ag-react]")) {
      btn.hidden = !!getPreviewDay();
      btn.classList.toggle("is-chosen", btn.dataset.agReact === chosen);
      btn.onclick = () => {
        const emoji = btn.dataset.agReact;
        if (!setReaction(pull.day, pull.token, emoji)) return;
        _fireReactionNotification(pull, emoji);
        // Fionn's lamp shows the reaction's colour for ten seconds.
        if (!getPreviewDay()) import("./lightsFx.js").then((m) => m.flashReactionOnLamp(emoji)).catch(() => {});
        backupToSheets();
        try { haptic([12, 30, 18]); } catch (_e) {}
        renderPull(pull);
        // …and the emoji peels off the row onto the card as a sticker.
        renderAufkleber($("[data-ag-aufkleber]"), pull.day, emoji, { peelFrom: btn });
      };
    }
    // The sticker he stuck earlier, where he left it.
    renderAufkleber($("[data-ag-aufkleber]"), pull.day, chosen || "");
  }

  renderWishReply(pull);

  $("[data-ag-result]").hidden = false;
  updateStarButton();
}

// ── Favorites ────────────────────────────────────────────────────────────────

export function isFavorite(pull) {
  if (!pull) return false;
  return readFavorites().some((f) => f.day === pull.day && f.token === pull.token);
}

export function isFavoriteEntry(entry) {
  return readFavorites().some((f) => f.day === entry.day && f.token === entry.token);
}

export function updateStarButton() {
  const btn = $("[data-ag-star]");
  if (!btn) return;
  const starred = isFavorite(state.todaysPull);
  btn.textContent = starred ? "★" : "☆";
  btn.classList.toggle("is-starred", starred);
  btn.title = starred ? "Aus Lieblingen entfernen" : "Als Lieblingspreis speichern";
}

export function toggleFavoriteFromEntry(entry, starBtn) {
  const favs = readFavorites();
  const idx = favs.findIndex((f) => f.day === entry.day && f.token === entry.token);
  if (idx >= 0) {
    favs.splice(idx, 1);
  } else {
    favs.unshift({
      day: entry.day,
      token: entry.token,
      categoryId: entry.categoryId,
      categoryLabel: entry.categoryLabel,
      tone: entry.tone,
      title: entry.title,
      message: entry.message,
      link: entry.link || null,
      unlockTime: entry.unlockTime || null,
      photo: entry.photo || null,
      starredAt: Date.now()
    });
  }
  writeFavorites(favs);
  backupToSheets();
  const starred = isFavoriteEntry(entry);
  starBtn.textContent = starred ? "★" : "☆";
  starBtn.classList.toggle("is-starred", starred);
  starBtn.title = starred ? "Aus Lieblingen entfernen" : "Als Lieblingspreis speichern";
  if (state.activeTab === "lieblinge") renderLieblinge();
}

export function toggleFavorite(pull) {
  if (!pull) return;
  const favs = readFavorites();
  const idx = favs.findIndex((f) => f.day === pull.day && f.token === pull.token);
  if (idx >= 0) {
    favs.splice(idx, 1);
  } else {
    favs.unshift({
      day: pull.day,
      token: pull.token,
      categoryId: pull.category.id,
      categoryLabel: pull.category.label,
      tone: pull.category.tone,
      title: pull.outcome.title,
      message: pull.outcome.message,
      link: pull.outcome.link || null,
      photo: pull.photo
        ? {
            url: pull.photo.url,
            alt: pull.photo.alt || "",
            caption: (pull.photo.caption || "").trim(),
            type: pull.photo.type === "video" ? "video" : "image"
          }
        : null,
      starredAt: Date.now()
    });
  }
  writeFavorites(favs);
  backupToSheets();
  updateStarButton();
  if (state.activeTab === "lieblinge") renderLieblinge();
}

export function recordHistoryEntry(pull) {
  if (!pull) return;
  // A Flaschenpost that came out today is delivered — it never comes again.
  if (pull.flaschenpost) { try { markFlaschenpostDelivered(pull.flaschenpost, pull.day); } catch (_e) {} }
  const entry = {
    day: pull.day,
    token: pull.token,
    categoryId: pull.category.id,
    categoryLabel: pull.category.label,
    tone: pull.category.tone,
    title: pull.outcome.title,
    message: pull.outcome.message,
    link: pull.outcome.link || null,
    linkLabel: pull.outcome.linkLabel || null,
    unlockTime: pull.unlockTime || null,
    unlockTimezone: pull.unlockTimezone || null,
    promptAnswer: pull.promptAnswer || null,
    photo: pull.photo
      ? {
          url: pull.photo.url,
          alt: pull.photo.alt || "",
          caption: (pull.photo.caption || "").trim(),
          type: pull.photo.type === "video" ? "video" : "image"
        }
      : null,
    voucher: pull.voucher || false,
    weather: pull.weather || null,
    flaschenpost: pull.flaschenpost || null,
    revealedAt: Date.now()
  };
  const existing = readHistory();
  // "Heute nochmal anzeigen" reveals the same day again. The record it finds
  // already carries what happened since — reaction, redeemed voucher, quest
  // trophy, Pfand, the first-opened time — so this lays the pull over it
  // instead of replacing it, which used to wipe all of that (and let a Niete
  // go to Pfand once per replay).
  const prev = existing.find((e) => e && e.day === entry.day && e.token === entry.token);
  const record = prev
    ? {
        ...prev,
        ...entry,
        promptAnswer: entry.promptAnswer || prev.promptAnswer || null,
        weather: entry.weather || prev.weather || null,
        revealedAt: prev.revealedAt || entry.revealedAt
      }
    : entry;
  const seen = new Set();
  const merged = [record, ...existing].filter((item) => {
    if (!item || typeof item.day !== "string" || typeof item.token !== "string") return false;
    const key = `${item.day}|${item.token}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  merged.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  writeHistory(merged);
  writeStreakCache(0);
  backupToSheets();
}

// Mark a voucher history entry as redeemed (single-use, one-way).
export function redeemVoucher(entry, btnEl) {
  if (!entry || entry.used) return;
  // A Lieblinge copy carries no used state of its own; the history record does.
  const stored = readHistory().find((e) => e.day === entry.day && e.token === entry.token);
  if (stored && stored.used) { renderHistory(); if (state.activeTab === "lieblinge") renderLieblinge(); return; }
  if (!armConfirm(btnEl, "Einlösen? Nochmal tippen")) return;

  const usedAt = dateKeyInTimezone(state.theme?.timezone || "UTC");
  entry.used = true;
  entry.usedAt = usedAt;

  // Persist on the matching stored record.
  const history = readHistory();
  const match = history.find((e) => e.day === entry.day && e.token === entry.token);
  if (match) {
    match.used = true;
    match.usedAt = usedAt;
    writeHistory(history);
  }
  backupToSheets();

  // Cute extras: celebrate + nudge the partner.
  try { triggerConfetti(60); } catch (_e) {}
  try { showToast("Eingelöst 💛"); } catch (_e) {}
  try { notifyPartnerVoucherRedeemed(entry); } catch (_e) {}

  if (btnEl) btnEl.disabled = true;
  renderHistory();
  if (state.activeTab === "lieblinge") renderLieblinge();
}

// ── History items ────────────────────────────────────────────────────────────

function buildHistoryLink(entry) {
  if (!entry.link) return null;
  // The lock is for the day itself. A later morning reads the wall clock
  // again and used to lock a link that had long been open.
  const lockedToday = entry.unlockTime && entry.day === dateKeyInTimezone(state.theme?.timezone || "UTC");
  if (lockedToday) {
    // Same clock as the live capsule: the entry's own timezone if it has
    // one, else the app's — not the device's, which the old getHours() read.
    if (!clockReached(entry.unlockTime, entry.unlockTimezone || state.theme?.timezone || "UTC")) {
      const span = document.createElement("span");
      span.className = "ag-outcome-link-locked";
      span.textContent = `🔒 Ab ${entry.unlockTime} verfügbar`;
      return span;
    }
  }
  const safeLink = safeUrl(entry.link);
  return safeLink ? buildGenericLink(safeLink, entry.linkLabel) : null;
}

export function renderHistoryItemEl(entry) {
  const li = document.createElement("li");
  li.className = "ag-history-item";
  li.dataset.tone = entry.tone || "soft";

  const head = document.createElement("div");
  head.className = "ag-history-head";
  const date = document.createElement("span");
  date.className = "ag-history-date";
  // Date, the time it was first opened (not for a day a Streak-Retter
  // filled in), and the weather.
  const wt = weatherText(entry.weather);
  const at = entry.restored ? "" : formatHistoryTime(entry.revealedAt);
  date.textContent = formatHistoryDate(entry.day);
  const meta = [at, wt].filter(Boolean).join("\u2009·\u2009");
  if (meta) {
    const sub = document.createElement("small");
    sub.className = "ag-history-meta";
    sub.textContent = meta;
    if (at) sub.title = `Zum ersten Mal geöffnet um ${at}`;
    date.appendChild(sub);
  }
  const badge = document.createElement("span");
  badge.className = "ag-history-badge";
  badge.textContent = entry.categoryLabel || "Kapsel";

  const starBtn = document.createElement("button");
  starBtn.type = "button";
  starBtn.className = "ag-history-star" + (isFavoriteEntry(entry) ? " is-starred" : "");
  starBtn.textContent = isFavoriteEntry(entry) ? "★" : "☆";
  starBtn.title = isFavoriteEntry(entry) ? "Aus Lieblingen entfernen" : "Als Lieblingspreis speichern";
  starBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleFavoriteFromEntry(entry, starBtn);
  });

  head.appendChild(date);
  head.appendChild(badge);
  if (entry.reaction) {
    const re = document.createElement("span");
    re.className = "ag-history-reaction";
    re.textContent = entry.reaction;
    re.title = "Deine Reaktion";
    head.appendChild(re);
  }
  head.appendChild(starBtn);

  const title = document.createElement("p");
  title.className = "ag-history-title";
  title.textContent = entry.title || "";

  const message = document.createElement("div");
  message.className = "ag-history-message";
  message.innerHTML = formatMsg(entry.message || "");

  let answerEl = null;
  if (entry.promptAnswer) {
    answerEl = document.createElement("div");
    answerEl.className = "ag-history-answer-wrap";
    const label = document.createElement("p");
    label.className = "ag-history-answer-label";
    label.textContent = "💭 Antwort";
    const quote = document.createElement("blockquote");
    quote.className = "ag-history-answer";
    quote.textContent = entry.promptAnswer;
    answerEl.appendChild(label);
    answerEl.appendChild(quote);
  }

  li.appendChild(head);

  const VIDEO_EXTS_HIST = /\.(mp4|mov|webm|m4v|avi|mkv)(\?|$)/i;
  const isVideoPhoto = entry.photo &&
    (entry.photo.type === "video" || VIDEO_EXTS_HIST.test(entry.photo.url || ""));

  if (entry.photo && !isVideoPhoto) {
    const body = document.createElement("div");
    body.className = "ag-history-body";

    const thumb = document.createElement("div");
    thumb.className = "ag-history-thumb";
    const img = document.createElement("img");
    img.src = safeUrl(entry.photo.url);
    img.alt = entry.photo.alt || "Foto-Drop";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", function () {
      fetchJson("config/photos.json", { photos: [] }).then((fresh) => {
        const { normalizePhotos } = _getNormalizePhotos();
        const freshPhotos = normalizePhotos(fresh);
        const match =
          freshPhotos.find((p) => p.alt === entry.photo.alt && p.type !== "video") ||
          freshPhotos.find((p) => p.type !== "video") ||
          null;
        if (match && match.url) {
          entry.photo.url = match.url;
          img.src = safeUrl(match.url);
          state.photos = freshPhotos;
        } else {
          thumb.classList.add("is-broken");
          img.remove();
          const icon = document.createElement("span");
          icon.className = "ag-history-thumb-broken";
          icon.textContent = "📷";
          thumb.appendChild(icon);
        }
      }).catch(() => {
        thumb.classList.add("is-broken");
        img.remove();
        const icon = document.createElement("span");
        icon.className = "ag-history-thumb-broken";
        icon.textContent = "📷";
        thumb.appendChild(icon);
      });
    }, { once: true });
    thumb.appendChild(img);
    thumb.style.cursor = "pointer";
    thumb.title = "Vollansicht";
    thumb.addEventListener("click", () => openLightbox(entry.photo.url, entry.photo.caption || entry.photo.alt || "", false, entry.photo.alt));

    const text = document.createElement("div");
    text.className = "ag-history-text";
    text.appendChild(title);
    text.appendChild(message);
    if (answerEl) text.appendChild(answerEl);
    if (entry.link) {
      const linkEl = buildHistoryLink(entry);
      if (linkEl) text.appendChild(linkEl);
    }

    body.appendChild(thumb);
    body.appendChild(text);
    li.appendChild(body);
  } else {
    li.appendChild(title);
    li.appendChild(message);
    if (answerEl) li.appendChild(answerEl);
    if (entry.link) {
      const linkEl = buildHistoryLink(entry);
      if (linkEl) li.appendChild(linkEl);
    }
  }

  if (entry.bestanden) {
    const done = document.createElement("p");
    done.className = "ag-history-bestanden";
    done.textContent = `🏆 Bestanden${entry.bestandenAt ? ` am ${formatHistoryDate(entry.bestandenAt)}` : ""}`;
    li.appendChild(done);
    if (entry.beweisUrl) {
      const proof = document.createElement("img");
      proof.className = "ag-history-beweis";
      proof.src = safeUrl(entry.beweisUrl);
      proof.alt = "Beweisfoto";
      proof.loading = "lazy";
      proof.decoding = "async";
      proof.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openLightbox(entry.beweisUrl, "Beweisfoto", false);
      });
      proof.addEventListener("error", () => proof.remove(), { once: true });
      li.appendChild(proof);
    }
  }

  if (isVoucherEntry(entry)) {
    const actions = document.createElement("div");
    actions.className = "ag-voucher-actions";
    // Favourites are copies without used/usedAt — read the history record.
    if (!entry.used) {
      const stored = readHistory().find((e) => e.day === entry.day && e.token === entry.token);
      if (stored && stored.used) entry = { ...entry, used: true, usedAt: stored.usedAt };
    }
    if (entry.used) {
      const used = document.createElement("span");
      used.className = "ag-voucher-used";
      used.textContent = `✓ Benutzt am ${entry.usedAt ? formatHistoryDate(entry.usedAt) : "–"}`;
      actions.appendChild(used);
    } else {
      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "ag-voucher-use";
      useBtn.textContent = "🎟️ Benutzen";
      useBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        redeemVoucher(entry, useBtn);
      });
      actions.appendChild(useBtn);
    }
    li.appendChild(actions);
  }

  return li;
}

function updateVoucherFilterUi(openVouchers) {
  const wrap = $("[data-ag-history-filter]");
  if (!wrap) return;
  const buttons = wrap.querySelectorAll("[data-ag-filter]");
  buttons.forEach((btn) => {
    const key = btn.dataset.agFilter;
    btn.classList.toggle("is-active", key === historyFilter);
    btn.setAttribute("aria-selected", key === historyFilter ? "true" : "false");
    if (key === "open") {
      btn.textContent = openVouchers > 0 ? `Offen (${openVouchers})` : "Offen";
    }
  });
}

// ── Kapsel-Kalender ──────────────────────────────────────────────────────────
// Month dot-grid above the Verlauf list: one cell per day, filled and tinted
// by tone on days a capsule was pulled. Makes the streak feel physical.
let _calMonthKey = null; // "YYYY-MM" currently displayed

function renderKapselKalender(allEntries) {
  const wrap = $("[data-ag-history-calendar]");
  if (!wrap) return;
  if (historyFilter !== "all") { wrap.hidden = true; return; }
  wrap.hidden = false;

  const tz = state.theme?.timezone || "UTC";
  const today = dateKeyInTimezone(tz);
  if (!_calMonthKey) _calMonthKey = today.slice(0, 7);
  const byDay = new Map(allEntries.map((e) => [e.day, e]));

  const [y, m] = _calMonthKey.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startCol = (first.getUTCDay() + 6) % 7; // Monday-first grid
  const monthLabel = new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const pulledInMonth = allEntries.filter((e) => e.day.startsWith(_calMonthKey)).length;

  wrap.innerHTML = "";
  const head = document.createElement("div");
  head.className = "ag-kalender-head";
  const prev = document.createElement("button");
  prev.type = "button"; prev.className = "ag-kalender-nav"; prev.textContent = "‹";
  prev.setAttribute("aria-label", "Vorheriger Monat");
  const label = document.createElement("span");
  label.className = "ag-kalender-label";
  label.textContent = pulledInMonth ? `${monthLabel} · ${pulledInMonth} Kapseln` : monthLabel;
  const next = document.createElement("button");
  next.type = "button"; next.className = "ag-kalender-nav"; next.textContent = "›";
  next.setAttribute("aria-label", "Nächster Monat");
  const step = (delta) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    _calMonthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    renderKapselKalender(allEntries);
  };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  head.appendChild(prev); head.appendChild(label); head.appendChild(next);
  wrap.appendChild(head);

  const grid = document.createElement("div");
  grid.className = "ag-kalender-grid";
  for (const wd of ["M", "D", "M", "D", "F", "S", "S"]) {
    const h = document.createElement("span");
    h.className = "ag-kalender-wd";
    h.textContent = wd;
    grid.appendChild(h);
  }
  for (let i = 0; i < startCol; i++) grid.appendChild(document.createElement("span"));
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${_calMonthKey}-${String(d).padStart(2, "0")}`;
    const entry = byDay.get(key);
    const cell = document.createElement("span");
    cell.className = "ag-kalender-day";
    cell.textContent = d;
    if (entry) {
      cell.classList.add("has-pull");
      cell.dataset.tone = entry.tone || "soft";
      cell.title = `${entry.title || "Kapsel"} (${entry.categoryLabel || ""})`;
    }
    if (key === today) cell.classList.add("is-today");
    if (key > today) cell.classList.add("is-future");
    grid.appendChild(cell);
  }
  wrap.appendChild(grid);
}

// A quiet keepsake line under the calendar: how many capsules have been
// opened, and since when. Deliberately phrased as a memory rather than a
// metric — no goals, no targets, nothing to keep up with. It looks back at
// what happened, it never asks for more.
function renderHistoryTally(allEntries) {
  const el = $("[data-ag-history-tally]");
  if (!el) return;
  if (historyFilter !== "all" || !allEntries.length) { el.hidden = true; return; }

  // Counted from real pulls only: one per day, no Streak-Retter placeholders.
  const real = realPulls(allEntries, getToken());
  if (!real.length) { el.hidden = true; return; }
  const total = real.length;
  const first = real.map((e) => e.day).sort()[0];
  let since = "";
  if (first) {
    try {
      since = new Intl.DateTimeFormat("de-CH", {
        month: "long", year: "numeric", timeZone: "UTC"
      }).format(new Date(first + "T12:00:00Z"));
    } catch (_e) { since = ""; }
  }
  el.hidden = false;
  el.textContent = total === 1
    ? "Eine Kapsel bisher geöffnet."
    : `${total} Kapseln geöffnet${since ? `, seit ${since}` : ""}.`;
}

// 15 rather than 60: a whole page of capsules is a lot of scrolling to reach
// anything below the history, and the album now sits under it.
const HISTORY_PAGE_SIZE = 15;
let historyShownCount = HISTORY_PAGE_SIZE;

// ── Album (Verlauf) ──────────────────────────────────────────────────────────
// Every photo this player has actually pulled, newest first. Deliberately not
// state.photos: that is the whole shared library, and showing an unpulled
// photo here would spoil a Foto-Drop that hasn't happened yet. The history is
// the only honest source — a photo is in the album because it was drawn.
export function pulledPhotos(entries) {
  const seen = new Set();
  const shots = [];
  for (const e of Array.isArray(entries) ? entries : []) {
    const p = e && e.photo;
    if (!p || !p.url || p.type === "video") continue;   // stills only
    if (seen.has(p.url)) continue;                       // same photo, two days
    seen.add(p.url);
    shots.push({ url: p.url, caption: (p.caption || "").trim(), alt: p.alt || "", day: e.day });
  }
  return shots;
}

export function renderPulledAlbum(entries) {
  const card = $("[data-ag-album-card]");
  const grid = $("[data-ag-album]");
  const note = $("[data-ag-album-note]");
  if (!card || !grid) return;

  const shots = pulledPhotos(entries);

  card.hidden = shots.length === 0;
  if (!shots.length) { grid.innerHTML = ""; return; }

  if (note) {
    note.textContent = shots.length === 1
      ? "Ein Bild, das die Maschine schon ausgespuckt hat."
      : `${shots.length} Bilder, die die Maschine schon ausgespuckt hat.`;
  }

  grid.innerHTML = "";
  for (const shot of shots) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ag-album-tile";
    btn.title = shot.caption || shot.alt || shot.day;
    btn.setAttribute("aria-label", shot.caption || shot.alt || `Foto vom ${shot.day}`);

    const img = document.createElement("img");
    img.src = shot.url;
    img.alt = shot.alt || shot.caption || "Foto von uns";
    img.loading = "lazy";
    img.decoding = "async";
    // A dead URL would otherwise leave a broken-image tile sitting in the grid.
    img.addEventListener("error", () => btn.remove(), { once: true });
    btn.appendChild(img);

    btn.addEventListener("click", () => {
      haptic(8);
      openLightbox(shot.url, shot.caption, false, shot.alt);
    });
    grid.appendChild(btn);
  }
}

// The trophy shelf: every passed quest as a small tile, newest first. The
// emoji comes from the quest's own label (Athen 🏛 shows 🏛) so the shelf
// reads like a row of little place-markers rather than twelve identical cups.
export function renderTrophyShelf(entries) {
  const card = $("[data-ag-trophy-card]");
  const shelf = $("[data-ag-trophies]");
  const note = $("[data-ag-trophy-note]");
  if (!card || !shelf) return;

  const passed = entries
    .filter((e) => e.bestanden)
    .sort((a, b) => ((b.bestandenAt || b.day) < (a.bestandenAt || a.day) ? -1 : 1));

  card.hidden = passed.length === 0;
  if (!passed.length) { shelf.innerHTML = ""; return; }

  if (note) {
    note.textContent = passed.length === 1
      ? "Eine bestandene Quest. Der Anfang einer Sammlung."
      : `${passed.length} bestandene Quests.`;
  }

  shelf.innerHTML = "";
  for (const entry of passed) {
    const tile = document.createElement("div");
    tile.className = "ag-trophy-tile";
    tile.title = entry.title || entry.categoryLabel || "Quest";

    const emoji = document.createElement("span");
    emoji.className = "ag-trophy-emoji";
    const pict = (entry.categoryLabel || "").match(/\p{Extended_Pictographic}/gu);
    emoji.textContent = pict ? pict[pict.length - 1] : "🏆";

    // With a proof photo the tile becomes the photo, the emoji shrinks to a
    // corner badge, and tapping opens the shot — the shelf turns into a
    // little album of proofs as they accumulate.
    if (entry.beweisUrl) {
      tile.classList.add("has-beweis");
      const shot = document.createElement("img");
      shot.className = "ag-trophy-shot";
      shot.src = safeUrl(entry.beweisUrl);
      shot.alt = "Beweisfoto";
      shot.loading = "lazy";
      shot.decoding = "async";
      shot.addEventListener("error", () => { shot.remove(); tile.classList.remove("has-beweis"); }, { once: true });
      tile.appendChild(shot);
      tile.addEventListener("click", () => openLightbox(entry.beweisUrl, entry.title || "Beweisfoto", false));
    }

    const label = document.createElement("span");
    label.className = "ag-trophy-title";
    label.textContent = entry.title || entry.categoryLabel || "Quest";

    const when = document.createElement("span");
    when.className = "ag-trophy-date";
    when.textContent = formatHistoryDate(entry.bestandenAt || entry.day);

    tile.appendChild(emoji);
    tile.appendChild(label);
    tile.appendChild(when);
    shelf.appendChild(tile);
  }
}

export function renderFerien() {
  const list = $("[data-ag-ferien-list]");
  const count = $("[data-ag-ferien-count]");
  if (!list) return;
  const vacations = readVacations();
  list.innerHTML = "";
  if (count) { count.hidden = !vacations.length; count.textContent = vacations.length ? `· ${vacations.length}` : ""; }
  for (const v of vacations) {
    const li = document.createElement("li");
    li.className = "ag-ferien-item";
    const label = document.createElement("span");
    label.textContent = v.from === v.to ? formatHistoryDate(v.from) : `${formatHistoryDate(v.from)} – ${formatHistoryDate(v.to)}`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "ag-ferien-remove";
    del.setAttribute("aria-label", "Ferien entfernen");
    del.textContent = "✕";
    del.addEventListener("click", () => { removeVacation(v.from, v.to); renderFerien(); renderStreak(); });
    li.appendChild(label);
    li.appendChild(del);
    list.appendChild(li);
  }
}

export function renderHistory() {
  renderTokenBank();
  const list = $("[data-ag-history]");
  const empty = $("[data-ag-history-empty]");
  const note = $("[data-ag-history-note]");
  list.innerHTML = "";

  const token = getToken();
  const today = dateKeyInTimezone(state.theme?.timezone || "UTC");
  const allEntries = readHistory()
    .filter((e) => e.token === token && e.day <= today)
    .slice()
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

  renderKapselKalender(allEntries);
  renderHistoryTally(allEntries);
  renderFerien();
  renderHugHearts();
  renderTrophyShelf(allEntries);
  renderPulledAlbum(allEntries);

  // Open (unredeemed) voucher count — used for the badge on the "Offen" chip.
  const openVouchers = allEntries.filter((e) => isVoucherEntry(e) && !e.used).length;
  updateVoucherFilterUi(openVouchers);

  const entries = allEntries.filter((e) => {
    if (historyFilter === "vouchers") return isVoucherEntry(e);
    if (historyFilter === "open") return isVoucherEntry(e) && !e.used;
    return true;
  });

  if (historyFilter === "open") {
    note.textContent = openVouchers
      ? `Du hast ${openVouchers} offene${openVouchers === 1 ? "n" : ""} Gutschein${openVouchers === 1 ? "" : "e"} zum Einlösen 🎟️`
      : "Alle Gutscheine sind eingelöst. 💛";
  } else if (historyFilter === "vouchers") {
    note.textContent = "Alle deine Gutscheine — eingelöst und offen.";
  } else {
    note.textContent = "Tatsächlich geöffnete Kapseln auf diesem Gerät, neueste zuerst.";
  }

  const moreBtn = $("[data-ag-history-more]");

  if (!entries.length) {
    empty.hidden = false;
    empty.textContent = historyFilter === "all"
      ? "Noch keine Kapseln auf diesem Gerät bzw. Browser geöffnet. Zieh heute eine — dann erscheint sie hier."
      : (historyFilter === "open"
          ? "Keine offenen Gutscheine — alles eingelöst. 💛"
          : "Noch keine Gutscheine gezogen.");
    if (moreBtn) moreBtn.hidden = true;
    return;
  }
  empty.hidden = true;

  // Render one page at a time — the full list re-renders on every tab visit,
  // and at a-year-plus of daily entries building every card eagerly makes the
  // tab switch visibly sluggish on a phone.
  const visible = entries.slice(0, historyShownCount);
  for (const entry of visible) {
    list.appendChild(renderHistoryItemEl(entry));
  }

  if (moreBtn) {
    const remaining = entries.length - visible.length;
    moreBtn.hidden = remaining <= 0;
    if (remaining > 0) {
      moreBtn.textContent = `Mehr anzeigen (${remaining} weitere)`;
      moreBtn.onclick = () => {
        historyShownCount += HISTORY_PAGE_SIZE;
        renderHistory();
      };
    }
  }
}

// The Lieblinge are a hike: every favourite a stop on a trail up through
// the ridges, the newest nearest the summit. A tap on a stop opens the full
// card right there on the trail (the path below makes room); another tap
// folds it. The star on the open card works as everywhere.
let _wwOpen = "";
export function renderLieblinge() {
  const list = $("[data-ag-lieblinge]");
  const empty = $("[data-ag-lieblinge-empty]");
  const note = $("[data-ag-lieblinge-note]");
  list.innerHTML = "";
  list.style.height = "";

  const favs = readFavorites();
  note.textContent = "Dein Wanderweg — jeder Liebling eine Etappe, der neueste ganz oben am Gipfel.";

  if (!favs.length) {
    empty.hidden = false;
    empty.textContent = "Noch keine Lieblinge gespeichert. Tippe auf ☆ nach dem Ziehen einer Kapsel — oder kneif die Karte zusammen.";
    return;
  }
  empty.hidden = true;

  const key = (e) => `${e.day}|${e.token}`;
  const expanded = favs.findIndex((e) => key(e) === _wwOpen);
  renderWanderweg(list, favs, {
    expanded,
    renderCard: (entry) => {
      const ul = document.createElement("ul");
      ul.className = "ag-history";
      ul.appendChild(renderHistoryItemEl(entry));
      return ul;
    },
    onOpen: (entry, el) => {
      _wwOpen = key(entry) === _wwOpen ? "" : key(entry);
      try { haptic(6); } catch (_e) {}
      renderLieblinge();
      if (_wwOpen) {
        const opened = list.querySelector(`[data-ag-ww-stop="${favs.indexOf(entry)}"]`);
        if (opened && opened.scrollIntoView) opened.scrollIntoView({ block: "start", behavior: "smooth" });
      }
      void el;
    }
  });
  const update = bindWanderwegScroll(() => $("[data-ag-lieblinge]"));
  if (update) update();
  requestAnimationFrame(() => { const r = list.getBoundingClientRect(); placeHiker(list, climbProgress(r.top, r.height, window.innerHeight)); });
}

// ── Odds ──────────────────────────────────────────────────────────────────────

export function renderOdds() {
  const oddsList = $("[data-ag-odds]");
  oddsList.innerHTML = "";
  const streak = computeStreak();
  const cats = boostedCategories(streak);
  const total = cats.reduce((sum, cat) => sum + cat.weight, 0);
  for (const cat of cats) {
    const li = document.createElement("li");
    li.textContent = `${cat.label}: ${(cat.weight / total * 100).toFixed(1)} %`;
    oddsList.appendChild(li);
  }
  if (streak >= 5) {
    const info = streakInfo(streak);
    const li = document.createElement("li");
    li.textContent = `${info.emoji} Streak-Bonus aktiv (${streak} ${streak === 1 ? "Tag" : "Tage"} am Stück)`;
    li.style.fontWeight = "800";
    oddsList.appendChild(li);
  }
}

// ── Wunschkapsel ──────────────────────────────────────────────────────────────

import { readWish } from "./storage.js";
import { currentWeekKey } from "./utils.js";

function wishMetaText(remoteStatus) {
  const baseline = "Die Maschine hat es notiert. Ob etwas passiert, bleibt offen.";
  if (remoteStatus === "sent") {
    return "Die Maschine hat es notiert und an Fionn weitergeleitet.";
  }
  if (remoteStatus === "pending") {
    return "Die Maschine hat es notiert. Sie versucht, es weiterzuleiten…";
  }
  if (remoteStatus === "failed") {
    return "Die Maschine hat es notiert. Die Weiterleitung hat nicht geklappt – beim nächsten Öffnen wird es erneut versucht.";
  }
  return baseline;
}

// How many Flaschenposten are still sealed, under the Wunschkapsel.
export function renderFlaschenpost() {
  const el = $("[data-ag-post-count]");
  if (!el) return;
  const open = readFlaschenpost().filter((p) => !p.deliveredDay).length;
  el.hidden = !open;
  el.textContent = open === 1 ? "🍾 Eine Flaschenpost ist unterwegs." : `🍾 ${open} Flaschenposten sind unterwegs.`;
}

export function renderWunschkapsel() {
  renderFlaschenpost();
  const idle = $("[data-ag-wish-idle]");
  const form = $("[data-ag-wish-form]");
  const done = $("[data-ag-wish-done]");
  if (!idle || !form || !done) return;
  const wish = readWish();
  const wishThisWeek = wish && wish.week === currentWeekKey(state.theme?.timezone);
  if (wishThisWeek) {
    idle.hidden = true;
    form.hidden = true;
    done.hidden = false;
    $("[data-ag-wish-done-title]").textContent = "✨ Wunsch eingereicht";
    $("[data-ag-wish-done-note]").textContent = `„${wish.text}"`;
    const reply = latestWishReply();
    const replied = reply && Math.abs(Date.parse(reply.timestamp) - Number(wish.submittedAt || 0)) < 120000 && WISH_REPLY_LABELS[reply.status];
    $("[data-ag-wish-done-meta]").textContent = replied
      ? `Fionn sagt: ${WISH_REPLY_LABELS[reply.status]}`
      : wishMetaText(wish.remoteStatus);
  } else {
    idle.hidden = false;
    form.hidden = true;
    done.hidden = true;
  }
}

// ── hydrateCopy ───────────────────────────────────────────────────────────────

export function hydrateCopy() {
  const name = displayNameFromToken();
  const recipientName = state.theme.brand.fromName;
  const elTitle = $("[data-ag-main-title]"); if (elTitle) elTitle.textContent = state.theme.brand.titleTemplate.replace("{name}", name);
  const elKicker = $("[data-ag-kicker]"); if (elKicker) elKicker.textContent = `${state.theme.brand.kicker}\u2009·\u2009${state.photos.length} Erinnerungen`;
  const elIntro = $("[data-ag-intro]"); if (elIntro) elIntro.textContent = state.theme.brand.intro;
  const elBtn = $("[data-ag-button-text]"); if (elBtn) elBtn.textContent = state.theme.brand.buttonIdle;
  const elRulesTitle = $("[data-ag-rules-title]"); if (elRulesTitle) elRulesTitle.textContent = state.theme.brand.rulesTitle;
  const elRulesText = $("[data-ag-rules-text]"); if (elRulesText) elRulesText.textContent = state.theme.brand.rulesText;
  const elSend = $("[data-ag-send]"); if (elSend) elSend.textContent = `An ${recipientName} schicken`;
  const elPill = $("[data-ag-today-pill]"); if (elPill) elPill.textContent = formatToday();
  const elHint = $("[data-ag-draw-hint]");
  if (elHint) {
    const pulls = readHistory().filter((e) => e.token === getToken()).length;
    const hint = letterHintDue(pulls);
    elHint.textContent = hint ? LETTER_HINT : "Eine Kapsel\u2009·\u2009ein Tag\u2009·\u2009ein Souvenir.";
    elHint.classList.toggle("is-secret", hint);
  }

  const chips = $("[data-ag-chips]");
  if (chips) chips.innerHTML = "";
  // The Kurs chip comes back after the loop, once a course has been seen.
  queueMicrotask(ensureKursChip);
  const chipList = (Array.isArray(state.theme.stickers) && state.theme.stickers.length)
    ? state.theme.stickers
    : defaultChips();

  for (const chip of chips ? chipList : []) {
    const li = document.createElement("li");
    li.textContent = chip;

    if (chip.toLowerCase().includes("bärlauch") || chip.toLowerCase().includes("barlauch")) {
      li.id = "ag-btn-baerlauch";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Bärlauch öffnen");
      li.classList.add("ag-chip-clickable");
      // March–May the chip glows: the real forest is in season, and so is
      // the weekly token for clearing level 5.
      if (isBaerlauchSaison()) {
        li.classList.add("ag-chip-saison");
        li.title = "Bärlauch-Saison — Level 5 schaffen, 🌿 kassieren";
      }
    }

    if (chip.toLowerCase().includes("gespräch") || chip.toLowerCase().includes("gesprach")) {
      li.id = "ag-btn-gesprach";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Gespräch öffnen");
      li.classList.add("ag-chip-clickable");
    }

    if (chip.toLowerCase().includes("rave")) {
      li.id = "ag-btn-rave";
      li.tabIndex = 0;
      li.setAttribute("role", "link");
      li.setAttribute("aria-label", "Rave Board öffnen");
      li.classList.add("ag-chip-clickable");
    }

    if (chip.toLowerCase() === "quest") {
      li.id = "ag-btn-quest";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Quest öffnen");
      li.classList.add("ag-chip-clickable");
      if (state.quest?.enabled && isQuestAvailable()) {
        const qs = readQuestState();
        if (!qs.solved) li.classList.add("ag-chip-quest-active");
      }
    }

    if (chip.toLowerCase().includes("glossar")) {
      li.id = "ag-btn-glossary";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Glossar öffnen");
      li.classList.add("ag-chip-clickable");
    }

    if (chip.toLowerCase().includes("skincare") || chip.toLowerCase().includes("pflege")) {
      // Only clickable when there is a routine to show; otherwise it stays a
      // plain sticker rather than a chip that opens an empty panel.
      if (state.skincare) {
        li.id = "ag-btn-skincare";
        li.tabIndex = 0;
        li.setAttribute("role", "button");
        li.setAttribute("aria-label", "Skincare-Routine öffnen");
        li.classList.add("ag-chip-clickable");
      }
    }

    for (const [word, id] of [["zukunft", "ag-btn-zukunft"], ["challenge", "ag-btn-challenge"]]) {
      if (chip.toLowerCase().includes(word)) {
        li.id = id;
        li.tabIndex = 0;
        li.setAttribute("role", "button");
        li.classList.add("ag-chip-clickable");
      }
    }

    if (chip.toLowerCase().includes("kalender")) {
      li.id = "ag-btn-kalender";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Kalender öffnen");
      li.classList.add("ag-chip-clickable");
    }

    if (chip.toLowerCase().includes("stimmung")) {
      li.id = "ag-btn-stimmung";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Farbe des Tages wählen");
      li.classList.add("ag-chip-clickable");
      const savedHex = readStimmung();
      if (savedHex) {
        li.classList.add("ag-chip-stimmung-set");
        li.style.setProperty("--chip-dot-color", savedHex);
      }
    }

    chips.appendChild(li);
  }

  renderEmojiOrbit();
  renderStreak();
}
