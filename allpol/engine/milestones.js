// Cosmetic milestones (ARCH §3 milestones.js, D31): checks the data/milestones.json tests after each judged document
// and at each wrap; records {id, week}; never moves a meter and is never an Accomplishment (§4.6).
import { MILESTONE_MAX_PER_WEEK } from './rules/balance.js';
import { regardView } from './npc.js';

const BAND_RANK = { backfire: 0, flop: 1, desk: 2, muddle: 2, success: 3, triumph: 4 };

/** Test functions by test id. Each returns true when the milestone is earned. */
export const TESTS = {
  doc_judged: (s, w, t) => Object.values(s.player.docs).some((d) => d.result && !d.result.desk && (!t.kind || d.kind === t.kind)),
  maiden_speech: (s) => !!s.player.maiden.speech,
  maiden_question: (s) => !!s.player.maiden.question,
  pickup: (s, w, t) => (t.channel ? (s.log || []).some((l) => l.type === 'pickup' && (l.channel === t.channel || (t.channel === 'wire' && l.channel === 'national'))) : s.stats.pickups > 0),
  front_page: (s) => s.stats.frontPages > 0,
  band_at_least: (s, w, t) => Object.values(s.player.docs).filter((d) => d.result && !d.result.desk && (BAND_RANK[d.result.band] ?? 0) >= (BAND_RANK[t.band] ?? 9)).length >= (t.n || 1),
  clip_worthy: (s) => Object.values(s.player.docs).some((d) => d.qp?.clip_worthy),
  casework_cleared: (s, w, t) => s.stats.casesCleared >= (t.n || 50),
  promises_kept: (s, w, t) => s.stats.promisesKept >= (t.n || 3),
  regard_label: (s, w, t) => Object.keys(s.npcs).some((id) => s.npcs[id]?.rel?.memory?.length && regardView(s, w, id).label === t.label),
  scrum_survived: (s) => Object.values(s.threads).some((t) => t.channel === 'scrum' && t.exchanges.filter((e) => e.mood).length >= 3 && !t.exchanges.some((e) => e.mood === 'hostile')),
  speaker_intervention: (s) => Object.values(s.player.docs).some((d) => d.qp && d.qp.speaker_intervention !== 'none'),
  votes_attended_all: (s, w, t) => (s.player.votes.attended || 0) >= (t.n || 1) && (s.player.votes.missed || 0) === 0 && s.house.divisions.some((d) => d.confidence),
  french_doc: (s) => Object.values(s.player.docs).some((d) => d.lang === 'fr' && d.result && d.result.band !== 'backfire'),
  objective_set_done: (s) => (s.player.objectiveSetsDone || 0) > 0,
  post_won: (s, w, t) => s.player.posts.some((p) => (p.tier ?? 0) >= (t.tier ?? 0.5)),
  week_reached: (s, w, t) => s.week >= (t.n || 1),
  arc_done: (s, w, t) => Object.values(s.arcs).some((a) => a.status === 'done' && (!t?.arc || String(a.templateId || a.id || '').startsWith(t.arc)) && (!t?.match || new RegExp(t.match, 'i').test(`${a.title || ''} ${a.project || ''} ${a.what || ''}`))),
  deal_struck: (s) => s.stats.deals > 0,
  thread_count: (s, w, t) => s.stats.threadsOpened >= (t.n || 10),
};

/**
 * Check milestones (trigger: 'doc' | 'wrap' | 'any'). Returns the newly earned [{id, title, text, icon, tier, week, hidden}].
 * At most MILESTONE_MAX_PER_WEEK a week; the rest wait for the next check.
 */
export function checkMilestones(state, world, trigger = 'wrap') {
  const have = new Set(state.milestones.map((m) => m.id));
  const thisWeek = state.milestones.filter((m) => m.week === state.week).length;
  const out = [];
  for (const m of world.milestones || []) {
    if (have.has(m.id)) continue;
    if (thisWeek + out.length >= MILESTONE_MAX_PER_WEEK) break;
    const f = TESTS[m.test?.id];
    if (!f) continue;
    let ok = false;
    try { ok = !!f(state, world, m.test || {}); } catch { ok = false; }
    if (!ok) continue;
    const rec = { id: m.id, week: state.week, trigger };
    state.milestones.push(rec);
    out.push({ id: m.id, title: m.title, text: m.text, icon: m.icon, tier: m.tier, week: state.week, hidden: !!m.hidden });
  }
  return out;
}
