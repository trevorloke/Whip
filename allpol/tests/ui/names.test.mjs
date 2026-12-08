// Canadian names for the forums and the parts of the game (owner feedback 7 Dec): every board carries an Ottawa name
// and a plain label; names follow the player's party; ids and routes do not change; search finds a board by its
// Canadian name, its plain label and what it used to be called. No browser: the boards are functions of the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, boardName, boardDesc, boardPlain, boardWords, indexView, districtName } from '../../ui/forum/boards.js';
import { PLACES, PLAIN_WORDS, placeTable } from '../../ui/forum/names.js';

let world;
async function start(extra = {}) {
  world ||= await loadWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...extra }, { seed: 5, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true; S.game = g; S.world = world; touch();
  return g;
}
const find = (q) => Object.keys(BOARDS).filter((id) => boardWords(id).includes(q.toLowerCase()));

test('every board has a Canadian name and a plain label that says what it is', async () => {
  await start();
  for (const id of Object.keys(BOARDS)) {
    assert.ok(boardName(id) && boardName(id) !== id, `${id} has a name`);
    assert.ok(boardPlain(id) || id === 'riding' || id === 'regional_caucus' || id === 'corner' || /^conv/.test(id) || !PLACES[id], `${id} has a plain label`);
    if (PLACES[id]) { assert.ok(boardDesc(id).toLowerCase().startsWith(boardPlain(id).toLowerCase().slice(0, 12)), `${id}: the plain label leads the description`); assert.ok(boardPlain(id).length >= 10); }
  }
  for (const [id, name] of [['commons', 'The Commons Chamber'], ['senate', 'The Red Chamber'], ['pmo', 'The Langevin Block'], ['gossip', 'The Hot Room'], ['bills', 'The Order Paper'], ['division', 'The Division Bells'], ['whip', 'The Whip\'s Office'], ['hansard', 'Hansard'], ['venues', 'The Château Laurier and the Rideau Club'], ['party_forum', 'The riding association hall'], ['bank', 'The Bank of Canada'], ['airport', 'Uplands'], ['rideau', 'Rideau Hall']]) assert.equal(boardName(id), name);
  assert.match(boardDesc('gossip'), /^The Press Gallery newsroom/);
  assert.match(boardDesc('senate'), /^The Senate/);
  assert.equal(placeTable().length, Object.keys(PLACES).length);
});

test('names follow the player\'s party, and the index is headed by Ottawa places', async () => {
  await start();
  assert.equal(boardName('hq'), '178 Queen Street'); assert.equal(boardName('caucus'), 'The Tory caucus room');
  assert.match(boardDesc('hq'), /^Progressive Conservative headquarters/);
  const titles = indexView().map((c) => c.title);
  for (const t of ['Centre Block', 'Parliament Hill', 'Wellington Street and Sussex Drive', 'The Hot Room and the papers', 'From sea to sea']) assert.ok(titles.includes(t), t);
  assert.ok(titles.some((t) => /^Your party: Progressive Conservative/.test(t)));
  assert.equal(districtName('media'), 'The Hot Room and the papers');
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked && r.mpNpcId);
  await start({ party: 'LIB', ridingId: lib.id });
  assert.equal(boardName('hq'), '102 Bank Street'); assert.equal(boardName('caucus'), 'The Liberal caucus room');
  await start({ party: 'NDP', position: 'organiser', ridingId: null, ridingDeferred: true });
  assert.equal(boardName('hq'), 'Woodsworth House');
});

test('search finds a board by its Canadian name, by its plain label and by what it used to be called', async () => {
  await start();
  for (const [q, id] of [['hot room', 'gossip'], ['gallery gossip', 'gossip'], ['press gallery newsroom', 'gossip'], ['red chamber', 'senate'], ['the senate', 'senate'], ['langevin', 'pmo'], ['prime minister\'s office', 'pmo'], ['order paper', 'bills'], ['third reading', 'bills'], ['division bells', 'division'], ['yeas and nays', 'division'], ['party headquarters', 'hq'], ['queen street', 'hq'], ['private messages', 'pm'], ['message centre', 'pm'], ['foreign affairs', 'foreign'], ['pearson building', 'foreign'], ['press releases', 'releases'], ['interest rates', 'bank'], ['airport', 'airport'], ['uplands', 'airport'], ['governor general', 'rideau'], ['venues', 'venues'], ['rideau club', 'venues'], ['house of commons', 'commons']]) assert.ok(find(q).includes(id), `"${q}" finds ${id} (found ${find(q).join(', ')})`);
  for (const id of Object.keys(PLAIN_WORDS)) assert.ok(BOARDS[id], `${id} is a board`);
});

test('ids, routes and thread prefixes are untouched: only the names changed', async () => {
  await start();
  for (const id of ['clerk', 'library', 'archives', 'commons', 'business', 'qp', 'so43', 'bills', 'committees', 'division', 'senate', 'hansard', 'caucus', 'regional_caucus', 'caucus_committees', 'whip', 'pmo', 'hq', 'party_forum', 'cabinet', 'department', 'ministries', 'treasury', 'newsstand', 'editorials', 'releases', 'scrums', 'columns', 'letters', 'broadcast', 'gossip', 'bookshop', 'riding', 'provinces', 'cities', 'byelections', 'lobbies', 'foreign', 'pm', 'groups', 'venues', 'gm_ask', 'gm_suggest']) assert.ok(BOARDS[id], `${id} is still a board`);
});
