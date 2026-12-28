// Conversations (DESIGN §11A; ARCH §3 conversations.js): threads and channels, reachability, the weekly allowance,
// hours per channel, code-built menus (deals, asks, the SoCred deal), deal acceptance, the Promises ledger and the
// Unreliable tag, leak rolls and "seen together", NPC openers, lapses, close-and-summarize, and scrums.
import { isMinister } from './ministry.js';
import { CONVERSATION, SOCRED_DEAL } from './rules/balance.js';
import { LIMITS, NPC_INTENTS } from './gm-schemas.js';
import { TRUST, NPC_TRAITS, LEAK_TRAITS } from './rules/npcTraits.js';
import { rngFor } from './rng.js';
import { isSitting } from './time.js';
import { applyDelta } from './effects.js';
import { card, dyn, relOf, regard, regardView, traitsOf, queueRegard, addMemory, addPerception, noteScene, addFavour, isActive, generateNpc } from './npc.js';
import { answersToWhip } from './effects.js';
import { homeBase } from './home.js';
import { PROV_REGION } from './rules/offices.js';
import { partyOf } from './parties.js';
import { stripTags } from './lint.js';
import { clamp, wordCount, truncWords, round, lowerKeep } from './util.js';
import { objCounters } from './activities.js';
import { logLive } from './liverecord.js';
import { recordReach } from './recordplay.js';

export const CHANNELS = Object.freeze({
  phone: { label: 'Phone call', cap: 6, private: true },
  note: { label: 'Note passed in the House', cap: 2, private: true, maxWords: 40, sittingOnly: true },
  meeting: { label: 'Meeting', cap: 8, private: true, publicRoom: true },
  dinner: { label: 'Dinner at the Château', cap: 8, private: true, publicRoom: true },
  letter: { label: 'Letter or telex', cap: 2, private: true, paperTrail: true },
  scrum: { label: 'Scrum', cap: 3, private: false },
});

/** The ways the player can reach someone: a note crosses the floor only between two sitting members while the House sits. */
export function channelsFor(state, world, npcId) {
  const p = state.player;
  const bothSit = (!p.position || p.position === 'mp') && Object.values(state.ridings || {}).some((r) => r.mp === p.id) && Object.values(state.ridings || {}).some((r) => r.mp === npcId);
  return Object.keys(CHANNELS).filter((k) => k !== 'scrum' && !(CHANNELS[k].sittingOnly && !(state.house?.sitting && bothSit)));
}
// ------------------------------------------------------------------------------------------------ allowance and hours
export function allowance(state) {
  const cap = state.flags?.campaign ? CONVERSATION.campaignAllowance : CONVERSATION.allowance;
  if (state.allowance.week !== state.week) state.allowance = { week: state.week, used: 0, cap };
  return state.allowance;
}
/** Hours a channel costs: per thread opening (meeting, dinner, scrum, letter) or per exchange (phone). */
export function channelHours(channel, exchangeNo) {
  switch (channel) {
    case 'phone': return exchangeNo === 1 ? CONVERSATION.phoneMin : exchangeNo > 2 ? CONVERSATION.phonePerExchange : 0;
    case 'note': return 0;
    case 'meeting': return exchangeNo === 1 ? CONVERSATION.meetingHours : 0;
    case 'dinner': return exchangeNo === 1 ? CONVERSATION.dinnerHours : 0;
    case 'letter': return exchangeNo === 1 ? CONVERSATION.letterHours : 0;
    case 'scrum': return exchangeNo === 1 ? CONVERSATION.scrumHours : 0;
    default: return 0;
  }
}
/** Free hours left this week after the plan, cards and talk. */
export function freeHours(state) {
  const h = state.player.hours;
  return round((h.free || 0) - (h.plan || []).reduce((s, a) => s + a.hours, 0) - (h.cardHours || 0) - (h.talkHours || 0), 2);
}

// ------------------------------------------------------------------------------------------------ reachability
/** Who can the player reach without a roll (Rolodex, caucus, own people)? */
export function inRolodex(state, world, id) {
  const p = state.player;
  if (Object.values(p.people).includes(id) || Object.values(p.staff).flat().includes(id)) return true;
  if (p.rivals.includes(id)) return true;
  if (partyOf(state, world, id) === p.party && !isMinisterOrLeader(state, world, id)) return true;
  const rel = state.npcs[id]?.rel;
  return !!(rel && (rel.lastContact != null || rel.memory.length));
}
function isMinisterOrLeader(state, world, id) {
  return isMinister(state, world, id) || Object.values(state.parties || {}).some((x) => x.leaderId === id);
}
/** The reachability roll for a cold approach (§11A.1): Profile, regard and post. */
export function reachChance(state, world, id) {
  if (inRolodex(state, world, id)) return 1;
  const p = state.player;
  let c = CONVERSATION.reachBase + p.meters.profile / 200 + clamp(regard(state, world, id), -50, 50) / 200;
  if (isMinisterOrLeader(state, world, id)) c -= 0.2;
  if (id === state.government?.pm) c -= 0.3;
  const n = card(state, world, id);
  if (n?.kind === 'reporter' || n?.kind === 'media') c += 0.4;
  try { c += recordReach(state, world, id); } catch { /* no record */ }   // who takes the call of a former mayor, minister or Premier
  return clamp(c, 0.05, 0.95);
}

// ------------------------------------------------------------------------------------------------ threads
/**
 * Open a thread. Returns {threadId} or {refused, reason}. A refusal costs nothing but the attempt (once a week per NPC).
 * @param {{npcId: string, channel: string, topic?: string, opener?: object}} o
 */
export function openThread(state, world, { npcId, channel = 'phone', topic = '', opener = null, boost = 0 }) {
  const p = state.player;
  const ch = CHANNELS[channel];
  if (!ch) return { refused: true, reason: 'Unknown channel.' };
  // a member beaten at the polls is out of the House, not out of public life: they still take calls
  if (!card(state, world, npcId) || !(isActive(state, world, npcId) || state.npcs?.[npcId]?.status === 'defeated') || npcId === p.id) return { refused: true, reason: 'Nobody by that name is available.' };
  if (channel === 'note' && !isSitting(world, state.week)) return { refused: true, reason: 'Notes are passed only on sitting days.' };
  if (channel === 'note' && !Object.values(state.ridings).some((r) => r.mp === npcId)) return { refused: true, reason: 'Notes go only to members in the chamber.' };
  if (channel === 'scrum') return openScrum(state, world, { topic });
  const existing = Object.values(state.threads).find((t) => t.status === 'open' && t.npcId === npcId && t.channel === channel);
  if (existing) return { threadId: existing.id, existing: true };
  const hours = channelHours(channel, 1);
  if (hours > freeHours(state) + 1e-9) return { refused: true, reason: `Needs ${hours} free hours this week.` };
  // Anyone can be written to, invited or not (owner feedback 7 Dec); a cold approach that is not put through becomes
  // an unsolicited message: the player's words are delivered, and they may get no reply.
  const tried = (state.flags.reachTried ||= {});
  let unsolicited = false, reason = null, chance = null;
  if (!opener) {
    // `boost`: a reporter asking for an interview, a lobbyist with a client behind them (people take those calls)
    const c0 = reachChance(state, world, npcId);
    const c = c0 < 1 ? clamp(c0 + boost, 0.05, 0.97) : 1;
    if (c < 1) {
      chance = round(c, 2);
      if (tried[npcId] === state.week) { unsolicited = true; reason = 'Their office has already said no this week. You can still leave a message; they may not reply.'; }
      else { tried[npcId] = state.week; if (!rngFor(state, 'reach', npcId).chance(c)) { unsolicited = true; reason = `${card(state, world, npcId).name}'s office says they will get back to you. Leave a message; they may not reply.`; } }
    }
  }
  const id = `t_${String(state.nextThreadId++).padStart(4, '0')}`;
  const cost = channel === 'dinner' ? CONVERSATION.dinnerCost : 0;
  if (cost) p.money.personal -= cost;
  p.hours.talkHours = (p.hours.talkHours || 0) + hours;
  state.threads[id] = {
    id, channel, npcId, participants: [p.id, npcId], privacy: ch.private ? 'private' : 'public', openedBy: opener ? npcId : p.id, openedWeek: state.week,
    lastWeek: state.week, status: 'open', topic: truncWords(stripTags(topic), 12), exchanges: [], summary: null, pinned: false, warmerUsed: false,
    menusOffered: [], dealsAccepted: [], promises: [], leakRisk: leakRisk(state, world, { channel, npcId }), againstLeader: false, opener: opener?.purpose || null,
    ...(unsolicited ? { unsolicited: true } : {}),
  };
  state.stats.threadsOpened++;
  if (!unsolicited) noteScene(state, npcId);
  return unsolicited ? { threadId: id, unsolicited: true, reason, chance } : { threadId: id };
}

/** Leak risk of a thread per sitting (§11A.4): traits of fictional participants only (real people never leak). */
export function leakRisk(state, world, { channel, npcId }) {
  const n = card(state, world, npcId);
  let r = 0;
  if (!n?.real) for (const t of traitsOf(n)) if (LEAK_TRAITS.includes(t)) r = Math.max(r, NPC_TRAITS[t].leak);
  if (state.player.traits.includes('loose_lips')) r += 0.1;
  if (relOf(state, npcId).trust >= 60) r /= 2;
  if (channel === 'note') r = Math.max(r, CONVERSATION.noteNeighbour);
  return round(clamp(r, 0, 0.9), 3);
}

// ------------------------------------------------------------------------------------------------ menus (§13.3)
const GENERIC_DEALS = [
  { id: 'D-support-post', label: 'Put in a word for you with the whip for a caucus post', terms: 'They speak for you when the slate is drawn; you back them on their file in caucus.', base: 0.4, effect: { merit: 2 } },
  { id: 'D-trade-cases', label: 'Help with a stuck file in their department', terms: 'They clear two of your oldest cases; you owe them a favour.', base: 0.5, effect: { cases: -2 } },
  { id: 'D-joint-release', label: 'Put out a joint statement on a shared regional issue', terms: 'A joint release next week; both names on it.', base: 0.45, effect: { press: 1 } },
];
const GENERIC_ASKS = [
  { id: 'A-event', label: 'Appear at an event in their riding', test: { hours: ['events_circuit', 'social_circuit'], n: 3 }, dueIn: 3 },
  { id: 'A-caucus-backing', label: 'Back their point in caucus', test: { docs: ['caucus_speech', 'caucus_submission'], n: 1 }, dueIn: 2 },
  { id: 'A-attend-vote', label: 'Be in your seat for the next division', test: { attend: true }, dueIn: 2 },
];
// Who can take up what: a caucus has members of the House and of the Senate; a division and a member's cases are the House's.
const TAKEN_UP_BY = { 'D-support-post': ['mp'], 'D-trade-cases': ['mp'], 'A-caucus-backing': ['mp', 'senator'], 'A-attend-vote': ['mp'] };
/**
 * Does an item of the menu make sense between the player and this person? A point in caucus, a vote and a word with the
 * whip are matters among people of one party, and no clerk's. The menu is the same for everybody (it goes out with the
 * talk); the desk picks only what makes sense (gm.js), and the turn in review names nothing else (deeds.js).
 */
export function makesSense(state, world, npcId, item) {
  if (!TAKEN_UP_BY[item]) return true;
  return TAKEN_UP_BY[item].includes(state.player.position || 'mp') && partyOf(state, world, npcId) === state.player.party && !/clerk/.test(card(state, world, npcId)?.role || '');
}
/** Menus for an exchange: intents filtered by code; deals pre-filtered to ones the NPC's utility accepts; asks. */
export function buildMenus(state, world, thread) {
  const n = card(state, world, thread.npcId);
  const tr = traitsOf(n);
  // a reporter is offered no deals and asked for no favours: an interview is an interview
  const press = (state.player.position || 'mp') === 'media' || !!thread.interview;
  const intents = NPC_INTENTS.filter((i) => {
    if (press && (i === 'offers_deal' || i === 'wants_something')) return false;
    if (i === 'will_leak') return !n?.real && thread.channel !== 'scrum' && tr.some((t) => LEAK_TRAITS.includes(t));
    if (i === 'warmer') return !thread.warmerUsed;
    if (i === 'offers_deal' || i === 'wants_something') return thread.channel !== 'scrum';
    return true;
  });
  const deals = [];
  const asks = [];
  if (thread.channel !== 'scrum' && !press) {
    const reg = regard(state, world, thread.npcId);
    const party = partyOf(state, world, thread.npcId);
    if (party === 'SC' && state.week >= 20 && !state.house.deal.SC.closed) {
      for (const [id, t] of Object.entries(SOCRED_DEAL.terms)) if (!state.house.deal.SC.terms.includes(id)) deals.push({ id, label: t.label, terms: t.label, socred: true });
    }
    for (const d of GENERIC_DEALS) if (reg > -20 && party === state.player.party && !thread.dealsAccepted.includes(d.id)) deals.push({ id: d.id, label: d.label, terms: d.terms });
    for (const a of GENERIC_ASKS) if (!state.player.promises.some((p) => p.to === thread.npcId && p.askId === a.id && p.status === 'open')) asks.push({ id: a.id, label: a.label });
  }
  const menus = { intents, deals: deals.slice(0, 4), asks: asks.slice(0, 3) };
  thread.menusOffered = [...menus.deals.map((d) => d.id), ...menus.asks.map((a) => a.id)];
  return menus;
}

/** The deal acceptance roll (§13.3): base + regard + trust + favours; SoCred terms by their base odds. */
export function dealAcceptChance(state, world, thread, menuId) {
  const rel = relOf(state, thread.npcId);
  const t = SOCRED_DEAL.terms[menuId];
  const g = GENERIC_DEALS.find((d) => d.id === menuId);
  const base = t ? t.base : g ? g.base : CONVERSATION.dealAcceptBase;
  const c = base + clamp(regard(state, world, thread.npcId), -60, 60) / 300 + (rel.trust - 40) / 200 + 0.05 * Math.min(2, rel.owedToPlayer) - (state.player.tags.includes('unreliable') ? 0.15 : 0);
  return round(clamp(c, 0.05, 0.9), 3);
}

/**
 * Check a player message before the GM call: allowance, hours, words. Returns {ok, error?, exchangeNo, menus}.
 * Past the allowance the other side's office takes a message until next week (M1a rule).
 */
export function prepareExchange(state, world, threadId, text) {
  const t = state.threads[threadId];
  if (!t || t.status !== 'open') return { ok: false, error: 'That conversation is closed.' };
  const a = allowance(state);
  if (!t.unsolicited && a.used + 1 > a.cap + 1e-9) return { ok: false, error: "Their office takes a message: you've used this week's conversations.", allowance: true };
  const ch = CHANNELS[t.channel];
  const mine = t.exchanges.filter((e) => e.who === state.player.id && !e.aide).length;
  if (mine >= ch.cap) return { ok: false, error: `A ${ch.label.toLowerCase()} runs to ${ch.cap} exchanges.`, cap: true };
  const clean = stripTags(text).trim();
  const maxW = ch.maxWords || LIMITS.message.maxWords;
  if (!clean) return { ok: false, error: 'Say something first.' };
  if (wordCount(clean) > maxW) return { ok: false, error: `Keep it to ${maxW} words.` };
  const exchangeNo = mine + 1;
  const hours = channelHours(t.channel, exchangeNo);
  if (exchangeNo > 1 && hours > freeHours(state) + 1e-9) return { ok: false, error: 'No free hours left this week for the call.' };
  return { ok: true, text: clean, exchangeNo, cap: ch.cap, hours, menus: buildMenus(state, world, t) };
}

/**
 * An unsolicited message is delivered and the thread closes: no GM call, no allowance. It is queued for the turn's
 * end (coldmail.js), when the person may call back, have their staff send a holding note, or say nothing.
 */
export function deliverUnanswered(state, threadId, text) {
  const t = state.threads[threadId];
  t.exchanges.push({ who: state.player.id, text, week: state.week });
  t.lastWeek = state.week;
  t.status = 'closed';
  t.closedWeek = state.week;
  t.summary = 'Message delivered. They owe you nothing; they may call back, or never answer.';
  const q = ((state.pending ||= {}).coldMessages ||= []);
  q.push({ threadId, npcId: t.npcId, text: String(text || '').slice(0, 800), channel: t.channel, topic: t.topic || '', week: state.week });
  return { threadId, delivered: true, noReply: true, closed: true, queued: true };
}

/**
 * Apply a validated NPC reply (Resolve-time bookkeeping happens now: deals and promises; regard queues). §13.3, D13.
 * @returns ExchangeResult (without the Who, which views add)
 */
export function applyReply(state, world, threadId, playerText, reply, { exchangeNo = 1, hours = 0, desk = false } = {}) {
  const t = state.threads[threadId];
  const p = state.player;
  const a = allowance(state);
  a.used = round(a.used + 1, 2);
  if (exchangeNo > 1) p.hours.talkHours = (p.hours.talkHours || 0) + hours;
  t.exchanges.push({ who: p.id, text: playerText, week: state.week });
  // the matter that was offered or asked goes on the record: the words alone do not always say it, and the turn in review must (deeds.js)
  const item = reply.deal?.menu_id || reply.asks?.menu_id;
  t.exchanges.push({ who: t.npcId, text: reply.reply, week: state.week, mood: reply.mood, intent: reply.intent, desk, ...(item ? { item } : {}) });
  t.lastWeek = state.week;
  if (mentionsAgainstLeader(state, world, playerText)) t.againstLeader = true;
  noteScene(state, t.npcId);
  const rel = relOf(state, t.npcId);
  const n = card(state, world, t.npcId);
  let deal = null, promise = null, closed = false;
  switch (reply.intent) {
    case 'warmer': if (!t.warmerUsed) { t.warmerUsed = true; queueRegard(state, t.npcId, CONVERSATION.warmer, `a good conversation (${CHANNELS[t.channel].label.toLowerCase()})`, { source: 'ai' }); } break;
    case 'cooler': queueRegard(state, t.npcId, CONVERSATION.cooler, 'a conversation that went badly', { source: 'ai' }); break;
    case 'refuses': queueRegard(state, t.npcId, CONVERSATION.refused, 'turned you down', { source: 'ai' }); break;
    case 'ends_meeting': closed = true; break;
    case 'will_leak': t.leakRisk = round(Math.min(0.9, t.leakRisk + 0.3), 3); break;
    default: break;
  }
  if (reply.intent === 'offers_deal' && reply.deal?.menu_id) deal = resolveDeal(state, world, t, reply.deal.menu_id, reply.deal.terms_text);
  if (reply.asks?.menu_id) promise = { askId: reply.asks.menu_id, pending: true, label: GENERIC_ASKS.find((x) => x.id === reply.asks.menu_id)?.label };
  if (reply.perception) addPerception(state, t.npcId, reply.perception);
  if (t.channel === 'scrum') rotateScrum(state, world, t);
  const capReached = t.exchanges.filter((e) => e.who === p.id && !e.aide).length >= CHANNELS[t.channel].cap;
  if (closed || capReached) closeThread(state, world, threadId);
  return { threadId, speakerId: t.npcId, reply: reply.reply, mood: reply.mood, intent: reply.intent, deal, promise, allowance: { used: a.used, cap: a.cap }, closed: t.status === 'closed', desk, nextSpeakerId: t.channel === 'scrum' ? t.npcId : null, trust: rel.trust, npcName: n?.name };
}

/** The player proposes a menu item (a deal they offer, or accepting an ask). Code decides at once (D13). */
export function proposeMenu(state, world, threadId, menuId) {
  const t = state.threads[threadId];
  if (!t || t.status !== 'open') return { ok: false, error: 'That conversation is closed.' };
  if (!t.menusOffered.includes(menuId)) buildMenus(state, world, t);
  if (!t.menusOffered.includes(menuId)) return { ok: false, error: 'That is not on the table.' };
  const ask = GENERIC_ASKS.find((a) => a.id === menuId);
  if (ask) return { ok: true, promise: makePromise(state, world, t, ask) };
  return { ok: true, deal: resolveDeal(state, world, t, menuId) };
}

function resolveDeal(state, world, t, menuId, termsText = null) {
  if (t.dealsAccepted.includes(menuId)) return { menuId, accepted: true, already: true };
  const chance = dealAcceptChance(state, world, t, menuId);
  const ok = rngFor(state, 'deal', t.id, menuId, t.exchanges.length).chance(chance);
  const out = { menuId, accepted: ok, chance };
  if (!ok) { queueRegard(state, t.npcId, -1, 'a deal that did not land', { source: 'code' }); return out; }
  t.dealsAccepted.push(menuId);
  state.stats.deals++;
  objCounters(state).deals++;
  const so = SOCRED_DEAL.terms[menuId];
  if (so) {
    const d = state.house.deal.SC;
    if (!d.terms.includes(menuId)) { d.terms.push(menuId); d.score = Math.min(100, d.score + so.score); }
    d.brokers = [...new Set([...(d.brokers || []), t.npcId])];
    addMemory(state, world, t.npcId, { what: `agreed terms with you: ${so.label}`, effect: 4, salience: 4, tags: ['deal', 'socred'] });
    makePromise(state, world, t, { id: `P-${menuId}`, label: so.label, test: { socred: menuId }, dueIn: Math.max(1, 28 - state.week) });
    state.log.push({ week: state.week, type: 'socred_deal', ref: menuId, score: d.score });
    return { ...out, socred: true, dealScore: d.score };
  }
  const g = GENERIC_DEALS.find((x) => x.id === menuId);
  if (g?.effect.cases) state.player.caseQueue.splice(0, -g.effect.cases);
  if (g?.effect.press) applyDelta(state, { path: 'press', amount: g.effect.press, reason: g.label, kind: 'event' });
  if (g?.effect.merit) state.player.dealMerit = (state.player.dealMerit || 0) + g.effect.merit;
  addFavour(state, t.npcId, 'owedByPlayer');
  addMemory(state, world, t.npcId, { what: `made a deal with you: ${g?.label || menuId}`, effect: 3, salience: 3, tags: ['deal'] });
  return out;
}

// ------------------------------------------------------------------------------------------------ promises (§4.5)
function makePromise(state, world, t, ask) {
  const pr = { id: `pr_${state.week}_${state.player.promises.length + 1}`, to: t.npcId, askId: ask.id, text: ask.label, made: state.week, due: state.week + (ask.dueIn || 2), test: ask.test, status: 'open', threadId: t.id };
  state.player.promises.push(pr);
  t.promises.push(pr.id);
  addFavour(state, t.npcId, 'owedByPlayer');
  return pr;
}
function promiseMet(state, pr) {
  const T = pr.test || {};
  if (T.socred) return state.house.deal.SC.terms.includes(T.socred) && !state.house.deal.SC.reneged;
  if (T.attend) return (state.player.votes.attended || 0) > (pr.attendedAtMake ?? -1) && state.player.votes.confidenceMissed === 0;
  const qs = Object.values(state.player.objCounters || {});
  const sum = (f) => qs.reduce((s, c) => s + f(c), 0);
  if (T.hours) return sum((c) => T.hours.reduce((x, a) => x + (c.hours[a] || 0), 0)) - (pr.hoursAtMake || 0) >= T.n;
  if (T.docs) return sum((c) => T.docs.reduce((x, k) => x + (c.docs[k] || 0), 0)) - (pr.docsAtMake || 0) >= T.n;
  return false;
}
/** Keep or break promises that fall due (Resolve step 7). Kept: trust +3..+8; broken: trust −20..−40; Unreliable at 3 in 52 weeks. */
export function checkPromises(state, world) {
  const p = state.player;
  const out = [];
  // a word with a source of its own was given at the desk or in a count, and word.js judges it
  for (const pr of p.promises.filter((x) => x.status === 'open' && !x.src)) {
    if (pr.hoursAtMake == null) {
      const qs = Object.values(p.objCounters || {});
      pr.hoursAtMake = pr.test?.hours ? qs.reduce((s, c) => s + pr.test.hours.reduce((x, a) => x + (c.hours[a] || 0), 0), 0) : 0;
      pr.docsAtMake = pr.test?.docs ? qs.reduce((s, c) => s + pr.test.docs.reduce((x, k) => x + (c.docs[k] || 0), 0), 0) : 0;
      pr.attendedAtMake = p.votes.attended || 0;
      if (pr.made === state.week) continue;
    }
    const met = promiseMet(state, pr);
    const rng = rngFor(state, 'promise', pr.id);
    const rel = relOf(state, pr.to);
    if (met) {
      pr.status = 'kept'; pr.closedWeek = state.week;
      rel.trust = clamp(rel.trust + rng.int(TRUST.keptMin, TRUST.keptMax), 0, 100);
      rel.owedByPlayer = Math.max(0, rel.owedByPlayer - 1);
      addMemory(state, world, pr.to, { what: `kept your word: ${pr.text}`, effect: 4, salience: 3, tags: ['promise_kept'] });
      state.stats.promisesKept++;
      out.push({ kind: 'kept', id: pr.id });
    } else if (state.week >= pr.due) {
      pr.status = 'broken'; pr.closedWeek = state.week;
      rel.trust = clamp(rel.trust - rng.int(TRUST.brokenMin, TRUST.brokenMax), 0, 100);
      addMemory(state, world, pr.to, { what: `broke your word: ${pr.text}`, effect: -10, salience: 4, tags: ['promise_broken'], public: true });
      out.push({ kind: 'broken', id: pr.id });
      const recent = p.promises.filter((x) => x.status === 'broken' && state.week - x.closedWeek < 52).length;
      if (recent >= 3 && !p.tags.includes('unreliable')) { p.tags.push('unreliable'); state.log.push({ week: state.week, type: 'tag', ref: 'unreliable' }); }
      if (pr.test?.socred) { state.house.deal.SC.score = Math.max(0, state.house.deal.SC.score - 20); state.house.deal.SC.reneged = true; }
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ leaks (§11A.4)
const AGAINST = ['weak', 'wrong', 'must go', 'replace', 'failure', 'incompetent', 'disaster', 'step down', 'hopeless', 'finished'];
export function mentionsAgainstLeader(state, world, text) {
  const leader = card(state, world, state.parties?.[state.player.party]?.leaderId || world.partyLeaders?.[state.player.party]);
  if (!leader) return false;
  const t = String(text).toLowerCase();
  const surname = leader.name.toLowerCase().split(' ').slice(-1)[0];
  return (t.includes(surname) || t.includes('the leader') || t.includes('the prime minister')) && AGAINST.some((w) => t.includes(w));
}
/**
 * Leak rolls and "seen together" for threads active this week (Resolve step 7). Returns gossip seeds:
 * [{about, angle, truth, source: 'leak'|'seen'|'note', excerpt}].
 */
export function leakRolls(state, world) {
  const seeds = [];
  const p = state.player;
  for (const t of Object.values(state.threads)) {
    if (t.lastWeek !== state.week || !t.exchanges.length || t.leaked) continue;
    const n = card(state, world, t.npcId);
    const rng = rngFor(state, 'leak', t.id);
    if (CHANNELS[t.channel].publicRoom && rng.chance(CONVERSATION.seenTogether)) {
      seeds.push({ about: p.id, with: t.npcId, angle: `${p.name} was seen ${t.channel === 'dinner' ? 'dining' : 'huddled'} with ${n.name}`, truth: true, source: 'seen' });
    }
    if (t.channel === 'scrum') continue;
    if (t.leakRisk > 0 && rng.chance(t.leakRisk)) {
      const mine = t.exchanges.filter((e) => e.who === p.id).slice(-1)[0];
      const excerpt = mine ? truncWords(mine.text, 40) : null;
      t.leaked = state.week;
      seeds.push({ about: p.id, with: t.npcId, angle: t.channel === 'note' ? `A neighbour read a note ${p.name} passed in the House` : `Word of what ${p.name} said privately to ${n.real ? 'a colleague' : n.name}`, truth: true, source: t.channel === 'note' ? 'note' : 'leak', excerpt });
      applyDelta(state, { path: 'press', amount: -1, reason: 'A private conversation leaked', kind: 'event' });
      if (t.againstLeader) applyDelta(state, { path: 'leader.loyalty', amount: -rng.int(5, 20), reason: 'Your words against the leader leaked', kind: 'event' });
      state.log.push({ week: state.week, type: 'leak', ref: t.id });
    }
  }
  return seeds;
}

// ------------------------------------------------------------------------------------------------ openers and lapses
/**
 * Choose 1–3 NPC-initiated openers for next week (Resolve step 15), from NPC moves, patron warnings, open arcs and
 * the riding. Always at least one.
 */
// The people who ring each position about its own work (batch 7): kept in p.people under the patron's own key, so a
// patron's warning comes from the same person. [key, role, label, party?, purposes]
const POS_CALLERS = {
  staffer: [['principal', 'principal', 'Your principal', true, ['wants you in the office early', 'needs lines for the scrum']]],
  organiser: [['director', 'national_director', 'National director, the party', true, ['wants the membership numbers', 'has a riding in trouble']]],
  media: [['editor', 'desk_editor', 'Your editor, on the desk', false, ['wants your file for the weekend', 'has a story for you']]],
  lobbyist: [['client', 'client', 'President of your biggest client', false, ['wants to know what the retainer bought', 'has a new problem in Ottawa']]],
  union: [['steward', 'chief_steward', 'Chief steward, the biggest local', false, ['has trouble on the shop floor', 'wants the executive to meet']]],
  business: [['chairman', 'board_chairman', 'Chairman of your board', false, ['wants a word before the board meets', 'has heard from the bank']]],
  mayor: [['city_clerk', null, null, false, ['has the council agenda']], ['council_critic', null, null, false, ['is counting votes on council']]],
  mla: [['mla_president', null, null, false, ['has news from the provincial association']], ['prov_whip', 'provincial_whip', 'Caucus whip, the legislature', true, ['checks the legislature\'s week']]],
  senator: [['senate_clerk', 'committee_clerk', 'Clerk of your Senate committee', false, ['has the committee\'s week']]],
  candidate: [['campaign_manager', 'campaign_manager', 'Your campaign manager', true, ['wants the canvass numbers']]],
};
/** The person who rings a position about its own work: made once, kept in p.people. */
export function positionCaller(state, world, key) {
  const p = state.player, pos = p.position || 'mp';
  const def = (POS_CALLERS[pos] || []).find((x) => x[0] === key);
  if (!def) return null;
  const have = p.people?.[key];
  if (have && (state.generated?.[have] || world.npcs?.[have])) return have;
  if (!def[1]) return null;
  const home = homeBase(state, world);
  const region = home.region || PROV_REGION[home.prov] || 'Ontario';
  const id = generateNpc(state, world, { role: def[1], kind: 'contact', region, lang: p.native === 'fr' ? 'fr' : 'en', party: def[3] ? p.party : null, tier: 'S', extra: { roleLabel: def[2] } });
  (p.people ||= {})[key] = id;
  return id;
}
const COFFEE = { mp: 'the West Block cafeteria', senator: 'the Senate restaurant', staffer: 'the Confederation Building basement', organiser: 'the coffee shop under party headquarters', mla: 'the legislature cafeteria', mayor: 'the diner across from City Hall', lobbyist: 'the Château Laurier lobby', union: 'the hall canteen', business: 'the club', candidate: 'the Legion', media: 'the National Press Club' };
const WHOSE = { mp: 'the member\'s view on {i}, if the member has one', candidate: 'the candidate\'s view on {i}, before the other fellow gives his', mla: 'the MLA\'s view on {i}', mayor: 'the mayor\'s view on {i}', senator: 'the senator\'s view on {i}, since the town has one', union: 'the union\'s view on {i}', business: 'what the town\'s biggest employer thinks of {i}', lobbyist: 'what an old boy from here who works in Ottawa makes of {i}', staffer: 'what a local person on the Hill makes of {i}', organiser: 'what the party\'s man from here makes of {i}' };

export function chooseOpeners(state, world, wanted = []) {
  const p = state.player;
  const rng = rngFor(state, 'openers');
  const pool = [...wanted];
  const posn0 = p.position || 'mp';
  // each position's own callers: the principal, the editor, the steward, the clerk; one of them most weeks
  for (const [key, , , , purposes] of POS_CALLERS[posn0] || []) {
    if (!rng.chance(0.55)) continue;
    const from = positionCaller(state, world, key);
    if (from) pool.push({ from, purpose: purposes[(state.week + key.length) % purposes.length], kind: 'position' });
  }
  if (p.people.deputy_whip && answersToWhip(state) && (state.week % 3 === 0 || p.meters.whip < 15)) pool.push({ from: p.people.deputy_whip, purpose: p.meters.whip < 15 ? 'wants to talk about your attendance' : 'checks in before the week', kind: 'whip' });
  if (p.people.president && state.week % 4 === 1) pool.push({ from: p.people.president, purpose: 'has news from the riding executive', kind: 'riding' });
  const reporters = Object.values(world.npcs).filter((n) => n.kind === 'reporter').map((n) => n.id).sort();
  const posn = p.position || 'mp';
  if (posn !== 'media' && reporters.length && (p.meters.profile > 15 || state.press.playerStories[state.week]?.length)) pool.push({ from: rng.pick(reporters), purpose: 'calls for comment on a story', kind: 'reporter' });
  // a reporter's callers are sources: a member or a minister with something for the notebook
  if (posn === 'media') { const srcs = Object.values(state.ridings || {}).map((x) => x.mp).filter((id) => id && id !== p.id && world.npcs?.[id]).sort(); if (srcs.length && rng.chance(0.75)) pool.push({ from: srcs[rng.int(0, srcs.length - 1)], purpose: 'has something for your notebook', kind: 'source' }); }
  if (p.rivals.length && rng.chance(0.3)) pool.push({ from: rng.pick(p.rivals), purpose: 'sounds you out over coffee', kind: 'rival' });
  if (p.people.treasurer && p.money.donors.confidence < 40) pool.push({ from: p.people.treasurer, purpose: 'worries about the donor list', kind: 'donor' });
  if (state.week >= 25 && state.week <= 27 && p.party === 'PC' && posn === 'mp' && state.government?.party === 'PC' && state.flags?.budget_tabled) {
    const sc = Object.entries(state.ridings).map(([, r]) => r.mp).filter((id) => id && partyOf(state, world, id) === 'SC').sort();
    if (sc.length) pool.push({ from: rng.pick(sc), purpose: 'wants to talk about the budget vote', kind: 'socred' });
  }
  if (!pool.length && p.people.local_editor) pool.push({ from: p.people.local_editor, purpose: 'wants a quote for this week\'s paper', kind: 'riding' });
  // nobody who already has an unanswered slip on the desk rings again
  const seen = new Set((state.inbox?.slips || []).filter((x) => !x.answered && x.from).map((x) => (typeof x.from === 'string' ? x.from : x.from.id)));
  const uniq = pool.filter((o) => o.from && isActive(state, world, o.from) && !seen.has(o.from) && seen.add(o.from));
  const n = clamp(1 + (rng.chance(0.5) ? 1 : 0) + (uniq.length > 3 && rng.chance(0.3) ? 1 : 0), 1, 3);
  // a call-back to the player's own note always comes through (coldmail.js); the rest fill the day as before
  const backs = uniq.filter((o) => o.kind === 'callback').slice(0, 3);
  const rest = uniq.filter((o) => o.kind !== 'callback').slice(0, Math.max(backs.length ? 1 : 0, n - backs.length));
  const picked = [...backs, ...rest].map((o, i) => ({ ...o, slotId: `S-${state.week + 1}-${i + 1}` }));
  state.openersNext = picked;
  return picked;
}
// What the slip says: a subject that stands on its own, and a message with something in it (written from the game).
const OPENER_TEXT = {
  'wants to talk about your attendance': ['Your attendance', (c) => [`The Whip's office has your attendance sheet in front of it and it is not flattering. I would rather hear your side before the Whip does. Call me today.`, `You have been missed on duty days, and people have started keeping count. Ring me back before Wednesday's caucus.`, `I am told to ask where you have been. I would prefer to ask as a friend. Call when you get this.`]],
  'checks in before the week': ['The week ahead', (c) => [`A word about the week before it starts: who is on House duty, and what the Whip expects of the back row${c.sitting ? ' while the House sits' : ' before the House comes back'}. Five minutes.`, `Nothing alarming. I like to know where my members are and what they are working on${c.vote ? `, and there is the vote on ${c.vote} to plan for` : ''}. Call when you have a moment.`, `Checking in, as I do with everyone in the region. If there is anything you need from the Whip's office this week, now is the time to ask.`]],
  'has news from the riding executive': ['News from the riding executive', (c) => [`The executive met on ${c.night} night. Membership stands at ${c.members}, and there were questions about when you will next be home. Call me and I will give you the rest.`, `Two things from the executive: the date of the annual meeting, and a motion about ${c.issue} that passed without you in the room. You will want to hear about the second.`, `The executive wants you at the next meeting in ${c.town}. There is some grumbling, nothing that an evening of your time would not cure.`]],
  'calls for comment on a story': ['A request for comment', (c) => [`I am writing about ${c.issue} for the weekend paper and your name has come up. I would like a comment before I file${c.day ? ` on ${c.day}` : ''}.`, `A story of mine on ${c.issue} runs this week. You are in it. I would sooner have your words than describe you as unavailable.`, `Two people have told me where you stand on ${c.issue}. I would like to hear it from you. I am at the Gallery number until six.`]],
  'sounds you out over coffee': ['Coffee, when you have a moment', (c) => [`Not business, exactly. I would like twenty minutes over coffee in ${c.coffee} about ${c.issue}, and about where people in the party think you are going.`, `Some of us have been talking about ${c.issue}, and your name came up kindly. Coffee this week? I am buying.`, `I have been meaning to sit down with you since ${c.month}. No agenda I can put on a telephone slip. Call me back.`]],
  'worries about the donor list': ['The donor list', (c) => [`The donor list is shrinking and I have to tell the executive something. ${c.donors} names, and fewer cheques each month. Can we talk before I do?`, `Three of our regular givers did not renew. Nobody will say why to me. They might say why to you. Please call.`, `I cannot balance the association's books on what came in last month. I need an evening of your telephone time. Ring me.`]],
  'wants to talk about the budget vote': ['The budget vote', (c) => [`Our caucus has not decided how it votes on the budget. Before it does, I would like to know whether anyone on your side is prepared to talk about what matters to us. Call me.`, `Six votes can matter in this House, as your Whip knows. I am free for a conversation about the budget tomorrow.`]],
  'wants a quote for this week\'s paper': ['A quote for the weekly', (c) => [`We go to press ${c.day || 'Wednesday'}. I have space on the front for ${c.whose}. Call the newsroom.`, `The paper would like a line from you on ${c.issue}. Two sentences will do. I am at my desk all afternoon.`]],
  'wants you in the office early': ['In early tomorrow', (c) => [`Can you be in by seven? ${c.issue} is going to come up, and I want the lines on my desk before the others are in.`, `I need you before caucus, not after it. Bring what you have on ${c.issue}, and bring the bad news first.`]],
  'needs lines for the scrum': ['Lines for the scrum', (c) => [`They will be waiting outside the chamber${c.day ? ` on ${c.day}` : ''}, and they will ask about ${c.issue}. Three answers, short, and one I can say twice.`, `The Gallery has been at me about ${c.issue}. I need something better than "no comment" by noon.`]],
  'wants the membership numbers': ['The membership numbers', (c) => [`I need the numbers from your region by Friday: new members, renewals, and the ridings that have gone quiet. The national executive meets the week after.`, `Head office wants to know where we stand before the convention. Ring me with the membership figures, and be honest about the bad ones.`]],
  'has a riding in trouble': ['A riding in trouble', (c) => [`One of your associations has not met since ${c.month} and the president will not answer the telephone. Can you get out there?`, `Two people want the same nomination in one of your ridings and they are both phoning me. Sort it out before it reaches the papers.`]],
  'wants your file for the weekend': ['Your file for the weekend', (c) => [`I have a hole on page one for Saturday. What have you got on ${c.issue}? Twelve hundred words, and I need it by six on Friday.`, `The weekend section wants a long piece from the Hill. ${c.Issue} would do, if you have anybody who will talk.`]],
  'has a story for you': ['A story for you', (c) => [`Something came over the transom on ${c.issue}. It might be nothing. Come by the desk and have a look before I give it to somebody else.`, `A reader rang with a tip about ${c.issue}. Names, dates and a grudge. Worth a day of your time, I think.`]],
  'wants to know what the retainer bought': ['What the retainer bought', (c) => [`The board asked me this morning what we are getting for the retainer. I said I would ask you. I need something for them by Thursday.`, `We have paid you since ${c.month}. I am not complaining, but on ${c.issue} the department still does not know our name. Call me.`]],
  'has a new problem in Ottawa': ['A new problem in Ottawa', (c) => [`Our people in the plant have heard something about ${c.issue}. If it is true, it costs us money. Find out what you can.`, `A letter came from the department about ${c.issue}, and our lawyers do not like it. I want you in the room before they answer it.`]],
  'has trouble on the shop floor': ['Trouble on the shop floor', (c) => [`The night shift is talking about walking out over the new foreman. I can hold them a week, maybe. Come down to the plant.`, `Management posted a new schedule without a word to us. The members want to know what their president is going to do about it.`]],
  'wants the executive to meet': ['The executive wants to meet', (c) => [`The executive wants a meeting before the end of the month about ${c.issue} and the dues. Can you be there ${c.night} night?`, `Some of the locals are asking what the union is saying on ${c.issue}. The executive wants to hear it from you.`]],
  'wants a word before the board meets': ['Before the board meets', (c) => [`The board meets on ${c.night}. I would like ten minutes with you first, about the quarter and about ${c.issue}.`, `Two directors have been talking to each other, which is never a good sign. Lunch before the meeting?`]],
  'has heard from the bank': ['A call from the bank', (c) => [`The bank rang. They want to talk about the line of credit before the end of the month. I would rather you took the call than I did.`, `The manager at the bank has been asking about the order book. Nothing urgent, he says, which means it is.`]],
  'has the council agenda': ['The council agenda', (c) => [`The agenda for ${c.night} is out: the arena, two rezonings and a delegation from the ratepayers. You will want to read the third item before the others do.`, `Council meets ${c.night}. There is a motion from the floor about ${c.issue} that nobody showed me until this morning.`]],
  'is counting votes on council': ['Counting votes on council', (c) => [`I make it four to three against you on the arena, and I am one of the four. Persuade me.`, `I am counting heads for ${c.night} night. You do not have the votes yet. Call me if you want to know who is wavering.`]],
  'has news from the provincial association': ['News from the provincial association', (c) => [`The provincial executive met ${c.night}. Membership stands where it did, and they would like to see their MLA at a meeting before the summer.`, `A motion about ${c.issue} went through the association without you in the room. You will want to hear about it.`]],
  'checks the legislature\'s week': ['The legislature\'s week', (c) => [`The House leader has estimates on ${c.night} and wants everyone in the chamber until the vote. I am counting on you.`, `A word about the week: a bill on ${c.issue} comes up, and the caucus votes as one. Call me if that is a problem.`]],
  'has the committee\'s week': ['The committee\'s week', (c) => [`The committee meets Tuesday and Wednesday. Two witnesses on ${c.issue}, and the chair would like a senator who has read the brief.`, `The steering committee wants to travel in the recess. Before I book anything, will you be coming?`]],
  'wants the canvass numbers': ['The canvass numbers', (c) => [`I need the canvass numbers by Friday: the polls you have done, the signs, and who said they would vote for us. ${c.town} is the one I worry about.`, `We are behind on the doors in the north end. Can you give me two evenings this week?`]],
  'has something for your notebook': ['Something for your notebook', (c) => [`I have something on ${c.issue} that your readers have not seen. Not on this telephone. Call me back and bring a pencil.`, `You have been fair to me in print, so I will be straight: there is movement on ${c.issue} this week. Ring me before the others do.`, `If you are writing about ${c.issue}, you should hear our side before you file. I am in my office until the bells.`]],
};
/** The desk's letter from a caller: its subject and its words. */
export function openerBody(state, world, o, n) {
  if (o.kind === 'callback' && o.subject && o.text) return { subject: o.subject, text: o.text, about: o.about || null };
  const T = OPENER_TEXT[o.purpose];
  const name = n?.name || 'Someone';
  if (!T) { const pur = String(o.purpose || 'would like a word'); return { subject: `${name} ${pur}`, text: `${name} ${pur}. Please call back this week.` }; }
  const rng = rngFor(state, 'opener-text', o.slotId || o.from);
  const p = state.player;
  const live = (world.issues || []).filter((i) => (!i.live || i.live <= state.date) && (!i.until || i.until >= state.date));
  const iss = live.length ? live[rng.int(0, live.length - 1)] : null;
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  const c = {
    sitting: !!state.house?.sitting, vote: (state.house?.pendingVotes || [])[0]?.motion ? lowerKeep(String(state.house.pendingVotes[0].motion)).slice(0, 60) : null,
    night: rng.pick(['Monday', 'Tuesday', 'Thursday']), members: p.association?.members ?? 0, town: r ? String(r.name).split(/[—–-]/)[0].trim() : 'town',
    issue: iss ? lowerKeep(iss.title) : 'the week in Ottawa', day: rng.pick(['Thursday', 'Friday', null]), donors: Math.round(p.money?.donors?.count || 0),
    coffee: COFFEE[p.position || 'mp'] || 'the coffee shop',
    month: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][(Number(String(state.date).slice(5, 7)) || 6) - 1],
  };
  c.Issue = c.issue.charAt(0).toUpperCase() + c.issue.slice(1);
  c.whose = (WHOSE[p.position || 'mp'] || 'your view on {i}').replace('{i}', c.issue);
  const lines = T[1](c);
  const text = lines[rng.int(0, lines.length - 1)];
  return { subject: T[0], text, about: text.includes(c.issue) ? c.issue : null };
}
/** Deliver openers as in-tray slips (beginWeek step 5). */
export function deliverOpeners(state, world, bodies = {}) {
  for (const o of state.openersNext || []) {
    const n = card(state, world, o.from);
    const B = openerBody(state, world, o, n);
    // the letter as it was written for this turn (turnwords.js layTurn), under the subject it came with or the game's own;
    // a game saved by an older version can hold no more than the caller's purpose here
    const W = bodies[o.slotId], body = String(W?.body || '');
    const real = o.kind !== 'callback' && body.length > 30 && !body.toLowerCase().startsWith(String(o.purpose).toLowerCase());
    state.inbox.slips.push({ id: o.slotId, from: o.from, week: state.week, subject: (real && W.subject) || B.subject, text: real ? body : B.text, options: ['R-call', 'R-ignore'], lapseWeek: state.week + CONVERSATION.lapseWeeks, kind: 'opener', openerKind: o.kind, gatekeeper: o.kind === 'whip', purpose: o.purpose || null, about: real ? null : B.about || null });
  }
  state.openersNext = [];
}
/** Lapse ignored slips (regard −2, gatekeeper −5) and close idle threads (Resolve step 7). */
export function closeIdle(state, world) {
  const out = { lapsed: [], closed: [] };
  state.inbox.slips = state.inbox.slips.filter((s) => {
    if (s.answered || state.week < s.lapseWeek) return true;
    if (s.kind === 'opener' || s.kind === 'bar_warning') {
      // a holding reply from the player's office is not silence: the cost is a fraction of an ignored call (aides.js)
      const held = !!s.aide?.held;
      if (s.from) queueRegard(state, typeof s.from === 'string' ? s.from : s.from.id, held ? (s.gatekeeper ? CONVERSATION.heldGatekeeperLapse : CONVERSATION.heldLapseRegard) : s.gatekeeper ? CONVERSATION.gatekeeperLapse : CONVERSATION.lapseRegard, held ? 'your office sent a holding reply, and you never followed it' : 'you never called back', { source: 'code' });
      out.lapsed.push(s.id);
    }
    return false;
  });
  for (const t of Object.values(state.threads)) {
    if (t.status === 'open' && (state.week - t.lastWeek >= CONVERSATION.idleWeeks || (t.channel === 'scrum' && state.week > t.openedWeek) || (t.channel === 'note' && state.week > t.openedWeek))) {
      closeThread(state, world, t.id);
      out.closed.push(t.id);
    }
  }
  return out;
}
/** Close a thread with a code summary (threads with ≥ 4 exchanges are flagged for a `compact` call). */
export function closeThread(state, world, threadId) {
  const t = state.threads[threadId];
  if (!t || t.status === 'closed') return t;
  t.status = 'closed';
  t.closedWeek = state.week;
  const n = card(state, world, t.npcId);
  const deals = t.dealsAccepted.length ? ` Agreed: ${t.dealsAccepted.join(', ')}.` : '';
  const prom = t.promises.length ? ` You promised ${t.promises.length} thing${t.promises.length > 1 ? 's' : ''}.` : '';
  t.summary = truncWords(`Week ${t.openedWeek}: ${CHANNELS[t.channel].label.toLowerCase()} with ${n?.name || t.npcId}${t.topic ? ` about ${t.topic}` : ''}; ${t.exchanges.length / 2} exchanges, ended ${lastMood(t)}.${deals}${prom}`, 80);
  t.needsCompact = t.exchanges.length >= 8;
  if (!t.pinned) t.exchanges = t.exchanges.slice(-6);
  return t;
}
const lastMood = (t) => [...t.exchanges].reverse().find((e) => e.mood)?.mood || 'neutral';

// ------------------------------------------------------------------------------------------------ scrums
/** Open a scrum: 2–3 Gallery reporters present; the asker rotates; 3 exchanges on the record (D33). */
export function openScrum(state, world, { topic = '' } = {}) {
  const p = state.player;
  if (Object.values(state.threads).some((t) => t.channel === 'scrum' && t.status === 'open')) return { refused: true, reason: 'You are already in a scrum.' };
  const hours = channelHours('scrum', 1);
  if (hours > freeHours(state) + 1e-9) return { refused: true, reason: `Needs ${hours} free hour this week.` };
  const rep = Object.values(world.npcs).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)).map((n) => n.id).sort();
  if (!rep.length) return { refused: true, reason: 'No reporters about.' };
  const rng = rngFor(state, 'scrum', state.stats.scrums);
  const present = rng.shuffle(rep).slice(0, rng.int(2, 3));
  present.sort((a, b) => regard(state, world, b) - regard(state, world, a));
  const id = `t_${String(state.nextThreadId++).padStart(4, '0')}`;
  p.hours.talkHours = (p.hours.talkHours || 0) + hours;
  state.threads[id] = {
    id, channel: 'scrum', npcId: present[0], present, participants: [p.id, ...present], privacy: 'public', openedBy: p.id, openedWeek: state.week, lastWeek: state.week,
    status: 'open', topic: truncWords(stripTags(topic), 12), exchanges: [], summary: null, pinned: false, warmerUsed: false, menusOffered: [], dealsAccepted: [], promises: [], leakRisk: 0, againstLeader: false,
  };
  state.stats.scrums++;
  state.stats.threadsOpened++;
  logLive(state, { kind: 'press', ref: id, topic: state.threads[id].topic || null, what: `took questions in a scrum in the foyer${state.threads[id].topic ? ` on ${state.threads[id].topic}` : ''}, with ${present.map((r) => world.npcs[r]?.name).filter(Boolean).join(', ')} pressing` });
  return { threadId: id, reporters: present };
}
function rotateScrum(state, world, t) {
  const i = t.present.indexOf(t.npcId);
  t.npcId = t.present[(i + 1) % t.present.length];
}
/** Scrum exchanges are on the record: each counts as a small press item at Resolve. */
export function scrumEffects(state, world) {
  for (const t of Object.values(state.threads)) {
    if (t.channel !== 'scrum' || t.openedWeek !== state.week || t.applied) continue;
    t.applied = true;
    const moods = t.exchanges.filter((e) => e.mood).map((e) => e.mood);
    const score = moods.reduce((s, m) => s + ({ friendly: 1, neutral: 0.5, guarded: 0, hostile: -1 }[m] || 0), 0);
    applyDelta(state, { path: 'press', amount: round(score, 1), reason: 'A scrum in the foyer', kind: 'ai' });
    if (score > 1) applyDelta(state, { path: 'profile', amount: 0.5, reason: 'On the evening news', kind: 'ai' });
  }
}
