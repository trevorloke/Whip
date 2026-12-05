// The real 1979 press (owner rule 27, owner-answers-2.md; supersedes D29's "fictional papers"). Every outlet here is a
// real newspaper, magazine, network, show or wire service of the period, taken from the media research
// (tools/content/media-1979.json, the machine twin of data/media-1979.SOURCES.md). Facts (name, city, language,
// owner, founding, closures and renames) come from that research and carry its confidence tags. The game values
// (leaning strength, reach by province, slant, beat, masthead style) are DESIGN values: a reading of each outlet's
// period reputation, used as tone, never as a claim. Mastheads are drawn by ART as ORIGINAL period-style typography,
// never a copy of a real nameplate. Every byline, anchor, host, columnist and cartoonist the game shows is an
// invented person (npcs-fictional.json); every story, headline, column and broadcast is invented fiction under the
// §12.4 real-people and real-organisation rules, and the alternate-history notice stays on every page.
import { readFileSync } from 'node:fs';

export const MEDIA = JSON.parse(readFileSync(new URL('./media-1979.json', import.meta.url), 'utf8'));
const SRC = Object.fromEntries([...MEDIA.newspapers, ...MEDIA.magazines, ...MEDIA.broadcast, ...MEDIA.wire].map((x) => [x.id, x]));

/** The research's confidence for a source entry: verified (two sources), single-source, or ?. */
export function confOf(src) {
  const t = (src?.tags || []).join(' ');
  return /\[verified/.test(t) ? 'verified' : /\[single-source/.test(t) ? 'single-source' : '?';
}

// reach: share of each region's politically attentive public that sees the outlet in a normal week (design, 0–1).
// Keys: national (the Ottawa/elite agenda-setting weight) and province codes.
const ATL = (v) => ({ NL: v, PE: v, NS: v, NB: v });
const WEST = (v) => ({ MB: v, SK: v, AB: v, BC: v });

/**
 * One real outlet. `src` is the research id; game fields follow. lean.party/strength is the design reading of the
 * period leaning (strength 0–1); lean.unity is the Quebec-question stance where it matters.
 */
function R(src, game) {
  const s = SRC[src];
  if (!s) throw new Error(`media: unknown research id ${src}`);
  return {
    id: `O-${src}`,
    name: game.name || s.name,
    kind: game.kind,
    lang: game.lang || s.language || s.lang || 'en',
    city: game.city || s.city || 'Ottawa',
    prov: game.prov || s.province || null,
    real: true,
    sourceId: src,
    stance: game.stance || s.lean || '',
    mastheadStyle: game.mastheadStyle,
    motto: game.motto,
    slant: game.slant,
    beat: game.beat,
    lean: { party: null, strength: 0, ...game.lean, conf: 'design' },
    reach: game.reach,
    start: game.start,
    end: game.end ?? null,
    ...(game.renames ? { renames: game.renames } : {}),
    ...(game.successor ? { successor: game.successor } : {}),
    owner1979: s.owner1979 || s.owner || s.network || null,
    format: game.format || s.format || s.kind || s.frequency || null,
    mastheadNote: 'original period-style typography drawn for AllPol; never the real nameplate' + (s.mastheadStyle ? ` (research brief: ${s.mastheadStyle})` : ''),
    conf: confOf(s),
    sourceTags: s.tags || [],
    designValues: ['lean', 'reach', 'slant', 'beat', 'mastheadStyle', 'motto'],
    ...Object.fromEntries(Object.entries(game).filter(([k]) => ['show', 'network', 'airs', 'frequency', 'reporterId', 'anchorNpcId', 'hostNpcId', 'columnistId', 'gossipColumn', 'slot', 'note'].includes(k))),
  };
}

// Topic vocabulary for beats and lead angles (also leadTopics in templates-text.json).
export const TOPICS = ['house', 'economy', 'energy', 'unity', 'west', 'atlantic', 'social', 'world', 'local', 'player'];

// ORDER MATTERS: engine/press.js and engine/writing.js take the FIRST outlet of each kind as the week's national
// broadsheet, French daily, tabloid, TV network and wire. Keep the Globe, Le Devoir, the Toronto Sun, CBC
// Television (The National) and The Canadian Press first of their kinds.
export const REAL_OUTLETS = [
  // -------------------------------------------------------------------------------- English broadsheets
  R('globe', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Toronto, since 1844', slant: 'establishment', beat: ['economy', 'house', 'energy', 'unity', 'world', 'social'],
    lean: { party: 'PC', strength: 0.3 }, reach: { national: 0.9, ON: 0.55, QC: 0.15, ...ATL(0.1), ...WEST(0.15) }, start: '1844', reporterId: 'fic_murray_fennimore' }),
  R('star', { name: 'The Toronto Star', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Toronto, since 1892', slant: 'liberal_progressive', beat: ['social', 'economy', 'house', 'unity', 'energy'],
    lean: { party: 'LIB', strength: 0.4 }, reach: { national: 0.6, ON: 0.85 }, start: '1892', reporterId: 'fic_anne_marie_kostecki' }),
  R('ocitizen', { name: 'The Ottawa Citizen', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Ottawa, since 1845', slant: 'capital', beat: ['house', 'social', 'economy', 'unity', 'local'],
    lean: { party: 'LIB', strength: 0.15 }, reach: { national: 0.7, ON: 0.2, QC: 0.05 }, start: '1845' }),
  R('ojournal', { name: 'The Ottawa Journal', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Ottawa, since 1885', slant: 'capital', beat: ['house', 'local', 'economy', 'social', 'unity'],
    lean: { party: 'PC', strength: 0.35 }, reach: { national: 0.55, ON: 0.15, QC: 0.03 }, start: '1885-12-10', end: '1980-08-27', successor: 'O-ocitizen',
    reporterId: 'fic_phil_garneau', gossipColumn: 'Gallery Gossip', note: 'Closed by Thomson on 27 Aug 1980, the same day as the Winnipeg Tribune (verified).' }),
  R('gazette', { name: 'The Gazette', kind: 'broadsheet', city: 'Montréal', mastheadStyle: 'broadsheet_classic', motto: 'Montréal, since 1778', slant: 'anglo_quebec', beat: ['unity', 'economy', 'house', 'local', 'social'],
    lean: { party: 'LIB', strength: 0.35, unity: 'federalist' }, reach: { national: 0.35, QC: 0.3 }, start: '1778-06-03' }),
  R('mtlstar', { name: 'The Montreal Star', kind: 'broadsheet', city: 'Montréal', mastheadStyle: 'broadsheet_classic', motto: 'Montréal, since 1869', slant: 'anglo_quebec', beat: ['unity', 'local', 'economy', 'house'],
    lean: { party: 'LIB', strength: 0.25, unity: 'federalist' }, reach: { national: 0.2, QC: 0.15 }, start: '1869-01-16', end: '1979-09-25', successor: 'O-gazette',
    note: 'Ceased publication on 25 Sep 1979 (verified): anglophone Montreal is down to one daily.' }),
  R('chronicle', { name: 'The Chronicle-Herald', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Halifax, Nova Scotia, since 1874', slant: 'atlantic', beat: ['atlantic', 'local', 'economy', 'house', 'energy'],
    lean: { party: 'PC', strength: 0.35 }, reach: { national: 0.15, NS: 0.85, PE: 0.15, NB: 0.1 }, start: '1874', reporterId: 'fic_sandy_macrury',
    note: 'Morning title of a two-title house (The Mail-Star in the evening).' }),
  R('calherald', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Calgary, since 1883', slant: 'western', beat: ['energy', 'west', 'economy', 'house', 'local'],
    lean: { party: 'PC', strength: 0.5 }, reach: { national: 0.2, AB: 0.5, SK: 0.05, BC: 0.03 }, start: '1883-08-31', reporterId: 'fic_ray_dubchak' }),
  R('edjournal', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Edmonton, since 1903', slant: 'western', beat: ['energy', 'west', 'economy', 'local', 'house'],
    lean: { party: 'PC', strength: 0.4 }, reach: { national: 0.1, AB: 0.45 }, start: '1903' }),
  R('wfp', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Winnipeg, since 1872', slant: 'prairie', beat: ['west', 'economy', 'house', 'social', 'local'],
    lean: { party: 'LIB', strength: 0.2 }, reach: { national: 0.25, MB: 0.8, SK: 0.1 }, start: '1872-11-30' }),
  R('wtrib', { name: 'The Winnipeg Tribune', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Winnipeg, since 1890', slant: 'prairie', beat: ['local', 'west', 'social', 'economy'],
    lean: { party: null, strength: 0 }, reach: { national: 0.05, MB: 0.35 }, start: '1890', end: '1980-08-27', successor: 'O-wfp',
    note: 'Closed by Southam on 27 Aug 1980 (verified).' }),
  R('leaderpost', { name: 'The Leader-Post', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Regina, since 1883', slant: 'prairie', beat: ['west', 'economy', 'local', 'house', 'energy'],
    lean: { party: 'LIB', strength: 0.15 }, reach: { national: 0.05, SK: 0.55 }, start: '1883' }),
  R('starphoenix', { name: 'The StarPhoenix', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Saskatoon, since 1902', slant: 'prairie', beat: ['west', 'local', 'economy', 'house'],
    lean: { party: null, strength: 0 }, reach: { national: 0.03, SK: 0.45 }, start: '1902' }),
  R('vsun', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Vancouver, since 1912', slant: 'pacific', beat: ['local', 'economy', 'west', 'house', 'social'],
    lean: { party: 'LIB', strength: 0.2 }, reach: { national: 0.2, BC: 0.65 }, start: '1912-02-12' }),
  R('province', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Vancouver, since 1898', slant: 'pacific', beat: ['local', 'economy', 'social', 'west'],
    lean: { party: null, strength: 0 }, reach: { national: 0.05, BC: 0.45 }, start: '1898' }),
  R('victoria', { name: 'The Daily Colonist', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Victoria, since 1858', slant: 'pacific', beat: ['local', 'economy', 'west', 'house'],
    lean: { party: null, strength: 0 }, reach: { national: 0.03, BC: 0.3 }, start: '1858', renames: [{ date: '1980-09-02', name: 'Times Colonist', conf: 'single-source', note: 'merged with the Victoria Daily Times' }] }),
  R('ptbo', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Peterborough, since 1847', slant: 'regional_en', beat: ['local', 'player', 'economy', 'social', 'house'],
    lean: { party: null, strength: 0 }, reach: { ON: 0.04 }, start: '1847' }),
  R('hamspec', { name: 'The Hamilton Spectator', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Hamilton, since 1846', slant: 'regional_en', beat: ['local', 'economy', 'social', 'house'],
    lean: { party: null, strength: 0 }, reach: { ON: 0.12 }, start: '1846', columnistId: 'fic_ted_wozniak' }),
  R('lfp', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'London, Ontario, since 1849', slant: 'regional_en', beat: ['local', 'economy', 'house', 'social'],
    lean: { party: 'PC', strength: 0.15 }, reach: { ON: 0.1 }, start: '1849-01-02' }),
  R('whig', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Kingston, since 1834', slant: 'regional_en', beat: ['local', 'house', 'economy', 'social'],
    lean: { party: null, strength: 0 }, reach: { ON: 0.05 }, start: '1834' }),
  R('sudbury', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Sudbury, since 1909', slant: 'regional_en', beat: ['local', 'economy', 'social', 'energy'],
    lean: { party: null, strength: 0 }, reach: { ON: 0.04 }, start: '1909' }),
  R('saultstar', { name: 'The Sault Star', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Sault Ste. Marie, Ontario', slant: 'regional_en', beat: ['local', 'economy', 'social'],
    lean: { party: null, strength: 0 }, reach: { ON: 0.03 }, start: null }),
  R('windsor', { name: 'The Windsor Star', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Windsor, since 1888', slant: 'regional_en', beat: ['local', 'economy', 'social', 'world'],
    lean: { party: 'LIB', strength: 0.1 }, reach: { ON: 0.06 }, start: '1888' }),
  R('telegram', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'St. John\'s, since 1879', slant: 'atlantic', beat: ['atlantic', 'local', 'energy', 'economy', 'house'],
    lean: { party: null, strength: 0 }, reach: { national: 0.03, NL: 0.75 }, start: '1879' }),
  R('guardian', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Charlottetown, Prince Edward Island', slant: 'atlantic', beat: ['atlantic', 'local', 'economy', 'house'],
    lean: { party: null, strength: 0 }, reach: { PE: 0.8 }, start: '1870s' }),
  R('telegraphj', { kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', motto: 'Saint John, New Brunswick, since 1862', slant: 'atlantic', beat: ['atlantic', 'economy', 'local', 'house'],
    lean: { party: null, strength: 0 }, reach: { national: 0.03, NB: 0.5 }, start: '1862' }),
  R('timestrans', { name: 'The Moncton Times', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Moncton, New Brunswick', slant: 'atlantic', beat: ['local', 'atlantic', 'economy'],
    lean: { party: null, strength: 0 }, reach: { NB: 0.25 }, start: '1868', renames: [{ date: '1983-01-03', name: 'Times & Transcript', conf: 'single-source', note: 'merged with the Moncton Transcript' }] }),
  R('capebreton', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Sydney, Nova Scotia, since 1901', slant: 'atlantic', beat: ['atlantic', 'local', 'economy', 'social'],
    lean: { party: 'LIB', strength: 0.1 }, reach: { NS: 0.2 }, start: '1901' }),
  R('lethherald', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Lethbridge, since 1905', slant: 'western', beat: ['west', 'local', 'energy', 'economy'],
    lean: { party: 'PC', strength: 0.35 }, reach: { AB: 0.08 }, start: '1905' }),
  R('fpost', { kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', motto: 'Toronto, the business weekly', slant: 'establishment', beat: ['economy', 'energy', 'house', 'world'],
    lean: { party: 'PC', strength: 0.3 }, reach: { national: 0.35, ON: 0.08 }, start: '1907', frequency: 'weekly' }),
  // -------------------------------------------------------------------------------- French dailies
  R('ledevoir', { kind: 'french_daily', city: 'Montréal', mastheadStyle: 'french_daily', motto: 'Montréal, depuis 1910', slant: 'nationalist_fr', beat: ['unity', 'house', 'social', 'economy', 'world'],
    lean: { party: null, strength: 0, unity: 'nationalist' }, reach: { national: 0.6, QC: 0.25, ON: 0.02 }, start: '1910-01', reporterId: 'fic_claudette_vachon' }),
  R('lapresse', { kind: 'french_daily', city: 'Montréal', mastheadStyle: 'french_daily', motto: 'Montréal, depuis 1884', slant: 'federalist_fr', beat: ['unity', 'economy', 'house', 'local', 'social'],
    lean: { party: 'LIB', strength: 0.3, unity: 'federalist' }, reach: { national: 0.45, QC: 0.7, ON: 0.02, NB: 0.02 }, start: '1884' }),
  R('lesoleil', { kind: 'french_daily', city: 'Québec', mastheadStyle: 'french_daily', motto: 'Québec, depuis 1896', slant: 'federalist_fr', beat: ['unity', 'local', 'economy', 'house'],
    lean: { party: 'LIB', strength: 0.1, unity: 'federalist' }, reach: { national: 0.1, QC: 0.35 }, start: '1896' }),
  R('ledroit', { kind: 'french_daily', mastheadStyle: 'french_daily', motto: 'Ottawa, depuis 1913', slant: 'federalist_fr', beat: ['house', 'unity', 'local', 'social'],
    lean: { party: 'LIB', strength: 0.15, unity: 'federalist' }, reach: { national: 0.25, ON: 0.05, QC: 0.08 }, start: '1913-03-27' }),
  R('nouvelliste', { kind: 'french_daily', city: 'Trois-Rivières', mastheadStyle: 'french_daily', motto: 'Trois-Rivières, Mauricie', slant: 'federalist_fr', beat: ['local', 'unity', 'economy'],
    lean: { party: 'LIB', strength: 0.1, unity: 'federalist' }, reach: { QC: 0.1 }, start: '1920' }),
  R('tribune', { kind: 'french_daily', city: 'Sherbrooke', mastheadStyle: 'french_daily', motto: 'Sherbrooke, depuis 1910', slant: 'federalist_fr', beat: ['local', 'unity', 'economy'],
    lean: { party: 'LIB', strength: 0.1, unity: 'federalist' }, reach: { QC: 0.08 }, start: '1910' }),
  R('quotidien', { kind: 'french_daily', city: 'Chicoutimi', mastheadStyle: 'french_daily', motto: 'Saguenay–Lac-Saint-Jean, depuis 1973', slant: 'federalist_fr', beat: ['local', 'unity', 'economy'],
    lean: { party: null, strength: 0 }, reach: { QC: 0.07 }, start: '1973-10-01' }),
  R('evangeline', { kind: 'french_daily', mastheadStyle: 'french_daily', motto: 'Moncton, depuis 1887', slant: 'acadian', beat: ['atlantic', 'local', 'unity', 'social'],
    lean: { party: 'LIB', strength: 0.15 }, reach: { NB: 0.3 }, start: '1887-11-23', end: '1982-09-27', successor: 'O-acadienouvelle',
    note: 'Ceased publication on 27 Sep 1982 (verified).' }),
  // -------------------------------------------------------------------------------- tabloids
  R('tsun', { kind: 'tabloid', mastheadStyle: 'tabloid', motto: 'Toronto, mornings since 1971', slant: 'populist_right', beat: ['economy', 'energy', 'house', 'social', 'world'],
    lean: { party: 'PC', strength: 0.6 }, reach: { national: 0.35, ON: 0.45 }, start: '1971-11-01', columnistId: 'fic_rusty_banfield' }),
  R('jdm', { kind: 'tabloid', lang: 'fr', city: 'Montréal', mastheadStyle: 'tabloid', motto: 'Montréal, depuis 1964', slant: 'populist_fr', beat: ['economy', 'unity', 'house', 'local', 'social'],
    lean: { party: null, strength: 0, unity: 'nationalist-tolerant' }, reach: { national: 0.15, QC: 0.6 }, start: '1964', reporterId: 'fic_gilles_thibodeau' }),
  R('jdq', { kind: 'tabloid', lang: 'fr', city: 'Québec', mastheadStyle: 'tabloid', motto: 'Québec, depuis 1967', slant: 'populist_fr', beat: ['local', 'economy', 'unity'],
    lean: { party: null, strength: 0 }, reach: { QC: 0.25 }, start: '1967' }),
  R('edsun', { kind: 'tabloid', mastheadStyle: 'tabloid', motto: 'Edmonton, since 1978', slant: 'populist_right', beat: ['energy', 'west', 'economy', 'local'],
    lean: { party: 'PC', strength: 0.55 }, reach: { AB: 0.25 }, start: '1978-04-02' }),
  R('albertan', { name: 'The Albertan', kind: 'tabloid', mastheadStyle: 'tabloid', motto: 'Calgary, since 1899', slant: 'western', beat: ['local', 'energy', 'west', 'economy'],
    lean: { party: 'PC', strength: 0.3 }, reach: { AB: 0.15 }, start: '1899', end: '1980-07-31', successor: 'O-calsun',
    note: 'Bought by the Sun group on 31 Jul 1980 and relaunched days later as the Calgary Sun (verified).' }),
  R('calsun', { kind: 'tabloid', mastheadStyle: 'tabloid', motto: 'Calgary, since 1980', slant: 'populist_right', beat: ['energy', 'west', 'economy', 'local'],
    lean: { party: 'PC', strength: 0.6 }, reach: { AB: 0.25 }, start: '1980-08' }),
  R('wsun', { kind: 'tabloid', mastheadStyle: 'tabloid', motto: 'Winnipeg, since 1980', slant: 'populist_right', beat: ['local', 'economy', 'west'],
    lean: { party: 'PC', strength: 0.4 }, reach: { MB: 0.25 }, start: '1980-11-05' }),
  R('dailynews', { name: 'The Daily News', kind: 'tabloid', city: 'Dartmouth', mastheadStyle: 'tabloid', motto: 'Halifax–Dartmouth, since 1974', slant: 'atlantic', beat: ['local', 'atlantic', 'economy'],
    lean: { party: null, strength: 0 }, reach: { NS: 0.15 }, start: '1974' }),
  // -------------------------------------------------------------------------------- community weeklies (riding papers)
  R('bulletin', { kind: 'weekly', mastheadStyle: 'weekly_local', motto: 'Bridgewater, Lunenburg County, since 1888', slant: 'local_weekly', beat: ['local', 'player', 'atlantic'],
    lean: { party: null, strength: 0 }, reach: { NS: 0.04 }, start: '1888', frequency: 'weekly' }),
  R('progressent', { name: 'The Progress Enterprise', kind: 'weekly', city: 'Lunenburg', mastheadStyle: 'weekly_local', motto: 'Lunenburg, since 1876', slant: 'local_weekly', beat: ['local', 'player', 'atlantic'],
    lean: { party: null, strength: 0 }, reach: { NS: 0.02 }, start: '1876', frequency: 'weekly' }),
  R('wproducer', { kind: 'weekly', mastheadStyle: 'weekly_local', motto: 'Saskatoon, the farm weekly since 1923', slant: 'prairie', beat: ['west', 'economy', 'house'],
    lean: { party: 'NDP', strength: 0.2 }, reach: { SK: 0.35, AB: 0.15, MB: 0.15 }, start: '1923-08-24', frequency: 'weekly' }),
  // -------------------------------------------------------------------------------- magazines
  R('macleans', { kind: 'magazine', city: 'Toronto', prov: 'ON', mastheadStyle: 'monthly_magazine', motto: 'Canada\'s weekly newsmagazine', slant: 'magazine', beat: ['house', 'unity', 'economy', 'energy', 'world'],
    lean: { party: null, strength: 0 }, reach: { national: 0.75, ON: 0.25, QC: 0.05, ...ATL(0.15), ...WEST(0.2) }, start: '1905', frequency: 'weekly' }),
  R('lactualite', { kind: 'monthly', city: 'Montréal', prov: 'QC', mastheadStyle: 'monthly_magazine', motto: 'Le magazine des Québécois', slant: 'federalist_fr', beat: ['unity', 'social', 'economy'],
    lean: { party: null, strength: 0, unity: 'federalist' }, reach: { national: 0.2, QC: 0.15 }, start: '1976', frequency: 'monthly' }),
  R('satnight', { kind: 'monthly', city: 'Toronto', prov: 'ON', mastheadStyle: 'monthly_magazine', motto: 'Toronto, since 1887', slant: 'magazine', beat: ['social', 'unity', 'house'],
    lean: { party: 'LIB', strength: 0.15 }, reach: { national: 0.35, ON: 0.05 }, start: '1887', frequency: 'monthly', reporterId: 'fic_dorothy_ames' }),
  R('albertareport', { kind: 'magazine', city: 'Edmonton', prov: 'AB', mastheadStyle: 'monthly_magazine', motto: 'Edmonton, the western weekly', slant: 'western', beat: ['west', 'energy', 'social'],
    lean: { party: 'PC', strength: 0.55 }, reach: { national: 0.05, AB: 0.15 }, start: '1979', frequency: 'weekly' }),
  // -------------------------------------------------------------------------------- the wire
  R('cp', { name: 'The Canadian Press', kind: 'wire', city: 'Toronto', prov: 'ON', mastheadStyle: 'wire_telex', motto: 'National co-operative wire, since 1917', slant: 'wire', beat: ['house', 'economy', 'world', 'energy', 'unity', 'local'],
    lean: { party: null, strength: 0 }, reach: { national: 0.95, NL: 0.5, PE: 0.5, NS: 0.5, NB: 0.5, QC: 0.4, ON: 0.5, MB: 0.5, SK: 0.5, AB: 0.5, BC: 0.5 }, start: '1917', reporterId: 'fic_doug_inkster' }),
  R('southamnews', { kind: 'wire', mastheadStyle: 'wire_telex', motto: 'Ottawa and foreign bureaus', slant: 'wire', beat: ['house', 'economy', 'world', 'unity'],
    lean: { party: null, strength: 0 }, reach: { national: 0.5, ON: 0.15, QC: 0.05, AB: 0.3, MB: 0.2, BC: 0.2 }, start: null }),
  // -------------------------------------------------------------------------------- television
  R('national', { name: 'CBC Television', kind: 'tv', city: 'Toronto', prov: 'ON', lang: 'en', mastheadStyle: 'tv_bulletin', motto: 'The National, weeknights', slant: 'broadcast_en', beat: ['house', 'world', 'economy', 'unity', 'energy'],
    lean: { party: null, strength: 0 }, reach: { national: 0.85, NL: 0.45, PE: 0.45, NS: 0.45, NB: 0.4, QC: 0.1, ON: 0.4, MB: 0.4, SK: 0.45, AB: 0.35, BC: 0.35, YT: 0.5, NT: 0.5 }, start: '1954',
    show: 'The National', network: 'CBC', airs: '11:00 p.m. (10:00 p.m. from 11 Jan 1982)', anchorNpcId: 'fic_gordon_rennick', reporterId: 'fic_bev_tolliver' }),
  R('telejournal', { name: 'Radio-Canada', kind: 'tv', lang: 'fr', city: 'Montréal', prov: 'QC', mastheadStyle: 'tv_bulletin', motto: 'Le Téléjournal, chaque soir', slant: 'broadcast_fr', beat: ['unity', 'house', 'world', 'economy'],
    lean: { party: null, strength: 0 }, reach: { national: 0.55, QC: 0.6, NB: 0.15, ON: 0.03 }, start: '1954-03-22', show: 'Le Téléjournal', network: 'Radio-Canada', airs: 'late evening' }),
  R('ctvnews', { name: 'CTV', kind: 'tv', city: 'Toronto', prov: 'ON', lang: 'en', mastheadStyle: 'tv_bulletin', motto: 'CTV National News, nightly', slant: 'broadcast_en', beat: ['house', 'economy', 'world', 'social'],
    lean: { party: null, strength: 0 }, reach: { national: 0.6, ON: 0.35, ...ATL(0.3), ...WEST(0.3) }, start: '1962-09-24', show: 'CTV National News', network: 'CTV', airs: '11:00 p.m.', reporterId: 'fic_hal_pruett' }),
  // -------------------------------------------------------------------------------- radio
  R('aih', { name: 'CBC Radio', kind: 'radio', city: 'Toronto', prov: 'ON', lang: 'en', mastheadStyle: 'radio_open_line', motto: 'As It Happens, weeknights', slant: 'broadcast_en', beat: ['world', 'house', 'social', 'local'],
    lean: { party: null, strength: 0 }, reach: { national: 0.55, ON: 0.15, ...ATL(0.15), ...WEST(0.15) }, start: '1968', show: 'As It Happens', network: 'CBC Radio', airs: 'weeknights, 6:30 p.m.' }),
  R('morningside', { name: 'CBC Radio', kind: 'radio', city: 'Toronto', prov: 'ON', lang: 'en', mastheadStyle: 'radio_open_line', motto: 'Morningside, weekday mornings', slant: 'broadcast_en', beat: ['social', 'unity', 'local', 'house'],
    lean: { party: null, strength: 0 }, reach: { national: 0.5, ON: 0.15, ...ATL(0.2), ...WEST(0.15) }, start: '1976-09-20', end: '1997', show: 'Morningside', network: 'CBC Radio', airs: 'weekdays, 9:00 a.m.' }),
  R('thehouse', { name: 'CBC Radio', kind: 'radio', city: 'Ottawa', prov: 'ON', lang: 'en', mastheadStyle: 'radio_open_line', motto: 'The House, Saturday mornings', slant: 'broadcast_en', beat: ['house', 'economy', 'unity'],
    lean: { party: null, strength: 0 }, reach: { national: 0.45, ON: 0.05 }, start: '1977-10-22', show: 'The House', network: 'CBC Radio', airs: 'Saturday mornings' }),
];

// Successors that start after the game opens (so a closure has somewhere to point).
REAL_OUTLETS.push({
  id: 'O-acadienouvelle', name: 'L\'Acadie Nouvelle', kind: 'french_daily', lang: 'fr', city: 'Caraquet', prov: 'NB', real: true, sourceId: null,
  stance: 'the new Acadian daily', mastheadStyle: 'french_daily', motto: 'Caraquet, depuis 1984', slant: 'acadian', beat: ['atlantic', 'local', 'social'],
  lean: { party: null, strength: 0, conf: 'design' }, reach: { NB: 0.25 }, start: '1984-06-06', end: null, owner1979: null, format: 'daily',
  mastheadNote: 'original period-style typography drawn for AllPol; never the real nameplate', conf: 'single-source', sourceTags: ['[single-source: frwiki L\'Acadie Nouvelle] (media-1979 events)'],
  designValues: ['lean', 'reach', 'slant', 'beat', 'mastheadStyle', 'motto'],
});

// ------------------------------------------------------------------------------------------------ riding papers
// The paper each riding reads for its local news (the feed's riding page). Research ridingMedia first; otherwise the
// nearest real daily by city and language (design). Territories have no researched paper: they fall back to
// localPatterns (a generic, unbranded "community paper").
const RULES = [
  // [province, test on the riding name or id, outlet id]
  ['NS', /South Shore/, 'O-bulletin'], ['NS', /Cape Breton/, 'O-capebreton'], ['NS', /./, 'O-chronicle'],
  ['NL', /./, 'O-telegram'], ['PE', /./, 'O-guardian'],
  ['NB', /^(Gloucester|Madawaska|Restigouche)/, 'O-evangeline'], ['NB', /^(Moncton|Westmorland)/, 'O-timestrans'], ['NB', /./, 'O-telegraphj'],
  ['QC', /^(Hull|Gatineau|Pontiac)/, 'O-ledroit'],
  ['QC', /^(Charlesbourg|Langelier|Louis-Hébert|Montmorency|Québec-Est|Lévis|Portneuf|Bellechasse|Lotbinière|Beauce|Charlevoix|Kamouraska|Rimouski|Matapédia|Gaspé|Bonaventure|Manicouagan)/, 'O-lesoleil'],
  ['QC', /^(Trois-Rivières|Champlain|Saint-Maurice|Berthier)/, 'O-nouvelliste'],
  ['QC', /^(Sherbrooke|Richmond|Mégantic|Frontenac)/, 'O-tribune'],
  ['QC', /^(Chicoutimi|Jonquière|Lac-Saint-Jean|Roberval)/, 'O-quotidien'],
  ['ON', /^Peterborough$/, 'O-ptbo'], ['ON', /^(Ottawa—Vanier|Glengarry)/, 'O-ledroit'], ['ON', /^(Ottawa|Nepean|Lanark)/, 'O-ocitizen'],
  ['ON', /^(Hamilton|Burlington)/, 'O-hamspec'], ['ON', /^(London|Lambton|Elgin|Oxford|Huron|Perth)/, 'O-lfp'], ['ON', /^(Windsor|Essex|Kent$)/, 'O-windsor'],
  ['ON', /^(Kingston|Hastings|Prince Edward|Leeds)/, 'O-whig'], ['ON', /^(Sudbury|Nickel Belt)/, 'O-sudbury'], ['ON', /^(Sault|Algoma)/, 'O-saultstar'], ['ON', /./, 'O-star'],
  ['MB', /./, 'O-wfp'],
  ['SK', /^(Saskatoon|Prince Albert|Humboldt|Kindersley|The Battlefords)/, 'O-starphoenix'], ['SK', /./, 'O-leaderpost'],
  ['AB', /^(Calgary|Bow River|Crowfoot|Red Deer)/, 'O-calherald'], ['AB', /^(Lethbridge|Medicine Hat)/, 'O-lethherald'], ['AB', /./, 'O-edjournal'],
  ['BC', /^(Victoria|Esquimalt|Cowichan|Nanaimo|Comox)/, 'O-victoria'], ['BC', /./, 'O-vsun'],
];
/** {ridingId: outletId} for every riding with a researched or nearest real paper. */
export function ridingPapers(ridings) {
  const out = {};
  for (const r of ridings) {
    if (r.prov === 'QC' && r.language === 'anglophone') { out[r.id] = 'O-gazette'; continue; }
    const rule = RULES.find(([p, re]) => p === r.prov && re.test(r.name));
    if (rule) out[r.id] = rule[2];
    else if (r.prov === 'QC') out[r.id] = 'O-lapresse';
  }
  return out;
}
// The three quick starts (owner): Peterborough → the Examiner; Calgary South → the Herald; South Shore → the Bulletin
// (its weekly), with the Halifax Chronicle-Herald as the provincial daily.
export const QUICK_START_PAPERS = { Peterborough: 'O-ptbo', 'Calgary South': 'O-calherald', 'South Shore': 'O-bulletin' };

// ------------------------------------------------------------------------------------------------ the media calendar
// Dated media events in the calendar shape (calendar-1979-1990.json events), from the research's dated events.
// Only dated, sourced events; `type: 'mediaEvent'`. The engine can merge these into its calendar; outlets also carry
// start/end/renames so a closed paper stops appearing.
export const MEDIA_CALENDAR = [
  { date: '1979-09-25', topic: 'closure', outletIds: ['O-mtlstar'], title: 'The Montreal Star ceases publication; anglophone Montreal is down to one daily', confidence: 'verified', sources: ['The Montreal Star', 'Royal Commission on Newspapers'] },
  { date: '1980-01', topic: 'ownership', outletIds: ['O-globe', 'O-wfp', 'O-ojournal', 'O-victoria', 'O-albertan', 'O-lethherald'], title: 'Thomson Newspapers buys FP Publications', confidence: 'verified', sources: ['Royal Commission on Newspapers', 'Thomson Corporation', 'The Globe and Mail'] },
  { date: '1980-07-31', topic: 'ownership', outletIds: ['O-albertan', 'O-calsun'], title: 'The Sun group buys The Albertan; it is relaunched days later as the Calgary Sun', confidence: 'verified', sources: ['Sun Media', 'Calgary Sun'] },
  { date: '1980-08-27', topic: 'closure', outletIds: ['O-ojournal', 'O-wtrib'], title: 'Same-day closures: the Ottawa Journal and the Winnipeg Tribune cease publication', confidence: 'verified', sources: ['Ottawa Journal', 'The Winnipeg Tribune', 'Royal Commission on Newspapers'] },
  { date: '1980-09-02', topic: 'merger', outletIds: ['O-victoria'], title: 'The Victoria Daily Times and the Daily Colonist merge as the Times Colonist', confidence: 'single-source', sources: ['Times Colonist'] },
  { date: '1980-09-03', topic: 'inquiry', outletIds: [], title: 'The Royal Commission on Newspapers (the Kent Commission) is appointed', confidence: 'verified', sources: ['Royal Commission on Newspapers'] },
  { date: '1980-11-05', topic: 'launch', outletIds: ['O-wsun'], title: 'The Winnipeg Sun publishes its first edition', confidence: 'single-source', sources: ['Winnipeg Sun'] },
  { date: '1982-01-11', topic: 'schedule', outletIds: ['O-national'], title: 'CBC moves The National to 10 p.m., followed by The Journal', confidence: 'verified', sources: ['The Journal (Canadian TV program)', 'The National (TV program)'] },
  { date: '1982-09-27', topic: 'closure', outletIds: ['O-evangeline'], title: 'L\'Évangéline ceases publication; Acadian New Brunswick loses its daily', confidence: 'verified', sources: ['L\'Évangéline'] },
  { date: '1983-01-03', topic: 'merger', outletIds: ['O-timestrans'], title: 'The Moncton Times and Transcript merge', confidence: 'single-source', sources: ['Times & Transcript'] },
  { date: '1984-06-06', topic: 'launch', outletIds: ['O-acadienouvelle'], title: 'L\'Acadie Nouvelle begins publishing in Caraquet', confidence: 'single-source', sources: ['fr: L\'Acadie Nouvelle'] },
].map((e, i) => ({ ...e, type: 'mediaEvent', scope: 'national', id: `${e.date}-mediaEvent-${String(i + 1).padStart(3, '0')}` }));

// ------------------------------------------------------------------------------------------------ lead angles
// Each outlet leads with a DIFFERENT story every week, chosen by its beat and worded in its slant (the same-headline
// bug). leadTopics maps code's stories to topics; leadAngles[slant][topic] are desk-mode headline banks (≤ 12 words,
// invented, in the outlet's register; {title} is the story's own title). The GM writes its own in live play.
export const LEAD_TOPICS = {
  byAnchorDomain: { government: 'house', parliament: 'house', ceremony: 'house', death: 'house', byelection: 'house', leadership: 'house', confidence: 'house', election: 'house',
    budget: 'economy', immigration: 'social', provincial: 'local', disaster: 'local', external: 'world', quebec: 'unity' },
  byIssue: { embassy: 'world', boat_people: 'social', petro_can: 'energy', mortgage_deductibility: 'economy', oil_pricing: 'energy', gas_tax: 'energy', referendum: 'unity',
    inflation_rates: 'economy', freedom_of_information: 'house', unemployment: 'economy', fisheries: 'atlantic', west_alienation: 'west' },
  conf: 'design',
};
export const LEAD_ANGLES = {
  establishment: {
    house: ['Minority arithmetic hangs over the Commons', 'Clark government tests its margin again', 'Ottawa counts heads before the next vote', '{title}: the Commons weighs the cost'],
    economy: ['Rates climb; Bay Street wants a plan', 'Dollar slips as Ottawa ponders restraint', 'Deficit fears shadow the budget talk', '{title}: markets watch Ottawa'],
    energy: ['Oil price talks stall between Ottawa and Edmonton', 'Petro-Canada\'s future divides the cabinet', 'Energy bill looms for consumers and provinces'],
    unity: ['Referendum question sharpens the federal debate', 'Ottawa weighs its answer to Quebec'],
    world: ['Canada recalibrates abroad', '{title}: Ottawa\'s careful response'],
    social: ['Sponsorship drive outpaces Ottawa\'s quota', 'Pension costs set to climb'],
    west: ['Western grievances test the national consensus'], atlantic: ['Fisheries policy under review in Ottawa'],
    generic: ['Parliament braces for a difficult season', 'Cabinet weighs its options'],
  },
  liberal_progressive: {
    house: ['Can this government last the winter?', 'Minority Tories gamble with your money', '{title}: who pays?'],
    economy: ['Young families squeezed as rates soar', 'Mortgage relief: promise or mirage?', 'Jobless lines grow while Ottawa argues', 'Your grocery bill, explained'],
    energy: ['Gas hike would hit Ontario hardest', 'Keep Petro-Canada Canadian, critics say', 'Who wins if Petro-Can is sold?'],
    unity: ['Quebec and the rest of us: time to talk', 'One country, two conversations'],
    social: ['Churches open their doors to refugee families', 'Seniors wait as pension cheques lag', 'The families behind the boat-people headlines'],
    world: ['Embassy promise costs Canadian jobs', '{title}: what it means here'],
    west: ['West feels shut out, and says so'], atlantic: ['Outports wait on Ottawa\'s fish plan'],
    generic: ['Ontario asks: who is minding the store?', 'A capital at odds with its voters'],
  },
  populist_right: {
    house: ['GRITS PLOT, TORIES SWEAT', 'SIX CRÉDITISTES HOLD THE COUNTRY HOSTAGE', 'CLARK\'S KNIFE-EDGE'],
    economy: ['RATES SOAR AGAIN!', 'TAXMAN COMETH', 'YOUR DOLLAR SHRINKS', 'MORTGAGE PAIN: WHERE\'S THE RELIEF?'],
    energy: ['18 CENTS MORE AT THE PUMP?', 'SELL PETRO-CAN!', 'GAS GOUGE'],
    unity: ['RENÉ\'S RIDDLE', 'QUEBEC QUESTION: SAY NO'],
    social: ['WHO\'S PAYING FOR IT?', 'PENSION CHEQUES LATE AGAIN'],
    world: ['EMBASSY FLIP-FLOP', 'HOSTAGE CRISIS: OUR PEOPLE SAFE?'],
    west: ['THE WEST WANTS IN'], atlantic: ['WHARF WAR'],
    generic: ['OTTAWA AT IT AGAIN', 'MPs\' PERKS UNDER FIRE', 'HILL CIRCUS'],
  },
  capital: {
    house: ['Hill braced for a long night of votes', 'House leaders haggle over the order paper', 'Whips count noses as members drift home', '{title}: a Hill-eye view'],
    economy: ['Restraint talk unsettles the public service', 'Treasury Board eyes the payroll'],
    social: ['Capital charities stretched by sponsorship rush'], unity: ['Bilingual service on the line in Ottawa-Hull'],
    local: ['Hull and Ottawa square off over federal jobs', 'Transit, bridges and the federal purse'],
    generic: ['Public servants wait on the new government', 'Parliament Hill, week in review'],
  },
  anglo_quebec: {
    unity: ['Anglophones watch the referendum clock', 'Business wary as the question nears', '{title}: Montreal reacts'],
    economy: ['Head offices weigh their next move', 'Montreal jobs, Ottawa promises'],
    house: ['Quebec Tories count on a thin bench'], local: ['West Island worries, downtown shrugs'],
    generic: ['Montreal watches Ottawa, and Quebec City'],
  },
  atlantic: {
    atlantic: ['Fish quotas: Ottawa promises, plants wait', 'Who got the wharf?', 'DREE money: where did it go?', 'Offshore oil: whose is it?'],
    economy: ['Maritime jobless rate highest in the land', 'Freight rates squeeze island shippers'],
    house: ['Maritime members hold the balance', '{title}: what it means down home'],
    energy: ['Fuel bills climb as winter nears'], local: ['Harbour town waits on federal word'],
    generic: ['Down home, Ottawa looks far away'],
  },
  western: {
    energy: ['World price or bust, oilpatch tells Ottawa', 'Ottawa eyes Alberta\'s oil money', 'Pricing talks: Alberta holds firm', 'Petro-Can sale cheered in the oilpatch'],
    west: ['West wants in, not out', 'Freight rates and the Crow: farmers fume', 'Calgary to Ottawa: listen'],
    economy: ['Boomtown rents soar as the province grows', 'Interest rates bite the builders'],
    house: ['Western Tories carry the government\'s weight', '{title}: the view from the foothills'],
    local: ['City growth outpaces its roads'], generic: ['Ottawa is a long way from here'],
  },
  prairie: {
    west: ['Grain cars short again', 'The Crow rate: hands off, farmers say', 'Prairie members want a seat at the table'],
    economy: ['Farm costs up, wheat prices flat', 'Rates squeeze the family farm'],
    energy: ['Potash, oil and Ottawa\'s share'], house: ['{title}: what the Prairies make of it'],
    local: ['Main Street waits on the harvest'], generic: ['From the Prairies, a wary eye on Ottawa'],
  },
  pacific: {
    west: ['B.C. wants its voice heard in Ottawa', 'Coast to Ottawa: we are not a branch plant'],
    economy: ['Housing costs soar on the coast', 'Lumber mills watch the dollar'],
    local: ['Ferry fares, fish and federal money'], house: ['{title}: a Pacific view'],
    generic: ['Ottawa is three time zones away'],
  },
  regional_en: {
    local: ['Plant workers wait for word', 'Council wants federal help for the bridge', 'Main Street merchants feel the pinch', 'Hospital board writes Ottawa again'],
    player: ['Our MP in Ottawa: the first months', 'Local member speaks up in the Commons', 'MP back in the riding, hears from voters'],
    economy: ['Rates hit local home builders', 'Layoff notices at the plant gate'],
    house: ['What the minority means for us', '{title}: our member\'s vote'],
    social: ['Churches sponsor refugee families'], energy: ['Heating bills climb as winter nears'],
    generic: ['City council and Ottawa trade letters'],
  },
  local_weekly: {
    local: ['Fall fair draws record crowd', 'Legion honours its veterans', 'Wharf repairs: still waiting', 'Council wants federal help for the road'],
    player: ['Our member home for the weekend', 'MP\'s office swamped with cases', 'Member hears from the fishermen'],
    atlantic: ['Lobster season opens with worry over prices', 'Plant workers wait on quotas'],
    generic: ['A busy week in the county'],
  },
  nationalist_fr: {
    unity: ['La question référendaire se précise', 'Ottawa et le Québec : le dialogue de sourds', 'Souveraineté-association : le débat s\'engage', '{title} : la réponse du Québec'],
    house: ['Le gouvernement minoritaire sur la corde raide', 'Les créditistes, arbitres d\'un Parlement fragile'],
    economy: ['Les taux d\'intérêt freinent le Québec', 'Le chômage, angle mort d\'Ottawa'],
    social: ['L\'accueil des réfugiés, une affaire de cœur'], world: ['Politique étrangère : Ottawa hésite'],
    generic: ['Ottawa cherche sa voix au Québec'],
  },
  federalist_fr: {
    unity: ['Le Non s\'organise', 'Le fédéralisme renouvelé, version Ottawa', '{title} : ce qu\'en pensent les Québécois'],
    economy: ['L\'essence va coûter plus cher', 'Hypothèques : le crédit promis tarde', 'Le dollar glisse encore'],
    house: ['Ottawa compte ses votes', 'Les créditistes font monter les enchères'],
    local: ['La région réclame sa part', 'Les maires écrivent à Ottawa'], social: ['Les familles réfugiées arrivent en région'],
    generic: ['Une semaine chargée sur la colline'],
  },
  populist_fr: {
    economy: ['L\'ESSENCE MONTE ENCORE!', 'LES TAUX FONT MAL', 'VOTRE PAIE FOND'],
    unity: ['LE GRAND DÉBAT', 'OUI OU NON?'], house: ['LES CRÉDITISTES TIENNENT LE PAYS', 'OTTAWA EN CRISE'],
    local: ['MONTRÉAL ATTEND TOUJOURS'], social: ['PENSIONS : ENCORE EN RETARD'],
    generic: ['LES GROS CHARS DES MINISTRES', 'OTTAWA, ÇA COÛTE CHER'],
  },
  acadian: {
    atlantic: ['Les pêcheurs acadiens attendent Ottawa', 'Quotas : la Péninsule s\'inquiète'],
    unity: ['L\'Acadie regarde le référendum'], local: ['Le Nord-Est réclame des emplois'], generic: ['L\'Acadie et Ottawa'],
  },
  wire: {
    house: ['Commons votes tonight on opposition motion', 'Government survives another division', '{title}'],
    economy: ['Bank rate rises; dollar falls', 'Inflation edges up, Statistics Canada says'],
    world: ['{title}', 'External Affairs monitors situation'], energy: ['Federal-provincial oil talks resume'],
    generic: ['OTTAWA (CP): Parliament sits late'],
  },
  broadcast_en: {
    house: ['The minority government faces another test tonight', '{title}'], economy: ['Interest rates climb again'],
    world: ['{title}'], generic: ['A long day on Parliament Hill'],
  },
  broadcast_fr: { unity: ['Le référendum au cœur des débats'], house: ['Ottawa : la minorité tient bon'], generic: ['Sur la colline parlementaire ce soir'] },
  magazine: {
    house: ['Inside the minority: how long can it last?', 'The new boys of Ottawa'], unity: ['Quebec: the year of decision'],
    economy: ['The squeeze: why everything costs more'], energy: ['The oil war nobody wants'], generic: ['Ottawa\'s season of uncertainty'],
  },
};
