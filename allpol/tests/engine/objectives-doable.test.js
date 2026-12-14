// Careers batch 6, item 5: every objective a position is issued is one it can do. Each issued item is checked
// against what the game offers that position (the activities it may book, the documents its Office page offers, its
// own work, its public appearances), and a council's and an editor's sets are then met by doing the work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition } from './_helpers.js';   // first: the engine loads through api.js (creation.js first trips an import cycle)
import { POSITIONS } from '../../engine/creation.js';
import { OBJECTIVES, objectiveQuarter } from '../../engine/careers.js';
import { availableActivities } from '../../engine/activities.js';
import { isSitting } from '../../engine/time.js';
import { hasColumn } from '../../engine/ladders.js';

// what each position's Office page offers to write (ui/screens/office.js writeLinks), independent of the engine's list
const WRITES = (pos, s) => (pos === 'media' ? ['news_story', ...(hasColumn(s) ? ['column'] : [])]
  : ['press_release', 'pitch_letter', 'statement', ...(pos === 'mp' ? ['so43', 'qp_question', 'caucus_speech', 'caucus_submission'] : ['op_ed']), ...(pos === 'senator' ? ['caucus_speech', 'caucus_submission'] : [])]);
const PARTY = ['tour', 'appear2', 'release'];

function checkSet(g, pos, set, label) {
  const s = g.state, w = g.world;
  const Q = { from: set.fromWeek, to: set.toWeek };
  let sitting = 0; for (let k = Q.from; k <= Q.to; k++) if (isSitting(w, k)) sitting++;
  const acts = availableActivities(s, w);
  const office = g.office();
  for (const it of set.items) {
    const def = (OBJECTIVES[set.patron] || []).find((o) => o.id === it.key) || { test: PARTY.includes(it.key) ? { tour: 'hours', appear2: 'appear', release: 'docs' }[it.key] : '?', acts: ['regional_tour'], kinds: ['press_release', 'statement'] };
    const where = `${label}: ${set.patron}/${it.key} (${def.test})`;
    switch (def.test) {
      case 'hours': assert.ok(def.acts.some((a) => { const x = acts.find((y) => y.id === a); return x && (x.available || (x.why === 'the House is not sitting' && sitting >= 3) || (x.why === 'no committee seat yet' && pos === 'mp')); }), `${where}: an activity the position may book`); break;
      case 'docs': assert.ok(def.kinds.some((k) => WRITES(pos, s).includes(k)), `${where}: a document the Office page offers`); break;
      case 'work': assert.ok(def.ids.some((id) => office.work.some((x) => x.id === id && x.available !== false)), `${where}: the position's own work`); break;
      case 'kind': assert.ok(office.press, `${where}: the press desk`); assert.ok(def.kinds.every((k) => k === 'cover' ? office.press.events.length : office.press.sources.length), `${where}: events and sources`); break;
      case 'appear': assert.ok(office.appearances.length, `${where}: public appearances`); break;
      case 'clients_signed': assert.ok(office.work.some((x) => x.id === 'lob_client'), where); break;
      case 'raised': case 'members': case 'exec': assert.ok(s.player.ridingId && !s.player.ridingDeferred, `${where}: a riding`); break;
      case 'caucus_all': case 'confidence_all': case 'casework_lt': assert.equal(pos, 'mp', where); break;
      case 'off_line_zero': assert.ok(['mp', 'senator'].includes(pos), `${where}: someone who votes`); break;
      case 'local_at_least': case 'local_gain': assert.ok(s.player.ridingId, where); break;
      case 'patron_at_least': case 'donors_kept': break;
      default: assert.fail(`${where}: an unknown test`);
    }
  }
}

test('every objective issued to every position is one it can do', async () => {
  for (const pos of Object.keys(POSITIONS)) {
    const g = await asPosition(pos, 9);
    let seen = 0;
    // two quarters and the start of a third; each set is checked in the week it is issued
    while (g.week < 34) {
      const fresh = g.state.player.objectives.filter((o) => o.fromWeek === objectiveQuarter(g.week).from && !o.checked);
      for (const set of fresh) { checkSet(g, pos, set, `${pos} wk ${g.week}`); set.checked = true; seen++; }
      await g.endWeek(); g.nextWeek();
    }
    assert.ok(seen >= 2, `${pos}: objectives were issued (${seen})`);
    const own = { media: 'editor', staffer: 'principal', organiser: 'director', mla: 'legislature', mayor: 'council', lobbyist: 'clients', union: 'members', business: 'board' }[pos];
    if (own) assert.ok(g.state.player.objectives.some((o) => o.patron === own), `${pos}: the position's own patron sets objectives`);
  }
});

test('a mayor meets the council\'s objectives by doing a mayor\'s work', async () => {
  const g = await asPosition('mayor', 4);
  while (g.week < 18) { await g.endWeek(); g.nextWeek(); }
  const set = () => g.state.player.objectives.find((o) => o.patron === 'council' && o.quarter === '1979Q4');
  assert.ok(set(), 'council objectives for the quarter');
  for (let k = 0; k < 8 && set().status === 'open'; k++) {
    for (const id of ['mayor_council', 'mayor_ottawa', 'mayor_ribbon']) { const r = g.doWork(id); assert.ok(r.ok || /once a week|free hours/i.test(r.error), r.error); }
    await g.endWeek(); g.nextWeek();
  }
  assert.equal(set().status, 'done', JSON.stringify(set().items));
  assert.ok(g.state.player.patrons.council > 50, 'the council noticed');
});
