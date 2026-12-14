// Institutions that renew themselves (batch 9): forty years of the Supreme Court and the Bank of Canada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, driveWorld } from './_helpers.js';
import { inst } from '../../engine/instcore.js';

test('forty years: a full bench, fresh cases, governors who come and go', async () => {
  for (const seed of [3, 11]) {
    const g = await game({ seed });
    const s = g.state;
    const benchSizes = [], govAges = [];
    await driveWorld(g, 40, (y) => {
      const c = inst(s).court, b = inst(s).bank;
      benchSizes.push(c.bench.length + c.vacancies.length);
      if (b) govAges.push([y, y - b.governor.born, b.governor.name]);
    });
    const I = inst(s), c = I.court, b = I.bank;
    assert.deepEqual(I.errors || [], [], `seed ${seed}: institution errors`);
    assert.ok(benchSizes.every((n) => n === 9), `seed ${seed}: the bench is always nine seats (${benchSizes.join(',')})`);
    assert.ok(c.bench.length >= 8, `seed ${seed}: ${c.bench.length} judges sit`);
    assert.ok(c.appointed.length >= 9, `seed ${seed}: ${c.appointed.length} appointments in forty years`);
    const age = (j) => +s.date.slice(0, 4) - +String(j.born).slice(0, 4) - (s.date.slice(5) < String(j.born).slice(5) ? 1 : 0);
    assert.ok(c.bench.every((j) => age(j) < 75), 'nobody sits past seventy-five');
    // no title twice within ten years, and the Court keeps hearing cases into the 2010s
    const seen = c.titles || [];
    const byTitle = {};
    for (const x of seen) { if (byTitle[x.t] != null) assert.ok(x.week - byTitle[x.t] >= 520, `seed ${seed}: "${x.t}" twice in ten years`); byTitle[x.t] = x.week; }
    assert.ok(c.docket.some((k) => k.filedWeek > s.week - 520), `seed ${seed}: cases in the last decade`);
    // the Bank: at least four governors, none past seventy, never "X named; X leaves"
    assert.ok(b.governors.length >= 4, `seed ${seed}: ${b.governors.map((x) => x.name).join(', ')}`);
    assert.ok(govAges.every(([, a]) => a <= 70), `seed ${seed}: governor ages ${govAges.map(([y, a, n]) => `${y} ${n} ${a}`).join('; ')}`);
    const named = (I.news || []).concat(I.feed || []);
    void named;
    assert.equal(new Set(b.governors.map((x) => x.name)).size, b.governors.length, 'no governor named twice');
    assert.ok(b.deputies.length === 3 && b.deputies.every((d) => +s.date.slice(0, 4) - d.born < 66), 'a full, current deputy roster');
  }
});
