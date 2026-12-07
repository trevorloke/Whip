// Succession (owner feedback 7 Dec): retire or kill off the character and continue the same world with a new one.
// The world (Parliament, parties, people, papers, polls, the record) carries on; only the player changes.
import { finalize, isMP } from './creation.js';
import { resetMembership } from './membership.js';
import { generatedId, playerId } from './ids.js';
import { recountSeats, partyOf } from './parties.js';
import { dyn } from './npc.js';
import { initRiding } from './riding.js';
import { beginWeek } from './turn.js';
import { openRace } from './continuity.js';
import { obituary } from './obituary.js';
import { settlePeople } from './backstory.js';

/** The people a successor's record implies, and the world's record of it, made in the continuing world. */
function resettle(state, world, p) {
  for (const x of p.recordPeople || []) if (!x.real && state.generated[x.id]?.recordOf) delete state.generated[x.id];
  p.recordPeople = [];
  settlePeople(state, world);
}

export function retire(state, world, choices, { mode = 'retire' } = {}) {
  const old = state.player;
  if (!old) throw new Error('No character to retire.');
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
  const tmp = finalize(world, choices, (state.seed + 7919 * n) >>> 0, { settings: state.settings });
  const map = {};
  for (const gid of Object.keys(tmp.generated)) map[gid] = generatedId(state.nextGenId++);
  map[tmp.player.id] = newId;
  const remap = (o) => JSON.parse(JSON.stringify(o).replace(/"(gen_\d{4}|pc_0)"/g, (m, id) => (map[id] ? `"${map[id]}"` : m)));
  for (const [gid, rec] of Object.entries(tmp.generated)) state.generated[map[gid]] = { ...remap(rec), id: map[gid] };
  const p = remap(tmp.player);
  p.id = newId;
  // 3. the seat: an MP takes over a seat their own party holds (the sitting member steps aside) or a vacant one;
  //    otherwise they are the party's candidate there for the next election
  const r = world.ridingById[p.ridingId];
  const cur = state.ridings[r.id].mp;
  p.displacedNpcId = null;
  if (isMP(p)) {
    if (!cur || (cur !== old.id && partyOf(state, world, cur) === p.party)) {
      if (cur) { if (state.generated[cur]) state.generated[cur].status = 'absent_from_world'; else dyn(state, cur).status = 'absent_from_world'; p.displacedNpcId = cur; }
      state.ridings[r.id].mp = newId;
      delete state.house.byElections[r.id];
      p.electedOn = state.date;
    } else { p.position = 'candidate'; p.electedOn = null; p.contest = { kind: 'general', againstParty: partyOf(state, world, cur) }; }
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
  beginWeek(state, world);
  return { ok: true, id: newId, position: p.position };
}
