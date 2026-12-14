// Careers (DESIGN §4.5 bars and objectives, §6.1–§6.3 gates and selection, §6A tracks; ARCH §3 careers.js).
// The federal track is implemented; provincial, municipal and media are stubs with schemas (M3, M6, M4).
import { ministersNow, officersNow } from './ministry.js';
import { POSTS, CABINET } from './rules/thresholds.js';
import { SELECTION, HOUSE } from './rules/balance.js';
import { rngFor, rngFrom } from './rng.js';
import { applyDelta } from './effects.js';
import { weeksInHouse, weekStart, quarterOf } from './time.js';
import { clamp, round } from './util.js';
import { objCounters } from './activities.js';
import { partyOf, sitsOutside } from './parties.js';
import { isActive } from './npc.js';
import { legState } from './legislation.js';
import { ladderRound, ladderDoor, objectiveDoable } from './ladders.js';

// ------------------------------------------------------------------------------------------------ tracks
export const TRACKS = Object.freeze({
  federal: { implemented: true, label: 'Federal (House of Commons)', posts: Object.keys(POSTS), bars: ['leader', 'whip', 'caucus', 'association', 'constituents', 'donors'] },
  provincial: { implemented: false, arrives: 'M3', label: 'Provincial legislature', schema: { posts: ['backbencher', 'critic', 'minister', 'premier'], bars: ['leader', 'whip', 'caucus', 'association', 'constituents', 'donors'], meters: ['local', 'caucus', 'whip', 'press', 'profile'] } },
  municipal: { implemented: false, arrives: 'M6', label: 'City council', schema: { posts: ['councillor', 'committee_chair', 'deputy_mayor', 'mayor'], bars: ['mayor', 'council', 'ward', 'donors'], meters: ['local', 'press', 'profile'] } },
  media: { implemented: false, arrives: 'M4', label: 'Press Gallery and the papers', schema: { posts: ['reporter', 'columnist', 'bureau_chief', 'editor', 'owner'], bars: ['editor', 'readers'], meters: ['byline', 'editorConfidence', 'readership', 'sources'] } },
});

// ------------------------------------------------------------------------------------------------ bars (§4.5)
export const BAR_LABELS = { leader: 'Leader', whip: 'Whip', caucus: 'Caucus', association: 'Riding association', constituents: 'Constituents', donors: 'Donors',
  // the patrons of the positions outside the House (careers batch 6)
  members: 'Members', clients: 'Clients', council: 'Council and Ratepayers', legislature: 'The legislature', principal: 'Your principal', director: 'The national director', board: 'The board', editor: 'Editor', readers: 'Readers' };
/** Whose confidence each position lives on (careers batch 6). The first listed is the position's own. */
export const POSITION_PATRONS = Object.freeze({
  mp: ['leader', 'whip', 'caucus', 'association', 'constituents', 'donors'],
  candidate: ['association', 'constituents', 'leader', 'caucus', 'donors'],
  senator: ['whip', 'leader', 'caucus', 'donors'],
  staffer: ['principal', 'leader', 'caucus'],
  organiser: ['director', 'leader', 'caucus', 'donors'],
  media: ['editor', 'readers'],
  mla: ['legislature', 'leader', 'caucus', 'association', 'constituents', 'donors'],
  mayor: ['council', 'association', 'constituents', 'donors'],
  lobbyist: ['clients', 'leader', 'caucus'],
  union: ['members', 'leader', 'caucus', 'donors'],
  business: ['board', 'donors', 'leader', 'caucus'],
});
const OWN_PATRONS = ['members', 'clients', 'council', 'legislature', 'principal', 'director', 'board', 'editor', 'readers'];
/** A position patron's standing (0-100), kept in p.patrons once it has moved; until then read from what the player already has. */
export function patronValue(state, id) {
  const p = state.player, m = p.meters;
  if (p.patrons?.[id] != null) return p.patrons[id];
  const seed = { editor: 40 + m.press / 3, readers: 30 + m.profile / 2, members: 45 + (p.groups?.labour || 0) / 4, clients: 45, council: 40 + m.local / 4, legislature: 50, principal: 50 + m.caucus / 5, director: 45 + m.caucus / 5, board: 50 }[id];
  return round(clamp(seed ?? 50, 0, 100), 1);
}
export const leaderScore = (m) => clamp(0.4 * m.leader.loyalty + 0.6 * m.leader.competence - 0.5 * m.leader.liability, 0, 100);

/** The six patron bars for an MP, as views over existing meters (§4.5). */
export function bars(state) {
  const p = state.player, m = p.meters;
  const v = {
    leader: { value: leaderScore(m), parts: [{ label: 'Loyalty', value: m.leader.loyalty }, { label: 'Competence', value: m.leader.competence }, { label: 'Liability', value: m.leader.liability }] },
    whip: { value: (m.whip + 100) / 2, parts: [{ label: 'Whip', value: m.whip }] },
    caucus: { value: m.caucus, parts: [{ label: 'Caucus', value: m.caucus }] },
    association: { value: p.association.health, parts: [{ label: 'Health', value: p.association.health }, { label: 'Members', value: p.association.members }] },
    constituents: { value: m.local, parts: [{ label: 'Local', value: m.local }, { label: 'Open cases', value: p.caseQueue.length }] },
    donors: { value: p.money.donors.confidence, parts: [{ label: 'Donors', value: Math.round(p.money.donors.count) }, { label: 'Avg gift $', value: p.money.donors.avgGift }] },
  };
  for (const id of OWN_PATRONS) if ((POSITION_PATRONS[state.player.position || 'mp'] || []).includes(id)) v[id] = { value: patronValue(state, id), parts: [] };
  const pn = state.player.work?.principalName;
  return Object.entries(v).map(([id, x]) => ({ id, patron: id, label: pn && (id === 'principal' || id === 'director') ? `${BAR_LABELS[id]}: ${pn}` : BAR_LABELS[id], value: round(x.value, 1), band: x.value < 15 ? 'collapsed' : x.value < 30 ? 'low' : x.value >= 70 ? 'high' : 'ok', parts: x.parts }));
}
/** The underlying meter a bar rule moves (§4.5: "a rule that moves a bar applies to the underlying meter"). */
function moveBar(state, id, amount, reason) {
  const path = { leader: 'leader.loyalty', whip: 'whip', caucus: 'caucus', association: 'association', constituents: 'local', donors: null }[id];
  // rewards ride the stat curve like any gain (balance review: a quarter's objectives took Local from 80 to 96);
  // penalties land in full
  if (id === 'whip') return applyDelta(state, { path, amount: amount * 2, reason, kind: amount < 0 ? 'system' : 'event', noCurve: amount < 0 });
  if (id === 'donors') { state.player.money.donors.confidence = clamp(state.player.money.donors.confidence + amount, 0, 100); return amount; }
  if (OWN_PATRONS.includes(id)) return movePatron(state, id, amount, reason);
  return applyDelta(state, { path, amount, reason, kind: amount < 0 ? 'system' : 'event', noCurve: amount < 0 });
}

/** Move a position patron's standing (the ledger names it). */
export function movePatron(state, id, amount, reason) {
  const P = (state.player.patrons ||= {});
  const was = patronValue(state, id);
  P[id] = round(clamp(was + amount, 0, 100), 1);
  const got = round(P[id] - was, 2);
  if (got) (state.player.patronLog ||= []).push({ week: state.week, id, amount: got, reason });
  if ((state.player.patronLog || []).length > 60) state.player.patronLog.splice(0, state.player.patronLog.length - 60);
  return got;
}
/** Which patrons a position has (POSITION_PATRONS): nobody outside a party room has a leader to please, no riding means nobody at home. */
export function hasPatron(state, id) {
  const p = state.player, pos = p.position || 'mp';
  if (!(POSITION_PATRONS[pos] || POSITION_PATRONS.mp).includes(id)) return false;
  if (['leader', 'whip', 'caucus'].includes(id) && sitsOutside(state)) return false; // no party room: nobody there to please or to lose
  if (id === 'association' || id === 'constituents') return !p.ridingDeferred && !!p.ridingId;
  return true;
}
/** The bars shown on the Career page: the patrons this position has; a reporter's standing is with readers and sources. */
export function shownBars(state) {
  const p = state.player, m = p.meters;
  const band = (v) => (v < 15 ? 'collapsed' : v < 30 ? 'low' : v >= 70 ? 'high' : 'ok');
  if ((p.position || 'mp') === 'media') return [...bars(state).filter((b) => hasPatron(state, b.id)), { id: 'press', patron: 'press', label: 'Standing in the Gallery', value: round(m.press, 1), band: band(m.press), parts: [] }];
  const order = POSITION_PATRONS[p.position || 'mp'] || [];
  return bars(state).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).filter((b) => hasPatron(state, b.id)).map((b) => (b.id === 'caucus' && (p.position || 'mp') !== 'mp' && p.position !== 'senator' ? { ...b, label: 'The party' } : b));
}
/** 30/15 thresholds: warnings and collapses, once per crossing (Resolve step 12). Returns slips for the in-tray. */
export function checkBars(state, world) {
  const p = state.player;
  const slips = [];
  const flags = (p.barFlags ||= {});
  for (const b of bars(state)) {
    if (!hasPatron(state, b.id)) continue; // no riding: nobody at home to lose; no seat: no whip; the Gallery: no party room
    const f = (flags[b.id] ||= { warned: false, collapsed: false });
    if (b.value < 30 && !f.warned) { f.warned = true; slips.push(warningSlip(state, world, b)); state.log.push({ week: state.week, type: 'bar_warning', ref: b.id }); }
    if (b.value >= 30) { f.warned = false; if (f.collapsed) { f.collapsed = false; state.log.push({ week: state.week, type: 'bar_recovered', ref: b.id }); if (b.id === 'whip') p.noSlots = false; } }
    if (b.value < 15 && !f.collapsed) {
      f.collapsed = true;
      state.log.push({ week: state.week, type: 'bar_collapse', ref: b.id });
      if (b.id === 'leader') p.posts = p.posts.filter((x) => POSTS[x.post]?.tier === 0 && x.post !== 'committee_member');
      if (b.id === 'whip') p.noSlots = true;
      if (b.id === 'caucus') { applyDelta(state, { path: 'caucus', amount: -5, reason: 'A caucus revolt against you', kind: 'event' }); }
      if (b.id === 'association') (state.flags ||= {}).nominationChallenge = true;
      if (b.id === 'constituents') (state.flags ||= {}).absenteeStoryline = true;
      if (b.id === 'donors') p.money.donors.yieldMult = (p.money.donors.yieldMult ?? 1) * 0.5;
      slips.push({ ...warningSlip(state, world, b), urgent: true, text: `${BAR_LABELS[b.id]} confidence has collapsed.` });
    }
  }
  p.bars = Object.fromEntries(bars(state).map((b) => [b.id, { value: b.value, band: b.band, collapsed: flags[b.id]?.collapsed || false }]));
  return slips;
}
const PATRON_WARN = {
  editor: 'The editor wants a word: the desk has had thin copy from you, or none.', readers: 'Letters to the editor ask what happened to your byline.',
  members: 'The executive board says the members are asking what their dues buy.', clients: 'A client has asked for a meeting about the retainer.',
  council: 'Council is restless, and the ratepayers\' association has booked the hall.', legislature: 'The House leader says your seat in the legislature is looking empty.',
  principal: 'Your principal asked, in front of the others, where the briefing was.', director: 'The national director wants to know what you have been doing in the field.',
  board: 'The chairman of the board would like a quiet lunch.',
};
function warningSlip(state, world, b) {
  const p = state.player;
  const from = { leader: state.parties?.[p.party]?.leaderId || world.partyLeaders?.[p.party], whip: p.people.deputy_whip || (p.party === (state.government?.party || 'PC') ? officersNow(state, world).chiefGovernmentWhip : p.party === officersNow(state, world).opposition ? officersNow(state, world).chiefOppositionWhip : state.parties?.[p.party]?.leaderId || world.partyLeaders?.[p.party]), caucus: p.people.deputy_whip, association: p.association.presidentNpcId, constituents: p.people.local_editor, donors: p.people.treasurer }[b.id];
  const own = { editor: p.people?.editor || null, principal: p.people?.principal || null, director: p.people?.director || null, clients: p.people?.client || null, members: p.people?.steward || null, board: p.people?.chairman || null, council: p.people?.city_clerk || null, legislature: p.people?.prov_whip || null };
  if (!from && own[b.id]) return { id: `s_bar_${b.id}_${state.week}`, from: own[b.id], week: state.week, text: PATRON_WARN[b.id], options: ['R-call', 'R-ignore'], lapseWeek: state.week + 2, urgent: false, kind: 'bar_warning', patron: b.id };
  if (PATRON_WARN[b.id]) return { id: `s_bar_${b.id}_${state.week}`, from: from || p.staff?.la || null, week: state.week, text: PATRON_WARN[b.id], options: ['R-call', 'R-ignore'], lapseWeek: state.week + 2, urgent: false, kind: 'bar_warning', patron: b.id };
  const text = { leader: "The leader's office has noticed.", whip: 'The whip wants a word about attendance and loyalty.', caucus: 'Colleagues are cooling on you.', association: 'The association president called: the executive is restless.', constituents: 'The local weekly asks where its MP has been.', donors: "A big donor has stopped returning calls." }[b.id];
  return { id: `s_bar_${b.id}_${state.week}`, from, week: state.week, text, options: ['R-call', 'R-ignore'], lapseWeek: state.week + 2, urgent: false, kind: 'bar_warning', patron: b.id };
}

// ------------------------------------------------------------------------------------------------ objectives
const OBJ = {
  whip: [
    { id: 'attend_caucus', text: 'Attend every national caucus', test: 'caucus_all', end: true },
    { id: 'duty_hours', text: 'Take 6 hours of extra House or whip duty', test: 'hours', acts: ['house_duty_extra', 'whip_duty'], n: 6, sitting: true },
    { id: 'casework_lt_10', text: 'Keep the casework queue under 10', test: 'casework_lt', n: 10, end: true },
    { id: 'confidence_votes', text: 'Attend every confidence vote', test: 'confidence_all', end: true, sitting: true },
    { id: 'senate6', text: 'Six hours in the Senate chamber', test: 'hours', acts: ['senate_sitting'], n: 6, sitting: true },
  ],
  association: [
    { id: 'raise', text: 'Raise $3,000', test: 'raised', n: 3000 },
    { id: 'members', text: 'Sign up 50 new members', test: 'members', n: 50 },
    { id: 'exec', text: 'Meet the executive three times', test: 'exec', n: 3 },
  ],
  leader: [
    { id: 'caucus_voice', text: 'Speak (or submit) in caucus once', test: 'docs', kinds: ['caucus_speech', 'caucus_submission'], n: 1 },
    { id: 'no_off_line', text: 'Stay on the party line', test: 'off_line_zero', end: true },
    { id: 'release', text: 'Put out a press release', test: 'docs', kinds: ['press_release', 'statement'], n: 1 },
  ],
  caucus: [
    { id: 'social', text: 'Six hours on the social circuit', test: 'hours', acts: ['social_circuit'], n: 6 },
    { id: 'committee', text: 'Nine hours of committee work', test: 'hours', acts: ['committee_work'], n: 9, sitting: true },
  ],
  constituents: [
    { id: 'clinics', text: 'Hold two constituency clinics', test: 'hours', acts: ['clinic'], n: 8 },
    { id: 'events', text: 'Twelve hours on the local events circuit', test: 'hours', acts: ['events_circuit', 'door_knock'], n: 12 },
    // batch 7: judged on the gain over the quarter, not a fixed bar a long-serving member clears without trying
    { id: 'local_gain', text: 'Gain local standing over the quarter (above 80, hold it)', test: 'local_gain', n: 2, end: true },
    { id: 'local_55', text: 'Local standing at 55 or better', test: 'local_at_least', n: 55, end: true, retired: true },
  ],
  donors: [
    { id: 'calls', text: 'Ten hours of fundraising calls', test: 'hours', acts: ['fundraising_calls'], n: 10 },
    { id: 'keep_list', text: 'Keep the donor list from shrinking', test: 'donors_kept', end: true },
    { id: 'dinner', text: 'Host a fundraising dinner', test: 'work', ids: ['biz_dinner'], n: 1 },
  ],
  // the patrons of the positions outside the House (careers batch 6): each sets work the position can do
  editor: [
    { id: 'file3', text: 'File three stories that run', test: 'docs', kinds: ['news_story', 'column'], n: 3 },
    { id: 'cover2', text: 'Cover two events for the desk', test: 'kind', kinds: ['cover'], n: 2 },
    { id: 'interview2', text: 'Two interviews on the record', test: 'kind', kinds: ['interview'], n: 2 },
  ],
  readers: [
    { id: 'write8', text: 'Eight hours at the typewriter', test: 'hours', acts: ['write_story'], n: 8 },
    { id: 'column1', text: 'A column readers talk about', test: 'docs', kinds: ['column'], n: 1 },
    { id: 'readers50', text: 'Readers at 50 or better', test: 'patron_at_least', patron: 'readers', n: 50, end: true },
  ],
  members: [
    { id: 'bargain', text: 'Lead a round of bargaining', test: 'work', ids: ['union_bargain'], n: 1 },
    { id: 'rally', text: 'Call a rally, or put the local behind a candidate', test: 'work', ids: ['union_rally', 'union_endorse'], n: 1 },
    { id: 'members50', text: 'The members\' confidence at 50 or better', test: 'patron_at_least', patron: 'members', n: 50, end: true },
  ],
  clients: [
    { id: 'sign', text: 'Sign a new client', test: 'clients_signed', n: 1 },
    { id: 'brief2', text: 'Brief a minister\'s office twice', test: 'work', ids: ['lob_brief'], n: 2 },
    { id: 'reception', text: 'Host a reception on the Hill', test: 'work', ids: ['lob_reception'], n: 1 },
  ],
  council: [
    { id: 'chair2', text: 'Chair council twice', test: 'work', ids: ['mayor_council'], n: 2 },
    { id: 'ottawa', text: 'Take the town\'s case to Ottawa', test: 'work', ids: ['mayor_ottawa'], n: 1 },
    { id: 'ribbon', text: 'Open something', test: 'work', ids: ['mayor_ribbon'], n: 1 },
  ],
  legislature: [
    { id: 'question2', text: 'Two questions in the legislature', test: 'work', ids: ['mla_question'], n: 2 },
    { id: 'fedprov', text: 'Carry a federal-provincial file', test: 'work', ids: ['mla_file'], n: 1 },
    { id: 'machine', text: 'Lend your machine to the federal riding', test: 'work', ids: ['mla_organise'], n: 1 },
  ],
  principal: [
    { id: 'brief8', text: 'Eight hours briefing your principal', test: 'hours', acts: ['brief_principal'], n: 8 },
    { id: 'speech6', text: 'Six hours on your principal\'s speeches', test: 'hours', acts: ['speechwrite'], n: 6 },
  ],
  director: [
    { id: 'field', text: 'Run a field school for volunteers', test: 'work', ids: ['org_field'], n: 1 },
    { id: 'recruit', text: 'Recruit a candidate', test: 'work', ids: ['org_recruit'], n: 1 },
    { id: 'lists', text: 'Clean the membership lists', test: 'work', ids: ['org_list'], n: 1 },
  ],
  board: [
    { id: 'chamber', text: 'Speak to the Chamber of Commerce', test: 'work', ids: ['biz_chamber'], n: 1 },
    { id: 'minister', text: 'A word with the minister', test: 'work', ids: ['biz_minister'], n: 1 },
    { id: 'appear', text: 'Speak for the company in public', test: 'appear', n: 1 },
  ],
};
// the party, for a position outside the caucus room: what it can do for the party in public
const PARTY_OBJ = [
  { id: 'tour', text: 'Four hours on a regional tour for the party', test: 'hours', acts: ['regional_tour'], n: 4 },
  { id: 'appear2', text: 'Two public appearances', test: 'appear', n: 2 },
  { id: 'release', text: 'Put out a press release', test: 'docs', kinds: ['press_release', 'statement'], n: 1 },
];
export const OBJECTIVES = OBJ;

/** The current objective quarter: weeks 1–17 (prologue and summer), 18–31 (Q4 1979), then calendar quarters (D18). */
export function objectiveQuarter(week) {
  if (week <= 17) return { id: '1979-summer', from: 1, to: 17 };
  if (week <= 31) return { id: '1979Q4', from: 18, to: 31 };
  const q = quarterOf(week);
  let from = week, to = week;
  while (from > 32 && quarterOf(from - 1) === q) from--;
  while (quarterOf(to + 1) === q) to++;
  return { id: q, from, to };
}

/** Issue the quarter's objectives (2–3 per patron, chosen by code so ordinary play can meet them). */
export function issueObjectives(state, world) {
  const p = state.player;
  const Q = objectiveQuarter(state.week);
  // one set per patron per quarter: a change of career (careerchange.js) brings the new patrons' sets mid-quarter
  const has = new Set(p.objectives.filter((o) => o.quarter === Q.id).map((o) => o.patron));
  p.objectiveQuarter = Q.id;
  const sittingWeeks = countSitting(world, Q.from, Q.to);
  const rng = rngFor(state, 'objectives', Q.id);
  const issued = [];
  const pos = p.position || 'mp';
  for (let [patron, menu] of Object.entries(OBJ)) {
    if (!hasPatron(state, patron) || has.has(patron)) continue; // a patron the position does not have sets none; nor one already set
    const mpOnly = new Set(['attend_caucus', 'duty_hours', 'casework_lt_10', 'confidence_votes', 'committee', 'caucus_voice', 'clinics']);
    if (pos !== 'mp') menu = menu.filter((o) => !mpOnly.has(o.id));
    if (patron === 'caucus' && pos !== 'mp' && pos !== 'senator') menu = [...menu, ...PARTY_OBJ.filter((o) => !(OBJ.leader.some((x) => x.id === o.id) && hasPatron(state, 'leader')))];
    // only what the position can actually do this quarter (careers batch 6): activities it may book, documents it
    // may write, its own work and appearances (ladders.js objectiveDoable)
    menu = menu.filter((o) => !o.retired && objectiveDoable(state, world, o, sittingWeeks));
    if (!menu.length) continue;
    const ok = menu.filter((o) => !o.sitting || sittingWeeks >= 3).filter((o) => o.id !== 'confidence_votes' || (state.house?.pendingVotes || []).some((v) => v.week >= Q.from && v.week <= Q.to));
    if (!ok.length) continue;
    const n = Math.min(ok.length, patron === 'caucus' || patron === 'donors' ? 2 : rng.int(2, 3));
    const items = rng.shuffle(ok).slice(0, n).map((o) => ({ id: `obj_${Q.id}_${patron}_${o.id}`, key: o.id, text: o.text, test: o.test, done: false }));
    const set = { patron, quarter: Q.id, fromWeek: Q.from, toWeek: Q.to, items, status: 'open', startDonors: Math.round(p.money.donors.count), startLocal: Math.round((p.meters.local || 0) * 10) / 10 };
    p.objectives.push(set);
    issued.push(set);
  }
  return issued;
}
function countSitting(world, a, b) {
  let n = 0;
  const sits = world.calendar?.sittings || [];
  for (let w = a; w <= b; w++) { const d = weekStart(w); if (sits.some((s) => s.from <= d && s.to >= d)) n++; }
  return n;
}
function itemDone(state, set, item, atEnd) {
  const p = state.player;
  const def = OBJ[set.patron]?.find((o) => o.id === item.key) || PARTY_OBJ.find((o) => o.id === item.key);
  if (!def) return false;
  const c = (p.objCounters || {})[set.quarter] || { hours: {}, docs: {}, confidenceVotes: {} };
  const inQ = (w) => w >= set.fromWeek && w <= set.toWeek;
  switch (def.test) {
    case 'work': return (p.office?.work || []).filter((w) => inQ(w.week) && def.ids.includes(w.id)).length >= def.n;
    case 'kind': return (p.office?.work || []).filter((w) => inQ(w.week) && def.kinds.includes(w.kind)).length >= def.n;
    case 'appear': return (p.office?.appearances || []).filter((a) => inQ(a.week)).length >= def.n;
    case 'clients_signed': return (p.office?.book?.clients || []).filter((x) => inQ(x.since)).length >= def.n;
    case 'patron_at_least': return atEnd && patronValue(state, def.patron) >= def.n;
    case 'hours': return def.acts.reduce((s, a) => s + (c.hours[a] || 0), 0) >= def.n;
    case 'docs': return def.kinds.reduce((s, k) => s + (c.docs[k] || 0), 0) >= def.n;
    case 'raised': return (c.raised || 0) >= def.n;
    case 'members': return (c.members || 0) >= def.n;
    case 'exec': return (c.exec || 0) >= def.n;
    case 'caucus_all': return atEnd && (c.caucusSkipped || 0) === 0 && (c.caucusAttended || 0) >= 1;
    case 'casework_lt': return atEnd && p.caseQueue.length < def.n;
    case 'confidence_all': return atEnd && (c.confidenceVotes?.missed || 0) === 0 && (c.confidenceVotes?.attended || 0) >= 1;
    case 'off_line_zero': return atEnd && (c.offLine || 0) === 0;
    case 'local_at_least': return atEnd && p.meters.local >= def.n;
    case 'local_gain': { if (!atEnd) return false; const st = set.startLocal ?? 50; return st >= 80 ? p.meters.local >= st - 1 : p.meters.local >= st + def.n; }
    case 'donors_kept': return atEnd && p.money.donors.count >= set.startDonors - 1;
    default: return false;
  }
}

/** Update objective progress; close sets at quarter end (Resolve step 12). Returns completed/missed events. */
export function checkObjectives(state, world) {
  const p = state.player;
  const out = [];
  for (const set of p.objectives.filter((s) => s.status === 'open')) {
    const atEnd = state.week >= set.toWeek;
    for (const it of set.items) if (!it.done && itemDone(state, set, it, atEnd)) it.done = true;
    // a set completes only in a week the member actually played (a held week never completes one, §6.5)
    if (set.items.every((i) => i.done) && !(p.nmr?.consecutive > 0)) {
      set.status = 'done'; set.doneWeek = state.week;
      const gain = 8 + rngFor(state, 'obj-gain', set.patron).int(0, 7);
      moveBar(state, set.patron, gain, `${BAR_LABELS[set.patron]} objectives met`);
      p.objectiveSetsDone = (p.objectiveSetsDone || 0) + 1;
      state.log.push({ week: state.week, type: 'objective_set_done', ref: set.patron });
      out.push({ kind: 'done', patron: set.patron, gain });
    } else if (atEnd) {
      set.status = 'missed';
      const missed = set.items.filter((i) => !i.done).length;
      moveBar(state, set.patron, -3 * missed, `${BAR_LABELS[set.patron]} objectives missed`);
      out.push({ kind: 'missed', patron: set.patron, missed });
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ gates (§6.2)
export function accomplishmentWeight(p, week) {
  return (p.accomplishments || []).reduce((s, a) => s + (week - a.week > 156 ? a.weight / 2 : a.weight), 0);
}
const majorScandalRecent = (state, weeks) => (state.player.accomplishmentsLog || []).some((x) => x.kind === 'scandal_major' && state.week - x.week < weeks);

/** Gate check for a post: {ok, unmet: [{req, have, need, how}]}. */
export function gates(state, world, post) {
  const p = state.player, m = p.meters;
  const wih = weeksInHouse(state);
  const acc = accomplishmentWeight(p, state.week);
  const unmet = [];
  const need = (cond, req, have, needV, how) => { if (!cond) unmet.push({ req, have, need: needV, how }); };
  const tier = POSTS[post]?.tier;
  if (tier == null) return { ok: false, unmet: [{ req: 'unknown post' }] };
  if (p.menaces.rumour >= 5) unmet.push({ req: 'Rumour below 5', have: p.menaces.rumour, need: '< 5', how: ['wait it out', 'stay clean'] });
  if ((p.nmr?.consecutive || 0) >= 2) unmet.push({ req: 'Be seen to show up', have: `${p.nmr.consecutive} weeks absent`, need: 'present', how: ['play a week'] });
  if (p.outOfCaucus) unmet.push({ req: 'Sit in caucus', have: 'out', need: 'in', how: ['bring Rumour below 5'] });
  if (tier === 0.5) {
    need(wih >= 8, 'Weeks in the House', wih, 8, ['time']);
    need(m.whip >= 0 || (p.objectiveSetsDone || 0) > 0, 'Whip ≥ 0 or a completed objective set', m.whip, '≥ 0', ['whip_duty', 'house_duty_extra', 'objectives']);
  } else if (post === 'prized_committee') {
    need(wih >= 8, 'Weeks in the House', wih, 8, ['time']);
    need(m.whip >= 10, 'Whip ≥ 10', round(m.whip, 1), 10, ['whip_duty', 'house_duty_extra', 'attend caucus']);
  } else if (post === 'regional_chair') {
    need(wih >= 26, 'Weeks in the House', wih, 26, ['time']);
    need(acc >= 1, 'Accomplishment weight', acc, 1, ['finish an arc']);
  } else if (post === 'parl_secretary' || post === 'critic') {
    need(wih >= 26, 'Weeks in the House', wih, 26, ['time']);
    need(acc >= 1, 'Accomplishment weight', acc, 1, ['finish an arc', 'two Triumphs on one file']);
    need(m.leader.competence >= 40, 'Leader: competence ≥ 40', round(m.leader.competence, 1), 40, ['caucus_submission', 'qp', 'committee_work']);
    need(m.whip >= 20, 'Whip ≥ 20', round(m.whip, 1), 20, ['whip_duty', 'house_duty_extra']);
    need(!majorScandalRecent(state, 26), 'No major scandal in 26 weeks', 'surfaced', 'none', ['time']);
  }
  else if (post === 'minister_of_state' || post === 'minister') {
    const gov = state.government?.party === p.party;
    const seat = Object.values(state.ridings || {}).some((r) => r.mp === p.id);
    need(gov, 'Sit on the government side', gov ? 'government' : 'opposition', 'government', ['an election won', 'a change of government']);
    need(seat, 'A seat in the House', seat ? 'yes' : 'no', 'yes', ['win a seat']);
    const ls = leaderScore(m);
    need(ls >= CABINET.leaderScore, "The leader's regard", round(ls, 1), CABINET.leaderScore, ['caucus_speech', 'stay on the line', 'qp']);
    const M = merit(state, world).merit;
    if (post === 'minister_of_state') {
      const t1 = Math.max(-1, ...p.posts.filter((x) => { const t = x.tier ?? POSTS[x.post]?.tier ?? 0; return t >= 1 && t < 2; }).map((x) => state.week - (x.since ?? state.week)));
      need(t1 >= CABINET.tier1Weeks, 'A tier-1 post held (parliamentary secretary, regional chair, a prized committee)', t1 < 0 ? 'none' : `${t1} weeks`, `${CABINET.tier1Weeks} weeks`, ['win a selection round']);
      need(M >= CABINET.stateMerit, 'Merit', round(M, 1), CABINET.stateMerit, ['objectives', 'qp', 'committee_work']);
    } else {
      const ms = p.posts.find((x) => x.post === 'minister_of_state');
      const held = ms ? state.week - (ms.since ?? state.week) : -1;
      need(held >= CABINET.stateWeeks, 'Time as a minister of state', held < 0 ? 'not one' : `${held} weeks`, `${CABINET.stateWeeks} weeks`, ['time', 'a good record in the job']);
      need(M >= CABINET.portfolioMerit, 'Merit', round(M, 1), CABINET.portfolioMerit, ['objectives', 'qp', 'cabinet_memo']);
    }
    need(!majorScandalRecent(state, 26), 'No major scandal in 26 weeks', 'surfaced', 'none', ['time']);
  }
  return { ok: unmet.length === 0, unmet };
}

/** The Career screen's "next door": the nearest gate, its 1–3 unmet requirements and what moves them. */
export function nextDoor(state, world) {
  // the caucus ladder is for a sitting member; every other position climbs its own (ladders.js)
  if ((state.player.position || 'mp') !== 'mp') return ladderDoor(state, world);
  if (state.player.seatless) return null;
  const held = new Set(state.player.posts.map((x) => x.post));
  const p = state.player;
  if (state.parties?.[p.party]?.leaderId === p.id) return { post: 'leader', label: state.government?.pm === p.id ? 'Prime Minister' : 'Party leader', ok: true, unmet: [], note: state.government?.pm === p.id ? 'You lead the government. The door now is the next election: keep the House and the country.' : 'You lead the party. The next door is government: win the House, or bring the government down and win the election after.', ...roundInfo(state), counts: [] };
  if (held.has('minister')) return { post: 'minister', label: p.minister?.title || 'Minister', ok: true, unmet: [], note: 'You are in cabinet. Keep the leader\'s regard: a shuffle can move you up, sideways or out.', ...roundInfo(state), counts: COUNTS_MP(state) };
  const tier1 = state.player.posts.some((x) => { const t = x.tier ?? POSTS[x.post]?.tier ?? 0; return t >= 1 && t < 2; });
  const govSide = state.government?.party === p.party;
  const order = held.has('minister_of_state') ? ['minister'] : tier1 && govSide ? ['minister_of_state'] : ['caucus_committee_secretary', 'prized_committee', 'parl_secretary', 'regional_chair'];
  let best = null;
  for (const post of order) {
    if (held.has(post)) continue;
    const g = gates(state, world, post);
    if (!best || g.unmet.length < best.unmet.length) best = { post, label: POSTS[post].label, tier: POSTS[post].tier, ...g };
    if (g.ok) break;
  }
  if (best) best.unmet = best.unmet.slice(0, 3);
  if (best) Object.assign(best, roundInfo(state), { counts: COUNTS_MP(state) });
  return best;
}
/** When the next round is, in words. */
export function roundInfo(state) {
  const w = nextRoundWeek(state), n = Math.max(0, w - state.week);
  return { nextRound: w, nextRoundWords: n <= 0 ? 'this week' : n === 1 ? 'next week' : `in ${n} weeks`, rounds: (state.careers?.rounds || []).length };
}

// ------------------------------------------------------------------------------------------------ selection (§6.3)
const REGION_NEED = { PC: { Quebec: 95, Atlantic: 55, BC: 45, Ontario: 35, Prairies: 30, North: 60 }, LIB: { Prairies: 95, BC: 90, Quebec: 30, Ontario: 35, Atlantic: 45, North: 60 } };

/**
 * What the selectors read of a member's record in the last year: Question Period exchanges won, committee hours,
 * and the caucus committee reports (submissions) that were judged. → {qpWins, committeeHours, reports, value (0-10)}
 */
export function houseRecord(state) {
  const p = state.player, since = state.week - 52;
  const qpWins = (state.log || []).filter((x) => x.type === 'qp_live' && x.won === true && x.week > since).length;
  let committeeHours = 0;
  for (const c of Object.values(p.objCounters || {})) committeeHours += c?.hours?.committee_work || 0;
  const reports = Object.values(p.docs || {}).filter((d) => d && d.kind === 'caucus_submission' && ['judged', 'applied', 'aide'].includes(d.status) && (d.week ?? state.week) > since).length;
  const value = round(Math.min(10, qpWins * 1.5 + Math.min(4, committeeHours / 6) + reports * 2), 2);
  return { qpWins, committeeHours: round(committeeHours, 1), reports, value };
}

/** Merit with its named terms (for the debrief's weakest term and the ledger). */
export function merit(state, world, { file = null } = {}) {
  const p = state.player, m = p.meters;
  const region = world.ridingById[p.ridingId]?.region;
  const fm = file ? p.fileMastery[file] || 0 : Math.max(0, ...Object.values(p.fileMastery || { x: 0 }));
  const competence = Math.min(50, 0.5 * fm + 10 * accomplishmentWeight(p, state.week));
  const regionNeed = REGION_NEED[p.party]?.[region] ?? SELECTION.regionNeedDefault;
  const seniority = Math.min(100, weeksInHouse(state) / 5);
  const scandal = 15 * (p.liabilities || []).filter((l) => l.surfaced && l.severity === 'major' && state.week - (l.surfacedWeek || 0) < 52).length + 4 * p.menaces.rumour;
  const envy = 5 * p.posts.filter((x) => (POSTS[x.post]?.tier || 0) > 0 && state.week - x.since < 104).length;
  // a record counts in a biography's favour; and the same record is the yardstick until it has been matched here
  const bio = Math.min(15, (p.traits.includes('dynasty') ? 5 : 0) + (p.traits.includes('networker') ? 3 : 0) + Math.min(10, (p.stature || 0) / 5));
  const expectLevel = p.expect?.level || 0;
  const proven = expectLevel ? Math.min(1, ((p.accomplishments || []).length + (p.objectiveSetsDone || 0)) / expectLevel) : 1;
  const objectives = SELECTION.objectiveSetBonus * Math.min(2, p.objectiveSetsDone || 0);
  const rec = houseRecord(state);
  const terms = [
    { id: 'leader', label: 'The leader\'s view', value: 0.30 * leaderScore(m), max: 30 },
    { id: 'caucus', label: 'Caucus standing', value: 0.20 * m.caucus, max: 20 },
    { id: 'press', label: 'Press', value: 0.15 * m.press, max: 15 },
    { id: 'competence', label: 'Competence on the file', value: 0.15 * competence, max: 7.5 },
    { id: 'region', label: 'Regional need', value: 0.10 * regionNeed, max: 10 },
    { id: 'seniority', label: 'Seniority', value: 0.10 * seniority, max: 10 },
    { id: 'objectives', label: 'Patron objectives met', value: objectives, max: 12 },
    { id: 'house', label: 'The record in the House (QP wins, committee work and reports)', value: rec.value, max: 10 },
    { id: 'bio', label: 'Biography', value: bio, max: 15 },
    { id: 'scandal', label: 'Scandal drag', value: -scandal, max: 0 },
    { id: 'envy', label: 'Envy (the tall poppy)', value: -envy, max: 0 },
    ...(expectLevel ? [{ id: 'expectations', label: `Judged as ${String(p.expect.label || '').toLowerCase()}`, value: round(-expectLevel * 2.5 * (1 - proven), 2) || 0, max: 0 }] : []),
  ];
  return { merit: round(terms.reduce((s, t) => s + t.value, 0), 2), terms };
}

/**
 * A tier-0.5 selection round (weeks 19 and 24; D19). The field is the party's backbenchers in the player's region;
 * about 1 role per 4 backbenchers per session, split over the two rounds. Returns the debrief.
 */
export function selectionRound(state, world, { tier = 0.5 } = {}) {
  const p = state.player;
  const region = world.ridingById[p.ridingId]?.region;
  const ministers = new Set(ministersNow(state, world).map((x) => x.npcId));
  const officers = new Set(Object.values(world.houseOfficers || {}));
  const field = Object.keys(state.ridings).map((rid) => state.ridings[rid].mp).filter((id) => id && id !== p.id && partyOf(state, world, id) === p.party
    && world.ridingById[Object.keys(state.ridings).find((k) => state.ridings[k].mp === id)]?.region === region && !ministers.has(id) && !officers.has(id)
    && !(state.npcs[id]?.posts || []).some((x) => (POSTS[x]?.tier ?? 0) >= 0.5));
  const roles = Math.max(1, Math.round((field.length + 1) / HOUSE.rolesPerBackbenchers / 2));
  const g = gates(state, world, 'caucus_committee_secretary');
  const rng = rngFor(state, 'selection', tier);
  const scored = field.map((id) => {
    const d = state.npcs[id] || {};
    const base = d.merit ?? round(rngFrom(state.seed, 'npc-merit', id).normal(SELECTION.rivalMean, SELECTION.rivalSd), 1);
    return { id, score: base + rng.range(-SELECTION.poolNoise, SELECTION.poolNoise) };
  });
  const M = merit(state, world);
  const mine = { id: p.id, score: M.merit + rng.range(-SELECTION.poolNoise, SELECTION.poolNoise) };
  if (g.ok) scored.push(mine);
  scored.sort((a, b) => b.score - a.score);
  const winners = scored.slice(0, roles);
  for (const w of winners) if (w.id !== p.id) { const d = state.npcs[w.id] ||= {}; d.posts ||= []; if (!d.posts.includes('caucus_committee_secretary')) d.posts.push('caucus_committee_secretary'); }
  const rank = g.ok ? scored.findIndex((s) => s.id === p.id) + 1 : null;
  let won = !!winners.find((w) => w.id === p.id);
  let post = null;
  if (won && p.posts.some((x) => (x.tier ?? POSTS[x.post]?.tier ?? 0) === 0.5)) won = false;   // one tier-0.5 post at a time
  if (won) {
    const held = new Set(p.posts.map((x) => x.post));
    // a government lead on a bill is a government member's post; nobody is given a post twice
    post = rng.pick(['caucus_committee_secretary', 'special_committee_seat', 'deputy_regional_chair', ...(state.government?.party === p.party ? ['bill_lead'] : [])].filter((x) => !held.has(x))) || null;
    if (post) { p.posts.push({ post, detail: POSTS[post].label, since: state.week, tier: 0.5 }); state.log.push({ week: state.week, type: 'post_won', ref: post, tier: 0.5 }); } else won = false;
  }
  const winnerScore = winners[winners.length - 1]?.score ?? 0;
  const gap = g.ok ? winnerScore - mine.score : null;
  const weakest = [...M.terms].filter((t) => t.max > 0).sort((a, b) => a.value / a.max - b.value / b.max)[0];
  const debrief = {
    week: state.week, tier, roles, fieldSize: scored.length, rank, won, post,
    gap: gap == null ? null : gap <= 0 ? 'won' : gap < 5 ? 'close' : gap < 12 ? 'clear' : 'distant',
    weakest: weakest ? weakest.label : null, gated: !g.ok, unmet: g.unmet,
    line: !g.ok ? `You were not on the slate: ${g.unmet.map((u) => u.req).join('; ')}.`
      : won ? `You got it: ${POSTS[post].label}. ${rank === 1 ? 'Top of the slate.' : `${ordinal(rank)} of ${scored.length}.`}`
        : `${ordinal(rank)} of ${scored.length}; ${gap < 5 ? 'close' : gap < 12 ? 'a clear gap' : 'a distant'} ${gap < 5 ? '' : 'gap '}behind the last pick. The whip's office says: "${WEAK_LINES[weakest?.id] || 'not yet'}".`,
  };
  p.debriefs.push(debrief);
  p.slate = scored.slice(0, 7).map((s) => ({ id: s.id, rankOnly: true }));
  return debrief;
}
const WEAK_LINES = { house: 'nobody has seen you win anything in the House or in committee', leader: "the leader's office wants to see more of you", caucus: 'colleagues do not know you yet', press: 'the Gallery has not noticed you', competence: 'not ready on the file', region: 'the region is already well served', seniority: 'wait your turn', objectives: 'meet your objectives first', bio: 'nobody knows your story' };
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th'}`;

/** Week-20 committee assignment (Striking Committee list): the player's best file. */
export function assignCommittee(state, world) {
  const p = state.player;
  if (p.house.committee || sitsOutside(state)) return null; // committee seats are in the parties' gift
  const COMMITTEES = { transport: 'Transport and Communications', finance: 'Finance, Trade and Economic Affairs', agriculture: 'Agriculture', fisheries: 'Fisheries and Forestry', health: 'Health, Welfare and Social Affairs', defence: 'External Affairs and National Defence', external: 'External Affairs and National Defence', energy: 'National Resources and Public Works', justice: 'Justice and Legal Affairs', labour: 'Labour, Manpower and Immigration', indian_affairs: 'Indian Affairs and Northern Development', regional_development: 'Regional Development', communications: 'Broadcasting, Films and Assistance to the Arts', environment: 'Fisheries and Forestry', urban_affairs: 'Miscellaneous Estimates', constitution: 'Justice and Legal Affairs' };
  const file = Object.entries(p.fileMastery).sort((a, b) => b[1] - a[1])[0]?.[0] || 'transport';
  p.house.committee = COMMITTEES[file] || 'Miscellaneous Estimates';
  p.house.committeeFile = file;
  p.posts.push({ post: 'committee_member', detail: p.house.committee, since: state.week, tier: 0 });
  state.log.push({ week: state.week, type: 'committee', ref: p.house.committee });
  return p.house.committee;
}

/**
 * Tier-1 round for the code-only continuation (M0 sims, ARCH §14): a quarterly shuffle after the 1980 election.
 * Government members compete for parliamentary secretary / regional chair / prized committee; opposition members
 * for minor critic files. Gated by gates(); the field is the player's party in the region. Returns a debrief or null.
 */
export function tier1Round(state, world) {
  const p = state.player;
  if (p.posts.some((x) => (x.tier ?? POSTS[x.post]?.tier ?? 0) >= 1)) return null;
  const inGov = state.government?.party === p.party;
  const options = inGov ? ['parl_secretary', 'regional_chair', 'prized_committee'] : ['critic', 'prized_committee'];
  const open = options.filter((post) => gates(state, world, post).ok);
  const region = world.ridingById[p.ridingId]?.region;
  const field = Object.keys(state.ridings).map((rid) => [rid, state.ridings[rid].mp]).filter(([rid, id]) => id && id !== p.id && partyOf(state, world, id) === p.party && world.ridingById[rid]?.region === region)
    .map(([, id]) => id).filter((id) => !(state.npcs[id]?.posts || []).some((x) => (POSTS[x]?.tier ?? 0) >= 1));
  const roles = Math.max(1, Math.round(field.length / (inGov ? 6 : 4)));
  const rng = rngFor(state, 'selection-t1');
  const scored = field.map((id) => ({ id, score: (state.npcs[id]?.merit ?? round(rngFrom(state.seed, 'npc-merit', id).normal(SELECTION.rivalMean, SELECTION.rivalSd), 1)) + rng.range(-SELECTION.poolNoise, SELECTION.poolNoise) }));
  const M = merit(state, world);
  if (open.length) scored.push({ id: p.id, score: M.merit + rng.range(-SELECTION.poolNoise, SELECTION.poolNoise) });
  scored.sort((a, b) => b.score - a.score);
  const winners = scored.slice(0, roles);
  for (const w of winners) if (w.id !== p.id) { const d = state.npcs[w.id] ||= {}; d.posts ||= []; const np = inGov ? 'parl_secretary' : 'critic'; if (!d.posts.includes(np)) d.posts.push(np); }
  const won = winners.some((w) => w.id === p.id);
  let post = null;
  if (won) {
    post = open.find((x) => !p.posts.some((y) => y.post === x)) || open[0];
    p.posts.push({ post, detail: POSTS[post].label, since: state.week, tier: POSTS[post].tier });
    state.log.push({ week: state.week, type: 'post_won', ref: post, tier: POSTS[post].tier });
  }
  const d = { week: state.week, tier: 1, roles, fieldSize: scored.length, won, post, gated: !open.length, rank: open.length ? scored.findIndex((s) => s.id === p.id) + 1 : null };
  p.debriefs.push(d);
  return d;
}

// ------------------------------------------------------------------------------------------------ the rounds (batch 6)
const tierOf = (x) => x.tier ?? POSTS[x.post]?.tier ?? 0;
const roundBook = (state) => { const B = (state.careers ||= {}); B.rounds ||= []; B.vacancies ||= []; return B; };
/** The week of the next selection round: the first week of the next objective quarter (a vacancy can bring one sooner). */
export function nextRoundWeek(state) {
  const Q = objectiveQuarter(state.week);
  const sel = HOUSE.selectionWeeks.find((w) => w > state.week && w <= Q.to);
  return sel ?? Q.to + 1;
}
/**
 * Posts fall vacant when the member holding them leaves the stage (a death, a defeat, a retirement): the post is
 * cleared and a round is called for. Returns the vacancies found this week.
 */
export function findVacancies(state, world) {
  const B = roundBook(state), out = [];
  for (const [id, d] of Object.entries(state.npcs || {})) {
    if (!d?.posts?.length) continue;
    let gone = false;
    try { gone = !isActive(state, world, id); } catch { gone = false; }
    if (!gone) continue;
    for (const post of d.posts) out.push({ week: state.week, post, was: id });
    d.posts = [];
  }
  if (out.length) B.vacancies.push(...out);
  return out;
}
/**
 * The week's career rounds (Resolve step 11): held at every quarter's start, at the session's selection weeks and
 * when a post falls vacant. A sitting member competes for the next tier of caucus posts; any other position moves
 * up its own ladder (ladderRound). Every round is recorded (state.careers.rounds), whoever wins it. Returns debriefs.
 */
export function careerRounds(state, world, wk = state.week) {
  const p = state.player, B = roundBook(state);
  findVacancies(state, world);
  const causes = [];
  if (wk > 1 && objectiveQuarter(wk).from === wk) causes.push('quarter');
  if (HOUSE.selectionWeeks.includes(wk)) causes.push('session');
  const L = state.house ? legState(state) : null;
  if (L?.opened === wk && !causes.includes('session')) causes.push('session');
  if (B.vacancies.length) causes.push('vacancy');
  if (!causes.length || B.rounds.some((r) => r.week === wk)) return [];
  const vac = B.vacancies.splice(0);
  const out = [];
  const pos = p.position || 'mp';
  if (pos === 'mp') {
    const leads = state.parties?.[p.party]?.leaderId === p.id;
    const seat = !p.seatless && !sitsOutside(state);
    if (seat && !leads && !p.minister) {
      const has05 = p.posts.some((x) => tierOf(x) === 0.5), has1 = p.posts.some((x) => tierOf(x) >= 1);
      if (!has1) { const d = tier1Round(state, world); if (d) out.push(d); if (!has05 && !d?.won) { const d2 = selectionRound(state, world); if (d2) out.push(d2); } }
    }
  } else { const d = ladderRound(state, world, causes); if (d) out.push(d); }
  B.rounds.push({ week: wk, causes, vacancies: vac.map((v) => v.post), debriefs: out.map((d) => ({ tier: d.tier, won: !!d.won, post: d.post || null })) });
  if (B.rounds.length > 40) B.rounds.splice(0, B.rounds.length - 40);
  state.log.push({ week: wk, type: 'career_round', causes });
  return out;
}
const COUNTS_MP = (state) => {
  const r = houseRecord(state), p = state.player;
  return [`Objectives met: ${p.objectiveSetsDone || 0} set${(p.objectiveSetsDone || 0) === 1 ? '' : 's'} (each set is worth up to 6 points of merit, two sets at most)`,
    `Question Period exchanges won this year: ${r.qpWins}`, `Committee work this year: ${r.committeeHours} hours; caucus committee reports: ${r.reports}`];
};
