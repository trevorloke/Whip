// The news feed (ARCH §3 press.js, §8.2; DESIGN §9C, §11.2): Gallery Gossip with truth flags (about 2 true in 3),
// the Commentariat and the phone-in voices, the cartoon pick (scene and cast by code; the GM writes only the
// caption), front pages per outlet, the TV bulletin, the radio open-line show, the ticker, Hansard records, the player's
// story and the doorstep read. Code facts + the GM's words (templates when the GM is offline).
import { rngFor } from './rng.js';
import { longDate, weekStart, dowOf, addDays } from './time.js';
import { whoOf, outletRef } from './who.js';
import { card, isActive } from './npc.js';
import { fill, truncWords, cap1 } from './util.js';
import { pollsterName } from './polls.js';

export const WATERMARK = 'AllPol: alternate-history fiction';
const town = (world, state) => world.ridingById[state.player.ridingId].name.split(/[—–-]/)[0].trim();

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
  const fb = world.templates?.gossipFallbacks || [];
  while (items.length < 2 && fb.length) {
    const t = fb[(state.week + items.length) % fb.length];
    items.push({ gossip_id: `G-${state.week}-${items.length + 1}`, about: null, angle: truncWords(t, 25), truth: rng.chance(0.66), fallback: t, source: 'filler' });
  }
  state.press.gossip[state.week] = items;
  return items;
}

/** Commentariat voices for the week: two columns, a letter, the phone-in and the cartoon (3–6). */
export function commentaryVoices(state, world) {
  const voices = (world.voices || []).filter((v) => v.voice_id);
  const rng = rngFor(state, 'voices');
  const cols = rng.shuffle(voices.filter((v) => v.kind === 'column')).slice(0, 2);
  const rest = voices.filter((v) => ['letter', 'callin', 'cartoon'].includes(v.kind));
  const r = world.ridingById[state.player.ridingId];
  return [...cols, ...rest].slice(0, 6).map((v) => ({
    voice_id: v.kind === 'callin' ? `V-openline-${r.id}` : v.voice_id, outlet: v.kind === 'callin' ? `${cap1(world.outletsRaw?.radioPattern?.showTitle || 'Morning open line')}, ${outletRef(state, world, `O-radio-${r.id}`).name}` : v.kind === 'letter' ? outletRef(state, world, `O-local-${r.id}`).name : (world.outletById?.[v.outlet]?.name || v.outlet),
    stance: v.stance, kind: v.kind, bylineNpcId: v.bylineNpcId || null,
  }));
}

// ------------------------------------------------------------------------------------------------ cartoons
const TOPIC_BY_WEEK = (w) => (w >= 26 && w <= 29 ? 'confidence' : w === 28 ? 'budget' : w >= 19 && w <= 25 ? 'minority' : 'backbench');
/**
 * The cartoon pick (D30): a scene by topic and satire dial; cast from the week's newsmakers in the scene's slots;
 * real people only in realSafe scenes.
 */
export function pickCartoon(state, world, { topic = null, newsmakers = [] } = {}) {
  const dial = state.settings.content?.satire || 'sharp';
  const tp = topic || TOPIC_BY_WEEK(state.week);
  const scenes = (world.cartoonScenes || []).filter((s) => (s.satire || []).includes(dial));
  if (!scenes.length) return null;
  const rng = rngFor(state, 'cartoon');
  const byTopic = scenes.filter((s) => (s.topics || []).includes(tp));
  const scene = rng.pick(byTopic.length ? byTopic : scenes);
  const pool = [...new Set([...newsmakers, state.government?.pm, world.partyLeaders?.LIB, state.player.id].filter(Boolean))].filter((id) => isActive(state, world, id));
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
  const label = LABEL_WORDS[tp] || tp;
  const out = { sceneId: scene.id, topic: tp, cast, props, labels: Object.fromEntries(labels.map((l) => [l, label])), satire: dial };
  state.press.cartoon = { ...(state.press.cartoon || {}), [state.week]: out };
  return out;
}
/** The desk-mode caption from CONTENT's caption templates. */
export function cartoonCaption(state, world, c) {
  const t = world.cartoonCaptions?.[c.sceneId]?.[c.satire] || world.cartoonCaptions?.[c.sceneId]?.sharp || '';
  const names = c.cast.map((x) => (x.npcId === state.player.id ? state.player.name : card(state, world, x.npcId)?.name || ''));
  const lbl = Object.values(c.labels || {})[0] || '';
  return fill(t, { cast0: names[0] || 'Ottawa', cast1: names[1] || 'the opposition', label: lbl }) || 'Ottawa, this week.';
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
/** The outlets for this week's world turn: the national broadsheet, the French daily, the tabloid, TV, the riding paper. */
export function outletsForWeek(state, world) {
  const want = ['broadsheet', 'french_daily', 'tabloid', 'tv'];
  const date = state.date || weekStart(state.week || 1);
  const out = [];
  for (const k of want) {
    const o = (world.outlets || []).find((x) => x.kind === k && !x.aliasOf && outletLive(x, date));
    if (o) out.push({ outlet_id: o.id, kind: k });
  }
  out.push({ outlet_id: ridingPaperId(state), kind: 'weekly' });
  // the player's story runs where it was picked up: add that outlet's page when it is not one of the usual four
  for (const st of state.press.playerStories[state.week] || []) {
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

// ------------------------------------------------------------------------------------------------ leads
// Each paper leads with its own story and its own words (owner bug: three papers led with the same headline and the
// same face). CONTENT's outlets.leadTopics maps anchors and issues to topics; outlets.leadAngles holds headline banks
// per slant and topic. The picker follows the reference in tests/content/press.test.js: the first untaken story on
// the outlet's beat, then any untaken story, then its own angle on a story already taken; never a headline another
// outlet already printed. Pure (no state), so the MockGM and assembleFeed agree on the same plan.
const TOPIC_FACES = {
  house: ['npc_joe_clark', 'npc_walter_baker', 'npc_allan_maceachen', 'npc_fabien_roy', 'npc_ed_broadbent', 'npc_pierre_trudeau'],
  economy: ['npc_john_crosbie', 'npc_sinclair_stevens', 'npc_robert_de_cotret', 'npc_pierre_trudeau'],
  energy: ['npc_ray_hnatyshyn', 'npc_peter_lougheed', 'npc_john_crosbie', 'npc_ed_broadbent'],
  unity: ['npc_rene_levesque', 'npc_claude_ryan', 'npc_pierre_trudeau', 'npc_joe_clark'],
  world: ['npc_flora_macdonald', 'npc_joe_clark', 'npc_pierre_trudeau'],
  social: ['npc_ron_atkey', 'npc_flora_macdonald', 'npc_ed_broadbent'],
  west: ['npc_peter_lougheed', 'npc_don_mazankowski', 'npc_ray_hnatyshyn'],
  atlantic: ['npc_james_mcgrath', 'npc_john_crosbie', 'npc_don_jamieson'],
  local: ['npc_bill_davis', 'npc_peter_lougheed'],
};
const LEADERS = ['npc_joe_clark', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_fabien_roy'];
const SLANT_BY_KIND = { broadsheet: 'establishment', french_daily: 'nationalist_fr', tabloid: 'populist_right', tv: 'broadcast_en', weekly: 'regional_en', wire: 'wire', magazine: 'magazine', monthly: 'magazine' };
const rot = (arr, k) => (arr.length ? arr.map((_, i) => arr[(i + k) % arr.length]) : arr);
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };

/**
 * The week's stories: fired anchors first (in date order), then the live issues, rotated by week so the news moves.
 * @param {{week:number, date:string, anchors:Array<{id,title,fired?,npcId?}>}} o
 */
export function weekStories(world, { week = 1, date = null, anchors = [] } = {}) {
  const LT = world.outletsRaw?.leadTopics || {};
  const d = date || weekStart(week);
  const out = [];
  for (const a of anchors) {
    if (a.fired === false || a.skipped) continue;
    const def = (world.anchors || []).find((x) => x.id === a.id) || {};
    out.push({ id: a.id, topic: LT.byAnchorDomain?.[def.domain] || 'house', title: a.title || def.title, anchor: true, npcId: a.npcId || def.npcId || null, kind: def.kind || null, outcome: a.outcome || null });
  }
  const live = (world.issues || []).filter((i) => (!i.live || i.live <= d) && (!i.until || d <= i.until));
  const order = live.slice().sort((a, b) => hashStr(`${week}|${a.id}`) - hashStr(`${week}|${b.id}`));
  for (const i of order.slice(0, 6)) out.push({ id: `I-${i.id}`, topic: LT.byIssue?.[i.id] || 'house', title: i.title, issueId: i.id, anchor: false });
  return out;
}

/**
 * Assign every outlet its own lead. outlets: [{outlet_id}] (looked up in world.outletById). Returns
 * {[outlet_id]: {storyId, topic, title, headline, anchor, issueId, photoId, kind}}.
 */
export function leadPlan(world, { week = 1, outlets = [], stories = [], isActive = null, skipPhotos = [] } = {}) {
  const LA = world.outletsRaw?.leadAngles || {};
  const taken = new Set(); const printed = new Set(); const faces = new Set(skipPhotos.filter(Boolean)); const out = {};
  const ok = (id) => id && (world.npcs?.[id]) && (!isActive || isActive(id)) && !faces.has(id);
  outlets.forEach((ref, idx) => {
    const o = world.outletById?.[ref.outlet_id] || { id: ref.outlet_id, kind: ref.kind };
    const slant = o.slant && LA[o.slant] ? o.slant : SLANT_BY_KIND[o.kind] || 'establishment';
    const bank = LA[slant] || {};
    const fr = o.lang === 'fr';
    const beat = [...(o.beat || []), ...Object.keys(bank).filter((t) => t !== 'generic')];
    const pool = stories.length ? stories : [{ id: 'S-none', topic: 'house', title: '', anchor: false }];
    const story = beat.map((t) => pool.find((s) => s.topic === t && !taken.has(s.id))).find(Boolean) || pool.find((s) => !taken.has(s.id))
      || beat.map((t) => pool.find((s) => s.topic === t)).find(Boolean) || pool[0];
    const first = !taken.has(story.id);
    taken.add(story.id);
    let lines = [...(bank[story.topic] || []), ...(bank.generic || [])];
    if (fr || !story.title) lines = lines.filter((h) => !h.includes('{title}'));
    lines = rot(lines, (week * 3 + idx) % Math.max(1, lines.length)).map((h) => h.replace('{title}', story.title));
    const fb = fr ? world.templates?.frontPageFallbacksFr || [] : world.templates?.frontPageFallbacks || [];
    const headline = (first && story.anchor && !fr && !printed.has(story.title) ? story.title : null) || lines.find((h) => !printed.has(h))
      || rot(fb, week + idx).find((h) => !printed.has(h)) || `${story.title || 'Ottawa'}: ${o.name || ''}`.trim();
    printed.add(headline);
    // a face for the lead: the story's newsmaker, then the topic's people, then the leaders; never one already used
    const photoId = [story.npcId, ...rot(TOPIC_FACES[story.topic] || [], idx), ...LEADERS].find(ok) || null;
    if (photoId) faces.add(photoId);
    out[ref.outlet_id] = { storyId: story.id, topic: story.topic, title: story.title, headline, anchor: !!story.anchor, issueId: story.issueId || null, photoId, kind: story.kind || null, first };
  });
  return out;
}
// A French paper's lead paragraph by topic (the anchors' and issues' own words are English).
const FR_BODY = {
  house: 'Le gouvernement minoritaire de M. Clark compte ses appuis à la Chambre des communes, où chaque vote peut devenir une question de confiance.',
  economy: 'La hausse des taux d\'intérêt pèse sur les ménages et les petites entreprises, et l\'opposition réclame un plan.',
  energy: 'Le prix du pétrole divise Ottawa et les provinces productrices; les consommateurs québécois attendent la facture.',
  unity: 'À l\'approche du référendum, Ottawa cherche encore sa réponse au gouvernement Lévesque.',
  world: 'La politique étrangère du nouveau gouvernement fait débat jusque dans ses propres rangs.',
  social: 'Paroisses et familles se mobilisent; Ottawa promet de suivre le rythme des parrainages.',
  west: 'L\'Ouest réclame sa part, et le gouvernement Clark doit ménager ses appuis albertains.',
  atlantic: 'Les députés des Maritimes rappellent au gouvernement le poids de la pêche.',
  local: 'Les régions attendent des nouvelles d\'Ottawa.',
};
/** Two short paragraphs for an issue lead, from the parties' lines (positions, never a real person's words). */
function issueBody(world, issueId, slant) {
  const i = world.issueById?.[issueId] || (world.issues || []).find((x) => x.id === issueId);
  if (!i) return [];
  const L = i.partyLines || {};
  const opp = slant === 'liberal_progressive' || slant === 'populist_fr' ? 'NDP' : slant === 'nationalist_fr' ? 'SC' : 'LIB';
  const name = { LIB: 'the Liberals', NDP: 'the New Democrats', SC: 'the Créditistes' };
  const out = [];
  if (L.PC) out.push(`The government's line: "${truncWords(L.PC, 34)}"`);
  if (L[opp] || L.LIB) out.push(`For ${name[L[opp] ? opp : 'LIB']}: "${truncWords(L[opp] || L.LIB, 34)}"`);
  return out;
}

/** A Hansard record for a document (the Hansard view and the feed). */
export function hansardEntry(state, world, doc, { interjections = [] } = {}) {
  const r = world.ridingById[state.player.ridingId];
  const h = world.templates?.hansard || {};
  const ints = [...interjections];
  if (doc.result?.band === 'triumph' || doc.result?.band === 'success') ints.push(h.hear || 'Some hon. Members: Hear, hear!');
  if (doc.qp?.speaker_intervention === 'order') ints.push(h.order || 'Mr. Speaker: Order, please.');
  return {
    date: addDays(weekStart(doc.week), 1 + (doc.kind === 'qp_question' ? 1 : 0)), speaker: whoOf(state, world, state.player.id), riding: r.name, lang: doc.lang || 'en',
    text: truncWords(doc.text, 400), translation: doc.lang === 'fr', interjections: ints.slice(0, 3), kind: doc.kind === 'qp_question' ? 'qp' : doc.kind === 'so43' ? 'so43' : 'speech',
    reply: doc.qp?.minister_reply ? { speaker: whoOf(state, world, doc.qp.minister_npc_id), text: truncWords(doc.qp.minister_reply, 120) } : null,
  };
}

// ------------------------------------------------------------------------------------------------ the feed
/**
 * Assemble the week's Feed (§8.2) from code facts and the GM's words (a validated world_turn output, or the
 * MockGM's templated one). Always: the national broadsheet, the riding weekly, the TV card and the ticker.
 * @param {object} facts {anchors:[], gossip:[], cartoon, poll, playerStories:[], econ, ledgerDigest:[], events:[]}
 */
export function assembleFeed(state, world, wt, facts = {}) {
  const p = state.player;
  const rng = rngFor(state, 'feed');
  const date = addDays(weekStart(state.week), 5);
  const tpl = world.templates || {};
  const heads = {};
  for (const h of wt?.headlines || []) (heads[h.outlet_id] ||= []).push(h);
  const playerStory = (state.press.playerStories[state.week] || [])[0] || null;
  const fallback = (i) => (tpl.frontPageFallbacks || ['Ottawa watches and waits'])[(state.week + i) % Math.max(1, (tpl.frontPageFallbacks || ['x']).length)];
  const narration = Object.fromEntries((wt?.anchor_narration || []).map((n) => [n.anchor_id, n.text]));
  const outlets = outletsForWeek(state, world).filter((o) => o.kind !== 'tv');
  const poll = facts.poll ? pollView(state, world, facts.poll) : null;
  const cartoon = facts.cartoon ? cartoonView(state, world, facts.cartoon, facts.cartoonCaption || (wt?.commentary || []).find((c) => c.kind === 'cartoon')?.text) : null;
  const columns = (wt?.commentary || []).filter((c) => c.kind === 'column').map((c) => {
    const v = (facts.voices || []).find((x) => x.voice_id === c.voice_id);
    return { voice: whoOf(state, world, v?.bylineNpcId || null) || whoOf(state, world, p.people.local_editor), outletName: v?.outlet || '', text: c.text };
  }).slice(0, 2);
  const letters = (wt?.commentary || []).filter((c) => c.kind === 'letter').map((c) => ({ from: `A reader in ${town(world, state)}`.slice(0, 40), text: c.text })).slice(0, 2);
  const month = Number(String(date).slice(5, 7)) || 6;
  const season = month >= 11 || month <= 3 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'fall';
  const WEATHER = { winter: ['Cloudy, flurries late', 'Clearing and cold', 'Snow, blowing snow', 'Sunny, bitterly cold'], spring: ['Showers, clearing', 'Cool, clearing', 'Sunny and mild', 'Rain, then sun'], summer: ['Sunny and warm', 'Hazy, hot, humid', 'Thundershowers late', 'Sunny and mild'], fall: ['Cool, clearing', 'Rain, then flurries', 'Sunny and crisp', 'Cloudy, cold'] }[season];
  const ROUNDS = { winter: ['back from Ottawa', 'at the winter carnival', 'on the doorsteps', 'hears from the riding'], spring: ['back from Ottawa', 'at the spring show', 'on the doorsteps', 'hears from the riding'], summer: ['back from Ottawa', 'at the summer fair', 'on the doorsteps', 'hears from the riding'], fall: ['back from Ottawa', 'at the fall fair', 'on the doorsteps', 'hears from the riding'] }[season];
  const firedAnchors = (facts.anchors || []).filter((a) => a.fired && !a.skipped);
  const plan = leadPlan(world, {
    week: state.week, outlets: outletsForWeek(state, world).filter((o) => o.kind !== 'weekly'),
    stories: weekStories(world, { week: state.week, date: state.date, anchors: firedAnchors }), isActive: (id) => isActive(state, world, id), skipPhotos: [p.id],
  });
  const printed = new Set();
  const usedFaces = new Set();
  const anchorById = Object.fromEntries(firedAnchors.map((a) => [a.id, a]));
  const pages = outlets.map((o, i) => {
    const ref = outletRef(state, world, o.outlet_id);
    const odef = world.outletById?.[o.outlet_id] || {};
    const mine = playerStory && (playerStory.outletId === o.outlet_id || (o.kind === 'weekly' && playerStory.channel === 'local'));
    const hs = (heads[o.outlet_id] || []).filter((h) => h?.text);
    const pl = plan[o.outlet_id];
    let lead;
    if (mine) lead = { headline: playerStory.headline, deck: playerStory.quote ? `"${playerStory.quote}"` : null, byline: reporterFor(state, world, o.outlet_id), body: [playerStoryBody(state, world, playerStory)], photo: whoOf(state, world, p.id), kicker: o.kind === 'weekly' ? 'LOCAL' : null, tag: 'player' };
    else if (o.kind === 'weekly') lead = { headline: hs[0]?.text || `${p.name.split(' ').slice(-1)[0]} ${ROUNDS[state.week % 4]}`, deck: null, byline: whoOf(state, world, p.people.local_editor), body: [facts.doorstep || 'The member was in the riding this week.'], photo: whoOf(state, world, p.id), kicker: 'LOCAL', tag: 'riding' };
    else {
      const a = pl?.anchor ? anchorById[pl.storyId] : null;
      const gmHead = hs.find((h) => !printed.has(h.text))?.text || null;
      const headline = gmHead || pl?.headline || fallback(i);
      const fr = (odef.lang || ref.lang) === 'fr';
      const body = fr ? [FR_BODY[pl?.topic] || FR_BODY.house] : a ? [truncWords(dropLead(narration[a.id] || a.outcome || wt?.world_desk || '', [headline, a.title]), 120)] : pl?.issueId ? issueBody(world, pl.issueId, odef.slant) : [];
      if (!body.length) body.push(truncWords(wt?.world_desk || wt?.week_summary || fallback(i + 1), 120));
      const photoId = pl?.photoId && !usedFaces.has(pl.photoId) ? pl.photoId : null;
      lead = { headline, deck: a && pl.first ? truncWords(dropLead(narration[a.id] || a.outcome || '', [headline, a.title]), 30) || null : null, byline: reporterFor(state, world, o.outlet_id), body, photo: photoId ? whoOf(state, world, photoId) : null, kicker: a && pl.kind === 'setpiece' ? 'EXTRA' : null, tag: 'world', topic: pl?.topic || null, issueId: !gmHead || gmHead === pl?.headline ? pl?.issueId || null : null, anchorId: a?.id || null };
    }
    printed.add(lead.headline);
    if (lead.photo?.id && lead.tag === 'world') usedFaces.add(lead.photo.id);
    // second-string stories: the GM's other headlines, then the week's other stories in this paper's own words
    const stories = hs.slice(1, 3).filter((h) => !printed.has(h.text)).map((h) => ({ headline: h.text, body: [], byline: null, photo: null, tag: 'world' }));
    if (o.kind !== 'weekly' && stories.length < 2) {
      for (const other of Object.values(plan)) {
        if (stories.length >= 2) break;
        if (!other || other.storyId === pl?.storyId || other.headline === lead.headline || stories.some((x) => x.headline === other.title)) continue;
        if (odef.lang === 'fr' || !other.title) continue;
        const oa = other.anchor ? anchorById[other.storyId] : null;
        stories.push({ headline: other.title, body: oa ? [truncWords(dropLead(narration[oa.id] || oa.outcome || '', [other.title]), 60)].filter(Boolean) : [], byline: null, photo: null, tag: 'world', topic: other.topic, issueId: other.issueId || null, anchorId: other.anchor ? other.storyId : null });
      }
    }
    for (const x of stories) printed.add(x.headline);
    if (!mine && playerStory && o.kind === 'weekly') stories.unshift({ headline: playerStory.headline, body: [playerStoryBody(state, world, playerStory)], byline: null, photo: whoOf(state, world, p.id), tag: 'player' });
    return {
      outlet: ref, date, dateLine: longDate(date), edition: o.kind === 'tabloid' ? 'HOME EDITION' : o.kind === 'weekly' ? null : (tpl.kickers || ['LATE CITY'])[0], price: o.kind === 'weekly' ? '15¢' : '25¢',
      lead, stories, poll: o.kind === 'broadsheet' ? poll : null, cartoon: o.kind === 'broadsheet' ? cartoon : null, columns: o.kind === 'broadsheet' ? columns : [], letters: o.kind === 'weekly' ? letters : [],
      weather: WEATHER[rng.int(0, 3)], watermark: WATERMARK,
    };
  });
  const tvO = (world.tv?.outletId && world.outletById?.[world.tv.outletId]) || (world.outlets || []).find((x) => x.kind === 'tv');
  const tvHeads = tvO ? (heads[tvO.id] || []).filter((h) => h?.text) : [];
  const tvPlan = tvO ? plan[tvO.id] : null;
  const tvHead = tvHeads.find((h) => !printed.has(h.text))?.text || tvPlan?.headline || pages[0]?.lead.headline || fallback(0);
  const tv = {
    show: tvO?.show || world.tv?.show || 'The National', network: tvO?.name || 'CBC Television', outletId: tvO?.id || null, anchor: whoOf(state, world, Object.values(world.npcs).find((n) => n.role === 'anchor')?.id || null),
    lead: { headline: tvHead, text: `${rng.pick(tpl.tvLeadIns || ['Good evening.'])} ${truncWords(wt?.world_desk || pages[0]?.lead.body?.[0] || '', 40)}`, who: tvPlan?.photoId && !usedFaces.has(tvPlan.photoId) ? whoOf(state, world, tvPlan.photoId) : null },
    items: [...tvHeads.slice(1, 3).filter((h) => h.text !== tvHead).map((h) => ({ headline: h.text, text: '', who: null })), ...(playerStory && playerStory.channel === 'national' ? [{ headline: playerStory.headline, text: playerStory.quote || '', who: whoOf(state, world, p.id) }] : [])],
  };
  const host = p.people.phone_in_host;
  const callins = (wt?.commentary || []).filter((c) => c.kind === 'callin').map((c) => ({ from: (c.text.match(/^Caller from ([^:]+):/) || [])[1] || town(world, state), text: c.text.replace(/^Caller from [^:]+:\s*/, '') }));
  const callers = callins.length ? callins : (tpl.callers || []).slice(0, 2).map((t, i) => ({ from: town(world, state), text: fill(t, { town: town(world, state) }).replace(/^Caller from [^:]+:\s*/, '') })).filter((_, i) => (state.week + i) % 2 === 0 || i === 0);
  const rp = world.outletsRaw?.radioPattern || world.radioPattern || {};
  const radio = { show: (world.ridingById[p.ridingId]?.language === 'francophone' ? rp.showFr : rp.showTitle) || cap1(rp.show || 'Morning open line'), station: outletRef(state, world, `O-radio-${p.ridingId}`).name, host: whoOf(state, world, host), callers: callers.slice(0, 3) };
  const gw = Object.fromEntries((wt?.gossip || []).map((g) => [g.gossip_id, g.text]));
  const gossipItems = (state.press.gossip[state.week] || []).map((g) => ({ id: g.gossip_id, text: gw[g.gossip_id] || g.fallback || cap1(g.angle) + '.', status: 'rumour' }));
  const columnist = Object.values(world.npcs).find((n) => n.role === 'columnist')?.id || Object.values(world.npcs).find((n) => n.kind === 'reporter')?.id;
  const econ = state.economy?.weekly;
  const tickerT = (tpl.tickerFillers || []).map((t) => fill(t, { cad: econ?.cad ?? '85', prime: econ?.prime ?? '13' }));
  const tickerRaw = [...firedAnchors.map((a) => ({ text: a.title.toUpperCase(), outletId: 'O-cp' })), ...pages.map((pg) => ({ text: pg.lead.headline.toUpperCase(), outletId: pg.outlet.id })), { text: tv.lead.headline.toUpperCase(), outletId: tv.outletId || 'O-cp' }, ...tickerT.slice(0, 2).map((t) => ({ text: t, outletId: 'O-cp' }))];
  const seenT = new Set();
  const ticker = tickerRaw.filter((t) => t.text && !seenT.has(t.text) && seenT.add(t.text)).slice(0, 8);
  // the media calendar (real closures and mergers on their documented dates) runs on the wire that week
  const wk0 = weekStart(state.week), wk1 = addDays(wk0, 6);
  const media = (world.outletsRaw?.mediaCalendar || []).filter((e) => e.date >= wk0 && e.date <= wk1).map((e) => ({ text: e.title, urgent: false }));
  const wire = [...(facts.wire || []), ...media].map((w2, i) => ({ text: w2.text, urgent: !!w2.urgent, at: `${dowOf(addDays(weekStart(state.week), i % 5))} ${shortTime(i)}` }));
  const hansard = (state.press.hansard || []).filter((h) => h.week === state.week).map((h) => { const d = p.docs[h.docId]; return d ? hansardEntry(state, world, d) : null; }).filter(Boolean);
  const feed = { week: state.week, ticker, pages, tv, radio, cartoon, gossip: { columnist: whoOf(state, world, columnist), items: gossipItems }, hansard, poll, wire };
  state.press.feed[state.week] = feed;
  state.press.frontPages[state.week] = pages.map((pg) => ({ outletId: pg.outlet.id, headline: pg.lead.headline, tag: pg.lead.tag }));
  return feed;
}
/** Drop a leading repeat of the headline ("Title. Rest" → "Rest") so a deck never restates its headline. */
function dropLead(text, heads) {
  let t = String(text || '').trim();
  for (const h of heads) { const k = String(h || '').trim().replace(/[.!?]$/, ''); if (k && t.toLowerCase().startsWith(k.toLowerCase())) t = t.slice(k.length).replace(/^[.:;,\s—–-]+/, ''); }
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
const shortTime = (i) => ['09:15', '11:40', '14:05', '16:30', '19:10', '21:45'][i % 6];
function reporterFor(state, world, outletId) {
  const r = Object.values(world.npcs).find((n) => n.kind === 'reporter' && (n.outlet === outletId || n.outletId === outletId));
  return r ? whoOf(state, world, r.id) : null;
}
function playerStoryBody(state, world, s) {
  const r = world.ridingById[state.player.ridingId];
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
