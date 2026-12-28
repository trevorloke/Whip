// The photographs of the invented members on the whip's card and in the bells. The desk (batch S1) keeps the table of
// who has which print, in ui/desk/faces.js; this is the smallest one that works until both are on one branch, with the
// same three functions, so that ui/screens/count.js changes one import and nothing else.
// Every name here is an invented person. A real person never stands in it, and a name that is not here has no print.
/** name → the id of a print in assets/portraits: the pool's, the same that the desk gives them. The last three are not on the
 *  desk; theirs are free there, and each print's own list of names (index.json) takes every surname here. */
export const FACES = Object.freeze({
  'Albert Paquette': 'pool-m60-10', 'Laurent Roy': 'pool-m40-03', 'Donna Armstrong': 'pool-w50-04', 'Ross Henderson': 'pool-m60-05', 'Rick Smith': 'pool-m30-01',
  'James Truax': 'pool-m30-05', 'Cecil Olson': 'pool-m60-11', 'Duncan McCallum': 'pool-m50-01', 'Gerald Kerr': 'pool-m60-02', 'Wendell MacIsaac': 'pool-m60-09', 'Dorothy Zinck': 'pool-w50-02',
  'Kenneth Van Dusen': 'pool-m50-06', 'Randy Fehr': 'pool-m30-06', 'Clifford Ferreira': 'pool-m50-07',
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
