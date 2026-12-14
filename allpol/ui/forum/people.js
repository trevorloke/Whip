// Forum furniture for people: the PolUK-style career signature under each post ("Member of Parliament for
// Peterborough (1979–present)"), the post count and the standing stars in the author sidebar. Built from the world's
// public record (riding, first election, ministry, House officers, party leaders, a reporter's paper) and the
// player's own sheet. Presentation only: nothing here moves a number. Dates never run past the game's present.
import { st, W, rng, who } from '../core.js';
import { ui } from './store.js';
import { ministersNow, officersNow, leadersNow, homeBase, issueOfText, issueTrust, regardOf } from '../bridge.js';
import { sigLines, sigBio } from '../../engine/backstory.js';

const PROV = { NL: 'Nfld.', PE: 'P.E.I.', NS: 'N.S.', NB: 'N.B.', QC: 'Que.', ON: 'Ont.', MB: 'Man.', SK: 'Sask.', AB: 'Alta.', BC: 'B.C.', YT: 'Yukon', NT: 'N.W.T.' };
const OFFICER = { speaker: 'Speaker of the House of Commons', governmentHouseLeader: 'Government House Leader', chiefGovernmentWhip: 'Chief Government Whip', oppositionHouseLeader: 'Opposition House Leader', chiefOppositionWhip: 'Chief Opposition Whip', ndpHouseLeader: 'NDP House Leader' };
const LEADER = { PC: 'Leader of the Progressive Conservative Party', LIB: 'Leader of the Liberal Party', NDP: 'Leader of the New Democratic Party', SC: 'Leader of Social Credit' };
const BG = { teacher: 'schoolteacher', municipal: 'municipal councillor', lawyer: 'lawyer', farmer: 'farmer', business: 'businessman', union: 'trade unionist', journalist: 'journalist', doctor: 'physician', military: 'served in the Forces', staffer: 'political staffer', clergy: 'clergy', fisher: 'fisherman', oil: 'oilpatch', academic: 'professor' };
const year = () => { const s = st(); return 1979 + Math.floor(((s?.week || 1) + 22) / 52); };

/** The career lines for a Who (2–3 short lines, most senior first). */
export function signature(w) {
  if (!w || !w.id) return [];
  const s = st(), world = W();
  if (!s || !world) return [];
  if (w.kind === 'player' || w.id === s.player?.id) {
    const p = s.player, r = p.ridingDeferred ? null : world.ridingById[p.ridingId], pos = p.position || 'mp';
    const where = r ? `${r.name}${r.prov ? `, ${PROV[r.prov] || r.prov}` : ''}` : '';
    const leads = s.parties?.[p.party]?.leaderId === p.id, pm = s.government?.pm === p.id;
    const lines = [];
    if (pos === 'media') { lines.push(`Parliamentary Press Gallery · ${world.outletById?.[p.outlet]?.name || 'the Gallery'}`); }
    else {
      if (pm) lines.push('Prime Minister of Canada'); else if (leads) lines.push(`Leader of the ${partyLong(p.party)} Party`);
      if (pos === 'mp') lines.push(`Member of Parliament for ${where || 'the riding'} (${String(p.electedOn || '1979').slice(0, 4)}–present)`);
      else if (pos === 'candidate') lines.push(where ? `${partyLong(p.party)} candidate for ${where}` : p.party === 'OTH' ? 'Independent candidate, riding to be chosen' : `Seeking a ${partyLong(p.party)} nomination`);
      else lines.push(({ senator: `Senator${p.division ? ` for ${PROV[p.division] || p.division}` : ''}`, staffer: p.party === 'OTH' ? 'Political consultant' : 'Party strategist', organiser: p.party === 'OTH' ? 'Independent organiser' : 'Party organiser', mla: `Member of the provincial legislature, ${PROV[p.present?.prov || homeBase(s, world).prov] || 'at home'}`, mayor: `Mayor of ${p.present?.place || homeBase(s, world).town}`, lobbyist: 'Government relations consultant, Ottawa', union: 'Labour leader', business: 'Business leader' })[pos] || 'In public life');
      const ms = s.membership?.status || (p.party === 'OTH' ? 'independent' : 'member');
      if (ms === 'independent') lines.push(pos === 'mp' || pos === 'senator' ? 'Sits as an independent' : p.footing || 'Of no party');
      else if (ms === 'suspended') lines.push(`${partyLong(s.membership.home)} member · suspended from caucus`);
      else if (pos === 'mp' || pos === 'senator') lines.push(`${partyLong(p.party)} caucus${pm || leads ? '' : s.government?.party === p.party ? (pos === 'mp' ? ' · government backbench' : ' · government side') : ''}`);
      else if (!['lobbyist', 'union', 'business'].includes(pos) && ms === 'member') lines.push(`${partyLong(p.party)} Party of Canada`);
    }
    // a life told in the builder signs with its record and its trade; an older sheet with its backgrounds
    const told = sigLines(s, world);
    if (told) { lines.push(...told); return lines; }
    const was = (p.background || []).map((b) => BG[b] || String(b).replace(/_/g, ' ')).filter(Boolean);
    if (was.length) lines.push(`Formerly ${was.join(', ')}${p.hometown ? `, ${p.hometown}` : ''}`);
    return lines;
  }
  const n = world.npcs[w.id] || s.generated?.[w.id];
  if (!n) return w.role ? [w.role] : [];
  if (n.kind === 'reporter' || n.kind === 'media') {
    const o = world.outletById?.[n.outletId || n.outlet];
    return [`Parliamentary Press Gallery${o ? ` · ${o.name}` : ''}`, n.beat ? String(n.beat).split(';')[0].replace(/^./, (c) => c.toUpperCase()) : null].filter(Boolean);
  }
  const lines = [];
  // offices as they stand in this game: the ministry of the day, the officers and leaders the House has now
  const s0 = st();
  const min = (s0 ? ministersNow(s0, world) : world.ministry || []).find((m) => m.npcId === w.id);
  const since = (orig) => (orig ? '1979–present' : `${String(s0?.government?.since || s0?.date || '1979').slice(0, 4)}–present`);
  for (const [k, id] of Object.entries(s0 ? officersNow(s0, world) : world.houseOfficers || {})) if (id === w.id && OFFICER[k]) lines.push(`${OFFICER[k]}${world.houseOfficers?.[k] === id ? ' (1979–present)' : ''}`);
  for (const [party, id] of Object.entries(s0 ? leadersNow(s0, world) : world.partyLeaders || {})) if (id === w.id && LEADER[party]) lines.push(LEADER[party]);
  if (min) lines.push(...(min.portfolios || [min.title]).slice(0, 2).map((t) => `${t} (${since(min.original)})`));
  if (n.riding) { const fe = Number(n.firstElected); lines.push(`Member of Parliament for ${n.riding}${n.prov ? `, ${PROV[n.prov] || n.prov}` : ''}${fe && fe <= year() ? ` (${fe}–present)` : ''}`); }
  if (!lines.length && w.role) lines.push(w.role);
  return lines.slice(0, 3);
}
const partyLong = (p) => ({ PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[p] || 'Independent');

/** Post count and standing stars: the player's are earned (posts, profile); everyone else's are seeded by stature. */
export function standing(w) {
  const s = st(), world = W();
  if (!w || !s) return {};
  if (w.kind === 'player' || w.id === s.player?.id) {
    const u = ui();
    const own = new Map();
    for (const p of Object.values(u.posts || {}).flat()) if (p && p.author === s.player.id && p.kind !== 'question') own.set(p.origId || p.id, p);
    const posted = new Set([...own.values()].map((p) => p.docId).filter(Boolean));
    const mine = own.size;
    const docs = Object.entries(s.player.docs || {}).filter(([id, d]) => d.status && !['draft', 'judging'].includes(d.status) && !posted.has(id)).length;
    const prof = Number(s.player.meters?.profile) || 0;
    return { posts: mine + docs, stars: Math.max(1, Math.min(5, 1 + Math.floor(prof / 20))) };
  }
  const n = world?.npcs[w.id];
  const r = rng('standing', w.id);
  const tier = n?.tier || (w.kind === 'generated' ? 'C' : 'B');
  const base = { S: [900, 3200, 5], A: [300, 1100, 4], B: [80, 420, 3], C: [12, 160, 2] }[tier] || [12, 160, 2];
  return { posts: r.int(base[0], base[1]), stars: base[2] };
}
/** A Who dressed for a post: signature, post count, stars. */
export function dress(w) {
  if (!w || typeof w !== 'object' || !w.id) return w;
  if (/^fic_(office|library|pc_head)/.test(w.id)) return w;
  const me = w.kind === 'player' || w.id === st()?.player?.id;
  return { ...w, sig: signature(w), sigCustom: me ? (ui().sig || '') : '', sigBio: me ? sigBio(st()) : bioLine(w), ...standing(w) };
}
/** An NPC's signature bio (owner feedback 7 Dec): career and hometown from the record, else birth and first election. */
export function bioLine(w) {
  const world = W(), s = st();
  const n = world?.npcs?.[w.id] || s?.generated?.[w.id];
  if (!n) return '';
  const b = n.bio && typeof n.bio === 'object' ? n.bio : null;
  const born = b?.born || n.born;
  const home = b?.hometown ? String(b.hometown).replace(/, Canada$/, '') : n.hometown || '';
  const career = b?.career || (typeof n.bio === 'string' ? n.bio : '') || n.traitNote || '';
  const bits = [career, [born ? `b. ${born}` : '', home].filter(Boolean).join(', ')].filter(Boolean);
  if (!bits.length && n.firstElected) bits.push(`First elected ${n.firstElected}`);
  const out = bits.join(' · ');
  return out.length > 220 ? `${out.slice(0, 217).replace(/\s+\S*$/, '')}…` : out;
}
/** The player's own signature: up to 300 characters, kept with the save. Formatting: **bold**, *italic*, new lines. */
export function setSignature(text) { ui().sig = String(text || '').slice(0, 300); }
/** "Hear, hear!" bookkeeping: seeded applause on others' posts, plus the player's own (kept with the save). */
export function hearBase(postId, kind) { if (kind === 'gm' || kind === 'system' || kind === 'division') return 0; return rng('hear', postId).int(0, 24); }
/**
 * Who applauds an NPC's post, from where the room stands (not a dice roll): the author's own party applauds its own
 * (more in the House, more for a minister or a leader), a party trusted on the thread's issue draws more, the
 * player's friends in the room join in, and the other side heckles in the Commons. Fixed with the week: a frozen
 * week keeps its count. → { hear, heckle }
 */
const LOUD = new Set(['qp', 'commons', 'floor', 'convention']);
const ROOMY = new Set(['caucus', 'party_forum', 'regional_caucus', 'cabinet']);
export function npcHears(post, thread) {
  const a = post?.author;
  if (!a || a.kind === 'player' || ['gm', 'system', 'division', 'speaker', 'chat'].includes(post.kind)) return { hear: 0, heckle: 0 };
  const s = st(), w = W();
  const r = rng('stance', `${thread?.id || ''}~${a.id || a.name || ''}~${String(Array.isArray(post.body) ? post.body.join(' ') : post.body || '').slice(0, 80)}`);
  const board = thread?.board || '';
  const loud = LOUD.has(board), roomy = ROOMY.has(board);
  let hear = 0, heckle = 0;
  if (a.party) {
    const own = partyMembers(a.party).length;
    let rate = loud ? 0.1 : roomy ? 0.08 : 0.035;
    const n = who(a.id);
    if (/Prime Minister|Leader|Minister/.test(`${n?.role || ''} ${a.role || ''}`)) rate *= 1.5;
    hear = own * rate;
    // a party trusted on the thread's issue draws a little more
    try { const iss = issueOfText(s, w, thread?.title || ''); const tr = iss ? issueTrust(s, iss.id)[a.party] || 0 : 0; hear += Math.max(-3, Math.min(4, tr * 3)); } catch { /* no issue */ }
    if (loud) { const opp = Object.keys(mpCacheBy()).filter((p) => p !== a.party).reduce((t, p) => t + partyMembers(p).length, 0); heckle = Math.round(opp * 0.03 + r.int(0, 2)); }
  } else hear = r.int(0, 3);
  // the player's friends in the room
  try { if (a.id && s?.player && regardOf(s, w, a.id) >= 3) hear += 2; } catch { /* not a card */ }
  hear = Math.max(0, Math.round(hear + r.int(-2, 2)));
  return { hear, heckle };
}
function mpCacheBy() { partyMembers(''); return mpCache.by; }
/** The posts the player has said "Hear, hear!" to: the engine's record (player.hears), plus older saves' client marks. */
export function heard() { const s = st(); const u = ui(); u.heard ||= {}; return { ...u.heard, ...(s?.player?.hears || {}) }; }
export function unhear(postId) { const u = ui(); if (u.heard) delete u.heard[postId]; }
const BAND_HEARS = { triumph: [28, 60], success: [14, 30], solid: [10, 22], mixed: [4, 12], muddle: [3, 9], flop: [0, 3], disaster: [0, 2] };
let mpCache = null;
function partyMembers(party) {
  const w = W();
  if (!mpCache || mpCache.w !== w) { mpCache = { w, by: {} }; for (const n of Object.values(w?.npcs || {})) if (n.ridingId && n.party) (mpCache.by[n.party] ||= []).push(n.id); }
  return mpCache.by[party] || [];
}
/**
 * Who else said "Hear, hear!" to a post: a count and up to two names (members of the party the post speaks for;
 * the House applauds its own). The player's own posts are applauded by NPCs too: more when the piece landed.
 * → { count, names: [string], much: boolean }
 */
export function applause(post, { band = null, mine = false } = {}) {
  const a = post.author;
  if (!a || post.kind === 'gm' || post.kind === 'system' || post.kind === 'division' || post.kind === 'speaker' || post.kind === 'chat') return null;
  const r = rng('applause', post.id);
  const isPlayer = a.kind === 'player';
  let count = (post.reactions?.hear || 0);
  // the player's judged pieces: the engine fixed who applauded and how many (it has real effects at the turn's end)
  const real = isPlayer && post.docId ? st()?.player?.docs?.[post.docId]?.applause : null;
  if (real) { const names = (real.by || []).map((id) => who(id)?.name).filter(Boolean); return { count: real.count + (mine ? 1 : 0), names: names.slice(0, 2), mine, much: real.count >= 20, real: true }; }
  // the player's free posts: only the applause the engine recorded (those who answered it) carries names
  if (isPlayer && !post.docId) {
    const rec = st()?.playerPosts?.applause?.[post.origId || post.id];
    if (rec) { const names = (rec.by || []).map((id) => who(id)?.name).filter(Boolean); return { count: rec.count + (mine ? 1 : 0), names: names.slice(0, 2), mine, much: rec.count >= 20, real: true }; }
    return { count: mine ? 1 : 0, names: [], mine, much: false };
  }
  if (isPlayer) { const [lo, hi] = BAND_HEARS[band] || [2, 14]; count += r.int(lo, hi); } else count += Number.isFinite(post.hears) ? post.hears : npcHears(post, null).hear;
  const pool = partyMembers(a.party).filter((id) => id !== a.id);
  const names = [];
  for (let i = 0; i < Math.min(2, count, pool.length); i++) { const x = who(pool[r.int(0, pool.length - 1)]); if (x?.name && !names.includes(x.name) && x.party === a.party) names.push(x.name); }
  return { count: count + (mine ? 1 : 0), names, mine, much: count + (mine ? 1 : 0) >= 20 };
}
