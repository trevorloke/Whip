// The photographs of the invented members on the whip's card and in the bells. The desk (batch S1) keeps the table of
// who has which print, in ui/desk/faces.js; this is the smallest one that works until both are on one branch, with the
// same three functions, so that ui/screens/count.js changes one import and nothing else.
// Every name here is an invented person. A real person never stands in it, and a name that is not here has no print.
/** name → the id of a print in assets/portraits. */
export const FACES = Object.freeze({
  'Albert Paquette': 'player-m60-06', 'Laurent Roy': 'player-m50-03', 'Donna Armstrong': 'player-w40-02', 'Ross Henderson': 'player-m50-01', 'Rick Smith': 'player-m30-06',
  'James Truax': 'player-m40-01', 'Cecil Olson': 'player-m60-01', 'Kenneth Van Dusen': 'player-m50-02', 'Randy Fehr': 'player-m30-03', 'Clifford Ferreira': 'player-m50-04',
  'Gerald Kerr': 'player-m60-05', 'Wendell MacIsaac': 'player-m40-02',
});
let LIB = null, reading = null;
const lost = new Set();
export function setFaces(index) { LIB = index?.v === 1 && index.enabled !== false && index.portraits ? index.portraits : {}; return Object.keys(LIB).length; }
/** Read the ledger of the prints once. Without it the card has names and no faces. */
export function loadFaces(fetchImpl = globalThis.fetch) {
  if (LIB) return Promise.resolve(true);
  return (reading ||= (async () => { try { const r = await fetchImpl(new URL('assets/portraits/index.json', document.baseURI).href); setFaces(r.ok ? await r.json() : null); } catch { setFaces(null); } return true; })());
}
export function lostFace(id) { if (id) lost.add(String(id)); }
/** → { id, src, srcset, avg } for the person's print, or null. avoid: the player's own photograph. */
export function face(name, { avoid = null } = {}) {
  const id = FACES[String(name || '').trim()], f = id && id !== avoid && !lost.has(id) && LIB?.[id]?.files;
  if (!f) return null;
  const all = Object.entries(f).map(([w, n]) => [Number(w), `assets/portraits/${n}`]).sort((a, b) => a[0] - b[0]);
  return { id, src: all[0][1], srcset: all.map(([w, u]) => `${u} ${w}w`).join(', '), avg: LIB[id].avg || '#77736B' };
}
