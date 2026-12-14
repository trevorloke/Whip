// Change careers (careers batch 6): the character is kept (their name, their record, the people they know and what
// those people think of them), and the old job remembers how they left it. A reporter who resigns loses standing
// with the old paper and with the Gallery; a staffer who walks out loses the principal; a labour leader leaves the
// members, a mayor or a provincial member gives up the office. Members of Parliament and candidates reach new places
// through the House and the ballot box, not here; the nomination itself is on the Career page (Seek the nomination).
import { POSITIONS } from './creation.js';
import { applyDelta } from './effects.js';
import { POSITION_PATRONS, patronValue, BAR_LABELS, issueObjectives } from './careers.js';
import { LADDERS, rungLabel } from './ladders.js';
import { clamp, round } from './util.js';

const pos = (state) => state.player.position || 'mp';
/** The positions a player may move to by choice (the others are elected or appointed). */
export const OPEN_CAREERS = Object.freeze(['staffer', 'organiser', 'media', 'lobbyist', 'union', 'business']);

/** What leaving the current position costs, in words and in deltas: [{path|patron|regard, amount, reason}] and lines. */
export function leavingCost(state, world) {
  const P = pos(state), p = state.player;
  const out = { lines: [], deltas: [] };
  const d = (path, amount, reason) => out.deltas.push({ path, amount, reason });
  switch (P) {
    case 'media': {
      const paper = world.outletById?.[p.outlet]?.name || 'the paper';
      out.lines.push(`${paper} will not have you back soon: your standing there falls, and the Gallery reads it as a reporter who picked a side.`);
      d('press', -10, `Resigned from ${paper}`); d('profile', -2, 'A byline nobody sees any more');
      out.oldPaper = { outlet: p.outlet, name: paper };
      break;
    }
    case 'staffer':
      out.lines.push('Your principal takes it personally: the regard you built in the office goes with the pass you hand back.');
      d('caucus', -4, 'Your principal tells the caucus you walked out'); d('leader.loyalty', -5, 'Left the party staff');
      break;
    case 'organiser':
      out.lines.push('The national director loses a field organiser in the middle of the build; the party remembers who left.');
      d('caucus', -2, 'Left the party organisation'); d('partyBase', -3, 'The field you were building goes cold');
      break;
    case 'union':
      out.lines.push('The members elected you; leaving early costs you with labour, and the executive will say so.');
      d('groups.labour', -1.5, 'Left the union before the term was up'); d('profile', -1, 'Off the picket line');
      break;
    case 'lobbyist':
      out.lines.push('Your clients go to other firms, and the retainers with them.');
      d('groups.business', -0.5, 'Clients dropped');
      break;
    case 'business':
      out.lines.push('The board finds another executive; your donors stay your friends, but not your company\'s.');
      d('groups.business', -1, 'Left the company');
      break;
    case 'mla':
      out.lines.push('You resign your seat in the legislature: a provincial by-election, and the riding asks why.');
      d('local', -4, 'Resigned from the legislature'); d('caucus', -1, 'The provincial party has a by-election to fight');
      break;
    case 'mayor':
      out.lines.push('You resign as mayor before the term is out: council picks an interim, and the ratepayers notice.');
      d('local', -5, 'Resigned from City Hall');
      break;
    case 'senator':
      out.lines.push('You leave the Senate: the appointment is not given twice, and the caucus loses a vote.');
      d('caucus', -3, 'Resigned from the Senate');
      break;
    default: break;
  }
  return out;
}

/** The Career page's choices: where the player may go, and what leaving costs. */
export function careerChoices(state, world) {
  const P = pos(state), p = state.player;
  if (P === 'mp' || P === 'candidate') return { ok: false, why: P === 'mp' ? 'A member of Parliament leaves by resigning the seat or at an election, not from here.' : 'A candidate is in the race until it ends: the nomination or the election decides.', options: [] };
  const cost = leavingCost(state, world);
  const outlets = (world.outletsRaw?.outlets || []).filter((o) => o.real && o.id !== p.outlet).map((o) => ({ id: o.id, name: o.name }));
  return {
    ok: true, from: P, fromLabel: rungLabel(state) || POSITIONS[P]?.label || P, cost: cost.lines,
    options: OPEN_CAREERS.filter((x) => x !== P).map((x) => ({ id: x, label: POSITIONS[x].label, start: LADDERS[x]?.[0]?.label || POSITIONS[x].label })),
    outlets, history: p.careerHistory || [],
    nomination: P === 'media' ? 'To run for Parliament, resign from the paper first: then Seek the nomination is open to you like anyone else.' : 'To run for Parliament, use Seek the nomination: no need to change careers first.',
  };
}

/**
 * Change careers. to: one of OPEN_CAREERS; outlet: the paper, for a move into the Gallery. The character, their
 * relationships, money and record are kept; the old position's costs land (leavingCost); the new ladder starts at
 * its first rung; the new position's patrons start from what the player already has.
 */
export function changeCareer(state, world, to, { outlet = null } = {}) {
  const ch = careerChoices(state, world);
  if (!ch.ok) return { ok: false, error: ch.why };
  if (!OPEN_CAREERS.includes(to) || to === pos(state)) return { ok: false, error: 'Choose a different line of work.' };
  if (to === 'media' && !(world.outletsRaw?.outlets || []).some((o) => o.id === outlet && o.real)) return { ok: false, error: 'Choose the paper that is hiring you.' };
  const p = state.player, from = pos(state);
  const cost = leavingCost(state, world);
  for (const x of cost.deltas) applyDelta(state, { path: x.path, amount: x.amount, reason: x.reason, kind: 'event', noCurve: true });
  // what the old job thinks of you now (kept, so that a return finds it): the patron's standing, marked down
  const own = (POSITION_PATRONS[from] || [])[0];
  const left = { week: state.week, from, to, rung: p.ladder?.rung || null };
  if (own && !['whip', 'association', 'leader'].includes(own)) left.patron = { id: own, label: BAR_LABELS[own], was: patronValue(state, own), now: round(clamp(patronValue(state, own) - 30, 0, 100), 1) };
  if (cost.oldPaper) { (p.formerOutlets ||= []).push({ outlet: cost.oldPaper.outlet, until: state.week, left: 'resigned', standing: left.patron?.now ?? 20 }); left.outlet = cost.oldPaper.outlet; }
  (p.formerPatrons ||= {});
  if (left.patron) p.formerPatrons[`${from}:${own}`] = left.patron.now;
  // the old position's own patrons go with it; the shared ones (the leader, the party, donors) stay as they are
  for (const id of POSITION_PATRONS[from] || []) if (!(POSITION_PATRONS[to] || []).includes(id) && p.patrons) delete p.patrons[id];
  if (from === 'lobbyist') for (const c of p.office?.book?.clients || []) if (c.status === 'active') { c.status = 'lost'; c.lostWeek = state.week; }
  // a former reporter's old paper, or a return to a patron once left, starts from what was remembered
  const back = (POSITION_PATRONS[to] || [])[0];
  if (back && p.formerPatrons[`${to}:${back}`] != null) (p.patrons ||= {})[back] = p.formerPatrons[`${to}:${back}`];
  if (to === 'media') {
    const old = (p.formerOutlets || []).find((x) => x.outlet === outlet);
    p.outlet = outlet;
    if (old) (p.patrons ||= {}).editor = Math.min(p.patrons?.editor ?? 50, old.standing ?? 20);
  } else if (from === 'media') p.outlet = null;
  p.position = to;
  p.positionSince = state.week;
  p.ladder = null;
  p.offers = (p.offers || []).map((o) => (o.status === 'open' ? { ...o, status: 'lapsed' } : o));
  // this quarter's objectives for the patrons the player no longer has are set aside, not failed
  for (const o of p.objectives || []) if (o.status === 'open' && !(POSITION_PATRONS[to] || []).includes(o.patron) && o.patron !== 'caucus') o.status = 'set_aside';
  issueObjectives(state, world);   // the new patrons set this quarter's work at once
  (p.careerHistory ||= []).push(left);
  state.log.push({ week: state.week, type: 'career_change', from, to });
  const toLabel = LADDERS[to]?.[0]?.label || POSITIONS[to].label;
  const paper = to === 'media' ? world.outletById?.[outlet]?.name || 'the paper' : null;
  const text = `${p.name} is ${/^[aeiou]/i.test(toLabel) ? 'an' : 'a'} ${toLabel.toLowerCase()}${paper ? ` at ${paper}` : ''} now. ${cost.lines.join(' ')}`.trim();
  state.inbox?.slips?.push({ id: `s_career_${state.week}`, from: null, week: state.week, subject: 'a new line of work', text, options: ['R-noted'], lapseWeek: state.week + 2, urgent: false, kind: 'career' });
  return { ok: true, from, to, text, cost: cost.lines };
}
