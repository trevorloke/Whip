#!/usr/bin/env node
// Builds the C4 play-content files (ARCH §4.2, §16 C4) from tools/content/*.mjs and cross-checks them:
//   archetypes.json creation-text.json cards.json storylets.json arcs.json event-templates.json outlets.json
//   pollsters.json templates-text.json canned-lines.json cartoon-captions.json milestones.json lexicon.json
// Usage: node tools/build-play.mjs   (exits 1 if a cross-check fails)
import { data, writeData } from './lib.mjs';
import { ARCHETYPES, CREATION_TEXT } from './content/creation.mjs';
import { CARDS, TEMPTATION_SCHEMA, STORYLETS, SURFACING_FRAMES, STORYLINES, ARCS, EVENT_TEMPLATES } from './content/deck.mjs';
import { OUTLETS, POLLSTERS, TEMPLATES_TEXT, CARTOON_CAPTIONS, MILESTONES, LEXICON } from './content/press.mjs';
import { CANNED, ARCHETYPE_MAP } from './content/canned.mjs';
import { realHit, REAL_POLLSTERS } from './real-names.mjs';
import * as R from '../engine/rules/creation.js';

const problems = [];
const bad = (m) => problems.push(m);
const CONF_TAGS = new Set(['firm', 'fairly_sure', '?', 'est', 'design', 'template']);
/** "fairly_sure (note…)" → {conf: 'fairly_sure', confNote: 'note…'}; a bare tag stays as is. */
function splitConf(o) {
  if (typeof o.conf !== 'string') return o;
  const m = o.conf.match(/^(firm|fairly_sure|\?|est|design|template|fictional)(?=\s|$)\s*(?:\((.*)\))?\s*(.*)$/s);
  if (!m) return o;
  const note = [m[2], m[3]].filter(Boolean).join(' ').trim();
  return { ...o, conf: m[1], ...(note ? { confNote: note } : {}) };
}

// ------------------------------------------------------------------ reference data
const ridings = data('ridings.json');
const ridingById = Object.fromEntries(ridings.map((r) => [r.id, r]));
const fx = data('npcs-fictional.json');
const ficIds = new Set((fx.people || []).map((p) => p.id));
const coreIds = new Set(data('npcs-core.json').map((p) => p.id));
const anchors = data('anchors-1979.json');
const anchorIds = new Set(anchors.map((a) => a.id));

// ------------------------------------------------------------------ BP (independent of engine/creation.js, from the rules tables)
function bpOf(c) {
  const lines = [];
  const r = ridingById[c.ridingId];
  if (r && c.startMode === 'backbench') lines.push(['riding', R.RIDING_PRICE[r.margin] ?? 0]);   // outsiders hold no seat
  lines.push(['prior', R.PRIOR_SERVICE[c.priorService || 'first']?.bp ?? NaN]);
  for (const a of R.ATTRS) lines.push([a, R.ATTR_COST[c.attrs?.[a] ?? 3]]);
  for (const [l, v] of Object.entries(c.lang || {})) if (l !== (c.native || 'en')) lines.push([l, R.LANG_COST[v]]);
  (c.background || []).forEach((b, i) => lines.push([b, i ? 2 : R.BACKGROUNDS[b]?.bp ?? NaN]));
  for (const t of c.traits || []) lines.push([t, R.TRAITS[t]?.bp ?? NaN]);
  for (const b of c.baggage || []) lines.push([b, -(R.BAGGAGE[b]?.refund ?? NaN)]);
  for (const s of c.skills || []) lines.push([s.id || s, R.SKILLS[s.id || s]?.bp ?? NaN]);
  return lines.reduce((s, [, v]) => s + v, 0);
}

// ------------------------------------------------------------------ archetypes
const archetypes = ARCHETYPES.map((a) => {
  const c = a.choices;
  const r = ridingById[c.ridingId];
  const spent = bpOf(c);
  const budget = R.START_MODES[c.startMode]?.bp ?? NaN;
  if (!r) bad(`archetype ${a.id}: unknown riding ${c.ridingId}`);
  else if (c.startMode === 'backbench' && r.winner1979 !== a.party) bad(`archetype ${a.id}: ${c.ridingId} was won by ${r.winner1979}, not ${a.party}`);
  if (c.startMode === 'backbench' && r?.locked) bad(`archetype ${a.id}: ${c.ridingId} is locked (${r.lockReason})`);
  if (!(spent <= budget)) bad(`archetype ${a.id}: ${spent} BP over the ${c.startMode} budget ${budget}`);
  const pos = (c.traits || []).filter((t) => R.TRAITS[t]?.kind === '+').length, neg = (c.traits || []).length - pos;
  if (pos > R.TRAIT_LIMITS.positive || neg > R.TRAIT_LIMITS.negative) bad(`archetype ${a.id}: trait limits`);
  for (const k of ['background', 'traits', 'baggage']) for (const x of c[k] || []) if (!({ background: R.BACKGROUNDS, traits: R.TRAITS, baggage: R.BAGGAGE })[k][x]) bad(`archetype ${a.id}: unknown ${k} ${x}`);
  for (const x of c.ambitions || []) if (!R.AMBITIONS[x]) bad(`archetype ${a.id}: unknown ambition ${x}`);
  const lowered = R.ATTRS.filter((k) => (c.attrs?.[k] ?? 3) < 3).length;
  if (lowered > R.ATTR_MAX_LOWERED) bad(`archetype ${a.id}: ${lowered} attributes lowered`);
  const band = R.AGE.bands.find((b) => c.age >= b.from && c.age <= b.to);
  if (!band || c.attrs.stamina > band.staminaCap) bad(`archetype ${a.id}: stamina over the age cap`);
  const refund = (c.baggage || []).reduce((s, b) => s + (R.BAGGAGE[b]?.refund || 0), 0);
  if (refund > R.BAGGAGE_LIMITS.maxRefund) bad(`archetype ${a.id}: baggage refund ${refund}`);
  if (a.enabled && (a.party !== 'PC' || c.startMode !== 'backbench')) bad(`archetype ${a.id}: only PC backbench archetypes may be enabled in M1a`);
  return { ...a, bp: { spent, budget } };
});
if (archetypes.filter((a) => a.enabled).length !== 3) bad('expected exactly 3 enabled archetypes');

// ------------------------------------------------------------------ creation-text: echoes must equal the rules
const echo = (label, a, b) => { if (a !== b) bad(`creation-text ${label}: text says ${a}, rules say ${b}`); };
for (const [k, v] of Object.entries(CREATION_TEXT.startModes)) echo(`startModes.${k}`, v.bp, R.START_MODES[k]?.bp);
for (const [k, v] of Object.entries(CREATION_TEXT.ridingPrice)) echo(`ridingPrice.${k}`, v.bp, R.RIDING_PRICE[k]);
echo('rareVoice', CREATION_TEXT.rareVoice.bp, -R.RARE_VOICE.refund);
for (const [k, v] of Object.entries(CREATION_TEXT.priorService)) echo(`priorService.${k}`, v.bp, R.PRIOR_SERVICE[k]?.bp);
for (const [k, v] of Object.entries(CREATION_TEXT.backgrounds)) echo(`backgrounds.${k}`, v.bp, R.BACKGROUNDS[k]?.bp);
for (const [k, v] of Object.entries(CREATION_TEXT.traits)) echo(`traits.${k}`, v.bp, R.TRAITS[k]?.bp);
for (const [k, v] of Object.entries(CREATION_TEXT.baggage)) { echo(`baggage.${k}`, v.bp, -R.BAGGAGE[k]?.refund); echo(`baggage.${k}.severity`, v.severity, R.BAGGAGE[k]?.severity); }
for (const [k, v] of Object.entries(CREATION_TEXT.skills)) echo(`skills.${k}`, v.bp, R.SKILLS[k]?.bp);
for (const k of Object.keys(R.BACKGROUNDS)) if (!CREATION_TEXT.backgrounds[k]) bad(`creation-text: no text for background ${k}`);
for (const k of Object.keys(R.TRAITS)) if (!CREATION_TEXT.traits[k]) bad(`creation-text: no text for trait ${k}`);
for (const k of Object.keys(R.BAGGAGE)) if (!CREATION_TEXT.baggage[k]) bad(`creation-text: no text for baggage ${k}`);
for (const k of Object.keys(R.SKILLS)) if (!CREATION_TEXT.skills[k]) bad(`creation-text: no text for skill ${k}`);
for (const k of R.FILES) if (!CREATION_TEXT.files[k]) bad(`creation-text: no text for file ${k}`);
const creationText = { conf: 'design (DESIGN §3); BP figures echo engine/rules/creation.js and are checked by tests/content', ...CREATION_TEXT, ambitions: { ...R.AMBITIONS } };

// ------------------------------------------------------------------ arcs, event templates, storylines, storylets, cards
const tplIds = new Set(EVENT_TEMPLATES.map((t) => t.id));
const arcIds = new Set(ARCS.map((a) => a.id));
const storylineIds = new Set(STORYLINES.map((s) => s.id));
for (const a of ARCS) {
  if (a.template && !tplIds.has(a.template)) bad(`arc ${a.id}: unknown template ${a.template}`);
  if (a.eligibility?.anchor && !anchorIds.has(a.eligibility.anchor)) bad(`arc ${a.id}: unknown anchor ${a.eligibility.anchor}`);
}
for (const t of EVENT_TEMPLATES) if (typeof t.arc === 'string' && !arcIds.has(t.arc)) bad(`template ${t.id}: unknown arc ${t.arc}`);
for (const s of STORYLINES) if (s.npcRef?.startsWith('fic_') && !ficIds.has(s.npcRef)) bad(`storyline ${s.id}: unknown npc ${s.npcRef}`);
const byBaggage = {};
for (const s of STORYLETS) {
  if (!R.BAGGAGE[s.baggageId]) bad(`storylet ${s.id}: unknown baggage ${s.baggageId}`);
  (byBaggage[s.baggageId] ||= []).push(s.id);
}
for (const b of Object.keys(R.BAGGAGE)) if ((byBaggage[b] || []).length < 2) bad(`baggage ${b}: fewer than 2 storylets`);
const cardIds = new Set();
for (const c of CARDS) {
  if (cardIds.has(c.id)) bad(`duplicate card ${c.id}`); cardIds.add(c.id);
  for (const ch of c.choices || []) {
    const o = ch.opens || {};
    if (o.arc && !arcIds.has(o.arc)) bad(`card ${c.id}: unknown arc ${o.arc}`);
    if (o.storyline && !storylineIds.has(o.storyline)) bad(`card ${c.id}: unknown storyline ${o.storyline}`);
    if (o.npc && !(ficIds.has(o.npc) || coreIds.has(o.npc))) bad(`card ${c.id}: unknown npc ${o.npc}`);
  }
}

// ------------------------------------------------------------------ outlets and the real-name blocklist
const outlets = splitConf({ ...OUTLETS, conf: 'fictional' });
const STYLES = new Set('broadsheet_classic broadsheet_modern tabloid french_daily weekly_local hebdo_local wire_telex monthly_magazine union_weekly tv_bulletin radio_open_line'.split(' '));
const outletIds = new Set(OUTLETS.outlets.map((o) => o.id));
for (const o of OUTLETS.outlets) {
  if (!STYLES.has(o.mastheadStyle)) bad(`outlet ${o.id}: masthead style ${o.mastheadStyle}`);
  for (const n of [o.name, o.show, o.network, o.networkName, o.gossipColumn, o.motto].filter(Boolean)) { const h = realHit(n); if (h) bad(`outlet ${o.id}: "${n}" matches real name "${h}"`); }
  for (const k of ['reporterId', 'anchorNpcId', 'columnistId']) if (o[k] && !ficIds.has(o[k])) bad(`outlet ${o.id}: unknown ${k} ${o[k]}`);
}
for (const v of OUTLETS.voices) {
  if (v.bylineNpcId && !ficIds.has(v.bylineNpcId)) bad(`voice ${v.voice_id}: unknown npc ${v.bylineNpcId}`);
  if (v.outlet.startsWith('O-') && !outletIds.has(v.outlet)) bad(`voice ${v.voice_id}: unknown outlet ${v.outlet}`);
}
for (const n of [OUTLETS.pollster.name, OUTLETS.pollster.fullName, OUTLETS.localPatterns.weekly.replace('{town} ', ''), OUTLETS.localPatterns.hebdo.replace(' de {town}', '')]) { const h = realHit(n); if (h) bad(`"${n}" matches real name "${h}"`); }
for (const id of [OUTLETS.pollster.directorNpcId, OUTLETS.cartoonist.npcId, OUTLETS.gossipColumn.columnistId]) if (!ficIds.has(id)) bad(`outlets: unknown npc ${id}`);

// ------------------------------------------------------------------ pollsters (array under `items`; engine/data.js arr())
const outletName = Object.fromEntries(OUTLETS.outlets.map((o) => [o.id, o.name]));
const PARTY_CLIENT = { PC: 'the PC party (private)', LIB: 'the Liberal party (private)', NDP: 'the NDP (private)' };
const pollsters = {
  conf: 'mixed: real firm names and founding years are tagged per firm; house effects, error and ratings are design',
  disclaimer: POLLSTERS.disclaimer,
  defaultDisplay: 'real',
  displayNote: POLLSTERS.displayNote.replace('default false until', 'engine default: real names (owner follow-up), with settings.realPollsters = false showing the fictional names; open until'),
  items: POLLSTERS.pollsters.map((p) => {
    const o = splitConf(p);
    if (o.fictionalName && realHit(o.fictionalName, REAL_POLLSTERS)) bad(`pollster ${p.id}: fictional name matches a real pollster`);
    if (!CONF_TAGS.has(o.conf)) bad(`pollster ${p.id}: conf ${o.conf}`);
    return { ...o, clientIds: p.clients, clients: p.clients.map((c) => outletName[c] || PARTY_CLIENT[c.replace('party:', '')] || c) };
  }),
  historicalReleases: POLLSTERS.historicalReleases,
  aggregate: POLLSTERS.aggregate,
};

// ------------------------------------------------------------------ canned lines
const MOODS = ['friendly', 'neutral', 'guarded', 'hostile'];
const INTENTS = ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting', 'will_leak'];
if (CANNED.length < 150) bad(`canned lines: ${CANNED.length} < 150`);
for (const m of MOODS) for (const i of INTENTS) if (!CANNED.some((l) => l.archetype === 'any' && l.lang === 'en' && l.mood === m && l.intent === i) && i !== 'will_leak') bad(`canned: no 'any' line for ${m} × ${i}`);
for (const l of CANNED) if (!MOODS.includes(l.mood) || !INTENTS.includes(l.intent)) bad(`canned: bad mood/intent ${l.mood}/${l.intent}`);
const seen = new Set();
for (const l of CANNED) { const k = `${l.archetype}|${l.lang}|${l.text}`; if (seen.has(k)) bad(`canned duplicate: ${l.text}`); seen.add(k); }

// ------------------------------------------------------------------ milestones
const ICONS = new Set('quill microphone gavel scroll handshake telephone typewriter maple_leaf ballot_box mace rosette newspaper camera key lamp bridge wharf train tractor fish hard_hat church pipe coffee'.split(' '));
const TESTS = new Set('doc_judged band_at_least pickup front_page clip_worthy maiden_speech maiden_question casework_cleared promises_kept regard_label scrum_survived speaker_intervention votes_attended_all french_doc objective_set_done post_won week_reached arc_done deal_struck thread_count'.split(' '));
for (const m of MILESTONES) {
  if (!ICONS.has(m.icon)) bad(`milestone ${m.id}: icon ${m.icon}`);
  if (!TESTS.has(m.test?.id)) bad(`milestone ${m.id}: test ${m.test?.id}`);
  if (m.title.split(/\s+/).length > 5) bad(`milestone ${m.id}: title over 5 words`);
  if (m.text.split(/\s+/).length > 20) bad(`milestone ${m.id}: text over 20 words`);
}
const fixtureMs = data('../tests/fixtures/data/milestones.json').map((m) => m.id);
for (const id of fixtureMs) if (!MILESTONES.some((m) => m.id === id)) bad(`milestone ${id} from the fixtures is missing`);

// ------------------------------------------------------------------ write
if (problems.length) { console.error(problems.map((p) => '  ✗ ' + p).join('\n')); console.error(`${problems.length} problem(s); nothing written`); process.exit(1); }
const W = (name, v) => { writeData(name, v); console.log(`  ${name}`); };
W('archetypes.json', archetypes);
W('creation-text.json', creationText);
W('cards.json', CARDS.map((c) => ({ conf: 'template', ...c })));
W('storylets.json', { conf: 'design (fictional baggage; DESIGN §3.8, §11.5)', items: STORYLETS, surfacing: SURFACING_FRAMES, storylines: STORYLINES, temptation: TEMPTATION_SCHEMA });
W('arcs.json', ARCS.map(splitConf));
W('event-templates.json', EVENT_TEMPLATES.map(splitConf));
W('outlets.json', outlets);
W('pollsters.json', pollsters);
W('templates-text.json', TEMPLATES_TEXT);
W('canned-lines.json', { conf: 'design', archetypeMap: ARCHETYPE_MAP, items: CANNED });
W('cartoon-captions.json', CARTOON_CAPTIONS);
W('milestones.json', MILESTONES);
W('lexicon.json', LEXICON);
console.log(`archetypes ${archetypes.length} (${archetypes.map((a) => `${a.id}:${a.bp.spent}/${a.bp.budget}`).join(' ')})`);
console.log(`cards ${CARDS.length}, storylets ${STORYLETS.length}, storylines ${STORYLINES.length}, arcs ${ARCS.length}, templates ${EVENT_TEMPLATES.length}, canned ${CANNED.length}, milestones ${MILESTONES.length}, outlets ${OUTLETS.outlets.length}, pollsters ${pollsters.items.length}`);
