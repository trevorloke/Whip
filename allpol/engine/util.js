// Small pure helpers shared by engine modules.
import { AXES, AXIS_WEIGHTS } from './rules/npcTraits.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);
export const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
export const wordCount = (t) => words(t).length;
export const truncWords = (t, n) => { const w = words(t); return w.length <= n ? String(t || '').trim() : w.slice(0, n).join(' ') + '…'; };
export const cap1 = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
export const fill = (tpl, vars = {}) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));

/**
 * Ideological distance (DESIGN §11.3): Σ wᵢ|aᵢ − bᵢ| / (200 Σ wᵢ). The Quebec weight doubles if either person is
 * from Quebec; the energy weight doubles if either is from the West.
 */
export function distance(a, b, { quebec = false, west = false } = {}) {
  if (!a || !b) return 0.5;
  let num = 0, den = 0;
  for (const ax of AXES) {
    let w = AXIS_WEIGHTS[ax];
    if (ax === 'quebec' && quebec) w *= 2;
    if (ax === 'energy' && west) w *= 2;
    num += w * Math.abs((a[ax] || 0) - (b[ax] || 0));
    den += w;
  }
  return num / (200 * den);
}

/** Normalize a share map so it sums to 1 (or to `total`). Negative values are floored at 0. */
export function normalize(m, total = 1) {
  const out = {};
  let s = 0;
  for (const [k, v] of Object.entries(m)) { out[k] = Math.max(0, v || 0); s += out[k]; }
  if (s <= 0) return out;
  for (const k of Object.keys(out)) out[k] = (out[k] / s) * total;
  return out;
}

/** Party with the largest value. */
export const argmax = (m) => Object.entries(m).reduce((b, e) => (b == null || e[1] > b[1] ? e : b), null)?.[0] ?? null;

/** Stable deep copy for JSON states (structuredClone where present). */
export const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

// Proper nouns that must keep their capital when a title is dropped into the middle of a sentence (owner review:
// "talk about national unity and quebec").
const PROPER_NOUNS = ['British Columbia', 'Nova Scotia', 'New Brunswick', 'Prince Edward Island', 'Northwest Territories', 'Newfoundland', 'Labrador', 'Quebec', 'Québec', 'Ontario', 'Manitoba', 'Saskatchewan', 'Alberta', 'Yukon',
  'Atlantic', 'Maritimes', 'Maritime', 'Prairies', 'Prairie', 'the West', 'Western', 'the North', 'Northern', 'Arctic', 'Acadia', 'Acadian', 'Cape Breton', 'Canada', 'Canadian', 'Canadians', 'Ottawa', 'Toronto', 'Montreal', 'Montréal', 'Vancouver', 'Calgary', 'Edmonton',
  'Winnipeg', 'Halifax', 'Regina', 'Saskatoon', 'St. John\'s', 'Jerusalem', 'Israel', 'Iran', 'Tehran', 'Afghanistan', 'United States', 'American', 'Americans', 'Washington', 'British', 'Britain', 'French', 'English', 'Indian', 'Inuit', 'Métis', 'Indochinese', 'Vietnamese',
  'Petro-Canada', 'Crow', 'Bank Act', 'Bank of Canada', 'Commons', 'Senate', 'Parliament', 'Treasury Board', 'Privy Council', 'Gallup',
  'Progressive Conservative', 'Progressive Conservatives', 'Liberal', 'Liberals', 'Conservative', 'Conservatives', 'Tory', 'Tories', 'Grit', 'Grits', 'New Democrat', 'New Democrats', 'New Democratic', 'Créditiste', 'Créditistes', 'Social Credit', 'Parti', 'Québécois', 'Bloc Québécois',
  'January', 'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Christmas', 'Easter'];
const PROPER_ACR = new Set(['NDP', 'PC', 'PQ', 'CBC', 'CTV', 'OPEC', 'RCMP', 'UIC', 'CMHC', 'NATO', 'PMO', 'PCO', 'MP', 'MPs', 'CN', 'CP', 'VIA', 'FIRA', 'NEP', 'U.S.', 'GNP', 'CPP', 'MLA', 'CRTC']);
const PROPER_KEEP_RE = new RegExp(`(^|[^\\p{L}])(${PROPER_NOUNS.slice().sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'gu');
const PROPER_BY_LOWER = new Map(PROPER_NOUNS.map((w) => [w.toLowerCase(), w]));
/**
 * Lower-case a title for the middle of a sentence, keeping provinces, regions, places, parties, institutions and
 * acronyms as they are written ("National unity and Quebec" → "national unity and Quebec").
 */
export function lowerKeep(t) {
  const s = String(t ?? '');
  const keep = [];
  const hold = (m) => `\u0001${keep.push(m) - 1}\u0001`;
  const held = s.replace(/(?<![\p{L}])[A-Z][A-Za-z.]*[A-Z.]s?(?![\p{L}])/gu, (m) => (PROPER_ACR.has(m) ? hold(m) : m)).replace(PROPER_KEEP_RE, (m, pre, w) => pre + hold(w));
  // a capital inside the phrase is a name ("covered a news conference: Pierre Trudeau answers…", "Ray Hnatyshyn,
  // Minister of Energy"): only a word that opens the phrase (or a clause after a colon) is lowered, and even then not
  // when it starts a run of capitals (a person's name), unless it is an article
  const named = held.replace(/(?<![\p{L}'’\u0001])[A-Z][\p{L}'’.-]*/gu, (w, at, all) => {
    const before = all.slice(0, at), after = all.slice(at + w.length);
    const opens = !before.trim() || /(:|;|[\p{Ll}\d]{2}[.!?])\s+$/u.test(before);
    if (opens && /^(The|A|An|On|In|At|For|Of|And|To|With|News|Press|Interview)$/.test(w)) return w;
    const linked = /^\s+[A-Z]/.test(after) || (!opens && /(?<![\p{L}])[A-Z][\p{L}'’.-]*\s+$/u.test(before) && !/(?<![\p{L}])(The|A|An)\s+$/.test(before));
    return linked ? hold(w) : w;
  });
  return named.toLowerCase().replace(/\u0001(\d+)\u0001/g, (m, i) => keep[+i]);
}
/** The province or region as it is written: "quebec" → "Quebec", "bc" → "BC", "prairies" → "Prairies". */
export function properPlace(t) {
  const s = String(t ?? '');
  if (/^(bc|on|qc|ab|sk|mb|ns|nb|pe|nl|yt|nt)$/i.test(s)) return s.toUpperCase();
  return PROPER_BY_LOWER.get(s.toLowerCase()) || (s === s.toLowerCase() && s ? s.replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s);
}

/** A party as a paper prints it after a name: never an engine code. `long` gives the adjective ("Liberal"). */
const PARTY_TAGS = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Social Credit', OTH: 'Independent', IND: 'Independent', RHINO: 'Rhinoceros', ML: 'Marxist-Leninist', COMM: 'Communist', LBT: 'Libertarian', UQ: 'Union populaire' };
const PARTY_LONG = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Social Credit', OTH: 'Independent', IND: 'Independent' };
export const partyTag = (k) => PARTY_TAGS[k] || (k ? String(k) : '');
export const partyLong = (k) => PARTY_LONG[k] || PARTY_TAGS[k] || (k ? String(k) : '');
/** The possessive of a name or a plural: "the banks'", "Hollis's", "farmers'". */
export const poss = (t) => { const x = String(t || '').trim(); return !x ? x : /s$/i.test(x) && !/ss$/i.test(x) ? `${x}'` : `${x}'s`; };
/** "1 seat", "26 seats". */
export const seatsWord = (n) => `${n} seat${Number(n) === 1 ? '' : 's'}`;
/** "32nd", "33rd". */
export const ordinalNum = (n) => { const k = Number(n) || 0, t = k % 100; return `${k}${t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][Math.min(k % 10, 4) % 4] || 'th'}`; };

// ------------------------------------------------------------------------------------------------ sentences
// One sentence splitter for the whole game (forum quotes, the desk judge, signatures): it never breaks after a title
// or a place abbreviation ("Mr.", "St. John's", "Sault Ste. Marie", "Mt. Pearl", "Ont."), an initial ("J. Smith",
// "U.S."), inside a quotation, or inside an all-caps dateline lead ("SAULT STE. MARIE, Ont. —", "OTTAWA."); a
// dateline lead is held with the sentence it introduces, and stripLead() takes it off before a sentence is quoted.
const ABBR = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'ste', 'mt', 'ft', 'pt', 'hon', 'rt', 'sen', 'gen', 'lt', 'col', 'capt', 'maj', 'sgt', 'rev', 'fr', 'prof', 'jr', 'sr', 'mme', 'mlle', 'messrs', 'msgr', 'gov',
  'ont', 'que', 'nfld', 'man', 'sask', 'alta', 'nwt', 'co', 'corp', 'inc', 'ltd', 'bros', 'no', 'nos', 'vs', 'cf', 'approx', 'dept', 'univ', 'ave', 'blvd', 'rd', 'jan', 'feb', 'mar', 'apr', 'aug', 'sept', 'sep', 'oct', 'nov', 'dec', 'e.g', 'i.e', 'p.m', 'a.m']);
const OPENQ = '"“‘«', CLOSEQ = '"”’»';
const isUpper = (ch) => !!ch && ch !== ch.toLowerCase() && ch === ch.toUpperCase();
/** True when the text is an all-caps dateline lead ("OTTAWA", "SAULT STE. MARIE, Ont. —"). */
const isDatelineLead = (t) => { const x = String(t).replace(/,\s*[A-Z][a-z]{1,5}\.?\s*[—–-]*\s*$/, '').replace(/[\s.,—–()-]+$/g, ''); return /^[A-Z][A-Z .'’()-]{1,40}$/.test(x) && /[A-Z]{3,}/.test(x); };
/** Split prose into whole sentences, safely. Whitespace is normalized; empty pieces are dropped. */
export function sentences(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  const out = [];
  let start = 0, inQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === '“' || ch === '«') { inQ = true; continue; }
    if (ch === '”' || ch === '»') { inQ = false; continue; }
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    // closing quotes and brackets that end the sentence with the stop
    let j = i + 1, closed = false;
    while (j < s.length && (CLOSEQ.includes(s[j]) || s[j] === ')')) { if (s[j] === '"' || s[j] === '”' || s[j] === '»') closed = true; j++; }
    if (s[j] !== ' ') { if (closed) { inQ = false; i = j - 1; } continue; }
    const next = s[j + 1];
    if (!next || !(isUpper(next) || OPENQ.includes(next) || /\d/.test(next))) { if (closed) { inQ = false; i = j - 1; } continue; }
    if (inQ && !closed) continue;                      // a stop inside a quotation is the speaker's, not ours
    if (ch === '.') {
      const prev = s.slice(start, i).split(' ').pop().replace(/^[("“‘'«]+/, '');
      if (ABBR.has(prev.toLowerCase()) || /^[A-Z]$/.test(prev) || /^(?:[A-Za-z]\.)+[A-Za-z]$/.test(prev)) continue;   // "St.", "J.", "U.S."
      if (isDatelineLead(s.slice(start, i))) continue;   // "OTTAWA." stays with its story
    }
    if (closed) inQ = false;
    out.push(s.slice(start, j).trim());
    start = j + 1;
    i = j;
  }
  if (start < s.length) out.push(s.slice(start).trim());
  return out.filter(Boolean);
}
/** The first whole sentence of a text. */
export const firstSentence = (t) => sentences(t)[0] || '';
/** A sentence without its all-caps dateline lead ("SAULT STE. MARIE, Ont. — The mill…" → "The mill…"). */
export function stripLead(t) {
  const s = String(t || '').trim();
  const m = s.match(/^([A-Z][A-Z .'’()-]{1,40}(?:,\s*[A-Z][A-Za-z.]{1,6})?)\s*(?:\(CP\)\s*)?(?:[—–]|-{1,2}|\.)\s+/);
  return m && isDatelineLead(m[1]) ? s.slice(m[0].length) : s;
}
/** The sentences of a piece fit to quote: dateline leads off, "Mr. Speaker," off, at least `min` words. */
export const quotableSentences = (t, min = 6) => sentences(t).map((x) => stripLead(x).replace(/^(Mr\.|Madam|Monsieur le|Madame la)\s+(Speaker|Président|Présidente)\s*[,:.!]?\s*/i, '')).filter((x) => words(x).length >= min);
/** "a" or "an" before a word, by sound ("an hour", "a union", "an MP"). */
export const aOrAn = (w) => { const x = String(w || '').trim(); return (/^(?:[aeio]|u(?!ni|s[eu]|ra|ro|ti|ku|ga))/i.test(x) && !/^(?:one|once|eu|ewe)/i.test(x)) || /^(?:hour|honest|honou?r|heir)/i.test(x) || /^[FHLMNRSX](?:[A-Z]|$)/.test(x) ? 'an' : 'a'; };

/** The portfolio a minister is known by: the department, not the agency they also answer for. */
export function mainPortfolio(portfolios = []) {
  const ps = (portfolios || []).filter(Boolean);
  const rank = (t) => /^Prime Minister/.test(t) ? 0 : /^Deputy Prime/.test(t) ? 1 : /^Secretary of State for External/.test(t) ? 2 : /^Minister of Finance/.test(t) ? 3
    : /^Minister of (?!State)/.test(t) ? 4 : /^(President of|Solicitor General|Postmaster)/.test(t) ? 5 : /^Secretary of State/.test(t) ? 6 : /^(Leader of|Government House Leader)/.test(t) ? 7 : /^Minister of State/.test(t) ? 8 : 9;
  return ps.slice().sort((a, b) => rank(a) - rank(b))[0] || null;
}
/** A role or title short enough for a card, cut at a word (never mid-word) and never ending on a dangling "of". */
export function clipRole(t, n = 48) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const short = s.replace(/^Minister responsible for (the )?/, 'Minister for ').replace(/^Minister of State \(([^)]+)\)/, 'Minister of State, $1');
  if (short.length <= n) return short;
  return short.slice(0, short.lastIndexOf(' ', n)).replace(/[\s,(]+(of|for|and|the|to|on|in|responsible)?[\s,(]*$/i, '').replace(/[\s,(]+$/, '');
}
