// Every party by its name (batch 5): partyName reads state.parties, so a party that emerges in play is named in
// election reports and the art draws it a badge of its own in every variant. Never "undefined".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { foundParty, partyName, partyWord } from '../../engine/parties.js';
import { emblem, registerParty, partyChip } from '../../art/index.js';

test('partyName names the four, Other and an emerged party in every form', async () => {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 2, gmMode: 'desk', store: memoryStore() });
  g.noAutosave = true;
  const s = g.state;
  assert.equal(partyName(s, 'LIB', 'plural'), 'Liberals');
  assert.equal(partyName(s, 'PC', 'short'), 'PC');
  assert.equal(partyName(s, 'NDP'), 'New Democratic');
  foundParty(s, world, 'western_protest', { cause: 'test' });
  const k = Object.keys(s.parties).find((x) => s.parties[x].emergent);
  assert.equal(k, 'WEST');
  for (const form of ['long', 'short', 'plural']) {
    const n = partyName(s, k, form);
    assert.ok(n && !/undefined|^WEST$/.test(n), `${form}: ${n}`);
  }
  assert.equal(partyName(s, k), 'Western Reform Movement');
  assert.equal(partyName(s, k, 'short'), 'Western Reform');
  assert.equal(partyName(s, undefined), 'Other');
  // before "candidate", and in brackets after a name on a ballot
  assert.deepEqual(['PC', 'LIB', 'NDP', 'SC', 'OTH', 'WEST'].map((x) => partyWord(s, x)), ['Conservative', 'Liberal', 'New Democrat', 'Social Credit', 'Independent', 'Western Reform']);
});

test('an emerged party gets a badge of its own in every emblem variant', () => {
  registerParty('WEST', { name: 'Western Reform Movement', short: 'Western Reform', colour: '#008b8b' });
  const b = emblem('WEST', { size: 40 });
  assert.match(b, /ap-emblem--new/);
  assert.match(b, /data-motif="peaks"/);
  assert.match(b, /#008b8b/i);
  assert.match(b, />WESTERN REFORM</);
  assert.ok((b.match(/<text/g) || []).length === 1, 'the name on one ribbon, not letters round a rim');
  for (const variant of ['flat', 'rosette', 'mono']) { const v = emblem('WEST', { variant }); assert.ok(v.startsWith('<svg') && !/undefined|NaN/.test(v), variant); }
  assert.match(partyChip('WEST'), /Western Reform/);
  // the four of 1979 keep their own logos and cannot be overwritten
  assert.equal(registerParty('PC', { name: 'X', colour: '#000000' }).name, 'Progressive Conservative');
});
