// The prepared save of the two December fortnights (batch S4): plays seed 44 to Monday 3 December 1979 with the engine
// as it is, keeps what the desk and the count need, and writes data/december.json.
//   node tools/bench/prepare.mjs            play it, measure it, write it
//   node tools/bench/prepare.mjs --check    measure the file that is there, and write nothing
//   node tools/bench/prepare.mjs --names    who the invented people of that save are, and which names are put in
//
// It says how often the government lives when the player is silent, and with careful play, over two hundred draws of the
// same vote; tests/ui/december.test.mjs plays forty others and has to agree. A save where care adds less than 25 in 100 is refused: no margin is bent, another game has to be played.
// It also refuses a save in which a name of data/matters/december.json has no place.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keepReal, makeHouse } from '../../ui/december/rules/house.js';
import { newBook } from '../../ui/december/rules/rules.js';
import { aheadEvening } from '../../ui/december/rules/players.js';
import { mondayOf } from '../../ui/december/rules/say.js';
import { openVote } from '../../ui/december/open.js';

const at = (f) => new URL(`../../data/${f}`, import.meta.url), J = (f) => JSON.parse(readFileSync(at(f), 'utf8'));
export const SEED = 44, DRAWS = 200, LEAST = 25;
const DESK = 27, VOTE = 28;                            // game weeks: Monday 3 December 1979 and the week after

// ------------------------------------------------------------------------------------------------ the game
/** Nora Breen, member for Saint John. She is nobody's ready-made character: she exists on this desk and nowhere else. */
const YOU = { ridingId: 'NB-008', name: 'Nora Breen', gender: 'f', age: 46, family: 'married_children', hometown: 'Saint John', background: ['small_business', 'municipal'], traits: ['workhorse', 'local_legend', 'steady_hand'], baggage: [], skills: [{ id: 'file', file: 'transport' }, { id: 'procedure' }, { id: 'campaign_mgmt' }], ambitions: ['bring_home', 'finance_external'], gmNote: 'Ran Breen and Son, ship chandlers on Water Street, and sat two terms on Common Council.', bio: '', look: null };

const AXES = ['econ', 'fed', 'quebec', 'energy', 'social', 'continental'];
const slim = (c) => c && { name: c.name, party: c.party, gender: c.gender || 'm', ideology: c.ideology ? Object.fromEntries(AXES.map((a) => [a, c.ideology[a]])) : null, traits: c.traits || [], ambition: c.ambition ? { drive: c.ambition.drive } : null, stats: { profile: c.stats?.profile, integrity: c.stats?.integrity }, roles: (c.roles || []).filter((r) => /leader|minister$|whip|house_?leader/i.test(r.office) && r.office.length < 30).map((r) => ({ office: r.office })) };

/** Play the seed to the vote, and hand back the desk's Monday and the House that will sit on the Thursday after. */
async function playTo() {
  const E = '../../engine/', [api, save, H, M, N, E2] = await Promise.all(['api', 'save', 'house', 'ministry', 'npc', 'continuity'].map((f) => import(`${E}${f}.js`)));
  const world = await api.loadWorld();
  const g = await api.newGame(world, { ...api.applyArchetype(world, 'pc_peterborough_teacher'), ...YOU }, { seed: SEED, gmMode: 'desk', store: save.memoryStore() });
  g.noAutosave = true;
  let desk = null, found = null;
  for (let t = 0; t < 20 && !found; t++) {
    const s = g.state;
    if (s.week === DESK) desk = JSON.parse(JSON.stringify(s));
    const v = s.house.pendingVotes.find((x) => x.week === VOTE && x.confidence);
    if (v) { found = houseOf(s, v, world, H, M, N); found.polling = E2.callElection(JSON.parse(JSON.stringify(s)), world, { cause: 'defeat' }).week; break; }
    try { g.useSuggestion(); } catch { /* nothing to suggest */ }
    for (const p of s.house.pendingVotes) { const l = H.partyLine(s, p); g.setVote(p.id, l === 'free' ? 'yea' : l); }
    await g.endWeek(); g.nextWeek();
  }
  if (!desk || !found) throw new Error('this seed does not come to a vote of confidence on 13 December 1979');
  return { desk, world, found };
}
function houseOf(s, v, world, H, M, N) {
  const ms = H.members(s, world), last = (s.elections || []).filter((e) => e.kind !== 'by').slice(-1)[0], lines = {};
  const fixed = [...new Set([...M.ministersNow(s, world).map((m) => m.npcId), ...Object.values(s.parties).map((p) => p.leaderId), ...Object.values(world.houseOfficers || {})].filter(Boolean))];
  for (const k of Object.keys(s.parties)) if ((s.parties[k].seats || 0) > 0 && k !== 'OTH') lines[k] = H.partyLine(s, v, { party: k });
  const gen = {}; for (const m of ms) if (!world.npcs[m.mpId] && m.mpId !== s.player.id) gen[m.mpId] = slim(N.card(s, world, m.mpId));
  return {
    playerId: s.player.id, gen,
    epoch: { week: s.week, members: ms.map((m) => [m.mpId, m.ridingId, m.party, m.speaker ? 1 : 0, last?.ridings?.[m.ridingId]?.[2] ?? world.ridingById[m.ridingId]?.marginPct ?? 15]), fixed },
    vote: { id: v.id, week: v.week, ep: 0, parl: s.parliament || 31, gov: s.government?.party, minority: !!s.government?.minority, motion: v.motion, kind: v.kind || 'budget', sponsor: v.sponsor || 'government', confidence: true, issue: v.issue || null, key: null, money: false, stage: v.stage || null, party: v.party || null, free: !!v.free, lines, avg: { ...(s.polls?.latest?.avg || {}) }, was: { ...(s.lastVote || { PC: 35.9, LIB: 40.1, NDP: 17.9, SC: 4.6 }) }, sec: Object.fromEntries(Object.entries(s.parties).map(([k, p]) => [k, p.leaderSecurity ?? 70])), sinceEl: s.week - (s.lastElectionWeek ?? -2) },
  };
}

// ------------------------------------------------------------------------------------------------ the names
/** The seats whose holders have a name in the words of December. The save's own number for a seat stays what it is. */
const NAMED = { npc_adrien_lambert: 'paquette', npc_eudore_allard: 'saindon', npc_cyril_symes: 'armstrong', npc_jesse_flis: 'henderson', npc_gilbert_parent: 'smith', npc_paul_mcrae: 'truax', npc_robert_bockstael: 'olson', npc_ken_robinson: 'vandusen' };
const OWN = ['sorensen', 'rafuse', 'melnyk'];          // on the player's own side: the three thinnest invented seats of it
const FIRST = ['Alan', 'Bernard', 'Carl', 'Denis', 'Earl', 'Fergus', 'Gilles', 'Harold', 'Ian', 'Jules', 'Keith', 'Leonard', 'Marcel', 'Norman', 'Omer', 'Percy', 'Réal', 'Stuart', 'Trevor', 'Vernon', 'Walter', 'Yvon'], LAST = ['Aucoin', 'Birch', 'Caissie', 'Dorval', 'Ennis', 'Fillmore', 'Gagnier', 'Hollis', 'Ingram', 'Jodoin', 'Kerrigan', 'Lachine', 'Mossman', 'Nadon', 'Oakes', 'Pinder', 'Quesnel', 'Rowsell', 'Sorley', 'Tansley', 'Upshall', 'Vachon', 'Wickett', 'Yelle', 'Zinger', 'Askew', 'Bisson', 'Clouston', 'Drapeau', 'Eagles', 'Forsey', 'Goyette', 'Haliburton'];
const reals = () => new Set([...J('npcs-core.json').npcs || J('npcs-core.json'), ...(J('npcs-mps.json').npcs || J('npcs-mps.json').mps || J('npcs-mps.json'))].map((x) => x.name));

/** Nobody real stands as one who wavers: every invented seat gets a name that no sitting member had. */
function nameSeats(house, record, words) {
  const who = {}, known = reals(), taken = new Set([...Object.values(words.cast), ...Object.values(words.members), ...Object.values(words.ours)].map((x) => x.name));
  const put = (id, p, extra) => { who[id] = { name: p.name, age: p.age, gender: p.sex === 'f' ? 'f' : 'm', ...extra }; };
  for (const [id, key] of Object.entries(NAMED)) { if (!house.inv.has(id)) throw new Error(`${id} holds no invented seat in this save, and ${words.members[key].name} needs it`); put(id, words.members[key]); }
  put(record.playerId, { ...YOU, sex: 'f' }, { title: 'Mrs.' });
  const mine = house.members.filter((m) => m.party === 'PC' && house.inv.has(m.id)).sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin));
  // Mr. Ernst sits for South West Nova: he is one of the desk's people, and never one of the names
  const ernst = mine.find((m) => m.riding.name === 'South West Nova'); if (ernst) put(ernst.id, words.cast.ernst);
  OWN.forEach((k, i) => put(mine.filter((m) => m !== ernst)[i].id, words.ours[k]));
  let k = 0;
  for (const id of house.inv) {
    if (who[id] || record.gen[id]) continue;
    let name; do { name = `${FIRST[k % FIRST.length]} ${LAST[(k * 7) % LAST.length]}`; k++; } while (known.has(name) || taken.has(name));
    who[id] = { name, age: 34 + ((k * 11) % 31), gender: 'm' }; taken.add(name);
  }
  return who;
}

/** Who of the desk is in the save already, and who has to be put in. A name that has no place stops the work. */
export function namesOf(desk, words) {
  const role = (x) => (x.roles || []).map((r) => r.office).join(', ') || x.office || x.role || '';
  const all = [...Object.entries(desk.generated || {}), ...Object.entries(desk.player.office?.staff || {}).filter(([, x]) => x?.name)].map(([id, x]) => ({ id, name: x.name, role: role(x) }));
  const want = [...Object.values(words.cast), words.rival, ...Object.values(words.aides), { name: words.kerr.name }];
  return { all, there: want.filter((w) => all.some((x) => x.name === w.name)).map((w) => w.name), putIn: want.filter((w) => !all.some((x) => x.name === w.name)).map((w) => w.name) };
}

// ------------------------------------------------------------------------------------------------ the odds
/** One draw of the vote with the player silent. reach: he rings nobody, but he sat up with Mr. Ernst. */
export function silent(save, salt, { reach = null } = {}) { const n = openVote({ save, salt, reach }); if (reach) n.move(save.house.reach, { k: 'reach' }); for (let r = 0; r < 3; r++) n.night(); return !n.bells().falls; }
/** One draw with careful play: the five names of the card, fourteen hours, and nothing that a player would not see. */
export function careful(save, salt) {
  const n = openVote({ save, salt }); let left = 14;
  n.C.sheet = new Set(n.view().people.map((p) => p.id));
  for (let r = 0; r < 3; r++) {
    left -= aheadEvening(n.H, n.C, n.side, n.book, r, Math.min(5, left), {}, { sheet: 5 });
    n.night();
  }
  if (n.view().phase === 'call') n.lastCall('no');
  return !n.bells().falls;
}
/** How often the government lives, in 100. */
export function odds(save, { draws = DRAWS, from = 0 } = {}) {
  const share = (f) => { let n = 0; for (let i = from; i < from + draws; i++) if (f(i)) n++; return Math.round((100 * n) / draws); };
  return { draws, silent: share((i) => silent(save, i)), careful: share((i) => careful(save, i)), reached: share((i) => silent(save, i, { reach: { by: 'Mr. Ernst', line: '' } })) };
}
export const refuse = (o) => (o.careful - o.silent < LEAST ? `Careful play adds ${o.careful - o.silent} in 100, and ${LEAST} is the least. This save is refused.` : '');

// ------------------------------------------------------------------------------------------------ the file
export async function prepare({ log = () => {} } = {}) {
  const words = J('matters/december.json'), { desk, world, found } = await playTo(), { gen, epoch, vote, playerId, polling } = found;
  const npcs = {}, ridings = {};
  for (const [id, rid] of epoch.members) { if (world.npcs[id]) npcs[id] = slim(world.npcs[id]); const r = world.ridingById[rid]; ridings[rid] = { id: rid, name: r.name, prov: r.prov, region: r.region, setting: r.setting, language: r.language }; }
  const record = { seed: SEED, playerId, epochs: [epoch], gen };
  const house = makeHouse(record, { world: { npcs, ridingById: ridings }, party: 'PC', keep: keepReal(J('npcs-core.json'), J('npcs-mps.json')) });
  house.book = newBook(); house.at(vote); house.inv.delete(playerId);
  const names = namesOf(desk, words), p = desk.player, seat = world.ridingById[p.ridingId], [first, second] = Object.values(seat.votes1979).sort((a, b) => b - a);
  if (!words.fortnights.vote.notice.lines.some((l) => l.includes(`by ${first - second} votes`))) throw new Error(`the last election here was won by ${first - second} votes, and the words say something else`);
  log(`In the save already: ${names.there.join(', ')}.`); log(`Put in by hand: ${names.putIn.join(', ')}.`);
  const save = {
    v: 1, note: 'Made by tools/bench/prepare.mjs from the engine as it was that day; never edited by hand. It feeds the address #december and nothing else, and goes with it (G9j).',
    seed: SEED, week: DESK, date: '1979-12-03', polling: mondayOf(polling),
    you: { name: YOU.name, title: 'Mrs.', party: 'PC', office: 'Member of Parliament for Saint John', room: 'room-mp-office', riding: ridings[p.ridingId].name, posts: ['Committee on Transport'], majority: first - second },
    house: { party: 'PC', youId: playerId, day: '1979-12-13', title: 'The New Democratic amendment to the budget', noun: 'the amendment', style: 'steady', rival: words.kerr.name, mate: words.cast.macisaac.name, reach: 'npc_cyril_symes', deck: Object.keys(NAMED), inv: [...house.inv], who: {}, vote, record, npcs, ridings },
    names, odds: null,
  };
  save.house.who = nameSeats(house, record, words);
  const five = openVote({ save, words }).view();
  log(`The notice says: ${five.line}`); log(`The five names: ${five.people.map((x) => x.name).join(', ')}.`);
  for (const x of five.people) if (!Object.values(words.members).some((m) => m.name === x.name)) throw new Error(`${x.name} is on the card and has no words`);
  if (five.line !== words.fortnights.vote.notice.line) throw new Error(`the words say "${words.fortnights.vote.notice.line}"`);
  save.odds = odds(save);
  return save;
}
const tell = (o) => `Over ${o.draws} draws the government lives ${o.silent} times in 100 when the player is silent, ${o.careful} with careful play, and ${o.reached} when he rings nobody and Mr. Ernst speaks to Mrs. Armstrong.`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const say = (s) => process.stdout.write(`${s}\n`), check = process.argv.includes('--check');
  if (process.argv.includes('--names')) { const { desk } = await playTo(), n = namesOf(desk, J('matters/december.json')); for (const x of n.all) say(`${x.id.padEnd(20)} ${x.name.padEnd(24)} ${x.role || ''}`); say(`There: ${n.there.join(', ')}`); say(`Put in: ${n.putIn.join(', ')}`); process.exit(0); }
  const save = check ? J('december.json') : await prepare({ log: say }), o = check ? odds(save) : save.odds, no = refuse(o);
  say(tell(o));
  if (no) { say(no); process.exit(1); }
  if (!check) { writeFileSync(at('december.json'), `${JSON.stringify(save).replace(/,"(house|names|odds|you)":/g, ',\n"$1":').replace(/,"(record|npcs|ridings|who|inv|vote)":/g, ',\n "$1":')}\n`); say('data/december.json is written.'); }
}
