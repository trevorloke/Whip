// Writing (DESIGN §13.3–§13.4, §2.2; ARCH §3 writing.js): briefs, the aide's pre-read (code only, free), aide
// drafts (0.5×, never a Flop), Q and Score, result bands, reach and pickup, Triumph tracking, and the player's
// story for the front page when a pickup roll succeeds.
import { lineOf } from './issuemeta.js';
import { im } from './issuemeta.js';
import { issueLive } from './issues.js';
import { sourcingMod } from './gallery.js';
import { RUBRIC, DOC_KINDS, SCORE, BANDS, DESK_MULT, REACH, PICKUP, QP, TRAIT_MODS, SPOKEN } from './rules/writing.js';
import { DOC_KIND_TO_SERVER, RUBRIC_DIMS } from './gm-schemas.js';
import { WRITING } from './rules/balance.js';
import { applyDelta, DAMPENERS } from './effects.js';
import { rngFor, hashSeed } from './rng.js';
import { anachronisms } from './lint.js';
import { wordCount, clamp, round, truncWords, lowerOpen, stripLead } from './util.js';
import { objCounters } from './activities.js';
import { queueRegard } from './npc.js';
import { issueInWords } from './applause.js';

export { DOC_KINDS, RUBRIC };

/** The composer's brief for a document kind. */
export function briefFor(state, world, kind, { target = null, issue = null } = {}) {
  const k = DOC_KINDS[kind];
  if (!k) throw new Error(`unknown document kind ${kind}`);
  const r = world.ridingById[state.player.ridingId];
  const issues = liveIssues(state, world);
  const iss = issue ? world.issueById?.[issue] || issues.find((x) => x.id === issue) : issues[0];
  const local = ['press_release', 'so43', 'town_hall', 'statement'].includes(kind) && target !== 'national';
  // what the party's last convention adopted on the file is the line a member is judged against
  const partyLine = (iss && state.parties?.[state.player.party]?.lines?.[iss.id] ? lineOf(state, iss, state.player.party)[0] : null) || iss?.partyLines?.[state.player.party] || world.lexicon?.partyLines?.[state.player.party]?.[iss?.id] || null;
  return {
    kind, title: k.label, audience: k.audience, wordBand: k.wordBand, cap: k.cap, rubricColumn: k.column, weights: RUBRIC[k.column],
    issue: iss ? { id: iss.id, title: iss.title } : null, partyLine: partyLine ? truncWords(partyLine, 60) : null,
    newsHook: iss ? `${iss.title} is in the news this week.` : null, local, riding: r?.name, lang: state.player.native === 'fr' && r?.language !== 'anglophone' ? 'fr' : 'en',
    serverDocKind: DOC_KIND_TO_SERVER[kind],
  };
}
/** Issues live at the current date (issues-1979.json `live`/`until`), riding-weighted first. */
export function liveIssues(state, world) {
  const region = world.ridingById[state.player.ridingId]?.region;
  return (world.issues || []).filter((i) => issueLive(state, i))
    .sort((a, b) => (b.regionWeights?.[region] ?? 1) - (a.regionWeights?.[region] ?? 1));
}

/** Create a draft document; returns its id. */
export function newDocument(state, world, kind, opts = {}) {
  const p = state.player;
  const week = opts.week ?? state.week;
  const id = `doc_${week}_${p.nextDocId++}`;
  p.docs[id] = { id, kind, week, status: 'draft', text: '', title: '', lang: 'en', brief: briefFor(state, world, kind, opts), preRead: null, result: null, activityId: opts.activityId || null, target: opts.target || null };
  return id;
}

/** The aide's pre-read (§2.2): length band, local hook, period-wrong words, party-line hits. Free, code only. */
export function preRead(state, world, doc, text) {
  const b = doc.brief;
  const n = wordCount(text);
  const band = n < b.wordBand[0] ? 'short' : n > b.cap ? 'over_cap' : n > b.wordBand[1] ? 'long' : 'ok';
  const anach = anachronisms(world, text, state.date);
  const r = world.ridingById[state.player.ridingId];
  const lower = String(text).toLowerCase();
  const localHook = !!(r && (lower.includes(r.name.toLowerCase().split('—')[0]) || lower.includes(String(state.player.hometown || '').toLowerCase())));
  const lineWords = (b.partyLine || '').toLowerCase().split(/\W+/).filter((w) => w.length > 5);
  const lineHits = lineWords.filter((w) => lower.includes(w)).length;
  const tips = [];
  if (band === 'short') tips.push(`It is short: the brief asks for ${b.wordBand[0]}–${b.wordBand[1]} words.`);
  if (band === 'over_cap') tips.push(`Only the first ${b.cap} words will be read.`);
  if (b.local && !localHook) tips.push(`Nothing here says ${r?.name}. A local hook helps the weeklies.`);
  for (const a of anach) tips.push(`"${a.term}" sounds wrong for ${state.date.slice(0, 4)}; try ${a.suggest}.`);
  if (b.partyLine && lineHits === 0 && ['press_release', 'caucus_submission', 'statement'].includes(doc.kind)) tips.push('It does not touch the party line on this file.');
  const pr = { words: n, band, localHook, anachronisms: anach, lineHits, tips };
  doc.preRead = pr;
  return pr;
}

/**
 * Turn a validated judgement into Q, Score and a band (§13.4). `desk` items resolve at a fixed 0.5×.
 * @param {object} judge   validated JudgeResult/QPResult (scores already capped by validate.js)
 */
export function scoreJudgement(state, world, doc, judge, { desk = false, qpSecond = null } = {}) {
  const k = DOC_KINDS[doc.kind];
  const w = RUBRIC[k.column];
  const qOf = (j) => RUBRIC_DIMS.reduce((s, d) => s + (w[d] || 0) * (j.scores?.[d]?.score ?? 0), 0) / 4;
  let Q = qOf(judge);
  if (qpSecond) Q = 0.5 * Q + 0.5 * qOf(qpSecond);
  const flags = new Set([...(judge.flags || []), ...((qpSecond?.flags) || [])]);
  if (flags.has('too_short') || flags.has('plagiarised_or_generic')) Q = Math.min(Q, 0.35);
  if (desk) {
    const s0 = sourcingMod(doc);
    return { sourcing: s0.line ? { pts: 0, line: s0.line } : undefined, Q: round(Q, 3), score: null, band: 'desk', mult: DESK_MULT, desk: true, flags: [...flags], weakest: judge.weakest_point, strongest: judge.strongest_point, advice: judge.advice || [], rewrite: judge.rewrite || null };
  }
  const attr = state.player.attrs[k.attr] ?? 3;
  const rng = rngFor(state, 'score', doc.id);
  let ctx = 0;
  const file = doc.brief.issue ? fileForIssue(doc.brief.issue.id) : null;
  if ((file && (state.player.fileMastery[file] || 0) >= 60) || doc.brief.local) ctx += SCORE.fileBonus;
  if (flags.has('anachronism')) ctx += SCORE.anachronism;
  const factErrs = (judge.factual_errors || []).length;
  ctx -= SCORE.factErrorPerQ * Q * SCORE.q * factErrs;
  // a reporter's sourcing: quotations that match the notebook lift the piece; invented or burned ones sink it
  const src = sourcingMod(doc);
  ctx += src.pts;
  for (const f of src.flags) flags.add(f);
  let trait = 0;
  if (state.player.traits.includes('silver_tongue') && SPOKEN.includes(doc.kind)) trait += TRAIT_MODS.silver_tongue.spoken;
  let raw = SCORE.q * Q + SCORE.attr * attr + SCORE.baseline + ctx + rng.range(-SCORE.noise, SCORE.noise);
  trait = clamp(trait, -0.15 * raw, 0.15 * raw);                       // bio terms ≤ ±15% of Score (§3.11)
  const score = clamp(Math.round(raw + trait), 0, 100);
  let band = BANDS.find((b) => score >= b.min) || BANDS[BANDS.length - 1];
  if (k.minBand === 'muddle' && ['flop', 'backfire'].includes(band.id)) band = BANDS.find((b) => b.id === 'muddle');
  return { Q: round(Q, 3), score, band: band.id, mult: band.mult, desk: false, flags: [...flags], weakest: judge.weakest_point, strongest: judge.strongest_point, advice: judge.advice || [], rewrite: judge.rewrite || null, factualErrors: factErrs, sourcing: src.line ? { pts: src.pts, line: src.line } : undefined };
}
const ISSUE_FILE = { embassy: 'external', boat_people: 'external', petro_can: 'energy', mortgage_deductibility: 'finance', oil_pricing: 'energy', referendum: 'constitution', budget: 'finance', excise: 'finance', fisheries: 'fisheries', agriculture: 'agriculture', unemployment: 'labour', inflation: 'finance', transport: 'transport', crow_rate: 'transport' };
export const fileForIssue = (id) => ISSUE_FILE[id] || im(id)?.mastery || null;

/** The name of a piece in the ledger: "Press release (Success)". */
export const ledgerName = (doc) => { const band = doc.result?.band; return `${DOC_KINDS[doc.kind].label}${band === 'desk' ? ' (aide/desk ×0.5)' : band ? ` (${cap(band)})` : ''}`; };
/**
 * Apply a judged (or aide/desk) document's effects at Resolve (step 6). Returns {deltas, pickup, triumph}.
 */
export function applyDocument(state, world, doc) {
  if (doc.status === 'applied') return null;
  const p = state.player;
  const k = DOC_KINDS[doc.kind];
  const res = doc.result || {};
  const mult = res.mult ?? DESK_MULT;
  const label = ledgerName(doc);
  const out = { pickup: null, triumph: false };
  const ctr = objCounters(state);
  ctr.docs[doc.kind] = (ctr.docs[doc.kind] || 0) + 1;
  for (const [path, base] of Object.entries(k.base || {})) {
    if (path === 'file') { const f = fileForIssue(doc.brief.issue?.id) || 'transport'; applyDelta(state, { path: `file.${f}`, amount: base * Math.max(0.3, mult), reason: label, source: 'writing', kind: 'ai' }); continue; }
    if (path === 'arcQuality') { const arc = Object.values(state.arcs).find((a) => a.status === 'open'); if (arc) arc.quality.push(res.Q ?? 0.5); continue; }
    applyDelta(state, { path, amount: base * mult, reason: label, source: 'writing', kind: res.desk ? 'hours' : 'ai' });
  }
  // flags only cost (§13.4)
  const flags = new Set(res.flags || []);
  const rng = rngFor(state, 'doc-flags', doc.id);
  if (flags.has('attacks_own_leader')) applyDelta(state, { path: 'leader.loyalty', amount: -rng.int(4, 10), reason: `${k.label}: attacks your own leader`, source: 'writing', kind: 'ai' });
  if (flags.has('off_party_line')) { applyDelta(state, { path: 'whip', amount: WRITING.offLineWhip, reason: `${k.label}: off the party line`, kind: 'ai' }); applyDelta(state, { path: 'leader.loyalty', amount: WRITING.offLineLeader, reason: `${k.label}: off the party line`, kind: 'ai' }); ctr.offLine++; }
  if (res.factualErrors && rng.chance(WRITING.factErrorCallout)) applyDelta(state, { path: 'press', amount: -2, reason: `${k.label}: a factual error called out`, kind: 'ai' });
  if (res.band === 'backfire') applyDelta(state, { path: 'press', amount: -rng.int(8, 15), reason: `${k.label}: a gaffe`, kind: 'ai' });
  if (res.band === 'triumph') {
    const file = fileForIssue(doc.brief.issue?.id) || doc.kind;
    p.triumphs.push({ week: state.week, file, docId: doc.id });
    out.triumph = true;
  }
  // reach and pickup (§13.4): convex in Q; a success is a story for the front page
  if (k.pickup && !res.desk && res.band !== 'flop' && res.band !== 'backfire' && res.band !== 'muddle') {
    const E = Math.pow(res.Q ?? 0, PICKUP.exponent);
    const hook = doc.brief.newsHook ? 1 : 0;
    let pp = Math.min(PICKUP.cap, PICKUP.base + PICKUP.e * E + PICKUP.hook * hook + PICKUP.profile * (p.meters.profile / 100));
    if (doc.qp?.clip_worthy) pp = Math.max(pp, QP.clipPickupClip);
    if (rngFor(state, 'pickup', doc.id).chance(pp)) {
      const channel = channelFor(doc, res, rngFor(state, 'pickup-ch', doc.id));
      const sameTopic = (state.log || []).filter((l) => l.type === 'pickup' && l.topic === (doc.brief.issue?.id || doc.kind) && state.week - l.week < 4).length;
      const dProfile = 1.5 * REACH[channel] * E * Math.pow(PICKUP.repeatDecay, sameTopic) * (1 + 0.5 * hook);
      const d = { path: 'profile', amount: dProfile, reason: `Picked up (${channel})`, source: 'writing', kind: 'ai' };
      if (sameTopic) { d.mult = 1; d.multLabel = `Profile decay ×${round(Math.pow(PICKUP.repeatDecay, sameTopic))}`; }
      applyDelta(state, d);
      applyDelta(state, { path: 'local', amount: 1, reason: 'Picked up by the papers', source: 'writing', kind: 'ai' });
      out.pickup = pickupStory(state, world, doc, channel);
      state.log.push({ week: state.week, type: 'pickup', topic: doc.brief.issue?.id || doc.kind, ref: doc.id, channel });
      state.stats.pickups++;
      if (channel === 'national') state.stats.frontPages++;
    }
  }
  // a reporter's own story or column runs in the reporter's own paper: that is the job. (The editor spikes only a
  // piece that backfired.) Desk mode or live, picked up elsewhere or not.
  if ((p.position || 'mp') === 'media' && ['news_story', 'column'].includes(doc.kind) && !out.pickup && res.band !== 'backfire') {
    out.pickup = pickupStory(state, world, doc, 'national');
    out.ran = true;
    state.log.push({ week: state.week, type: 'byline', ref: doc.id });
  }
  // the two-Triumph rule (§4.6): two Triumphs on one file in separate weeks + a national/wire pickup
  if (out.triumph) {
    const same = p.triumphs.filter((t) => t.file === p.triumphs[p.triumphs.length - 1].file);
    const weeks = new Set(same.map((t) => t.week));
    if (weeks.size >= 2 && out.pickup && ['wire', 'national'].includes(out.pickup.channel) && !p.accomplishments.some((a) => a.kind === 'parliamentary' && a.file === same[0].file)) {
      p.accomplishments.push({ kind: 'parliamentary', file: same[0].file, weight: 2, week: state.week, via: 'two_triumphs' });
    }
  }
  // regard in the room (queued, capped): caucus items please the whip's office when they succeed
  if ((doc.kind === 'caucus_speech' || doc.kind === 'caucus_submission') && mult > 0) {
    const dw = p.people.deputy_whip;
    if (dw) queueRegard(state, dw, Math.round(2 * mult), `${k.label} in caucus, week ${state.week}`, { source: 'ai' });
    if (k.leak && rngFor(state, 'caucus-leak', doc.id).chance(k.leak)) { state.queue.push({ kind: 'leak', docId: doc.id, text: res.quotable || null }); state.log.push({ week: state.week, type: 'caucus_leak', ref: doc.id }); }
  }
  if (doc.kind === 'maiden_speech') { p.maiden.speech = true; state.log.push({ week: state.week, type: 'maiden_speech', ref: doc.id }); }
  if (doc.kind === 'qp_question') { p.maiden.question = true; }
  if (['maiden_speech', 'so43', 'qp_question'].includes(doc.kind)) state.press.hansard.push({ week: state.week, docId: doc.id, kind: doc.kind === 'qp_question' ? 'qp' : doc.kind === 'so43' ? 'so43' : 'speech' });
  state.log.push({ week: state.week, type: 'doc_applied', ref: doc.id, kind: doc.kind, band: res.band, lang: doc.lang });
  doc.status = 'applied';
  return out;
}
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
function channelFor(doc, res, rng) {
  const order = ['local', 'regional', 'wire', 'national'];
  let i = order.indexOf(DOC_KINDS[doc.kind].channelBase || 'local');
  if (res.band === 'triumph') i += 1;
  if (rng.chance(Math.pow(res.Q || 0, 2))) i += 1;
  if (doc.qp?.clip_worthy) i = Math.max(i, 3);
  return order[clamp(i, 0, 3)];
}

/**
 * What a paper calls a piece of the player's when nobody has given it a headline: by the matter that its own words name
 * (not the one the aide suggested), else by its own title.
 */
export function pieceHeadline(state, world, doc) {
  const p = state.player, r = p.ridingDeferred ? null : world.ridingById[p.ridingId] || null, issue = issueInWords(state, world, doc)?.title;
  if (!issue && doc.title) return doc.title;
  // one speaks out on a matter, and speaks up for a place
  const [verbs, about] = issue || !r ? [['speaks out on', 'presses Ottawa on', 'takes on'], issue ? lowerOpen(issue) : 'the business of the week'] : [['speaks up for', 'makes the case for', 'stands up for'], r.name];
  return `${p.name.split(' ').slice(-1)[0]} ${verbs[hashSeed(doc.id) % 3]} ${about}`;
}
/** The player's story for the front page: outlet by channel, headline, quote, the player's face. */
export function pickupStory(state, world, doc, channel) {
  const p = state.player;
  const r = p.ridingDeferred ? null : world.ridingById[p.ridingId] || null;
  const outlets = world.outlets || [];
  const byKind = (k) => outlets.find((o) => o.kind === k);
  const outlet = channel === 'national' ? (p.native === 'fr' ? byKind('french_daily') : byKind('broadsheet')) || outlets[0]
    : channel === 'wire' ? byKind('wire') || byKind('broadsheet') : channel === 'regional' || !r ? byKind('tabloid') || byKind('broadsheet') : { id: `O-local-${r.id}`, kind: 'weekly' };
  const res = doc.result || {};
  const media = (p.position || 'mp') === 'media';
  // a reporter's piece runs in the reporter's own paper, under its own headline, and leads with what the people
  // interviewed actually said (a faithful, on-the-record quotation from the notebook)
  const own = media && world.outletById?.[p.outlet] ? world.outletById[p.outlet] : null;
  const src = media ? (doc.quotes || []).find((q) => q.how === 'faithful' && !q.background) : null;
  const headline = res.headline || (media && doc.title ? doc.title : pieceHeadline(state, world, doc));
  const story = { docId: doc.id, outletId: (own || outlet)?.id || null, channel, headline: truncWords(headline, 12), quote: src ? truncWords(src.text, 30) : res.quotable ? truncWords(stripLead(res.quotable), 25) : null, quoteBy: src ? src.name : null, week: state.week, kind: doc.kind };
  (state.press.playerStories[state.week] ||= []).push(story);
  return story;
}
