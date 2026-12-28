// A quick stand-in for the engine, for tuning only: the same week.mjs and model.mjs, a real opening state, but no
// papers, no House, no events. Elections come from a simple draw fitted to the real engine's own elections.
// node --import ./register.mjs fast.mjs <seedFrom> <seedTo> <turns> <out.jsonl> <bots>
import { loadWorld, newGame, applyArchetype } from '/home/user/whip/allpol/engine/api.js';
import { memoryStore } from '/home/user/whip/allpol/engine/save.js';
import { makeRng, hashSeed } from '/home/user/whip/allpol/engine/rng.js';
import { applyDelta } from '/home/user/whip/allpol/engine/effects.js';
import { writeFileSync } from 'node:fs';
import * as WK from './week.mjs';
import { ALL, CLAIMS, RULES as R } from './rules.mjs';
import { asks, usable, clamp } from './model.mjs';
import { plan } from './bots.mjs';
export async function runFast({ a, b, T = 60, bots, arch = 'pc_peterborough_teacher' }) {
  const world = await loadWorld(); const rows = [];
  for (let seed = +a; seed <= +b; seed++) {
    const g = await newGame(world, applyArchetype(world, arch), { seed, gmMode: 'desk', store: memoryStore() });
    const s0 = g.state;
    const keep = { seed: s0.seed, nextGenId: s0.nextGenId, week: 1, flags: {}, player: s0.player, ridings: s0.ridings, npcs: s0.npcs, generated: s0.generated, parties: s0.parties, government: s0.government, house: { byElections: {} }, ledger: {}, log: [], polls: s0.polls, settings: s0.settings, stats: s0.stats, date: s0.date };
    const js = JSON.stringify(keep);
    const E = makeRng(hashSeed(seed, 'fast-elections'));
    const el = []; { const first = E.chance(0.45) ? 39 : E.int(44, 92); const m = E.normal(-0.5, 4.5); const gov = E.chance(0.4) ? 'PC' : 'LIB'; el.push({ week: first, m, gov }); const nx = first + (gov === 'PC' || E.chance(0.5) ? E.int(60, 110) : 200); el.push({ week: nx, m: E.normal(4, 8), gov: E.chance(0.5) ? 'PC' : 'LIB' }); }
    for (const bot of bots) {
      const s = JSON.parse(js), p = s.player; WK.init(s, world);
      const R_ = { bot, seed, weeks: [], seat: [], tier: [], L: [], strain: [], usable: [], asked: [], err: [], by: 0, turns: 0 };
      const N = makeRng(hashSeed(seed, 'fast-noise', bot)); let x = seed * 7919 % 2147483647; const rng = () => { x = (x * 48271) % 2147483647; return x / 2147483647; };
      let by = null;
      for (let t = 0; t < T; t++) {
        const W = p.claims; if (t) WK.openTurn(s, world);
        if (bot !== 'idle' && !by) { const o = WK.seatRoad(s, world); if (o && o.lead >= -6) { by = { week: s.week + 6, lead: o.lead, rid: o.rid }; delete s.house.byElections[o.rid]; p.meters.local = Math.min(30, p.meters.local); p.contest = { kind: 'by' }; WK.newRiding(s, world); R_.by++; } }
        const M = WK.model(s, world); M.nextPhase = W.nextPhase; const A = asks(M); R_.asked.push([M.phase, Math.round(ALL.reduce((n, c) => n + A[c].total, 0))]);
        W.give = plan(bot, M, t, W.next, rng);
        for (let k = 0; k < 2; k++) {
          WK.resolveClaims(s, world); for (const c of ['local', 'association', 'whip', 'caucus', 'press']) applyDelta(s, { path: c, amount: N.normal(0, c === 'whip' ? 2 : 1), reason: 'events', kind: 'system', noCurve: true });
          WK.settle(s, world);
          if (W.assign) { W.assign = false; p.house.committee = 'Committee'; p.posts.push({ post: 'committee_member', tier: 0, since: s.week, detail: 'Committee' }); }
          // the ministry, roughly as the engine's cabinet does it
          if (s.government.party === p.party && !s.flags.campaign && s.week % 26 === 10) { const L = WK.levels(s), one = p.posts.find((q) => (q.tier ?? 0) === 1 && s.week - q.since >= 13); if (one && L.file >= 50 && N.chance(0.6)) { p.posts = p.posts.filter((q) => q !== one); p.posts.push({ post: 'minister_of_state', tier: 2, since: s.week, detail: 'Minister of State', claim: 'file' }); } }
          const e = el[0];
          if (e && s.week >= e.week - 9 && s.week < e.week) { s.flags.campaign = true; s.electionDue = { week: e.week }; }
          if (e && s.week >= e.week) {
            el.shift; const pts = WK.beforeElection(s, world); const add = pts ? Object.values(pts[p.ridingId])[0] : 0; const loc = clamp((p.meters.local - 50) / 8, -6, 6);
            const margin = e.m + (add + loc); /* one point of the vote is about one point of margin in the real engine (70 games) */ const was = p.claims.electionWasMp; const runs = p.claims.nomination !== 'lost';
            const won = runs && margin > 0; if (won) { s.ridings[p.ridingId].mp = p.id; p.position = 'mp'; } else if (was || runs) { if (s.ridings[p.ridingId].mp === p.id) s.ridings[p.ridingId].mp = null; p.position = 'candidate'; p.contest = { kind: runs ? 'general' : 'lost', stayed: true }; }
            s.government.party = e.gov; if (e.gov !== p.party) p.posts = p.posts.filter((q) => (q.tier ?? 0) < 2 && q.post !== 'parl_secretary');
            WK.afterElection(s, world, { playerMargin: margin, playerShare: null });
            s.flags.campaign = false; s.electionDue = null; s.lastElectionWeek = s.week; el.push(el.shift());
            if (el[0].week <= s.week) el.length = 0;
          }
          if (by && s.week >= by.week) { const won = by.lead + 1.4 * clamp((p.meters.local - 50) / 8, -6, 6) + N.normal(0, 4) > 0; if (won) { for (const r of Object.values(s.ridings)) if (r.mp === p.id) r.mp = null; s.ridings[p.ridingId].mp = p.id; p.position = 'mp'; p.contest = null; } else { p.contest = { kind: 'general', nominated: true }; } by = null; WK.seatCheck(s); }
          s.week += 1; if (Object.keys(s.ledger).length > 3) s.ledger = {};
        }
        const seat = WK.seatCheck(s); const L = WK.levels(s);
        R_.weeks.push(s.week - 1); R_.seat.push(seat ? 1 : 0); R_.tier.push(Math.max(-1, ...p.posts.map((q) => q.tier ?? 0))); R_.L.push(ALL.map((c) => Math.round(L[c]))); R_.strain.push(Math.round(W.strain)); R_.usable.push(usable({ W }).hours); R_.turns++;
      }
      el.length = 0; { const E2 = makeRng(hashSeed(seed, 'fast-elections')); const first = E2.chance(0.45) ? 39 : E2.int(44, 92); const m = E2.normal(-0.5, 4.5); const gov = E2.chance(0.4) ? 'PC' : 'LIB'; el.push({ week: first, m, gov }); const nx = first + (gov === 'PC' || E2.chance(0.5) ? E2.int(60, 110) : 200); el.push({ week: nx, m: E2.normal(4, 8), gov: E2.chance(0.5) ? 'PC' : 'LIB' }); }
      R_.elec = p.claims.elections || []; R_.story = p.claims.story.filter((q) => !q.minor); R_.fix = ['fixture_won', 'fixture_flat', 'fixture_missed'].map((k) => p.claims.story.filter((q) => q.kind === k).length); R_.nom = p.claims.nomination; R_.pos = p.position;
      rows.push(R_);
    }
  }
  return rows;
}
if (process.argv[1].endsWith('fast.mjs')) {
  const [a, b, T, out, bots = 'idle,accept,alternate,home,hill,ahead'] = process.argv.slice(2);
  const t0 = Date.now(); const rows = await runFast({ a, b, T: +T, bots: bots.split(',') });
  writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(`${rows.length} games in ${Math.round((Date.now() - t0) / 1000)} s`);
}
