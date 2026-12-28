// The news feed (ARCH §3 press.js, §8.2; DESIGN §9C, §11.2): Gallery Gossip with truth flags (about 2 true in 3),
// the Commentariat and the phone-in voices, the cartoon pick (scene and cast by code), front pages per outlet, the TV
// bulletin, the radio open-line show, the ticker, Hansard records, the player's story and the doorstep read. Code facts
// and the desk's words; when a turn has ended the GM's words are laid over a few of them (turnwords.js).
import { genIssues } from './issuegen.js';
import { hasRiding } from './home.js';
import { partyName, partyWord } from './parties.js';
import { issueLive } from './issues.js';
import { staleNames } from './history.js';
import { rngFor } from './rng.js';
import { longDate, longDateFr, weekStart, dowOf, addDays, isSitting } from './time.js';
import { BAGGAGE } from './rules/creation.js';
import { whoOf, outletRef } from './who.js';
import { card, isActive } from './npc.js';
import { fill, truncWords, cap1, words, lowerKeep, partyLong, seatsWord, sentences, firstSentence, quotableSentences, stripLead } from './util.js';
import { phraseKey } from './phrases.js';
import { pollsterName } from './polls.js';
import { situation, composeStory, composeColumn, composeLocal, specialStories, tvGraphics, composeBroadcast, lineOf, landed, quotesOf, ministerNamed, isDeath, PRIVATE_KINDS } from './copydesk.js';
import { issueInWords } from './applause.js';
import { pieceHeadline } from './writing.js';
import { pollingBrief } from './elections.js';
import { framedHeadlines, titledHeadlines } from './newsdesk.js';
import { announcedRate } from './bank.js';
import { voiceOf, isFrenchVoice, storyTier, storyRank, anchorCopy, anchorHeadlines, issueHeadlines, issueTvLine, gossipLine, ISSUE_FR, FR_BODY, storyFaces, frIssueBody, tvLeadIn, localLead, isLocalLeadHeadline, localLeadBody } from './newsdesk.js';

// a player with no riding hears from the whole country, a different town each time
const NO_HOME_TOWNS = ['Kamloops', 'Sudbury', 'Moncton', 'Brandon', 'Sherbrooke', 'Red Deer', 'Thunder Bay', 'Truro', 'Lethbridge', 'Rimouski', 'Kitchener', 'Prince George', 'Corner Brook', 'Moose Jaw', 'Kingston', 'Chicoutimi'];
const town = (world, state, i = 0) => (state.player.ridingDeferred ? NO_HOME_TOWNS[(state.week * 3 + (state.seed % 5) + i) % NO_HOME_TOWNS.length] : world.ridingById[state.player.ridingId].name.split(/[—–-]/)[0].trim());

// ------------------------------------------------------------------------------------------------ gossip
/** Pick ≤ 6 gossip items from seeds; truth flags by code (~2 in 3 true); the GM words them (truth not sent). */
export function pickGossip(state, world, seeds = []) {
  const rng = rngFor(state, 'gossip');
  const items = [];
  const seen = new Set();
  for (const s of seeds) {
    const key = `${s.about}|${s.angle}`;
    if (seen.has(key) || items.length >= 6) continue;
    seen.add(key);
    items.push({ gossip_id: `G-${state.week}-${items.length + 1}`, about: s.about || null, angle: truncWords(s.angle, 25), truth: s.truth ?? rng.chance(0.66), excerpt: s.excerpt || null, source: s.source || 'npc' });
  }
  const fb = (world.templates?.gossipFallbacks || []).filter((x) => !staleNames(state, world, typeof x === 'string' ? x : JSON.stringify(x)));
  while (items.length < 2 && fb.length) {
    const t = fb[(state.week + items.length) % fb.length];
    items.push({ gossip_id: `G-${state.week}-${items.length + 1}`, about: null, angle: truncWords(t, 25), truth: rng.chance(0.66), fallback: t, source: 'filler' });
  }
  state.press.gossip[state.week] = items;
  return items;
}

/**
 * Commentariat voices for the week (3–6): the columnists of the papers on this week's rack first (each page prints its
 * own columnist, never another paper's), one more from the regions, then a letter, the phone-in and the cartoon.
 */
export function commentaryVoices(state, world) {
  const voices = (world.voices || []).filter((v) => v.voice_id);
  const rng = rngFor(state, 'voices');
  const rack = outletsForWeek(state, world).map((o) => o.outlet_id);
  const cols = voices.filter((v) => v.kind === 'column');
  const own = cols.filter((v) => rack.includes(v.outlet));
  const others = rng.shuffle(cols.filter((v) => !rack.includes(v.outlet)));
  const pickCols = [...own.slice(0, 2), ...others].slice(0, 3);
  // the letter and the phone-in come from the riding's own paper and station: a player with no riding has neither
  const r = hasRiding(state.player) ? world.ridingById[state.player.ridingId] : null;
  const rest = voices.filter((v) => (r ? ['letter', 'callin', 'cartoon'] : ['cartoon']).includes(v.kind));
  return [...pickCols, ...rest].slice(0, 6).map((v) => ({
    voice_id: v.kind === 'callin' ? `V-openline-${r.id}` : v.voice_id, outlet: v.kind === 'callin' ? `${cap1(world.outletsRaw?.radioPattern?.showTitle || 'Morning open line')}, ${outletRef(state, world, `O-radio-${r.id}`).name}` : v.kind === 'letter' ? outletRef(state, world, `O-local-${r.id}`).name : (world.outletById?.[v.outlet]?.name || v.outlet),
    outletId: v.kind === 'letter' ? `O-local-${r.id}` : v.kind === 'callin' ? `O-radio-${r.id}` : v.outlet, stance: v.stance, kind: v.kind, bylineNpcId: v.bylineNpcId || null, lang: v.lang || (world.outletById?.[v.outlet]?.lang) || 'en',
  }));
}

// ------------------------------------------------------------------------------------------------ cartoons
const TOPIC_BY_WEEK = (w) => (w >= 26 && w <= 29 ? 'confidence' : w >= 19 && w <= 25 ? 'minority' : 'backbench');
const CARTOON_TOPIC = { economy: 'economy', energy: 'budget', house: 'minority', unity: 'minority', social: 'backbench', west: 'economy', atlantic: 'backbench', world: 'minority', local: 'backbench' };
/**
 * The cartoon pick (D30): a scene by the week's top story and the satire dial (never last week's scene); cast from
 * the week's newsmakers in the scene's slots; real people only in realSafe scenes. A mega story (the government
 * falls) brings its own scene and gag line.
 */
export function pickCartoon(state, world, { topic = null, newsmakers = [], story = null } = {}) {
  const dial = state.settings.content?.satire || 'sharp';
  const top = story ? topStory(world, [story]) : null;
  const spec = top?.copy?.cartoon || null;
  const tp = topic || spec?.topic || (story && !story.anchor ? CARTOON_TOPIC[story.topic] : null) || TOPIC_BY_WEEK(state.week);
  const scenes = (world.cartoonScenes || []).filter((s) => (s.satire || []).includes(dial));
  if (!scenes.length) return null;
  const rng = rngFor(state, 'cartoon');
  const last = new Set([state.press.cartoon?.[state.week - 1]?.sceneId, state.press.cartoon?.[state.week - 2]?.sceneId].filter(Boolean));
  const wanted = (spec?.scenes || []).map((id) => scenes.find((s) => s.id === id)).filter(Boolean);
  const byTopic = scenes.filter((s) => (s.topics || []).includes(tp) && !last.has(s.id));
  const scene = wanted[0] || rng.pick(byTopic.length ? byTopic : scenes.filter((s) => !last.has(s.id)).length ? scenes.filter((s) => !last.has(s.id)) : scenes);
  const pool = [...new Set([...newsmakers, state.government?.pm, state.parties?.LIB?.leaderId || world.partyLeaders?.LIB, state.player.id].filter(Boolean))].filter((id) => isActive(state, world, id) || (newsmakers.includes(id) && (spec || state.npcs[id]?.status !== 'dead'))); // no joke with a person who has just died
  const cast = [];
  for (const id of pool) {
    if (cast.length >= (scene.castSlots || 1)) break;
    const n = id === state.player.id ? state.player : card(state, world, id);
    if (n?.real && !scene.realSafe) continue;
    cast.push({ npcId: id, label: null });
  }
  const labels = scene.labelSlots || [];
  const LABEL_WORDS = { confidence: 'the confidence vote', budget: 'the budget', minority: 'the minority', backbench: 'the backbench', socred: 'six Créditistes', economy: 'interest rates' };
  const props = {};
  for (const ps of scene.propSlots || []) props[ps] = ps;
  const label = story && !story.anchor && story.title ? lowerKeep(story.title) : LABEL_WORDS[tp] || tp;
  let out = { sceneId: scene.id, topic: tp, cast, props, labels: Object.fromEntries(labels.map((l) => [l, label])), satire: dial, gag: spec?.caption?.[scene.id] || null };
  // a member who left, was put out, crossed the floor or decided a confidence vote is the week's cartoon (membership.js)
  const pc = state.membership?.cartoon;
  const pscene = pc && !pc.used && state.week - pc.week <= 1 ? scenes.find((s) => s.id === pc.scene) : null;
  if (pscene) {
    const pcast = (pc.cast || []).filter((id) => id === state.player.id || isActive(state, world, id)).slice(0, pscene.castSlots || 1).map((id) => ({ npcId: id, label: null }));
    const pprops = {}; for (const ps of pscene.propSlots || []) pprops[ps] = ps;
    out = { sceneId: pscene.id, topic: tp, cast: pcast, props: pprops, labels: Object.fromEntries((pscene.labelSlots || []).map((l) => [l, pc.label || 'the party'])), satire: dial, gag: pc.caption || null };
    pc.used = state.week;
  }
  state.press.cartoon = { ...(state.press.cartoon || {}), [state.week]: out };
  return out;
}
/** The desk-mode caption from CONTENT's caption templates (a mega story's own gag line first). */
export function cartoonCaption(state, world, c) {
  const t = c.gag || world.cartoonCaptions?.[c.sceneId]?.[c.satire] || world.cartoonCaptions?.[c.sceneId]?.sharp || '';
  const names = c.cast.map((x) => (x.npcId === state.player.id ? state.player.name : card(state, world, x.npcId)?.name || ''));
  const lbl = Object.values(c.labels || {})[0] || '';
  const FALLBACK = ['"We are studying it," says {cast0}.', '{cast0} reads the polls. The polls read back.', '"Next question," says {cast0}, to an empty room.', '{cast0} and {cast1} agree on one thing: the other one is wrong.', '"Any day now," says {cast0}. The calendar disagrees.', 'The view from the Peace Tower: {cast0}, very small, waving.'];
  const tt = t || FALLBACK[((state.week || 0) + String(c.sceneId || '').length) % FALLBACK.length];
  return fill(tt, { cast0: names[0] || 'The minister', cast1: names[1] || 'the opposition', label: lbl || 'the file' });
}

// ------------------------------------------------------------------------------------------------ outlets
/** Is the outlet publishing on this ISO date (CONTENT's start/end; a year-only start counts from 1 January)? */
export function outletLive(o, date) {
  if (!o) return false;
  const d = String(date || '1979-06-04');
  if (o.start && String(o.start) > d) return false;
  if (o.end && String(o.end) <= d) return false;
  return true;
}
/** The riding's paper: the O-local alias CONTENT builds over ridingPapers (a real paper; a generic one in the North). */
export function ridingPaperId(state) { return `O-local-${state.player.ridingId}`; }
// The national rack rotates within each kind (facts review: the Star, the Citizen, La Presse, the Journal de
// Montréal and CTV never appeared). Weights: the national paper of record and the public broadcaster come round most.
const RACK = {
  broadsheet: [['O-globe', 3], ['O-star', 2], ['O-ocitizen', 2], ['O-ojournal', 1], ['O-gazette', 1]],
  second: [['O-star', 3], ['O-ocitizen', 2], ['O-gazette', 2], ['O-fpost', 1], ['O-globe', 2]],
  region: [['O-calherald', 2], ['O-chronicle', 2], ['O-wfp', 2], ['O-vsun', 2], ['O-edjournal', 1], ['O-leaderpost', 1], ['O-telegram', 1]],
  french_daily: [['O-ledevoir', 3], ['O-lapresse', 3], ['O-ledroit', 1]],
  tabloid: [['O-tsun', 3], ['O-jdm', 1]],
  tv: [['O-national', 3], ['O-ctvnews', 2]],
};
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
function rackPick(world, kind, date, key) {
  const opts = (RACK[kind] || []).filter(([id]) => outletLive(world.outletById?.[id], date));
  const all = opts.length ? opts : (world.outlets || []).filter((x) => x.kind === kind && !x.aliasOf && outletLive(x, date)).slice(0, 1).map((x) => [x.id, 1]);
  const tot = all.reduce((s, [, w]) => s + w, 0);
  if (!tot) return null;
  let r = hashStr(key) % tot;
  for (const [id, w] of all) { if (r < w) return id; r -= w; }
  return all[0][0];
}
/** The outlets for this week's world turn: a broadsheet, a French daily, a tabloid, TV and the riding paper. */
export function outletsForWeek(state, world) {
  const date = state.date || weekStart(state.week || 1);
  const out = [];
  for (const k of ['broadsheet', 'french_daily', 'tabloid', 'tv']) {
    const id = rackPick(world, k, date, `${state.seed}|${state.week}|${k}`);
    if (id && !out.some((o) => o.outlet_id === id)) out.push({ outlet_id: id, kind: k });
  }
  // more of the country's press on the rack every week (owner feedback 7 Dec): a second national daily, a regional
  // daily (the player's own region comes round most) and the other network's newscast
  const free = (kind, key) => { const opts = (RACK[kind] || []).map(([id]) => id).filter((id) => world.outletById?.[id] && outletLive(world.outletById[id], date) && !out.some((o) => o.outlet_id === id)); return opts.length ? opts[hashStr(key) % opts.length] : null; };
  const second = free('second', `${state.seed}|${state.week}|second`);
  if (second) out.push({ outlet_id: second, kind: 'broadsheet' });
  const prov = world.ridingById?.[state.player?.ridingId]?.prov;
  const home = (world.outlets || []).filter((o) => o.kind === 'broadsheet' && !o.aliasOf && o.slot !== 'riding' && o.prov === prov && outletLive(o, date) && !out.some((x) => x.outlet_id === o.id));
  const region = (state.week % 2 === 0 && home.length ? home[hashStr(`${state.seed}|${state.week}`) % home.length].id : null) || free('region', `${state.seed}|${state.week}|region`);
  if (region && !out.some((o) => o.outlet_id === region)) out.push({ outlet_id: region, kind: 'broadsheet' });
  for (const [id] of RACK.tv) if (!out.some((o) => o.outlet_id === id) && outletLive(world.outletById?.[id], date) && world.outletById?.[id]) out.push({ outlet_id: id, kind: 'tv', second: true });
  // the riding's own weekly; a player with no riding gets another of the country's dailies instead
  if (state.player?.ridingDeferred) { const more = free('region', `${state.seed}|${state.week}|region2`) || free('second', `${state.seed}|${state.week}|second2`); if (more) out.push({ outlet_id: more, kind: 'broadsheet' }); }
  else out.push({ outlet_id: ridingPaperId(state), kind: 'weekly' });
  // the player's story runs where it was picked up: add that outlet's page when it is not one of the usual four
  // a reporter's own paper is always on the rack: the player reads what ran under the player's byline
  const own = state.player?.position === 'media' ? world.outletById?.[state.player.outlet] : null;
  if (own && !out.some((o) => o.outlet_id === own.id) && !['tv', 'radio'].includes(own.kind) && outletLive(own, date)) out.push({ outlet_id: own.id, kind: own.kind });
  for (const st of [...(state.press.playerStories[state.week] || []), ...(state.press.playerStories[state.week - 1] || [])]) {
    if (!st.outletId || out.some((o) => o.outlet_id === st.outletId) || String(st.outletId).startsWith('O-local')) continue;
    const o = world.outletById?.[st.outletId];
    if (o && o.kind !== 'tv' && o.kind !== 'radio' && outletLive(o, date)) out.push({ outlet_id: o.id, kind: o.kind });
  }
  return out;
}
/** Gallery Gossip's paper on a date (it moves when its first paper closes). */
export function gossipOutletId(world, date) {
  const gc = world.outletsRaw?.gossipColumn || {};
  if (gc.after?.date && String(date) >= gc.after.date) return gc.after.outletId;
  return gc.outletId || null;
}
/** The TV show an outlet airs, and its time slot (The National moved from 11 to 10 p.m. on 11 January 1982). */
export function tvShow(world, o, date) {
  const SHOWS = { 'O-national': 'The National', 'O-ctvnews': 'CTV National News', 'O-telejournal': 'Le Téléjournal' };
  const show = SHOWS[o?.id] || o?.show || world.tv?.show || 'The National';
  const ten = String(date || '') >= '1982-01-11';
  const slot = o?.id === 'O-national' ? (ten ? 'Ten o\'clock' : 'Eleven o\'clock') : o?.id === 'O-telejournal' ? 'Vingt-deux heures' : 'Eleven o\'clock';
  return { show, slot };
}

// ------------------------------------------------------------------------------------------------ leads
// Each paper leads with its own story and its own words. News judgement first (owner and facts review: the
// government fell and the papers led with the budget): a 'mega' anchor (newsdesk.js storyTier) leads every outlet and
// the newscast; a 'big' one leads the first broadsheet and TV; otherwise each outlet takes the first untaken story on
// its beat. Headlines come from the paper's own voice (newsdesk.js) and are never one another outlet printed this
// week or the last eight; a lead face is never one used on the rack in the last two weeks unless it is the story's
// own newsmaker. Pure (no state), so the MockGM and assembleFeed agree on the same plan.
const TOPIC_FACES = {
  house: ['npc_joe_clark', 'npc_walter_baker', 'npc_allan_maceachen', 'npc_fabien_roy', 'npc_ed_broadbent', 'npc_pierre_trudeau', 'npc_erik_nielsen', 'npc_stanley_knowles'],
  economy: ['npc_john_crosbie', 'npc_sinclair_stevens', 'npc_robert_de_cotret', 'npc_herb_gray', 'npc_bob_rae', 'npc_pierre_trudeau'],
  energy: ['npc_ray_hnatyshyn', 'npc_john_crosbie', 'npc_ed_broadbent', 'npc_marc_lalonde'],
  unity: ['npc_rene_levesque', 'npc_claude_ryan', 'npc_pierre_trudeau', 'npc_joe_clark', 'npc_jean_chretien'],
  world: ['npc_flora_macdonald', 'npc_joe_clark', 'npc_pierre_trudeau'],
  social: ['npc_ron_atkey', 'npc_flora_macdonald', 'npc_ed_broadbent', 'npc_david_crombie'],
  west: ['npc_don_mazankowski', 'npc_ray_hnatyshyn', 'npc_peter_lougheed'],
  atlantic: ['npc_james_mcgrath', 'npc_john_crosbie', 'npc_don_jamieson'],
  local: ['npc_bill_davis', 'npc_joe_clark'],
};
const LEADERS = ['npc_joe_clark', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_fabien_roy'];
const SLANT_BY_KIND = { broadsheet: 'establishment', french_daily: 'nationalist_fr', tabloid: 'populist_right', tv: 'broadcast_en', weekly: 'regional_en', wire: 'wire', magazine: 'magazine', monthly: 'magazine' };
const rot = (arr, k) => (arr.length ? arr.map((_, i) => arr[(i + k) % arr.length]) : arr);

/**
 * The week's stories: fired anchors first (by news value, then date), then the live issues, rotated by week so the
 * news moves.
 * @param {{week:number, date:string, anchors:Array<{id,title,fired?,npcId?,vote?,result?}>}} o
 */
export function weekStories(world, { week = 1, date = null, anchors = [], seed = 0, live: liveOf = null, more = [] } = {}) {
  const LT = world.outletsRaw?.leadTopics || {};
  const d = date || weekStart(week);
  const out = [];
  for (const a of anchors) {
    if (a.fired === false || a.skipped) continue;
    const def = (world.anchors || []).find((x) => x.id === a.id) || {};
    out.push({ id: a.id, topic: LT.byAnchorDomain?.[def.domain] || (a.vote ? 'house' : 'house'), domain: def.domain || a.domain || (a.vote ? 'confidence' : null), title: a.title || def.title, anchor: true, npcId: a.npcId || def.npcId || null, kind: def.kind || (a.vote ? 'setpiece' : null), outcome: a.outcome || null, vote: a.vote || null, result: a.result || null, adapted: !!a.adapted, vars: a.vars || null, paras: a.paras || null });
  }
  out.sort((x, y) => storyRank(y) - storyRank(x));
  // the dissolution and the vote are one story: drop the dissolution when the vote is there
  if (out.some((s) => s.vote) && out.some((s) => s.id === 'S-1979-12-14-dissolution')) {
    const v = out.find((s) => s.vote);
    v.dissolved = true;
    out.splice(out.findIndex((s) => s.id === 'S-1979-12-14-dissolution'), 1);
  }
  // `liveOf` lets a caller with the game in hand say which issues are live in it (issues.js); the dates otherwise
  const live = [...(world.issues || []), ...more].filter((i) => (liveOf ? liveOf(i, d) : (!i.live || i.live <= d) && (!i.until || d <= i.until)));
  const order = live.slice().sort((a, b) => hashStr(`${seed}|${week}|${a.id}`) - hashStr(`${seed}|${week}|${b.id}`));
  for (const i of order.slice(0, 6)) out.push({ id: `I-${i.id}`, topic: LT.byIssue?.[i.id] || i.topic || 'house', title: i.title, issueId: i.id, anchor: false });
  return out;
}
/** The vars the news desk needs for an anchor story (the code's own tally and results). */
function storyVars(s) {
  const r = s.result || {};
  return { yeas: s.vote?.yeas, nays: s.vote?.nays, survived: s.vote?.survived, socred: s.vote?.socred, dissolved: !!s.dissolved, winnerName: r.name, winnerParty: r.party, adapted: !!s.adapted, ...(s.vars || {}) };
}

/**
 * Assign every outlet its own lead. outlets: [{outlet_id}] (looked up in world.outletById). Returns
 * {[outlet_id]: {storyId, topic, title, headline, anchor, issueId, photoId, kind, first, tier, voice}}.
 * recent: {heads: string[], faces: string[]} from the last weeks' racks (avoided).
 */
// English lead angles for the French-language press (the data's own are in French; the game prints English).
const EN_ANGLES = {
  nationalist_fr: { unity: ['The referendum question takes shape', 'Ottawa and Quebec: a dialogue of the deaf', 'Sovereignty-association: the debate is joined', '{title}: Quebec\'s answer'], house: ['A minority government on the tightrope', 'The Créditistes, arbiters of a fragile Parliament'], economy: ['Interest rates squeeze Quebec while Ottawa watches', 'Who speaks for Quebec\'s economy in Ottawa?'], social: ['Quebec opens its doors; Ottawa counts the forms'], world: ['Canada abroad: a promise that will not go away'], generic: ['Seen from Quebec: {title}', 'What Ottawa did not say this week', '{title}: the Quebec reading'] },
  federalist_fr: { unity: ['Federalists look for a voice', 'The No side organizes, slowly'], house: ['The Hill counts its votes again', 'A Parliament that lives week to week'], economy: ['Rates, jobs and the regions\' share', 'Quebec families feel the squeeze'], social: ['Parishes ready to welcome refugee families'], generic: ['{title}: what it means for Quebec', 'A busy week on the Hill', '{title}: the regions\' share'] },
  populist_fr: { economy: ['PRICES UP AGAIN', 'WHO PAYS? YOU DO'], energy: ['GAS: ANOTHER HIKE', 'QUEBEC PAYS FOR ALBERTA?'], house: ['OTTAWA: ALL TALK', 'MPs AND THEIR PERKS'], unity: ['THE BIG QUESTION'], generic: ['{title}: THE BILL', 'ENOUGH TALK IN OTTAWA', '{title}: WHO PAYS?'] },
  acadian: { atlantic: ['Acadian ports wait on Ottawa', 'The fishery: promises and quotas'], economy: ['Jobs in the Acadian peninsula: still waiting'], generic: ['{title}: the view from Moncton', 'Acadia asks for its share'] },
  broadcast_fr: { generic: ['{title}', 'Tonight: {title}'] },
};
export function leadPlan(world, { week = 1, outlets = [], stories = [], isActive = null, skipPhotos = [], recent = null, seed = 0, stale = null } = {}) {
  const LA = world.outletsRaw?.leadAngles || {};
  const taken = new Set(); const printed = new Set(); const faces = new Set(skipPhotos.filter(Boolean)); const out = {};
  const oldHeads = new Set((recent?.heads || []).map((h) => String(h).toLowerCase()));
  const oldFaces = new Set(recent?.faces || []);
  const fresh = (h) => h && !printed.has(h.toLowerCase()) && !oldHeads.has(h.toLowerCase());
  const unprinted = (h) => h && !printed.has(h.toLowerCase());
  const ok = (id) => id && (world.npcs?.[id]) && (!isActive || isActive(id)) && !faces.has(id);
  const pool = stories.length ? stories : [{ id: 'S-none', topic: 'house', title: '', anchor: false }];
  const top = pool[0];
  const topTier = storyTier(top);
  let firstBroad = true, firstTv = true;
  outlets.forEach((ref, idx) => {
    const o = world.outletById?.[ref.outlet_id] || { id: ref.outlet_id, kind: ref.kind };
    const slant = o.slant && LA[o.slant] ? o.slant : SLANT_BY_KIND[o.kind] || 'establishment';
    const bank = EN_ANGLES[slant] || LA[slant] || {};
    const voice = voiceOf({ ...o, slant });
    const fr = isFrenchVoice(voice);
    const k = hashStr(`${seed}|${week}|${o.id}`) % 97;
    const beat = [...(o.beat || []), ...Object.keys(bank).filter((t) => t !== 'generic')];
    let story;
    if (top.anchor && topTier === 'mega') story = top;
    else if (top.anchor && topTier === 'big' && ((o.kind === 'broadsheet' && firstBroad) || (o.kind === 'tv' && firstTv))) story = top;
    else {
      story = pool.find((s) => s.anchor && storyTier(s) !== 'normal' && !taken.has(s.id) && beat.includes(s.topic))
        || beat.map((t) => pool.find((s) => s.topic === t && !taken.has(s.id))).find(Boolean) || pool.find((s) => !taken.has(s.id))
        || beat.map((t) => pool.find((s) => s.topic === t)).find(Boolean) || pool[0];
    }
    if (o.kind === 'broadsheet') firstBroad = false;
    if (o.kind === 'tv') firstTv = false;
    const first = !taken.has(story.id);
    taken.add(story.id);
    const copy = story.anchor ? anchorCopy(story, storyVars(story)) : null;
    let lines = copy ? anchorHeadlines(copy, voice, k) : story.issueId ? issueHeadlines(story.issueId, voice, k) : [];
    let bankLines = [...(bank[story.topic] || []), ...(bank.generic || [])];
    if (fr || !story.title) bankLines = bankLines.filter((h) => !h.includes('{title}'));
    bankLines = rot(bankLines, k % Math.max(1, bankLines.length)).map((h) => h.replace('{title}', story.title));
    // an angle about a file that is closed in this game, or a House that no longer sits, is not this week's news
    if (stale) bankLines = bankLines.filter((h) => !stale(h));
    if (voice === 'tabloid') bankLines = bankLines.map((h) => h.toUpperCase());
    if (!copy && story.anchor && !fr && story.title) lines = [voice === 'tabloid' ? story.title.toUpperCase() : story.title, ...lines];
    lines = [...lines, ...bankLines, ...(story.issueId ? framedHeadlines(story.issueId, voice, k) : titledHeadlines(story.title, o, voice, k))];
    // a ready-made headline that names an office-holder of 1979 runs only while that person still holds the office
    const fb = (fr ? world.templates?.frontPageFallbacksFr || [] : world.templates?.frontPageFallbacks || []).filter((x) => !stale || !stale(x));
    const fbl = rot(fb, k % Math.max(1, fb.length)).map((h) => (voice === 'tabloid' ? h.toUpperCase() : h));
    // a mega story's own lines may repeat across weeks (Trudeau resigns once); everything else must be fresh
    const headline = lines.find(fresh) || fbl.find(fresh) || (copy ? lines.find(unprinted) : null) || lines.find(unprinted) || fbl.find(unprinted) || `${story.title || 'On the Hill'}: the view from ${o.city || o.name || 'here'} (week ${week})`;
    printed.add(headline.toLowerCase());
    // a face for the lead: the story's newsmaker, then the topic's people, then the leaders; never one already used
    // this week, nor (except the newsmaker) one the rack used in the last two weeks
    // an adapted story (another government's budget) shows the people of this game, not history's
    const own = story.adapted && story.vars ? [story.vars.yeas != null || story.vote ? story.vars.pmId : story.vars.finId, story.vote ? story.vars.moverId : story.vars.pmId, story.vote ? story.vars.finId : null].filter(Boolean) : storyFaces(story.id);
    const cands = [...(own.length ? own : rot(TOPIC_FACES[story.topic] || [], k)), ...rot(LEADERS, k)];
    // a death is pictured with the dead or with nobody: beside "His death" any other face is the wrong one
    const photoId = story.domain === 'death' ? [story.npcId].find((id) => world.npcs?.[id] && !faces.has(id)) || null
      : [story.npcId, ...own].find(ok) || cands.find((id) => ok(id) && !oldFaces.has(id)) || cands.find(ok) || null;
    if (photoId) faces.add(photoId);
    out[ref.outlet_id] = { storyId: story.id, topic: story.topic, title: story.title, headline, anchor: !!story.anchor, issueId: story.issueId || null, photoId, kind: story.kind || null, first, tier: storyTier(story), voice };
  });
  return out;
}
/** The week's top story (the one the cartoon and the newscast lead with) and the paper copy for it. */
export function topStory(world, stories) {
  const s = stories[0] || null;
  if (!s) return null;
  return { story: s, tier: storyTier(s), copy: s.anchor ? anchorCopy(s, storyVars(s)) : null };
}
/** Recent racks (heads and faces) from the state, for leadPlan's cross-week memory. */
export function recentLeads(state, weeks = 40) {
  const r = (state.press.recentLeads || []).filter((x) => x.week < state.week && state.week - x.week <= weeks);
  return { heads: r.map((x) => x.headline), faces: r.filter((x) => state.week - x.week <= 2).map((x) => x.photoId).filter(Boolean) };
}
/**
 * The week's plan, computed once and kept on the state so the world turn (live or desk) and the feed agree.
 * Returns {outlets, stories, plan}.
 */
export function weekPlan(state, world, anchors = []) {
  const cached = state.press.plans?.[state.week];
  if (cached) return cached;
  const outlets = outletsForWeek(state, world);
  const stories = weekStories(world, { week: state.week, date: state.date, anchors: anchors.filter((a) => a.fired && !a.skipped), seed: state.seed, more: genIssues(state, world), live: (i, d) => issueLive(state, i, d) });
  const plan = leadPlan(world, { week: state.week, outlets: outlets.filter((o) => o.kind !== 'weekly'), stories, isActive: (id) => isActive(state, world, id), skipPhotos: [state.player.id], recent: recentLeads(state), seed: state.seed, stale: (x) => staleNames(state, world, x) });
  const out = { outlets, stories, plan };
  (state.press.plans ||= {})[state.week] = out;
  for (const w of Object.keys(state.press.plans)) if (+w < state.week - 2) delete state.press.plans[w];
  return out;
}
/** Two short paragraphs for an issue lead, from the parties' lines (positions, never a real person's words). */
function issueBody(world, issueId, slant) {
  const i = world.issueById?.[issueId] || (world.issues || []).find((x) => x.id === issueId);
  if (!i) return [];
  const L = i.partyLines || {};
  const opp = slant === 'liberal_progressive' || slant === 'populist_fr' ? 'NDP' : slant === 'nationalist_fr' ? 'SC' : 'LIB';
  const name = { LIB: 'The Liberals', NDP: 'The New Democrats', SC: 'The Créditistes' };
  const out = [];
  const tv = issueTvLine(issueId);
  if (tv) out.push(tv);
  // the reaction, the background and the rest are the copy desk's (copydesk.js composeStory); this is the opener
  void L; void opp; void name; void lineOf;
  return out;
}
/** The first whole sentence a piece says: never its dateline, and never cut at "Mr." or "St." */
export const firstSentenceOf = (text) => quotableSentences(text)[0] || stripLead(firstSentence(text));

/** A Hansard record for a document (the Hansard view and the feed). */
export function hansardEntry(state, world, doc, { interjections = [] } = {}) {
  const r = world.ridingById[state.player.ridingId];
  const h = world.templates?.hansard || {};
  const ints = [...interjections];
  if (doc.result?.band === 'triumph' || doc.result?.band === 'success') ints.push(h.hear || 'Some hon. Members: Hear, hear!');
  if (doc.qp?.speaker_intervention === 'order') ints.push(h.order || 'Mr. Speaker: Order, please.');
  return {
    date: addDays(weekStart(doc.week), 1 + (doc.kind === 'qp_question' ? 1 : 0)), speaker: whoOf(state, world, state.player.id), riding: hasRiding(state.player) ? r?.name || null : null, lang: doc.lang || 'en',
    text: truncWords(doc.text, 400), translation: doc.lang === 'fr', interjections: ints.slice(0, 3), kind: doc.kind === 'qp_question' ? 'qp' : doc.kind === 'so43' ? 'so43' : 'speech',
    reply: doc.qp?.minister_reply ? { speaker: whoOf(state, world, doc.qp.minister_npc_id), text: truncWords(doc.qp.minister_reply, 120) } : null,
  };
}

/**
 * The facts under a page's lead, as plain paragraphs, for whoever writes that story at the end of a turn
 * (turnwords.js): a dated event's own copy, or the page's words where the page is itself the facts (a result, a career
 * moment, the riding's own news). A story on a running issue has none here: its facts are the issue's (storyFacts).
 */
export function leadNotes(state, page) {
  const L = page?.lead;
  if (!L) return [];
  const s = L.anchorId ? (state.press.plans?.[state.week]?.stories || []).find((x) => x.id === L.anchorId) : null;
  const copy = s?.anchor ? anchorCopy(s, storyVars(s))?.body?.en : null;
  if (copy?.length) return copy.slice(0, 4);
  return L.issueId ? [] : (L.body || []).slice(0, L.tag === 'riding' ? 1 : 5);
}

/**
 * What the week's columnists write about, one after the other: the files of the day, which have two sides to them, then
 * the events; never a death.
 */
export const columnSubjects = (stories) => [...stories.filter((x) => x.issueId), ...stories.filter((x) => !x.issueId && x.id !== 'S-none' && !isDeath(x.title))];

// ------------------------------------------------------------------------------------------------ the feed
/**
 * Assemble the week's Feed (§8.2) from code facts and the desk's words (gm.js deskTurn). What the game master writes
 * about the finished turn is laid over it afterwards (turnwords.js layTurn). The rack (a broadsheet, a French daily, a tabloid, the riding paper), the newscast, the
 * radio open line, Gallery Gossip, the ticker and the wire.
 * @param {object} facts {anchors:[], gossip:[], cartoon, poll, playerStories:[], econ, ledgerDigest:[], events:[]}
 */
export function assembleFeed(state, world, wt, facts = {}) {
  const p = state.player;
  const rng = rngFor(state, 'feed');
  const date = addDays(weekStart(state.week), 5);
  const tpl = world.templates || {};
  const heads = {};
  for (const h of wt?.headlines || []) (heads[h.outlet_id] ||= []).push(h);
  // the turn's stories: this week's and those of the earlier weeks this world turn covers (a two-week turn's first
  // week), so a piece filed on the turn's first day is in the paper the player reads at its end
  const turnWeeks = [state.week, ...(facts.bundleWeeks || []).filter((w) => w !== state.week).sort((a, b) => b - a)];
  const allStories = turnWeeks.flatMap((w) => state.press.playerStories[w] || []);
  const isMedia = (p.position || 'mp') === 'media';
  const picked = (isMedia ? allStories.find((x) => x.outletId === p.outlet) : null) || allStories[0] || null;
  // a reporter's other filed pieces run inside the reporter's own paper, under the reporter's byline
  const moreMine = isMedia ? allStories.filter((x) => x !== picked && x.outletId === p.outlet).slice(0, 2) : [];
  const fallback = (i) => (tpl.frontPageFallbacks || ['Ottawa watches and waits'])[(state.week + i) % Math.max(1, (tpl.frontPageFallbacks || ['x']).length)];
  const firedAnchors = (facts.anchors || []).filter((a) => a.fired && !a.skipped);
  const wp = weekPlan(state, world, firedAnchors);
  const plan = wp.plan;
  const outlets = wp.outlets.filter((o) => o.kind !== 'tv');
  const poll = facts.poll ? pollView(state, world, facts.poll) : null;
  const cartoon = facts.cartoon ? cartoonView(state, world, facts.cartoon, facts.cartoonCaption || (wt?.commentary || []).find((c) => c.kind === 'cartoon')?.text) : null;
  const cartoonOutlet = world.outletsRaw?.cartoonist?.outletId || 'O-globe';
  // the copy desk's facts for the week (copydesk.js): every long story, column and newscast is built on them
  const S = situation(state, world);
  const playerStory = picked || homeStory(state, world, { S, weeks: turnWeeks, top: wp.stories[0] });
  let brief = null;
  if (S.campaign) { try { brief = pollingBrief(state, world); } catch { brief = null; } }
  // a column the desk wrote short becomes a full column on one of the matters of the week
  const said = new Set(), matters = columnSubjects(wp.stories);
  (wt?.commentary || []).forEach((c, ci) => {
    if (c.kind !== 'column' || words(c.text).length >= 90) return;
    const v = (facts.voices || []).find((x) => x.voice_id === c.voice_id);
    const st = matters.length ? matters[ci % matters.length] : null;
    c.text = composeColumn(state, world, { voice_id: c.voice_id, outlet: v?.outletId || null }, { S, issueId: st?.issueId || null, topTitle: st?.title || null, k: ci, said }).join('\n');
  });
  const columns = (wt?.commentary || []).filter((c) => c.kind === 'column').map((c) => {
    const v = (facts.voices || []).find((x) => x.voice_id === c.voice_id);
    const paras = String(c.text || '').split(/\n+/).filter(Boolean);
    return { voice: whoOf(state, world, v?.bylineNpcId || null) || whoOf(state, world, p.people.local_editor), outletId: v?.outletId || null, outletName: v?.outlet || '', title: v?.title || null, text: paras.join('\n'), body: paras };
  });
  const letters = (wt?.commentary || []).filter((c) => c.kind === 'letter').map((c, i) => {
    const m = String(c.text).match(/\s+[—–-]\s*([^,—–]+),\s*([^,]+)$/);
    return { headline: c.title || null, from: m ? `${m[1].trim()}, ${m[2].trim()}` : `A reader in ${town(world, state)}`.slice(0, 40), text: m ? c.text.slice(0, m.index) : c.text, i };
  }).slice(0, 2);
  const month = Number(String(date).slice(5, 7)) || 6;
  const season = month >= 11 || month <= 3 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'fall';
  const WEATHER = { winter: ['Cloudy, flurries late', 'Clearing and cold', 'Snow, blowing snow', 'Sunny, bitterly cold'], spring: ['Showers, clearing', 'Cool, clearing', 'Sunny and mild', 'Rain, then sun'], summer: ['Sunny and warm', 'Hazy, hot, humid', 'Thundershowers late', 'Sunny and mild'], fall: ['Cool, clearing', 'Rain, then flurries', 'Sunny and crisp', 'Cloudy, cold'] }[season];
  const ROUNDS = { winter: ['back from Ottawa', 'at the winter carnival', 'on the doorsteps', 'hears from the riding'], spring: ['back from Ottawa', 'at the spring show', 'on the doorsteps', 'hears from the riding'], summer: ['back from Ottawa', 'at the summer fair', 'on the doorsteps', 'hears from the riding'], fall: ['back from Ottawa', 'at the fall fair', 'on the doorsteps', 'hears from the riding'] }[season];
  // case-blind: a tabloid's capitals and a broadsheet's lower case are the same headline
  const printed = { s: new Set(), has(x) { return this.s.has(String(x).toLowerCase()); }, add(x) { this.s.add(String(x).toLowerCase()); return this; }, [Symbol.iterator]() { return this.s[Symbol.iterator](); } };
  const reserved = new Set(Object.values(plan).map((x) => x.headline));
  const usedFaces = new Set();
  const storyById = Object.fromEntries(wp.stories.map((s) => [s.id, s]));
  const anchorById = Object.fromEntries(firedAnchors.map((a) => [a.id, a]));
  const vars = (s) => ({ yeas: s?.vote?.yeas, nays: s?.vote?.nays, survived: s?.vote?.survived, socred: s?.vote?.socred, dissolved: !!s?.dissolved, winnerName: s?.result?.name, winnerParty: s?.result?.party, adapted: !!s?.adapted, ...(s?.vars || {}) });
  const copyOf = (id) => { const s = storyById[id]; return s?.anchor ? anchorCopy(s, vars(s)) : null; };
  const myDocs = Object.values(p.docs).filter((d) => turnWeeks.includes(d.week) && d.text && ['judged', 'applied'].includes(d.status) && !d.aide && !PRIVATE_KINDS.has(d.kind));
  // the player's career moment leads the first two national papers and the riding weekly
  const career = careerMoment(state, world, turnWeeks);
  const careerAt = new Set(career ? [...outlets.filter((o) => o.kind !== 'weekly' && o.kind !== 'tv' && o.outlet_id !== p.outlet).slice(0, 2).map((o) => o.outlet_id), ...outlets.filter((o) => o.kind === 'weekly').map((o) => o.outlet_id)] : []);
  const count = countAtHome(state, world, S, turnWeeks);
  const pages = outlets.map((o, i) => {
    const ref = outletRef(state, world, o.outlet_id);
    const odef = world.outletById?.[o.outlet_id] || {};
    const pl = plan[o.outlet_id];
    const fr = false; // English-only game: a French paper keeps its masthead and prints English, as if translated
    const voice = voiceOf({ ...odef, kind: o.kind });
    // the player's story leads where it was picked up, unless the week's mega story (the government fell) is on
    const mega = pl?.tier === 'mega';
    const mine = playerStory && !mega && (playerStory.outletId === o.outlet_id || (o.kind === 'weekly' && playerStory.channel === 'local'));
    const hs = (heads[o.outlet_id] || []).filter((h) => h?.text);
    const aboutMe = playerStory ? truncWords(playerStory.headline, 12) : null; // the desk's headline for the player's own piece
    let lead;
    if (career && !mega && careerAt.has(o.outlet_id)) { const ci = [...careerAt].indexOf(o.outlet_id); const ch = [career.headline, ...(career.alts || [])][ci % (1 + (career.alts || []).length)]; lead = { headline: o.kind === 'tabloid' ? ch.toUpperCase() : ch, deck: null, byline: reporterFor(state, world, o.outlet_id), body: career.body.slice(), photo: ci === 0 || o.kind === 'weekly' ? whoOf(state, world, p.id) : null, tag: 'player', kicker: 'ON THE HILL', long: true, tier: 'big' }; }
    // the riding votes: its own paper leads on its own count, and what the player gave it that week goes below
    else if (count && o.kind === 'weekly') lead = { headline: count.headline, deck: null, byline: whoOf(state, world, p.people.local_editor), body: composeLocal(state, world, { S, lede: count.body, k: i, mine: 'election' }), photo: whoOf(state, world, count.winner), kicker: 'ELECTION', tag: count.winner === p.id ? 'player' : 'riding', long: true };
    else if (mine) {
      const own = isMedia ? { deck: playerStory.quote ? `"${playerStory.quote}"${playerStory.quoteBy ? ` — ${playerStory.quoteBy}` : ''}` : null, body: playerStoryParas(state, world, playerStory) }
        : pieceStory(state, world, playerStory, { S, odef, weekly: o.kind === 'weekly', k: i });
      lead = { headline: playerStory.headline, ...own, byline: isMedia ? whoOf(state, world, p.id) : o.kind === 'weekly' ? whoOf(state, world, p.people.local_editor) : reporterFor(state, world, o.outlet_id), photo: isMedia ? null : whoOf(state, world, p.id), kicker: o.kind === 'weekly' ? 'LOCAL' : null, tag: 'player', long: true, docId: playerStory.docId };
    }
    else if (o.kind === 'weekly') {
      const maiden = myDocs.find((d) => d.kind === 'maiden_speech');
      const top = wp.stories[0];
      const topTier = top ? storyTier(top) : null;
      const editor = whoOf(state, world, p.people.local_editor);
      if (maiden) lead = { headline: `${surname(p.name)} makes maiden speech in the Commons`, deck: null, byline: editor, body: [`${p.name} rose in the House of Commons this week to give a first speech as the member for ${world.ridingById[p.ridingId].name}.`, `"${truncWords(firstSentenceOf(skipAddress(maiden.text)), 40)}"`], photo: whoOf(state, world, p.id), kicker: 'LOCAL', tag: 'player', docId: maiden.id };
      else if (top?.vote) {
        // the government's fall is the riding paper's lead too, with the member's own vote
        const div = (state.house.divisions || []).find((d) => d.confidence && d.week === state.week);
        const mv = div?.playerVote;
        const how = mv === 'absent' ? 'was not in the chamber for the vote' : mv === 'abstain' ? 'stayed in the member\'s seat and did not vote' : mv === 'yea' ? 'voted against the government' : 'voted with the government';
        const fell = top.vote.survived === false;
        lead = { headline: fell ? `Government falls; ${surname(p.name)} heads home to campaign` : `${surname(p.name)} in the House as government survives`, deck: null, byline: editor, body: [`${p.name}, the member for ${world.ridingById[p.ridingId].name}, ${how} on Thursday night, when the House divided ${top.vote.yeas} to ${top.vote.nays} on the budget subamendment.`, fell ? 'With Parliament dissolved, the riding association meets next week to plan a winter campaign. Election day is 18 February.' : 'The budget debate goes on, and so does the minority.'], photo: whoOf(state, world, p.id), kicker: fell ? 'ELECTION' : 'LOCAL', tag: 'riding' };
      } else if (topTier === 'mega' && top.anchor) {
        const c = anchorCopy(top, vars(top));
        const taken = new Set([...printed, ...reserved].map((x) => String(x).toLowerCase()));
        lead = { headline: anchorHeadlines(c, 'broad', state.week).find((x) => !taken.has(x.toLowerCase())) || `${fr ? 'Ici aussi' : 'At home'}: ${top.title}`, deck: null, byline: editor, body: (c?.body?.[fr ? 'fr' : 'en'] || []).slice(0, 2), photo: (() => { const id = [pl?.photoId, ...(top.domain === 'death' ? [top.npcId] : top.adapted && top.vars ? [top.vote ? top.vars.pmId : top.vars.finId, top.vote ? top.vars.moverId : top.vars.pmId].filter(Boolean) : storyFaces(top.id))].find((x) => x && world.npcs[x] && !usedFaces.has(x)); return id ? whoOf(state, world, id) : null; })(), kicker: 'NATIONAL', tag: 'world' };
      } else {
        const mineBefore = (state.press.recentLeads || []).filter((x) => x.outletId === o.outlet_id).map((x) => x.headline);
        const loc = localLead(state.week, state.date, mineBefore);
        const own = hs[0]?.text && hs[0].text !== loc.headline && !isLocalLeadHeadline(hs[0].text) && !mineBefore.includes(hs[0].text) ? hs[0].text : null;
        lead = { headline: own || loc.headline, deck: null, byline: editor, body: composeLocal(state, world, { S, lede: [!own ? loc.body : own === aboutMe ? playerStoryBody(state, world, playerStory, fr) : null], doorstep: facts.doorstep || null, k: i }), photo: whoOf(state, world, p.id), kicker: 'LOCAL', tag: 'riding', long: true };
      }
    } else {
      const a = pl?.anchor ? anchorById[pl.storyId] || storyById[pl.storyId] : null;
      const copy = pl?.anchor ? copyOf(pl.storyId) : null;
      const deskHead = hs.find((h) => !printed.has(h.text))?.text || null;
      const fb = fr ? tpl.frontPageFallbacksFr || ['Ottawa compte ses votes'] : tpl.frontPageFallbacks || ['Ottawa watches and waits'];
      const headline = deskHead || (pl?.headline && !printed.has(pl.headline) ? pl.headline : null) || rot(fb, state.week + i).find((h) => !printed.has(h)) || fallback(i);
      const L = fr ? 'fr' : 'en';
      let body;
      if (copy) body = [...(copy.body?.[L] || [])];
      else if (fr) body = [pl?.issueId && FR_ISSUE_BODY(world, pl.issueId, state.week + i) || FR_BODY[pl?.topic] || FR_BODY.house];
      else if (a?.paras?.length) body = a.paras.slice();
      else if (a) body = [truncWords(dropLead(a.outcome || '', [headline, a.title]), 120)];
      else body = pl?.issueId ? issueBody(world, pl.issueId, odef.slant) : [];
      if (!body.filter(Boolean).length) body = [truncWords(wt?.world_desk || fallback(i + 1), 120)];
      const photoId = pl?.photoId && !usedFaces.has(pl.photoId) ? pl.photoId : null;
      const deck = copy?.deck?.[L] && o.kind !== 'tabloid' ? copy.deck[L] : null;
      lead = { headline, deck, byline: reporterFor(state, world, o.outlet_id), body: body.filter(Boolean), photo: photoId ? whoOf(state, world, photoId) : null, kicker: mega ? (fr ? 'DERNIÈRE HEURE' : 'EXTRA') : null, tag: 'world', topic: pl?.topic || null, issueId: !deskHead || deskHead === pl?.headline ? pl?.issueId || null : null, anchorId: a?.id || null, tier: pl?.tier || null };
      // the full story: the copy desk builds it on the week's facts
      if (a?.paras?.length) lead.long = true;
      else { lead.body = composeStory(state, world, { S, odef, lede: lead.body, issueId: lead.issueId || (a ? null : pl?.issueId) || null, topic: pl?.topic || null, lead: true, k: i, mega }); lead.long = true; }
      // election night leads every paper, each under its own headline
      const gen = S.reports.find((r) => r.kind === 'general');
      if (gen && !mine) {
        const sp = specialStories(state, world, { S, odef, brief })[0];
        const alts = [sp.headline, `${cap1(String(gen.government))} ${gen.majority ? 'majority' : 'minority'}: how the country voted`, 'Election night: the count, seat by seat', 'A new Parliament: who won, who lost, what changed', 'The voters have spoken: results from every province', 'After the count: the new House of Commons'];
        // the faces of the night: the Prime Minister it made, then the other leaders by their seats, one to a paper
        const faces = Object.entries(gen.seats).sort((a, b) => (b[0] === gen.government) - (a[0] === gen.government) || b[1] - a[1]).map(([k]) => (k === gen.government ? state.government?.pm : state.parties[k]?.leaderId));
        const face = faces.find((id) => id && !usedFaces.has(id) && whoOf(state, world, id));
        lead = { ...lead, headline: alts.find((h) => !printed.has(h)) || `${sp.headline} (${ref.name})`, deck: sp.deck, body: sp.body, photo: face ? whoOf(state, world, face) : null, kicker: 'ELECTION', topic: 'election', issueId: null, anchorId: null, tier: 'mega', long: true };
      }
    }
    printed.add(lead.headline);
    if (lead.photo?.id && lead.tag === 'world') usedFaces.add(lead.photo.id);
    // second-string stories: the paper's other headlines (the riding's own news with its own paragraph), then the week's
    // other stories in this paper's own words
    const below = (s, headline, n) => {
      const c = s.anchor ? anchorCopy(s, vars(s)) : null;
      const b = c ? (c.body?.[fr ? 'fr' : 'en'] || []).slice(0, 1) : fr ? [FR_ISSUE_BODY(world, s.issueId, state.week + i + 1) || FR_BODY[s.topic] || ''] : s.issueId ? issueBody(world, s.issueId, odef.slant).slice(0, 2) : [];
      return { headline, body: s.paras?.length ? s.paras.slice(0, 3) : composeStory(state, world, { S, odef, lede: b.filter(Boolean), issueId: s.issueId || null, topic: s.topic || null, lead: false, k: i + n }), byline: null, photo: null, tag: 'world', topic: s.topic, issueId: s.issueId || null, anchorId: s.anchor ? s.id : null, long: true };
    };
    // the story the player's own has put off the top of the page moves down it, with its text
    const off = o.kind !== 'weekly' && lead.tag === 'player' && pl?.headline ? storyById[pl.storyId] : null;
    const stories = hs.filter((h) => h.text !== lead.headline && h.text !== aboutMe).slice(0, 3).filter((h) => !printed.has(h.text)).map((h, n) => { const local = localLeadBody(h.text); return !local && off && h.text === truncWords(pl.headline, 12) ? below(off, h.text, n + 1) : { headline: h.text, deck: null, body: local ? [local] : [], byline: null, photo: null, tag: local ? 'riding' : 'world', long: !!local }; });
    if (o.kind !== 'weekly') {
      for (const ms of o.outlet_id === p.outlet ? moreMine : []) stories.push({ headline: ms.headline, body: playerStoryParas(state, world, ms), byline: whoOf(state, world, p.id), photo: null, tag: 'player', long: true });
      if (mega && playerStory && playerStory.outletId === o.outlet_id) stories.push({ headline: playerStory.headline, body: isMediaPlayer(state) ? playerStoryParas(state, world, playerStory) : [playerStoryBody(state, world, playerStory, fr)], byline: isMediaPlayer(state) ? whoOf(state, world, p.id) : null, photo: isMediaPlayer(state) ? null : whoOf(state, world, p.id), tag: 'player', long: isMediaPlayer(state) });
      for (const s of wp.stories) {
        if (stories.length >= 3) break;
        if (s.id === pl?.storyId || s.id === 'S-none') continue;
        const c = s.anchor ? anchorCopy(s, vars(s)) : null;
        const h = c ? anchorHeadlines(c, voice, state.week + i).find((x) => !printed.has(x) && !reserved.has(x)) : s.issueId ? issueHeadlines(s.issueId, voice, state.week + i).find((x) => !printed.has(x) && !reserved.has(x)) : (fr ? null : s.title);
        if (!h || printed.has(h) || reserved.has(h)) continue;
        stories.push(below(s, h, stories.length + 1));
        printed.add(h);
      }
      // races, campaigns, by-elections and results are in the paper every week they are live (owner feedback 7 Dec)
      const sp = specialStories(state, world, { S, odef, brief }).filter((x) => !(lead.topic === 'election' && x.topic === 'election' && x.body === lead.body));
      // the pieces a paper must carry this week (a convention's three days, its count, the column) go one to a paper
      const must = sp.filter((x) => x.must);
      const spPick = i < must.length ? must[i] : sp.length ? sp[(i + state.week) % sp.length] : null;
      if (spPick && !printed.has(spPick.headline) && (spPick.must || i < 2 || (i + state.week) % 2 === 0)) { stories.unshift({ headline: spPick.headline, deck: spPick.deck || null, body: spPick.body, byline: reporterFor(state, world, o.outlet_id, 1), photo: null, tag: 'world', topic: spPick.topic, kicker: spPick.kicker || (spPick.topic === 'leadership' ? 'LEADERSHIP' : 'ELECTION'), long: true }); printed.add(spPick.headline); }
    }
    // something from the member's past surfaced this turn: the riding paper and the tabloid print it (player review)
    const surfacedNow = state.log.filter((l) => turnWeeks.includes(l.week) && l.type === 'baggage_surfaced');
    if (surfacedNow.length && (o.kind === 'weekly' || o.kind === 'tabloid')) {
      const lab = BAGGAGE[surfacedNow[0].ref]?.label || 'an old story';
      stories.unshift({ headline: o.kind === 'tabloid' ? `MP'S PAST CATCHES UP` : fr ? 'Le passé du député refait surface' : `Questions for ${surname(p.name)} about the past`, body: [fr ? `Une vieille affaire concernant ${p.name} circule cette semaine dans la circonscription.` : `${p.name}, the member for ${world.ridingById[p.ridingId].name}, faced questions this week about ${lab.charAt(0).toLowerCase()}${lab.slice(1)}. The member's office said there would be a statement.`], byline: null, photo: whoOf(state, world, p.id), tag: 'player' });
    }
    for (const x of stories) printed.add(x.headline);
    if (o.kind === 'weekly') {
      if (lead.tag !== 'riding' || lead.kicker !== 'LOCAL' || !lead.body.includes(facts.doorstep)) if (facts.doorstep) stories.push({ headline: fr ? 'Ce qu\'on dit dans la circonscription' : 'On the doorstep', body: [facts.doorstep], byline: null, photo: null, tag: 'riding' });
      if (playerStory && lead.docId !== playerStory.docId && lead.headline !== aboutMe) stories.unshift({ headline: playerStory.headline, body: [playerStoryBody(state, world, playerStory, fr)], byline: null, photo: whoOf(state, world, p.id), tag: 'player', docId: playerStory.docId });
      // the weeklies print the member's own releases nearly whole (the GM bible): every document the member put out this week
      for (const d of myDocs.filter((d) => d.kind !== 'maiden_speech' && (!playerStory || playerStory.docId !== d.id)).slice(0, 2)) {
        const KIND = { press_release: 'MP\'s office issues statement', so43: 'MP speaks up in the House', qp_question: 'MP questions the government', town_hall: 'MP hosts town hall', caucus_speech: null, caucus_submission: null, pitch_letter: null };
        const h = d.title || KIND[d.kind];
        if (!h) continue;
        stories.push({ headline: truncWords(h, 10), body: [`${d.kind === 'press_release' ? 'In a statement from the constituency office' : 'In Ottawa'}, ${p.name} said: "${truncWords(quotesOf(state, world, d)[0] || firstSentenceOf(skipAddress(d.text)), 45)}"`], byline: null, photo: null, tag: 'player', docId: d.id });
      }
    }
    // one page never says the same thing twice: a paragraph already printed on it is cut from the later story, and the
    // count of the House (the arithmetic every desk reaches for) is made once
    {
      const seenP = new Set(); let counted = false;
      const COUNT = /short of a majority|a majority begins|is a majority|need \d+\b|\bHouse of \d+|-seat House|majority of \d+ in a House/;
      const keep = (b) => { const t = String(b || '').trim(); if (!t) return false; const k = t.toLowerCase(); if (seenP.has(k)) return false; if (COUNT.test(t)) { if (counted) return false; counted = true; } seenP.add(k); return true; };
      if (Array.isArray(lead.body)) lead.body = lead.body.filter(keep);
      for (const st of stories) if (Array.isArray(st.body)) { const kept = st.body.filter(keep); st.body = kept.length ? kept : st.body.slice(0, 1); }
    }
    // a riding served by a metro daily (outlets.json aliasOf) prints that daily's edition and price, not a weekly's
    const pk = odef.aliasOf && world.outletById?.[odef.aliasOf] ? world.outletById[odef.aliasOf].kind : o.kind;
    return {
      outlet: odef.aliasOf ? { ...ref, daily: true } : ref, date, dateLine: longDate(date), edition: pk === 'tabloid' ? (fr ? 'ÉDITION FINALE' : 'HOME EDITION') : pk === 'weekly' ? null : fr ? 'DERNIÈRE ÉDITION' : (tpl.kickers || ['LATE CITY'])[0], price: pk === 'weekly' ? '15¢' : pk === 'tabloid' ? '20¢' : '25¢',
      lead, stories, poll: i === 0 ? poll : null, cartoon: o.outlet_id === cartoonOutlet ? cartoon : null, columns: columns.filter((c) => c.outletId === o.outlet_id).slice(0, 1), letters: o.kind === 'weekly' ? letters : [],
      weather: WEATHER[rng.int(0, 3)],
    };
  });
  // across the turn's papers no sentence of the desk's runs twice, and none that ran in the last few weeks runs again
  // (owner feedback 7 Dec: "not repetitive"): a stale sentence is cut, and a paragraph with a quotation in it goes whole
  freshenPapers(state, pages, columns);
  // the newscast
  const tvRef = wp.outlets.find((o) => o.kind === 'tv');
  const tvO = (tvRef && world.outletById?.[tvRef.outlet_id]) || (world.tv?.outletId && world.outletById?.[world.tv.outletId]) || (world.outlets || []).find((x) => x.kind === 'tv');
  const tvHeads = tvO ? (heads[tvO.id] || []).filter((h) => h?.text) : [];
  const tvPlan = tvO ? plan[tvO.id] : null;
  let tvHead = tvHeads.find((h) => !printed.has(h.text))?.text || tvPlan?.headline || pages[0]?.lead.headline || fallback(0);
  // the newscast never reads a paper's headline back: when its line is on the rack already, it frames the story afresh
  if (printed.has(tvHead)) tvHead = (tvPlan?.issueId ? framedHeadlines(tvPlan.issueId, 'tv', state.week) : titledHeadlines(tvPlan?.title, tvO || {}, 'tv', state.week)).find((h) => !printed.has(h)) || tvHead;
  const tvFr = false;
  const tvCopy = tvPlan?.anchor ? copyOf(tvPlan.storyId) : null;
  const tvLine = tvCopy?.tvText?.[tvFr ? 'fr' : 'en'] || (tvPlan?.issueId ? issueTvLine(tvPlan.issueId, tvFr) : null) || truncWords(firstSentenceOf(pages[0]?.lead.body?.[0] || wt?.world_desk || ''), 40);
  const { show, slot } = tvShow(world, tvO, date);
  const anchorOf = (o) => Object.values(world.npcs).find((n) => n.role === 'anchor' && (n.outlet || n.outletId) === o?.id) || Object.values(world.npcs).find((n) => n.kind === 'reporter' && (n.outlet || n.outletId) === o?.id) || Object.values(world.npcs).find((n) => n.role === 'anchor');
  const anchorNpc = anchorOf(tvO);
  const tvItems = [];
  for (const s of wp.stories) {
    if (tvItems.length >= 2) break;
    if (s.id === tvPlan?.storyId) continue;
    const c = s.anchor ? anchorCopy(s, vars(s)) : null;
    const h = c ? anchorHeadlines(c, tvFr ? 'tvfr' : 'tv', state.week)[0] : s.issueId ? issueHeadlines(s.issueId, tvFr ? 'tvfr' : 'broad', state.week).find((x) => !printed.has(x) && x !== tvHead) : null;
    if (!h || h === tvHead) continue;
    tvItems.push({ headline: h, text: c?.tvText?.[tvFr ? 'fr' : 'en'] || issueTvLine(s.issueId, tvFr) || '', who: null });
  }
  const tv = {
    show, slot, network: tvO?.name || 'CBC Television', outletId: tvO?.id || null, anchor: whoOf(state, world, anchorNpc?.id || null),
    lead: { headline: tvHead, text: `${tvLeadIn(tvPlan?.tier, tvFr, state.week)} ${tvLine}`.trim(), who: tvPlan?.photoId ? whoOf(state, world, tvPlan.photoId) : null },
    items: [...tvHeads.slice(1, 3).filter((h) => h.text !== tvHead).map((h) => ({ headline: h.text, text: '', who: null })), ...tvItems, ...(playerStory && playerStory.channel === 'national' ? [{ headline: playerStory.headline, text: playerStory.quote || '', who: whoOf(state, world, p.id) }] : [])].slice(0, 3),
  };
  // the full newscasts (owner feedback 7 Dec): every network on the rack gets a running order with filed reports, graphics
  // read off code's numbers, an interview when the player made news, a panel and a close
  const graphics = tvGraphics(state, world, { S, brief });
  const tvSpecial = specialStories(state, world, { S, odef: { id: 'tv' }, brief }).slice(0, 2);
  const tvItemFor = (s2, headline = null) => { const c = s2?.anchor ? anchorCopy(s2, vars(s2)) : null; return { headline: headline || (c ? anchorHeadlines(c, 'tv', state.week)[0] : s2?.issueId ? issueHeadlines(s2.issueId, 'broad', state.week)[0] : null) || s2?.title || 'On the Hill', text: c?.tvText?.en || (s2?.issueId ? issueTvLine(s2.issueId, false) : null) || (c?.body?.en || [])[0] || '', topic: s2?.topic || null, issueId: s2?.issueId || null }; };
  const tvOutlets = wp.outlets.filter((o) => o.kind === 'tv').map((o) => world.outletById?.[o.outlet_id]).filter(Boolean);
  const broadcasts = (tvOutlets.length ? tvOutlets : tvO ? [tvO] : []).slice(0, 3).map((o, bi) => {
    const own = o.id === tv.outletId;
    const sh = tvShow(world, o, date);
    const an = whoOf(state, world, anchorOf(o)?.id || null);
    const leadStory = storyById[plan[o.id]?.storyId] || wp.stories[bi % Math.max(1, wp.stories.length)] || null;
    const items = own ? [{ headline: tv.lead.headline, text: tvLine, topic: tvPlan?.topic || null, issueId: tvPlan?.issueId || null }, ...wp.stories.filter((x) => x.id !== tvPlan?.storyId && x.id !== 'S-none').slice(0, 2).map((x) => tvItemFor(x))]
      : [tvItemFor(leadStory, plan[o.id]?.headline && plan[o.id].headline !== tv.lead.headline ? plan[o.id].headline : null), ...wp.stories.filter((x) => x.id !== leadStory?.id && x.id !== 'S-none').slice(1, 3).map((x) => tvItemFor(x))];
    const segments = composeBroadcast(state, world, { S, outletId: o.id, show: sh.show, anchor: an?.name || 'the anchor', items, graphics, special: tvSpecial, playerStory: picked && (picked.channel === 'national' || bi === 0) ? picked : null, k: bi }).segments;
    return { show: sh.show, slot: sh.slot, network: o.name, outletId: o.id, anchor: an, headline: items[0]?.headline || tv.lead.headline, segments };
  });
  // the radio open line: several callers, never the same one twice
  const host = p.people.phone_in_host;
  const callins = (wt?.commentary || []).filter((c) => c.kind === 'callin').map((c) => ({ from: (c.text.match(/^Caller from ([^:]+):/) || [])[1] || town(world, state, 7), text: c.text.replace(/^Caller from [^:]+:\s*/, '') }));
  const rfr = false;
  const coastal = ['Atlantic', 'BC'].includes(world.ridingById[p.ridingId]?.region);
  const pool = (rfr ? tpl.callersFr || [] : tpl.callers || []).filter((t) => coastal || !/wharf|harbour|fish|boat\b/i.test(t));
  const k0 = (state.week * 5 + (state.seed % 7)) % Math.max(1, pool.length);
  const extra = rot(pool, k0).slice(0, 3).map((t, ti) => ({ from: town(world, state, ti), text: fill(t, { town: town(world, state, ti) }).replace(/^Caller from [^:]+:\s*/, '').replace(/^Une? auditr?[a-zé]+ de [^:]+\s*:\s*/, '') }));
  const seenC = new Set();
  const callers = [...callins, ...extra].filter((c) => c.text && !seenC.has(c.text) && seenC.add(c.text)).slice(0, 3);
  const rp = world.outletsRaw?.radioPattern || world.radioPattern || {};
  const radio = { show: p.ridingDeferred ? 'Cross Country Checkup' : (rfr ? rp.showFr : rp.showTitle) || cap1(rp.show || 'Morning open line'), station: p.ridingDeferred ? 'CBC Radio' : outletRef(state, world, `O-radio-${p.ridingId}`).name, host: whoOf(state, world, host), callers };
  // Gallery Gossip: its own columnist, in its own paper
  const gw = Object.fromEntries((wt?.gossip || []).map((g) => [g.gossip_id, g.text]));
  const gossipItems = (state.press.gossip[state.week] || []).map((g, i) => ({ id: g.gossip_id, text: cleanGossip(gw[g.gossip_id] || g.fallback || gossipLine(g.angle, state.week + i)), status: 'rumour' }));
  const gc = world.outletsRaw?.gossipColumn || {};
  const columnist = (gc.columnistId && world.npcs[gc.columnistId] ? gc.columnistId : null) || Object.values(world.npcs).find((n) => n.kind === 'reporter')?.id;
  const gossipOutlet = gossipOutletId(world, date);
  const econ = state.economy?.weekly;
  // fillers that fit the date: no OPEC "again" before the Geneva meeting, no flurries in summer, no late sittings in recess
  const mo = Number(String(state.date).slice(5, 7));
  const sitting = isSitting(world, state.week);
  const fits = (t) => !(/OPEC/.test(t) && state.date < '1979-06-28') && !(/FLURRIES/.test(t) && mo >= 5 && mo <= 9) && !(/^HOUSE (SITS|ADJOURNS)/.test(t) && !sitting) && !(/CAUCUS MEETS/.test(t) && !sitting);
  const fillers = (tpl.tickerFillers || []).filter(fits);
  const tickerT = rot(fillers.map((t) => fill(t, { cad: econ?.cad ?? '85', prime: econ?.prime ?? '13', bank: announcedRate(state) ?? '11.75', n: 4 + ((state.week * 7 + (state.seed || 0)) % 23) })).filter((t) => !/[{}]/.test(t)), state.week % Math.max(1, fillers.length));
  const tickerRaw = [...firedAnchors.map((a) => ({ text: a.title.toUpperCase(), plain: a.title, outletId: 'O-cp' })), ...pages.map((pg) => ({ text: pg.lead.headline.toUpperCase(), plain: pg.lead.headline, outletId: pg.outlet.id })), { text: tv.lead.headline.toUpperCase(), plain: tv.lead.headline, outletId: tv.outletId || 'O-cp' }, ...tickerT.slice(0, 3).map((t) => ({ text: t, outletId: 'O-cp' }))];
  const seenT = new Set();
  const ticker = tickerRaw.filter((t) => t.text && !seenT.has(t.text) && seenT.add(t.text)).slice(0, 8);
  // the media calendar (real closures and mergers on their documented dates) runs on the wire that week
  const wk0 = weekStart(state.week), wk1 = addDays(wk0, 6);
  const media = (world.outletsRaw?.mediaCalendar || []).filter((e) => e.date >= wk0 && e.date <= wk1).map((e) => ({ text: e.title, urgent: false }));
  const seenW = new Set();
  const wire = [...(facts.wire || []), ...media].filter((w2) => w2.text && !seenW.has(w2.text) && seenW.add(w2.text)).map((w2, i) => ({ text: w2.text, urgent: !!w2.urgent, at: `${dowOf(addDays(weekStart(state.week), i % 5))} ${shortTime(i)}` }));
  const hansard = (state.press.hansard || []).filter((h) => h.week === state.week).map((h) => { const d = p.docs[h.docId]; return d ? hansardEntry(state, world, d) : null; }).filter(Boolean);
  const commentariat = columns.map((c) => ({ voice: c.voice, outletName: c.outletName, title: c.title, text: c.text }));
  const feed = { week: state.week, ticker, pages, tv, radio, cartoon, cartoonOutletId: cartoonOutlet, broadcasts, graphics, gossip: { columnist: whoOf(state, world, columnist), outlet: gossipOutlet ? outletRef(state, world, gossipOutlet) : null, items: gossipItems }, hansard, poll, wire, commentariat, top: wp.stories[0] ? { id: wp.stories[0].id, tier: storyTier(wp.stories[0]), title: wp.stories[0].title } : null };
  state.press.feed[state.week] = feed;
  state.press.frontPages[state.week] = pages.map((pg) => ({ outletId: pg.outlet.id, headline: pg.lead.headline, tag: pg.lead.tag }));
  // remember the rack so next week's papers move on
  const rec = [...pages.map((pg) => ({ week: state.week, outletId: pg.outlet.id, headline: pg.lead.headline, photoId: pg.lead.photo?.id || null })), { week: state.week, outletId: tv.outletId, headline: tv.lead.headline, photoId: tv.lead.who?.id || null }];
  state.press.recentLeads = [...(state.press.recentLeads || []).filter((x) => x.week !== state.week && state.week - x.week < 40), ...rec];
  return feed;
}
const PAPER_COOL = 6;
/**
 * The player's career moment this turn, if there was one (a leadership won, the oath as Prime Minister, a floor
 * crossed, a party left, a seat lost): a front-page story of its own, never paragraph six of a rates story.
 */
export function careerMoment(state, world, weeks) {
  const p = state.player;
  if (!p || (p.position || 'mp') === 'media') return null;
  const ws = new Set(weeks);
  const log = (state.log || []).filter((l) => ws.has(l.week));
  const name = p.name, sur = surname(p.name);
  const pn = (k) => partyLong(k) || 'the party';
  const R = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  const has = (t, f = () => true) => log.find((l) => l.type === t && f(l));
  const pm = has('sworn_in', (l) => l.pm === p.id);
  const won = has('race_decided', (l) => l.winner === p.id) || has('became_leader');
  const crossed = has('crossed_floor', (l) => l.to && l.to !== 'IND');
  const left = has('left_party') || has('expelled');
  const ge = has('general_election');
  const lostSeat = ge && ge.playerWon === false;
  const leaderNow = state.parties?.[p.party]?.leaderId === p.id;
  const founded = has('party_founded');
  if (pm) return { kind: 'pm', headline: `${name} sworn in as Prime Minister`, alts: [`A new Prime Minister: ${sur} takes the oath`, `${sur} takes office at Rideau Hall`], body: [
    `${name} took the oath as Prime Minister at Rideau Hall this week${pm.cause === 'election' ? ', after an election that gave the ' + pn(pm.party) + ' the most seats' : ''}.`,
    `The new Prime Minister arrives with a record the Gallery knows and a cabinet it does not yet. The first test is the House: who will sit where, and who will vote with the new government when the bells ring.`,
    `${sur}'s office said the ministry would be named within days. Across the floor the new opposition said it would judge the government by its first budget, not its first speech.`,
  ] };
  if (won) { const race = won.type === 'race_decided' ? won : null; return { kind: 'leader', alts: [`${pn(p.party)} delegates choose ${sur}`, `${sur} to lead the ${pn(p.party)}`], headline: `${sur} wins the ${pn(p.party)} leadership${race?.ballots > 1 ? ` on the ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][race.ballots] || race.ballots + 'th'} ballot` : ''}`, body: [
    `${name} is the new leader of the ${pn(p.party)} Party${race?.ballots > 1 ? `, elected on the ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][race.ballots] || race.ballots + 'th'} ballot after a convention that went longer than the organisers had planned` : ''}.`,
    `The delegates who did not vote for ${sur} were on the floor when the result was read. How many of them are in the caucus room on Wednesday will say more about the next year than the speech that followed.`,
    `${R ? `In ${R.name}, the riding association had a party of its own. ` : ''}The other parties offered congratulations in the usual words, and their research offices began a file.`,
  ] }; }
  if (crossed) return { kind: 'crossed', headline: `${sur} crosses the floor to the ${pn(crossed.to)}`, alts: [`${sur} joins the ${pn(crossed.to)}`, `A walk across the aisle: ${sur} changes sides`], body: [
    `${name}${R ? `, the member for ${R.name},` : ''} crossed the floor of the House of Commons this week and took a seat with the ${pn(crossed.to)}.`,
    `It is the rarest walk in Parliament, a few steps across the green carpet, and it ends friendships on one side faster than it makes them on the other.`,
    `${R ? `In ${R.name} the question is simpler: whether the people who voted for one party will vote for the member in another.` : 'The question now is who follows, and who never forgives it.'}`,
  ] };
  if (left) return { kind: 'left', alts: [`${sur} leaves the ${pn(left.from)} caucus`, `${sur} goes it alone`], headline: left.type === 'expelled' ? `${sur} expelled from the ${pn(left.from)} caucus` : `${sur} quits the ${pn(left.from)} to sit as an independent`, body: [
    left.type === 'expelled' ? `The ${pn(left.from)} Party expelled ${name} from its caucus this week. ${sur} now sits as an independent.` : `${name} left the ${pn(left.from)} Party this week and now sits as an independent${R ? ` for ${R.name}` : ''}.`,
    `An independent member is called after the parties have spoken, serves on no committee unless the House appoints one, and answers to nobody but the voters at home.`,
    `Old colleagues were careful in public. In the lobby, the word used most was not one that gets printed.`,
  ] };
  if (lostSeat) return { kind: 'seat', alts: [`${sur} beaten at home`, `Voters in ${R?.name || 'the riding'} turn out ${sur}`], headline: leaderNow ? `${pn(p.party)} leader ${sur} loses own seat` : `${sur} defeated in ${R?.name || 'the riding'}`, body: [
    `${name} lost ${R ? `${R.name}` : 'the seat'} in the general election${leaderNow ? `, a defeat for the ${pn(p.party)} leader that the party's own result could not hide` : ''}.`,
    leaderNow ? `A leader without a seat cannot sit in the House. The first question for the party is which member will step aside so that a by-election can be called.` : `The concession speech was short. The volunteers who had knocked on the doors stayed to stack the chairs.`,
    `The other parties were generous in the way winners can afford to be.`,
  ] };
  if (founded) return { kind: 'founded', headline: `${sur} launches a new party`, alts: [`${sur} starts a party of ${p.gender === 'f' ? 'her' : p.gender === 'm' ? 'his' : 'their'} own`, `A new party on the Hill`], body: [`${name} founded a new party this week, and set out to prove that a name and a platform can become an organisation before the next election.`, 'The registered parties were polite about it. Their organisers were counting.'] };
  return null;
}
/** A general election in the player's own riding, for its paper: who won it and every candidate's votes. (A seat the player lost is a careerMoment.) */
function countAtHome(state, world, S, weeks) {
  const gen = S.reports.find((r) => r.kind === 'general' && weeks.includes(r.week)), m = gen?.mine, first = m?.ballot?.[0];
  if (!m?.name || !first?.name) return null;
  const n = (x) => Number(x).toLocaleString('en-CA'), sur = surname(first.name), mp = state.ridings?.[m.id]?.mp;
  const by = m.marginVotes > 0 ? ` by ${m.marginVotes === 1 ? 'one vote' : `${n(m.marginVotes)} votes`}` : '';
  return {
    winner: first.id || (whoOf(state, world, mp)?.name === first.name ? mp : null), headline: `${sur} wins ${m.name}${by}`,
    body: [
      `${first.name} won ${m.name} in the general election${by}. The count: ${m.ballot.map((b) => `${b.name} (${partyWord(state, b.party)}) ${n(b.votes)}`).join('; ')}.`,
      m.was ? `The seat was ${partyWord(state, m.was)} before the vote${m.was === first.party ? ', and it stays that way' : ''}.` : null,
      `The ${partyName(state, gen.government, 'plural')} will form a ${gen.majority ? 'majority' : 'minority'} government, with ${seatsWord(gen.seats[gen.government])}. ${sur} will sit on the ${first.party === gen.government ? 'government' : 'opposition'} side of the House.`,
    ].filter(Boolean),
  };
}
function freshenPapers(state, pages, columns) {
  const ledger = (state.press.paperUsed ||= {});
  const seen = new Set();
  const counts = (x) => words(x).length >= 7;
  const stale = (x) => { if (!counts(x)) return false; const k = phraseKey(x); if (seen.has(k)) return true; const last = ledger[k]; return last != null && last !== state.week && state.week - last < PAPER_COOL; };
  const mark = (para) => { if (words(para).length >= 4 && words(para).length < 14) seen.add(`¶${phraseKey(para)}`); for (const x of sentences(para)) if (counts(x)) seen.add(phraseKey(x)); };
  const scrubPara = (para) => {
    const t = String(para || '');
    // a short stock paragraph (a column's closing line) is judged whole: "That is not a prediction. It is arithmetic."
    if (words(t).length >= 4 && words(t).length < 14) { const k = `¶${phraseKey(t)}`; const last = ledger[k]; if (seen.has(k) || (last != null && last !== state.week && state.week - last < PAPER_COOL)) return ''; }
    const ss = sentences(t);
    if (/["“”]/.test(t)) return ss.some(stale) ? '' : t;
    // when every full sentence of it has run before, its few opening words do not stay behind alone
    const left = ss.filter((x) => !stale(x));
    return left.length < ss.length && !left.some(counts) ? '' : left.join(' ');
  };
  const scrubBody = (body, min = 1) => {
    if (!Array.isArray(body)) return body;
    const got = body.map((para) => scrubPara(para).trim());
    // a lead keeps its length: a paragraph that would be cut stays when the story would run too short without it
    let n = got.filter(Boolean).length;
    for (let i = 0; i < body.length && n < Math.min(min, body.length); i++) if (!got[i] && String(body[i] || '').trim()) { got[i] = String(body[i]).trim(); n++; }
    // and a lead keeps its weight: paragraphs come back whole until it is a full story again
    const wc = () => got.filter(Boolean).join(' ').split(/\s+/).length;
    if (min > 1) for (let i = 0; i < body.length && wc() < 140; i++) got[i] = String(body[i] || '').trim();
    const out = got.filter(Boolean);
    for (const t of out) mark(t);
    return out;
  };
  const me = state.player?.name ? String(state.player.name) : null;
  // the player's own words, the week's set piece and any story about the player are printed as filed: marked, never cut
  const done = new WeakSet();
  const order = [...pages.map((pg) => [pg.lead, true]), ...pages.flatMap((pg) => (pg.stories || []).map((x) => [x, false]))];
  for (const [st, isLead] of order) {
    if (!st || typeof st !== 'object' || done.has(st)) continue;
    done.add(st);
    if (st.own != null) {
      // the desk's story about a piece of the player's: their own sentences stand; what the paper adds is looked at like
      // any other, and the shortest of it stays when fewer than two paragraphs would be left
      const own = st.body.slice(0, st.own), rest = st.body.slice(st.own).map(String), kept = rest.map((t) => scrubPara(t).trim());
      delete st.own;
      for (const i of rest.map((_, j) => j).sort((a, b) => rest[a].length - rest[b].length)) if (!kept[i] && kept.filter(Boolean).length < 2) kept[i] = rest[i];
      st.body = [...own, ...kept.filter(Boolean)];
      for (const para of st.body) mark(para);
      continue;
    }
    if (st.tag === 'player' || st.anchorId || st.tier === 'mega' || (me && (st.body || []).some((x) => String(x).includes(me)))) { for (const para of st.body || []) mark(para); continue; }
    st.body = scrubBody(st.body, isLead ? 3 : 1);
  }
  for (const c of columns || []) { c.body = scrubBody(c.body); c.text = (c.body || []).join('\n'); }
  for (const k of seen) ledger[k] = state.week;
  for (const [k, w] of Object.entries(ledger)) if (state.week - w > 24) delete ledger[k];
}
const surname = (name) => String(name || '').split(' ').slice(-1)[0];
/** Skip the "Mr. Speaker," / "Monsieur le Président," address that opens a speech, so a quote starts with what was said. */
export function skipAddress(text) {
  return String(text || '').trim().replace(/^(Mr\.|Madam|Monsieur le|Madame la)\s+(Speaker|Président|Présidente)\s*[,:.!]?\s*/i, '').replace(/^./, (c) => c.toUpperCase());
}
/** One gossip item, one full stop (the bug printed ".."). */
function cleanGossip(t) { return String(t || '').trim().replace(/\.{2,}$/, '.').replace(/([?!])\.$/, '$1'); }
/** A French paper's paragraph for a live issue. */
function FR_ISSUE_BODY(world, issueId, k = 0) {
  const own = frIssueBody(issueId, k);
  if (own) return own;
  const t = ISSUE_FR[issueId];
  if (!t) return null;
  const i = world.issueById?.[issueId] || (world.issues || []).find((x) => x.id === issueId);
  const sc = i?.partyLines?.SC;
  return `${t} : le gouvernement Clark dit étudier la question; l'opposition l'accuse de tarder.${sc && /[éèàç]|\b(les|des|du)\b/.test(sc) ? ` Chez les créditistes, on prévient : « ${firstSentenceOf(sc)} »` : ''}`;
}
/** Drop a leading repeat of the headline ("Title. Rest" → "Rest") so a deck never restates its headline. */
function dropLead(text, heads) {
  let t = String(text || '').trim();
  for (const h of heads) { const k = String(h || '').trim().replace(/[.!?]$/, ''); if (k && t.toLowerCase().startsWith(k.toLowerCase())) t = t.slice(k.length).replace(/^[.:;,\s—–-]+/, ''); }
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
const shortTime = (i) => ['09:15', '11:40', '14:05', '16:30', '19:10', '21:45'][i % 6];
// every paper has its own Ottawa bureau: a known reporter where the cast has one, and the bureau's other bylines
const BYLINES_EN = ['Ken Lefroy', 'Marjorie Pask', 'Bill Ostrowski', 'Joan Tilley', 'Ross Kerrigan', 'Heather Dunlop', 'Gord Mclean', 'Pat Novotny', 'Shirley Abbott', 'Dennis Furlong', 'Wendy Ashdown', 'Neil Haldane', 'Carol Brimacombe', 'Stan Wojcik', 'Lorna Fairfield', 'Jim Ruttan', 'Elaine Varga', 'Alan Petrie', 'Dave Corriveau', 'Mary Lou Benn'];
const BYLINES_FR = ['Michel Lacasse', 'Hélène Turcot', 'Pierre-Paul Gendron', 'Lise Bissonnette-Roy', 'Jacques Ferland', 'Monique Lavallée', 'André Bastien', 'Suzanne Gaudreau'];
function reporterFor(state, world, outletId, k = 0) {
  if (String(outletId).startsWith('O-local')) return null;
  const odef = world.outletById?.[outletId] || {};
  const real = Object.values(world.npcs).filter((n) => n.kind === 'reporter' && (n.outlet === outletId || n.outletId === outletId)).map((n) => whoOf(state, world, n.id)).filter(Boolean);
  const pool = odef.lang === 'fr' || odef.kind === 'french_daily' ? BYLINES_FR : BYLINES_EN;
  const h = [...String(outletId)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const bureau = [0, 1, 2].map((i) => { const name = pool[(h + i * 7) % pool.length]; return { id: `gen_byline_${outletId}_${i}`, name, kind: 'generated', role: `Reporter, ${odef.name || 'the paper'}`, party: null, gender: '?', real: false, look: null }; });
  const staff = [...real, ...bureau];
  return staff[((state.week || 0) + k) % staff.length] || null;
}
/** A reporter's own piece as the paper prints it: the paragraphs as filed (the dateline kept, trimmed to a column). */
function playerStoryParas(state, world, s) {
  const d = state.player.docs?.[s.docId];
  const raw = String(d?.text || '').trim();
  if (!raw) return [playerStoryBody(state, world, s)];
  let paras = raw.split(/\n{1,}/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && !/^(for immediate release|-30-)$/i.test(x));
  if (paras.length < 2) { const sents = raw.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/); paras = []; for (let i = 0; i < sents.length; i += 2) paras.push(sents.slice(i, i + 2).join(' ')); }
  const out = []; let n = 0;
  for (const p of paras) { const w = p.split(/\s+/).length; if (out.length && n + w > 260) break; out.push(p); n += w; if (out.length >= 6) break; }
  return out;
}
/**
 * What the riding's own paper leads on when no paper picked the player up: the best piece of the turn that was said in
 * public and that can be quoted. A riding's paper prints whatever its member puts out. (A very big event, an election
 * night, a vote that may bring the government down and a maiden speech have pages of their own.)
 */
function homeStory(state, world, { S, weeks, top }) {
  const p = state.player;
  if (isMediaPlayer(state) || p.ridingDeferred || (top && (top.vote || storyTier(top) === 'mega')) || S.reports.some((r) => r.kind === 'general') || S.docs.some((d) => d.kind === 'maiden_speech' && weeks.includes(d.week))) return null;
  const worth = (d) => ({ good: 2, bad: 1.5 }[landed(d)] || 0) + (d.result?.Q ?? 0);
  const d = S.docs.filter((x) => weeks.includes(x.week) && !PRIVATE_KINDS.has(x.kind) && quotesOf(state, world, x).length).sort((a, b) => worth(b) - worth(a))[0];
  return d ? { docId: d.id, outletId: ridingPaperId(state), channel: 'local', headline: truncWords(d.title || pieceHeadline(state, world, d), 12), quote: null, quoteBy: null, week: d.week, kind: d.kind } : null;
}
/** The desk's story about a piece of the player's: the player's own sentences, each once, then what the paper has on the matter. */
function pieceStory(state, world, st, { S, odef, weekly, k }) {
  const p = state.player, d = p.docs?.[st.docId], bare = (q) => q.replace(/(?:…|[.])+$/, '');
  const all = [...new Set([st.quote, ...(d ? quotesOf(state, world, d) : [])].filter(Boolean))];
  // the line a paper chose may be a sentence cut short: the whole one stands for it
  const said = all.filter((q) => !all.some((y) => y !== q && y.length > q.length && y.startsWith(bare(q))));
  // a short line that stands on its own goes over the story; the first one opens it
  const deck = said.slice(1).find((q) => words(q).length <= 20 && !/^(?:They|He|She|It|This|That|These|Those|And|But|So|We)\b/.test(q)) || null;
  const [first, second] = said.filter((q) => q !== deck);
  const own = [playerStoryBody(state, world, { ...st, quote: first || st.quote }), second ? `"${second.replace(/[.]$/, ',')}" ${p.gender === 'f' ? 'she' : p.gender === 'm' ? 'he' : surname(p.name)} added.` : null].filter(Boolean);
  // what the matter is, where the piece names one of the files of the day; else who the minister is that it calls on
  const issueId = (d && issueInWords(state, world, d)?.id) || null, min = d && !issueId ? ministerNamed(state, world, d.text) : null;
  const lede = [...own, ...(min ? [`The minister on that file is ${min.name}, ${min.title}.`] : [])];
  const body = weekly ? composeLocal(state, world, { S, lede, issueId, k, mine: st.kind || 'press_release' }) : composeStory(state, world, { S, odef, lede, issueId, k, mine: true });
  return { deck: deck ? `"${deck}"` : null, body, own: own.length, line: first || null };
}
const isMediaPlayer = (state) => (state.player.position || 'mp') === 'media';
function playerStoryBody(state, world, s, fr = false) {
  const r = world.ridingById[state.player.ridingId];
  const pl = state.player, pos = pl.position || 'mp';
  // a reporter's own story: the by-line, and the source's words where the piece quoted one from the notebook
  if (pos === 'media') return `${pl.name} reports for ${world.outletById?.[pl.outlet]?.name || 'the paper'}${s.quote ? (s.quoteBy ? `. "${s.quote}" ${s.quoteBy} told ${pl.gender === 'f' ? 'her' : pl.gender === 'm' ? 'him' : 'the paper'} on the record.` : `: "${s.quote}"`) : '.'}`;
  // anyone who is not a sitting member is described as what they are (owner feedback 7 Dec)
  if (pos !== 'mp') { const tag = pos === 'senator' ? 'the Senator' : pos === 'candidate' ? (pl.ridingDeferred ? `a ${partyLong(pl.party)} candidate` : `the ${partyLong(pl.party)} candidate in ${r.name}`) : { staffer: 'a party strategist', organiser: 'a party organiser', mla: 'a provincial member', mayor: 'the mayor', lobbyist: 'a government-relations consultant', union: 'a labour leader', business: 'a business leader' }[pos] || 'a party figure'; return `${pl.name}, ${tag}, said this week${s.quote ? `: "${s.quote}"` : '.'}`; }
  if (fr) return `${state.player.name}, député de ${r.name}, ${s.kind === 'qp_question' ? 'a interrogé le gouvernement à la période des questions' : s.kind === 'so43' ? 'a pris la parole aux Communes' : 'a fait une déclaration cette semaine'}${s.quote ? ` : « ${s.quote} »` : '.'}`;
  return `${state.player.name}, the member for ${r.name}, ${s.kind === 'qp_question' ? 'rose in Question Period' : s.kind === 'so43' ? 'told the House' : 'said this week'}${s.quote ? `: "${s.quote}"` : '.'}`;
}
/** Poll view model (§8.2). */
export function pollView(state, world, poll) {
  const series = (state.polls.published || []).slice(-12).map((x) => ({ date: x.published, ...x.national }));
  return { pollster: poll.pollster || pollsterName(state, world, poll.pollsterId), published: poll.published, national: poll.national, series, footnote: poll.footnote };
}
/** Cartoon view model (§8.2). */
export function cartoonView(state, world, c, caption = null) {
  return {
    sceneId: c.sceneId, cast: c.cast.map((x, i) => ({ who: whoOf(state, world, x.npcId), label: Object.values(c.labels || {})[i] || null })), props: c.props,
    caption: caption || cartoonCaption(state, world, c), outletName: world.outletById?.[world.outletsRaw?.cartoonist?.outletId]?.name || (world.outlets || []).find((o) => o.kind === 'broadsheet')?.name || 'The Globe and Mail', signature: 'by "Kip"',
  };
}
