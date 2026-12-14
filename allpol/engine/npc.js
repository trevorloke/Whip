// NPCs (DESIGN §4.5, §11.2–§11.5; ARCH §3 npc.js). Static cards live in the World; this module keeps the dynamic
// part in state.npcs (and fully generated people in state.generated): regard from memories, trust, favours,
// perceptions (what an NPC believes, never fact), impressions, tiers, the utility action chooser with pacing caps,
// rivals' quarterly drift, cast storylines and the name generator for fictional people.
import { REGARD, TRUST, MEMORY_SLOTS, NPC_TRAITS, NPC_ACTIONS, ACT_THRESHOLD, PACING, PARTY_IDEOLOGY, REGION_OFFSETS, AXES } from './rules/npcTraits.js';
import { REGARD_LABELS, TRUST_RANGE_BELOW, RANGE_HALF_WIDTH } from './rules/thresholds.js';
import { SELECTION } from './rules/balance.js';
import { rngFor, rngFrom } from './rng.js';
import { personKind, generatedId } from './ids.js';
import { distance, clamp, round } from './util.js';
import { partyOf } from './parties.js';
import { ledgerFor, applyDelta } from './effects.js';

export const traitKey = (t) => {
  const k = String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (k.startsWith('old_tory') || k.startsWith('old_grit')) return 'old_tory';
  return k;
};
export const traitsOf = (rec) => (rec?.traits || []).map(traitKey);
const WEST = ['Prairies', 'BC'];

/** The static record for any person id. */
export function card(state, world, id) {
  if (!id) return null;
  if (id === state.player?.id) return state.player;
  if (personKind(id) === 'generated') return state.generated?.[id] || null;
  return world.npcs?.[id] || null;
}
/** Dynamic record (created on demand). */
export function dyn(state, id) {
  return (state.npcs[id] ||= { status: 'active', tier: null, posts: [], attendance: 0.94, storyStep: 0, lastActionWeek: null, rel: newRel() });
}
const newRel = () => ({ trust: TRUST.start, owedToPlayer: 0, owedByPlayer: 0, memory: [], perceptions: [], impression: '', lastContact: null, scenes: [] });
export const relOf = (state, id) => (dyn(state, id).rel ||= newRel());

/** Initialize dynamic records for every world NPC (tier, status, trust). */
export function initNpcs(state, world) {
  for (const [id, n] of Object.entries(world.npcs)) {
    const d = dyn(state, id);
    d.tier = n.tier || 'B';
    d.status = n.status === 'absent_from_world' ? 'absent_from_world' : 'active';
    d.attendance = n.attendance ?? 0.94;
    if (n.party && state.player && n.party === state.player.party) d.rel.trust = TRUST.start + TRUST.sameParty;
  }
}

/** Is the person on stage (alive, present, not displaced)? */
export function isActive(state, world, id) {
  if (id === state.player?.id) return true;
  const d = state.npcs[id];
  if (d && ['dead', 'absent_from_world', 'retired', 'defeated'].includes(d.status)) return false;
  if (personKind(id) === 'generated') return !!state.generated[id] && state.generated[id].status !== 'dead';
  return !!world.npcs[id];
}

// -------------------------------------------------------------------------------------------- regard (§4.5)
/** Base regard: 40 × same party − 50 × distance + trait modifiers. */
export function baseRegard(state, world, id) {
  const p = state.player, n = card(state, world, id);
  if (!p || !n) return 0;
  const same = partyOf(state, world, id) === p.party ? 1 : 0;
  const nRegion = n.region || world.ridingById?.[n.ridingId]?.region;
  const pRegion = world.ridingById?.[p.ridingId]?.region;
  const d = distance(p.ideology, n.ideology, { quebec: nRegion === 'Quebec' || pRegion === 'Quebec', west: WEST.includes(nRegion) || WEST.includes(pRegion) });
  let b = REGARD.sameParty * same + REGARD.distance * d;
  const tr = traitsOf(n);
  if (tr.includes('bilingual_champion') && (p.lang?.fr || 0) >= 2) b += 5;
  if (tr.includes('western_alienated') && WEST.includes(pRegion)) b += 5;
  if (tr.includes('vain')) b += 2;
  if (p.tags?.includes('unreliable') && (relOf(state, id).memory || []).length === 0) b -= 5;
  return b;
}

/** Regard now = clamp(base + Σ effect × decay, −100, 100); salience-5 memories never decay. */
export function regard(state, world, id, week = state.week) {
  const rel = state.npcs[id]?.rel;
  let v = baseRegard(state, world, id);
  if (rel) {
    const tr = traitsOf(card(state, world, id));
    for (const m of rel.memory) v += m.effect * memoryDecay(m, week, tr);
    v += rel.impressionEffect || 0;
  }
  return clamp(v, -100, 100);
}
function memoryDecay(m, week, tr) {
  if (m.salience >= 5) return 1;
  let hl = REGARD.halfLife;
  if (m.effect < 0 && tr.includes('grudge_holder')) hl = NPC_TRAITS.grudge_holder.negHalfLife;
  if (m.effect < 0 && tr.includes('forgiving')) hl = NPC_TRAITS.forgiving.negHalfLife;
  return Math.pow(0.5, Math.max(0, week - m.wk) / hl);
}

/** Label shown instead of the number; a range when their trust in you is below 40 (never a false label). */
export function regardLabel(value, trust = 50) {
  const idx = (v) => REGARD_LABELS.findIndex((l) => v <= l.max);
  const band5 = idx(value);
  if (trust >= TRUST_RANGE_BELOW) return { label: REGARD_LABELS[band5].label, range: null, band5 };
  const lo = idx(clamp(value - RANGE_HALF_WIDTH, -100, 100)), hi = idx(clamp(value + RANGE_HALF_WIDTH, -100, 100));
  if (lo === hi) return { label: REGARD_LABELS[band5].label, range: null, band5 };
  return { label: `${REGARD_LABELS[lo].label} to ${REGARD_LABELS[hi].label}`, range: [lo, hi], band5 };
}
export const regardView = (state, world, id) => regardLabel(regard(state, world, id), relOf(state, id).trust);

/**
 * Add a factual memory (code-written). Overflow folds the two weakest into the impression.
 * @param {{what: string, effect: number, salience?: number, tags?: string[], public?: boolean}} m
 */
export function addMemory(state, world, id, m, { spread = true } = {}) {
  if (!id || id === state.player?.id) return;
  const d = dyn(state, id);
  const rel = d.rel;
  const entry = { wk: state.week, what: String(m.what || '').slice(0, 120), effect: m.effect || 0, salience: clamp(m.salience || 2, 1, 5), tags: m.tags || [], public: !!m.public };
  rel.memory.push(entry);
  const slots = MEMORY_SLOTS[d.tier || card(state, world, id)?.tier || 'B'] || 3;
  while (rel.memory.length > slots) {
    const sorted = rel.memory.map((x, i) => ({ x, i, w: Math.abs(x.effect) * x.salience * memoryDecay(x, state.week, []) })).sort((a, b) => a.w - b.w);
    const fold = sorted.slice(0, 2).map((s) => s.x);
    rel.memory = rel.memory.filter((x) => !fold.includes(x));
    rel.impressionEffect = round((rel.impressionEffect || 0) + fold.reduce((s, x) => s + x.effect * memoryDecay(x, state.week, []), 0), 2);
    rel.impression = (rel.impression ? rel.impression + ' ' : '') + fold.map((x) => x.what).join('; ');
    if (rel.impression.length > 200) rel.impression = rel.impression.slice(-200);
  }
  // public memories spread to friends and faction at half effect (§4.5)
  if (spread && entry.public && entry.effect) {
    const me = card(state, world, id);
    const fac = new Set(me?.factions || []);
    const friends = new Set((me?.loyalties || []).map((l) => l.to));
    let n = 0;
    for (const [oid, o] of Object.entries(world.npcs)) {
      if (oid === id || n >= 5) continue;
      if (friends.has(oid) || (o.factions || []).some((f) => fac.has(f))) {
        addMemory(state, world, oid, { ...m, what: `heard: ${entry.what}`, effect: entry.effect / 2, salience: Math.max(1, entry.salience - 1), public: false }, { spread: false });
        n++;
      }
    }
  }
}

/** Store what the NPC believes (the AI's note), never as fact; quotes of player text stripped. */
export function addPerception(state, id, text) {
  if (!text) return;
  const clean = String(text).replace(/["“”«»][^"“”«»]*["“”«»]/g, '…').slice(0, 140);
  const rel = relOf(state, id);
  rel.perceptions.push({ wk: state.week, text: clean });
  if (rel.perceptions.length > 4) rel.perceptions.shift();
}

/**
 * Queue a regard change for Resolve. AI-graded sources (writing, meetings) share the +6 per NPC per week ceiling;
 * a single piece never costs more than −12 (§13.4).
 */
export function queueRegard(state, id, amount, what, { source = 'ai', salience = 2, tags = [], isPublic = false } = {}) {
  if (!amount) return;
  state.pendingRegard.push({ id, amount: Math.max(REGARD.lossCapPerPiece, amount), what, source, salience, tags, public: isPublic, week: state.week });
}

/** Apply the queue (Resolve step 7) with the weekly cap; the cap is named in the ledger. */
export function applyPendingRegard(state, world) {
  const caps = state.player.weekCaps?.week === state.week ? state.player.weekCaps : (state.player.weekCaps = { week: state.week, profileNat: 0, localRiding: 0, regard: {} });
  const L = ledgerFor(state);
  for (const q of state.pendingRegard) {
    let amt = q.amount;
    if (q.source === 'ai' && amt > 0) {
      const used = caps.regard[q.id] || 0;
      const room = Math.max(0, REGARD.weeklyCapAi - used);
      if (amt > room) {
        const name = card(state, world, q.id)?.name || q.id;
        L.push({ path: `regard.${q.id}`, label: `Regard: ${name}`, before: null, after: null, reasons: [{ label: q.what, amount: room }], dampeners: [{ name: 'Weekly cap (+6 regard per person)', factor: round(amt ? room / amt : 0) }] });
        amt = room;
      }
      caps.regard[q.id] = used + amt;
    }
    if (amt) addMemory(state, world, q.id, { what: q.what, effect: amt, salience: q.salience, tags: q.tags, public: q.public });
  }
  state.pendingRegard = [];
}

/** Record a scene with the player (tier promotion: 2+ scenes in 4 weeks → Tier A at least). */
export function noteScene(state, id) {
  const d = dyn(state, id);
  d.rel.lastContact = state.week;
  d.rel.scenes = (d.rel.scenes || []).filter((w) => state.week - w < 4);
  d.rel.scenes.push(state.week);
  if (d.rel.scenes.length >= 2 && (d.tier === 'B' || d.tier === 'C' || !d.tier)) d.tier = 'A';
}

// -------------------------------------------------------------------------------------------- favours, promises
export function addFavour(state, id, dir, weight = 1) {
  const rel = relOf(state, id);
  if (dir === 'owedByPlayer') rel.owedByPlayer += weight; else rel.owedToPlayer += weight;
}

// -------------------------------------------------------------------------------------------- the weekly loop (§11.5)
/**
 * Tier S/A NPCs pick at most one action by utility, under the pacing caps. Real people only take lawful moves.
 * Returns [{npc_id, action, target, note, public}].
 */
export function chooseActions(state, world) {
  const rng = rngFor(state, 'npc-actions');
  const moves = [];
  let targetingPlayer = 0, gossip = 0;
  const plotByParty = {};
  const ids = Object.keys(world.npcs).filter((id) => {
    const d = state.npcs[id];
    return d && ['S', 'A'].includes(d.tier) && d.status === 'active' && !world.npcs[id].offstage && world.npcs[id].party;
  }).sort();
  for (const id of ids) {
    const n = world.npcs[id];
    const r = rngFor(state, 'npc-act', id);
    const tr = traitsOf(n);
    const caution = tr.includes('cautious') ? 1.5 : tr.includes('gambler') ? 0.5 : 1;
    const amb = n.ambition?.target || 'any';
    let best = null;
    for (const [act, def] of Object.entries(NPC_ACTIONS)) {
      if (act === 'keep_head_down') continue;
      if (act === 'court_player' && (!state.player || partyOf(state, world, id) !== state.player.party && n.tier !== 'S')) continue;
      const fit = def.fit[amb] ?? def.fit.any ?? 0.3;
      let opp = 1;
      if (act === 'court_player') opp = state.player ? 0.6 + Math.max(0, regard(state, world, id)) / 200 : 0;
      if (act === 'undermine_rival') opp = (state.player?.rivals || []).includes(id) ? 1.2 : 0.7;
      if (act === 'lobby_post') opp = state.week % 13 < 3 ? 1.2 : 0.8;
      const u = fit * opp * (1 - def.risk * caution) * (1 + 0.1 * r.range(-1, 1));
      if (!best || u > best.u) best = { act, u };
    }
    if (!best || best.u < ACT_THRESHOLD) continue;
    const def = NPC_ACTIONS[best.act];
    const targetsPlayer = best.act === 'court_player' || (best.act === 'undermine_rival' && (state.player?.rivals || []).includes(id) && r.chance(0.5));
    if (targetsPlayer && best.act !== 'court_player' && targetingPlayer >= PACING.targetPlayer) continue;
    if (def.gossip && gossip >= PACING.gossip) continue;
    const party = partyOf(state, world, id);
    if (best.act === 'undermine_rival' && (plotByParty[party] || 0) >= PACING.plotStepsPerParty) continue;
    if (targetsPlayer && best.act !== 'court_player') targetingPlayer++;
    if (def.gossip) gossip++;
    if (best.act === 'undermine_rival') plotByParty[party] = (plotByParty[party] || 0) + 1;
    moves.push({ npc_id: id, action: best.act, target: targetsPlayer ? state.player.id : null, note: `${n.name} ${def.label}`, public: !!def.public });
  }
  // keep the list short and stable for the world turn (≤ 12)
  return rng.shuffle(moves).slice(0, 12).sort((a, b) => (a.npc_id < b.npc_id ? -1 : 1));
}

/** Resolve NPC moves (Resolve step 8). Returns side products: openers wanted, gossip seeds, news items. */
export function resolveMoves(state, world, moves) {
  const out = { openers: [], gossipSeeds: [], news: [] };
  for (const m of moves) {
    const d = dyn(state, m.npc_id);
    d.lastActionWeek = state.week;
    const n = world.npcs[m.npc_id];
    switch (m.action) {
      case 'court_player':
        out.openers.push({ from: m.npc_id, purpose: 'sounds you out over coffee', kind: 'court' });
        break;
      case 'undermine_rival':
        if (m.target === state.player?.id) {
          applyDelta(state, { path: 'caucus', amount: -1, reason: `${n.name} talks you down in the lobby`, kind: 'event' });
          if (!n.real) state.player.menaces.rumour = clamp(state.player.menaces.rumour + 0.5, 0, 10);
          out.gossipSeeds.push({ about: state.player.id, angle: `${n.name} has been talking about a colleague's readiness`, truth: true });
        } else out.gossipSeeds.push({ about: m.npc_id, angle: `${n.name} is measuring the drapes`, truth: rngFor(state, 'gossip-truth', m.npc_id).chance(0.66) });
        break;
      case 'lobby_post': case 'build_network':
        d.merit = clamp((d.merit ?? 50) + 0.5, 0, 100);
        break;
      case 'policy_crusade': case 'go_to_media':
        out.news.push({ npc: m.npc_id, text: `${n.name} ${NPC_ACTIONS[m.action].label}` });
        out.gossipSeeds.push({ about: m.npc_id, angle: `${n.name} is pushing a cause`, truth: true });
        break;
      default: break;
    }
  }
  return out;
}

// -------------------------------------------------------------------------------------------- rivals (§6.3, ARCH D3)
/** 2–3 real backbenchers of the player's party and region become the slate rivals (lawful rivalry only). */
export function pickRivals(state, world, { key = null } = {}) {
  const p = state.player;
  const region = world.ridingById[p.ridingId]?.region;
  const ministers = new Set((state.government?.party || 'PC') === 'PC' ? (world.ministry || []).map((m) => m.npcId) : []);
  const officers = new Set(Object.values(world.houseOfficers || {}));
  // the player's own caucus as it stands (after a change of party, the new one), never a leader
  const leaders = new Set([world.partyLeaders?.[p.party], state.parties?.[p.party]?.leaderId].filter(Boolean));
  const fits = (n) => n.ridingId && n.ridingId !== p.ridingId && !ministers.has(n.id) && !officers.has(n.id) && !n.offstage && n.id !== p.displacedNpcId && !leaders.has(n.id)
    && (key ? partyOf(state, world, n.id) === p.party && isActive(state, world, n.id) && state.ridings?.[n.ridingId]?.mp === n.id : n.party === p.party);
  let pool = Object.values(world.npcs).filter((n) => fits(n) && world.ridingById[n.ridingId]?.region === region).map((n) => n.id).sort();
  // a caucus with nobody else from the region (a Créditiste from the West, a New Democrat from Quebec) finds its
  // rivals across the country
  if (pool.length < 2) pool = [...new Set([...pool, ...Object.values(world.npcs).filter(fits).map((n) => n.id).sort()])];
  const rng = key ? rngFrom(state.seed, 'rivals', key) : rngFrom(state.seed, 'rivals');
  const rivals = rng.shuffle(pool).slice(0, 3);
  for (const id of rivals) {
    const d = dyn(state, id);
    d.merit = round(clamp(rng.normal(SELECTION.rivalMean, SELECTION.rivalSd), 15, 70), 1);
    if (d.tier === 'B') d.tier = 'A';
  }
  p.rivals = rivals;
  return rivals;
}

/** Quarterly drift of rivals' hidden Merit; their gains become news items (§6.3 rule 5). */
export function driftRivals(state, world) {
  const news = [];
  for (const id of state.player?.rivals || []) {
    const d = dyn(state, id);
    const r = rngFor(state, 'rival-drift', id);
    const n = world.npcs[id];
    const delta = r.normal(1.5, 2.5) + ((n?.stats?.organization || 50) - 50) / 25;
    d.merit = round(clamp((d.merit ?? 33) + delta, 10, 85), 1);
    if (delta > 2.5) news.push({ npc: id, text: `${n?.name || id} wins praise for committee work` });
  }
  return news;
}

// -------------------------------------------------------------------------------------------- generated people
const DECADES = ['1910s', '1920s', '1930s', '1940s', '1950s'];
/**
 * Generate a fictional person (riding staff, notables, local rival, by-election candidates). No look: ART derives
 * faces from the id (ARCH §9.3). Stand-in rules for people in real seats: no secrets, no hidden role.
 */
// Names a reader would take for a real public figure (facts review: a riding notable called "Harold Wilson").
const FAMOUS = new Set('Harold Wilson|John Major|Tony Blair|Gordon Brown|John Smith|Margaret Thatcher|Jimmy Carter|Ronald Reagan|George Bush|Bill Clinton|John Kennedy|Richard Nixon|Gerald Ford|Ted Kennedy|John Lennon|Paul Anka|Michael Jackson|Elvis Presley|Johnny Carson|Peter Jennings|Lloyd Robertson|Knowlton Nash|Barbara Frum|Pierre Berton|Margaret Atwood|Leonard Cohen|Glenn Gould|Terry Fox|David Suzuki|Don Cherry|John Candy|Dan Aykroyd|Anne Murray|Neil Young|Gordon Lightfoot|Wayne Gretzky|Bobby Orr|Bobby Hull|Gordie Howe|Ken Dryden|Paul Henderson|Tom Jones|John Williams|Paul Simon|James Taylor|David Bowie|George Harrison|Bob Dylan|Charles Taylor|Paul Martin|John Turner|Bob Rae|Jean Charest|Brian Mulroney|Kim Campbell|Jean Chrétien|Stephen Harper|Jack Layton|Tommy Douglas|Ed Broadbent|Joe Clark|John Diefenbaker|Lester Pearson|Mike Harris|Bill Davis|Peter Lougheed|Ralph Klein|René Lévesque|Robert Bourassa|Jacques Parizeau|Lucien Bouchard|Robert Stanfield|David Lewis|Stephen Lewis|Grant Notley|Allan Blakeney|Sterling Lyon|Ed Schreyer|Bill Bennett|Dave Barrett|Brian Peckford|Richard Hatfield|John Buchanan|Frank Moores|John Crosbie|Marc Lalonde|Lloyd Axworthy|John Roberts|David Johnston|Michael Wilson|Bill Vander Zalm|Gary Doer|Roy Romanow|Frank McKenna|Joe Ghiz|Clyde Wells'.split('|'));
export function generateNpc(state, world, { role, kind = 'riding', region, lang = 'en', gender = null, party = null, tier = 'A', born = null, traits = null, standIn = false, extra = {} } = {}) {
  const id = generatedId(state.nextGenId++);
  const r = rngFrom(state.seed, 'gen', id);
  const g = gender || (r.chance(['secretary', 'constituency_staff'].includes(role) ? 0.6 : ['legislative_assistant'].includes(role) ? 0.35 : 0.2) ? 'f' : 'm');
  const year = born || clamp(Math.round(r.normal(1930, 9)), 1915, 1958);
  const dec = DECADES[clamp(Math.floor((year - 1910) / 10), 0, 4)];
  const names = world.names || {};
  const L = lang === 'fr' ? 'fr' : 'en';
  const firstPool = names.first?.[L]?.[g]?.[dec] || names.first?.en?.[g]?.[dec] || ['Pat'];
  const lastPool = names.last?.[region]?.[L] || names.last?.[region]?.en || names.last?.Ontario?.en || ['Smith'];
  const used = new Set(Object.values(state.generated).map((x) => x.name));
  const realNames = world._realNames ||= new Set(Object.values(world.npcs || {}).filter((x) => x.real).map((x) => x.name));
  let name;
  for (let i = 0; i < 40; i++) { name = `${r.pick(firstPool)} ${r.pick(lastPool)}`; if (!used.has(name) && !FAMOUS.has(name) && !realNames.has(name)) break; }
  const tpl = (world.ridingPeopleTemplates || []).find((t) => t.role === role);
  const pool = tpl?.traitsPool || ['Cautious', 'Proud', 'Clubbable'];
  const rec = {
    id, name, real: false, standIn, kind, role, archetype: tpl?.archetype || role, gender: g, born: year, party, region, lang: L, tier, status: 'active',
    traits: traits || r.shuffle(pool).slice(0, 2), voice: { register: tpl?.voiceRegister || 'plain-spoken' },
    ideology: Object.fromEntries(AXES.map((a) => [a, Math.round(clamp(((PARTY_IDEOLOGY[party || 'OTH'] || {})[a] || 0) + ((REGION_OFFSETS[region] || {})[a] || 0) + r.normal(0, 15), -100, 100))])),
    stats: { debate: r.int(30, 65), organization: r.int(30, 70), media: r.int(25, 60), policy: r.int(30, 65), fundraising: r.int(30, 65), integrity: r.int(45, 85), profile: r.int(1, 15), health: r.int(60, 90) },
    hook: r.pick(['ambition', 'cause', 'grievance', 'eccentric']), secrets: [], hiddenRole: null, ...extra,
  };
  state.generated[id] = rec;
  dyn(state, id).tier = tier;
  return id;
}

/** Cast storylines (§11.5): advance one beat for a fictional Tier S person every ~3 weeks. Returns beats. */
export function advanceStorylines(state, world) {
  const beats = [];
  const ids = Object.keys(state.generated).filter((id) => state.npcs[id]?.tier === 'S').sort();
  if (!ids.length || state.week % 3 !== 0) return beats;
  const id = ids[(state.week / 3) % ids.length];
  const d = dyn(state, id);
  if (d.storyStep >= 5) return beats;
  d.storyStep++;
  const g = state.generated[id];
  const STEPS = {
    association_president: ['is thinking of stepping down after the fall meeting', 'is sounding out a successor', 'wants your view on the succession', 'has a candidate in mind you will not like', 'makes the announcement at the riding dinner'],
    legislative_assistant: ['is working late on your files', 'has had a call from a minister\'s office', 'has a job offer and wants your advice', 'decides whether to stay', 'settles in for the long haul'],
    local_rival: ['is seen at every Legion supper', 'writes a letter to the local weekly', 'has been signing up members', 'asks the president about the nomination rules', 'waits for you to stumble'],
  };
  const text = (STEPS[g.role] || ['has news', 'wants a word', 'is restless', 'makes a decision', 'moves on'])[d.storyStep - 1];
  beats.push({ npc: id, step: d.storyStep, text: `${g.name} ${text}` });
  return beats;
}
