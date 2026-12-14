// A worker for confidence.test.js: one seed held for `years` years (MockGM, no writing). Reports each government's
// span from the election (or the Governor General's invitation) that made it to the dissolution that ended it, the
// longest stretch between general elections, and the confidence votes it met.
import { workerData, parentPort } from 'node:worker_threads';
import { game } from './_helpers.js';

const { seed, years } = workerData;
const g = await game({ seed });
const spans = [], elections = [];
let start = { week: -2, minority: true, party: 'PC' }, lastEl = -2, gap = 0;
while (g.week < years * 52 && !g.state.ending) {
  const wk = g.week, logN = g.state.log.length;
  await g.holdWeek();
  const s = g.state;
  for (const e of s.log.slice(logN)) {
    if (e.type === 'election_called' && start) { spans.push({ ...start, end: e.week, cause: e.cause }); start = null; }
    if (e.type === 'invitation') { if (start) spans.push({ ...start, end: e.week, cause: 'invitation' }); start = { week: e.week, minority: true, party: e.party, invited: true }; }
  }
  if (s.lastElectionWeek === wk) { elections.push(wk); gap = Math.max(gap, wk - lastEl); lastEl = wk; start = { week: wk, minority: !!s.government.minority, party: s.government.party }; }
  if (s.ending) break;
  g.nextWeek();
}
gap = Math.max(gap, g.week - lastEl);
const kinds = {};
for (const e of g.state.log) if (e.type === 'confidence_scheduled') kinds[e.kind] = (kinds[e.kind] || 0) + 1;
parentPort.postMessage({ seed, spans, elections, gap, end: g.week, kinds, accords: g.state.log.filter((e) => e.type === 'accord_signed').length, ending: !!g.state.ending });
