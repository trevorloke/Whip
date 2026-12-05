// The news desk (engine/newsdesk.js + press.js): the government's fall leads everything, in each paper's own voice;
// leads do not repeat across weeks; the desk's QP minister answers in the first person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { voiceOf, storyTier, anchorCopy, anchorHeadlines } from '../../engine/newsdesk.js';
import { createMockGM } from '../../engine/gm.js';
import { getWorld } from './_helpers.js';

async function toFall(seed) {
  const g = await game({ seed });
  const leads = [];
  while (!g.state.ending) {
    g.useSuggestion();
    await g.endWeek();
    const f = g.state.press.feed[g.week];
    leads.push(...f.pages.map((p) => ({ week: g.week, outlet: p.outlet.id, h: p.lead.headline })));
    if (g.state.ending || g.week >= 28) break;
    g.nextWeek();
  }
  return { g, leads };
}

test('the week the government falls: every paper, the TV and the cartoon lead with it, with the real tally', async () => {
  const { g, leads } = await toFall(11);
  const f = g.state.press.feed[28] || g.state.press.feed[g.week];
  assert.equal(f.top?.tier, 'mega', `top story ${f.top?.id}`);
  const v = (g.state.house.divisions || []).find((d) => d.confidence);
  for (const p of f.pages) {
    const all = `${p.lead.headline} ${(p.lead.body || []).join(' ')}`;
    if (p.outlet.lang === 'fr') assert.match(all, /gouvernement|Clark|renvers/i, `${p.outlet.name}: ${p.lead.headline}`);
    else assert.match(all, /fall|fell|falls|defeat|gone|government|Clark/i, `${p.outlet.name}: ${p.lead.headline}`);
  }
  const broad = f.pages.find((p) => p.outlet.kind === 'broadsheet' && p.outlet.lang !== 'fr');
  if (v) assert.match(`${broad.lead.headline} ${broad.lead.body.join(' ')}`, new RegExp(`${Math.max(v.yeas, v.nays)}`), 'the real tally');
  assert.match(f.tv.lead.text, /fall|fallen|défait|renvers|government|gouvernement/i);
  assert.ok(!/faces another test/i.test(f.tv.lead.text), 'no "faces another test" once the House has decided');
  if (f.cartoon) assert.ok(f.cartoon.caption && f.cartoon.caption.length > 3, 'the cartoon has a gag');
  // no paper (the riding weekly included) prints the same lead headline twice across the session
  const seen = new Map();
  for (const l of leads) { const k = `${l.outlet}|${l.h.toLowerCase()}`; assert.ok(!seen.has(k), `${l.outlet} repeats "${l.h}" (weeks ${seen.get(k)} and ${l.week})`); seen.set(k, l.week); }
});

test('paper voices: tabloids shout, Le Devoir writes French, a fall is a mega story', () => {
  assert.equal(voiceOf({ id: 'O-tsun', kind: 'tabloid', lang: 'en' }), 'tabloid');
  const c = anchorCopy({ id: 'S-1979-12-13-confidence-vote', anchor: true }, { yeas: 139, nays: 133, survived: false, socred: 'abstain', dissolved: true });
  if (c) {
    const t = anchorHeadlines(c, 'tabloid', 0)[0];
    assert.equal(t, t.toUpperCase(), `tabloid headline in capitals: ${t}`);
    assert.match(anchorHeadlines(c, 'fr', 0)[0] || '', /[a-zé]/i);
  }
  assert.equal(storyTier({ id: 'S-1979-12-13-confidence-vote', anchor: true, vote: { survived: false } }), 'mega');
});

test('the desk judge: notes follow the scores, and the minister answers in the first person', async () => {
  const gm = createMockGM({ world: await getWorld(), desk: true });
  const mk = (text, kind = 'judge') => ({ kind, submission: text, lang: 'en', ctx: { docKind: 'statement', brief: { wordBand: [60, 200], cap: 240, partyLine: 'Lower prices for families', issue: 'gas tax' }, weekIssues: ['gas_tax'], riding: 'Peterborough', file: 'the gas tax', minister: { id: 'npc_john_crosbie', name: 'John Crosbie' } }, record: {}, recent: {} });
  const short = await gm.call('judge', mk('Prices are high.'));
  const long = await gm.call('judge', mk(Array.from({ length: 12 }, () => 'Peterborough families deserve lower prices on the gas tax this winter.').join(' ')));
  assert.notEqual(short.result.weakest_point, long.result.weakest_point);
  assert.match(short.result.weakest_point, /words|thin/);
  const qp = await gm.call('qp_exchange', mk('Will the Minister of Finance tell Peterborough families why the gas tax goes up eighteen cents?', 'qp_exchange'));
  assert.match(qp.result.minister_reply, /^Mr\. Speaker,/);
  assert.doesNotMatch(qp.result.minister_reply, /The minister thanks|honourable member the honourable member/);
});
