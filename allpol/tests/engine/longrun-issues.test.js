// The country's files in the long run (batch 9): generated files from the economy, the regions, the party system and
// events; the conventions, the issue poll and the Court draw from them; the world's own events keep coming after 1990.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, driveWorld } from './_helpers.js';
import { liveIssues } from '../../engine/issues.js';
import { makeIssue } from '../../engine/issuegen.js';
import { issueStandings } from '../../engine/elections.js';
import { im } from '../../engine/issuemeta.js';
import { fileOf } from '../../engine/convfloor.js';

test('to 2050: fifteen files or more in every decade, no duplicate resolutions, world events every year', async () => {
  const g = await game({ seed: 5 });
  const s = g.state, w = g.world;
  const dec = {}; let minLive = 99;
  const polled = new Set();
  await driveWorld(g, 71, (y) => {
    const L = liveIssues(s, w);
    minLive = Math.min(minLive, L.length);
    const d = Math.floor(y / 10) * 10;
    for (const i of L) (dec[d] ||= new Set()).add(i.id);
    for (const x of issueStandings(s, w)) for (const id of x.ids) polled.add(id);
  });
  for (const d of [1980, 1990, 2000, 2010, 2020, 2030, 2040]) assert.ok((dec[d]?.size || 0) >= 15, `${d}s: ${dec[d]?.size} files`);
  assert.ok(minLive >= 8, `never fewer than eight live files (${minLive})`);
  const gen = s.issuesGen.list;
  assert.ok(gen.length >= 8 && gen.every((i) => i.generated && i.poles?.a && i.poles?.b), 'generated files carry two poles');
  // a generated file is a function of its id, and every desk can look it up
  const i0 = gen[0];
  assert.deepEqual({ ...makeIssue(i0.id), live: null, until: null }, { ...i0, live: null, until: null });
  assert.equal(w.issueById[i0.id]?.title, i0.title);
  assert.equal(im(i0.id)?.title, i0.title);
  assert.ok(fileOf(i0.id)?.a, 'the convention floor has the file');
  // the issue poll and the conventions draw from generated files
  assert.ok([...polled].some((id) => id.startsWith('g-')), 'the issue poll names generated files');
  const convs = s.conventions.list;
  assert.ok(convs.some((c) => (c.resolutions || []).some((x) => String(x.key).startsWith('g-'))), 'a convention debates a generated file');
  for (const c of convs) {
    const seen = new Set();
    for (const x of (c.resolutions || []).filter((y) => y.status !== 'merged')) { const k = `${x.key}|${x.stance}|${x.kind}`; assert.ok(!seen.has(k), `${c.id}: ${x.key} twice at stance ${x.stance}`); seen.add(k); }
  }
  // the Court hears generated files too
  const { inst } = await import('../../engine/instcore.js');
  assert.ok((inst(s).court.docket || []).some((k) => String(k.issueId).startsWith('g-')), 'the Court hears a generated file');
});
const require0 = (wk) => 1979 + Math.floor((wk + 22) / 52.18);

test('after 1990: provincial elections with results and events abroad, every year', async () => {
  const g = await game({ seed: 8 });
  const s = g.state;
  await driveWorld(g, 40);
  const ev = s.issuesGen.events;
  const yrs = new Set(s.log.filter((x) => x.type === 'world_event' && String(x.ref).startsWith('gen-')).map((x) => x.week).map(require0));
  for (let y = 1992; y <= 2018; y++) assert.ok(yrs.has(y), `world events in ${y}`);
  const prov = ev.filter((e) => e.kind === 'provincial');
  assert.ok(prov.length >= 8, `${prov.length} provincial elections in the last record`);
  assert.match(prov[0].text, /votes: the .* (take power|are returned) with \d+ of \d+ seats/);
  for (const p of Object.values(s.issuesGen.prov)) assert.ok(p.history.length >= 1 && p.premier, 'every province has held an election and has a premier');
});
