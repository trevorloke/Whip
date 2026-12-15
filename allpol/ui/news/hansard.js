// The week's Official Report (batch 5, item 6): Hansard as printed, never a single empty sentence. The engine records
// the player's own words in the House (Feed.hansard, with the minister's reply); the recorded divisions of the turn
// come from the House; when the House did not sit, the report is the notice of adjournment and the Order Paper as it
// stands. Presentation only: every name, count and date comes from the engine or the calendar.
import { st, g, W, isoOf } from '../core.js';
import { sitsIn, dayLabel } from '../bridge.js';

const SPEAKER = { title: 'Mr. Speaker', kind: 'officer' };
const proc = (text) => ({ kind: 'proceeding', text });
const head = (text) => ({ kind: 'heading', text });
const STAGE = { second: 'second reading', third: 'third reading', report: 'report stage', first: 'first reading', committee: 'committee', confidence: 'the motion of confidence' };

/** The first week from n on that the House sits (up to a year ahead), or null. */
function nextSitting(n) {
  const s = st();
  for (let w = n; w < n + 52; w++) if (sitsIn(s, W(), w)) return w;
  return null;
}

/**
 * weekReport(week) -> { entries, date, title, sitting, column } for art.hansard. Entries in the order of the day:
 * Statements by Members, Oral Questions (each question with the minister's reply), Government Orders, then the
 * recorded divisions of the turn. With none of these the report is the adjournment and the Order Paper.
 */
export function weekReport(week) {
  const s = st();
  const weeks = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => a - b);
  const prev = weeks.filter((w) => w < week).pop() ?? week - (s.settings?.turnWeeks ?? 2);
  const f = s.press.feed?.[week] || {};
  const meId = s.player?.id;
  const mine = (f.hansard || []).map((e) => ({ ...e, mine: true }));
  const house = (() => { try { return g().view('house'); } catch { return {}; } })();
  const divs = (house.divisions || []).filter((d) => d.week > prev && d.week <= week);
  const entries = [];
  const by = (k) => mine.filter((e) => (k === 'speech' ? !['qp', 'so43'].includes(e.kind) : e.kind === k));
  const firstDate = mine[0]?.date || null;
  if (mine.length || divs.length) {
    entries.push(proc('The House met at 2 p.m.'), head('Prayers'));
    if (by('so43').length) entries.push(head('Statements by Members'), ...by('so43'));
    if (by('qp').length) {
      entries.push(head('Oral Questions'));
      for (const e of by('qp')) { entries.push(e); if (e.reply?.text) entries.push({ kind: 'qp', speaker: e.reply.speaker, text: e.reply.text, date: e.date }); }
    }
    if (by('speech').length) entries.push(head('Government Orders'), ...by('speech'));
    for (const d of divs) {
      entries.push(head(d.confidence ? 'Recorded Division: Confidence' : 'Recorded Division'));
      entries.push(proc(`The House divided on ${d.bill && d.stage ? `the motion for ${STAGE[d.stage] || d.stage} of ${d.motion}` : `the motion: ${d.motion}`}, which was ${d.carried ? 'agreed to' : 'negatived'} on the following division:`));
      entries.push({ kind: 'division', yeas: d.yeas, nays: d.nays, text: `Yeas, ${d.yeas}; Nays, ${d.nays}.`, mine: !!d.playerVote, vote: d.playerVote || null });
      entries.push({ kind: 'speech', speaker: SPEAKER, text: `I declare the motion ${d.carried ? 'carried' : 'lost'}.` });
    }
    entries.push(proc('At 6 p.m. the House adjourned, the motion being deemed to have been made pursuant to Standing Order 40.'));
    return { entries, date: firstDate || isoFor(week, 1), title: null, sitting: true, column: 1001 + (week % 40) * 24, meId };
  }
  // the House did not sit: the notice of adjournment and the business that stands on the Order Paper
  const n = nextSitting(week + 1);
  entries.push(head('Adjournment'));
  entries.push(proc(n ? `The House stands adjourned until ${dayLabel(n, 0, { year: true })}, at 2 p.m.` : 'The House stands adjourned to the call of the Speaker.'));
  entries.push({ kind: 'speech', speaker: SPEAKER, text: 'Order. The House is not sitting this week. Members will find the business that stands in their names on the Order Paper.' });
  const bills = (house.bills?.active || []).slice(0, 6);
  entries.push(head('The Order Paper'));
  if (bills.length) for (const b of bills) entries.push(proc(`${b.no ? `Bill C-${b.no}` : 'A bill'}, ${b.title}${b.atWords ? `: ${b.atWords}` : ''}${b.minister?.name ? ` (${b.minister.name})` : ''}.`));
  else entries.push(proc('No government bill stands on the Order Paper. Notices of motion will be received on the first sitting day.'));
  const last = (house.divisions || []).slice(-1)[0];
  if (last) {
    entries.push(head('The last recorded division'));
    entries.push(proc(`${last.motion}: ${last.carried ? 'agreed to' : 'negatived'}.`));
    entries.push({ kind: 'division', yeas: last.yeas, nays: last.nays, text: `Yeas, ${last.yeas}; Nays, ${last.nays}.`, mine: !!last.playerVote, vote: last.playerVote || null });
  }
  return { entries, date: isoFor(week, 0), title: 'The House not sitting', sitting: false, column: 1001 + (week % 40) * 24, meId };
}
function isoFor(week, day) { try { return isoOf(week, day); } catch { return null; } }
