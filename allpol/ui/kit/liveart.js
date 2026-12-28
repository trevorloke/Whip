// Live art on the client (style bible, "Live art on the server"). It is OFF in the realism direction (style bible 2,
// section 6.2: no picture is made during play): while LIVE_ART is false liveArt() answers null and asks for nothing,
// the plate resolver is not installed, and the page does not load this file. What follows is how it worked, kept for
// the day the owner turns it back on. A picture slot asked with live: {kind, slots}
// shows its committed plate or drawn cut at once. The first time this session that slot is drawn, and only while
// the game master holds a session token (desk mode never asks), one background POST goes to the art route; at
// most 8 slots are asked per session. On 'ready' the url is kept in memory: the next render uses it, and a slot
// still on screen fades it in over the fallback. 'pending', 'drawn', an error or no network change nothing. No
// spinner, no status line, no polling, and nothing on the page ever says a picture was asked for.
import { setLiveResolver, LIVE_ART } from '../../art/index.js';

export const MAX_ASKS = 8;
const LIVE_URL = /^\/allpol\/api\/v1\/art\/[0-9a-f]{32}$/;
const known = new Map(); // slot key → url, or null while asked / not available
let getToken = () => null;
let doFetch = (u, o) => fetch(u, o);
let base = '/allpol/api/v1';

/** The client's key for a slot: the kind and its words, in a stable order. */
export const slotKey = (kind, slots) => `${kind}|${Object.keys(slots || {}).sort().map((k) => `${k}=${slots[k]}`).join('|')}`;

function fadeIn(k, url) {
  if (typeof document === 'undefined') return;
  for (const fig of document.querySelectorAll('figure.pl[data-live]')) {
    if (fig.getAttribute('data-live') !== k || fig.querySelector(`img.pl-img[src="${url}"]`)) continue;
    const img = document.createElement('img');
    img.className = 'pl-img';
    img.alt = fig.querySelector('img.pl-img')?.alt || '';
    img.decoding = 'async';
    img.src = url;
    fig.appendChild(img);
  }
}

async function ask(k, kind, slots, token) {
  try {
    const r = await doFetch(`${base}/art`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ kind, slots }) });
    if (!r || !r.ok) return;
    const j = await r.json();
    if (j && j.status === 'ready' && typeof j.url === 'string' && LIVE_URL.test(j.url)) {
      known.set(k, j.url);
      fadeIn(k, j.url);
    }
  } catch { /* silent: the slot keeps its picture */ }
}

/**
 * liveArt(kind, slots) → the url of a live picture already known this session, or null. Asks the server in the
 * background the first time a slot is seen (with a session token, up to MAX_ASKS slots a session).
 */
export function liveArt(kind, slots) {
  if (!LIVE_ART || typeof kind !== 'string' || !slots || typeof slots !== 'object') return null;
  const k = slotKey(kind, slots);
  if (known.has(k)) return known.get(k);
  let token = null;
  try { token = getToken(); } catch { token = null; }
  if (!token || known.size >= MAX_ASKS) return null;
  known.set(k, null);
  ask(k, kind, slots, token);
  return null;
}

/** Wire live art to the game: getToken() → the GM session token or null. Installs the plate resolver. */
export function configureLiveArt({ getToken: gt, fetchImpl, baseUrl } = {}) {
  if (typeof gt === 'function') getToken = gt;
  if (typeof fetchImpl === 'function') doFetch = fetchImpl;
  if (typeof baseUrl === 'string') base = baseUrl.replace(/\/+$/, '');
  if (LIVE_ART) setLiveResolver((kind, slots) => ({ key: slotKey(kind, slots), url: liveArt(kind, slots) }));
}

/** A live picture whose GET failed: its slot keeps its fallback for the rest of the session and is not asked again. */
export function forgetLive(url) { if (!url) return; for (const [k, v] of known) if (v === url) known.set(k, null); }

/** Forget everything asked (tests only). */
export function resetLiveArt() { known.clear(); }
