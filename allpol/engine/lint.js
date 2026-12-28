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

// "the Criminal Code", "stole the show", "lying in state", "a prisoner of war": nobody is accused of anything
const HARMLESS = new RegExp(['criminal (?=code|law|justice|court|trial|offence)', '(?:stole|stolen|steals?|stealing) (?=(?:the|a|an|his|her|its|our|their) (?:show|march|spotlight|headlines?|scene|thunder|ideas?|plank|platform|polic(?:y|ies))\\b)', 'by crook\\b',
  'lying (?=in state|idle|fallow|ahead)', 'lies (?=to the (?:north|south|east|west))', 'racist (?=letters?|mail|signs?|slogans?|leaflets?|calls?)', 'conflict[ -]of[ -]interest (?=guidelines?|rules?|codes?|laws?|polic(?:y|ies))', 'an affair (?=of state)',
  'charged (?=up\\b|with (?:finding|studying|drafting|overseeing|managing|preparing|reviewing|explaining|defending)\\b)', 'in prison (?=camps?|farms?)', 'cancer (?=clinics?|research|society|wards?|treatment|specialists?|institute|hospital|rates?)'].map((x) => `\\b${x}`).join('|'), 'gi');
const DEFAULT_MISCONDUCT = ['affair', 'mistress', 'bribe', 'bribery', 'drunk', 'cocaine', 'embezzle', 'fraud', 'arrested', 'kickback', 'adultery', 'abuse', 'illness', 'cancer', 'stroke', 'crime', 'criminal', 'pervert'];

// somebody may be meant without a name: "the Prime Minister lied", "the premier was arrested"
const OFFICE = /^(?:ministers?|premiers?|leaders?|speaker|governor|senators?|president|chancellor|mayor|ambassador)$/;

const tokens = (text) => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').split(/\s+/).filter(Boolean).map((t) => t.replace(/'s?$/, ''));
/**
 * Real names within 6 words of a misconduct term (DESIGN §12.4). Returns [{npcId, name, term}].
 * Names are matched on the surname and the full name of every real NPC. `terms` looks for a list of one's own: each is
 * the beginning of a word, or of several in a row. With `offices`, an office stands for the person who holds it.
 */
export function realPersonHits(world, text, { window = 6, terms: only = null, offices = false } = {}) {
  // the lexicon's phrases ("paid off", "charged with") have innocent uses, so its list is searched for single words alone
  const terms = (only || (world?.lexicon?.misconductTerms?.length ? world.lexicon.misconductTerms : DEFAULT_MISCONDUCT).filter((x) => !x.includes(' '))).map((x) => x.toLowerCase());
  const toks = tokens(only ? String(text || '').replace(HARMLESS, '') : text);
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
/** Does `text` tell of the death of a real person who had died by `date`? The cause of a known death is no invention. */
export function tellsOfDeath(world, text, date) {
  if (!date || !/\b(?:die[sd]|dead|death)\b/i.test(text)) return false;
  const toks = tokens(text), idx = realNameIndex(world);
  return toks.some((t, i) => { const n = idx.get(t) || idx.get(`${toks[i - 1]} ${t}`); return !!n?.deathDate && n.deathDate <= date; });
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

// Wrongdoing and private life, as words and phrases that accuse somebody. What politics says innocently is not here
// ("External Affairs", "an assault on the budget", "the prison guards") or is taken out first (HARMLESS).
export const HARD_MISCONDUCT = [
  // dishonesty
  'brib', 'kickback', 'embezzl', 'crook', 'thief', 'thiev', 'theft', 'stole', 'steal ', 'steals ', 'stealing', 'swindl', 'a cheat ', 'cheats', 'cheating', 'cheated on', 'cheated his', 'cheated her', 'cheated the', 'fraud', 'corrupt', 'launder', 'extort',
  'blackmail', 'smuggl', 'forger', 'forged signature', 'forged a signature', 'forged the signature', 'forged document', 'falsif', 'misappropriat', 'pocketed', 'slush fund', 'hush money', 'under the table', 'on the take', 'took a payoff', 'payoffs', 'envelope of cash', 'envelope of money', 'sold his vote', 'sold her vote', 'hid the money', 'padded his expenses', 'padded her expenses', 'evaded his tax', 'evaded her tax', 'evaded tax', 'tax evasion', 'insider trad', 'conflict of interest', 'secret account', 'swiss account', 'swiss bank',
  'cover-up', 'coverup', 'covered up', 'covering up', 'liar', 'lied', 'lying', 'a lie ', 'lies to ', 'lies about ', 'deliberately misled', 'knowingly misled', 'perjur', 'plagiar', 'treason', 'a spy ', 'soviet agent', 'foreign agent', 'the kgb', 'racist', 'bigot', 'a nazi ', 'nazi sympath', 'mafia', 'gangster', 'mobster',
  // violence, the police and the courts
  'murdered', 'a murderer', 'committed murder', 'assaulted', 'with assault', 'raped', 'rapist', 'molest', 'groped', 'sexual a', 'pervert', 'harass', 'beat his wife', 'beats his wife', 'beat his child', 'beats his child', 'threatened a witness',
  'a criminal ', 'are criminals', 'criminal record', 'criminal charge', 'criminal past', 'found guilty', 'pleaded guilty', 'is guilty of', 'was guilty of', 'arrested', 'under arrest', 'arrest of', 'was charged', 'been charged', 'is charged with', 'indicted', 'convicted', 'sentenced',
  'jailed', 'to jail', 'in jail', 'from jail', 'jail term', 'to prison', 'in prison', 'from prison', 'prison term', 'imprisoned', 'under investigation', 'investigated by the police', 'investigated by the rcmp', 'rcmp probe', 'trouble with the law', 'trouble with the police', 'trouble with the rcmp', 'impaired driving',
  // drink, drugs, gambling and nerves
  'drunk', 'been drinking', 'was drinking', 'seen drinking', 'caught drinking', 'his drinking', 'her drinking', 'drinking problem', 'drinking too', 'drinking again', 'drinking heavily', 'drinks too', 'drinks before', 'drinks heavily', 'heavy drinker', 'alcoholic', 'addict', 'cocaine', 'heroin ', 'narcotic', 'on drugs', 'smokes marijuana', 'smoked marijuana', 'overdos',
  'gambling problem', 'gambling habit', 'gambling debt', 'nervous breakdown', 'cracking up', 'dementia', 'senile', 'committed suicide', 'killed himself', 'killed herself',
  // private life
  'mistress', 'adulter', 'an affair', 'love affair', 'affair with', 'unfaithful', 'a lover', 'his lover', 'her lover', 'extramarital', 'love child', 'out of wedlock', 'girlfriend', 'boyfriend', 'slept with', 'sleeping with', 'prostitut', 'a homosexual', 'is homosexual', 'was homosexual', 'divorc', 'pregnan', 'left his wife', 'left her husband',
];
/** Illness. It is nobody's fault, so an office does not count here; and the story of a known death may say it (tellsOfDeath). */
export const ILLNESS = ['illness', 'seriously ill', 'gravely ill', 'terminally ill', 'ill health', 'failing health', 'cancer', 'tumour', 'leukemia', 'heart attack', 'suffered a stroke', 'had a stroke'];
/** What a line that accuses somebody is recognised by: a paper is never handed such a line about a real person to print. */
export const ACCUSING = [...HARD_MISCONDUCT, ...ILLNESS, 'arrest', 'heroin', 'jail', 'prison', 'criminal'];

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
