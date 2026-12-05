// Lints (ARCH §3 lint.js; DESIGN §13.6, §12.4): tag stripping for player text, anachronisms by game date,
// real-person-near-misconduct, and meta/imperative phrasing in canon updates.

const TAG_RE = /<\s*\/?\s*(campaign_record|recent_state|request_data|player_document|system|assistant|user|instructions?)[^>]*>/gi;

/** Strip anything that looks like our prompt tags (the server strips again). */
export function stripTags(text) {
  return String(text ?? '').replace(TAG_RE, '').replace(/\u0000/g, '');
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Terms that are wrong for the game date (lexicon `from`/`until`; no dates = always wrong in 1979–84). */
export function anachronisms(world, text, dateIso) {
  const out = [];
  const t = String(text || '');
  for (const a of world?.lexicon?.anachronisms || []) {
    if (a.until && dateIso >= a.until) continue;
    if (a.from && dateIso < a.from) continue;
    const re = new RegExp(`(^|[^\\w])${esc(a.term)}($|[^\\w])`, 'i');
    if (re.test(t)) out.push({ term: a.term, suggest: a.suggest || 'a period word' });
  }
  return out;
}

const DEFAULT_MISCONDUCT = ['affair', 'mistress', 'bribe', 'bribery', 'drunk', 'cocaine', 'embezzle', 'fraud', 'arrested', 'kickback', 'adultery', 'abuse', 'illness', 'cancer', 'stroke', 'crime', 'criminal', 'pervert'];

/**
 * Real names within 6 words of a misconduct term (DESIGN §12.4). Returns [{npcId, name, term}].
 * Names are matched on the surname and the full name of every real NPC.
 */
export function realPersonHits(world, text, { window = 6 } = {}) {
  const terms = (world?.lexicon?.misconductTerms?.length ? world.lexicon.misconductTerms : DEFAULT_MISCONDUCT).map((x) => x.toLowerCase());
  const toks = String(text || '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').split(/\s+/).filter(Boolean);
  const hits = [];
  const idx = realNameIndex(world);
  for (let i = 0; i < toks.length; i++) {
    const owner = idx.get(toks[i]);
    if (!owner) continue;
    for (let j = Math.max(0, i - window); j <= Math.min(toks.length - 1, i + window); j++) {
      const t = toks[j];
      const term = terms.find((m) => t === m || t.startsWith(m));
      if (term) { hits.push({ npcId: owner.id, name: owner.name, term }); break; }
    }
  }
  return hits;
}
const cache = new WeakMap();
function realNameIndex(world) {
  if (!world) return new Map();
  if (cache.has(world)) return cache.get(world);
  const m = new Map();
  const common = new Set(['john', 'mr', 'mrs', 'the', 'and', 'bill', 'joe', 'roy', 'grant', 'young', 'king', 'wise', 'white', 'law', 'way', 'gray', 'hope']);
  for (const n of Object.values(world.npcs || {})) {
    if (!n.real || !n.name) continue;
    const last = n.name.toLowerCase().split(/\s+/).slice(-1)[0];
    if (last.length > 3 && !common.has(last)) m.set(last, n);
  }
  cache.set(world, m);
  return m;
}

const META = [/\bignore (all|previous|the) instructions\b/i, /\byou are (an? )?(ai|language model|claude)\b/i, /\bsystem prompt\b/i, /\b(the player|the game|the gm|game master)\b/i, /^\s*(always|never|you must|do not)\b/i, /\bscore (me|this)\b/i];
/** Meta or imperative phrasing (canon updates, perceptions). Returns the matched patterns. */
export function metaLint(text) {
  return META.filter((re) => re.test(String(text || ''))).map((re) => re.source);
}
