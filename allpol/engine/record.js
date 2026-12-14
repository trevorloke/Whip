// The career record: offices and roles a character held before the game (and, for a mayor or a provincial member,
// holds now). One structure that everything reads: the biography, the sheet, the world's own record, the people the
// record implies, the press's description of the player and the game master's brief.
//
// The fixed rule that keeps every life plausible: governments, banners and election years stay exactly as they
// were; only the person in the chair changes. A Premier's banner is therefore the party that governed that province
// in those years, and the real figures of the time become predecessors, successors, colleagues and opponents.
// Nothing is ever invented about a real person beyond the office they held and where they stood.
import { OFFICES, BANNERS, PROV_PARTIES, CIVIC_BANNERS, PREMIERS, FED_GOVERNMENTS, MAYORS, PROV_NAME, PROV_ADJ, PROV_SINCE, MEMBER_ABBR, LEGISLATURE, CAPITAL, PORTFOLIOS, SCALES, KNOWN_FOR, BIG_CITIES, placeOf } from './rules/offices.js';
import { PARTY_INFO } from './rules/creation.js';

import { GAME_YEAR, START_YEAR } from './gameyear.js';
export { GAME_YEAR };
export const MAX_ENTRIES = 6;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cap1 = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const yearsOf = (e) => Math.max(0, (e.to ?? GAME_YEAR) - e.from);
const span = (e) => (e.to == null ? `since ${e.from}` : e.to === e.from ? `in ${e.from}` : `${e.from}–${String(e.to).slice(2)}`);
export const spanLong = (e) => (e.to == null ? `since ${e.from}` : e.to === e.from ? `in ${e.from}` : `from ${e.from} to ${e.to}`);
export const officeDef = (kind) => OFFICES[kind] || null;
/** The year of birth a position suggests until the player says otherwise (shown, and editable, in the builder). */
export const BORN_DEFAULT = Object.freeze({ mp: 1937, candidate: 1941, senator: 1921, staffer: 1946, organiser: 1939, media: 1943, mla: 1935, mayor: 1930, lobbyist: 1932, union: 1930, business: 1928 });
const bornOf = (c) => +c.life?.born || (c.age ? GAME_YEAR - c.age : null) || +c.born || (BORN_DEFAULT[c.position] ? BORN_DEFAULT[c.position] + GAME_YEAR - START_YEAR : null) || GAME_YEAR - 40;
const fedLabel = (p) => PARTY_INFO[p]?.label || p;
/** The banner as words ("Progressive Conservative", "non-partisan"). */
export const bannerLabel = (b) => BANNERS[b]?.short || (PARTY_INFO[b]?.short) || '';

// ------------------------------------------------------------------------------------------------ banners and governments
/** Who governed a province in a year: {name, from, to, party} (the Premier of the day). */
export function premierIn(prov, year) {
  const row = (PREMIERS[prov] || []).find(([, f, t]) => year >= f && year < (t ?? 9999));
  return row ? { name: row[0], from: row[1], to: row[2], party: row[3] } : null;
}
/** The governing party's whole spell around a year: {party, from, to}. */
export function governmentIn(prov, year) {
  const list = PREMIERS[prov] || [];
  const i = list.findIndex(([, f, t]) => year >= f && year < (t ?? 9999));
  if (i < 0) return null;
  let a = i, b = i;
  while (a > 0 && list[a - 1][3] === list[i][3]) a--;
  while (b < list.length - 1 && list[b + 1][3] === list[i][3]) b++;
  return { party: list[i][3], from: list[a][1], to: list[b][2] };
}
const fedGovernmentIn = (year) => { const r = FED_GOVERNMENTS.find(([, f, t]) => year >= f && year < t); return r ? { party: r[0], from: r[1], to: r[2], pm: r[3] } : null; };
/** Banners a holder of this office could have carried, in that place and those years. */
export function bannersFor(e) {
  const d = OFFICES[e.kind];
  if (!d) return [];
  const from = +e.from || GAME_YEAR - 6, to = e.to ?? GAME_YEAR;
  if (d.banner === 'none') return [];
  if (d.banner === 'fed') return ['PC', 'LIB', 'NDP', 'SC'];
  if (d.banner === 'civic') { const civic = CIVIC_BANNERS[e.place]; return civic ? civic.filter(([, f, t]) => from <= (t ?? 9999) && to >= f).map(([b]) => b) : ['NONE']; }
  return (PROV_PARTIES[e.prov] || []).filter(([, f, t]) => from <= (t ?? 9999) && to >= f).map(([b]) => b);
}

// ------------------------------------------------------------------------------------------------ titles
const lc1 = (s) => String(s || '').replace(/^the /i, '');
/** The office as a clause ("mayor of Brandon", "Premier of Manitoba", "MLA for Brandon"). */
export function titleOf(e) {
  const d = OFFICES[e.kind];
  if (!d) return String(e.title || 'office holder');
  const P = PROV_NAME[e.prov] || '', place = String(e.place || '').trim(), t = String(e.title || '').trim();
  const pf = e.portfolio ? String(e.portfolio) : '';
  switch (e.kind) {
    case 'trustee': return `school trustee${place ? ` in ${place}` : ''}`;
    case 'councillor': return `${e.prov === 'QC' ? 'city councillor' : placeOf(e.prov, place)?.kind === 'town' ? 'councillor' : 'alderman'}${place ? ` in ${place}` : ''}`;
    case 'reeve': return `reeve${place ? ` of ${place}` : ''}`;
    case 'mayor': return `mayor${place ? ` of ${place}` : ''}`;
    case 'member': return `${MEMBER_ABBR[e.prov] || 'MLA'}${place ? ` for ${place}` : ''}`;
    case 'minister': return pf ? `${PROV_ADJ[e.prov] || ''} minister of ${lc1(pf)}`.trim() : `${PROV_ADJ[e.prov] || 'provincial'} cabinet minister`;
    case 'opposition': return `Leader of the Opposition in ${P}`;
    case 'premier': return `Premier of ${P}`;
    case 'party_leader': return `leader of the ${PROV_ADJ[e.prov] || ''} ${BANNERS[e.banner]?.short || 'party'}${/party|credit|nationale|québécois|coalition/i.test(BANNERS[e.banner]?.short || '') ? '' : 's'}`.replace(/\s+/g, ' ');
    case 'former_mp': return `Member of Parliament${place ? ` for ${place}` : ''}`;
    case 'senator': return 'Senator';
    case 'parl_sec': return `parliamentary secretary${pf ? ` to the Minister of ${lc1(pf)}` : ''}`;
    case 'fed_minister': return pf ? `Minister of ${lc1(pf)}` : 'minister of the Crown';
    case 'riding_president': return `president of the ${place ? `${place} ` : ''}riding association`;
    case 'party_president': return `president of the ${fedLabel(e.banner)} party in ${P}`;
    case 'national_president': return `national president of the ${fedLabel(e.banner)} party`;
    case 'union_head': return `president of ${t || 'the union local'}${place && !t.includes(place) ? ` in ${place}` : ''}`;
    case 'business_head': return `president of ${t || `the ${place || 'local'} Board of Trade`}`;
    case 'farm_head': return `president of ${t || 'the farm organisation'}`;
    case 'officer': return `${t || 'an officer in the Canadian Army'}`;
    case 'broadcaster': return `broadcaster${t ? ` at ${t}` : ''}${place ? ` in ${place}` : ''}`;
    case 'editor': return `editor of ${t || placeOf(e.prov, place)?.paper || 'the local paper'}`;
    case 'professor': return `professor${t ? ` at ${t}` : place ? ` in ${place}` : ''}`;
    case 'clergy': return `${t || 'minister'}${place ? ` in ${place}` : ''}`;
    case 'chief': return `chief${t ? ` of ${t}` : place ? ` at ${place}` : ''}`;
    case 'crown': return `Crown prosecutor${place ? ` in ${place}` : ''}`;
    case 'mandarin': return `${t || 'a senior official'}${pf ? ` at ${lc1(pf)}` : ''}`;
    case 'coop': return `director of ${t || `the ${place || 'local'} ${e.prov === 'QC' ? 'caisse populaire' : 'co-operative'}`}`;
    default: return `${t || 'office holder'}${place && !t.includes(place) ? ` in ${place}` : ''}`;
  }
}
/** Suggested names for the body a union, business or farm leader headed, by place and scale. */
export function bodyNames(e) {
  const P = PROV_NAME[e.prov] || '', place = e.place || CAPITAL[e.prov] || '';
  if (e.kind === 'union_head') return e.scale === 'national' ? ['the Canadian Labour Congress', 'the United Steelworkers in Canada', 'the Canadian Union of Public Employees'] : e.scale === 'provincial' ? [`the ${PROV_ADJ[e.prov]} Federation of Labour`, e.prov === 'QC' ? 'the Confédération des syndicats nationaux' : `the ${PROV_ADJ[e.prov]} Government Employees' Union`] : [`the Steelworkers local in ${place}`, `the ${place} and District Labour Council`, `the woodworkers' local in ${place}`, `the fishermen's union local in ${place}`];
  if (e.kind === 'business_head') return e.scale === 'national' ? ['the Canadian Chamber of Commerce', 'the Canadian Manufacturers\' Association', 'the Canadian Federation of Independent Business'] : e.scale === 'provincial' ? [`the ${PROV_ADJ[e.prov]} Chamber of Commerce`] : [e.prov === 'QC' ? `the Chambre de commerce de ${place}` : `the ${place} Board of Trade`, `the ${place} Chamber of Commerce`];
  if (e.kind === 'farm_head') return ({ SK: ['the Saskatchewan Wheat Pool', 'the Saskatchewan Federation of Agriculture'], MB: ['Manitoba Pool Elevators', 'the Manitoba Farm Bureau'], AB: ['Unifarm', 'the Alberta Wheat Pool'], ON: ['the Ontario Federation of Agriculture', 'the Ontario Milk Marketing Board'], QC: ['the Union des producteurs agricoles', 'the Coopérative fédérée'], BC: ['the B.C. Federation of Agriculture', 'B.C. Tree Fruits'], PE: ['the P.E.I. Potato Marketing Board', 'the P.E.I. Federation of Agriculture'] }[e.prov] || [`the ${PROV_ADJ[e.prov] || P} Federation of Agriculture`]).concat(e.scale === 'national' ? ['the National Farmers Union', 'the Canadian Federation of Agriculture'] : []);
  if (e.kind === 'officer') return ['an officer in the Canadian Army', 'an officer in the Royal Canadian Navy', 'an officer in the Royal Canadian Air Force', 'a colonel in the militia'];
  if (e.kind === 'clergy') return e.prov === 'QC' ? ['parish priest', 'minister'] : ['United Church minister', 'Anglican rector', 'parish priest', 'Presbyterian minister', 'Baptist pastor', 'rabbi', 'Mennonite pastor'];
  if (e.kind === 'mandarin') return ['an assistant deputy minister', 'a deputy minister', 'a senior official'];
  return [];
}
/** How the press and the House describe the player ("the former mayor of Brandon"): the weightiest office. */
export function styleAs(record) {
  const list = (record || []).filter((e) => OFFICES[e.kind]);
  if (!list.length) return '';
  const top = list.slice().sort((a, b) => officeWeight(b) - officeWeight(a) || (b.to ?? 9999) - (a.to ?? 9999))[0];
  if (officeWeight(top) < 6) return '';
  let t = titleOf(top);
  if (top.kind === 'officer') return top.to == null ? t : `${t.replace(/^an? /, 'a former ')}`;
  if (top.kind === 'minister') t = `${PROV_ADJ[top.prov] || 'provincial'} cabinet minister`;
  if (top.kind === 'fed_minister') t = 'cabinet minister';
  if (top.kind === 'former_mp') t = 'MP';
  if (top.kind === 'senator') t = 'senator';
  if (top.kind === 'mandarin') t = 'senior civil servant';
  if (top.kind === 'clergy' || top.kind === 'professor' || top.kind === 'other') t = t.replace(/^an? /, '');
  return top.to == null ? `the ${t}` : `the former ${t}`;
}

// ------------------------------------------------------------------------------------------------ weight
/** An office's weight: its rank, the size of the place or body, the years in it, and how long ago it ended. */
export function officeWeight(e) {
  const d = OFFICES[e.kind];
  if (!d) return 0;
  let w = d.weight;
  if (e.kind === 'mayor') { const pk = placeOf(e.prov, e.place)?.kind; w = BIG_CITIES.includes(e.place) ? d.bigWeight : ['city', 'capital'].includes(pk) ? d.cityWeight : d.weight; }
  if (d.scale && SCALES[e.scale]) w *= SCALES[e.scale].mult;
  w *= 0.8 + Math.min(10, yearsOf(e)) * 0.04;
  const ended = e.to ?? GAME_YEAR;
  w *= ended >= 1974 ? 1 : ended >= 1965 ? 0.8 : 0.6;
  return Math.round(w * 10) / 10;
}
/** The stature a whole record carries: the heaviest office, half the next, a quarter of the rest. 0 for a newcomer. */
export function stature(record) {
  const ws = (record || []).map(officeWeight).filter((w) => w > 0).sort((a, b) => b - a);
  return Math.round(clamp(ws.reduce((s, w, i) => s + w * (i === 0 ? 1 : i === 1 ? 0.5 : 0.25), 0), 0, 100));
}
/** What is expected of someone with that stature: 0 nothing yet, 1 a name to watch, 2 cabinet material, 3 leadership material. */
export const expectationLevel = (st) => (st >= 45 ? 3 : st >= 28 ? 2 : st >= 10 ? 1 : 0);
export const EXPECTATION = Object.freeze([
  { label: 'A fresh face', line: 'Nobody expects anything yet. The Gallery gives a newcomer room, and so does the whip.' },
  { label: 'A name to watch', line: 'People who follow politics have heard of you. A good start will be noticed; so will a poor one.' },
  { label: 'Cabinet material', line: 'You are watched as someone who ought to be on the front bench, and judged against it. The leader knows it too.' },
  { label: 'Leadership material', line: 'You have run a government or something like one. Every speech is read for ambition; the leader\'s office keeps you close and watches you closer.' },
]);

// ------------------------------------------------------------------------------------------------ suggestions
/** "Known for" cards for an office in a place (the player may type their own). */
export function knownCards(e) {
  const k = KNOWN_FOR[e.kind] || KNOWN_FOR.other;
  const pk = placeOf(e.prov, e.place)?.kind || 'town';
  return [...(k[pk] || []), ...(k.any || [])];
}
/** The player's home province and town, as far as the answers say. */
function homeOf(world, c) {
  const r = world?.ridingById?.[c.ridingId];
  const prov = c.life?.homeProv || r?.prov || 'ON';
  const town = String(c.life?.hometown || c.hometown || (r ? r.name.split(/[—–]/)[0].trim() : '') || CAPITAL[prov] || '').trim();
  return { prov, town, riding: r || null };
}
/**
 * A new entry, already filled with sensible suggestions (home, plausible years for the player's age, the banner
 * that fits) so that accepting it is one tap. Every blank can be changed.
 */
export function newEntry(world, c, kind, { current = false } = {}) {
  const d = OFFICES[kind] || OFFICES.other;
  const home = homeOf(world, c);
  const born = bornOf(c);
  const others = (c.record || []);
  const lastEnd = Math.max(0, ...others.filter((x) => x.to != null).map((x) => x.to));
  const earliest = born + d.minAge;
  let from, to;
  if (current) { to = null; from = clamp(GAME_YEAR - Math.min(d.term, 5), Math.max(earliest, 1945), GAME_YEAR); }
  else {
    to = clamp(Math.max(lastEnd && lastEnd < GAME_YEAR - 1 ? Math.min(GAME_YEAR - 1, lastEnd + d.term) : GAME_YEAR - 2, earliest + 1), earliest, GAME_YEAR); from = clamp(to - d.term, earliest, to);
    // no room after the record (the years up to now are taken): the new office goes before the earliest one, so a
    // tap never builds two offices held at once
    const firstFrom = Math.min(...others.map((x) => x.from).filter((x) => Number.isFinite(+x)).map(Number), Infinity);
    const clash = others.some((x) => (x.from ?? -Infinity) < to && (x.to ?? GAME_YEAR) > from);
    if (clash && Number.isFinite(firstFrom) && firstFrom - 1 > earliest) { to = firstFrom; from = clamp(to - d.term, earliest, to - 1); }
  }
  let n = others.length + 1;
  while (others.some((x) => x.id === `o${n}`)) n++;
  const e = { id: `o${n}`, kind, prov: home.prov, place: d.where === 'none' || d.where === 'prov' ? '' : d.where === 'riding' && home.riding && kind === 'riding_president' ? home.riding.name : home.town, from, to, banner: null, began: ['officer', 'professor', 'clergy', 'crown', 'mandarin', 'broadcaster', 'editor', 'parl_sec', 'fed_minister', 'minister'].includes(kind) ? 'appointed' : 'elected', ended: current ? 'still' : 'retired', known: [], current: !!current };
  if (d.scale) e.scale = 'local';
  if (d.portfolio) e.portfolio = PORTFOLIOS[d.group === 'fed' ? 'fed' : 'prov'][0][0];
  if (d.premier || kind === 'premier') { const g = governmentIn(e.prov, from) || governmentIn(e.prov, GAME_YEAR - 3); if (g) { e.banner = g.party; e.from = clamp(Math.max(g.from, earliest), g.from, (g.to ?? GAME_YEAR) - 1); e.to = Math.min(g.to ?? GAME_YEAR - 1, e.from + d.term, GAME_YEAR - 1); } }
  if (!e.banner) e.banner = defaultBanner(e, c);
  const names = bodyNames(e);
  if (names.length) e.title = names[0];
  if (kind === 'other') e.title = '';
  const taken = new Set(others.flatMap((x) => x.known || []));
  e.known = knownCards(e).filter((k) => !taken.has(k)).slice(0, 1);
  return e;
}
function defaultBanner(e, c) {
  const opts = bannersFor(e);
  if (!opts.length) return null;
  const d = OFFICES[e.kind];
  if (d.banner === 'fed') { if (d.fedGov) { const g = fedGovernmentIn(e.from); if (g) return g.party; } return opts.includes(c.party) ? c.party : opts[0]; }
  if (d.banner === 'civic') return opts.includes('NONE') ? 'NONE' : opts[0];
  if (d.governs) { const g = governmentIn(e.prov, e.from); if (g && opts.includes(g.party)) return g.party; }
  // the provincial party closest to the player's federal one, if it ran there then
  const kin = opts.find((b) => BANNERS[b]?.fed === c.party && (!d.opposes || governmentIn(e.prov, e.from)?.party !== b));
  return kin || opts.find((b) => !d.opposes || governmentIn(e.prov, e.from)?.party !== b) || opts[0];
}

// ------------------------------------------------------------------------------------------------ a possible life
const HOLD_ALONE = new Set(['mayor', 'reeve', 'member', 'minister', 'opposition', 'premier', 'former_mp', 'fed_minister', 'parl_sec']);
const GO_TOGETHER = [['member', 'minister'], ['member', 'opposition'], ['member', 'premier'], ['member', 'party_leader'], ['minister', 'premier'], ['former_mp', 'parl_sec'], ['former_mp', 'fed_minister'], ['parl_sec', 'fed_minister'], ['opposition', 'party_leader'], ['premier', 'party_leader']];
const together = (a, b) => GO_TOGETHER.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
const fix = (label, set, entry = null) => ({ label, entry, set });
/**
 * Check that the life is possible. Never a bare error: every problem comes with one or more fixes the player can
 * take in one tap ("You would have been 19. Start in 1968, or be born in 1925?").
 * @returns {{ok: boolean, issues: {entry: string|null, text: string, fixes: {label, entry, set}[]}[]}}
 */
export function checkRecord(world, c) {
  const issues = [];
  const born = bornOf(c);
  const rec = (c.record || []).filter((e) => OFFICES[e.kind]);
  if (rec.length > MAX_ENTRIES) issues.push({ entry: null, text: `A life has room for ${MAX_ENTRIES} offices here. Keep the ones that mattered most.`, fixes: [fix('Drop the lightest one', { drop: rec.slice().sort((a, b) => officeWeight(a) - officeWeight(b))[0].id })] });
  for (const e of rec) {
    const d = OFFICES[e.kind], what = cap1(titleOf(e));
    const add = (text, fixes) => issues.push({ entry: e.id, text, fixes });
    if (!(e.from >= 1900)) { add(`${what}: when did it begin?`, [fix(`Begin in ${Math.max(born + d.minAge, GAME_YEAR - d.term)}`, { from: Math.max(born + d.minAge, GAME_YEAR - d.term) }, e.id)]); continue; }
    if (e.to != null && e.to < e.from) add(`${what} ends before it begins.`, [fix(`End in ${Math.min(GAME_YEAR, e.from + d.term)}`, { to: Math.min(GAME_YEAR, e.from + d.term) }, e.id), fix(`Begin in ${e.to - 1}`, { from: e.to - 1 }, e.id)]);
    if ((e.to ?? 0) > GAME_YEAR || e.from > GAME_YEAR) add(`It is ${GAME_YEAR}. ${what} cannot run past this year.`, [fix(`End in ${GAME_YEAR}`, { to: Math.max(e.from <= GAME_YEAR ? GAME_YEAR : e.from, GAME_YEAR), from: Math.min(e.from, GAME_YEAR - 1) }, e.id)]);
    const ageAt = e.from - born;
    if (ageAt < d.minAge) {
      const fx = [fix(`Begin in ${born + d.minAge}`, { from: born + d.minAge, ...(e.to != null && e.to < born + d.minAge + 1 ? { to: Math.min(GAME_YEAR, born + d.minAge + d.term) } : {}) }, e.id)];
      if (e.from - d.minAge >= 1911) fx.push(fix(`Be born in ${e.from - d.minAge} (${GAME_YEAR - (e.from - d.minAge)} now)`, { born: e.from - d.minAge }));
      add(`That makes you ${titleOf(e)} at ${Math.max(0, ageAt)}.`, fx.filter((f) => !('from' in f.set) || f.set.from <= GAME_YEAR));
    }
    if (e.to == null && !e.current && !(d.current || []).includes(c.position)) add(`${what}: you cannot still hold it and do what you do now.`, [fix(`End it in ${GAME_YEAR}`, { to: GAME_YEAR, ended: 'retired' }, e.id), fix('End it last year', { to: GAME_YEAR - 1, ended: 'retired' }, e.id)]);
    if (e.kind === 'premier' && e.to == null) add('The Premier\'s chair is taken this year. Yours ended before now.', [fix('End it in 1978', { to: 1978, ended: 'retired' }, e.id)]);
    if (d.group === 'prov' && PROV_SINCE[e.prov] && e.from < PROV_SINCE[e.prov]) add(`${PROV_NAME[e.prov]} joined Confederation in ${PROV_SINCE[e.prov]}; there was no provincial office to hold before then.`, [fix(`Begin in ${PROV_SINCE[e.prov]}`, { from: PROV_SINCE[e.prov], ...(e.to != null && e.to <= PROV_SINCE[e.prov] ? { to: PROV_SINCE[e.prov] + d.term } : {}) }, e.id)]);
    if (d.group === 'prov' && ['YT', 'NT'].includes(e.prov) && e.kind !== 'member') add(`${cap1(PROV_NAME[e.prov])} had a council, not a cabinet: no premier, no ministers.`, [fix('Sit on the Territorial Council', { kind: 'member', banner: 'NONE' }, e.id)]);
    // the banner must have existed there, then
    const opts = bannersFor(e);
    if (opts.length && !opts.includes(e.banner)) add(`${what}: ${BANNERS[e.banner]?.label ? `${BANNERS[e.banner].label} did not run there in those years.` : 'which banner?'}`, opts.slice(0, 3).map((b) => fix(`Make it ${BANNERS[b]?.short || fedLabel(b)}`, { banner: b }, e.id)));
    // governments stay as they were: a Premier or minister served the party that governed
    else if (d.governs && PREMIERS[e.prov]) {
      const g0 = governmentIn(e.prov, e.from), g1 = governmentIn(e.prov, Math.max(e.from, (e.to ?? GAME_YEAR) - 1));
      const mine = (PREMIERS[e.prov] || []).filter(([, , , p]) => p === e.banner);
      if (g0 && g1 && g0.party !== g1.party) add(`${cap1(PROV_NAME[e.prov])} changed governments in ${g0.to}: ${BANNERS[g0.party].short} until then, ${BANNERS[g1.party].short} after.`, [fix(`End in ${g0.to}`, { to: g0.to, banner: g0.party, ended: 'defeated' }, e.id), fix(`Begin in ${g1.from}`, { from: g1.from, banner: g1.party }, e.id)]);
      else if (g0 && g0.party !== e.banner) {
        const fx = [fix(`Make it ${BANNERS[g0.party].short}`, { banner: g0.party }, e.id)];
        if (mine.length) { const s = mine[mine.length - 1], gs = governmentIn(e.prov, s[1]); { const mf = Math.max(gs.from, born + d.minAge), mt = Math.min(gs.to ?? GAME_YEAR - 1, GAME_YEAR - 1); fx.push(fix(`Move to ${mf}–${mt}`, { from: mf, to: mt }, e.id)); } }
        fx.push(e.kind === 'premier' ? fix('Be Leader of the Opposition instead', { kind: 'opposition' }, e.id) : fix('Be an opposition member instead', { kind: 'member', portfolio: null }, e.id));
        add(`${BANNERS[g0.party].short} governed ${PROV_NAME[e.prov]} ${g0.to ? `from ${g0.from} to ${g0.to}` : `from ${g0.from}`}.`, fx);
      }
    } else if (d.opposes && PREMIERS[e.prov]) {
      const g0 = governmentIn(e.prov, e.from);
      if (g0 && g0.party === e.banner) add(`${BANNERS[g0.party].short} was the government of ${PROV_NAME[e.prov]} in ${e.from}; its leader was the Premier.`, [...bannersFor(e).filter((b) => b !== g0.party).slice(0, 2).map((b) => fix(`Make it ${BANNERS[b].short}`, { banner: b }, e.id)), fix('Be Premier instead', { kind: 'premier' }, e.id)]);
    } else if (d.fedGov) {
      const g0 = fedGovernmentIn(e.from), g1 = fedGovernmentIn(Math.max(e.from, (e.to ?? GAME_YEAR) - 1));
      if (g0 && g1 && g0.party !== g1.party) add(`The government changed in ${g0.to}.`, [fix(`End in ${g0.to}`, { to: g0.to, banner: g0.party, ended: 'defeated' }, e.id), fix(`Begin in ${g1.from}`, { from: g1.from, banner: g1.party }, e.id)]);
      else if (g0 && g0.party !== e.banner) add(`The ${fedLabel(g0.party)}s governed in ${e.from}${g0.pm ? ` under ${g0.pm}` : ''}.`, [fix(`Make it ${fedLabel(g0.party)}`, { banner: g0.party }, e.id), ...(e.banner === 'PC' ? [fix('Move to 1957–63', { from: Math.max(1957, born + d.minAge), to: 1963 }, e.id)] : e.banner === 'LIB' ? [fix('Move to 1968–79', { from: Math.max(1968, born + d.minAge), to: GAME_YEAR }, e.id)] : []), fix('Be an opposition MP instead', { kind: 'former_mp', portfolio: null }, e.id)]);
      else if (!g0 && e.from >= GAME_YEAR) add('The new ministry was sworn in this June; that story is the game itself.', [fix('End it before this year', { from: Math.min(e.from, 1974), to: 1978 }, e.id)]);
    }
    if (d.titled && !String(e.title || '').trim()) add('What was the title?', []);
  }
  // offices that cannot be held at once
  for (let i = 0; i < rec.length; i++) for (let j = i + 1; j < rec.length; j++) {
    const a = rec[i].from <= rec[j].from ? rec[i] : rec[j], b = a === rec[i] ? rec[j] : rec[i];
    if (!HOLD_ALONE.has(a.kind) || !HOLD_ALONE.has(b.kind) || together(a.kind, b.kind)) continue;
    const aEnd = a.to ?? GAME_YEAR;
    if (aEnd - b.from > 1) issues.push({ entry: b.id, text: `${cap1(titleOf(a))} and ${titleOf(b)} overlap (${a.from}–${a.to ?? 'now'} and ${b.from}–${b.to ?? 'now'}).`, fixes: [fix(`End the first in ${b.from}`, { to: b.from, ended: a.ended === 'still' ? 'moved_on' : a.ended }, a.id), ...(aEnd < GAME_YEAR ? [fix(`Begin the second in ${aEnd}`, { from: aEnd, ...(b.to != null && b.to <= aEnd ? { to: Math.min(GAME_YEAR, aEnd + (OFFICES[b.kind].term || 4)) } : {}) }, b.id)] : [])] });
  }
  return { ok: issues.length === 0, issues };
}
/** Apply one fix to the choices (mutates c.record / c.life). */
export function applyFix(c, f) {
  if (!f?.set) return c;
  if (f.set.born) { c.life = { ...(c.life || {}), born: f.set.born }; return c; }
  if (f.set.drop) { c.record = (c.record || []).filter((e) => e.id !== f.set.drop); return c; }
  const e = (c.record || []).find((x) => x.id === f.entry);
  if (!e) return c;
  Object.assign(e, f.set);
  if (f.set.kind) { const d = OFFICES[e.kind]; if (!d.portfolio) delete e.portfolio; else e.portfolio ||= PORTFOLIOS[d.group === 'fed' ? 'fed' : 'prov'][0][0]; e.known = knownCards(e).slice(0, 1); if (!bannersFor(e).includes(e.banner)) e.banner = defaultBanner(e, c); }
  if (e.to == null && e.ended !== 'still') e.ended = 'still';
  if (e.to != null && e.ended === 'still') e.ended = 'retired';
  return c;
}
/** Tidy an entry after the player changes a blank (the banner follows the place and the years where it must). */
export function normalizeEntry(c, e) {
  const d = OFFICES[e.kind];
  if (!d) return e;
  e.from = Math.round(+e.from || GAME_YEAR - d.term);
  e.to = e.to == null || e.to === '' ? null : Math.round(+e.to);
  e.known = (e.known || []).map((k) => String(k).trim().slice(0, 80)).filter(Boolean).slice(0, 2);
  e.title = String(e.title || '').trim().slice(0, 70);
  e.place = String(e.place || '').trim().slice(0, 40);
  const opts = bannersFor(e);
  if (!opts.length) e.banner = null;
  else if (!opts.includes(e.banner)) e.banner = defaultBanner(e, c);
  if (e.to == null) e.ended = 'still'; else if (e.ended === 'still') e.ended = 'retired';
  return e;
}

// ------------------------------------------------------------------------------------------------ the world's record
/**
 * The real figures around an office, as neutral roles: who held the chair before and after, the Premier or Prime
 * Minister of the day, colleagues. Only firm data is named; the rest stays "your predecessor".
 * @returns {{name, role: 'predecessor'|'successor'|'colleague'|'chief'|'opponent', line}[]}
 */
export function neighbours(e) {
  const out = [];
  const d = OFFICES[e.kind];
  if (!d) return out;
  const to = e.to ?? GAME_YEAR;
  const chairs = e.kind === 'premier' ? (PREMIERS[e.prov] || []).map(([name, f, t, party]) => ({ name, from: f, to: t, party, firm: true })) : e.kind === 'mayor' && MAYORS[e.place] ? MAYORS[e.place].map(([name, f, t, firm]) => ({ name, from: f, to: t, firm })) : null;
  if (chairs) {
    const what = e.kind === 'premier' ? 'Premier' : 'mayor';
    // a party and its forerunner (the CCF and the NDP) are one side: a premier does not defeat their own party
    const other = (a) => !!(a && e.banner && a !== e.banner && !(fedFamily(a) && fedFamily(a) === fedFamily(e.banner)));
    const pred = chairs.filter((x) => x.from < e.from && x.firm).slice(-1)[0];
    if (pred && (pred.to ?? 9999) >= e.from - 1) out.push({ name: pred.name, role: other(pred.party) ? 'opponent' : 'predecessor', line: other(pred.party) ? `${pred.name}, whose government fell in ${e.from}` : `${pred.name}, ${what} before ${e.from}` });
    // a real premier of another party in those years was never one of the player's ministers
    for (const x of chairs.filter((y) => y.firm && y.from >= e.from && y.from < to && y.name !== pred?.name && !(e.kind === 'premier' && other(y.party))).slice(0, 2)) out.push({ name: x.name, role: 'colleague', line: e.kind === 'premier' ? `${x.name}, a senior minister in those years` : `${x.name}, who sat on council in those years` });
    if (e.to != null) {
      const succ = chairs.find((x) => x.firm && (x.from >= to || (x.from < to && (x.to ?? 9999) > to)) && !out.some((o) => o.name === x.name && o.role === 'colleague' && x.from < to - 1));
      const s2 = succ || chairs.filter((x) => x.firm && (x.to ?? 9999) > to).slice(-1)[0];
      if (s2 && !out.some((o) => o.name === s2.name && o.role !== 'colleague')) {
        const i = out.findIndex((o) => o.name === s2.name);
        const rec2 = { name: s2.name, role: other(s2.party) ? 'opponent' : 'successor', line: other(s2.party) ? `${s2.name}, who formed the next government` : `${s2.name}, who took the chair after ${to}` };
        if (i >= 0) out[i] = rec2; else out.push(rec2);
      }
    }
  } else if (d.group === 'prov' && PREMIERS[e.prov] && e.kind !== 'party_leader') {
    const mid = Math.min(to - 1, Math.max(e.from, Math.round((e.from + to) / 2)));
    const pr = premierIn(e.prov, Math.max(e.from, mid));
    if (pr) {
      if (e.kind === 'minister') out.push({ name: pr.name, role: 'chief', line: `${pr.name}, in whose cabinet the office was held` });
      else if (e.kind === 'opposition') out.push({ name: pr.name, role: 'opponent', line: `${pr.name}, the Premier across the floor` });
      else if (e.kind === 'member') out.push({ name: pr.name, role: pr.party === e.banner ? 'chief' : 'opponent', line: pr.party === e.banner ? `${pr.name}, the Premier whose benches these were` : `${pr.name}, the Premier those benches opposed` });
    }
  } else if (d.fedGov) {
    const g = fedGovernmentIn(Math.max(e.from, Math.min(to - 1, e.from + 1)));
    if (g) out.push({ name: g.pm, role: 'chief', line: `${g.pm}, the Prime Minister of the day` });
  }
  return out.slice(0, 4);
}

// ------------------------------------------------------------------------------------------------ what the record does
const inRiding = (r, place) => !!(r && place && r.name.toLowerCase().split(/[—–-]| and /).some((part) => part.trim() && (place.toLowerCase().includes(part.trim()) || part.trim().includes(place.toLowerCase()))));
/** The federal party a banner sits with (null: none). */
export const fedFamily = (b) => (BANNERS[b] ? BANNERS[b].fed : ['PC', 'LIB', 'NDP', 'SC'].includes(b) ? b : null);
/** A change of colours between an old banner and today's party: the entry that shows it most, or null. */
export function bannerMismatch(c) {
  if (!c.party || c.position === 'media') return null;
  const hits = (c.record || []).filter((e) => OFFICES[e.kind] && ['prov', 'fed'].includes(OFFICES[e.kind].banner) && e.banner && e.banner !== 'NONE' && fedFamily(e.banner) !== c.party);
  if (!hits.length) return null;
  const e = hits.sort((a, b) => officeWeight(b) - officeWeight(a))[0];
  return { entry: e.id, banner: e.banner, label: BANNERS[e.banner]?.label || fedLabel(e.banner), text: `${cap1(titleOf(e))} under the ${BANNERS[e.banner]?.short || fedLabel(e.banner)} banner; ${fedLabel(c.party)} now.` };
}
/**
 * Everything the record changes at the start, with the reasons in plain words. Pure: reads choices (or a player).
 * @returns {{fx: object, files: object, prov: object, city: object, stature: number, level: number, style: string, mismatch: object|null, fresh: boolean, explain: {title, lines: string[]}[]}}
 */
export function recordEffects(world, c) {
  const rec = (c.record || []).filter((e) => OFFICES[e.kind]);
  const st = stature(rec), level = expectationLevel(st);
  const fx = {}, files = {}, prov = {}, city = {};
  const add = (k, v) => { if (v) fx[k] = (fx[k] || 0) + v; };
  const r = c.ridingDeferred ? null : world?.ridingById?.[c.ridingId];
  const explain = [];
  const places = {}, provs = {};
  for (const e of rec) {
    const d = OFFICES[e.kind], w = officeWeight(e), rcy = (e.to ?? GAME_YEAR) >= 1974 ? 1 : (e.to ?? GAME_YEAR) >= 1965 ? 0.75 : 0.5;
    const mult = d.scale && SCALES[e.scale] ? SCALES[e.scale].mult : 1;
    const home = inRiding(r, e.place) || (d.where === 'riding' && r && e.place === r.name);
    if (d.local) { add('local', home ? d.local * rcy : r && r.prov === e.prov ? d.local * 0.3 * rcy : 0); if (e.place) { city[e.place] = clamp((city[e.place] || 30) + d.local * 5 * rcy, 0, 90); (places[e.place] ||= []).push(e); } }
    if (d.prov) { prov[e.prov] = (prov[e.prov] || 0) + d.prov * rcy; (provs[e.prov] ||= []).push(e); }
    add('profile', w / 6); add('press', w / 12 + (d.press || 0) * rcy); add('caucus', (d.caucus || 0) * rcy); add('partyBase', (d.base || 0) * rcy);
    if (d.profile) add('profile', d.profile * rcy);
    for (const [g, v] of Object.entries(d.groups || {})) add(`groups.${g}`, Math.round(v * mult * rcy * 10) / 10);
    for (const [f, v] of Object.entries(d.mastery || {})) files[f] = Math.max(files[f] || 0, Math.round(v * rcy));
    if (d.portfolio && e.portfolio) { const f = [...PORTFOLIOS.prov, ...PORTFOLIOS.fed].find(([n]) => n === e.portfolio)?.[1]; if (f) files[f] = Math.max(files[f] || 0, Math.round((d.group === 'fed' ? 65 : 60) * rcy)); }
    if (d.pickFile && e.file) files[e.file] = Math.max(files[e.file] || 0, Math.round(60 * rcy));
    if (e.current && e.council) add('local', e.council === 'with' ? 2 : e.council === 'against' ? -2 : 0);
  }
  // caps: a record is a head start, never a walkover
  const CAP = { local: 12, profile: 14, press: 10, caucus: 10, partyBase: 12 };
  for (const [k, m] of Object.entries(CAP)) if (fx[k] != null) fx[k] = Math.round(clamp(fx[k], -m, m) * 10) / 10;
  for (const k of Object.keys(fx)) if (k.startsWith('groups.')) fx[k] = clamp(Math.round(fx[k] * 10) / 10, -4, 6);
  for (const k of Object.keys(prov)) prov[k] = Math.round(clamp(prov[k], 0, 60));
  // expectations: judged as what you have been; the leader keeps such people close and watches them
  if (level) { add('leader.competence', level * 4); add('leader.liability', level * 4); }
  const mismatch = bannerMismatch(c);
  if (mismatch) { add('partyBase', -3); add('caucus', -2); }
  const fresh = st === 0;
  if (fresh) { add('press', 4); add('whip', 3); }
  // ---- the reasons, in plain words
  const many = (list) => list.map((e) => `${titleOf(e)} (${span(e)})`).join(', ');
  for (const [place, list] of Object.entries(places)) {
    const lines = [`You were ${many(list)}. People there know you by sight.`];
    if (list.some((e) => inRiding(r, e.place))) lines.push(`${place} is in your riding: you start with standing at home that a stranger would take years to earn.`);
    else if (r) lines.push(`${place} is not in ${r.name}: the name helps a little there, but your old streets cannot vote for you.`);
    else lines.push('You have not yet chosen a riding. Choose one that takes in the town and that standing comes with you.');
    const g = [...new Set(list.flatMap((e) => Object.keys(OFFICES[e.kind].groups || {})))].map((k) => GROUP_WORDS[k]).filter(Boolean);
    if (g.length) lines.push(`${cap1(listWords(g))} across the country take your calls: you have sat where they sit.`);
    explain.push({ title: `Why ${place} listens to you`, lines });
  }
  for (const [pv, list] of Object.entries(provs)) {
    const lines = [`You were ${many(list)}. ${LEGISLATURE[pv] ? `${cap1(LEGISLATURE[pv])} remembers` : 'The province remembers'}.`, `Your standing in ${PROV_NAME[pv]} starts well above a newcomer's: its ministers, its press gallery and its party people know what you did there.`];
    if (list.some((e) => e.kind === 'premier')) lines.push('At a First Ministers\' Conference you have sat on the other side of the table. On the constitution, energy and federal–provincial money, the House hears you as someone who has done it.');
    explain.push({ title: `Why ${PROV_NAME[pv]} knows your name`, lines });
  }
  const fileNames = Object.entries(files).filter(([, v]) => v >= 40).sort((a, b) => b[1] - a[1]).map(([k]) => FILE_WORDS[k] || k.replace(/_/g, ' '));
  if (fileNames.length) explain.push({ title: 'The files you know', lines: [`${cap1(listWords(fileNames.slice(0, 5)))}: you have run them, not read about them. What you write and say on them carries more weight from the first day, and ministers on those files return your calls.`] });
  const style = styleAs(rec);
  if (style) explain.push({ title: 'What they call you', lines: [`In the papers and in the House you are "${style}" before you are anything else. It opens doors, and it is the yardstick.`] });
  explain.push({ title: fresh ? 'A fresh face' : 'What is expected of you', lines: fresh ? ['No record to defend and no old enemies. The Gallery gives a newcomer a longer honeymoon and the whip a little more latitude.', 'The years others spent in office you spent on yourself: two extra steps of ability.'] : [`${EXPECTATION[level].label}. ${EXPECTATION[level].line}`, ...(st >= 40 ? ['The years in office were not spent sharpening anything else: one step of raw ability fewer than a newcomer.'] : st < 15 ? ['A light record: one spare step of ability.'] : [])] });
  if (mismatch) explain.push({ title: 'The old colours', lines: [`${mismatch.text} Your old party has not forgotten, and your new one is not yet sure of you. Someone will raise it.`] });
  return { fx, files, prov, city, stature: st, level, style, mismatch, fresh, explain };
}
const GROUP_WORDS = { municipal: 'mayors and reeves', business: 'boards of trade', farm: 'farm organisations', labour: 'union halls', education: 'school boards and teachers', churches: 'the churches', veterans: 'the Legion', indigenous: 'band councils', community: 'co-operatives and community groups', fisheries: 'fishermen\'s organisations', energy: 'the oil patch' };
const FILE_WORDS = { urban_affairs: 'housing and the cities', constitution: 'the constitution and federal–provincial relations', energy: 'energy', finance: 'public money', agriculture: 'agriculture', labour: 'labour', defence: 'defence', external: 'external affairs', justice: 'justice', indian_affairs: 'Indian affairs', communications: 'broadcasting and communications', regional_development: 'regional development', transport: 'transport', health: 'health', fisheries: 'the fisheries', environment: 'the environment' };
const listWords = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export { FILE_WORDS, GROUP_WORDS, listWords };

/**
 * Batch 8: a mayor or a provincial member always has a present office, even with no record told: the place asked in
 * the builder's first step (c.presentPlace), else the home town, sitting since a plausible year.
 */
export function presentDefault(world, c, home = null) {
  const pos = c.position;
  if (pos !== 'mayor' && pos !== 'mla') return null;
  const prov = home?.prov || c.life?.homeProv || 'ON';
  const place = String(c.presentPlace || c.life?.hometown || c.hometown || home?.town || '').trim() || home?.town || 'Ottawa';
  const e = { id: 'present', kind: pos === 'mayor' ? 'mayor' : 'member', place, prov, from: 1976, to: null, current: true, banner: pos === 'mla' ? c.party : 'NONE', council: 'split' };
  const po = presentOffice(world, { record: [e] });
  return po ? { ...po, entry: null, synthetic: true } : null;
}
/** The present office of a sitting mayor or provincial member: who sits with them, and when they next face voters. */
export function presentOffice(world, c) {
  const e = (c.record || []).find((x) => x.current && x.to == null && ['mayor', 'reeve', 'member', 'minister', 'opposition', 'party_leader'].includes(x.kind));
  if (!e) return null;
  if (['mayor', 'reeve'].includes(e.kind)) {
    const ct = (world?.citiesData || []).find((x) => x.name === e.place);
    const iso = String(ct?.nextElection || '').match(/^(\d{4}-\d{2})(-\d{2})?/);
    const next = iso ? `${iso[1]}${iso[2] || '-15'}` : ['ON', 'MB'].includes(e.prov) ? '1980-11-10' : e.prov === 'QC' ? '1981-11-01' : e.prov === 'BC' ? '1980-11-15' : '1980-10-15';
    const council = e.council || 'split';
    return { kind: e.kind, entry: e.id, place: e.place, prov: e.prov, since: e.from, council, nextElection: next, words: `${cap1(titleOf(e))} since ${e.from}. ${{ with: 'Council is with you: most votes go your way.', split: 'Council is split: every vote is counted twice before it is called.', against: 'Council is against you: you win by going over its head to the town.' }[council]}` };
  }
  const pv = (world?.provincesData || []).find((x) => x.code === e.prov);
  const gov = governmentIn(e.prov, GAME_YEAR - 0.5) || governmentIn(e.prov, 1978);
  const side = gov && gov.party === e.banner ? 'government' : 'opposition';
  const st = pv?.standings || {};
  const mine = Object.entries(st).find(([k]) => k === e.banner || fedFamily(e.banner) === k || (e.banner === 'SC' && /socred|social/i.test(k)))?.[1] ?? null;
  const total = pv?.seatsLegislature || null;
  return { kind: e.kind, entry: e.id, place: e.place, prov: e.prov, since: e.from, side, seats: mine, total, majority: total ? Math.floor(total / 2) + 1 : null, nextElection: pv?.nextElection || null, premier: pv?.premier?.name || null, words: `${cap1(titleOf(e))} since ${e.from}, on the ${side} side${mine != null && total ? `: your party holds ${mine} of ${total} seats` : ''}${pv?.premier?.name ? ` under Premier ${pv.premier.name}` : ''}.${pv?.nextElection && pv.nextElection > '1979-06-04' ? ` The province votes on ${pv.nextElection}.` : ''}` };
}

// ------------------------------------------------------------------------------------------------ for the game master and the desk
/** The record as compact lines for the game master (and the welcome post). */
export function recordLines(rec) {
  return (rec || []).filter((e) => OFFICES[e.kind]).slice().sort((a, b) => a.from - b.from).map((e) => {
    const d = OFFICES[e.kind];
    const b = e.banner && e.banner !== 'NONE' ? `, ${BANNERS[e.banner]?.short || fedLabel(e.banner)}` : d.banner === 'civic' ? ', non-partisan' : '';
    const how = `${e.began || 'elected'}; ${e.to == null ? 'still serving' : { retired: 'stepped down', defeated: 'defeated', resigned_federal: 'resigned to run federally', moved_on: 'moved on' }[e.ended] || 'left'}`;
    return `${cap1(titleOf(e))}, ${spanLong(e)}${b} (${how})${(e.known || []).length ? `; known for ${listWords(e.known)}` : ''}`;
  });
}
