// Cold private messages can get answers (owner feedback 7 Dec). A message left with an office that did not put the
// player through is queued (state.pending.coldMessages). At the turn's end each one gets a reply chance: how
// reachable the person is (reachChance) plus how well the message is aimed (an issue of theirs, a fair word, an
// offer; less for a line or two, nothing for abuse). A reply arrives next turn as a call-back slip ("Joe Clark's
// office called back"); a miss may still bring a holding note from their staff, or nothing. A well-aimed note moves
// their regard a little and goes on their file. Code only: no GM call.
import { reachChance } from './conversations.js';
import { card, queueRegard, addMemory, isActive } from './npc.js';
import { issueOfText } from './applause.js';
import { ministerFor } from './ministry.js';
import { rngFor } from './rng.js';
import { clamp, round, wordCount, lowerKeep } from './util.js';

export const COLD = Object.freeze({
  reachWeight: 0.45, issue: 0.15, theirFile: 0.2, flattery: 0.08, offer: 0.12, short: -0.25, rude: -0.4,
  min: 0.02, max: 0.9, wellAimed: 0.2, regard: 0.4, holding: 0.5, keepWeeks: 4, perTurn: 24,
});
const FLATTER = /\b(admire|respect|courage|well said|fine speech|good speech|your work|you were right|thank you|grateful|impressed)\b/i;
const OFFER = /\b(offer|help|support|back you|vote with|work with|together|join|introduce|propose|second your|co-?sponsor)\b/i;
const RUDE = /\b(idiot|fool|disgrace|liar|stupid|coward|shame on you|resign)\b/i;

const store = (state) => ((state.pending ||= {}).coldMessages ||= []);

/** How well a cold message is aimed at its reader: {score, issue, why: [..]}. */
export function coldRelevance(state, world, npcId, text) {
  const t = String(text || '');
  const why = [];
  let score = 0;
  let iss = null;
  try { iss = issueOfText(state, world, t); } catch { iss = null; }
  if (iss) {
    score += COLD.issue; why.push('issue');
    const m = iss.file ? ministerFor(state, world, iss.file) : null;
    if (m && m.npcId === npcId) { score += COLD.theirFile; why.push('their file'); }
  }
  if (FLATTER.test(t)) { score += COLD.flattery; why.push('a fair word'); }
  if (OFFER.test(t)) { score += COLD.offer; why.push('an offer'); }
  if (wordCount(t) < 8) { score += COLD.short; why.push('too short'); }
  if (RUDE.test(t) || (t.length > 20 && t === t.toUpperCase())) { score += COLD.rude; why.push('rude'); }
  return { score: round(score, 2), issue: iss, why };
}

const CALLBACK = [
  (c) => `${c.name} read your note${c.about ? ` about ${c.about}` : ''} and asked us to call. ${c.first} has a few minutes this week if you ring back.`,
  (c) => `Returning your message${c.about ? ` on ${c.about}` : ''}. ${c.first} would like to hear more, by telephone, before the end of the week.`,
  (c) => `You wrote to ${c.name}${c.about ? ` about ${c.about}` : ''}. The answer is yes, a conversation. Call the office and we will put you through.`,
];
const HOLDING = [
  (c) => `A note from ${c.name}'s office: your message has been received and passed on. ${c.first}'s schedule is full this week.`,
  (c) => `${c.name}'s office acknowledges your note${c.about ? ` on ${c.about}` : ''}. It is on the desk; we cannot promise a reply.`,
];

/**
 * At the turn's end: roll each queued cold message. Returns {callbacks: [opener], held: n, replies: n}. Callbacks are
 * openers for next turn (chooseOpeners keeps them); holding notes are added to the original thread.
 */
export function settleCold(state, world) {
  const q = store(state);
  const out = { callbacks: [], held: 0, replies: 0 };
  const keep = [];
  const seen = new Set();
  for (const m of q.slice(0, COLD.perTurn)) {
    const n = card(state, world, m.npcId);
    if (!n || !isActive(state, world, m.npcId)) continue;
    const rel = coldRelevance(state, world, m.npcId, m.text);
    const reach = reachChance(state, world, m.npcId);
    const chance = clamp(COLD.reachWeight * reach + rel.score, COLD.min, COLD.max);
    const rng = rngFor(state, 'cold', `${m.threadId}~${m.npcId}`);
    const first = String(n.name || '').split(/\s+/).slice(-1)[0] ? (n.real ? n.name : String(n.name).split(/\s+/)[0]) : 'They';
    const about = rel.issue ? lowerKeep(rel.issue.title) : m.topic ? lowerKeep(m.topic) : null;
    const c = { name: n.name, first, about };
    if (rel.score >= COLD.wellAimed) {
      queueRegard(state, m.npcId, COLD.regard, 'wrote a note worth reading', { source: 'code', salience: 1, tags: ['cold'] });
      addMemory(state, world, m.npcId, { what: `Wrote to them cold${about ? ` about ${about}` : ''}: a note worth reading`, effect: 1, salience: 2, tags: ['cold'] }, { spread: false });
    }
    const t = state.threads?.[m.threadId];
    if (!seen.has(m.npcId) && rng.chance(chance)) {
      seen.add(m.npcId);
      out.replies++;
      const lines = CALLBACK;
      out.callbacks.push({ from: m.npcId, kind: 'callback', purpose: 'called back about your note', subject: `${n.name}'s office called back`, text: lines[rng.int(0, lines.length - 1)](c), about, coldOf: m.threadId });
      if (t) { t.coldAnswer = { week: state.week, reply: true }; t.summary = `Message delivered. ${n.name}'s office called back: there is a slip on your desk.`; }
    } else if (t && rng.chance(COLD.holding * Math.min(1, reach + 0.3))) {
      out.held++;
      t.exchanges.push({ who: m.npcId, text: HOLDING[rng.int(0, HOLDING.length - 1)](c), week: state.week, staff: true });
      t.coldAnswer = { week: state.week, reply: false, held: true, why: rel.why };
      t.summary = 'Message delivered. Their office sent a holding note.';
    } else if (t) t.coldAnswer = { week: state.week, reply: false, why: rel.why };
  }
  // anything not rolled this turn (over the cap) waits, up to a few weeks
  for (const m of q.slice(COLD.perTurn)) if (state.week - m.week < COLD.keepWeeks) keep.push(m);
  state.pending.coldMessages = keep;
  return out;
}
