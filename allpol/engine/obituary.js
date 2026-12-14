// The end of a character (owner feedback 7 Dec: the game never ends; a character dies, or is retired by the player,
// and the story goes on with a new one in the same world). When it happens the papers print a proper obituary, built
// from the character's own record: who they were, what they did in the House or on the job, the elections they
// fought, what they wrote and how it landed, how they stood at home, in the party and with the press, who their
// friends and rivals were, what they leave behind. A retirement gets the same treatment as a valedictory.
import { card, regard, isActive } from './npc.js';
import { partyOf } from './parties.js';
import { BACKGROUNDS } from './rules/creation.js';
import { POSTS } from './rules/thresholds.js';
import { DOC_KINDS } from './rules/writing.js';
import { POSITIONS } from './creation.js';
import { leaderNow, pmNow, govParty, ministerEntry } from './ministry.js';
import { longDate } from './time.js';
import { rngFrom } from './rng.js';
import { round, lowerKeep, truncWords, partyLong } from './util.js';

const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const PRON = { m: ['he', 'him', 'his', 'He', 'His'], f: ['she', 'her', 'her', 'She', 'Her'] };
const pron = (g) => PRON[g] || ['they', 'them', 'their', 'They', 'Their'];
const num = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const nameOf = (state, world, id) => (id === state.player.id ? state.player.name : card(state, world, id)?.name || null);
const sur = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0];
const ROLE = { mp: 'Member of Parliament', candidate: 'candidate', senator: 'Senator', staffer: 'party strategist', organiser: 'party organiser', media: 'journalist', mla: 'provincial member', mayor: 'mayor', lobbyist: 'government-relations consultant', union: 'labour leader', business: 'business leader' };
const band = (v, words) => (v >= 70 ? words[0] : v >= 50 ? words[1] : v >= 30 ? words[2] : words[3]);

/** What the character did, counted from the record. */
function tally(state, world) {
  const p = state.player;
  const base = p.statsBase || {};
  const since = p.sinceWeek || 1;
  const S = state.stats || {};
  const docs = Object.values(p.docs || {}).filter((d) => d.result);
  const judged = docs.filter((d) => !d.result.desk);
  const best = judged.slice().sort((a, b) => (b.result.score || 0) - (a.result.score || 0))[0] || null;
  const live = (state.live?.log || []).filter((e) => e.week >= since);
  const log = (state.log || []).filter((l) => l.week >= since);
  const elections = log.filter((l) => l.type === 'general_election');
  const noms = log.filter((l) => l.type === 'nomination');
  return {
    since, weeks: Math.max(1, state.week - since + 1), docs: docs.length, judged: judged.length,
    triumphs: judged.filter((d) => d.result.band === 'triumph').length, successes: judged.filter((d) => d.result.band === 'success').length, flops: judged.filter((d) => ['flop', 'backfire'].includes(d.result.band)).length,
    best: best ? { kind: DOC_KINDS[best.kind]?.label || 'piece', title: best.title || best.brief?.title || '', quote: best.result.quotable || null, band: best.result.band, week: best.week } : null,
    questions: live.filter((e) => e.kind === 'qp').length, qpWon: live.filter((e) => e.kind === 'qp' && e.won === true).length,
    scrums: live.filter((e) => e.kind === 'press').length,
    elections: elections.length, electionsWon: elections.filter((l) => l.playerWon).length, nomsWon: noms.filter((l) => l.won).length, noms: noms.length,
    byWon: live.filter((e) => e.kind === 'seat' && e.won === true).length,
    votesAttended: p.votes?.attended || 0, votesMissed: p.votes?.missed || 0,
    cases: Math.max(0, (S.casesCleared || 0) - (base.casesCleared || 0)), promises: Math.max(0, (S.promisesKept || 0) - (base.promisesKept || 0)), deals: Math.max(0, (S.deals || 0) - (base.deals || 0)),
    pickups: Math.max(0, (S.pickups || 0) - (base.pickups || 0)), frontPages: Math.max(0, (S.frontPages || 0) - (base.frontPages || 0)),
    quests: (p.office?.quests || []).filter((q) => q.status === 'done').length, broken: (p.office?.quests || []).filter((q) => q.status === 'failed' && q.commitment).length,
    clients: (p.office?.book?.clients || []).filter((c) => c.status === 'delivered').length,
    quoted: (p.office?.press?.sourced || []).filter((x) => x.how === 'faithful').length, burned: (p.office?.press?.sourced || []).filter((x) => x.how === 'burned' || x.how === 'invented').length,
    crossed: log.some((l) => l.type === 'player_crossed' || (l.type === 'crossing' && l.ref === p.id)),
  };
}
function friendsAndRivals(state, world) {
  const p = state.player;
  const known = Object.entries(state.npcs || {}).filter(([id, d]) => id !== p.id && (d.rel?.memory?.length || d.rel?.lastContact != null) && card(state, world, id) && isActive(state, world, id));
  const scored = known.map(([id]) => { let r = 0; try { r = regard(state, world, id); } catch { r = 0; } return { id, r }; }).sort((a, b) => b.r - a.r);
  const friends = scored.filter((x) => x.r >= 15).slice(0, 3).map((x) => x.id);
  // a rival named at the start who became a friend is a friend; nobody is on both lists
  const rOf = Object.fromEntries(scored.map((x) => [x.id, x.r]));
  const foes = [...new Set([...scored.filter((x) => x.r <= -15).slice(-2).map((x) => x.id), ...(p.rivals || []).filter((id) => card(state, world, id) && isActive(state, world, id) && (rOf[id] ?? 0) < 10)])].filter((id) => !friends.includes(id)).slice(0, 2);
  return { friends, foes, scored };
}
const RELIED = [
  (c) => `${c.first} came to this place to get something done for ${c.place}, and did. I relied on ${c.him} more than ${c.he} knew.`,
  (c) => `There are members a leader asks, and members a leader does not need to ask. ${c.First} was the second kind.`,
];
const DISTANT = [
  (c) => `${c.First} and I did not always see things the same way, and ${c.he} kept ${c.his} own counsel. ${c.He} was sent here by ${c.place} and never forgot it.`,
  (c) => `${c.First} went ${c.his} own way in this party, sometimes a long way. Nobody doubted ${c.he} meant it.`,
  (c) => `We were not close, and I will not pretend today that we were. ${c.First} served ${c.place}, and that is a thing worth saying of anyone.`,
];
const HOME = [
  (c) => `People here will tell you where they were standing when ${c.first} came to their door. ${c.He} remembered their names the second time.`,
  (c) => `${c.First} never minded being telephoned at home, and people did. That is what ${c.place} will remember.`,
  (c) => `I knew ${c.him} before Ottawa did. ${c.He} was the same person in both places, which is rarer than it sounds.`,
];
const WARM = [
  (c) => `${c.First} never left a telephone call unreturned or an argument unfinished. I will miss both.`,
  (c) => `We did not always agree, and ${c.first} never let me forget it. That is what I will miss.`,
  (c) => `When ${c.first} gave ${c.his} word, that was the end of the matter. There are fewer like that every year.`,
];
const PLAIN = [
  (c) => `${c.first} served ${c.place} faithfully, and the House is poorer today.`,
  (c) => `${c.First} worked hard, asked for little and was straight with people. In this business that is a good deal.`,
];
const RIVAL = [
  (c) => `${c.First} and I wanted the same things, and more than once the same job. ${c.He} made me better at mine.`,
  (c) => `We sat on the same side and seldom on the same page. The caucus will be quieter, and that is not a compliment to the rest of us.`,
];
const COOL = [
  (c) => `We were on opposite sides of nearly everything. But ${c.he} fought in the open, and I always knew where ${c.he} stood.`,
  (c) => `${c.First} and I had our differences, and neither of us pretended otherwise. I am sorry there will be no more of them.`,
];

/**
 * The obituary (mode 'death') or the valedictory (mode 'retire') of the player's character, from the record.
 * → {kind, week, date, paper, headline, dek, byline, paragraphs[], record[{label, value}], tributes[{id, name, role, text}],
 *    survived, epitaph, years}
 */
export function obituary(state, world, { mode = 'death' } = {}) {
  const p = state.player;
  const death = mode === 'death';
  const [he, him, his, He, His] = pron(p.gender);
  const was = he === 'they' ? 'were' : 'was', has = he === 'they' ? 'have' : 'has';
  const year = +String(state.date).slice(0, 4);
  const age = Math.max(21, year - (p.born || year - (p.age || 45)));
  const pos = p.position || 'mp';
  const R = p.ridingDeferred ? null : world.ridingById?.[p.ridingId] || null;
  const place = R ? R.name : 'Ottawa';
  // home is where the character lives (the builder's town), else the riding's first name
  const homeTown = (p.home?.town && !(R && p.home.town === 'Ottawa') ? p.home.town : null) || (p.hometown ? String(p.hometown).split(/[—–,]/)[0].trim() : null);
  const town = homeTown || (R ? String(R.name).split(/[—–-]/)[0].trim() : 'Ottawa');
  const party = PN[p.party] || state.parties?.[p.party]?.name || p.party;
  const T = tally(state, world);
  const FR = friendsAndRivals(state, world);
  const rng = rngFrom(state.seed, 'obit', p.id);
  const first = String(p.name).split(' ')[0];
  const outlet = pos === 'media' ? world.outletById?.[p.outlet] : null;
  const pm = pmNow(state) === p.id, leader = leaderNow(state, p.party) === p.id && pos !== 'media';
  const min = ministerEntry(state, world, p.id);
  const posts = (p.posts || []).map((x) => POSTS[x.post]?.label).filter(Boolean);
  const title = pm ? 'Prime Minister' : leader ? `leader of the ${party} Party` : min && min.title !== 'Prime Minister' ? min.title : pos === 'mp' ? `${party} member for ${place}` : pos === 'senator' ? `${party} senator` : pos === 'media' ? `of ${outlet?.name || 'the Press Gallery'}` : pos === 'candidate' ? `${party} candidate${R ? ` in ${place}` : ''}` : `${ROLE[pos] || POSITIONS[pos]?.label || 'public figure'}`;
  const paper = outlet?.name || (R && world.outletById?.[`O-local-${R.id}`]?.name) || 'The Globe and Mail';
  const when = longDate(state.date);
  const bg = (p.background || []).map((b) => String(BACKGROUNDS[b]?.label || b).split('/')[0].trim().toLowerCase()).filter(Boolean);
  const paragraphs = [];
  // 1. the lede
  paragraphs.push(death
    ? `${p.name}, ${pos === 'media' ? `the ${ROLE.media} ${title}` : title}, died this week${R || homeTown ? ` at home in ${town}` : ' in Ottawa'}. ${He} ${was} ${age}.`
    : `${p.name}, ${pos === 'media' ? `the ${ROLE.media} ${title}` : title}, said this week that ${he} ${he === 'they' ? 'are' : 'is'} leaving public life at ${age}. "${fresh1(rng, ['I have said what I came to say.', 'There is a time to go, and it is better chosen than imposed.', 'I would rather be asked why I left than why I stayed.'])}"`);
  // 2. where they came from
  // a death leaves a family; a retirement goes home to one
  const kin = p.family === 'married_children' ? 'a spouse and children' : p.family === 'married' ? 'a spouse' : null;
  const fam = !kin ? '' : death ? `${He} ${he === 'they' ? 'leave' : 'leaves'} ${kin}.` : `${He} ${he === 'they' ? 'go' : 'goes'} home to ${kin}, who have waited long enough.`;
  const langs = (p.lang?.fr || 0) >= 2 && (p.lang?.en || 0) >= 2 ? ` ${He} worked in both official languages.` : '';
  paragraphs.push(`${bg.length ? `A ${list(bg.slice(0, 2))} by trade` : 'A newcomer to public life'}${p.hometown ? ` from ${String(p.hometown).split(/[—–]/)[0]}` : ''}, ${first} ${pos === 'mp' && p.electedOn ? `entered the House in ${String(p.electedOn).slice(0, 4)}` : pos === 'media' ? `covered Parliament Hill for ${outlet?.name || 'the paper'}` : `came to Ottawa as a ${ROLE[pos] || 'party worker'}`} and stayed ${T.weeks >= 100 ? `${num(Math.round(T.weeks / 52))} years` : T.weeks >= 52 ? 'more than a year' : T.weeks >= 9 ? `${num(Math.round(T.weeks / 4.3))} months` : 'only a few weeks'}.${langs}`);
  // 3. the work
  const work = [];
  if (pos === 'media') {
    work.push(`${He} filed ${T.judged ? num(T.judged) : 'few'} ${T.judged === 1 ? 'piece' : 'pieces'} that readers remember${T.frontPages ? `, ${num(T.frontPages)} of them on the front page` : ''}.`);
    if (T.quoted || T.burned) work.push(`Sources trusted ${him}: ${num(T.quoted)} ${T.quoted === 1 ? 'was' : 'were'} quoted exactly as they spoke${T.burned ? `, though ${num(T.burned)} had cause to regret taking the call` : ''}.`);
  } else if (pos === 'lobbyist') {
    work.push(`${He} carried ${T.clients ? num(T.clients) : 'no'} ${T.clients === 1 ? 'file' : 'files'} to a result for ${his} clients, and knew which office in which building decided what.`);
  } else {
    if ((pos === 'mp' || pos === 'senator') && !(T.votesAttended + T.votesMissed) && !T.questions) work.push(`The House had not yet divided on anything of consequence while ${he} sat in it.`);
    else if (pos === 'mp' || pos === 'senator') work.push(`In the chamber ${he} ${was} present for ${num(T.votesAttended)} recorded ${T.votesAttended === 1 ? 'division' : 'divisions'}${T.votesMissed ? ` and missed ${num(T.votesMissed)}` : T.votesAttended ? ' and missed none' : ''}${T.questions ? `; ${he} rose ${num(T.questions)} ${T.questions === 1 ? 'time' : 'times'} in Question Period${T.qpWon ? ` and got the better of the exchange ${num(T.qpWon)} ${T.qpWon === 1 ? 'time' : 'times'}` : ''}` : ''}.`);
    if (posts.length) work.push(`${He} served as ${lowerKeep(list(posts.slice(0, 3)))}.`);
    if (T.cases) work.push(`${His} office closed ${T.cases} constituents' files.`);
  }
  if (T.judged === 1) work.push(`${He} wrote one piece that went out under ${his} own name, and it ${T.triumphs ? 'was a triumph' : T.successes ? 'landed well' : T.flops ? 'is better forgotten' : 'did its work'}.`);
  else if (T.judged) work.push(`${He} wrote ${num(T.judged)} pieces that went out under ${his} own name: ${T.triumphs ? `${num(T.triumphs)} ${T.triumphs === 1 ? 'was a triumph' : 'were triumphs'}` : 'none was a triumph'}${T.successes ? `, ${num(T.successes)} landed well` : ''}${T.flops ? `, and ${num(T.flops)} ${T.flops === 1 ? 'is' : 'are'} better forgotten` : ''}.`);
  if (T.best && ['triumph', 'success'].includes(T.best.band)) work.push(`${His} ${lowerKeep(T.best.kind)}${T.best.title ? ` "${truncWords(T.best.title, 12)}"` : ''} is the one people quote${T.best.quote && /[.!?…]$/.test(String(T.best.quote).trim()) && String(T.best.quote).trim().split(/\s+/).length >= 6 ? `: "${truncWords(String(T.best.quote).replace(/["“”]/g, ''), 30)}"` : '.'}`);
  if ((p.accomplishments || []).length) work.push(`${He} ${has} to ${his} name ${list((p.accomplishments || []).slice(0, 2).map((a) => `work on ${lowerKeep(String(a.file || a.kind).replace(/_/g, ' '))}`))}.`);
  if (work.length) paragraphs.push(work.join(' '));
  // 4. elections
  if (pos !== 'media' && (T.elections || T.noms || T.byWon)) {
    const bits = [];
    if (T.elections) bits.push(`fought ${num(T.elections)} general ${T.elections === 1 ? 'election' : 'elections'} and won ${T.electionsWon === T.elections ? (T.elections === 1 ? 'it' : 'them all') : num(T.electionsWon)}`);
    if (T.noms) bits.push(`${T.nomsWon ? 'won' : 'lost'} a contested nomination`);
    if (T.byWon) bits.push('took a seat in a by-election');
    paragraphs.push(`${He} ${list(bits)}.${T.crossed ? ` ${He} crossed the floor once, and never apologized for it.` : ''}`);
  }
  // 5. how they stood
  const m = p.meters || {};
  const stood = [];
  if (R && pos !== 'media') stood.push(`In ${town} ${he} ${was} ${band(m.local || 0, ['known on every street', 'well regarded', 'known, if not well', 'a name on a sign'])}`);
  if (pos === 'mp' || pos === 'senator') stood.push(`${stood.length ? 'in' : 'In'} caucus ${band(m.caucus || 0, ['a colleague others sought out', 'liked', 'respected at a distance', 'often alone'])}, and the whip's office ${band(((m.whip || 0) + 100) / 2, ['counted on', 'could usually count on', 'kept an eye on', 'had given up on'])} ${him}`);
  stood.push(`${stood.length ? 'the' : 'The'} Press Gallery ${band(m.press || 0, [`returned ${his} calls at once`, `took ${his} calls`, `knew ${his} name`, `seldom wrote ${his} name`])}`);
  paragraphs.push(`${stood.join('; ')}.${T.promises ? ` ${He} kept ${num(T.promises)} ${T.promises === 1 ? 'promise' : 'promises'} that ${he} could have let slide${T.broken ? `, and broke ${num(T.broken)}` : ''}.` : T.broken ? ` ${He} left ${num(T.broken)} ${T.broken === 1 ? 'promise' : 'promises'} unkept.` : ''}`);
  // 6. friends and rivals
  const fNames = FR.friends.map((id) => nameOf(state, world, id)).filter(Boolean);
  const rNames = FR.foes.map((id) => nameOf(state, world, id)).filter(Boolean);
  if (fNames.length || rNames.length) paragraphs.push(`${fNames.length ? `${He} counted ${list(fNames)} among ${his} friends` : `${He} kept ${his} own counsel`}${rNames.length ? `, and never made peace with ${list(rNames)}` : ''}.`);
  // 7. what happens now
  const seat = state.ridings?.[p.ridingId]?.mp === p.id;
  paragraphs.push(`${seat ? `The seat of ${place} is vacant, and a by-election must be called. ` : ''}${leader ? `The ${party} Party must choose a new leader. ` : ''}${pm ? 'The Governor General will call on the governing party to name a Prime Minister. ' : ''}${fam}${fam ? ' ' : ''}${death ? `The flag on the Peace Tower flies at half-mast${pos === 'mp' || pos === 'senator' || pm ? '' : ' in the hearts of those who knew ' + him}.` : `${He} ${he === 'they' ? 'leave' : 'leaves'} with ${his} files in order.`}`.replace(/\s+/g, ' ').trim());
  // tributes: the leader or the Prime Minister, an opponent, someone from home or from the Gallery
  const ctx = { first, First: first, he, He, him, his, place: R ? town : 'the country' };
  const tributes = [];
  const say = (id, pool) => { const n = card(state, world, id); if (!n || tributes.some((t) => t.id === id)) return; tributes.push({ id, name: n.name, party: partyOf(state, world, id) || null, text: pool[rng.int(0, pool.length - 1)](ctx) }); };
  const boss = pos === 'media' ? null : leader ? pmNow(state) !== p.id ? pmNow(state) : null : leaderNow(state, p.party) || pmNow(state);
  // what the leader says follows the record: a member the leader relied on, one who did the work, or one who sat apart
  if (boss && boss !== p.id && isActive(state, world, boss)) { let r = 0; try { r = regard(state, world, boss); } catch { r = 0; } const close = (m.leader?.loyalty ?? 50) >= 60 && (m.caucus || 0) >= 40, apart = (m.caucus || 0) < 20 || (m.leader?.loyalty ?? 50) < 30 || r <= -10; say(boss, apart ? DISTANT : close && r >= 0 ? RELIED : r >= 10 ? WARM : PLAIN); }
  const opp = FR.foes[0] || Object.keys(state.parties || {}).filter((k) => k !== p.party && k !== 'OTH').map((k) => leaderNow(state, k)).find((id) => id && id !== p.id && isActive(state, world, id));
  if (opp) say(opp, partyOf(state, world, opp) === p.party && pos !== 'media' ? RIVAL : COOL);
  const home = FR.friends[0] || p.association?.presidentNpcId || p.people?.local_editor || Object.values(world.npcs).find((n) => n.kind === 'reporter')?.id;
  if (home && isActive(state, world, home)) say(home, FR.friends[0] === home ? WARM : HOME);
  const record = [
    { label: 'Born', value: String(p.born || year - age) }, { label: death ? 'Died' : 'Retired', value: when },
    { label: 'Position', value: `${POSITIONS[pos]?.label || ROLE[pos] || pos}${pos === 'media' ? `, ${outlet?.name || ''}` : `, ${party}`}` },
    ...(R ? [{ label: 'Riding', value: `${R.name}, ${R.prov}` }] : []),
    ...(posts.length ? [{ label: 'Posts held', value: posts.join('; ') }] : []),
    { label: 'In public life', value: `${T.weeks} week${T.weeks === 1 ? '' : 's'}` },
    ...(pos === 'mp' || pos === 'senator' ? [{ label: 'Divisions', value: `${T.votesAttended} attended, ${T.votesMissed} missed` }, { label: 'Question Period', value: `${T.questions} ${T.questions === 1 ? 'turn' : 'turns'}, ${T.qpWon} won` }] : []),
    { label: 'Written under their name', value: `${T.judged} judged (${T.triumphs} triumph${T.triumphs === 1 ? '' : 's'}, ${T.successes} success${T.successes === 1 ? '' : 'es'})` },
    ...(pos !== 'media' ? [{ label: 'Elections', value: `${T.elections} fought, ${T.electionsWon} won` }] : [{ label: 'Sources', value: `${T.quoted} quoted fairly, ${T.burned} burned` }]),
    ...(T.cases ? [{ label: 'Constituents helped', value: String(T.cases) }] : []),
    { label: 'Promises', value: `${T.promises + T.quests} kept, ${T.broken} broken` },
    { label: 'Standing at the end', value: `${R && pos !== 'media' ? `home ${Math.round(m.local || 0)}, ` : ''}${pos === 'mp' || pos === 'senator' ? `caucus ${Math.round(m.caucus || 0)}, ` : ''}press ${Math.round(m.press || 0)}, profile ${Math.round(m.profile || 0)}` },
  ];
  const headline = death ? `${p.name}, ${pm ? 'Prime Minister' : leader ? `${party} leader` : pos === 'mp' ? `${partyLong(p.party)} member for ${place}` : ROLE[pos] || 'public figure'}, dead at ${age}` : `${p.name} leaves public life`;
  const dek = death ? `${band(m.profile || 0, ['A national figure', 'A known name on the Hill', 'A working politician', 'A quiet presence'])}${pos === 'media' ? ' in the Press Gallery' : ''} for ${T.weeks >= 52 ? `${num(Math.max(1, Math.round(T.weeks / 52)))} ${Math.round(T.weeks / 52) <= 1 ? 'year' : 'years'}` : `${T.weeks} week${T.weeks === 1 ? '' : 's'}`}; ${T.triumphs ? `remembered for ${his} ${T.best ? lowerKeep(T.best.kind) : 'words'}` : R && (m.local || 0) >= 55 ? `remembered at home in ${town}` : 'remembered by those who worked beside ' + him}` : `After ${T.weeks} week${T.weeks === 1 ? '' : 's'}, ${first} hands the story on`;
  return {
    kind: death ? 'death' : 'retired', week: state.week, date: state.date, when, paper, headline, dek, byline: `Special to ${paper}`, paragraphs, record, tributes: tributes.slice(0, 3),
    years: `${p.born || year - age}–${year}`, age, name: p.name, epitaph: death ? `${p.name}, ${p.born || year - age}–${year}.` : `${p.name} served ${T.weeks} week${T.weeks === 1 ? '' : 's'}.`, gov: govParty(state),
  };
}
const fresh1 = (rng, pool) => pool[rng.int(0, pool.length - 1)];

/**
 * End the character's part in the story (a death that has happened, or the player's own choice from the Home menu)
 * and put the obituary on the page. Nothing else changes until a new character is chosen (succession.retire).
 */
export function endCharacter(state, world, mode = 'death', { chosen = false } = {}) {
  const p = state.player;
  const obit = obituary(state, world, { mode });
  state.ending = { kind: obit.kind, week: state.week, title: obit.headline, text: obit.dek, obituary: obit, chosen: !!chosen };
  state.log.push({ week: state.week, type: mode === 'death' ? 'player_death' : 'player_valedictory', id: p.id });
  return state.ending;
}
/** The player thinks better of a chosen retirement or death before a successor is named. */
export function cancelEnding(state) {
  if (!state.ending?.chosen) return { ok: false, error: 'This cannot be undone.' };
  state.ending = null;
  return { ok: true };
}
void round;
