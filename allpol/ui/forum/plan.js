// The week's hours as the player sees them (owner rule 30: the game books NO hours for the player). The engine
// opens each week empty and keeps a preset as the aide's suggestion (player.hours.suggested), which one click puts
// on the desk; a Standing Plan the player set carries over as theirs. Saves made before the engine did this opened
// with the plan already booked: the client takes that plan off the desk once and keeps it as the suggestion.
import { g, st, touch } from '../core.js';
import { ui } from './store.js';

const sum = (plan) => (plan || []).reduce((n, a) => n + (Number(a.hours) || 0), 0);
const r1 = (x) => Math.round(x * 10) / 10;
/** Hours still free this week: the free hours less the plan, conversations and cards. */
export function hoursLeft(d = g().view('desk')) {
  const s = st();
  return Math.max(0, r1((d.hours.free || 0) - sum(d.hours.plan) - (s.player.hours.talkHours || 0) - (s.player.hours.cardHours || 0)));
}
export function planState() { const u = ui(); return u.plan || null; }

/**
 * Called before every in-game render. On a new open week: remember the engine's plan as the aide's suggestion and
 * clear the desk. opts.fresh marks a brand-new game (its first week is cleared too).
 */
export function openWeek(opts = {}) {
  const game = g(), s = st();
  if (!game || !s || s.phase !== 'open' || s.ending) return false;
  const u = ui();
  if (u.plan && u.plan.week === s.week) {
    // the staff redrew the week (a nomination won mid-week, another week chosen): keep the desk's suggestion in step
    if (!u.plan.confirmed && Array.isArray(s.player.hours.suggested)) u.plan.suggestion = s.player.hours.suggested.map((a) => ({ activityId: a.activityId, hours: a.hours }));
    return false;
  }
  const plan = (s.player.hours.plan || []).map((a) => ({ activityId: a.activityId, hours: a.hours }));
  const engineSuggests = Array.isArray(s.player.hours.suggested);
  if (engineSuggests) {
    // the engine already opened the week empty (or with the player's own Standing Plan)
    u.plan = { week: s.week, suggestion: s.player.hours.suggested.map((a) => ({ activityId: a.activityId, hours: a.hours })), confirmed: plan.length > 0 };
    touch();
    return true;
  }
  if (!u.plan && !opts.fresh && s.week > 1) { u.plan = { week: s.week, suggestion: plan, confirmed: true, kept: true }; return false; }
  u.plan = { week: s.week, suggestion: plan, confirmed: false };
  if (plan.length) {
    let r = null;
    try { r = game.setPlan([]); } catch { r = { ok: false }; }
    if (r && r.ok === false) u.plan.confirmed = true; // the engine would not take an empty week: leave its plan
  }
  touch();
  return true;
}
/** The player chose: mark the week's plan as theirs (any edit, preset or "use the suggestion"). */
export function confirmPlan() { const u = ui(); if (u.plan) u.plan.confirmed = true; }
/** Put the aide's suggestion on the desk. */
export function takeSuggestion() {
  const p = planState();
  if (!p?.suggestion?.length) return { ok: false, errors: ['Your aide has no suggestion this week.'] };
  // only what the proposal lists: the week's invitations are the player's own to answer, so they are left unanswered
  const hours = st().player.hours, asked = hours.suggestedBlocks;
  let r;
  try { hours.suggestedBlocks = []; r = g().useSuggestion(); } finally { hours.suggestedBlocks = asked; }
  if (r.ok !== false) confirmPlan();
  touch();
  return r;
}
export const suggestionHours = () => r1(sum(planState()?.suggestion));
