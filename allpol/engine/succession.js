// Succession (owner feedback 7 Dec): retire or kill off the character and continue the same world with a new one.
// The world (Parliament, parties, people, papers, polls, the record) carries on; only the player changes.
import { finalize, isMP } from './creation.js';
import { resetMembership } from './membership.js';
import { generatedId, playerId } from './ids.js';
import { recountSeats, partyOf } from './parties.js';
import { initRiding } from './riding.js';
import { beginWeek } from './turn.js';
import { openRace } from './continuity.js';
import { obituary } from './obituary.js';
import { settlePeople } from './backstory.js';
import { recordArrival, arrivalSnap } from './arrival.js';

/** The people a successor's record implies, and the world's record of it, made in the continuing world. */
function resettle(state, world, p) {
  for (const x of p.recordPeople || []) if (!x.real && state.generated[x.id]?.recordOf) delete state.generated[x.id];
  p.recordPeople = [];
  settlePeople(state, world);
}

export function retire(state, world, choices, { mode = 'retire' } = {}) {
  const old = state.player;
  if (!old) throw new Error('No character to retire.');
  // a save from before arrivals were kept: file the first character now, as of their first week
  if (!state.arrivals?.length) state.arrivals = [{ id: old.id, week: 1, date: '1979-06-04', successor: false, carried: [], snap: arrivalSnap(state, world) }];
  if (state.phase === 'open') state.phase = 'wrap';
  // 1. the old character leaves the stage
  // the obituary (or the valedictory) is written from the record before anything changes, and kept with the world
  const obit = state.ending?.obituary || obituary(state, world, { mode });
  (state.circle.legacy ||= []).push({ id: old.id, name: old.name, party: old.party, ridingId: old.ridingDeferred ? null : old.ridingId, position: old.position || 'mp', week: state.week, how: mode === 'death' ? 'died' : 'retired', posts: (old.posts || []).map((x) => x.post), look: old.look || null, gender: old.gender, born: old.born, obit: { headline: obit.headline, dek: obit.dek, when: obit.when, years: obit.years, paper: obit.paper, paragraphs: obit.paragraphs, tributes: obit.tributes } });
  if (state.circle.legacy.length > 12) state.circle.legacy.splice(0, state.circle.legacy.length - 12);
  // the wire carries it in the week the story goes on (this week's papers are already printed)
  (state.continuityWire ||= []).push({ week: state.week + 1, text: obit.headline });
  state.log.push({ week: state.week, type: mode === 'death' ? 'player_died' : 'player_retired', id: old.id });
  const seat = state.ridings[old.ridingId];
  if (seat?.mp === old.id) {
    seat.mp = null;
    state.house.byElections[old.ridingId] = { ridingId: old.ridingId, vacantWeek: state.week, status: 'vacant', cause: mode === 'death' ? 'death' : 'resignation', formerMp: old.id };
  }
  for (const k of Object.keys(state.parties)) if (state.parties[k].leaderId === old.id) { state.parties[k].leaderId = null; openRace(state, world, k, { cause: mode === 'death' ? 'death' : 'resignation' }); }
  if (state.government?.pm === old.id) state.government.pm = null;
  // 2. the new character, built by creation and given fresh ids in this world
  const n = state.circle.members.length;
  const newId = playerId(n);
  // made in this year and against this House (ages, the biography, the seats as they stand now)
  const tmp = finalize(world, choices, (state.seed + 7919 * n) >>> 0, { settings: state.settings, date: state.date, state });
  const map = {};
  for (const gid of Object.keys(tmp.generated)) map[gid] = generatedId(state.nextGenId++);
  map[tmp.player.id] = newId;
  const remap = (o) => JSON.parse(JSON.stringify(o).replace(/"(gen_\d{4}|pc_0)"/g, (m, id) => (map[id] ? `"${map[id]}"` : m)));
  for (const [gid, rec] of Object.entries(tmp.generated)) state.generated[map[gid]] = { ...remap(rec), id: map[gid] };
  const p = remap(tmp.player);
  p.id = newId;
  // 3. the seat, as the House stands now. Nobody sitting is moved aside to make room: a new member takes only a seat
  //    that is vacant now, through its by-election, as the party's candidate (the by-election is called for them);
  //    a candidate contests the seat or the nomination against whoever holds it today.
  const r = world.ridingById[p.ridingId];
  p.displacedNpcId = null;
  const holder = p.ridingDeferred ? null : state.ridings[r.id]?.mp || null;
  const runBy = () => {
    const be = (state.house.byElections[r.id] ||= { ridingId: r.id, vacantWeek: state.week, status: 'vacant', cause: 'resignation', formerMp: null });
    if (be.status !== 'called') { Object.assign(be, { status: 'called', calledWeek: state.week, pollingWeek: state.week + 8, auto: true }); (state.continuityWire ||= []).push({ week: state.week + 1, text: `A by-election is called in ${r.name}: polling day in eight weeks.` }); }
    be.playerCandidate = true;
    p.position = 'candidate'; p.electedOn = null; p.contest = { kind: 'by', ridingId: r.id };
  };
  if (isMP(p)) {
    if (holder) throw new Error(`${r.name} has a sitting member: a new member can only take a seat that is vacant now.`);
    runBy();
  } else if (p.position === 'candidate' && !p.ridingDeferred) {
    if (!holder) runBy();
    else p.contest = { kind: partyOf(state, world, holder) === p.party ? 'nomination' : 'general', incumbentNpcId: holder, ridingId: r.id, againstParty: partyOf(state, world, holder) };
  }
  p.protectedUntil = state.week + 6;
  // the new character's record starts here (the obituary counts from it)
  p.sinceWeek = state.week + 1;
  p.statsBase = { casesCleared: state.stats.casesCleared || 0, promisesKept: state.stats.promisesKept || 0, deals: state.stats.deals || 0, pickups: state.stats.pickups || 0, frontPages: state.stats.frontPages || 0 };
  state.player = p;
  resetMembership(state);
  // the new character's record is written into THIS world: its people are made here, its canon kept here
  resettle(state, world, p);
  state.circle.active = newId;
  state.circle.members.push(newId);
  // 4. the in-tray, the hand and open conversations belonged to the old character
  state.inbox = { slips: [], letters: [], invitations: [], storylets: [] };
  state.hand = [];
  for (const t of Object.values(state.threads)) if (t.status === 'open') t.status = 'closed';
  state.house.qpRoster = {};
  for (const v of state.house.pendingVotes) v.playerVote = null;
  state.ending = null;
  recountSeats(state, world);
  initRiding(state, world);
  // 5. time moves on a week as the new character takes up the story
  state.phase = 'wrap';
  // the successor's own arrival: dated this week, with what carried over (the first character's file stays as history)
  const carried = [`The world goes on from where ${old.name} left it: the House, the parties, the papers and the people in them.`];
  if (old.party === p.party && old.party !== 'OTH') carried.push(`The ${old.party} family knew ${old.name}; some of that regard, good and bad, attaches to whoever picks up the story.`);
  if (state.circle.legacy?.length) carried.push(`${old.name}'s record is in the archive: ${mode === 'death' ? 'an obituary' : 'a valedictory'} ran in the papers.`);
  beginWeek(state, world);
  state.arrivals ||= [];
  recordArrival(state, world, { successor: true, carried });
  return { ok: true, id: newId, position: p.position };
}
