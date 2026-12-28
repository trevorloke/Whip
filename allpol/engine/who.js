// The `Who` view model (ARCH §8.2): every person in every view. Shared by views.js and press.js.
import { ministerEntry } from './ministry.js';
import { mainPortfolio, clipRole } from './util.js';
import { personKind } from './ids.js';
import { card, regardView } from './npc.js';
import { partyOf } from './parties.js';
import { POSTS } from './rules/thresholds.js';

const ROLE_WORDS = {
  association_president: 'Riding association president', treasurer_agent: 'Association treasurer', legislative_assistant: 'Legislative assistant',
  secretary: 'Constituency secretary', constituency_staff: 'Constituency office', notable_employer: 'Local employer', notable_union: 'Union local president',
  notable_clergy: 'Clergy', notable_reeve_or_mayor: 'Mayor', notable_farm_or_fish: 'Farm and fish leader', notable_community: 'Community leader',
  local_rival: 'Ambitious local party member', local_editor: 'Editor, the local paper', phone_in_host: 'Open-line show host', gallery_reporter: 'Press Gallery reporter',
  regional_deputy_whip: 'Regional deputy whip', mp: 'Member of Parliament', campaign_chair: 'Campaign chair',
};

const PLAYER_ROLE = { candidate: 'Candidate', senator: 'Senator', staffer: 'Party strategist', organiser: 'Party organiser', mla: 'Provincial member', mayor: 'Mayor', lobbyist: 'Lobbyist', union: 'Labour leader', business: 'Business leader' };
/** A minister's title in full, as the ministry of the day has it, or null. */
export function ministerTitle(state, world, id) {
  const min = ministerEntry(state, world, id);
  return min ? String(min.portfolio || mainPortfolio(min.portfolios) || min.title || 'Minister').replace(/^Minister\s*[—–-]\s*/, '') : null;
}
/** A short role line (≤ 40 chars). */
export function roleOf(state, world, id) {
  if (id === state.player?.id) {
    // a caption names the seat; only a post the papers would print (parliamentary secretary, regional chair) replaces it
    const post = state.player.posts.filter((x) => (POSTS[x.post]?.tier ?? 0) >= 1 && ['parl_secretary', 'regional_chair'].includes(x.post)).slice(-1)[0];
    const pl = state.player, pos = pl.position || 'mp';
    const rn = pl.ridingDeferred ? '' : world.ridingById[pl.ridingId]?.name || '';
    if (pos === 'media') return `Press Gallery, ${world.outletById?.[pl.outlet]?.name || 'the Gallery'}`.slice(0, 48);
    const ind = state.membership ? state.membership.status === 'independent' : pl.party === 'OTH';
    if (pos === 'candidate' && pl.party && state.parties?.[pl.party]?.leaderId === pl.id) return (state.government?.party === pl.party ? 'Prime Minister, without a seat' : 'Party leader, seeking a seat').slice(0, 48);
    if (pos !== 'mp') return (rn && pos === 'candidate' ? `${ind ? 'Independent candidate' : 'Candidate'}, ${rn}` : (ind && pl.footing) || PLAYER_ROLE[pos] || 'Party member').slice(0, 48);
    if (pl.minister?.title && pl.party === (state.government?.party || 'PC')) return clipRole(pl.minister.title);
    return (post ? POSTS[post.post].label : `MP for ${rn}`).slice(0, 48);
  }
  const n = card(state, world, id);
  if (!n) return '';
  // offices as they stand in this game: the ministry of the day, the leaders the parties have now
  const min = ministerTitle(state, world, id);
  if (min) return clipRole(min);
  if (Object.values(state.parties || {}).some((x) => x.leaderId === id)) return `Leader, ${partyOf(state, world, id) || ''}`.slice(0, 48);
  if (Object.values(world.partyLeaders || {}).includes(id) && state.npcs?.[id]?.status !== 'dead') { const sits = Object.values(state.ridings || {}).some((r) => r.mp === id); return `Former leader, ${partyOf(state, world, id) || ''}${sits ? '' : ' (no seat)'}`.slice(0, 48); }
  if (world.houseOfficers?.speaker === id) return 'Speaker of the House';
  // the people at home of a player with no riding carry their own label (creation.settleHomePeople)
  if (n.home && n.roleLabel) return String(n.roleLabel).slice(0, 48);
  if (n.role && ROLE_WORDS[n.role]) return ROLE_WORDS[n.role];
  if (n.kind === 'reporter') return (world.outletById?.[n.outlet || n.outletId]?.name ? `Reporter, ${world.outletById[n.outlet || n.outletId].name}` : 'Press Gallery reporter').slice(0, 48);
  const rid = n.ridingId || Object.keys(state.ridings || {}).find((k) => state.ridings[k].mp === id);
  if (rid && state.ridings?.[rid]?.mp === id) return `MP for ${world.ridingById[rid]?.name || rid}`.slice(0, 48);
  return String(n.roleLabel || n.role || n.kind || '').replace(/_/g, ' ').slice(0, 48);
}

/**
 * Build a Who. `withRegard` adds the regard label (Rolodex and thread views). `mood`/`expression` pass through.
 * @returns {{id, name, kind, party, role, ridingName?, gender, born, real, look, mood?, expression?, regard?}}
 */
/** A readable name for an id whose card is gone (a folded record) or never existed (an office): never "Unknown". */
function nameFromId(id) {
  const raw = String(id || '');
  if (/^(fic|npc|real)_[a-z]/.test(raw)) {
    const small = new Set(['of', 'the', 'and', 'for', 'de', 'du', 'la', 'le']);
    return raw.replace(/^(fic|npc|real)_/, '').replace(/_\d+$/, '').split('_').map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  }
  return 'A former member';
}
export function whoOf(state, world, id, { withRegard = false, mood = null, expression = null } = {}) {
  if (!id) return null;
  const isPlayer = id === state.player?.id;
  const n = isPlayer ? state.player : card(state, world, id);
  const kind = isPlayer ? 'player' : personKind(id) || 'fictional';
  const rid = isPlayer ? state.player.ridingId : n?.ridingId;
  const w = {
    id, name: n?.name || nameFromId(id), kind: kind === 'unknown' ? 'fictional' : kind, party: partyOf(state, world, id) || null, role: roleOf(state, world, id),
    gender: n?.gender === 'f' || n?.gender === 'm' ? n.gender : '?', born: n?.born ?? null, real: !!(n?.real && !isPlayer), look: isPlayer ? state.player.look ?? null : null,
  };
  if (rid && world.ridingById?.[rid] && !(isPlayer && state.player.ridingDeferred)) w.ridingName = world.ridingById[rid].name;
  // a journalist wears the press badge, never a party's (owner feedback 7 Dec)
  if (isPlayer && state.player.position === 'media') { w.party = null; w.press = world.outletById?.[state.player.outlet]?.name || 'Press Gallery'; }
  else if (!isPlayer && (n?.kind === 'reporter' || n?.kind === 'media')) w.press = world.outletById?.[n.outlet || n.outletId]?.name || 'Press Gallery';
  if (isPlayer && state.player.styledAs) w.styled = state.player.styledAs;   // how the press and the House describe them
  if (mood) w.mood = mood;
  if (expression) w.expression = expression;
  if (withRegard && !isPlayer) w.regard = regardView(state, world, id);
  return w;
}
export const MOOD_EXPRESSION = { friendly: 'smile', neutral: 'neutral', guarded: 'worried', hostile: 'frown' };

/** OutletRef (ARCH §8.2). The riding paper and the open-line station are synthesized from the localPatterns. */
export function outletRef(state, world, id) {
  const o = world.outletById?.[id];
  if (o) return { id: o.id, name: o.name, kind: o.kind, mastheadStyle: o.mastheadStyle || 'broadsheet_classic', lang: o.lang || 'en', motto: o.motto || '' };
  const r = world.ridingById?.[state.player?.ridingId];
  const lp = world.outletsRaw?.localPatterns || {};
  const town = r ? r.name.split(/[—–-]/)[0].trim() : 'Town';
  if (String(id).startsWith('O-local')) {
    const fr = r?.language === 'francophone';
    return { id, name: (fr ? lp.hebdo || 'Le journal communautaire de {town}' : lp.weekly || 'The {town} community paper').replace('{town}', town), kind: 'weekly', mastheadStyle: fr ? lp.hebdoStyle || 'hebdo_local' : lp.mastheadStyle || 'weekly_local', lang: fr ? 'fr' : 'en', motto: lp.motto || '' };
  }
  if (String(id).startsWith('O-radio')) {
    const rp = world.outletsRaw?.radioPattern || {};
    // a station is a dial position, not a riding (facts review: a station named after the electoral district)
    const freqs = rp.freqs || ['1150'];
    const key = String(r?.id || 'x');
    let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return { id, name: `AM ${freqs[h % freqs.length]}`, kind: 'radio', mastheadStyle: rp.mastheadStyle || 'radio_open_line', lang: 'en', motto: '' };
  }
  return { id, name: id, kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', lang: 'en', motto: '' };
}
