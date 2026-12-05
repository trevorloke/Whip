// The news feed (ARCH §3 press.js, §8.2; DESIGN §9C, §11.2): Gallery Gossip with truth flags (about 2 true in 3),
// the Commentariat and the phone-in voices, the cartoon pick (scene and cast by code; the GM writes only the
// caption), front pages per outlet, the TV bulletin, the radio Open Line, the ticker, Hansard records, the player's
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
    voice_id: v.kind === 'callin' ? `V-openline-${r.id}` : v.voice_id, outlet: v.kind === 'callin' ? `Open Line, ${outletRef(state, world, `O-radio-${r.id}`).name}` : v.kind === 'letter' ? outletRef(state, world, `O-local-${r.id}`).name : (world.outletById?.[v.outlet]?.name || v.outlet),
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
/** The outlets for this week's world turn: the national broadsheet, the French daily, the tabloid, TV, the riding weekly. */
export function outletsForWeek(state, world) {
  const want = ['broadsheet', 'french_daily', 'tabloid', 'tv'];
  const out = [];
  for (const k of want) { const o = (world.outlets || []).find((x) => x.kind === k); if (o) out.push({ outlet_id: o.id, kind: k }); }
  out.push({ outlet_id: `O-local-${state.player.ridingId}`, kind: 'weekly' });
  // the player's story runs where it was picked up: add that outlet's page when it is not one of the usual four
  for (const st of state.press.playerStories[state.week] || []) {
    if (!st.outletId || out.some((o) => o.outlet_id === st.outletId) || String(st.outletId).startsWith('O-local')) continue;
    const o = world.outletById?.[st.outletId];
    if (o && o.kind !== 'tv' && o.kind !== 'radio') out.push({ outlet_id: o.id, kind: o.kind });
  }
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
  const anchorLead = (facts.anchors || []).find((a) => a.fired && !a.skipped);
  const fallback = (i) => (tpl.frontPageFallbacks || ['Ottawa watches and waits'])[(state.week + i) % Math.max(1, (tpl.frontPageFallbacks || ['x']).length)];
  const pmWho = whoOf(state, world, state.government?.pm);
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
  const pages = outlets.map((o, i) => {
    const ref = outletRef(state, world, o.outlet_id);
    const mine = playerStory && (playerStory.outletId === o.outlet_id || (o.kind === 'weekly' && playerStory.channel === 'local'));
    const hs = heads[o.outlet_id] || [];
    let lead;
    if (mine) lead = { headline: playerStory.headline, deck: playerStory.quote ? `"${playerStory.quote}"` : null, byline: reporterFor(state, world, o.outlet_id), body: [playerStoryBody(state, world, playerStory)], photo: whoOf(state, world, p.id), kicker: o.kind === 'weekly' ? 'LOCAL' : null, tag: 'player' };
    else if (o.kind === 'weekly') lead = { headline: hs[0]?.text || `${p.name.split(' ').slice(-1)[0]} ${ROUNDS[state.week % 4]}`, deck: null, byline: whoOf(state, world, p.people.local_editor), body: [facts.doorstep || 'The member was in the riding this week.'], photo: whoOf(state, world, p.id), kicker: 'LOCAL', tag: 'riding' };
    else lead = { headline: hs[0]?.text || (anchorLead ? anchorLead.title : fallback(i)), deck: anchorLead ? truncWords(narration[anchorLead.id] || anchorLead.outcome || '', 30) : null, byline: reporterFor(state, world, o.outlet_id), body: [truncWords(narration[anchorLead?.id] || wt?.week_summary || wt?.world_desk || fallback(i + 1), 120)], photo: newsmakerFor(state, world, anchorLead) || pmWho, kicker: anchorLead?.kind === 'setpiece' ? 'EXTRA' : null, tag: 'world' };
    const stories = hs.slice(1, 3).map((h) => ({ headline: h.text, body: [], byline: null, photo: null, tag: 'world' }));
    if (!mine && playerStory && o.kind === 'weekly') stories.unshift({ headline: playerStory.headline, body: [playerStoryBody(state, world, playerStory)], byline: null, photo: whoOf(state, world, p.id), tag: 'player' });
    return {
      outlet: ref, date, dateLine: longDate(date), edition: o.kind === 'tabloid' ? 'HOME EDITION' : o.kind === 'weekly' ? null : (tpl.kickers || ['LATE CITY'])[0], price: o.kind === 'weekly' ? '15¢' : '25¢',
      lead, stories, poll: o.kind === 'broadsheet' ? poll : null, cartoon: o.kind === 'broadsheet' ? cartoon : null, columns: o.kind === 'broadsheet' ? columns : [], letters: o.kind === 'weekly' ? letters : [],
      weather: WEATHER[rng.int(0, 3)], watermark: WATERMARK,
    };
  });
  const tvO = (world.outlets || []).find((x) => x.kind === 'tv');
  const tvHeads = tvO ? heads[tvO.id] || [] : [];
  const tv = {
    show: 'The Nightly', network: tvO?.name || 'DBC Television', anchor: whoOf(state, world, Object.values(world.npcs).find((n) => n.role === 'anchor')?.id || null),
    lead: { headline: tvHeads[0]?.text || pages[0]?.lead.headline || fallback(0), text: `${rng.pick(tpl.tvLeadIns || ['Good evening.'])} ${truncWords(wt?.world_desk || pages[0]?.lead.body?.[0] || '', 40)}` },
    items: [...tvHeads.slice(1, 3).map((h) => ({ headline: h.text, text: '', who: null })), ...(playerStory && playerStory.channel === 'national' ? [{ headline: playerStory.headline, text: playerStory.quote || '', who: whoOf(state, world, p.id) }] : [])],
  };
  const host = p.people.phone_in_host;
  const callins = (wt?.commentary || []).filter((c) => c.kind === 'callin').map((c) => ({ from: (c.text.match(/^Caller from ([^:]+):/) || [])[1] || town(world, state), text: c.text.replace(/^Caller from [^:]+:\s*/, '') }));
  const callers = callins.length ? callins : (tpl.callers || []).slice(0, 2).map((t, i) => ({ from: town(world, state), text: fill(t, { town: town(world, state) }).replace(/^Caller from [^:]+:\s*/, '') })).filter((_, i) => (state.week + i) % 2 === 0 || i === 0);
  const radio = { show: 'Open Line', station: outletRef(state, world, `O-radio-${p.ridingId}`).name, host: whoOf(state, world, host), callers: callers.slice(0, 3) };
  const gw = Object.fromEntries((wt?.gossip || []).map((g) => [g.gossip_id, g.text]));
  const gossipItems = (state.press.gossip[state.week] || []).map((g) => ({ id: g.gossip_id, text: gw[g.gossip_id] || g.fallback || cap1(g.angle) + '.', status: 'rumour' }));
  const columnist = Object.values(world.npcs).find((n) => n.role === 'columnist')?.id || Object.values(world.npcs).find((n) => n.kind === 'reporter')?.id;
  const econ = state.economy?.weekly;
  const tickerT = (tpl.tickerFillers || []).map((t) => fill(t, { cad: econ?.cad ?? '85', prime: econ?.prime ?? '13' }));
  const ticker = [...(facts.anchors || []).filter((a) => a.fired).map((a) => ({ text: a.title.toUpperCase(), outletId: 'O-cws' })), ...(wt?.headlines || []).slice(0, 3).map((h) => ({ text: h.text.toUpperCase(), outletId: h.outlet_id })), ...tickerT.slice(0, 2).map((t) => ({ text: t, outletId: 'O-cws' }))].slice(0, 8);
  const wire = (facts.wire || []).map((w2, i) => ({ text: w2.text, urgent: !!w2.urgent, at: `${dowOf(addDays(weekStart(state.week), i % 5))} ${shortTime(i)}` }));
  const hansard = (state.press.hansard || []).filter((h) => h.week === state.week).map((h) => { const d = p.docs[h.docId]; return d ? hansardEntry(state, world, d) : null; }).filter(Boolean);
  const feed = { week: state.week, ticker, pages, tv, radio, cartoon, gossip: { columnist: whoOf(state, world, columnist), items: gossipItems }, hansard, poll, wire };
  state.press.feed[state.week] = feed;
  state.press.frontPages[state.week] = pages.map((pg) => ({ outletId: pg.outlet.id, headline: pg.lead.headline, tag: pg.lead.tag }));
  return feed;
}
const shortTime = (i) => ['09:15', '11:40', '14:05', '16:30', '19:10', '21:45'][i % 6];
function reporterFor(state, world, outletId) {
  const r = Object.values(world.npcs).find((n) => n.kind === 'reporter' && (n.outlet === outletId || n.outletId === outletId));
  return r ? whoOf(state, world, r.id) : null;
}
function newsmakerFor(state, world, a) {
  if (!a) return null;
  const id = a.npcId && isActive(state, world, a.npcId) ? a.npcId : a.npcId ? a.npcId : null;
  return id ? whoOf(state, world, id) : null;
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
    caption: caption || cartoonCaption(state, world, c), outletName: (world.outlets || []).find((o) => o.kind === 'broadsheet')?.name || 'The Ledger', signature: 'by "Kip"',
  };
}
