// The whip's line (house.partyLine): one line per member, the same on the vote card, in the whip's notice, at the end
// of the turn and in the division itself. A government member gets the government's line, the opposition the
// inverse, each opposition party its own stance on confidence, and a member outside any caucus a free vote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { partyLine, govLineOf, division } from '../../engine/house.js';

const BROKE = /Broke the party line|against the government on confidence|against your party on confidence|Abstained on a confidence vote|Abstained against your party/;

test('partyLine: the government\'s line, the inverse for the opposition, stances on confidence, free outside caucus', async () => {
  const g = await game({ seed: 5, archetype: 'lib_montreal_notaire' });
  const s = g.state;
  const bill = { id: 'T-bill', sponsor: 'government', motion: 'Second reading of a government bill' };
  const oppDay = { id: 'T-opp', sponsor: 'opposition', motion: 'An opposition motion' };
  const conf = { id: 'T-conf', sponsor: 'opposition', confidence: true, motion: 'A motion of non-confidence' };
  assert.equal(s.government.party, 'PC');
  assert.equal(govLineOf(bill), 'yea'); assert.equal(govLineOf(oppDay), 'nay');
  assert.equal(partyLine(s, bill), 'nay', 'a Liberal votes against a government bill');
  assert.equal(partyLine(s, oppDay), 'yea', 'and for an opposition motion');
  assert.equal(partyLine(s, conf), 'yea', 'and to bring the government down');
  assert.equal(partyLine(s, bill, { party: 'PC' }), 'yea');
  assert.equal(partyLine(s, conf, { party: 'PC' }), 'nay');
  assert.equal(partyLine(s, conf, { party: 'SC' }), 'abstain', 'the Créditistes sit out a confidence vote with no Deal');
  assert.equal(partyLine(s, { ...conf, stances: { NDP: 'government' } }, { party: 'NDP' }), 'nay', 'a party that has agreed to keep the government in office votes with it');
  assert.equal(partyLine(s, { ...conf, stances: { LIB: 'abstain' } }), 'abstain', 'a party that will not face the country stays in its seats');
  assert.equal(partyLine(s, { ...bill, free: true }), 'free', 'a free vote has no line');
  // the division follows the same lines for every party
  const res = division(s, g.world, { id: 'T-bill', sponsor: 'government' }, { confidence: false, playerVote: null });
  assert.equal(res.byMp[s.player.id] === 'absent' ? 'nay' : res.byMp[s.player.id], 'nay', 'undecided, the member votes the line');
  assert.ok((res.byParty.LIB?.yea || 0) === 0 && (res.byParty.PC?.nay || 0) === 0, 'no party votes against its own line');
  // a member outside any caucus votes free
  const p = await game({ seed: 17 });
  await holdTo(p, 20);
  p.partyAct('leave', { reason: 'conscience', text: 'I was sent here by the people of Peterborough, not by a whip. On interest rates my party has stopped listening to the families at home. I remain their member and I will continue to serve every constituent.' });
  assert.equal(partyLine(p.state, bill), 'free');
  assert.equal(partyLine(p.state, conf), 'free');
});

test('an opposition member who votes the line the House screen shows, for 30 turns, is never charged with breaking it', async () => {
  const g = await game({ seed: 21, archetype: 'lib_montreal_notaire' });
  await holdTo(g, 18);
  const cast = [];
  for (let t = 0; t < 30 && !g.state.ending; t++) {
    // a member who turns up: caucus, House duty and the rest of the week's invitations accepted
    for (const f of g.view('desk').hours.fixed) g.acceptBlock(f.id);
    for (const v of [...g.state.house.pendingVotes]) {
      const shown = g.view(`vote:${v.id}`).whip.line;
      assert.ok(['yea', 'nay', 'abstain'].includes(shown), `a whipped line, not ${shown}`);
      // the vote card, the house hub and the desk agree
      assert.equal(g.view('house').votes.find((x) => x.id === v.id).line, shown);
      assert.equal(g.view('desk').briefing.houseBusiness.find((x) => x.id === v.id).line, shown);
      // the Official Opposition votes against the government's business, except a bill it supports in principle
      // (legislation.js: the Freedom of Information bill, the Fisheries Act amendments...), and for its own motions
      if (!v.confidence) assert.equal(shown, v.lines?.LIB || (v.sponsor === 'opposition' ? 'yea' : 'nay'), `${v.motion}: the opposition's line`);
      const r = g.setVote(v.id, shown);
      assert.equal(r.ok, true);
      assert.equal(r.offLine, false, 'the vote is on the line');
      cast.push({ id: v.id, line: shown });
    }
    await g.endWeek();
    if (g.state.ending) break;
    g.nextWeek();
  }
  assert.ok(cast.length >= 5, `the member voted in ${cast.length} divisions`);
  const s = g.state;
  assert.deepEqual((s.membership?.offences || []).map((o) => `${o.week}: ${o.text}`), [], 'no offence on the whip\'s file');
  const charged = Object.values(s.ledger || {}).flat().flatMap((e) => (e.reasons || []).map((r) => r.label)).filter((l) => BROKE.test(l));
  assert.deepEqual(charged, [], 'no penalty for breaking the line');
  for (const c of cast) {
    const d = s.house.divisions.find((x) => x.id === c.id);
    if (!d || d.playerVote === 'absent') continue;
    assert.equal(d.playerVote, c.line, `${d.title}: recorded as cast`);
    assert.equal(d.line, c.line, `${d.title}: the division keeps the line that was shown`);
  }
});
