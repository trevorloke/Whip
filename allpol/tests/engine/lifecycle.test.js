// The NPC lifecycle (batch 5): mortality, appointments, retirement at dissolution, the turn of a generation. Forty
// years are driven through the continuity hook (the same weekly path resolveWeek takes after the House).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { weekStart } from '../../engine/time.js';
import { tickContinuity, openRace } from '../../engine/continuity.js';
import { card, ageOf, generateNpc, freshRoleOk, mortality } from '../../engine/npc.js';
import { ministersNow } from '../../engine/ministry.js';

/** Drive `years` of weeks through the continuity hook; `each(year)` runs at every year's end. */
export async function drive(g, years, each = null) {
  const s = g.state, w = g.world;
  const out = { byes: [] };
  for (let i = 0; i < 52 * years; i++) {
    s.week++; s.date = weekStart(s.week);
    const r = tickContinuity(s, w);
    for (const b of r.byElections || []) out.byes.push({ week: s.week, year: +s.date.slice(0, 4), ridingId: b.ridingId });
    if (s.week % 52 === 0 && each) each(+s.date.slice(0, 4));
  }
  return out;
}

test('forty years: no member over 90, the real cast gone from the House after 2000, no real leader after 1995', async () => {
  for (const seed of [3, 8]) {
    const g = await game({ seed });
    const s = g.state, w = g.world;
    let maxAge = 0; const lateLeaders = []; const realShare = [];
    await drive(g, 40, (y) => {
      const mps = Object.values(s.ridings).map((r) => r.mp).filter(Boolean);
      for (const id of mps) maxAge = Math.max(maxAge, ageOf(s, w, id) || 0);
      if (y > 2000) realShare.push(mps.filter((id) => card(s, w, id)?.real).length / mps.length);
      if (y > 1995) for (const k of Object.keys(s.parties)) { const L = s.parties[k].leaderId; if (L && card(s, w, L)?.real) lateLeaders.push(`${y} ${k} ${card(s, w, L).name}`); }
    });
    assert.ok(maxAge <= 90, `seed ${seed}: an MP aged ${maxAge}`);
    assert.ok(Math.max(...realShare) < 0.1, `seed ${seed}: real share after 2000 ${Math.max(...realShare)}`);
    assert.deepEqual(lateLeaders, [], `seed ${seed}: real leaders after 1995`);
    const kinds = new Set(s.lifecycle.log.map((x) => x.kind));
    for (const k of ['death', 'senate']) assert.ok(kinds.has(k), `seed ${seed}: no ${k} in forty years`);
    assert.ok(s.log.filter((x) => x.type === 'general_election').length >= 7, 'general elections keep coming');
    // never misconduct for a real person
    assert.ok(!s.lifecycle.log.some((x) => x.kind === 'cloud' && x.real));
  }
});

test('new people are born 30 to 60 years before the game date, with era-correct names', async () => {
  const g = await game({ seed: 4 });
  const s = g.state, w = g.world;
  s.week = 52 * 26; s.date = weekStart(s.week);
  const y = +s.date.slice(0, 4);
  const ids = Array.from({ length: 30 }, () => generateNpc(s, w, { role: 'candidate', region: 'Ontario', party: 'LIB' }));
  for (const id of ids) { const b = s.generated[id].born; assert.ok(b >= y - 60 && b <= y - 30, `born ${b} in ${y}`); }
  const recent = new Set([...w.names.first.en.m['1960s'], ...w.names.first.en.f['1960s'], ...w.names.first.en.m['1970s'], ...w.names.first.en.f['1970s'], ...w.names.first.en.m['1950s'], ...w.names.first.en.f['1950s']]);
  assert.ok(ids.filter((id) => recent.has(s.generated[id].name.split(' ')[0])).length >= 20, 'most names come from the decades they were born in');
  // a leadership race of 2005 has candidates of that generation
  const race = openRace(s, w, 'NDP', { cause: 'retirement' });
  for (const c of race.candidates) { const a = ageOf(s, w, c.id); assert.ok(a >= 30 && a <= 70, `candidate aged ${a}`); assert.ok(freshRoleOk(s, w, c.id)); }
});

test('real people take no new cabinet roles a decade on; mortality rises with age', async () => {
  const g = await game({ seed: 6 });
  const s = g.state, w = g.world;
  s.government.reshuffled = true;   // every portfolio is chosen afresh
  s.week = 52 * 12; s.date = weekStart(s.week);
  const real = ministersNow(s, w).filter((m) => m.title !== 'Prime Minister' && card(s, w, m.npcId)?.real);
  assert.equal(real.length, 0);
  assert.ok(mortality(85) > mortality(70) && mortality(70) > mortality(50) && mortality(50) < 0.01);
});
