// Who has which photograph on the player's desk. One small table, read by the desk (ui/screens/desk.js), the morning
// page, and by whoever else shows one of these people (the whip's card, the bells). Everybody in it is an invented
// person; a real person never stands here. Each line names the prints in the order they are wanted: the pool that the
// art lane keeps (assets/portraits, ids pool-*), and after it one of the forty that the builder's sheet offers, for as
// long as the pool is not there. A print belongs to one person: tests/ui/desk.test.mjs holds that, and that the face
// fits the name (the families of surnames in the print's ledger).
//
// The table is by surname, or by full name where two share one. The words of the two December fortnights and the
// played pages use these names; a name that is not here gets no print and no invented one (face() returns null: the desk shows a card with the initials in pencil).
import { esc } from '../../art/index.js';

/** name → [prints, best first]. */
export const FACES = Object.freeze({
  // those who come to a member's desk from home
  'Gord Gallant': ['pool-m60-01', 'player-m40-01'],          // the longshoremen's local: a plaid shirt and thirty winters
  'Betty MacNeil': ['pool-w60-02', 'player-w60-02'],         // treasurer of the association
  'Norma MacKinnon': ['pool-w50-07', 'player-w50-04'],       // its president
  'Terry Smeltzer': ['pool-m50-04', 'player-m50-02'],        // the dry dock
  'Peter Crowell': ['pool-m50-03', 'player-m50-04'],         // the minister at St. Mark's
  'Keith Murphy': ['pool-m40-01', 'player-m50-01'],          // the paper at home
  'Joan Theriault': ['pool-w40-02', 'player-w40-04'],        // the ward
  // from the Hill
  'Dorothy Zinck': ['pool-w50-02', 'player-w50-03'],         // back-bencher, Sydney
  'Wendell MacIsaac': ['pool-m60-09', 'player-m60-01'],      // deputy whip: a white shirt at eleven at night
  'Norman Hendriks': ['pool-m60-06', 'player-m60-05'],       // clerk of the committee
  'Verne Burry': ['pool-m60-04', 'player-m60-06'],           // chair of the Atlantic caucus
  'Allan Hatfield': ['pool-m50-02', 'player-m50-03'],        // the friend
  'Sandy MacRury': ['fic_sandy_macrury'],   // the Chronicle: he has a file and a print in the game already
  // the two aides
  'Karen Arsenault': ['pool-w30-05', 'player-w30-02'],
  'Gary Snook': ['pool-m30-03', 'player-m30-06'],
  // who works against the player
  'Dale Gillis': ['pool-m40-04', 'player-m30-03'],
  'Barry Rafuse': ['pool-m40-02', 'player-m40-02'],
  'Gerald Kerr': ['pool-m60-02'],
  // names on the whip's card in the prepared game
  'Donna Armstrong': ['pool-w50-04', 'player-w40-02'],
  'Albert Paquette': ['pool-m60-10'],
  'Laurent Roy': ['pool-m40-03'],
  'Ross Henderson': ['pool-m60-05'],
  'James Truax': ['pool-m30-05'],
  'Duncan McCallum': ['pool-m50-01'],
  'Cecil Olson': ['pool-m60-11'],
  'Rick Smith': ['pool-m30-01', 'player-m30-05'],
});

let LIB = null;
let reading = null;
const lost = new Set();
/** The ledger of the prints (assets/portraits/index.json). A test, or a page that has it in hand, gives it here. */
export function setFaces(index) { LIB = index?.v === 1 && index.enabled !== false && index.portraits ? index.portraits : {}; return Object.keys(LIB).length; }
/** Read the ledger once. Nothing waits for it for ever: without it the desk has names and no faces. */
export function loadFaces(fetchImpl = globalThis.fetch) {
  if (LIB) return Promise.resolve(true);
  return (reading ||= (async () => {
    try { const r = await fetchImpl(new URL('assets/portraits/index.json', document.baseURI).href); setFaces(r.ok ? await r.json() : null); } catch { setFaces(null); }
    return true;
  })());
}
/** A print whose file did not arrive is not asked for again; the next one in the line takes its place. */
export function lostFace(id) { if (id) lost.add(String(id)); }

const titles = /^(?:the )?(?:rev(?:erend|\.)?|dr\.?|mrs?\.?|miss|ms\.?|hon\.?|sen(?:ator|\.)?|councillor)\s+/i;
const plain = (name) => String(name || '').trim().replace(titles, '');
/** The id of the print that a person holds, or null. avoid: the player's own photograph. */
export function faceOf(name, { avoid = null } = {}) {
  const row = FACES[plain(name)];
  return (row && LIB && row.find((id) => LIB[id]?.files && !lost.has(id) && id !== avoid)) || null;
}
/** → { id, src, srcset, avg } for the person's print, or null. The files are 256 and 512 pixels wide, four to five. */
export function face(name, opts) {
  const id = faceOf(name, opts), f = id && LIB[id].files;
  if (!f) return null;
  const all = Object.entries(f).map(([w, n]) => [Number(w), `assets/portraits/${n}`]).sort((a, b) => a[0] - b[0]);
  return { id, src: all[0][1], srcset: all.map(([w, u]) => `${u} ${w}w`).join(', '), avg: LIB[id].avg || '#77736B' };
}
/** The photograph as an <img>, or '' when there is none. sizes: how wide it stands, in CSS pixels. */
export function facePhoto(name, { sizes = '128px', avoid, lazy = false } = {}) {
  const f = face(name, { avoid });
  return f ? `<img class="dk-photo" src="${esc(f.src)}" srcset="${esc(f.srcset)}" sizes="${esc(sizes)}" width="512" height="640" alt="" data-face="${esc(f.id)}" decoding="async"${lazy ? ' loading="lazy"' : ''}>` : '';
}
