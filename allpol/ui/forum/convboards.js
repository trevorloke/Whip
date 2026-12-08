// The convention's own forum (owner, 7 Dec): for the player's party, a private room with the host-city contest, the
// resolutions book as one consolidated, graphic reference post, the delegates' talk about the count, and a thread
// for each of the three days; for everyone, a public floor with the same events as the papers and the Gallery had
// them. The threads are written by the engine (engine/convpress.js); this file turns them into posts and draws the
// figures.
import { st, W, extra, esc, who } from '../core.js';
import { forumThreads, forumFigure } from '../../engine/convpress.js';

const num = (n) => Number(n).toLocaleString('en-CA');
function figure(conv, kind) {
  const F = forumFigure(st(), W(), conv, kind);
  if (!F) return '';
  const link = `<p><a class="ui-btn ui-btn--small ui-btn--gold" href="#convention/${esc(conv.id)}">${conv.status === 'held' ? 'The convention, day by day ›' : 'Go to the convention ›'}</a></p>`;
  if (kind === 'book') {
    const lean = (v) => `<span class="ui-cv-lean" role="img" aria-label="${v >= 0.35 ? 'for' : v <= -0.35 ? 'against' : 'divided'}"><i style="left:${(50 + v * 45).toFixed(0)}%"></i></span>`;
    const rows = F.rows.map((r) => `<li class="ui-cv-res"><p><b>${esc(r.no)}</b> ${esc(r.title)} ${r.pct != null ? `<span class="ui-chip${r.carried ? ' ui-chip--pmb' : ' ui-chip--whip'}">${r.carried ? 'Carried' : 'Lost'} ${esc(r.pct)}%</span>` : r.status === 'killed' ? '<span class="ui-chip ui-chip--whip">Died in workshop</span>' : r.status === 'merged' ? '<span class="ui-chip">Merged</span>' : r.plenary ? '<span class="ui-chip ui-chip--gm">Plenary</span>' : ''}</p><p class="ui-dim">${esc(r.sponsor)}, ${esc(r.from)} · the leader's office is ${r.leader > 0 ? 'for it' : r.leader < 0 ? 'against it' : 'neutral'}</p><p class="ui-cv-leans"><span>Members ${lean(r.member)}</span><span>Caucus ${lean(r.caucus)}</span></p></li>`).join('');
    return `<figure class="ui-ref ui-cv-fig"><figcaption>The resolutions, in the committee's order: who moves each, where the leader's office stands, and how the membership and the caucus lean (the marker to the left is against, to the right is for).</figcaption><ul class="ui-cv-reslist">${rows}</ul>${link}</figure>`;
  }
  const side = F.band;
  return `<figure class="ui-ref ui-cv-fig"><div class="ui-cv-bar is-${esc(side)}" role="img" aria-label="${esc(F.pct)} per cent approve"><span class="ui-cv-fill" style="width:${Math.min(100, F.pct).toFixed(1)}%"></span><i class="ui-cv-tick" style="left:50%"><b>50</b></i><i class="ui-cv-tick" style="left:70%"><b>70</b></i></div><p class="ui-cv-figure"><b>${esc(F.pct.toFixed(1))}</b> per cent: ${esc(num(F.approve))} to ${esc(num(F.disapprove))}</p>
    <ul class="ui-cv-regions">${F.regions.map((r) => { const t = r.approve + r.disapprove || 1; return `<li><span class="ui-cv-rname">${esc(r.region)}</span><span class="ui-cv-rbar"><i style="width:${((r.approve / t) * 100).toFixed(1)}%"></i></span><b>${esc(r.approve)}–${esc(r.disapprove)}</b></li>`; }).join('')}</ul><p class="ui-cv-split"><span>Members <b>${esc(F.members)}%</b></span><span>Caucus <b>${esc(F.caucus)}%</b></span></p>${link}</figure>`;
}
export function makeConventionBoards({ P }) {
  const author = (p, conv) => { if (p.player) return who(st().player.id); if (p.npcId) { try { return who(p.npcId); } catch { /* a name is enough */ } } return extra(`gen_cv_${conv.id}_${String(p.name).replace(/[^a-z]/gi, '').toLowerCase()}`, p.name, p.role, { party: /Press Gallery/.test(p.role) ? null : conv.party, gender: p.gender || '?' }); };
  const build = (conv, inside) => forumThreads(st(), W(), conv, { inside }).map((t) => ({ id: `${inside ? 'cvp' : 'cvf'}-${t.id}`, title: inside ? t.title : `${partyOf(conv)}: ${t.title}`, starter: author(t.posts[0], conv), week: t.week, sticky: !!t.sticky, tags: t.tags || [], posts: t.posts.map((p, i) => P('post', author(p, conv), p.week, p.day, p.time, p.paras.map((x) => String(x).trim()).filter(Boolean), { id: `${inside ? 'cvp' : 'cvf'}-${t.id}-${i}`, ...(p.figure ? { figure: figure(conv, p.figure) } : {}) })) }));
  const partyOf = (conv) => ({ PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Social Credit' }[conv.party] || st().parties[conv.party]?.short || 'The party');
  const list = () => (st().conventions?.list || []).filter((c) => c.status !== 'cancelled');
  /** The player's own party: its convention to come, and the one just held. Private to the party. */
  function partyThreads(c) {
    const mine = c.p.position === 'media' ? null : c.p.party;
    const out = [];
    for (const conv of list().filter((x) => x.party === mine).slice(-2).reverse()) { try { out.push(...build(conv, true)); } catch { /* a thread less */ } }
    return out;
  }
  /** Everyone: every party's conventions as the public saw them. */
  function floorThreads() {
    const out = [];
    for (const conv of list().slice().sort((a, b) => (b.heldWeek || b.week) - (a.heldWeek || a.week)).slice(0, 6)) { try { out.push(...build(conv, false)); } catch { /* a thread less */ } }
    return out;
  }
  return { partyThreads, floorThreads };
}
