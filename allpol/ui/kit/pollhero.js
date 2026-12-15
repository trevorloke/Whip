// The polls as one hero chart (Big Board item 3): the weekly polling average as art/charts.js trend(), drawn at the
// slot's real width; the last election as a dotted baseline; campaign weeks shaded; the band of error at the end;
// what moved the numbers ('Tories −1.1: prices') as numbered events with the list beneath.
import { g, st, W, art, isoOf } from '../core.js';
import { chartSlot } from './charts.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const short = (week) => { const d = new Date(`${isoOf(week, 0)}T12:00:00Z`); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };

/** The model the hero draws from: weekly series, baseline, events, campaigns, band. */
export function pollModel() {
  const b = g().view('polls');
  const pulse = g().view('pulse');
  const tr = (b.trend || []).slice(-52);
  const series = tr.map((t) => ({ label: short(t.week), week: t.week, vals: Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'week')) }));
  // the latest average closes the line
  if (b.national?.length && (!series.length || series[series.length - 1].week !== b.week)) series.push({ label: short(b.week), week: b.week, vals: Object.fromEntries(b.national.map((x) => [x.party, x.pct])) });
  const s = st();
  const lastVote = s.lastVote || Object.fromEntries(Object.entries(W()?.vote1979 || {}).map(([k, v]) => [k, Math.round(v * 1000) / 10]));
  const weeks = series.map((x) => x.week);
  const idx = (w) => { let i = weeks.findIndex((x) => x >= w); return i < 0 ? weeks.length - 1 : i; };
  const campaigns = (s.elections || []).filter((e) => e.kind === 'general' && e.week >= (weeks[0] || 0)).map((e) => [idx(e.week - 5), idx(e.week)]);
  if (s.flags?.campaign && s.campaign?.calledWeek) campaigns.push([idx(s.campaign.calledWeek), weeks.length - 1]);
  const events = (pulse.poll?.footnote || []).filter((f) => !/^Simulated polls?\b/i.test(String(f))).slice(0, 6).map((text) => ({ text: String(text), at: series.length - 1 }));
  const band = Object.fromEntries((b.national || []).filter((x) => x.band).map((x) => [x.party, x.band]));
  return { brief: b, series, baseline: { vals: lastVote, label: 'The last election' }, events, campaigns, band };
}
/** The hero chart slot (redrawn at its measured width). */
export function pollHero(id = 'polls-hero', { model = null } = {}) {
  const m = model || pollModel();
  if (!m.series.length) return '<p class="ui-dim">No polls yet.</p>';
  return chartSlot(id, (w) => art.trend({ id, series: m.series, width: w, baseline: m.baseline, events: m.events, campaigns: m.campaigns, band: m.band, caption: 'The polling average, week by week' }), { guess: 360 });
}
