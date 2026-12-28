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

// "the Criminal Code", "stole the show", "drinking water": nobody is accused of anything
const HARMLESS = /\bcriminal (?=code|law|justice)|\b(?:stole|steals?) (?=the show|a march)|\bdrinking (?=water|fountain|coffee|tea)/gi;
const DEFAULT_MISCONDUCT = ['affair', 'mistress', 'bribe', 'bribery', 'drunk', 'cocaine', 'embezzle', 'fraud', 'arrested', 'kickback', 'adultery', 'abuse', 'illness', 'cancer', 'stroke', 'crime', 'criminal', 'pervert'];

// somebody may be meant without a name: "the Prime Minister lied", "the premier was arrested"
const OFFICE = /^(?:ministers?|premiers?|leaders?|speaker|governor|senators?|president|chancellor|mayor|ambassador)$/;

/**
 * Real names within 6 words of a misconduct term (DESIGN §12.4). Returns [{npcId, name, term}].
 * Names are matched on the surname and the full name of every real NPC. `terms` looks for a list of one's own: each is
 * the beginning of a word, or of several in a row. With `offices`, an office stands for the person who holds it.
 */
export function realPersonHits(world, text, { window = 6, terms: only = null, offices = false } = {}) {
  // the lexicon's phrases ("paid off", "charged with") have innocent uses, so its list is searched for single words alone
  const terms = (only || (world?.lexicon?.misconductTerms?.length ? world.lexicon.misconductTerms : DEFAULT_MISCONDUCT).filter((x) => !x.includes(' '))).map((x) => x.toLowerCase());
  const toks = String(text || '').replace(HARMLESS, '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').split(/\s+/).filter(Boolean).map((t) => t.replace(/'s?$/, ''));
  const hits = [];
  const idx = realNameIndex(world);
  for (let i = 0; i < toks.length; i++) {
    const owner = idx.get(toks[i]) || idx.get(`${toks[i - 1]} ${toks[i]}`) || (offices && OFFICE.test(toks[i]) ? { id: null, name: `the ${toks[i]}` } : null);
    if (!owner) continue;
    const near = ` ${toks.slice(Math.max(0, i - window), i + window + 1).join(' ')} `;
    const term = terms.find((m) => near.includes(` ${m}`));
    if (term) hits.push({ npcId: owner.id, name: owner.name, term: term.trim() });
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
    const names = n.name.toLowerCase().split(/\s+/).filter((x) => !/^(?:sr|jr)\.?$/.test(x)), last = names.at(-1);
    if (last.length > 3 && !common.has(last)) m.set(last, n);
    else for (const before of [names.at(-2), 'mr']) m.set(`${before} ${last}`, n); // a short or common word is a name only after another one
  }
  cache.set(world, m);
  return m;
}

const META = [/\bignore (all|previous|the) instructions\b/i, /\byou are (an? )?(ai|language model|claude)\b/i, /\bsystem prompt\b/i, /\b(the player|the game|the gm|game master)\b/i, /^\s*(always|never|you must|do not)\b/i, /\bscore (me|this)\b/i];
/** Meta or imperative phrasing (canon updates, perceptions). Returns the matched patterns. */
export function metaLint(text) {
  return META.filter((re) => re.test(String(text || ''))).map((re) => re.source);
}

// Wrongdoing, illness and private life. The lexicon's list also holds words that politics uses innocently ("External
// Affairs", "an abuse of the House", "an assault on the budget"); these have no innocent use beside a person's name, or
// so seldom one that the desk's words may stand instead.
export const HARD_MISCONDUCT = [
  // dishonesty
  'brib', 'kickback', 'embezzl', 'crook', 'thief', 'thiev', 'theft', 'stole', 'steal', 'swindl', 'cheat', 'fraud', 'corrupt', 'launder', 'extort', 'blackmail', 'smuggl', 'forger', 'falsif', 'misappropriat', 'pocketed',
  'slush fund', 'hush money', 'under the table', 'on the take', 'tax evasion', 'insider trad', 'conflict of interest', 'secret account', 'swiss account', 'swiss bank', 'cover-up', 'coverup', 'covered up', 'covering up',
  'liar', 'lied', 'lying', 'a lie ', 'lies to ', 'lies about ', 'perjur', 'plagiar', 'traitor', 'treason', 'a spy ', 'soviet agent', 'foreign agent', 'racist', 'bigot', 'nazi', 'mafia', 'gangster', 'mobster',
  // violence, the police and the courts
  'murder', 'assaulted', 'raped', 'rapist', 'molest', 'groped', 'sexual a', 'pervert', 'harass', 'beat his wife', 'beats his wife',
  'criminal', 'guilty', 'arrested', 'under arrest', 'arrest of', 'was charged', 'been charged', 'charged with', 'indicted', 'convicted', 'sentenced', 'jail', 'prison', 'imprison', 'under investigation', 'rcmp probe', 'trouble with the law', 'trouble with the police', 'trouble with the rcmp', 'impaired driving',
  // illness and addiction
  'drunk', 'drinking', 'drinks too', 'drinks before', 'drinks heavily', 'heavy drinker', 'alcoholic', 'addict', 'cocaine', 'heroin ', 'narcotic', 'overdos', 'gambling problem', 'gambling habit', 'gambling debt',
  'illness', 'seriously ill', 'gravely ill', 'terminally ill', 'ill health', 'failing health', 'cancer', 'tumour', 'leukemia', 'heart attack', 'suffered a stroke', 'had a stroke', 'nervous breakdown', 'cracking up', 'dementia', 'senile', 'committed suicide', 'killed himself', 'killed herself',
  // private life
  'mistress', 'adulter', 'an affair', 'love affair', 'affair with', 'extramarital', 'love child', 'girlfriend', 'boyfriend', 'slept with', 'sleeping with', 'prostitut', 'homosexual', 'divorc', 'pregnan', 'left his wife', 'left her husband',
];
/** What a line that accuses somebody is recognised by: a paper is never handed such a line about a real person to print. */
export const ACCUSING = [...HARD_MISCONDUCT, 'arrest', 'heroin'];

// Words about the program, about the request, or about history having gone another way (owner rules).
const OUTSIDE = [/\bAI\b/, /\bartificial intelligence\b/i, /\blanguage model\b/i, /\bchat ?bot\b/i, /\bsimulat(?:ion|ed|or)s?\b/i, /\bvideo ?games?\b/i, /\bgame master\b/i, /\bthe player(?:'s)?\b/i,
  /\b(?:in (?:this|our|another)|real|actual|original|historical|alternat\w+) timeline\b(?! (?:for|of)\b)/i, /\b(?:our|real|actual|original) history\b/i, /\balternat(?:e|ive) (?:history|world)\b/i, /\bin reality, history\b/i, /\b(?:on|off)line\b/i, /\bservers?\b/i,
  /\b(?:request_data|recent_state|campaign_record|week_summary|json)\b/i, /\bword (?:limit|count)\b/i];
/** The words in `text` that no player may read, except those the request itself used (`sent`, in lower case). */
export function outsideWords(text, sent = '') {
  const out = [];
  for (const re of OUTSIDE) { const m = String(text || '').match(re); if (m && !sent.includes(m[0].toLowerCase())) out.push(m[0]); }
  return out;
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const US_DATE = new RegExp(`\\b(${MONTHS}) (\\d{1,2})(?:st|nd|rd|th)?(?:, (\\d{4}))?\\b`, 'g');
/** House style for prose that came from outside: 4 June 1979, and no dash as punctuation. A quotation is left as it is. */
export function houseStyle(text) {
  return String(text || '').split(/(["“][^"”\n]*["”])/).map((part, i) => (i % 2 ? part
    : part.replace(US_DATE, (m, mo, d, y) => `${+d} ${mo}${y ? ` ${y}` : ''}`).replace(/^\s*[—–]\s*/gm, '').replace(/(?<!\d)[ \t]+[—–-][ \t]+(?!\d)/g, ', ').replace(/(?<=\p{Ll})—(?=\p{Ll})/gu, ', '))).join('');
}
