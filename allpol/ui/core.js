// Client runtime shared by every screen: the session (world, game), viewer preferences, the art kit with the
// viewer's Faces mode injected, a seeded RNG for presentation-only variety, date/time labels, and Who helpers.
// Presentation never moves a number: everything numeric comes from the engine's views.
import * as A from '../art/index.js';
import { staged } from './kit/stage.js';
import { whoOf, weekStart, isoLongDate, ministersNow, mainPortfolio, clipRole } from './bridge.js';

// ------------------------------------------------------------------------------------------------ preferences
// Per-viewer conveniences only (ARCH D25): motion, light, GM mode, collapsed categories. Every access wrapped.
const PREF_KEY = 'allpol.ui.prefs';
// light: 'follow' (the default: Daylight or Lamplight as the story clock says, style bible 2, section 3), 'day' (always
// Daylight) or 'lamp' (always Lamplight).
const DEFAULT_PREFS = { motion: 'system', light: 'follow', gm: 'auto', gmChosen: false, collapsed: {}, lastSlot: null, seenIntro: false, look: 3 };
const LIGHTS = ['follow', 'day', 'lamp'];
/**
 * The old preference, "theme", becomes "light" once: 'night' was only ever a choice, so it stays Lamplight. 'poster'
 * was written into every browser with the first preference of any kind, so it says nothing about what the player
 * wants: those players follow the day, and Always daylight is one press away in Settings.
 */
function migrate(p) {
  if (p.look !== 3) { if (p.look === 2 && p.theme === 'night') p.light = 'lamp'; else p.light = 'follow'; p.look = 3; }
  if (!LIGHTS.includes(p.light)) p.light = 'follow';
  delete p.theme; delete p.faces;
  return p;
}
function readPrefs() {
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(PREF_KEY) || 'null');
    const p = migrate({ ...DEFAULT_PREFS, ...(stored && typeof stored === 'object' ? { look: 0, ...stored } : {}) });
    if (!p.gmChosen) p.gm = 'auto'; // online by default; desk only when the player chose it
    return p;
  } catch { return { ...DEFAULT_PREFS }; }
}
export const prefs = readPrefs();
export function setPref(k, v) {
  prefs[k] = v;
  if (k === 'gm') prefs.gmChosen = true;
  try { globalThis.localStorage?.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* private mode: keep in memory */ }
  applyPrefs();
}
/** Engraved brass is an enhancement; the flat plate is the design. The lighting filter is switched on only where an
 *  SVG lighting filter can be applied to HTML, the page carries it, the engine is not iOS WebKit (where it was never
 *  run, and filters are drawn on the processor), and the device scale is 2 to 3: looked at in Chromium, the recess
 *  eats 14px letters at scale 1 and 1.5 and reads as cut metal at 2 and 3. */
export function canEngrave() {
  try {
    const dpr = globalThis.devicePixelRatio || 1;
    return typeof globalThis.SVGFESpecularLightingElement === 'function' && !!document.getElementById('engrave')
      && CSS.supports('filter', 'url(#engrave)') && !CSS.supports('-webkit-touch-callout', 'none') && dpr >= 2 && dpr <= 3;
  } catch { return false; }
}
// ------------------------------------------------------------------------------------------------ the light
// The look is Daylight (data-look "poster") or Lamplight ("night"). It is set here and nowhere else: from the
// preference, and, when the player follows the day, from the phase the director last brought (ui/kit/director.js),
// which it brings only on a change of scene.
let phase = 'morning';
const onLook = new Set();
/** The look for a light preference and a phase of the story clock. */
export const lookFor = (light = prefs.light, at = phase) => (light === 'lamp' ? 'night' : light === 'day' ? 'poster' : at === 'dusk' || at === 'night' ? 'night' : 'poster');
/** True while the page is in Lamplight. */
export const byLamp = () => lookFor() === 'night';
function applyLook() {
  const root = document.documentElement;
  const look = lookFor(), was = root.dataset.look;
  root.dataset.theme = look === 'night' ? 'night' : 'day'; // art.css: 'day' = paper tokens for ART's inserts
  root.dataset.look = look;
  if (was && was !== look) for (const fn of onLook) { try { fn(look, was); } catch { /* the page goes on */ } }
  return look;
}
/** The director brings the phase of a new scene; the look follows it unless the player holds the light. */
export function setPhase(at) { phase = at || 'morning'; return applyLook(); }
/** fn(look, was) is told each time the look flips. */
export const whenLook = (fn) => { onLook.add(fn); return () => onLook.delete(fn); };

export function applyPrefs() {
  const root = document.documentElement;
  applyLook();
  root.classList.toggle('can-engrave', canEngrave());
  A.setMotion(prefs.motion === 'reduce' ? 'reduce' : prefs.motion === 'full' ? 'full' : 'system');
  root.classList.toggle('is-reduced', A.reduced());
}

// ------------------------------------------------------------------------------------------------ the session
export const S = {
  world: null, game: null, route: { name: 'title', args: [] }, creation: null, zero: null, busy: false,
  toasts: [], url: new URLSearchParams(globalThis.location?.search || ''), version: 0,
};
export const g = () => S.game;
export const st = () => S.game?.state;
export const W = () => S.world;
/** Bump after any change so memoized forum builds refresh. */
export function touch() { S.version++; }

// ------------------------------------------------------------------------------------------------ art with the viewer's Faces mode
const mode = () => 'caricature';
const m = (o) => ({ mode: mode(), ...(o || {}) });
export const art = {
  ...A,
  face: (w, o) => A.face(fixWho(w), m(o)),
  faceStack: (l, o) => A.faceStack((l || []).map(fixWho), m(o)),
  frontPage: (fp, o) => A.frontPage(fixDeep(fp), m(o)),
  articlePage: (a, o) => A.articlePage(fixDeep(a), m(o)),
  column: (c, o) => A.column(c, m(o)),
  newspaperIssue: (i, o) => A.newspaperIssue(fixDeep(i), m(o)),
  newsstand: (p, o) => A.newsstand(p, m(o)),
  tvCard: (t, o) => A.tvCard(fixDeep(t), m(o)),
  newscast: (b, o) => A.newscast(fixDeep(b), m({ ...(o || {}), faces: Object.fromEntries(Object.entries(o?.faces || {}).map(([k, w]) => [k, fixWho(w)])) })),
  radioCard: (r, o) => A.radioCard(r, m(o)),
  gossipColumn: (x, o) => A.gossipColumn(x, m(o)),
  boardIndex: (c, o) => A.boardIndex(c, m(o)),
  threadList: (v, o) => A.threadList(v, m(o)),
  thread: (t, o) => A.thread(fixDeep(t), m(o)),
  post: (p, o) => A.post(fixDeep(p), m(o)),
  authorCard: (w, o) => A.authorCard(fixWho(w), m(o)),
  whoAround: (l, o) => A.whoAround((l || []).map(fixWho), m(o)),
  activityFeed: (l, o) => A.activityFeed(l, m(o)),
  notifications: (l, o) => A.notifications(l, m(o)),
  conversation: (c, o) => A.conversation(fixDeep(c), m(o)),
  chatMessage: (p, o) => A.chatMessage(p, m(o)),
  pmList: (l, o) => A.pmList(l, m(o)),
  personCard: (w, o) => A.personCard(fixWho(w), m(o)),
  channelChrome: (c, o) => A.channelChrome(c, m(o)),
  forumHeader: (h, o) => A.forumHeader(h, m(o)),
  composer: (c, o) => A.composer(c, m(o)),
  envelope: (s, o) => A.envelope(s, m(o)),
};
export const esc = A.esc;
export const PARTY = A.PARTY;

// ------------------------------------------------------------------------------------------------ presentation RNG
export function hash(str) {
  let h = 2166136261 >>> 0;
  for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
export function rng(...seed) {
  let a = hash(seed.join('|')) || 1;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (arr) => (arr && arr.length ? arr[Math.floor(next() * arr.length)] : undefined),
    chance: (p) => next() < p, shuffle: (arr) => { const a2 = [...arr]; for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; },
  };
}

// ------------------------------------------------------------------------------------------------ dates
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toDate = (iso) => new Date(`${iso}T12:00:00Z`);
export function addDays(iso, n) { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const DAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
/** A day offset from Monday: numbers pass through; 'Tue' and the like map; anything else is Wednesday. */
export const dayIndex = (d) => (typeof d === 'number' && Number.isFinite(d) ? d : DAY_INDEX[String(d || '').slice(0, 3)] ?? 2);
export const isoOf = (week, day = 0) => addDays(weekStart(Math.max(1, week)), dayIndex(day));
/** "Tue 9 Oct, 14:05" for a week and a day offset (0 = Monday). */
export function at(week, day = 0, time = null) {
  const d = toDate(isoOf(week, day));
  return `${DOWS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}${time ? ', ' + time : ''}`;
}
/** A week named inside a sentence: "in the week of 12 November 1979". */
export function inWeekOf(week) { return String(weekOfLabel(week)).replace(/^Week of /, 'in the week of '); }
/** The turn's dates for labels: '4–17 June 1979' in a two-week turn (this week and the next), else the week. */
export function turnOfLabel(week) {
  // the weeks the turn really covers: in the wrap, the weeks that ran; while open, two only when the turn runs on
  const s = st();
  let from = week, to = week;
  const tw = s?.lastWrap?.turnWeeks;
  if (s?.phase === 'wrap' && week === s.week) { if (Array.isArray(tw) && tw.length === 2 && tw[1] === week) from = tw[0]; }
  else if ((s?.settings?.turnWeeks ?? 2) >= 2) { let on = true; try { if (s?.phase === 'open' && week === s.week && S.game?.runsOn) on = !!S.game.runsOn(); } catch { /* keep two */ } if (on) to = week + 1; }
  const a = toDate(isoOf(from, 0)), b = toDate(isoOf(to, 6));
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const sameM = a.getUTCMonth() === b.getUTCMonth(), sameY = a.getUTCFullYear() === b.getUTCFullYear();
  return `${a.getUTCDate()}${sameM && sameY ? '' : ` ${M[a.getUTCMonth()]}`}${sameY ? '' : ` ${a.getUTCFullYear()}`}–${b.getUTCDate()} ${M[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}
export function weekOfLabel(week) {
  const d = toDate(isoOf(week, 0));
  return `Week of ${d.getUTCDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export const longIso = (iso) => { try { return isoLongDate(iso); } catch { return iso; } };
export const clock = (r) => `${String(r.int(8, 22)).padStart(2, '0')}:${String(r.int(0, 11) * 5).padStart(2, '0')}`;

// ------------------------------------------------------------------------------------------------ people
/** Who for any id, corrected where the engine's label is thin (ministers' titles). */
export function who(id, opts) {
  const s = st(), w = W();
  if (!id || !s || !w) return null;
  let x = null;
  try { x = whoOf(s, w, id, opts); } catch { x = null; }
  if (!x) return null;
  return fixWho(x);
}
export function fixWho(x) {
  if (!x || typeof x !== 'object') return x;
  const w = W();
  if (w && x.kind === 'real') {
    const min = (S.game?.state ? ministersNow(S.game.state, w) : w.ministry || []).find((mm) => mm.npcId === x.id);
    if (min && (!x.role || x.role === 'Minister')) x = { ...x, role: shortTitle(min) };
    const off = w.houseOfficers || {};
    if (off.speaker === x.id) x = { ...x, role: 'Speaker of the House' };
  }
  return x;
}
/** Walks a view model and fixes every real person's Who in it (front pages, issues, threads, conversations). */
export function fixDeep(v, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 7) return v;
  if (Array.isArray(v)) return v.map((x) => fixDeep(x, depth + 1));
  let out = v;
  if (v.kind === 'real' && v.id && v.name) out = fixWho(v);
  let copy = null;
  for (const [k, x] of Object.entries(out)) {
    if (x && typeof x === 'object') { const y = fixDeep(x, depth + 1); if (y !== x) { copy ||= { ...out }; copy[k] = y; } }
  }
  return copy || out;
}
function shortTitle(min) {
  const ps = min.portfolios || [min.title];
  return clipRole(mainPortfolio(ps) || min.title || 'Minister');
}
/** A Who for a person who exists only in the client's chatter (callers, generic reporters). Fictional, seeded. */
export function extra(id, name, role = '', o = {}) { return { id, name, kind: 'generated', party: o.party || null, role, gender: o.gender || '?', born: o.born || null, real: false, look: null }; }
export const me = () => who(st()?.player?.id);
export const ptag = (p) => (p && PARTY[p] ? PARTY[p].tag : '');
export const partyName = (p) => (p && PARTY[p] ? PARTY[p].name : p || '');

// ------------------------------------------------------------------------------------------------ small DOM helpers
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
// Toasts are telegram strips in one lane directly under the header: one on screen at a time, the rest queued. A
// new one waits until the strip on screen has had a moment to be read, then takes its place; a route change clears
// whatever was left from the page before (strips born with that same click are kept).
const TOAST = { queue: [], el: null, at: 0, timer: null, MIN: 1200 };
function toastLane() {
  const box = document.getElementById('ui-toasts');
  if (!box) return null;
  // the slip is laid on the edge of the rail, wherever the page is scrolled; it hangs over the Wire. Where the strip
  // of keys comes straight after the plate (a phone, with nothing on the Wire) it lies up on the plate, off the keys
  const bar = document.querySelector('.pr-plate, .st-rail');
  const under = bar ? Math.round(bar.getBoundingClientRect().bottom) : 0;
  const keys = document.querySelector('.pr-strip')?.getBoundingClientRect();
  const up = !!keys?.height && keys.top - under < 20;
  box.classList.toggle('is-up', up);
  box.style.setProperty('--toast-top', `${Math.max(8, under + (up ? 6 : -3))}px`);
  return box;
}
function toastOut(el, fast) {
  if (!el || el.dataset.out) return;
  el.dataset.out = '1';
  el.classList.add('is-out');
  setTimeout(() => el.remove(), fast ? 0 : 200);
}
function toastNext() {
  clearTimeout(TOAST.timer); TOAST.timer = null;
  const box = toastLane();
  if (!box) { TOAST.queue = []; return; }
  if (TOAST.el && !TOAST.el.isConnected) TOAST.el = null;
  if (!TOAST.queue.length) return;
  // a sunburst has the page: the strip waits until it has gone, so one event is never announced twice at once
  // and while a staged sequence holds the stage (the swearing-in, the wait after End the turn) every slip waits
  if (staged() || document.querySelector('.ui-burst:not(.is-out)')) { TOAST.timer = setTimeout(toastNext, 250); return; }
  const wait = TOAST.el ? TOAST.MIN - (Date.now() - TOAST.at) : 0;
  if (wait > 0) { TOAST.timer = setTimeout(toastNext, wait); return; }
  if (TOAST.el) toastOut(TOAST.el, true);
  const t = TOAST.queue.shift();
  const el = document.createElement('div');
  el.className = `ui-toast ui-toast--${t.kind}`;
  el.setAttribute('role', 'status');
  el.dataset.born = String(t.born);
  el.innerHTML = `<div class="ui-toast-text">${t.html}</div><button type="button" class="ui-toast-x" aria-label="Dismiss">×</button>`;
  el.querySelector('.ui-toast-x').addEventListener('click', (e) => { e.stopPropagation(); toastOut(el); if (TOAST.el === el) { TOAST.el = null; toastNext(); } });
  box.appendChild(el);
  TOAST.el = el; TOAST.at = Date.now();
  setTimeout(() => { toastOut(el); if (TOAST.el === el) { TOAST.el = null; toastNext(); } }, t.ms);
  if (TOAST.queue.length) TOAST.timer = setTimeout(toastNext, TOAST.MIN);
}
export function toast(html, { kind = 'info', ms = 4200 } = {}) {
  if (!document.getElementById('ui-toasts')) return;
  TOAST.queue.push({ html, kind, ms, born: Date.now(), kept: staged() });
  if (TOAST.queue.length > 4) TOAST.queue.splice(0, TOAST.queue.length - 4); // a backlog is never read: keep the latest
  toastNext();
}
/** A route change: slips left over from the page before are cleared; ones born in the last moment (the click that
 *  navigated) stay, and so do the ones that have been waiting for a staged sequence to end. */
export function clearToasts() {
  const cut = Date.now() - 800;
  TOAST.queue = TOAST.queue.filter((t) => t.kept || t.born >= cut);
  const box = document.getElementById('ui-toasts');
  for (const el of [...(box?.children || [])]) if (+el.dataset.born < cut) { toastOut(el, true); if (TOAST.el === el) TOAST.el = null; }
  toastNext();
}
export const n1 = (x) => (x == null || Number.isNaN(+x) ? '—' : (Math.round(+x * 10) / 10).toString());
export const plural = (n, s, p = s + 's') => `${n} ${n === 1 ? s : p}`;
export const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
/** The GM mode for a new or loaded game: ?gm=mock (tests) or ?gm=desk override the viewer's preference. */
// ?gm=mock|desk|remote overrides the player's choice; ?gm=auto (or no ?gm) follows it: online unless they chose the desk.
export const gmMode = () => { const q = S.url.get('gm'); return q === 'mock' ? 'mock' : q === 'desk' ? 'desk' : q === 'remote' ? 'remote' : prefs.gm === 'desk' ? 'desk' : 'auto'; };

// ------------------------------------------------------------------------------------------------ the game master's server
// GET /allpol/api/v1/health on load (before a game exists), so the title screen can say whether the AI is in.
export const API_BASE = new URL('../api/v1', import.meta.url).pathname;
export async function checkServer() {
  try {
    const r = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
    let j = null;
    try { j = await r.json(); } catch { j = null; }
    S.server = { checked: true, ok: !!(r.ok && j?.ok), status: r.status };
  } catch { S.server = { checked: true, ok: false, status: 0 }; }
  return S.server;
}
/** The header pill and settings label for the game master's state. */
export function gmLabel(gs) {
  if (!gs || gs.want === 'desk') return { short: 'Desk', long: 'Desk mode', online: false };
  if (gs.want === 'mock') return { short: 'Desk', long: 'Desk mode (practice)', online: false };
  if (gs.mode === 'desk') return { short: 'Desk', long: 'Desk mode · the AI is not available', online: false };
  const ink = gs.ink && gs.ink.cap ? Math.max(0, Math.min(100, Math.round((gs.ink.centsLeft / gs.ink.cap) * 100))) : null;
  if (gs.blocked === 'budget_exhausted') return { short: 'Desk', long: "Desk mode · today's GM ink is used up", online: false };
  return { short: 'AI GM', long: `AI game master${ink != null ? ` · ink ${ink}%` : ''}`, online: true };
}
/** A phone slip's sender as a Who (the engine stores an id or a Who) and a one-line subject. */
export function slipFrom(x) { const f = x?.from; return !f ? null : typeof f === 'string' ? who(f) : f.id && !f.name ? who(f.id) : f; }
export function slipSubject(x) { const t = x?.subject || String(x?.text || '').split(/(?<=[.!?])\s+/)[0] || 'please call'; return t.length > 90 ? t.slice(0, 88) + '…' : t; }
/** "Ann Smith has news from the riding executive" or "Wendy Anderson: Your legislative assistant". */
export function slipLine(x) { const f = slipFrom(x); const sub = slipSubject(x); return /^[a-z]/.test(sub) ? `${f?.name || 'Someone'} ${sub}` : `${f?.name || 'A message'}: ${sub}`; }
/** A slip's words: the subject as a heading line only when the message does not already say it. */
export function slipBody(x) { const sub = String(x?.subject || '').trim(), t = String(x?.text || '').trim(); if (!t) return sub; if (!sub || t.toLowerCase().includes(sub.toLowerCase().replace(/[.:]$/, '')) || /^[a-z]/.test(sub)) return t; return `${sub.replace(/[.:]$/, '')}: ${t}`; }
/** Slip options as {id, label} whether the engine stored ids or objects. */
export function slipOptions(x) { return (x?.options || []).map((o) => (typeof o === 'string' ? { id: o, label: o.replace(/^R-/, '') } : o)); }
