// The opportunity deck (DESIGN §2.5; ARCH §3 deck.js): draw 3 a week into a hand of 5; unplayed cards expire after
// 4 weeks unless urgent. Weighted by role, riding and season. No temptation cards in M1a (the kind exists).
import { DECK } from './rules/balance.js';
import { rngFor } from './rng.js';
import { applyDelta } from './effects.js';
import { isSitting } from './time.js';
import { queueRegard } from './npc.js';
import { hasRiding, homeBase } from './home.js';

// A card is somebody's business: casework and local invitations need a riding and a member's office, committee and
// whip cards need a seat, and nobody tips off a reporter about their own trade.
const NPC_ASK = { card_colleague_shift: 'mp', card_whip_pairing: 'mp', card_president_fundraiser: 'home', card_minister_favour: 'gov', card_union_local: 'mphome', card_mayor_grant: 'mphome', card_lobbyist_lunch: 'notlobby', card_rival_friendly: 'mp' };
function fitsPosition(state, c) {
  const p = state.player, pos = p.position || 'mp', mp = pos === 'mp', home = hasRiding(p) && pos !== 'media';
  if (c.kind === 'constituency') return mp && home;
  if (c.kind === 'committee') return mp;
  if (c.kind === 'invitation') return home && ['mp', 'candidate', 'mla', 'mayor', 'senator'].includes(pos);
  if (c.kind === 'invitation_abroad') return mp || pos === 'senator';
  if (c.kind === 'tip') return pos !== 'media' && (home || !['card_editor_lunch', 'card_open_line'].includes(c.id));
  if (c.kind === 'npc_ask') {
    const need = NPC_ASK[c.id];
    if (need === 'mp') return mp;
    if (need === 'home') return home && (mp || pos === 'candidate');
    if (need === 'gov') return mp && p.party === (state.government?.party || 'PC');
    if (need === 'mphome') return mp && home;
    if (need === 'notlobby') return !['lobbyist', 'media'].includes(pos);
    return pos !== 'media';
  }
  return true;
}
function eligible(state, world, c) {
  if (c.kind === 'temptation') return false;                      // M1a
  const e = c.eligibility || {};
  // the riding's setting, or (with no riding) nothing: a card that needs a rural or urban riding waits for one
  const r = hasRiding(state.player) ? world.ridingById[state.player.ridingId] : null;
  if (e.settings && !(r && e.settings.includes(r.setting))) return false;
  if (e.regions && !e.regions.includes(homeBase(state, world).region)) return false;
  if (e.sitting != null && e.sitting !== isSitting(world, state.week)) return false;
  if (e.minWeek && state.week < e.minWeek) return false;
  if (e.maxWeek && state.week > e.maxWeek) return false;
  if (e.party && e.party !== state.player.party) return false;
  if (e.months && !e.months.includes(String(state.date || '').slice(5, 7))) return false;
  if (e.weeks && (state.week < e.weeks[0] || state.week > e.weeks[1])) return false;
  if (e.minProfile && (state.player.meters?.profile || 0) < e.minProfile) return false;
  return fitsPosition(state, c);
}

/** Expire old cards and draw up to 3 new ones (hand ≤ 5). Returns the drawn cards. */
export function drawCards(state, world) {
  state.hand = state.hand.filter((h) => h.urgent || state.week - h.drawnWeek < DECK.expireWeeks);
  // a card that no longer fits who the player is (a seat lost, a riding given up) leaves the hand
  state.hand = state.hand.filter((h) => { const c = (world.cards || []).find((x) => x.id === h.cardId); return !c || fitsPosition(state, c); });
  const rng = rngFor(state, 'deck');
  const inHand = new Set(state.hand.map((h) => h.cardId));
  const recent = new Set((state.deck.discards || []).filter((d) => state.week - d.week < 3).map((d) => d.cardId));
  const pool = (world.cards || []).filter((c) => !inHand.has(c.id) && !recent.has(c.id) && eligible(state, world, c));
  const drawn = [];
  for (let i = 0; i < DECK.draw && state.hand.length < DECK.hold && pool.length; i++) {
    const c = rng.weighted(pool, (x) => x.weight ?? 1);
    if (!c) break;
    pool.splice(pool.indexOf(c), 1);
    const h = { cardId: c.id, drawnWeek: state.week, urgent: !!c.urgent };
    state.hand.push(h);
    drawn.push(h);
  }
  return drawn;
}

/** Play a card choice now: hours are reserved from this week's free time; effects apply through the ledger. */
export function playCard(state, world, cardId, choiceId) {
  const i = state.hand.findIndex((h) => h.cardId === cardId);
  if (i < 0) return { ok: false, error: 'That card is not in your hand.' };
  const c = world.cardById[cardId];
  const ch = c?.choices?.find((x) => x.id === choiceId);
  if (!ch) return { ok: false, error: 'Unknown choice.' };
  const p = state.player;
  if (ch.hours) {
    const free = (p.hours.free || 0) - (p.hours.plan || []).reduce((s, a) => s + a.hours, 0) - (p.hours.cardHours || 0);
    if (ch.hours > free + 1e-9) return { ok: false, error: `Needs ${ch.hours} free hours.` };
    p.hours.cardHours = (p.hours.cardHours || 0) + ch.hours;
  }
  for (const [k, v] of Object.entries(ch.effects || {})) {
    if (k === 'caseQueue') { if (v < 0) p.caseQueue.splice(0, -v); else for (let j = 0; j < v; j++) p.caseQueue.push({ id: `case_card_${state.week}_${j}`, week: state.week, kind: 'referral' }); continue; }
    if (k === 'regard' && typeof v === 'object') { for (const [who, amt] of Object.entries(v)) queueRegard(state, resolveWho(state, who), amt, c.text?.slice(0, 60) || 'a favour', { source: 'event' }); continue; }
    if (k === 'groups' && typeof v === 'object') { for (const [g, amt] of Object.entries(v)) applyDelta(state, { path: `groups.${g}`, amount: amt, reason: c.text?.slice(0, 50) || 'Card', kind: 'card' }); continue; }
    if (typeof v === 'number') applyDelta(state, { path: k, amount: v, reason: (c.title || c.text || 'Card').slice(0, 60), source: 'card', kind: 'card' });
  }
  if (ch.opens) state.queue.push({ kind: 'opens', ref: ch.opens, cardId });
  state.hand.splice(i, 1);
  state.deck.discards.push({ cardId, week: state.week, played: choiceId });
  state.log.push({ week: state.week, type: 'card', ref: cardId, choice: choiceId });
  return { ok: true };
}
const resolveWho = (state, who) => (who.startsWith('role:') ? state.player.people[who.slice(5)] || null : who);

export function discardCard(state, cardId) {
  const i = state.hand.findIndex((h) => h.cardId === cardId);
  if (i < 0) return false;
  state.hand.splice(i, 1);
  state.deck.discards.push({ cardId, week: state.week, played: null });
  return true;
}
