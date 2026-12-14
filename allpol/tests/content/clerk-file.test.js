// The Clerk's file is written from the position (owner feedback 7 Dec: non-MP positions are not in Parliament):
// a reporter is accredited, a senator summoned, a staffer appointed, a lobbyist keeps a client list. Plain words only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, applyArchetype } from '../../engine/api.js';
import { finalize, POSITIONS } from '../../engine/creation.js';
import { clerkFile } from '../../engine/arrival.js';

const JOBS = { media: 'money', senator: 'seventies', staffer: 'leader', organiser: 'region', lobbyist: 'energy', union: 'steel', business: 'oil', candidate: 'lost79' };
const REC = {
  mayor: [{ id: 'e1', kind: 'mayor', place: 'Brandon', prov: 'MB', from: 1974, to: null, current: true }],
  mla: [{ id: 'e1', kind: 'member', place: 'Brandon East', prov: 'MB', banner: 'PC', from: 1977, to: null, current: true }],
};

test('every position: the Clerk\'s file speaks of the position, in plain words, and only members are sworn in', async () => {
  const world = await loadWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  for (const position of Object.keys(POSITIONS)) {
    const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : { position, ridingId: null, ridingDeferred: true, ...(position === 'media' ? { outlet: 'O-globe' } : {}), ...(position === 'senator' ? { division: 'MB' } : {}) };
    const s = finalize(world, { ...base, ...extra, life: { homeProv: 'MB', hometown: 'Brandon', job: JOBS[position] || null, seed: 2 }, fromLife: true, record: REC[position] || [] }, 3);
    assert.equal(s.arrivals?.length, 1, `${position}: the arrival is filed at creation`);
    const f = clerkFile(s.arrivals[0].snap);
    const all = [f.oathTitle, f.oathLine, f.firstDay, f.fileTitle, ...f.fileLines].join('\n');
    if (position !== 'mp') assert.doesNotMatch(all, /Member of Parliament/, `${position}: no "Member of Parliament" in a non-MP file:\n${all}`);
    assert.doesNotMatch(all, /—/, `${position}: no placeholder dashes:\n${all}`);
    assert.doesNotMatch(all, /\((mp|mla|mayor|media|senator|staffer|organiser|lobbyist|union|business|candidate)\)|\b[a-z]+_[a-z_]+\b/, `${position}: no raw ids:\n${all}`);
    assert.doesNotMatch(all, /undefined|null|NaN/, `${position}: nothing unfilled:\n${all}`);
    assert.equal(/^Sworn in/.test(f.oathTitle), ['mp', 'senator'].includes(position), `${position}: ${f.oathTitle}`);
    if (!['mp', 'senator'].includes(position)) assert.match(f.oathTitle, /^Starts work: /);
    if (position === 'media') { assert.match(all, /accredited/i); assert.match(all, /The Globe and Mail|Globe/); assert.doesNotMatch(all, /Progressive Conservative|Liberal|New Democrat/, 'a reporter\'s file never shows a party'); }
    if (position === 'senator') assert.match(all, /Senate for Manitoba/);
    if (position === 'lobbyist') assert.match(f.fileTitle, /^Client list/);
    if (position === 'mayor') assert.match(all, /mayor of Brandon/i);
    if (position === 'mla') assert.match(all, /Legislature|legislature/);
    if (position === 'staffer') assert.match(f.fileTitle, /^Staff appointment/);
  }
});
