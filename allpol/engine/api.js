// The engine API the client uses (ARCH §8.1). A Game wraps one state, the world and a GM adapter; every method is a
// player action from §6.2, and views come from views.js. The engine reads no clock: autosave timestamps come from an
// injected `now()` (the CLIENT passes one; sims and tests leave it null).
import { seekAccord as seekAccordC } from './confidence.js';
import { institutionView, institutionAct, instShown } from './institutions.js';
import { loadWorld, loadGameData } from './data.js';
import { catalog, bpPreview, finalize, applyArchetype, ridingsForPicker, contestFor, NOMINATION_OPEN, settleLocalPeople } from './creation.js';
import { startGame, beginWeek, resolveWeek, judgeDocument, playerNeeded } from './turn.js';
import { fastForward as ffBatch, canFastForward } from './forward.js';
import { newWeek, begin as beginRules, startOver, ensureAll, firstDay, keeperOf, pauseFor, endOfFortnight } from './steps.js';
import { tellTurn } from './turnwords.js';
import { createGM } from './gm.js';
import { buildPayload, payloadHash } from './gmreq.js';
import { validatePlan, presetPlan, expected, fixedBlocks } from './activities.js';
import { newDocument as mkDoc, preRead as aidePreRead, scoreJudgement } from './writing.js';
import { openThread as openT, prepareExchange, applyReply, deliverUnanswered, proposeMenu as propose, closeThread as closeT, openScrum as scrumOpen, channelsFor, freeHours as freeHoursOf } from './conversations.js';
import { playCard as play, discardCard as discard } from './deck.js';
import { openArc, stopConditions } from './events.js';
import { contestByElection, useSettler } from './elections.js';
import { crossFloor as cross, endorse as endorseC, enterRace as runC, racesView } from './continuity.js';
import { retire as retireC } from './succession.js';
import { respondStorylet as storylet } from './menaces.js';
import { heckle, partyLine } from './house.js';
import { checkMilestones } from './milestones.js';
import { queueRegard, card as npcCard } from './npc.js';
import { applyDelta } from './effects.js';
import { whoOf, MOOD_EXPRESSION } from './who.js';
import { view as makeView, docResultView, wrapView, milestoneView } from './views.js';
import { checkInvariants } from './state.js';
import { defaultStore, saveGame, loadSlot, listSaves as listSlots, exportFile, importFile, restore, prefs, deleteSlot, archiveSlot } from './save.js';
import { LIMITS } from './gm-schemas.js';
import { ACTIVITIES } from './rules/activities.js';
import { wordCount } from './util.js';
import * as office from './office.js';
import * as gallery from './gallery.js';
import * as cands from './candidates.js';
import * as obit from './obituary.js';
import { docApplause, issueOfText } from './applause.js';
import * as liveScenes from './live.js';
import { civicScene, civicAct } from './posfiles.js';
import { senateScene, senateAct } from './senate.js';
import * as convScenes from './convscene.js';
import { deskAnswer } from './askgm.js';
import * as aides from './aides.js';
import { partyView, partyAct as partyDo, historyView as partyHistory } from './party.js';
import * as backstory from './backstory.js';
import * as cabinetC from './cabinet.js';
import * as leaderC from './leader.js';
import * as laddersC from './ladders.js';
import * as careerC from './careerchange.js';
import { withGameYear, yearOf } from './gameyear.js';
import { act } from './acts.js';
import * as asksC from './asks.js';
import * as claimsC from './claims.js';
import * as countC from './count.js';
import * as wordC from './word.js';
import * as nextC from './next.js';
import * as morningC from './morning.js';
import * as argueC from './argue.js';
import * as openingC from './opening.js';

export { loadWorld, bpPreview, applyArchetype, ridingsForPicker, contestFor, NOMINATION_OPEN };
export const creationCatalog = (world) => catalog(world);

/**
 * Start a new game from creation choices. opts: {seed, gmMode, gm, store, now, settings, rules}.
 * rules: 'new' for the claims, the desk and the count; 'old', as today, for every other game (G11 turns the new ones on
 * for all). The new rules bring their own data files, which no other game waits for.
 * @returns {Promise<Game>}
 */
export async function newGame(world, choices, opts = {}) {
  const anew = opts.rules === 'new';
  if (anew) await loadGameData(world);
  const state = finalize(world, choices, opts.seed ?? 1, { settings: opts.settings });
  state.settings.gmMode = opts.gmMode || state.settings.gmMode;
  if (anew) beginRules(state, world);
  startGame(state, world);
  if (anew) firstDay(state, world);
  const g = new Game(world, state, opts);
  return g;
}
/** Load a game from a slot id (string) or a save object/state. */
export async function loadGame(world, slotOrSave, opts = {}) {
  const store = opts.store || defaultStore();
  const state = typeof slotOrSave === 'string' ? await loadSlot(store, slotOrSave) : restore(slotOrSave);
  if (!state) throw new Error('No such save.');
  if (newWeek(state)) await loadGameData(world);
  // a game loaded from a slot keeps saving to it: it never writes over another game's autosave
  return new Game(world, state, { ...opts, store, slot: typeof slotOrSave === 'string' ? slotOrSave : opts.slot });
}
export async function listSaves(store = defaultStore()) { return listSlots(store); }
export async function deleteSave(slot, store = defaultStore()) { return deleteSlot(store, slot); }
/** Move the autosave to a dated slot of its own (a new game is about to take 'auto'). Returns the new slot or null. */
export async function archiveAutosave(store = defaultStore(), opts = {}) { return archiveSlot(store, 'auto', opts); }
export async function importSave(world, file, opts = {}) { const state = await importFile(file); if (newWeek(state)) await loadGameData(world); return new Game(world, state, opts); }

const VOTES = new Set(['yea', 'nay', 'abstain', 'absent']);

// a by-election candidate in a new riding meets its people (creation.js; elections.js cannot import it directly)
useSettler(settleLocalPeople);

export class Game {
  constructor(world, state, { gm = null, gmMode = null, store = null, now = null, fetchImpl, baseUrl, mockOptions, slot = 'auto' } = {}) {
    this.world = world;
    /** The slot this game autosaves to ('auto' for a new game; a loaded game keeps its own). */
    this.slot = slot || 'auto';
    /** Debounced autosave after every change (ms); off unless the client sets it. */
    this.autosaveMs = 0;
    this.state = state;
    this.gm = gm || createGM({ mode: gmMode || state.settings.gmMode || 'auto', world, fetchImpl, baseUrl, mockOptions, clock: now ? () => Date.parse(now()) : null });
    this.store = store || defaultStore();
    this.now = now;
    this.listeners = {};
    this.lastFF = null;
    this.gm.onNotice?.((text, info) => this.emit('gm-notice', { text, ...info }));
    // a save from before the builder gets a biography written from what it holds
    try { withGameYear(yearOf(state), () => backstory.adoptOldSave(state, world)); } catch { /* an unreadable old sheet keeps what it had */ }
    // and every part of the state that a later batch added is made where it is missing (steps.js)
    ensureAll(state, world);
  }
  // -------------------------------------------------------------------------------------------- events
  on(evt, fn) { (this.listeners[evt] ||= []).push(fn); return () => { this.listeners[evt] = this.listeners[evt].filter((f) => f !== fn); }; }
  emit(evt, data) { for (const f of this.listeners[evt] || []) { try { f(data); } catch { /* a listener never breaks the game */ } } }
  changed() {
    this.emit('change');
    // every state-changing call ends here: save shortly after (debounced), so nothing done at the desk is lost
    if (this.autosaveMs > 0 && !this.noAutosave) {
      clearTimeout(this._autosaveT);
      this._autosaveT = setTimeout(() => { this._autosaveT = null; this.autosave(); }, this.autosaveMs);
      this._autosaveT?.unref?.();
    }
  }
  /** Save now if a debounced autosave is waiting (or always, with force). */
  async flushAutosave(force = false) {
    const due = !!this._autosaveT;
    clearTimeout(this._autosaveT); this._autosaveT = null;
    return due || force ? this.autosave() : null;
  }
  view(name, opts = {}) { return makeView(this.state, this.world, name, { gm: this.gm, canFF: this.state.phase === 'wrap' && canFastForward(this.state, this.world), lastFF: this.lastFF, needed: name === 'ff' && this.state.phase === 'wrap' ? playerNeeded(this.state, this.world) : null, runsOn: name === 'house' ? this.runsOn() : null, ...opts }); }
  invariants() { return checkInvariants(this.state, this.world); }
  get week() { return this.state.week; }
  get phase() { return this.state.phase; }
  /** Run fn in this game's year (the record and the biography count to now). */
  inYear(fn) { return withGameYear(yearOf(this.state), fn); }
  requireOpen() { if (this.state.phase !== 'open') throw new Error(`Not during the ${this.state.phase} phase.`); }

  // -------------------------------------------------------------------------------------------- plan
  setPlan(allocs) {
    this.requireOpen();
    const plan = (allocs || []).filter((a) => a && a.hours > 0).map((a) => ({ activityId: a.activityId, hours: +a.hours }));
    const v = validatePlan(this.state, this.world, plan);
    if (v.ok) this.state.player.hours.plan = plan;
    this.changed();
    return { ok: v.ok, errors: v.errors || [], budget: this.state.player.hours.budget, fixed: this.state.player.hours.fixed, free: v.free, expected: plan.map((a) => ({ activityId: a.activityId, expected: safe(() => expected(this.state, this.world, a), []) })) };
  }
  /** Put the aide's suggestion for this week on the desk (owner rule 30: the player confirms every booked hour). */
  useSuggestion() {
    this.requireOpen();
    const p = this.state.player;
    p.acceptBlocks = [...new Set([...(p.acceptBlocks || []), ...(p.hours.suggestedBlocks || [])])].filter((id) => !(p.skipBlocks || []).includes(id));
    p.hours.fixed = fixedBlocks(this.state, this.world);
    const r = this.setPlan(p.hours.suggested || []);
    // the staff's proposal also carries the position's own work (a candidate's team, war chest...): done on accepting
    if (r.ok !== false) { const work = office.doProposalWork(this.state, this.world); if (work.length) { r.work = work; this.changed(); } }
    return r;
  }
  applyPreset(id) { this.requireOpen(); const plan = presetPlan(this.state, this.world, id); this.state.player.hours.lastPreset = id; return this.setPlan(plan); }
  setStanding(allocs, watch = null) {
    this.state.player.hours.standing = (allocs || []).map((a) => ({ activityId: a.activityId, hours: +a.hours }));
    if (watch) this.state.player.hours.watch = watch;
    this.changed();
    return { ok: true };
  }
  /** Accept (true) or decline (false) one of the week's invitations (owner rule 30). Travel comes with House duty. */
  acceptBlock(id, yes = true) {
    const p = this.state.player;
    const a = new Set(p.acceptBlocks || []), d = new Set(p.skipBlocks || []);
    if (yes) { a.add(id); d.delete(id); } else { a.delete(id); d.add(id); }
    p.acceptBlocks = [...a]; p.skipBlocks = [...d];
    p.hours.fixed = fixedBlocks(this.state, this.world);
    // an accepted invitation can squeeze the plan: drop the last rows until it fits
    while (p.hours.plan.length && !validatePlan(this.state, this.world, p.hours.plan).ok) p.hours.plan.pop();
    this.changed();
    return { ok: true, fixed: p.hours.fixed, free: validatePlan(this.state, this.world, p.hours.plan).free };
  }
  skipBlock(id, skip = true) { return this.acceptBlock(id, !skip); }

  // -------------------------------------------------------------------------------------------- the MP's office
  office() { return office.officeView(this.state, this.world); }
  /** The staff's proposed schedule: accept (put it on the desk), or veto (keep the desk as it is). Never auto-booked. */
  answerProposal(yes = true) {
    this.requireOpen();
    const o = office.ensureOffice(this.state);
    if (!o.proposal || o.proposal.week !== this.state.week) return { ok: false, error: 'No proposal this week.' };
    o.proposal.status = yes ? 'accepted' : 'vetoed';
    const r = yes ? this.setPlan(o.proposal.plan) : { ok: true };
    if (yes && r.ok !== false) r.work = office.doProposalWork(this.state, this.world);
    this.changed();
    return r;
  }
  /** Take one of the staff's other weeks (home-heavy, capital-heavy, campaign) as this week's suggestion. */
  chooseWeek(id) { this.requireOpen(); const r = office.chooseAlternative(this.state, this.world, id); this.changed(); return r; }
  handleRequest(id, how) { this.requireOpen(); const r = office.handleRequest(this.state, this.world, id, how); this.changed(); return r; }
  openHiring(role) { const r = office.openHiring(this.state, role); this.changed(); return r; }
  hireStaff(role, id) { const r = office.hire(this.state, role, id); this.changed(); return r; }
  fireStaff(role) { const r = office.fire(this.state, role); this.changed(); return r; }
  manageStaff(role, how) { const r = office.manageStaff(this.state, role, how); this.changed(); return r; }
  staffFocus(role, focus) { const r = office.setStaffFocus(this.state, role, focus); this.changed(); return r; }
  answerLobbyist(id, how) { this.requireOpen(); const r = office.answerLobbyist(this.state, this.world, id, how); this.changed(); return r; }
  /** A lobbyist takes a client's case to someone: {clientId, target, pitch}. */
  lobbyApproach(o = {}) { this.requireOpen(); const r = office.lobbyApproach(this.state, this.world, o); this.changed(); return r; }
  takeQuest(id) { const r = office.takeQuest(this.state, this.world, id); this.changed(); return r; }
  spendStanding(id) { this.requireOpen(); const r = office.spendStanding(this.state, this.world, id); this.changed(); return r; }
  holdAppearance(kind, opts = {}) { this.requireOpen(); const r = office.holdAppearance(this.state, this.world, kind, opts); this.changed(); return r; }
  /** Both staffers read a written piece before it goes public (oral pieces are exempt: returns null). */
  staffReview(docId, text) { const d = this.doc(docId); return office.staffReview(this.state, this.world, d, text); }
  aideDraft(docId) { return office.aideDraft(this.state, this.world, this.doc(docId)); }
  /** Your own position's work (provincial member, mayor, lobbyist, labour or business leader). */
  // -------------------------------------------------------------------------------------------- the institutions
  /** One institution's room (the Bank of Canada, the Supreme Court, Uplands, Rideau Hall, …): threads, figures and what this position can do there. */
  institution(id) { return instShown(this.state, this.world, id) ? institutionView(this.state, this.world, id) : null; }
  /** Do something at an institution: kind 'act' (id, arg), 'trip-go' (trip key), 'trip-pick' (option id) or 'meet' (visitor id). Hours come off this week; the turn report tells it. */
  institutionAct(board, kind, id, arg = null) { const r = institutionAct(this.state, this.world, board, kind, id, arg); this.changed(); return r; }
  doWork(id, opts = {}) { this.requireOpen(); const r = office.doWork(this.state, this.world, id, opts); this.changed(); return r; }
  /** The Press Gallery: cover an event, or interview anyone in any party on the record. */
  coverEvent(id) { this.requireOpen(); const r = office.coverEvent(this.state, this.world, id); this.changed(); return r; }
  pressInterview(npcId, topic) { this.requireOpen(); const r = office.pressInterview(this.state, this.world, npcId, topic); this.changed(); return r; }
  /** A non-MP who put off choosing a riding settles on one. */
  /**
   * Make a person of a candidate (the standing candidate of a party in a riding, or one named on a past ballot) so
   * they can be met, called, interviewed and written about. @returns {{ok, id?}}
   */
  meetCandidate(ridingId, party, name = null) { const id = name ? cands.meetByName(this.state, this.world, ridingId, party, name) || (cands.candName(this.state, this.world, ridingId, party) === name ? cands.meetCandidate(this.state, this.world, ridingId, party) : null) : cands.meetCandidate(this.state, this.world, ridingId, party); if (id) this.changed(); return id ? { ok: true, id } : { ok: false, error: 'Nobody of that name stood there.' }; }
  /** The named candidates in the given ridings (default: the player's riding and any by-election called). */
  candidates(rids = null) { return cands.candidatesView(this.state, this.world, { rids }); }
  /** The reporter's notebook: what interviewees said, offered in the story composer. */
  notebook(opts = {}) { return gallery.isPress(this.state) ? gallery.notebookFor(this.state, this.world, opts) : []; }
  /** The ridings for 'Choose your riding' (My Office), by province, with holder, closed reason and preview. */
  ridingChoices() { return office.ridingChoices(this.state, this.world); }
  chooseRiding(ridingId) { const r = office.chooseRiding(this.state, this.world, ridingId); this.changed(); return r; }
  responseOptions(threadId) { return office.responseOptions(this.state, this.world, threadId); }

  // -------------------------------------------------------------------------------------------- write
  newDocument(kind, { target = null, issue = null, activityId = null, week = null } = {}) {
    this.requireOpen();
    // a question for next week's Question Period is written now, in a two-week turn, and put when that week sits
    const ahead = week != null && +week === this.state.week + 1 && kind === 'qp_question' && !!this.state.house.qpRoster?.[+week] && this.runsOn();
    const id = mkDoc(this.state, this.world, kind, { target, issue, activityId: activityId || Object.keys(ACTIVITIES).find((k) => ACTIVITIES[k].writes === kind) || null, week: ahead ? +week : null });
    this.changed();
    return id;
  }
  preRead(docId, text) { const d = this.doc(docId); return aidePreRead(this.state, this.world, d, text); }
  doc(docId) { const d = this.state.player.docs[docId]; if (!d) throw new Error('No such document.'); return d; }
  /**
   * Submit for judgement now (§2.2 "judged as they are submitted"); effects apply at Resolve.
   * input: {text, title, lang, supplementary?}. QP runs two calls when a supplementary is given.
   * @returns {Promise<DocResult>}
   */
  async submitDocument(docId, { text, title = '', lang = 'en', supplementary = null } = {}, { onDelta = null } = {}) {
    this.requireOpen();
    const s = this.state, w = this.world, d = this.doc(docId);
    if (['judged', 'applied', 'aide'].includes(d.status)) return docResultView(s, w, d);
    const clean = String(text || '').trim();
    const maxChars = d.kind === 'qp_question' ? LIMITS.submission?.qpMaxChars || 1500 : LIMITS.submission?.maxChars || 8000;
    if (!clean || wordCount(clean) < 3) return { docId, error: 'Write something first.', band: null };
    Object.assign(d, { text: clean.slice(0, maxChars), title: String(title).slice(0, 120), lang });
    aidePreRead(s, w, d, d.text);
    // every written piece goes past both staffers before it goes public (owner feedback 7 Dec)
    if (office.needsStaffReview(s, d.kind) && d.staffReview?.text !== d.text) { office.staffReview(s, w, d, d.text); d.staffReview.text = d.text; }
    gallery.markQuotes(s, w, d);   // a reporter's piece is read against the notebook as it is filed
    let first, second = null;
    if (d.kind === 'qp_question') {
      const q = s.house.qpRoster[d.week] || s.house.qpRoster[s.week] || {};
      first = await this.gm.call('qp_exchange', buildPayload(s, w, 'qp_exchange', { doc: d, stage: 'question', ministerId: q.ministerId }), { onDelta });
      if (first?.ok && supplementary) {
        const prev = { question: d.text, minister_reply: first.result.minister_reply };
        second = await this.gm.call('qp_exchange', buildPayload(s, w, 'qp_exchange', { doc: d, text: supplementary, stage: 'supplementary', previous: prev, ministerId: q.ministerId }), { onDelta });
      }
    } else first = await this.gm.call('judge', buildPayload(s, w, 'judge', { doc: d }), { onDelta });
    if (!first?.ok) {
      // offline and not desk-capable: the aide's read at 0.5× (never a Flop)
      d.result = scoreJudgement(s, w, d, { scores: {}, flags: [] }, { desk: true });
      d.status = 'judged';
    } else {
      const desk = !!first.desk;
      judgeDocument(s, w, d, first.result, { desk, qpSecond: second?.ok ? second.result : null });
      if (d.kind === 'qp_question') {
        const r2 = second?.ok ? second.result : first.result;
        d.qp = { ministerId: first.result.minister_npc_id, minister_reply: first.result.minister_reply, edge: r2.exchange_edge, speaker_intervention: r2.speaker_intervention, clip_worthy: !!r2.clip_worthy, risk: r2.risk };
        d.heckle = heckle(r2, { mood: s.week >= 26 ? 'rowdy' : 'lively' });
        if (r2.speaker_intervention && r2.speaker_intervention !== 'none') s.stats.speakerInterventions++;
        if (r2.clip_worthy) s.stats.clips++;
      }
      const hash = payloadHash(d.kind, s.week, d.text);
      if (hash) s.aiResults[hash] = { kind: d.kind, week: s.week, docId, band: d.result.band, score: d.result.score, source: first.source, desk };
    }
    docApplause(s, w, d);
    const ms = checkMilestones(s, w, 'doc');
    for (const m of ms) this.emit('milestone', m);
    this.autosave();
    this.changed();
    return docResultView(s, w, d, { milestones: ms });
  }
  /** "Give to my LA": an aide draft at 0.5× with no AI call. */
  delegateToAide(docId) {
    this.requireOpen();
    const d = this.doc(docId);
    d.status = 'aide'; d.aide = true;
    d.result = { Q: 0.5, score: null, band: 'desk', mult: 0.5, desk: true, flags: [] };
    docApplause(this.state, this.world, d);
    this.changed();
    return docResultView(this.state, this.world, d);
  }
  /** "Hold for GM": keep the draft; it is judged when the GM is back (or lapses at the week's end). */
  holdDocument(docId) { const d = this.doc(docId); d.status = 'held'; this.gm.hold?.({ docId, week: this.state.week }); this.changed(); return { ok: true }; }

  // -------------------------------------------------------------------------------------------- talk
  /** Find anyone by name (real people, new members, candidates past and present). */
  findPeople(q, limit = 30) { return office.findPeople(this.state, this.world, q, limit).map((x) => ({ ...x, who: /^cand:/.test(x.id) ? null : whoOf(this.state, this.world, x.id) })); }
  resolvePerson(id) { return office.resolvePerson(this.state, this.world, id); }
  channelsFor(npcId) { return channelsFor(this.state, this.world, npcId); }
  openThread({ npcId, channel = 'phone', topic = '' }) {
    this.requireOpen();
    npcId = office.resolvePerson(this.state, this.world, npcId);
    if (!channelsFor(this.state, this.world, npcId).includes(channel) && channel !== 'scrum') channel = 'phone';
    const r = openT(this.state, this.world, { npcId, channel, topic });
    if (r.threadId) this.state.stats.threadsOpened++;
    this.changed();
    return r;
  }
  /** @returns {Promise<ExchangeResult>} */
  async sendMessage(threadId, text, { onDelta = null } = {}) {
    this.requireOpen();
    const s = this.state, w = this.world;
    const prep = prepareExchange(s, w, threadId, text);
    if (!prep.ok) return { threadId, error: prep.error, allowance: { used: s.allowance.used, cap: s.allowance.cap } };
    const t = s.threads[threadId];
    if (t.unsolicited) { const out = deliverUnanswered(s, threadId, prep.text); act(s, t.npcId, { k: 'wrote', ref: t.id }); this.changed(); return out; }
    const payload = buildPayload(s, w, 'npc_turn', { thread: t, text: prep.text, menus: prep.menus, exchangeNo: prep.exchangeNo, cap: prep.cap });
    const res = await this.gm.call('npc_turn', payload, { onDelta });
    const reply = res?.ok ? res.result : { reply: 'Let me get back to you on that.', mood: 'neutral', intent: 'no_change' };
    const out = applyReply(s, w, threadId, prep.text, reply, { exchangeNo: prep.exchangeNo, hours: prep.hours, desk: !!res?.desk || !res?.ok });
    if (t.channel !== 'scrum') { aides.returnCalls(s, w, t.npcId); act(s, t.npcId, { k: 'talk', ref: t.id }); } // a call they had left is returned by this one
    // an interview: what was just said goes into the reporter's notebook, on the record or on background
    const noted = gallery.noteQuote(s, w, threadId);
    if (noted) out.noted = { text: noted.text, background: noted.background };
    const ms = checkMilestones(s, w, 'any');
    for (const m of ms) this.emit('milestone', m);
    this.changed();
    return { ...out, speaker: whoOf(s, w, out.speakerId, { withRegard: true, mood: out.mood, expression: MOOD_EXPRESSION[out.mood] || 'neutral' }), expression: MOOD_EXPRESSION[out.mood] || 'neutral' };
  }
  proposeMenu(threadId, menuId) { this.requireOpen(); const r = propose(this.state, this.world, threadId, menuId); this.changed(); return r; }
  closeThread(threadId) { const r = closeT(this.state, this.world, threadId); this.changed(); return r; }
  pinThread(threadId) { const t = this.state.threads[threadId]; if (t) t.pinned = !t.pinned; this.changed(); return { ok: !!t, pinned: !!t?.pinned }; }
  openScrum({ topic = '' } = {}) {
    this.requireOpen();
    const r = scrumOpen(this.state, this.world, { topic });
    if (r.threadId) { this.state.stats.threadsOpened++; r.reporters = (r.reporters || []).map((id) => whoOf(this.state, this.world, id)); }
    this.changed();
    return r;
  }

  // -------------------------------------------------------------------------------------------- ask the GM
  /**
   * Put a question to the game master about your own game. Online, the live GM answers from the state of this game
   * (kind `gm_answer`); the desk's own answer is the fallback (GM away, a refusal, or more than a few live answers
   * in one week). Costs no hours. @returns {Promise<{paragraphs: string[], steps: string[], desk: boolean, capped?: boolean}>}
   */
  async askGm(text, { onDelta = null } = {}) {
    const s = this.state, w = this.world, L = LIMITS.gm_answer;
    const q = String(text || '').replace(/\s+/g, ' ').trim().slice(0, L.questionChars);
    const desk = deskAnswer(s, w, q);
    const live = (s.live ||= {});
    if (live.asks?.week !== s.week) live.asks = { week: s.week, n: 0 };
    const capped = live.asks.n >= L.perWeek;
    if (wordCount(q) < 3 || capped) return { paragraphs: desk, steps: [], desk: true, capped };
    const res = await this.gm.call('gm_answer', buildPayload(s, w, 'gm_answer', { text: q, desk }), { onDelta });
    if (!res?.ok || res.desk) return { paragraphs: desk, steps: [], desk: true, capped: false };
    live.asks.n++;
    s.log.push({ week: s.week, type: 'gm_answer' });
    this.changed();
    return { paragraphs: String(res.result.answer).split(/\n+/).map((x) => x.trim()).filter(Boolean), steps: res.result.next_steps || [], desk: false, capped: false };
  }

  // -------------------------------------------------------------------------------------------- in-tray
  answerSlip(slipId, optionId) {
    const s = this.state;
    const slip = s.inbox.slips.find((x) => x.id === slipId);
    if (!slip || slip.answered) return { ok: false, error: 'That slip is gone.' };
    slip.answered = optionId; slip.answeredWeek = s.week;
    let threadId = null;
    if (optionId === 'R-call' && slip.from) {
      const r = this.openThread({ npcId: typeof slip.from === 'string' ? slip.from : slip.from.id, channel: 'phone', topic: slip.subject || '' });
      threadId = r.threadId || null;
      // a call returned in person is worth more than any reply from the office; a held call picked up afterwards
      // earns the full personal value, and the conversation opens with what was said and the holding reply (aides.js)
      if (threadId) { aides.personalCallback(s, this.world, slip); aides.seedThread(s, slip, threadId); }
    }
    else if (optionId === 'R-ignore' && slip.from) queueRegard(s, slip.from, -1, 'did not return the call', { source: 'code' });
    s.log.push({ week: s.week, type: 'slip', ref: slipId, choice: optionId });
    this.changed();
    return { ok: true, threadId };
  }
  // -------------------------------------------------------------------------------------------- the aides
  /** The standing instructions panel: the classes and switches this position has, and who the aides are. */
  aideInstructions() { return aides.instructionsView(this.state, this.world); }
  /** Change the standing instructions: {classes: {press: 'brief'}, switches: {noPress: false}, reset?: true}. */
  setAideInstructions(patch = {}) { aides.setInstructions(this.state, patch); this.changed(); return aides.instructionsView(this.state, this.world); }
  /** "Have my aide answer the routine ones": everything waiting that is plainly routine, now. @returns the report */
  aideRoutine() {
    this.requireOpen();
    aides.sweep(this.state, this.world, { mode: 'routine' });
    this.changed();
    return aides.awayView(this.state, this.world);
  }
  /** The last "While you were away" report (a fast-forward, or the routine ones answered on request), or null. */
  awayReport() { return aides.awayView(this.state, this.world); }
  /** A letter: 'L-self' | 'L-go' | 'L-aide' | 'L-decline'. */
  answerLetter(id, how) {
    if (how === 'L-self' || how === 'L-go') this.requireOpen();
    const r = aides.answerLetter(this.state, this.world, id, how);
    this.changed();
    return r;
  }
  playCard(cardId, choiceId) { this.requireOpen(); const r = play(this.state, this.world, cardId, choiceId); this.changed(); return r; }
  /**
   * Free `hours` from the week's plan (batch 7: a card or a call that needs hours the plan has taken): trims the
   * plan's lowest rows first (the last ones the staff put in), leaving the rest block for last. Returns what it cut.
   */
  freeFromPlan(hours) {
    this.requireOpen();
    const p = this.state.player;
    let need = Math.round((hours - freeHoursOf(this.state)) * 100) / 100;
    if (need <= 0) return { ok: true, freed: 0, trimmed: [] };
    const plan = (p.hours.plan || []).map((a) => ({ ...a }));
    const restish = (id) => ['rest', 'family_time', 'exercise'].includes(id);
    const order = [...plan.keys()].reverse().sort((a, b) => restish(plan[a].activityId) - restish(plan[b].activityId));
    const trimmed = [];
    let freed = 0;
    for (const i of order) {
      if (need <= 1e-9) break;
      const a = plan[i], d = ACTIVITIES[a.activityId] || { hours: [0, 99], step: 1 };
      const st = d.step || 1, was = a.hours;
      while (need > 1e-9 && a.hours > 0) {
        if (a.hours - st >= Math.max(d.hours[0], st) || d.hours[0] === 0) { const cut = Math.min(st, a.hours); a.hours = Math.round((a.hours - cut) * 100) / 100; need -= cut; freed += cut; }
        else { need -= a.hours; freed += a.hours; a.hours = 0; }
      }
      if (a.hours !== was) trimmed.push({ activityId: a.activityId, label: d.label || a.activityId, from: was, to: a.hours });
    }
    p.hours.plan = plan.filter((a) => a.hours > 0);
    this.changed();
    return { ok: need <= 1e-9, freed: Math.round(freed * 100) / 100, trimmed };
  }
  /** Free the hours a card's choice needs from the plan, then play it: one click. */
  playCardFreeing(cardId, choiceId) {
    const c = this.world.cardById?.[cardId], ch = c?.choices?.find((x) => x.id === choiceId);
    if (!ch) return { ok: false, error: 'Unknown choice.' };
    const planned = (this.state.player.hours.plan || []).reduce((n, a) => n + a.hours, 0);
    if ((ch.hours || 0) > freeHoursOf(this.state) + planned + 1e-9) return { ok: false, error: `Even with the plan cleared, ${ch.hours} h will not fit this week.` };
    const f = this.freeFromPlan(ch.hours || 0);
    if (!f.ok) return { ok: false, error: `Even with the plan trimmed, ${ch.hours} h will not fit this week.` };
    const r = this.playCard(cardId, choiceId);
    if (r.ok !== false) r.freed = f;
    return r;
  }
  discardCard(cardId) { const r = discard(this.state, cardId); this.changed(); return { ok: r }; }
  startArc(templateId, opts = {}) { this.requireOpen(); const r = openArc(this.state, this.world, templateId, opts); this.changed(); return r; }
  respondStorylet(id, choiceId) { const r = storylet(this.state, this.world, id, choiceId); this.changed(); return r; }
  /**
   * "Hear, hear!" on someone's post: a public nod, like a like. Toggles. It lifts the author's regard for the player
   * a little (twice per author per week counts; the weekly regard cap applies), and lends a little weight to the
   * side the post speaks for: the player's own caucus when the author is a party colleague; applauding another
   * party's member pleases them more but the player's whip notices (three a week count either way). At the end of
   * the turn it also lends a little to the standing of the author's party and of that party on the thread's issue
   * (applause.js), and the turn report says so.
   * @returns {{ok: boolean, on?: boolean, regard?: number, side?: 'own'|'other'|null, sideAmount?: number, name?: string}}
   */
  hearHear({ postId, authorId = null, threadId = null, on = true, title = '', issueId = null } = {}) {
    const s = this.state, p = s.player;
    if (!postId) return { ok: false };
    p.hears ||= {};
    const had = p.hears[postId];
    if (!on) {
      if (!had) return { ok: true, on: false };
      s.pendingRegard = (s.pendingRegard || []).filter((q) => !(q.tags || []).includes(`hear:${postId}`));
      if (had.side && had.sideAmount && had.week === s.week) applyDelta(s, { path: had.side === 'own' ? 'caucus' : 'whip', amount: -had.sideAmount, reason: 'Hear, hear withdrawn', kind: 'system', noCurve: true });
      delete p.hears[postId];
      this.changed();
      return { ok: true, on: false };
    }
    if (had) return { ok: true, on: true, regard: had.regard || 0, side: had.side || null, sideAmount: had.sideAmount || 0 };
    const c = authorId && authorId !== p.id ? npcCard(s, this.world, authorId) : null;
    const week = Object.values(p.hears).filter((h) => h.week === s.week);
    // what the post speaks for: its author's party, and the live issue the thread is about (settled at the turn's end)
    const iss = issueId || issueOfText(s, this.world, title)?.id || null;
    const rec = { week: s.week, authorId: c ? authorId : null, threadId, regard: 0, side: null, sideAmount: 0, party: c?.party || null, issueId: c?.party ? iss : null };
    if (c) {
      const other = !!(c.party && p.party && c.party !== p.party);
      if (week.filter((h) => h.authorId === authorId && h.regard).length < 2) {
        rec.regard = other ? 0.8 : 0.5;
        queueRegard(s, authorId, rec.regard, 'Said "Hear, hear!" to their post', { source: 'ai', salience: 1, tags: ['hear', `hear:${postId}`], isPublic: true });
      }
      const inCaucus = !!p.party && (!p.position || p.position === 'mp' || p.position === 'senator');
      if (inCaucus && c.party && week.filter((h) => h.side === (other ? 'other' : 'own')).length < 3) {
        rec.side = other ? 'other' : 'own';
        rec.sideAmount = applyDelta(s, other ? { path: 'whip', amount: -0.2, reason: 'Seen applauding the other side', kind: 'event', noCurve: true } : { path: 'caucus', amount: 0.15, reason: 'Hear, hear for a colleague', kind: 'event' });
      }
    }
    p.hears[postId] = rec;
    this.changed();
    return { ok: true, on: true, regard: rec.regard, side: rec.side, sideAmount: rec.sideAmount, name: c?.name || null, party: rec.party, issueId: rec.issueId };
  }
  /**
   * "Shame!" on someone's post: the public heckle, the mirror of "Hear, hear!". Toggles. It costs the author's regard
   * for the player (twice per author per week counts; the weekly regard cap applies). Heckling a colleague of one's
   * own party is noticed by the whip; heckling the other side is noticed by the Gallery, a little. Three effects a
   * week count either way; the turn report lists them.
   * @returns {{ok: boolean, on?: boolean, regard?: number, side?: 'own'|'other'|null, sideAmount?: number, name?: string}}
   */
  shame({ postId, authorId = null, threadId = null, on = true } = {}) {
    const s = this.state, p = s.player;
    if (!postId) return { ok: false };
    p.shames ||= {};
    const had = p.shames[postId];
    if (!on) {
      if (!had) return { ok: true, on: false };
      s.pendingRegard = (s.pendingRegard || []).filter((q) => !(q.tags || []).includes(`shame:${postId}`));
      if (had.side && had.sideAmount && had.week === s.week) applyDelta(s, { path: had.side === 'own' ? 'whip' : 'press', amount: -had.sideAmount, reason: '"Shame!" withdrawn', kind: 'system', noCurve: true });
      delete p.shames[postId];
      this.changed();
      return { ok: true, on: false };
    }
    if (had) return { ok: true, on: true, regard: had.regard || 0, side: had.side || null, sideAmount: had.sideAmount || 0 };
    const c = authorId && authorId !== p.id ? npcCard(s, this.world, authorId) : null;
    const week = Object.values(p.shames).filter((h) => h.week === s.week);
    const rec = { week: s.week, authorId: c ? authorId : null, threadId, regard: 0, side: null, sideAmount: 0, party: c?.party || null };
    if (c) {
      const own = !!(c.party && p.party && c.party === p.party);
      if (week.filter((h) => h.authorId === authorId && h.regard).length < 2) {
        rec.regard = own ? -0.8 : -0.6;
        queueRegard(s, authorId, rec.regard, 'Cried "Shame!" at their post', { source: 'ai', salience: 2, tags: ['shame', `shame:${postId}`], isPublic: true });
      }
      if (week.filter((h) => h.side).length < 3) {
        rec.side = own ? 'own' : 'other';
        rec.sideAmount = applyDelta(s, own ? { path: 'whip', amount: -0.3, reason: 'Heckled a colleague of your own party', kind: 'event', noCurve: true } : { path: 'press', amount: -0.1, reason: 'A heckler, the Gallery noted', kind: 'event', noCurve: true });
      }
    }
    p.shames[postId] = rec;
    this.changed();
    return { ok: true, on: true, regard: rec.regard, side: rec.side, sideAmount: rec.sideAmount, name: c?.name || null, party: rec.party };
  }
  setVote(voteId, choice) {
    if (!VOTES.has(choice)) return { ok: false, error: 'Unknown vote.' };
    if (this.state.player.position && this.state.player.position !== 'mp') return { ok: false, error: 'Only Members of Parliament vote in the House.' };
    const v = this.state.house.pendingVotes.find((x) => x.id === voteId);
    if (!v) return { ok: false, error: 'No such vote pending.' };
    v.playerVote = choice;
    this.changed();
    // the line the member was shown (house.partyLine): off it is off it, whichever side of the House
    const line = partyLine(this.state, v);
    return { ok: true, vote: choice, line, offLine: line !== 'free' && choice !== line };
  }
  /** Talks for a supply-and-confidence agreement with an opposition party (or, as an opposition leader, the offer of one's own). */
  seekAccord(party, term = null) { const r = seekAccordC(this.state, this.world, party, term); this.changed(); return r; }
  pinPage(week, outletId) {
    const sb = this.state.press.scrapbook;
    if (!sb.some((x) => x.week === week && x.outletId === outletId)) sb.push({ week, outletId });
    this.changed();
    return { ok: true };
  }

  // -------------------------------------------------------------------------------------------- the week
  /** Commit and resolve the week. @returns {Promise<WrapView>} */
  async endWeek(opts = {}) {
    this.requireOpen();
    await this.midway(() => this._writeTurn(opts));
    return wrapView(this.state, this.world, this.state.week);
  }
  /**
   * What was done at the desk is saved first, and nothing is saved again until the desk has the turn whole: a page closed
   * before that comes back to the desk as it stood, and one closed while the game master writes, to the finished turn.
   */
  async midway(write) {
    await this.flushAutosave();
    this.midTurn = true;
    let r = null;
    try { r = await write(); } finally { this.midTurn = false; }
    await this.autosave();
    this.changed();
    return r;
  }
  /**
   * Write the turn. `whole`: a fortnight of the new desk, which is never cut to one week. It stops in its middle for a
   * count, or for a day the player must be there for, and says so; called again, it goes on from its second week.
   */
  async _writeTurn({ onProgress = null, hold = false, whole = false } = {}) {
    let first = this.state.desk?.half ? this.state.lastWrap : null;
    if (!first) {
      // owner feedback 7 Dec: a turn covers two weeks. The plan stands for both; the second week runs on its own
      // unless something next week needs the player (a stop: a set piece, a confidence vote, a deadline, the leader).
      const pair = whole || this.pairsNext({ hold });
      const r = await resolveWeek(this.state, this.world, { hold, onProgress });
      this.state = r.state;
      if (pair && !this.state.ending && (whole || !r.resolve.menaces.surfaced.length)) {
        first = r.wrap;
        this.openSecondWeek();
        if (whole) {
          this.state.desk.half = { week: first.week, seen: null, stop: null };
          const stop = this.pauseHere();
          if (stop) return stop;
        }
      }
    }
    if (first) {
      const r2 = await resolveWeek(this.state, this.world, { onProgress, bundle: [first.week], half: 2 });
      this.state = r2.state;
      const w = this.state.lastWrap;
      w.turnWeeks = [first.week, w.week];
      for (const k of ['anchors', 'divisions', 'milestones', 'crossings', 'objectives', 'promises', 'rivalNews', 'beats', 'institutions', 'playerPosts']) w[k] = [...(first[k] || []), ...(w[k] || [])];
      if (first.applause || w.applause) w.applause = { week: w.week, received: [...(first.applause?.received || []), ...(w.applause?.received || [])], given: [...(first.applause?.given || []), ...(w.applause?.given || [])], side: [...(first.applause?.side || []), ...(w.applause?.side || [])], lines: [...(first.applause?.lines || []), ...(w.applause?.lines || [])] };
      w.sources = [...(first.sources || []), ...(w.sources || [])];
      w.work = [...(first.work || []), ...(w.work || [])];
      w.election = w.election || first.election;
      w.debrief = w.debrief || first.debrief;
      w.chapter = w.chapter || first.chapter;
      w.firstWeek = { week: first.week, summary: first.summary, net: first.net, ledger: first.ledger };
    }
    if (this.state.desk?.half) this.state.desk.half = null;
    endOfFortnight(this.state, this.world);
    // the turn is finished and written up, and saved so; now the game master is asked about it, once, for the pieces
    // that count most. Whoever closes the page while that is being written comes back to the finished turn.
    await tellTurn(this.state, this.world, this.gm, { wraps: first ? [first, this.state.lastWrap] : [this.state.lastWrap], onProgress, onDesk: () => { this.midTurn = false; return this.autosave(); } });
    for (const m of this.state.lastWrap.milestones || []) this.emit('milestone', m);
    for (const x of this.state.lastWrap.anchors || []) if (x.fired) this.emit('wire', { text: x.outcome || x.title, urgent: true });
    for (const x of this.state.lastWrap.institutions || []) if (x.urgent) this.emit('wire', { text: x.text, urgent: false });
    return null;
  }
  /** The second week of a turn opens on its own: the diary stays as it was pencilled. */
  openSecondWeek() {
    const p = this.state.player;
    const plan = (p.hours.plan || []).map((a) => ({ ...a }));
    const accept = [...(p.acceptBlocks || [])], skip = [...(p.skipBlocks || [])];
    beginWeek(this.state, this.world);
    if (!p.hours.plan.length) p.hours.plan = plan.filter((a) => !ACTIVITIES[a.activityId]?.writes && validatePlan(this.state, this.world, [a]).ok);
    p.acceptBlocks = accept; p.skipBlocks = skip;
  }
  /** Whether this turn will also run next week (a two-week turn). */
  pairsNext({ hold = false } = {}) {
    const s = this.state;
    if (hold || (s.settings.turnWeeks ?? 2) < 2 || s.ending || s.desk?.half) return false;
    const n = s.week + 1;
    if (stopConditions(s, this.world, n).length) return false;
    if (playerNeeded(s, this.world, n)) return false;
    // any party's policy convention is a weekend to be at or to watch: its week opens on its own
    if ((s.conventions?.list || []).some((c) => !['held', 'cancelled'].includes(c.status) && c.week === n && c.host)) return false;
    return true;
  }
  holdWeek(opts = {}) { return this.endWeek({ ...opts, hold: true }); }
  /** After reading the wrap: open the next week. */
  nextWeek() {
    if (this.state.phase !== 'wrap') throw new Error('Finish this week first.');
    if (this.state.ending) return this.view('ending');
    beginWeek(this.state, this.world);
    this.changed();
    return this.view('desk');
  }
  /** From a wrap, fast-forward a recess batch. @returns {Promise<{weeks, stopReason, wrap}>} */
  async fastForward({ onProgress = null, maxWeeks = 12 } = {}) {
    if (this.state.phase !== 'wrap') throw new Error('Fast-forward starts from a wrap.');
    return this.runOn({ weeks: maxWeeks, keeper: 'office', onProgress });
  }
  async runOn({ weeks, keeper, onProgress = null }) {
    const r = await ffBatch(this.state, this.world, { weeks, keeper, gm: this.gm, onProgress, onDesk: (s) => { this.state = s; return this.autosave(); } });
    this.state = r.state;
    this.lastFF = { weeks: r.weeks, stopReason: r.stopReason, lapsed: r.lapsed || [] };
    await this.autosave();
    this.changed();
    return { weeks: r.weeks, stopReason: r.stopReason, wrap: r.weeks.length ? wrapView(this.state, this.world, this.state.week) : null };
  }

  // -------------------------------------------------------------------------------------------- the desk (steps.js)
  // The new rules, one line for each thing a player can do (GAME-DIRECTION.md Appendix 3). A module answers, never the
  // screen; in a game with the old rules nothing is asked and nothing is open.
  /** Say what was done, once the desk has it. */
  did(r) { if (r?.ok !== false) this.changed(); return r; }
  /** The desk of this fortnight: the shape `sheet`. (view('desk') is the old one, with another shape.) */
  desk() { return this.view('sheet'); }
  answer(askId, how) { this.requireOpen(); return this.did(asksC.answer(this.state, this.world, askId, how)); }
  takeFolder(id) { this.requireOpen(); return this.did(claimsC.takeFolder(this.state, this.world, id)); }
  clearDiary() { this.requireOpen(); return this.did(claimsC.clearDiary(this.state, this.world)); }
  setClaim(claim, hours) { this.requireOpen(); return this.did(claimsC.give(this.state, this.world, claim, hours)); }
  settleWord(id, how) { this.requireOpen(); return this.did(wordC.answer(this.state, this.world, id, how)); }
  setAim(aim) { return this.did(nextC.setAim(this.state, this.world, aim)); }
  /** A vote in the House or a small count, in one shape; null when nothing is counted under that name. */
  count(id) { return keeperOf(this.state, id).view(this.state, this.world, id); }
  countMove(id, who, m = {}) { this.requireOpen(); return this.did(keeperOf(this.state, id).move(this.state, this.world, id, who, m)); }
  countNight(id) { this.requireOpen(); return this.did(keeperOf(this.state, id).night(this.state, this.world, id)); }
  bells(id) { return keeperOf(this.state, id).bells(this.state, this.world, id); }
  declare(voteId, how) { this.requireOpen(); return this.did(countC.declare(this.state, this.world, voteId, how)); }
  lastCall(how) { this.requireOpen(); return this.did(countC.lastCall(this.state, this.world, how)); }
  /**
   * End the fortnight, both weeks of it. Returns the morning page; or {pause, kind, line, week} when a count, or a day the
   * player has a part in, falls inside it: once that is played, this is called again and the fortnight goes on.
   */
  endFortnight(o = {}) {
    // pressed twice, it is ended once: whoever asks while the turn is being written is given that turn
    return (this.closing ||= this._endFortnight(o).finally(() => { this.closing = null; }));
  }
  async _endFortnight({ onProgress = null } = {}) {
    this.requireOpen();
    if (!newWeek(this.state)) { await this.endWeek({ onProgress }); return this.morning(); }
    const stop = this.pauseHere();
    if (stop) { this.changed(); return stop; }
    const paused = await this.midway(() => this._writeTurn({ onProgress, whole: true }));
    return paused || this.morning();
  }
  /** What the open week stops for, once (steps.js pauseFor): a count until it is played, a day until it has been shown. */
  pauseHere() {
    const half = this.state.desk.half, stop = pauseFor(this.state, this.world, { half: half ? 2 : 1 });
    if (half) { half.stop = stop; if (stop?.kind === 'day') half.seen = stop.week; }
    return stop;
  }
  /** A fortnight that stands still in its middle, for whoever opens the game there: what it waits for, or null. */
  paused() { return this.state.desk?.half?.stop || null; }
  /** The morning after: the shape `morning`. */
  morning() { return morningC.page(this.state, this.world); }
  /** Better words for a turn, when they come late: laid down only if that turn is still the last one. */
  words(turnId, texts) { const done = morningC.words(this.state, turnId, texts); if (done) this.changed(); return done; }
  rooms() { return argueC.rooms(this.state, this.world); }
  room(id) { return argueC.room(this.state, this.world, id); }
  argue(roomId, o = {}) { this.requireOpen(); return this.did(argueC.argue(this.state, this.world, roomId, o)); }
  opening(choice) { return this.did(openingC.choose(this.state, this.world, choice)); }
  /** Run on to a week, with somebody keeping the diary: 'office' (the aides' standing orders) or null (nobody). */
  async forward({ to = null, keeper = null, onProgress = null } = {}) {
    if (this.state.phase !== 'wrap') throw new Error('Running on starts from the morning page.');
    return this.runOn({ weeks: to == null ? 12 : Math.max(0, to - this.state.week), keeper, onProgress });
  }

  // -------------------------------------------------------------------------------------------- housekeeping
  async save(slot = this.slot) { return saveGame(this.store, this.state, { slot, savedAt: this.now ? this.now() : null }); }
  async autosave() { if (this.noAutosave || this.midTurn) return null; try { return await this.save(this.slot); } catch { return null; } }
  async exportFile() { return exportFile(this.state, { savedAt: this.now ? this.now() : null }); }
  setGmMode(m) { this.gm.setMode?.(m); this.state.settings.gmMode = m; prefs.set('gmMode', m); this.changed(); }
  gmStatus() { return this.gm.status ? this.gm.status() : { mode: 'desk', online: false }; }
  /** Ask the server now whether the AI game master is available (GET /health, then a session and the GM ink). */
  async probeGm() { const st = this.gm.probe ? await this.gm.probe() : this.gmStatus(); this.changed(); return st; }
  async gmQuota() { const q = this.gm.quota ? await this.gm.quota() : null; this.changed(); return q; }
  settings(patch = {}) {
    const s = this.state.settings;
    for (const [k, v] of Object.entries(patch || {})) s[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(s[k] || {}), ...v } : v;
    this.changed();
    return { ...s };
  }
  // -------------------------------------------------------------------------------------------- continuity
  /** Cross the floor to another party ('OTH': sit as an independent). */
  crossFloor(to) { const r = cross(this.state, this.world, to); this.changed(); return r; }
  /** Party membership (owner, 7 Dec): the Party page's view (null for the Gallery), and every action on it. */
  party() { return partyView(this.state, this.world); }
  partyHistory() { return partyHistory(this.state, this.world); }
  partyAct(act, args = {}) { const r = partyDo(this.state, this.world, act, args); this.changed(); return r; }
  /** Leadership races: the view, endorse a candidate, or run. */
  races() { return racesView(this.state, this.world); }
  endorse(candidateId) { const r = endorseC(this.state, this.world, candidateId); this.changed(); return r; }
  /** Seeking a nomination (batch 5): the door (what it costs; null for a member or candidate), and the step itself. */
  // -------------------------------------------------------------------------------------------- the ministry (careers batch 6)
  /** The cabinet page: the player's place in the ministry, the department's bills, the table, the shuffles, a PM's builder. */
  cabinet() { return cabinetC.cabinetView(this.state, this.world); }
  /** A minister leads a bill of the department ('lead', billId); a Prime Minister names a minister ('appoint', title, npcId). */
  cabinetAct(act, arg = null, arg2 = null) {
    const s = this.state, w = this.world;
    let r;
    if (act === 'lead') r = cabinetC.leadBill(s, w, arg);
    else if (act === 'appoint') r = cabinetC.appointMinister(s, w, arg, arg2);
    else r = { ok: false, error: 'Not something a minister can do.' };
    this.changed();
    return r;
  }
  // -------------------------------------------------------------------------------------------- the leader's office (careers batch 6)
  /** The leader's office: critics, the opposition day, non-confidence, the caucus chair, the tour (null unless the player leads). */
  /** Change careers (careerchange.js): the choices and what leaving costs; then the move itself. */
  careerChoices() { return careerC.careerChoices(this.state, this.world); }
  changeCareer(to, opts = {}) { this.requireOpen(); const r = careerC.changeCareer(this.state, this.world, to, opts); if (r.ok) this.changed(); return r; }
  /** A rival outlet's offer: accept or decline (careers batch 6, ladders.js). */
  answerOffer(id, how) { const r = laddersC.answerOffer(this.state, this.world, id, how); if (r.ok) this.changed(); return r; }
  leader() { if (leaderC.ensureLeaderOffice(this.state, this.world)) this.changed(); return leaderC.leaderView(this.state, this.world); }
  /** 'critic' (file, npcId), 'oppday' (issueId), 'nonconfidence', 'chair' (tone), 'tour' (region). */
  leaderAct(act, arg = null, arg2 = null) {
    const s = this.state, w = this.world;
    let r;
    if (act === 'critic') r = leaderC.appointCritic(s, w, arg, arg2);
    else if (act === 'oppday') r = leaderC.pickOppositionDay(s, w, arg);
    else if (act === 'nonconfidence') { this.requireOpen(); r = leaderC.moveNonConfidence(s, w); }
    else if (act === 'chair') { this.requireOpen(); r = leaderC.chairCaucus(s, w, arg); }
    else if (act === 'tour') { this.requireOpen(); r = leaderC.leaderTour(s, w, arg); }
    else r = { ok: false, error: 'Not something a leader does.' };
    this.changed();
    return r;
  }
  nominationDoor() { return office.nominationDoor(this.state, this.world); }
  seekNomination(ridingId = null) { const r = office.seekNomination(this.state, this.world, ridingId); if (r.ok) office.amendProposal(this.state, this.world); this.changed(); return r; }
  /** Run in a called by-election (a seatless player only). */
  contestBy(ridingId, { confirm = false } = {}) { const r = contestByElection(this.state, this.world, ridingId, { confirm }); if (r.ok) office.amendProposal(this.state, this.world); this.changed(); return r; }
  enterRace() { const r = runC(this.state, this.world); this.changed(); return r; }
  // -------------------------------------------------------------------------------------------- live scenes
  /** Scenes to watch or play: 'civic' (a mayor's or provincial member's own election), 'senate' (a senator's chamber; liveAct('senate', act, arg, how)), 'qp' (arg: a week of this turn, default this week), 'race' (arg: race id), 'campaign', 'nomination', 'seat' (a seatless leader's way into the House), 'now' (what is on this week). */
  live(kind, arg = null) {
    const s = this.state, w = this.world;
    if (kind === 'qp') return liveScenes.qpScene(s, w, { week: arg != null && arg !== '' ? +arg : null, runsOn: this.runsOn() });
    if (kind === 'race') return liveScenes.raceScene(s, w, arg);
    if (kind === 'campaign') return liveScenes.campaignScene(s, w);
    if (kind === 'nomination') return liveScenes.nominationScene(s, w);
    if (kind === 'seat') return liveScenes.seatScene(s, w);
    if (kind === 'by') return liveScenes.byScene(s, w, arg || null);
    if (kind === 'convention') return convScenes.convScene(s, w, arg);
    if (kind === 'civic') return civicScene(s, w);
    if (kind === 'senate') return senateScene(s, w);
    return liveScenes.liveNow(s, w, { runsOn: this.runsOn() });
  }
  /** Whether the open turn also runs next week (pairsNext), for the scenes and the Order Paper: only while a turn is open. */
  runsOn() {
    const s = this.state;
    if (newWeek(s)) return s.phase === 'open' && !s.ending && !s.desk?.half;       // a fortnight of the new desk is never cut
    try { return s.phase === 'open' && this.pairsNext(); } catch { return false; }
  }
  /** The player's part in a scene. kind as above; act and arg depend on the scene. Returns {ok, text?, effects?, error?}. */
  liveAct(kind, act, arg = null, id = null) {
    const s = this.state, w = this.world;
    let r;
    if (kind === 'qp') { this.requireOpen(); r = liveScenes.qpAct(s, w, act, { week: arg != null && arg !== '' ? +arg : null, runsOn: this.runsOn() }); }
    else if (kind === 'race') r = liveScenes.raceAct(s, w, id, act, arg);
    else if (kind === 'campaign') r = liveScenes.campaignAct(s, w, act, arg);
    else if (kind === 'nomination') r = liveScenes.nominationAct(s, w, act, arg);
    else if (kind === 'seat') r = liveScenes.seatAct(s, w, act, arg);
    else if (kind === 'by') r = liveScenes.byAct(s, w, arg, act);
    else if (kind === 'convention') r = convScenes.convAct(s, w, id, act, arg);
    else if (kind === 'civic') { this.requireOpen(); r = civicAct(s, w, act); }
    else if (kind === 'senate') { this.requireOpen(); r = senateAct(s, w, act, arg, id); }
    else r = { ok: false, error: 'No such scene.' };
    this.changed();
    return r;
  }
  // -------------------------------------------------------------------------------------------- policy conventions
  /** A party's policy convention as the player sees it now (id: a convention, a party, or nothing for the player's own). */
  convention(id = null) { return convScenes.convScene(this.state, this.world, id); }
  /** The player's move in a convention: the bid, the resolutions, the organising, the three days, the decision after. */
  conventionAct(id, act, arg = null, arg2 = null) { const r = convScenes.convAct(this.state, this.world, id, act, arg, arg2); this.changed(); return r; }
  /** A staff draft of a convention piece ('pitch' | 'resolution' | 'floor' | 'speech') for the player to rewrite. */
  conventionDraft(id, what, opts = {}) { return convScenes.writeDraft(this.state, this.world, id, what, opts); }
  /** Write a convention piece and have it judged like any other writing; its band then does its work in the convention. */
  async conventionWrite(id, what, text, opts = {}, { onDelta = null } = {}) {
    const s = this.state, w = this.world;
    const chk = convScenes.writeCheck(s, w, id, what, opts);
    if (!chk.ok) return chk;
    const clean = String(text || '').trim();
    if (wordCount(clean) < chk.min) return { ok: false, error: `Write at least ${chk.min} words, or use the staff's draft as it stands.` };
    if (chk.hours > freeHoursOf(s) + 1e-9) return { ok: false, error: `Needs ${chk.hours} free hours this week.` };
    const docId = this.newDocument(chk.kind, { target: id, issue: chk.issue });
    const res = await this.submitDocument(docId, { text: clean, title: opts.title || '' }, { onDelta });
    if (res.error) return { ok: false, error: res.error };
    const r = convScenes.writeApply(s, w, id, what, res.band || 'desk', clean, opts);
    this.changed();
    return { ...r, judged: res };
  }
  /**
   * Retire (or kill off) the character and carry on in the same world with a new one, built from creation choices.
   * mode: 'retire' | 'death'. The game moves on a week as the new character takes up the story.
   */
  /**
   * End the character's part in the story by the player's own choice (the Home menu): 'retire' or 'death'. The
   * obituary or valedictory goes on the page; nothing else changes until a new character is chosen (succeed), and a
   * chosen ending can be taken back before then (cancelEnding).
   */
  endCharacter(mode = 'retire') { const e = obit.endCharacter(this.state, this.world, mode === 'death' ? 'death' : 'retire', { chosen: true }); this.changed(); return e; }
  cancelEnding() { const r = obit.cancelEnding(this.state); this.changed(); return r; }
  async succeed(choices, { mode = 'retire' } = {}) {
    const anew = newWeek(this.state);
    withGameYear(yearOf(this.state), () => retireC(this.state, this.world, choices, { mode }));
    if (anew) startOver(this.state, this.world);
    this.lastFF = null;
    // the hand-over takes a full turn: with two-week turns the new character starts where a turn starts
    if ((this.state.settings.turnWeeks ?? 2) >= 2 && this.state.week % 2 === 0 && !this.state.ending) { await this.holdWeek(); if (!this.state.ending) this.nextWeek(); }
    if (anew) firstDay(this.state, this.world);
    // the arrival is dated the week the new character actually starts (after any turn alignment above)
    const arr = this.state.arrivals?.[this.state.arrivals.length - 1];
    if (arr && arr.id === this.state.player.id && arr.successor) { arr.week = this.state.week; arr.date = this.state.date || arr.date; }
    await this.autosave();
    this.changed();
    return this.view('desk');
  }
  setLook(look) { this.state.player.look = look && typeof look === 'object' ? { ...look } : null; this.changed(); return { ok: true }; }
  /** The slogan on the player's campaign poster (cosmetic: it moves no number). */
  setSlogan(text) { const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 48); this.state.player.slogan = t || null; this.changed(); return { ok: true, slogan: t }; }
  // -------------------------------------------------------------------------------------------- the backstory
  /** The life on the Career page: the biography and what is waiting on it, the timeline, the record and why it matters. */
  backstory() { return this.inYear(() => backstory.backstoryView(this.state, this.world)); }
  /** The player rewrote the biography by hand (kept: never overwritten by later choices). */
  setBiography(text) { const r = this.inYear(() => backstory.setBiography(this.state, this.world, text)); this.changed(); return r; }
  /** Take ('all': rewrite everything from the answers) or decline the offered update of an edited paragraph. */
  resolveBiography(key, accept = true) { const r = this.inYear(() => backstory.resolveBiography(this.state, this.world, key, accept)); this.changed(); return r; }
  /** Add an office to the backstory (it must fit what has already happened); fix one already told; answer a question left open. */
  addToRecord(entry) { const r = this.inYear(() => backstory.addToRecord(this.state, this.world, entry)); this.changed(); return r; }
  amendRecord(id, patch) { const r = this.inYear(() => backstory.amendRecord(this.state, this.world, id, patch)); this.changed(); return r; }
  answerLater(patch) { const r = this.inYear(() => backstory.answerLater(this.state, this.world, patch)); this.changed(); return r; }
  milestones() { return this.state.milestones.map((m) => milestoneView(this.world, m)).filter(Boolean); }
}
function safe(f, d) { try { return f(); } catch { return d; } }
