// News pictures (batch 5): which wire picture a story carries. pictureFor(story, usedIds) picks a wire slot id from
// the story's issue id, its topic, its kicker or, last, words in its headline, and never repeats an id within one
// issue (usedIds is the issue's set). The slot is plate(id, { treatment: 'wire' }), so its newsprint cut shows until
// a file lands in the manifest. null means no picture fits: the lead is then type-led or carries an infographic.
// Pure: no state.

/** issue id -> wire slot */
export const ISSUE_PICTURES = {
  embassy: 'wire-embassy-gate', boat_people: 'wire-church-basement', petro_can: 'wire-pumpjacks', oil_pricing: 'wire-pumpjacks',
  mortgage_deductibility: 'wire-housing-street', gas_tax: 'wire-gas-queue', energy_security: 'wire-gas-queue', referendum: 'wire-rally-hall',
  inflation_rates: 'wire-bank-front', deficit: 'wire-bank-front', unemployment: 'wire-factory-gate', recession: 'wire-factory-gate',
  fisheries: 'wire-wharf', west_alienation: 'wire-grain-train', crow_rate: 'wire-grain-train', constitution: 'wire-conference-table',
  auto_industry: 'wire-assembly-line', acid_rain: 'wire-dead-lake', farm_debt: 'wire-farm-auction', wage_restraint: 'wire-picket',
  pensions: 'wire-pensioners', cruise: 'wire-airfield', medicare: 'wire-hospital', freedom_of_information: 'wire-hill-snow',
};
/** topic or kicker word -> wire slot (the story's kind when it has no issue) */
export const TOPIC_PICTURES = {
  house: 'wire-hill-snow', commons: 'wire-hill-snow', parliament: 'wire-hill-snow', qp: 'wire-hill-snow', division: 'wire-hill-snow', confidence: 'wire-hill-snow', government: 'wire-hill-snow',
  scrum: 'wire-scrum', row: 'wire-scrum', scandal: 'wire-scrum',
  announcement: 'wire-podium', resignation: 'wire-podium', appointment: 'wire-podium', cabinet: 'wire-podium', press: 'wire-podium',
  election_day: 'wire-polling-queue', byelection: 'wire-polling-queue', nomination: 'wire-polling-queue',
  results: 'wire-ballot-count', recount: 'wire-ballot-count', election: 'wire-ballot-count',
  convention: 'wire-convention-floor', leadership: 'wire-convention-floor',
  campaign: 'wire-campaign-bus', tour: 'wire-campaign-bus',
  death: 'wire-half-mast', obituary: 'wire-half-mast',
  energy: 'wire-gas-queue', economy: 'wire-bank-front', budget: 'wire-bank-front', fisheries: 'wire-wharf', west: 'wire-grain-train', quebec: 'wire-rally-hall',
  foreign: 'wire-embassy-gate', refugees: 'wire-church-basement', immigration: 'wire-church-basement', housing: 'wire-housing-street', labour: 'wire-picket', health: 'wire-hospital', defence: 'wire-airfield', environment: 'wire-dead-lake', farm: 'wire-farm-auction',
};
// last resort: words in the headline (lower case, whole words)
const WORDS = [
  [/\b(dies|dead|death|funeral|obituary|mourn)/, 'wire-half-mast'], [/\b(recount|results?|wins?|won|elected|majority|minority government)\b/, 'wire-ballot-count'],
  [/\b(polls? open|voters|ballots?|by-election|nomination)\b/, 'wire-polling-queue'], [/\b(convention|leadership|delegates?)\b/, 'wire-convention-floor'],
  [/\b(campaign|tour|whistle)\b/, 'wire-campaign-bus'], [/\b(resigns?|appoint\w*|announces?|unveils?|names)\b/, 'wire-podium'],
  [/\b(scrum|row|clash|feud|accus\w*|attack\w*)\b/, 'wire-scrum'], [/\b(gas(oline)?|pump|excise)\b/, 'wire-gas-queue'], [/\b(oil|petro|crude)\b/, 'wire-pumpjacks'],
  [/\b(mortgage|housing|homeowners?)\b/, 'wire-housing-street'], [/\b(rates?|inflation|dollar|deficit|bank)\b/, 'wire-bank-front'], [/\b(jobless|layoffs?|unemploy\w*|recession|plant)\b/, 'wire-factory-gate'],
  [/\b(strike|union|wage|picket)\b/, 'wire-picket'], [/\b(fish\w*|wharf|cod)\b/, 'wire-wharf'], [/\b(grain|wheat|prairie|west\w*)\b/, 'wire-grain-train'],
  [/\b(referendum|sovereignty|separat\w*)\b/, 'wire-rally-hall'], [/\b(constitution|first ministers|premiers?)\b/, 'wire-conference-table'],
  [/\b(refugees?|boat people|sponsor\w*)\b/, 'wire-church-basement'], [/\b(embassy|jerusalem|foreign)\b/, 'wire-embassy-gate'], [/\b(pension\w*|seniors?|elderly)\b/, 'wire-pensioners'],
  [/\b(medicare|hospital|health)\b/, 'wire-hospital'], [/\b(acid rain|pollution|lake)\b/, 'wire-dead-lake'], [/\b(cruise|missile|defence|forces)\b/, 'wire-airfield'],
  [/\b(farm\w*)\b/, 'wire-farm-auction'], [/\b(auto|car plant|assembly)\b/, 'wire-assembly-line'], [/\b(commons|house|parliament|vote|budget|government)\b/, 'wire-hill-snow'],
];

/** Every wire slot the papers can use. */
export const WIRE_IDS = [...new Set([...Object.values(ISSUE_PICTURES), ...Object.values(TOPIC_PICTURES), ...WORDS.map((w) => w[1]), 'wire-hill-lawn'])];

const norm = (x) => String(x || '').trim().toLowerCase().replace(/[^a-z_ ]+/g, ' ').replace(/\s+/g, '_');

/** The candidate slots for a story, best first (before de-duplication). */
export function pictureCandidates(story) {
  const s = story || {};
  const out = [];
  if (s.issueId && ISSUE_PICTURES[s.issueId]) out.push(ISSUE_PICTURES[s.issueId]);
  const byTopic = (t) => {
    const k = norm(t);
    if (TOPIC_PICTURES[k]) out.push(TOPIC_PICTURES[k]);
    else for (const part of k.split('_')) if (TOPIC_PICTURES[part]) { out.push(TOPIC_PICTURES[part]); break; }
  };
  // the issue, then the story's topic, then what the headline says, then the kicker and the tag
  byTopic(s.topic);
  const h = String(s.headline || '').toLowerCase();
  for (const [re, id] of WORDS) if (re.test(h)) out.push(id);
  byTopic(s.kicker);
  byTopic(s.tag);
  return [...new Set(out)];
}

/**
 * pictureFor(story, usedIds) -> a wire slot id or null. The first candidate not yet used in this issue; the chosen id
 * is added to usedIds (a Set) so the next story on the page gets another picture.
 */
export function pictureFor(story, usedIds) {
  const used = usedIds instanceof Set ? usedIds : new Set(usedIds || []);
  const id = pictureCandidates(story).find((x) => !used.has(x)) || null;
  if (id && usedIds instanceof Set) usedIds.add(id);
  return id;
}

/**
 * The Hill picture follows the season (the June front page once showed a snowbound Parliament): the snow picture
 * only from December to March, the green lawn the rest of the year. `date` is an ISO date or a Date; without one
 * the id is returned as it is.
 */
export function seasonal(id, date) {
  if (id !== 'wire-hill-snow' && id !== 'wire-hill-lawn') return id;
  const m = date instanceof Date ? date.getMonth() + 1 : Number(String(date || '').slice(5, 7));
  if (!m) return id;
  return m === 12 || m <= 3 ? 'wire-hill-snow' : 'wire-hill-lawn';
}

/** A caption cut to a measure, ending with an ellipsis when cut (at a word boundary). */
export function captionCut(text, max = 140) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '');
  return `${cut}…`;
}
