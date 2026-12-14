// Session zero and character creation (DESIGN §3; ARCH §3 creation.js). The BP ledger and its caps, archetypes,
// the riding picker (price by the real 1979 margin, locked ridings), displacement of the real 1979 member, the
// player's people, and the player's look (opaque, from ART's avatar builder; stored as player.look).
import {
  START_MODES, PARTY_INFO, RIDING_PRICE, AGE, PRIOR_SERVICE, FAMILY, ATTRS, ATTR_COST, ATTR_MAX_LOWERED, LANG_COST,
  BACKGROUNDS, TRAITS, TRAIT_LIMITS, BAGGAGE, BAGGAGE_LIMITS, SKILLS, FILES, AMBITIONS, BIO_CAP, NOMINATION_OPEN,
} from './rules/creation.js';
import { START_METERS, RIDING } from './rules/balance.js';
import { PARTY_IDEOLOGY, REGION_OFFSETS, AXES } from './rules/npcTraits.js';
import { newState } from './state.js';
import { playerId } from './ids.js';
import { initParties, recountSeats } from './parties.js';
import { initPolls } from './polls.js';
import { initNpcs, dyn, generateNpc, pickRivals } from './npc.js';
import { clamp } from './util.js';
import { weekStart } from './time.js';
import { lifeToChoices, lifeErrors, ridingFit } from './life.js';
import { GAME_YEAR, withGameYear, yearOf } from './gameyear.js';
import { applyBackstory } from './backstory.js';
import { presentOffice, presentDefault } from './record.js';
import { homeFromChoices } from './home.js';
import { recordArrival } from './arrival.js';
import { PROV_REGION } from './rules/offices.js';
import { settleCaucus } from './membership.js';

/** Everything the creation screens need (parties, modes, tables, archetypes, ridings grouped by province). */
export function catalog(world) {
  return {
    startModes: START_MODES, parties: PARTY_INFO, ages: AGE, priorService: PRIOR_SERVICE, family: FAMILY,
    attrs: ATTRS, attrCost: ATTR_COST, langCost: LANG_COST, backgrounds: BACKGROUNDS, traits: TRAITS, traitLimits: TRAIT_LIMITS,
    skills: SKILLS, files: FILES, ambitions: AMBITIONS, bioCap: BIO_CAP,
    positions: POSITIONS, outlets: ((world.outletsRaw?.outlets || []).filter((o) => o.real)).map((o) => ({ id: o.id, name: o.name })),
    ridings: ridingsForPicker(world, 'PC'),
  };
}

/** Owner rules 35-36: the player's position. Only an MP holds a seat in the Commons. */
export const POSITIONS = Object.freeze({
  mp: { label: 'Member of Parliament', seat: true },
  candidate: { label: 'Candidate without a seat', seat: false },
  senator: { label: 'Senator', seat: false },
  staffer: { label: 'Party staffer / strategist', seat: false },
  organiser: { label: 'Party organiser', seat: false },
  media: { label: 'Press Gallery journalist', seat: false },
  mla: { label: 'Provincial member (MLA/MPP/MNA) eyeing Ottawa', seat: false },
  mayor: { label: 'Mayor or reeve back home', seat: false },
  lobbyist: { label: 'Lobbyist / government-relations consultant', seat: false },
  union: { label: 'Labour leader', seat: false },
  business: { label: 'Business leader / party fundraiser', seat: false },
});
export const isMP = (p) => !p?.position || p.position === 'mp';
const ASSISTANT_LABEL = { media: 'News desk assistant', lobbyist: 'Office assistant', candidate: 'Campaign assistant', senator: 'Senate office assistant', staffer: 'Party office assistant', organiser: 'Party office assistant', mla: 'Legislature assistant', mayor: 'City Hall assistant', union: 'Union office assistant', business: 'Executive assistant' };
/**
 * The people of the player's riding (always fictional): the association's president and treasurer, the office staff,
 * the local notables, a rival and the local press. Made at creation, or on the day a riding put off is chosen.
 */
export function settleLocalPeople(s, world, r) {
  const p = s.player, region = r.region, lang = r.language === 'francophone' ? 'fr' : 'en';
  const mk = (role, o = {}) => generateNpc(s, world, { role, region, lang, party: ['local_editor', 'phone_in_host', 'notable_union', 'notable_clergy'].includes(role) ? null : p.party, ...o });
  p.association.presidentNpcId = mk('association_president', { tier: 'S' });
  p.people.president = p.association.presidentNpcId;
  p.people.treasurer = mk('treasurer_agent');
  if (!p.staff.la) p.staff.la = mk('legislative_assistant', { tier: 'S' });
  p.staff.secretary = mk('secretary');
  p.staff.constituency = [mk('constituency_staff')];
  for (const role of ['notable_employer', 'notable_union', 'notable_clergy', 'notable_reeve_or_mayor', 'notable_farm_or_fish', 'notable_community']) p.people[role] = mk(role, { tier: role === 'notable_clergy' ? 'B' : 'A' });
  p.people.local_rival = mk('local_rival', { tier: 'S' });
  p.people.local_editor = mk('local_editor');
  p.people.phone_in_host = mk('phone_in_host');
}

/**
 * The people at home of a player with no federal riding, fitted to the position (no riding association for anyone
 * who has no riding): a mayor's council, clerk and deputy mayor; an MLA's provincial constituency office and
 * association; everyone else the home town's notables and family only. A reporter's people are the newsroom's.
 * @returns {string[]} the roles made
 */
export function settleHomePeople(s, world, home) {
  const p = s.player, pos = p.position || 'mp', region = PROV_REGION[home.prov] || 'Ontario';
  const lang = p.native === 'fr' ? 'fr' : 'en';
  const mk = (role, label, o = {}) => generateNpc(s, world, { role, region, lang, party: null, tier: 'A', ...o, extra: { roleLabel: label, home: home.town, ...(o.extra || {}) } });
  const town = home.town, made = [];
  const put = (k, id) => { p.people[k] = id; made.push(k); };
  if (pos === 'media') return made;
  if (pos === 'mayor') {
    const city = p.present?.place || town;
    put('city_clerk', mk('city_clerk', `City clerk, ${city}`, { tier: 'S' }));
    put('deputy_mayor', mk('deputy_mayor', `Deputy mayor, ${city}`, { tier: 'S' }));
    put('councillor', mk('councillor', `Councillor, ${city}`));
    put('council_critic', mk('councillor', `Councillor (your sharpest critic), ${city}`));
    put('local_editor', mk('local_editor', `Editor, the ${city} paper`));
    return made;
  }
  if (pos === 'mla') {
    const seat = p.present?.place || town;
    put('mla_office', mk('constituency_staff', `Provincial constituency office, ${seat}`, { tier: 'S' }));
    put('mla_president', mk('association_president', `Provincial association president, ${seat}`, { party: p.party, tier: 'S' }));
    put('local_editor', mk('local_editor', `Editor, the ${town} paper`));
    put('notable_community', mk('notable_community', `Community leader, ${town}`));
    return made;
  }
  // lobbyist, union or business leader, staffer, organiser and senator: the home town and the family, nothing more
  put('notable_employer', mk('notable_employer', `Employer, ${town}`));
  put('notable_community', mk('notable_community', `Community leader, ${town}`));
  put('local_editor', mk('local_editor', `Editor, the ${town} paper`));
  if (p.family && p.family !== 'single') put('family', mk('family', p.family === 'married_children' ? 'Your spouse (and the children)' : 'Your spouse', { tier: 'S', extra: { family: true } }));
  return made;
}

export { NOMINATION_OPEN };
/**
 * What a candidate is contesting in the riding: the general election against another party's incumbent, or the
 * nomination against a sitting member of their own party (only where the party allows it).
 */
export function contestFor(world, c) {
  if (c.position !== 'candidate') return null;
  const r = world.ridingById?.[c.ridingId];
  if (!r) return null;
  const own = r.winner1979 === c.party;
  return { kind: own ? 'nomination' : 'general', incumbentNpcId: r.mpNpcId || null, ridingId: r.id };
}

/** Ridings a party's player may pick (seats it won in 1979), grouped by province, with price and lock. */
export function ridingsForPicker(world, party = 'PC', any = false) {
  const byProv = {};
  for (const r of world.ridings) {
    if (!any && r.winner1979 !== party) continue;
    (byProv[r.prov] ||= []).push({
      id: r.id, name: r.name, prov: r.prov, region: r.region, setting: r.setting, language: r.language, margin: r.margin, marginPct: r.marginPct,
      shares: r.baseShares, price: RIDING_PRICE[r.margin] ?? 0, locked: !!r.locked, lockReason: r.lockReason, heldBy: r.heldBy, travelBand: r.travelBand,
      member1979: world.npcs[r.mpNpcId]?.name || r.winner1979Name || null, winner: r.winner1979,
    });
  }
  for (const k of Object.keys(byProv)) byProv[k].sort((a, b) => a.name.localeCompare(b.name));
  return byProv;
}

export function applyArchetype(world, id) {
  const a = (world.archetypes || []).find((x) => x.id === id);
  if (!a) throw new Error(`unknown archetype ${id}`);
  return JSON.parse(JSON.stringify(a.choices));
}

/**
 * The BP ledger: {spent, budget, remaining, lines[{label, bp}], errors[], sheet}. Never throws.
 * @param {object} world
 * @param {object} c  creation choices (ARCH §8.1 Choices)
 */
export function bpPreview(world, c = {}, live = null) {
  const lines = [], errors = [];
  // a sheet built from the builder's answers (life.js) is fair by construction: no budget, no counting
  const free = !!c.fromLife;
  const mode = START_MODES[c.startMode || 'backbench'];
  if (!mode?.enabled) errors.push('That start mode arrives in a later milestone.');
  let budget = mode?.bp ?? 40;
  const party = c.party || 'PC';
  if (c.position === 'media' && !c.outlet) errors.push('Pick your outlet.');
  if (!PARTY_INFO[party]?.enabled) errors.push(`${PARTY_INFO[party]?.label || party} arrives in ${PARTY_INFO[party]?.arrives || 'a later milestone'}.`);
  const posn = c.position === undefined ? 'mp' : c.position;
  if (!POSITIONS[posn]) errors.push('Pick a position.');
  if (!c.party) errors.push('Pick a party.');
  if (!String(c.name || '').trim()) errors.push('Pick a name.');
  const deferred = posn !== 'mp' && !!c.ridingDeferred;
  const r = deferred ? null : world.ridingById?.[c.ridingId];
  if (deferred) { /* no riding yet: chosen later from My Office; home is the hometown (home.js) */ }
  else if (!r) errors.push(posn === 'mp' || posn === 'candidate' ? 'Pick a riding.' : 'Pick a home riding.');
  // a successor: the seat as the House stands now (life.ridingFit), not as it stood in May 1979
  else if (live) { if (['mp', 'candidate'].includes(posn) && c.party) { const f = ridingFit(world, { ...c, position: posn }, r, live); if (!f.ok) errors.push(`${r.name}: ${f.line}`); } }
  else if (posn === 'candidate' && r.winner1979 === party && !NOMINATION_OPEN[party]) errors.push(`${PARTY_INFO[party]?.label || party} rules protect a sitting member's nomination: pick a seat another party holds.`);
  else if (posn !== 'mp') { /* home base or the riding being contested: no seat, no price */ }
  else {
    if (r.winner1979 !== party) errors.push(`${r.name} is held by another party: choose "Candidate" to challenge the incumbent.`);
    else if (r.locked) errors.push(`${r.name} is held by ${world.npcs[r.heldBy]?.name || 'a minister or officer'}: choose "Candidate" to contest the nomination.`);
    const price = RIDING_PRICE[r.margin] ?? 0;
    if (price) lines.push({ label: `Riding: ${r.name} (${r.margin})`, bp: price });
  }
  const age = +c.age || 40;
  if (age < AGE.min || age > AGE.max) errors.push(`Age must be ${AGE.min}–${AGE.max}.`);
  const band = AGE.bands.find((b) => age >= b.from && age <= b.to) || AGE.bands[1];
  const ps = PRIOR_SERVICE[c.priorService || 'first'];
  if (!ps) errors.push('Unknown prior service.');
  else if (ps.bp) lines.push({ label: `Prior service: ${ps.label}`, bp: ps.bp });
  // attributes
  const attrs = { ...Object.fromEntries(ATTRS.map((a) => [a, 3])), ...(c.attrs || {}) };
  let lowered = 0;
  for (const a of ATTRS) {
    const v = attrs[a];
    if (!(v >= 1 && v <= 10)) { errors.push(`${a} must be 1–10.`); continue; }
    if (v < 3) lowered++;
    const cost = ATTR_COST[v];
    if (cost) lines.push({ label: `${cap(a)} ${v}`, bp: cost });
  }
  if (lowered > ATTR_MAX_LOWERED && !free) errors.push(`At most ${ATTR_MAX_LOWERED} attributes may be lowered.`);
  if (attrs.stamina > band.staminaCap) errors.push(`Stamina is capped at ${band.staminaCap} at age ${age}.`);
  // languages: native free at 3
  const native = c.native || 'en';
  for (const [l, v] of Object.entries(c.lang || { en: 3 })) {
    if (l === native) { if (v !== 3) errors.push('Your native language is 3.'); continue; }
    if (LANG_COST[v]) lines.push({ label: `${l === 'fr' ? 'French' : 'English'} ${v}`, bp: LANG_COST[v] });
  }
  // backgrounds
  const bgs = c.background || [];
  if (!bgs.length && !free) errors.push('Pick a background.');
  if (bgs.length > 2) errors.push('At most two backgrounds.');
  bgs.forEach((b, i) => {
    const d = BACKGROUNDS[b];
    if (!d) { errors.push(`Unknown background ${b}.`); return; }
    lines.push({ label: `Background: ${d.label}${i ? ' (second, half effects)' : ''}`, bp: i ? 2 : d.bp });
  });
  // traits
  let pos = 0, neg = 0;
  for (const t of c.traits || []) {
    const d = TRAITS[t];
    if (!d) { errors.push(`Unknown trait ${t}.`); continue; }
    if (d.kind === '+') pos++; else neg++;
    if (d.requires && Object.entries(d.requires).some(([l, v]) => (c.lang?.[l] ?? (l === native ? 3 : 0)) < v)) errors.push(`${d.label} needs English and French at 2.`);
    lines.push({ label: `Trait: ${d.label}`, bp: d.bp });
  }
  if (pos > TRAIT_LIMITS.positive) errors.push(`At most ${TRAIT_LIMITS.positive} positive traits.`);
  if (neg > TRAIT_LIMITS.negative) errors.push(`At most ${TRAIT_LIMITS.negative} negative traits.`);
  // no up-front baggage (owner feedback 7 Dec): the world, not the builder, makes trouble

  // skills
  let fileSkills = 0;
  for (const s of c.skills || []) {
    const id = typeof s === 'string' ? s : s.id;
    const d = SKILLS[id];
    if (!d) { errors.push(`Unknown skill ${id}.`); continue; }
    if (id === 'file') { fileSkills++; if (!FILES.includes(s.file)) errors.push('Pick a file for File mastery.'); }
    lines.push({ label: `Skill: ${d.label}${s.file ? ` (${s.file})` : ''}`, bp: d.bp });
  }
  if (fileSkills > SKILLS.file.max) errors.push('At most three file skills.');
  const amb = c.ambitions || [];
  if ((amb.length < 1 && !free) || amb.length > 3) errors.push('Pick 1–3 ambitions.');
  for (const a of amb) if (!AMBITIONS[a]) errors.push(`Unknown ambition ${a}.`);
  if (!String(c.name || '').trim()) errors.push('Name your member.');
  if (c.look != null && (typeof c.look !== 'object' || JSON.stringify(c.look).length > 2048)) errors.push('The look must be a small object (≤ 2 KB).');
  const spent = lines.reduce((s, l) => s + l.bp, 0);
  if (spent > budget && !free) errors.push(`Over budget by ${spent - budget} BP.`);
  return { spent, budget, remaining: budget - spent, lines, errors, sheet: sheetFor(world, c, attrs) };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Biography effects on meters, groups and files; composite capped at ±15 per meter (§3.11). */
function bioTerms(world, c, attrs) {
  const meters = {}, groups = {}, files = {}, notes = [];
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const r = world.ridingById?.[c.ridingId];
  (c.background || []).forEach((b, i) => {
    const d = BACKGROUNDS[b];
    if (!d) return;
    const f = i ? 0.5 : 1;
    for (const [k, v] of Object.entries(d.meters || {})) add(meters, k, v * f);
    for (const [k, v] of Object.entries(d.groups || {})) add(groups, k, v * f);
    for (const [k, v] of Object.entries(d.files || {})) add(files, k, v * f);
    if (d.ruralLocal && r?.setting === 'rural') add(meters, 'local', d.ruralLocal * f);
    if (d.francoLocal && r?.language !== 'anglophone') add(meters, 'local', d.francoLocal * f);
    if (d.coastalLocal && ['Atlantic', 'BC'].includes(r?.region)) add(meters, 'local', d.coastalLocal * f);
    if (d.ontarioLocal && r?.prov === 'ON') add(meters, 'local', d.ontarioLocal * f);
  });
  // trait start effects [design values; DESIGN §3.7 gives the trait list, the numbers live here]
  const T = { local_legend: { local: 8 }, networker: { caucus: 5 }, party_loyalist: { whip: 10, 'leader.loyalty': 5 }, maverick: { press: 5, whip: -5 },
    dynasty: { profile: 5, caucus: 3 }, humble_origins: { local: 3 }, telegenic: { press: 3 }, aloof: { caucus: -5 }, abrasive: { caucus: -5 },
    heavy_drinker: { health: -5 }, poor_health: { health: -15 }, steady_hand: { 'leader.competence': 3 } };
  for (const t of c.traits || []) for (const [k, v] of Object.entries(T[t] || {})) add(meters, k, v);
  const ps = PRIOR_SERVICE[c.priorService || 'first'];
  if (ps?.caucus) add(meters, 'caucus', ps.caucus);
  if (ps?.leaderLoyalty) add(meters, 'leader.loyalty', ps.leaderLoyalty);
  const age = +c.age || 40;
  if (age >= 55) add(meters, 'caucus', 5);
  for (const s of c.skills || []) if ((s.id || s) === 'file' && s.file) files[s.file] = Math.max(files[s.file] || 0, 40);
  for (const k of Object.keys(meters)) {
    const capped = clamp(meters[k], -BIO_CAP.composite, BIO_CAP.composite);
    if (capped !== meters[k]) notes.push({ path: k, raw: meters[k], capped });
    meters[k] = capped;
  }
  return { meters, groups, files, notes };
}
function sheetFor(world, c, attrs) {
  const t = bioTerms(world, c, attrs);
  const m = JSON.parse(JSON.stringify(START_METERS));
  for (const [k, v] of Object.entries(t.meters)) {
    if (k.startsWith('leader.')) m.leader[k.slice(7)] = clamp(m.leader[k.slice(7)] + v, 0, 100);
    else if (k in m) m[k] = clamp(m[k] + v, k === 'whip' ? -100 : 0, 100);
  }
  if (FAMILY[c.family || 'married']?.family == null) m.family = 0;
  const hours = 60 + ((attrs.stamina ?? 3) - 5) + ((c.traits || []).includes('workhorse') ? 5 : 0) + ((c.traits || []).includes('homebody') ? -5 : 0);
  return { meters: m, groups: t.groups, files: t.files, hours, bioNotes: t.notes };
}

/**
 * Finalize creation into a fresh game state (phase 'open' after turn.beginWeek runs week 1).
 * @param {object} world
 * @param {object} choices
 * @param {number} seed
 * @param {{settings?: object}} opts
 */
export function finalize(world, choices, seed = 1, opts = {}) {
  // the year the story stands in: 1979 for a new game, the current game year for a successor (ages, spans, the biography)
  return withGameYear(yearOf(opts.date || '1979'), () => finalizeNow(world, choices, seed, opts));
}
function finalizeNow(world, choices, seed, opts) {
  const live = opts.state || null;
  // the builder's answers (choices.life) become the sheet here; choices made the old way pass through unchanged
  if (choices.life && !choices.fromLife) {
    const le = lifeErrors(world, choices, live);
    if (le.length) throw new Error('Creation errors: ' + le.join(' '));
    choices = lifeToChoices(world, choices);
  }
  const prev = bpPreview(world, choices, live);
  if (prev.errors.length) throw new Error('Creation errors: ' + prev.errors.join(' '));
  const s = newState(world, { seed });
  Object.assign(s.settings, opts.settings || {});
  const c = choices, deferred = !isMP(c) && !!c.ridingDeferred, r = deferred ? null : world.ridingById[c.ridingId];
  // no riding yet: home is the builder's hometown or the present office (home.js); never a placeholder riding
  const pres = presentOffice(world, c) || (isMP(c) ? null : presentDefault(world, c, homeFromChoices(world, c, null)));
  const home = r && !(pres && !isMP(c)) ? { prov: r.prov, town: String(c.hometown || r.name.split(/[—–]/)[0]).trim() } : homeFromChoices(world, c, pres);
  const attrs = { ...Object.fromEntries(ATTRS.map((a) => [a, 3])), ...(c.attrs || {}) };
  const sheet = prev.sheet;
  const id = playerId(0);
  const region = r ? r.region : PROV_REGION[home.prov] || 'Ontario';
  const ideology = Object.fromEntries(AXES.map((a) => [a, clamp((PARTY_IDEOLOGY[c.party][a] || 0) + ((REGION_OFFSETS[region] || {})[a] || 0) * 0.5, -100, 100)]));
  const bgDonors = (c.background || []).reduce((sum, b, i) => sum + (BACKGROUNDS[b]?.donorsPerYear || 0) * (i ? 0.5 : 1), 0);
  s.player = {
    id, position: c.position || 'mp', outlet: c.outlet || null, track: 'federal', startMode: c.startMode || 'backbench', name: String(c.name).trim().slice(0, 60), gender: c.gender || '?', age: +c.age || 40,
    born: GAME_YEAR - (+c.age || 40), party: c.party, ridingId: r ? r.id : null, ridingDeferred: deferred, home, division: c.position === 'senator' ? c.division || home.prov : null, displacedNpcId: isMP(c) ? r.mpNpcId : null, electedOn: isMP(c) ? (opts.date || '1979-05-22') : null, hometown: c.hometown || home.town,
    lang: { en: 0, fr: 0, ...(c.lang || {}), [c.native || 'en']: 3 }, native: c.native || 'en', attrs, background: c.background || [], traits: c.traits || [],
    skills: c.skills || [], ambitions: c.ambitions || [], look: c.look ?? null, lookPreset: c.lookPreset || null,
    priorService: c.priorService || 'first', family: c.family || 'married', gmNote: String(c.gmNote || '').slice(0, 400), bio: String(c.bio || '').slice(0, 1200),
    ideology,
    liabilities: [], contest: deferred ? null : contestFor(world, c),
    menaces: { rumour: 0, rumourFloor: 0, evidence: 0, nerve: (c.traits || []).includes('greedy') ? 2 : 1, stigma: [], cleanWeeks: 0 },
    meters: sheet.meters, groups: { ...sheet.groups }, provincialStanding: { [home.prov]: (c.background || []).includes('former_mla') ? 35 : 20 },
    money: { personal: RIDING.personalStart + ((c.traits || []).includes('old_money') ? 30000 : 0), riding: RIDING.ridingStart, warChest: 0, company: null,
      donors: { count: RIDING.donorsStart + ((c.traits || []).includes('fundraisers_touch') ? 40 : 0) + Math.round(bgDonors / 100), avgGift: RIDING.avgGiftStart, confidence: 55, yieldMult: 1 } },
    association: { health: RIDING.associationStart, members: RIDING.membersStart, presidentNpcId: null },
    staff: { la: null, secretary: null, constituency: [] }, people: {},
    caseQueue: [], fileMastery: { ...sheet.files },
    accomplishments: [], triumphs: [], posts: [], objectives: [], objCounters: {}, tags: [], promises: [], rivals: [],
    hours: { budget: sheet.hours, plan: [], standing: [], watch: ['my_riding'], lastPreset: null, free: 0, fixed: [] },
    docs: {}, nextDocId: 1, maiden: { speech: false, question: false }, repeatWindow: {}, weekCaps: { week: 0, profileNat: 0, localRiding: 0, regard: {} },
    nmr: { missed: 0, consecutive: 0 }, protectedUntil: 6, weeksInHouse: 0, slate: [], debriefs: [], bars: {}, barFlags: {},
    xp: { fr: 0, en: 0 }, accomplishmentsLog: [], votes: { attended: 0, missed: 0, confidenceMissed: 0 }, house: { qpWeeks: [], committee: null, named: 0 },
    stressHistory: [], burnout: null, hoursWorked: 0,
  };
  // the world
  initParties(s, world);
  s.government = { party: 'PC', pm: world.partyLeaders?.PC || 'npc_joe_clark', minority: true, since: '1979-06-04', confidenceLost: false };
  for (const rr of world.ridings) s.ridings[rr.id] = { mp: rr.mpNpcId };
  if (isMP(c)) s.ridings[r.id].mp = id;
  initNpcs(s, world);
  if (isMP(c)) dyn(s, r.mpNpcId).status = 'absent_from_world';
  recountSeats(s, world);
  initPolls(s, world);
  // the player's people (§11.2): always fictional
  const lang = r ? (r.language === 'francophone' ? 'fr' : 'en') : (c.native === 'fr' ? 'fr' : 'en');
  if (deferred) {
    // no riding: nobody at home. One assistant answers the telephone; the rest arrive with a riding (settleLocalPeople).
    s.player.association.presidentNpcId = null;
    s.player.staff.la = generateNpc(s, world, { role: 'assistant', region, lang, party: (c.position || 'mp') === 'media' ? null : c.party, tier: 'S', extra: { roleLabel: ASSISTANT_LABEL[c.position] || 'Assistant' } });
    settleHomePeople(s, world, home);
  } else settleLocalPeople(s, world, r);
  pickRivals(s, world);
  // the regional deputy whip (fictional, §15 D2) and the confidant slot
  // the whip the member answers to, from the member's own party: the regional deputy whip where the party has one for
  // the region, else the party's whip (membership.settleCaucus)
  if (isMP(c)) settleCaucus(s, world); else s.player.people.deputy_whip = null;
  s.date = weekStart(1);
  // the backstory: what the record does, the people it implies, the biography (backstory.js)
  applyBackstory(s, world, c);
  // the Clerk's file on the first character, as they are on the day they arrive (kept after any successor)
  recordArrival(s, world);
  s.phase = 'creation';
  return s;
}
