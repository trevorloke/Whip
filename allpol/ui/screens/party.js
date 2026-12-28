// Your party (owner, 7 Dec: "Allow a player to become an independent, get booted from their party (automatic
// independent) and to apply to defect (pending approval from that party)"). One page for where you stand with
// parties: member, suspended or independent; the whip's file and its clear lines; a hearing you can play; leaving,
// with the real consequences before you confirm; applying to another party and pressing the case while it decides;
// invitations; and, for a leader, the cases and applicants that wait on you. A Gallery reporter never sees it.
import { S, g, st, art, esc, toast, who, weekOfLabel } from '../core.js';
import { confirmDialog } from '../kit/dialog.js';

const F = { reason: 'principle', party: null, approach: 'quiet', goBetween: null, sponsors: [], post: '', nomination: '', debts: false, style: 'walk', ask: 'post' };
const face = (id, size = 'sm') => { try { const w = id ? who(id) : null; return w ? art.face(w, { size, name: false }) : ''; } catch { return ''; } };
const opts = (list, action, { chosen = null, data = '' } = {}) => `<div class="ui-live-opts">${list.map((o) => `<button type="button" class="ui-live-opt${chosen === o.id ? ' is-on' : ''}" data-action="${action}" data-id="${esc(o.id)}"${data} aria-pressed="${chosen === o.id}"><b>${esc(o.label)}</b>${o.preview ? `<span>${esc(o.preview)}</span>` : ''}</button>`).join('')}</div>`;
const head = (k, t, p) => `<header class="ui-pagehead"><p class="ui-kicker">${k}</p><h1>${esc(t)}</h1><p>${p}</p></header>`;
const list = (xs, cls = '') => (xs.length ? `<ul class="ui-pty-list ${cls}">${xs.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
const chip = (t, kind = '') => `<span class="ui-chip${kind ? ` ui-chip--${kind}` : ''}">${esc(t)}</span>`;
const PTAG = { PC: 'PC', LIB: 'Liberal', NDP: 'NDP', SC: 'Social Credit', OTH: 'Independent' };
const back = '<p class="ui-more-link"><a href="#party">Your party ›</a> · <a href="#career">Career ›</a> · <a href="#office">My Office ›</a></p>';
const NONE = `<section class="ui-pty"><div class="ui-panel"><h1>No party</h1><p>A Press Gallery reporter carries no party card, sits in no caucus and answers to no whip. Nothing here applies to you.</p><p><a class="ui-btn" href="#office">Back to the desk</a></p></div></section>`;

export function render({ args }) {
  const v = g().party();
  if (!v) return NONE;
  const sub = args[0] || '';
  if (sub === 'leave') return leavePage(v);
  if (sub === 'hearing') return hearingPage(v);
  if (sub === 'apply') return applyPage(v);
  return main(v);
}

// ------------------------------------------------------------------------------------------------ the compact panel (Career, My Office)
/** The 'Your party' panel shown on the Career page and in My Office. '' for the Gallery. */
export function partyPanel() {
  let v = null;
  try { v = g().party(); } catch { v = null; }
  if (!v) return '';
  const d = v.discipline;
  const badge = v.status === 'member' ? (d && d.stage > 0 ? chip(d.stageWord, 'whip') : chip('In good standing', 'pmb')) : v.status === 'suspended' ? chip('Suspended from caucus', 'whip') : chip('Independent', 'locked');
  const needs = v.pending.length ? `<p class="ui-pty-needs"><b>Waiting on you:</b> ${v.pending.map((x) => `<a href="${esc(x.href || '#party')}">${esc(x.text)}</a>`).join(' ')}</p>` : '';
  const app = v.application && v.application.status !== 'probation' ? `<p>Your application to the ${esc(v.application.nick)}: <b>${esc(v.application.status)}</b>${['pending', 'deferred'].includes(v.application.status) ? `, decision expected in ${esc(v.application.weeksLeft)} week${v.application.weeksLeft === 1 ? '' : 's'}` : ''}. <a href="#party/application">See who is for and against ›</a></p>` : '';
  return `<div class="ui-panel ui-partypanel" id="ui-partypanel"><h2>Your party ${badge}</h2><p>${esc(v.statusLine)}</p>${needs}${app}
  <div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#party">Your party page</a>${v.leave.can ? '<a class="ui-btn" href="#party/leave">Sit as an independent…</a>' : ''}${v.applyTo.length && !v.application ? `<a class="ui-btn" href="#party/apply">${v.status === 'independent' ? 'Apply to join a party…' : 'Apply to another party…'}</a>` : ''}</div></div>`;
}

// ------------------------------------------------------------------------------------------------ the page
function main(v) {
  const s = st();
  const kick = '<a href="#career">Career</a> · <a href="#office">My Office</a>';
  const title = v.status === 'member' ? `Your party: ${v.partyName}` : v.status === 'suspended' ? `Suspended from the ${v.partyName} caucus` : 'You sit as an independent';
  return `<section class="ui-pty">${head(kick, title, `${esc(v.statusLine)} ${v.seat ? esc(v.arithmetic.line) : ''}`)}
  ${needs(v)}${aftermath(v)}${hearingCard(v)}${courting(v)}${invitations(v)}${application(v)}${suspension(v)}${discipline(v)}${independent(v)}${leader(v)}${moves(v)}${founding(v)}${history(v)}</section>`;
}
function needs(v) {
  if (!v.pending.length) return '';
  return `<div class="ui-panel ui-live-yours" id="needs"><h2>${art.icon('bell', { size: 20 })} Waiting on you</h2><p class="ui-help">These are yours alone to settle. Nothing here is decided while you are away, and the weeks will not run ahead until you have dealt with them.</p>${list(v.pending.map((x) => `<a href="${esc(x.href || '#party')}">${esc(x.text)}</a>`))}</div>`;
}
function aftermath(v) {
  const a = v.aftermath;
  if (!a) return '';
  const head2 = a.kind === 'joined' ? 'The first days in a new party' : a.kind === 'expelled' ? 'The first days outside' : 'The first days on your own';
  return `<div class="ui-panel${a.open ? ' ui-live-yours' : ''}" id="first-days"><h2>${art.icon('star', { size: 20 })} ${head2}</h2><p class="ui-help">${a.open ? `These moments come once${a.weeksLeft ? `, and pass in ${a.weeksLeft} week${a.weeksLeft === 1 ? '' : 's'}` : ', and pass with this week'}. What you do in them is remembered.` : 'You have had these moments. They are remembered.'}</p>
  ${a.moments.map((mo) => `<article class="ui-pty-offer"><h3>${esc(mo.title)}</h3>${mo.done ? `<p>${esc(mo.done.text)}</p>` : `<p>${esc(mo.text)}</p>${mo.options.some((o) => o.text) ? `<label class="ui-field"><span>If you speak: your words</span><textarea id="party-moment-${esc(mo.id)}" rows="4" maxlength="3000" placeholder="Say it as you would say it to them."></textarea></label>` : ''}<div class="ui-live-opts">${mo.options.map((o) => `<button type="button" class="ui-live-opt" data-action="party-moment" data-moment="${esc(mo.id)}" data-id="${esc(o.id)}"><b>${esc(o.label)}${o.hours ? ` (${o.hours} h)` : ''}</b><span>${esc(o.preview)}</span></button>`).join('')}</div>`}</article>`).join('')}
  ${a.qp ? `<p><b>Question Period:</b> ${esc(a.qp)} <a href="#qp">Question Period ›</a></p>` : ''}</div>`;
}
function meterLine(d) {
  const pct = (n) => Math.max(0, Math.min(100, n));
  return `<div class="ui-pty-meter" role="img" aria-label="The whip's file stands at ${esc(d.heat)}; a private warning at ${d.lines.private}, a formal warning at ${d.lines.formal}, a hearing at ${d.lines.hearing}"><span class="ui-pty-fill" style="width:${pct(d.heat)}%"></span>${[['private', 'Private warning'], ['formal', 'Formal warning'], ['hearing', 'Hearing']].map(([k, l]) => `<i style="left:${d.lines[k]}%" title="${l} at ${d.lines[k]}"></i>`).join('')}</div><p class="ui-dim">The file stands at <b>${esc(d.heat)}</b>. Private warning at ${d.lines.private}, formal warning at ${d.lines.formal}, a ${esc(d.room.hearing)} at ${d.lines.hearing}. A quiet week takes ${d.lines.decay} off.</p>`;
}
function discipline(v) {
  const d = v.discipline;
  if (!d || v.status !== 'member') return '';
  if (v.leads) return `<div class="ui-panel" id="discipline"><h2>Discipline</h2><p>You are the leader: no whip keeps a file on you. A caucus removes a leader by other means (a leadership review, a race), and members who are trouble to you are below.</p></div>`;
  const last = d.warnings.find((w) => ['private', 'formal'].includes(w.level));
  return `<div class="ui-panel" id="discipline"><h2>${art.icon('mace', { size: 20 })} Where you stand with ${esc(d.room.officer)} ${chip(d.stageWord, d.stage ? 'whip' : 'pmb')}</h2>
  <p class="ui-help">A party puts a member out only for what the member did, and only by steps: a private warning, a formal warning, then a ${esc(d.room.hearing)} where you can speak. ${esc(d.next)}</p>
  ${meterLine(d)}
  ${d.danger ? `<p class="ui-dim">Danger lines: your standing with the whip is ${esc(d.danger.whip)} (the file grows each week it is at ${d.danger.whipLine} or below); your standing in caucus is ${esc(d.danger.caucus)} (danger at ${d.danger.caucusLine} or below).</p>` : ''}
  ${d.offences.length ? `<h3>On the file</h3>${list(d.offences.map((o) => `<small>${esc(weekOfLabel(o.week))}</small> ${esc(cap(o.line || o.text))} <span class="ui-dim">(+${o.weight})</span>`), 'ui-live-trail')}` : '<p class="ui-ok">Nothing on your file.</p>'}
  ${last ? `<h3>${last.level === 'formal' ? 'The formal warning' : 'The private warning'}${last.from ? ` from ${esc(last.from)}` : ''}</h3><blockquote class="ui-pty-quote">${esc(last.text)}</blockquote>${d.canAnswer ? `<p class="ui-help">Answer it once. Words cool the file; only conduct closes it.</p>${opts(d.answers.filter((a) => a.id !== 'explain'), 'party-answer')}<label class="ui-field"><span>Or explain yourself, in your own words</span><textarea id="party-explain" rows="4" maxlength="2000" placeholder="Why you did it, what it had to do with the people you represent, and what you will do now."></textarea></label><div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="party-answer" data-id="explain">Send the explanation</button></div>` : last.answered ? `<p class="ui-ok">You answered: ${esc({ apologise: 'an apology', explain: 'an explanation', defy: 'you would do it again' }[last.answered] || last.answered)}.</p>` : ''}` : ''}
  ${d.undertaking ? `<p><b>Your undertaking:</b> ${esc(d.undertaking.text)} (until ${esc(weekOfLabel(d.undertaking.until))}). Breaking it is itself a ground for expulsion.</p>` : ''}
  <details class="ui-pty-details"><summary>What goes on a member's file</summary>${list(d.weights.map((w) => `${esc(cap(w.say))} <span class="ui-dim">(+${w.w})</span>`))}</details>
  ${v.nominationVote && !v.nominationVote.result ? `<p><b>The nomination:</b> the ${esc(v.partyName)} association in ${esc(v.nominationVote.riding)} votes on you in ${v.nominationVote.weeksLeft} week${v.nominationVote.weeksLeft === 1 ? '' : 's'}. Your standing at home and the health of the association decide it; work in the riding moves both.</p>` : v.nominationVote?.result ? `<p><b>The nomination:</b> ${v.nominationVote.result.won ? `the members chose you, ${v.nominationVote.result.mine} votes to ${v.nominationVote.result.theirs}.` : `the members voted ${v.nominationVote.result.theirs} to ${v.nominationVote.result.mine} for ${esc(v.nominationVote.result.rival)}; the leader signed your papers over their heads.`}</p>` : v.nominationGuarantee === 'other' ? '<p><b>The nomination:</b> the leader has guaranteed you another riding. Choose it in My Office and you arrive as the nominated candidate.</p>' : ''}
  ${leaveLine(v)}</div>`;
}
const leaveLine = (v) => (v.leave.can ? `<div class="ui-tray-acts"><a class="ui-btn" href="#party/leave">Sit as an independent…</a>${v.applyTo.length && !v.application ? '<a class="ui-btn" href="#party/apply">Apply to another party…</a>' : ''}</div><p class="ui-dim">Leaving is immediate and you will see exactly what it costs before you confirm. Joining another party is an application that party decides.</p>` : `<p class="ui-dim">${esc(v.leave.why || '')}</p>`);
function hearingCard(v) {
  const h = v.hearing;
  if (!h) return '';
  if (h.kind === 'decided') return `<div class="ui-panel" id="hearing"><h2>Your ${esc(h.room.hearing)}: ${esc(h.result.outcome)}</h2><p>The reasons: ${esc(h.result.reasons.join('; '))}.</p>${h.result.for.length ? `<p class="ui-dim">For you: ${esc(h.result.for.join(', '))}. Against: ${esc(h.result.against.join(', ') || 'nobody who would say so')}.</p>` : ''}</div>`;
  return `<div class="ui-panel ui-live-yours" id="hearing"><h2>${art.icon('gavel', { size: 20 })} You are called to a ${esc(h.room.hearing)}</h2><p>Before ${esc(h.room.body)} of the ${esc(h.partyName)} party, ${h.kind === 'live' ? '<b>this week</b>' : `in ${h.weeksLeft} week${h.weeksLeft === 1 ? '' : 's'}`}. ${esc(h.outlook)}</p>
  <div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#party/hearing">${h.kind === 'live' ? 'Go into the room ›' : 'See the charges and who will be in the room ›'}</a></div></div>`;
}
function suspension(v) {
  const sp = v.discipline?.suspension;
  if (!sp) return '';
  return `<div class="ui-panel" id="suspension"><h2>${art.icon('lock', { size: 20 })} The way back</h2><p>You are outside the ${esc(sp.partyName)} caucus rooms, its whip and its question list. You keep your party card. Your votes are your own while you are out.</p>
  ${list(sp.rows.map((r) => `${r.met ? '✓' : '○'} ${esc(r.text)}`))}
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-return">Ask the whip to lift the suspension</button><a class="ui-btn" href="#party/leave">Leave the party instead…</a></div></div>`;
}
function independent(v) {
  if (v.status !== 'independent') return '';
  const o = v.odds;
  const m = o ? Math.max(1, ...o.rows.map((r) => r.share)) : 1;
  return `${v.left ? `<div class="ui-panel" id="fallout"><h2>Since you ${v.left.how === 'expelled' ? 'were put out' : 'left'}</h2>${v.left.quote ? `<blockquote class="ui-pty-quote">${esc(v.left.quote)}</blockquote>` : ''}
    ${v.fallout ? `${v.fallout.stayed.length ? `<p><b>Stayed friends:</b> ${v.fallout.stayed.map((x) => `<a href="#person/${esc(x.id)}">${esc(x.name)}</a>`).join(', ')}.</p>` : ''}${v.fallout.turned.length ? `<p><b>Turned:</b> ${v.fallout.turned.map((x) => `<a href="#person/${esc(x.id)}">${esc(x.name)}</a>`).join(', ')}.</p>` : ''}${v.fallout.followed ? `<p>About ${esc(v.fallout.followed)} members of the riding association came with you; the rest, and most of the money, stayed with the party.</p>` : ''}${list(v.fallout.staff.map(esc))}` : ''}</div>` : ''}
  ${o ? `<div class="ui-panel" id="odds"><h2>${art.icon('ballot_box', { size: 20 })} Your riding, if it voted today</h2><ul class="ui-sharebars">${o.rows.map((r) => `<li class="${r.mine ? 'is-mine' : ''}"><span class="ui-sb-name"><i class="ui-dot ui-dot--${esc(r.party)}"></i>${r.mine ? 'You (Independent)' : esc(PTAG[r.party] || r.party)}</span><span class="ui-sb-track"><span class="ui-seg--${esc(r.party)}" style="width:${((r.share / m) * 100).toFixed(1)}%"></span></span><b>${esc(r.share)}%</b></li>`).join('')}</ul><p><b>${esc(o.read)}</b></p><p class="ui-dim">An independent has no party vote to stand on: this is the vote you have earned in person (your local standing, your name, your reason for the break, your own association), most of it taken from the party you left. Work in the riding moves it.</p></div>` : ''}
  ${v.quests.length ? `<div class="ui-panel" id="quests"><h2>${art.icon('star', { size: 20 })} Things an independent can do</h2>${v.quests.map((q) => `<div class="ui-obj"><h3>${esc(q.title)} ${chip(q.status === 'open' ? 'open' : q.status === 'done' ? 'done' : 'closed', q.status === 'done' ? 'pmb' : '')}</h3><p>${esc(q.goal)}</p><p class="ui-dim">${esc(q.reward)}</p></div>`).join('')}</div>` : ''}
  ${v.position === 'mp' && v.seat ? `<div class="ui-panel" id="corner"><h2>${art.icon('people', { size: 20 })} The independents' corner</h2><p>${v.corner.length ? `${v.corner.length === 1 ? 'One other member sits' : `${v.corner.length} other members sit`} with no party, at the far end of the opposition benches.` : 'You are alone at the far end of the opposition benches.'} ${v.group.length ? `<b>Your group:</b> ${v.group.map((x) => esc(x.name)).join(', ')}${v.groupRecognised ? ' (recognised by the Speaker: a regular place in Question Period)' : ''}.` : 'A group that votes together and shares its questions carries more weight than its numbers.'}</p>
    ${v.corner.length ? `<ul class="ui-pty-people">${v.corner.map((c) => `<li>${face(c.id)}<span><a href="#person/${esc(c.id)}">${esc(c.name)}</a><small>${esc(c.riding)}${c.suspended ? ` · suspended from the ${esc(PTAG[c.suspended] || c.suspended)} caucus` : ''}${c.inGroup ? ' · in your group' : ''}</small></span>${c.inGroup ? '' : `<button type="button" class="ui-btn ui-btn--small" data-action="party-sound" data-npc="${esc(c.id)}">Sound out (3 h)</button>`}</li>`).join('')}</ul>` : ''}
    ${v.prospects.filter((x) => x.party !== 'OTH').length ? `<h3>Members who might be talked into joining you</h3><p class="ui-help">People who know you and think well of you. A member in an unhappy caucus is likelier to listen. One such conversation a week.</p><ul class="ui-pty-people">${v.prospects.filter((x) => x.party !== 'OTH').map((c) => `<li>${face(c.id)}<span><a href="#person/${esc(c.id)}">${esc(c.name)}</a><small>${esc(c.partyName)} · ${esc(c.riding)} · ${esc(c.regard)}</small></span><button type="button" class="ui-btn ui-btn--small" data-action="party-sound" data-npc="${esc(c.id)}">Sound out (3 h)</button></li>`).join('')}</ul>` : ''}</div>` : ''}
  <div class="ui-panel" id="join"><h2>${art.icon('handshake', { size: 20 })} A party again?</h2><p>A party chooses its own members. You apply; its leader, its caucus and the riding association decide over a few weeks; you can press your case while they do.</p>
  ${v.cooling.length ? `<p class="ui-dim">${v.cooling.map((c) => `The ${esc(c.name)} party will not hear an application for ${c.weeks} more week${c.weeks === 1 ? '' : 's'}.`).join(' ')}</p>` : ''}
  ${v.probation ? `<p><b>Your understanding with the ${esc(v.probation.name)} party:</b> ${v.probation.weeksLeft} more week${v.probation.weeksLeft === 1 ? '' : 's'} as an independent, and no attacks on them in that time; then the door opens. <button type="button" class="ui-btn ui-btn--small" data-action="party-withdraw">Break it off</button></p>` : v.application ? '<p><a href="#party/application">Your application is below ›</a></p>' : '<div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#party/apply">Apply to join a party…</a></div>'}</div>`;
}
function courting(v) {
  const c = v.courting;
  if (!c) return '';
  return `<div class="ui-panel ui-live-yours" id="vote"><h2>${art.icon('ballot_box', { size: 20 })} Both sides want your vote</h2><p><b>${esc(c.motion)}</b>. By the whips' own count it stands within ${Math.abs(c.margin)}. You are free to vote as you like, and they know it.</p>
  ${c.taken ? `<p class="ui-ok">${c.taken === 'none' ? 'You have told both sides your vote is not for sale.' : `You have given your word to the ${esc(c.taken)}.`} You can still set your vote on the division itself. <a href="#house">The House ›</a></p>` : `${c.offers.map((o) => `<article class="ui-pty-offer"><h3>The ${esc(o.side)} (${esc(o.partyName)}): vote ${esc(o.vote === 'yea' ? 'Yea' : 'Nay')}</h3><p>${esc(o.text)}</p><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="party-court" data-id="${esc(o.side)}">Give ${esc(o.from || 'them')} your word</button></article>`).join('')}<div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="party-court" data-id="none">Tell both of them no</button></div><p class="ui-dim">A promise kept is paid for; a promise broken is remembered by a party leader for the rest of your career.</p>`}</div>`;
}
function invitations(v) {
  if (!v.invitations.length) return '';
  return `<div class="ui-panel ui-live-yours" id="invitations"><h2>${art.icon('envelope', { size: 20 })} An invitation</h2>${v.invitations.map((i) => `<article class="ui-pty-offer"><div class="ui-live-turn">${face(i.fromId, 'md')}<div><h3>${esc(i.from)} invites you into the ${esc(i.partyName)} party</h3><p>On offer: <b>${esc(i.terms)}</b>. The leader has already approved it; the riding association may still object when it hears. It stays open ${i.weeksLeft} more week${i.weeksLeft === 1 ? '' : 's'}.</p>${i.arithmetic ? `<p class="ui-dim">If you go: ${esc(i.arithmetic)}</p>` : ''}</div></div>
  <h4>If you accept, how will you cross?</h4>${styleOpts(v)}
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-invite" data-id="${esc(i.id)}" data-how="accept">Accept and cross</button><button type="button" class="ui-btn" data-action="party-invite" data-id="${esc(i.id)}" data-how="decline">Decline</button></div>
  ${i.bargained ? '<p class="ui-dim">You have asked for more once; the offer is what it is.</p>' : `<p class="ui-help">Or ask for more, once${v.status === 'member' ? ' (bargaining with another party can get back to your own whip)' : ''}:</p><div class="ui-tray-acts">${i.asks.map((a) => `<button type="button" class="ui-btn ui-btn--small" data-action="party-invite" data-id="${esc(i.id)}" data-how="bargain" data-ask="${esc(a.id)}">Ask for: ${esc(a.label.toLowerCase())}</button>`).join('')}</div>`}</article>`).join('')}</div>`;
}
const STYLES = [{ id: 'walk', label: 'Walk across the floor before Question Period', preview: 'The whole House watches. The picture of the session.' }, { id: 'press', label: 'A press conference with the leader first', preview: 'Your reasons in your own words, on every newscast.' }, { id: 'riding', label: 'Tell the riding first', preview: 'A meeting at home before Ottawa hears. Softens the blow where it matters most.' }, { id: 'letter', label: 'A letter to the Speaker, no ceremony', preview: 'Quiet. Less of a story, and less of a moment.' }];
const styleOpts = () => opts(STYLES, 'party-style', { chosen: F.style });
function application(v) {
  const a = v.application;
  if (!a) return '';
  if (a.status === 'probation') return '';
  const open = ['pending', 'deferred'].includes(a.status);
  const decider = (d) => `<article class="ui-pty-decider"><h3>${esc(cap(d.who))} <small>${esc(d.role)}</small> ${chip(d.stance, /against/.test(d.stance) ? 'whip' : /^for/.test(d.stance) ? 'pmb' : 'question')}</h3>${d.for.length ? `<p><b>For:</b> ${esc(d.for.join('; '))}.</p>` : ''}${d.against.length ? `<p><b>Against:</b> ${esc(d.against.join('; '))}.</p>` : ''}${d.voices?.length ? `<p class="ui-dim">${d.voices.map((x) => `${esc(x.name)}: ${esc(x.lean)}`).join(' · ')}</p>` : ''}${d.rival ? `<p class="ui-dim">${esc(d.rival)} wanted this nomination.</p>` : ''}</article>`;
  const headline = { pending: `Your application to the ${a.nick}: pending`, deferred: `The ${a.nick} have put off their decision`, accepted: `The ${a.nick} have accepted you`, conditional: `The ${a.nick} will take you, on conditions`, refused: `The ${a.nick} have refused you` }[a.status] || `Your application to the ${a.nick}`;
  return `<div class="ui-panel${open ? '' : ' ui-live-yours'}" id="application"><h2>${art.icon('scroll', { size: 20 })} ${esc(headline)}</h2>
  <p>${esc(a.approachLabel)}${a.goBetween ? ` (${esc(a.goBetween)} carries it)` : ''}. You asked for: <b>${esc(a.terms)}</b>.${a.sponsors.length ? ` Speaking for you: ${esc(a.sponsors.join(', '))}.` : ''}${a.leaked ? ' <b>It has leaked.</b> Your own whip knows.' : a.approach !== 'public' ? ' Nobody outside these people knows.' : ''}</p>
  ${open ? `<p><b>A decision is expected ${a.weeksLeft === 0 ? 'this week' : `in ${a.weeksLeft} week${a.weeksLeft === 1 ? '' : 's'}`}.</b>${a.status === 'deferred' ? ` They have put it off once: ${esc(a.reasons.join('; ') || 'the leader wants more time')}.` : ''}${a.arithmetic ? ` If they say yes: ${esc(a.arithmetic)}` : ''}</p>
    <h3>Who decides, and how they lean</h3><div class="ui-pty-deciders">${a.deciders.map(decider).join('')}</div>
    ${a.help.length ? `<h3>What would help</h3>${list(a.help.map(esc))}` : ''}
    <h3>Press your case</h3><p class="ui-help">You have ${esc(v.freeHours)} free hours this week. Each costs hours; each can be done once a week.</p><div class="ui-live-opts">${a.actions.filter((x) => x.id !== 'letter').map((x) => `<button type="button" class="ui-live-opt" data-action="party-press" data-id="${esc(x.id)}"><b>${esc(x.label)} (${x.hours} h)${x.done ? ' · done this week' : x.spent ? ' · made twice already' : ''}</b><span>${esc(x.preview)}</span></button>`).join('')}</div>
    <label class="ui-field"><span>Your letter to the leader (${a.letter.words} words now)</span><textarea id="party-letter" rows="5" maxlength="3000" placeholder="Why this party, what you bring, what you will do for the riding.">${esc(a.letter.text || '')}</textarea></label>${a.letter.notes?.length ? `<p class="ui-dim">${esc(a.letter.notes.slice(0, 2).join(' '))}</p>` : ''}
    <div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="party-press" data-id="letter">Send the rewritten letter (1 h)</button><button type="button" class="ui-btn" data-action="party-withdraw">Withdraw the application</button>${a.status === 'deferred' && v.pending.some((x) => x.id === 'application') ? '<button type="button" class="ui-btn" data-action="party-ack">Noted: I will wait</button>' : ''}</div>
    ${a.log.length ? `<h3>So far</h3><ul class="ui-live-trail">${a.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul>` : ''}` : ''}
  ${a.status === 'refused' ? `<p><b>Their reasons:</b> ${esc(a.reasons.join('; ') || 'none were given')}.</p><p class="ui-dim">The leader was ${esc(a.who?.leader || '')}; the caucus ${esc(a.who?.caucus || '')}${a.who?.riding ? `; the riding association ${esc(a.who.riding)}` : ''}. They will not hear another application from you for ${a.coolingWeeks} week${a.coolingWeeks === 1 ? '' : 's'}. You stay where you are.</p><div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-ack">Noted</button></div>` : ''}
  ${a.offer ? `<p><b>The offer:</b> ${esc(a.offer.terms)}.${a.offer.conditions.length ? ` <b>The conditions:</b> ${esc(a.offer.conditions.join('; '))}.` : ''} It lapses in ${a.offer.weeksLeft} week${a.offer.weeksLeft === 1 ? '' : 's'}.</p>${a.conditions.filter((c) => c.why).map((c) => `<p class="ui-dim">Why "${esc(c.text)}": ${esc(c.why)}.</p>`).join('')}${a.arithmetic ? `<p class="ui-dim">If you go: ${esc(a.arithmetic)}</p>` : ''}
    ${a.offer.probation ? `<p class="ui-help">Accepting means ${v.status === 'member' ? 'leaving your party now and ' : ''}sitting as an independent until the time is served. ${v.status === 'member' ? 'Leaving is immediate and cannot be taken back; say why below, or not.' : ''}</p>${v.status === 'member' ? `<label class="ui-field"><span>Your statement on leaving (optional)</span><textarea id="party-reason" rows="4" maxlength="3000"></textarea></label>` : ''}` : `<h4>How will you cross?</h4>${styleOpts(v)}`}
    <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-take">${a.offer.probation ? 'Accept the conditions' : 'Accept and cross'}</button><button type="button" class="ui-btn" data-action="party-decline">Decline</button></div>` : ''}</div>`;
}
function leader(v) {
  const c = v.cases, ap = v.applicants;
  if (!c && !ap) return '';
  return `${ap && ap.waiting.length ? `<div class="ui-panel ui-live-yours" id="applicants"><h2>${art.icon('scroll', { size: 20 })} Members asking to join your caucus</h2>${ap.waiting.map((x) => `<article class="ui-pty-offer"><div class="ui-live-turn">${face(x.npc, 'md')}<div><h3><a href="#person/${esc(x.npc)}">${esc(x.name)}</a> <small>${esc(x.fromName)}${x.riding ? `, member for ${esc(x.riding)}` : ''}</small></h3>${list(x.weighs.map(esc))}</div></div>${opts(ap.options, 'party-applicant', { data: ` data-app="${esc(x.id)}"` })}</article>`).join('')}</div>` : ''}
  ${c ? `<div class="ui-panel" id="cases"><h2>${art.icon('gavel', { size: 20 })} Discipline in your caucus</h2><p class="ui-help">${esc(c.arithmetic)} You can bring a member before caucus, hear the case and decide it. Every decision costs something.</p>
    ${c.open.map((x) => `<article class="ui-pty-offer"><div class="ui-live-turn">${face(x.npc, 'md')}<div><h3>The case against <a href="#person/${esc(x.npc)}">${esc(x.name)}</a> ${chip(x.word, 'whip')}</h3>${list(x.weighs.map(esc))}</div></div>${opts(c.options, 'party-case', { data: ` data-case="${esc(x.id)}"` })}</article>`).join('')}
    <h3>Your members</h3><ul class="ui-pty-people">${c.members.map((m) => `<li>${face(m.id)}<span><a href="#person/${esc(m.id)}">${esc(m.name)}</a><small>${esc(m.word)}${m.friend ? ' · a friend of yours' : ''}${m.suspended ? ' · suspended' : ''}</small></span><button type="button" class="ui-btn ui-btn--small" data-action="party-open-case" data-npc="${esc(m.id)}">Bring before caucus</button></li>`).join('')}</ul>
    ${c.past.length ? `<h3>Decided</h3><ul class="ui-live-trail">${c.past.map((x) => `<li><small>${esc(weekOfLabel(x.decidedWeek))}</small> ${esc(x.name)}: ${esc(x.status)}</li>`).join('')}</ul>` : ''}</div>` : ''}`;
}
function moves(v) {
  if (v.status !== 'member' || v.leads) return '';
  return v.application || !v.applyTo.length ? '' : `<div class="ui-panel" id="join"><h2>${art.icon('handshake', { size: 20 })} Another party?</h2><p>Nobody walks into another caucus. You apply; that party's leader, its caucus and the riding association decide over a few weeks. Applying quietly from inside your own party risks a leak, and your whip treats a leak as grounds.</p><div class="ui-tray-acts"><a class="ui-btn" href="#party/apply">Apply to another party…</a></div>${v.past.length ? `<p class="ui-dim">Before: ${v.past.map((x) => `${esc(x.name)} (${esc(x.status)}, ${esc(weekOfLabel(x.week))})`).join('; ')}.</p>` : ''}</div>`;
}
/** A party of your own (batch 9): the movements with no party yet, and one of your own naming. */
function founding(v) {
  if (!v.found?.length || v.leads || v.application) return '';
  return `<div class="ui-panel" id="found"><h2>${art.icon('flag', { size: 20 })} A party of your own?</h2><p>New parties are founded on a cause the old ones will not carry. You leave your party, you lead the new one, and you start where the cause is strongest. Readiness is how many people are already looking for it.</p>
  <ul class="ui-list">${v.found.map((o) => `<li><b>${esc(o.name)}</b> <span class="ui-dim">(readiness ${o.readiness})</span><br><span class="ui-dim">${esc(o.note)}</span><br>${o.id === 'own' ? `<label class="ui-field"><span>Its name</span><input type="text" id="party-found-name" maxlength="60" placeholder="The ... Party"></label>` : ''}<button type="button" class="ui-btn" data-action="party-found" data-id="${esc(o.id)}">Found ${o.id === 'own' ? 'it' : `the ${esc(o.name || o.short)}`}</button></li>`).join('')}</ul></div>`;
}
function history(v) {
  return `<div class="ui-panel" id="history"><h2>Your party record</h2><ul class="ui-live-trail">${v.history.map((h) => `<li><small>${esc(h.when)}</small> ${esc(h.text)}</li>`).join('')}</ul></div>${v.leads && v.leave.can ? `<div class="ui-panel"><h2>Resign the leadership and leave</h2><p class="ui-dim">A leader who leaves the party gives up the leadership with it.</p><a class="ui-btn" href="#party/leave">Sit as an independent…</a></div>` : ''}`;
}
const cap = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);

// ------------------------------------------------------------------------------------------------ leaving
function leavePage(v) {
  const L = v.leave;
  if (!L.can) return `<section class="ui-pty">${head('<a href="#party">Your party</a>', 'Sit as an independent', esc(L.why))}${back}</section>`;
  return `<section class="ui-pty ui-pty-leave">${head('<a href="#party">Your party</a>', `Leave the ${L.partyName} party`, 'This happens at once and cannot be taken back. Read what it will do before you confirm.')}
  <div class="ui-panel"><h2>What will happen</h2>${list(L.consequences.map(esc), 'ui-pty-conseq')}</div>
  <div class="ui-panel ui-live-yours"><h2>Your reason</h2><p class="ui-help">The reason you give, and how well you give it, shapes everything that follows: the press, your old colleagues, the riding association, the donors and your vote at home.</p>${opts(L.reasons, 'party-reason', { chosen: F.reason })}
  <label class="ui-field"><span>Your statement, in your own words (optional, 40 to 300 words reads best)</span><textarea id="party-reason" rows="7" maxlength="4000" placeholder="Speak to the people who sent you. Say what the break is about, and what you will do next."></textarea><i>It is read as the press and your constituents would read it: is it about something real, does it speak to the riding, does it say what comes next, does it stoop to abuse.</i></label>
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-leave">Leave the ${esc(L.partyName)} party now</button><a class="ui-btn" href="#party">Not now</a></div></div></section>`;
}

// ------------------------------------------------------------------------------------------------ the hearing
function hearingPage(v) {
  const h = v.hearing;
  if (!h) return `<section class="ui-pty">${head('<a href="#party">Your party</a>', 'No hearing', 'Nobody has called you to account. A hearing comes only after a private warning and a formal one.')}${back}</section>`;
  const lean = (l) => chip(l, /against/.test(l) ? 'whip' : /^for/.test(l) ? 'pmb' : 'question');
  const room = `<div class="ui-panel"><h2>In the room</h2><ul class="ui-pty-people">${h.panel.map((x) => `<li>${face(x.id)}<span><a href="#person/${esc(x.id)}">${esc(x.name)}</a><small>${esc(x.role)}${x.spoke ? ' · spoke for you' : ''}</small></span>${lean(x.lean)}</li>`).join('')}</ul></div>`;
  const charges = `<div class="ui-panel"><h2>The charges</h2><ul class="ui-live-trail">${h.charges.map((c) => `<li><small>${esc(weekOfLabel(c.week))}</small> ${esc(cap(c.text))}</li>`).join('')}</ul></div>`;
  const weighs = `<div class="ui-panel"><h2>What the room will weigh</h2><ul class="ui-pty-weighs">${h.weighs.map((w) => `<li><b>${esc(w.label)}:</b> ${esc(w.word)}. <span class="ui-dim">${esc(w.note)}</span></li>`).join('')}</ul><p><b>${esc(h.outlook)}</b></p><p class="ui-dim">Cleared, suspended from caucus for a time, or expelled. The leader and the room decide from the record, from what you are worth to them, from your standing with them and from what is said here.</p></div>`;
  if (h.kind === 'decided') return `<section class="ui-pty ui-live">${head('<a href="#party">Your party</a>', `The ${h.room.hearing}: ${h.result.outcome}`, `The reasons: ${esc(h.result.reasons.join('; '))}.`)}<div class="ui-panel">${art.stamp(h.result.outcome.toUpperCase(), { tone: h.result.outcome === 'cleared' ? '#2f8a4c' : '#cf2a2f', size: 130 })}${h.turns.length ? `<ul class="ui-live-trail">${h.turns.map((t) => `<li>${esc(t.text)}</li>`).join('')}</ul>` : ''}</div>${back}</section>`;
  const turns = h.turns.length ? `<div class="ui-panel"><h2>What has been said</h2>${h.turns.map((t) => `<div class="ui-live-ex"><p>${esc(t.text)}</p><p class="ui-dim">${t.delta >= 6 ? 'The room moved toward you.' : t.delta >= 1 ? 'It helped a little.' : t.delta < 0 ? 'It hurt you.' : 'It changed nothing.'}</p></div>`).join('')}</div>` : '';
  if (h.kind === 'called') return `<section class="ui-pty ui-live">${head('<a href="#party">Your party</a>', `Your ${h.room.hearing}: in ${h.weeksLeft} week${h.weeksLeft === 1 ? '' : 's'}`, `Before ${esc(h.room.body)} of the ${esc(h.partyName)} party. Use the time: the people below will be in the room, and friends are made before a hearing, not at it.`)}
  ${charges}${room}${weighs}<div class="ui-panel ui-live-yours"><h2>Before the day</h2><p>Call or dine with the people who lean against you (their names link to their pages). Hold the line on any vote in between. Or do not wait for them:</p><label class="ui-field"><span>A statement, if you walk (optional)</span><textarea id="party-walk" rows="3" maxlength="3000"></textarea></label><div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="party-hearing" data-id="walk">Leave the party first, on your own terms</button></div></div>${back}</section>`;
  const acts = h.actions.filter((a) => !['defend', 'rally', 'walk'].includes(a.id));
  return `<section class="ui-pty ui-live ui-pty-hearing">${head('<a href="#party">Your party</a>', `The ${h.room.hearing}`, `${esc(cap(h.room.chair))} calls the room to order. ${h.adjourned ? `It was adjourned ${h.adjourned === 1 ? 'once' : 'twice'} when you did not appear. ` : ''}You have ${h.turnsLeft} turn${h.turnsLeft === 1 ? '' : 's'} left; then ask for the decision. Nothing is decided until you do.`)}
  ${charges}${room}${turns}${weighs}
  <div class="ui-panel ui-live-yours" id="hearing-turn"><h2>${art.icon('star', { size: 20 })} Your turn</h2>${h.turnsLeft ? `${opts(acts, 'party-hearing')}
    ${h.actions.some((a) => a.id === 'defend') ? `<label class="ui-field"><span>Defend yourself, in your own words</span><textarea id="party-defence" rows="6" maxlength="4000" placeholder="Answer the charges. Speak to the riding. Say what you will do next."></textarea></label><div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="party-hearing" data-id="defend">Rise and say it</button></div>` : ''}
    ${h.friends.length ? `<h3>Call a colleague to speak for you</h3><p class="ui-help">It costs you a favour owed.</p><ul class="ui-pty-people">${h.friends.map((f) => `<li>${face(f.id)}<span>${esc(f.name)}<small>${esc(f.regard)}</small></span><button type="button" class="ui-btn ui-btn--small" data-action="party-hearing" data-id="rally" data-arg="${esc(f.id)}">Ask ${esc(f.name.split(' ')[0])} to rise</button></li>`).join('')}</ul>` : '<p class="ui-dim">Nobody else in the room will rise for you.</p>'}` : '<p class="ui-ok">You have had your three turns.</p>'}
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-hearing" data-id="decide">Ask for the decision</button><button type="button" class="ui-btn" data-action="party-hearing" data-id="walk">Walk out and leave the party</button></div></div>${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ applying
function applyPage(v) {
  if (v.application && v.application.status !== 'probation') return `<section class="ui-pty">${head('<a href="#party">Your party</a>', 'One application at a time', `Your application to the ${esc(v.application.nick)} is still open.`)}<p><a class="ui-btn ui-btn--gold" href="#party/application">See it ›</a></p></section>`;
  if (!v.applyTo.length) return `<section class="ui-pty">${head('<a href="#party">Your party</a>', 'No party to apply to', v.leads ? 'A party leader cannot apply to another party. Resign the leadership (leave the party) first.' : 'No other party is taking members.')}${back}</section>`;
  if (!F.party || !v.applyTo.some((x) => x.party === F.party)) F.party = v.applyTo.find((x) => !x.blocked)?.party || v.applyTo[0].party;
  const P = v.applyTo.find((x) => x.party === F.party);
  if (F.approach === 'quiet' && !P.goBetweens.length) F.approach = 'direct';
  if (!P.goBetweens.some((x) => x.id === F.goBetween)) F.goBetween = P.goBetweens[0]?.id || null;
  F.sponsors = F.sponsors.filter((id) => P.sponsors.some((x) => x.id === id));
  const radio = (name, val, cur, label, action = 'party-set') => `<label class="ui-opt${cur === val ? ' is-on' : ''}"><input type="radio" name="${name}" value="${esc(val)}" data-action="${action}" data-field="${name}" ${cur === val ? 'checked' : ''}><b>${esc(label)}</b></label>`;
  return `<section class="ui-pty ui-pty-apply">${head('<a href="#party">Your party</a>', v.status === 'member' ? 'Apply to another party' : 'Apply to join a party', `A party chooses its own members. ${v.status === 'member' ? `You stay a member of the ${esc(v.partyName)} party while they decide, unless your own party puts you out for asking.` : v.status === 'suspended' ? 'You are suspended, not out: asking another party is a fresh breach in your own.' : 'You sit as an independent while they decide.'}`)}
  <div class="ui-panel"><h2>1. Which party</h2><div class="ui-live-opts">${v.applyTo.map((x) => `<button type="button" class="ui-live-opt${F.party === x.party ? ' is-on' : ''}" data-action="party-pick" data-id="${esc(x.party)}" aria-pressed="${F.party === x.party}"><b>${esc(x.name)} · ${esc(x.seats)} seats${x.leader ? ` · ${esc(x.leader.name)}` : ''}</b><span>${esc(x.blocked || `${x.worth}${x.expelled ? ' They expelled you once: a return is harder.' : x.former ? ' You were one of them once.' : ''}${x.riding?.rival ? ` ${x.riding.sitting ? `${x.riding.rival} holds your riding for them.` : `${x.riding.rival} was their candidate in ${x.riding.riding}.`}` : ''}`)}</span></button>`).join('')}</div></div>
  <div class="ui-panel"><h2>2. How you approach them</h2>${opts(v.approaches.filter((a) => a.id !== 'quiet' || P.goBetweens.length), 'party-approach', { chosen: F.approach })}
    ${F.approach === 'quiet' ? `<h3>Your go-between</h3><div class="ui-pty-radios">${P.goBetweens.map((x) => radio('goBetween', x.id, F.goBetween, `${x.name} (${x.trust})`)).join('')}</div>` : !P.goBetweens.length ? `<p class="ui-dim">You know nobody in the ${esc(P.name)} caucus well enough to carry a message quietly.</p>` : ''}</div>
  <div class="ui-panel"><h2>3. Who will speak for you</h2>${P.sponsors.length ? `<p class="ui-help">Members of the ${esc(P.name)} caucus who think well of you. A friend agrees; an acquaintance may not.</p><div class="ui-pty-radios">${P.sponsors.map((x) => `<label class="ui-opt ui-opt--check${F.sponsors.includes(x.id) ? ' is-on' : ''}"><input type="checkbox" value="${esc(x.id)}" data-action="party-sponsor" ${F.sponsors.includes(x.id) ? 'checked' : ''}><b>${esc(x.name)}</b></label>`).join('')}</div>` : `<p class="ui-dim">Nobody in the ${esc(P.name)} caucus knows you well enough to sponsor you. Friends made across the floor now are sponsors later.</p>`}</div>
  <div class="ui-panel"><h2>4. What you ask for</h2><p class="ui-help">Everything you ask for makes yes harder. Ask for nothing and you come in as a private member who must win the nomination like anyone else.</p>
    ${v.terms.post.length ? `<h3>A post</h3><div class="ui-pty-radios">${radio('post', '', F.post, 'None')}${v.terms.post.map((t) => radio('post', t.id, F.post, t.label)).join('')}</div>` : ''}
    ${v.terms.nomination.length ? `<h3>The nomination</h3><div class="ui-pty-radios">${radio('nomination', '', F.nomination, 'Face the members\' vote')}${v.terms.nomination.map((t) => radio('nomination', t.id, F.nomination, t.label)).join('')}</div>` : ''}
    <div class="ui-pty-radios"><label class="ui-opt ui-opt--check${F.debts ? ' is-on' : ''}"><input type="checkbox" data-action="party-debts" ${F.debts ? 'checked' : ''}><b>Help with your campaign debts</b></label></div></div>
  <div class="ui-panel ui-live-yours"><h2>5. Your letter</h2><label class="ui-field"><span>To ${esc(P.leader?.name || P.addressee || 'the leader')} (optional, but it is read)</span>${P.leaderNote ? `<p class="ui-dim">${esc(P.leaderNote)}</p>` : ''}<textarea id="party-letter" rows="7" maxlength="4000" placeholder="Why this party, what you bring, what you will do for the riding."></textarea><i>They will weigh your voting record, what you have said about them in public, your standing, what your seat is worth to them, how your old party and the riding will react, and this.</i></label>
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="party-apply">Send the application</button><a class="ui-btn" href="#party">Not now</a></div></div></section>`;
}

// ------------------------------------------------------------------------------------------------ wiring
const again = () => { S.keepScroll = true; S.render(); };
const say = (r, kind = 'info') => { toast(r.ok ? esc(r.text || 'Done.') : esc(r.error || 'Not possible.'), { kind: r.ok ? kind : 'error', ms: r.ok ? 9000 : 5200 }); return r; };
const val = (id) => document.getElementById(id)?.value || '';
// setting the hash the page is already on draws nothing: redraw instead (an accepted offer shows at once)
const goTo = (h) => { if (location.hash === h) again(); else location.hash = h; };
export function mount(root, { args }) {
  const sub = args?.[0];
  if (sub && !['leave', 'hearing', 'apply'].includes(sub)) { const el = root.querySelector(`#${CSS.escape(sub)}`); if (el && !S.keepScroll) { try { el.scrollIntoView({ block: 'start' }); } catch { /* old browsers */ } } }
}
export async function onAction(act, el) {
  if (!String(act).startsWith('party-')) return false;
  const G = g();
  if (act === 'party-reason') { F.reason = el.dataset.id; keep('party-reason'); again(); return true; }
  if (act === 'party-style') { F.style = el.dataset.id; keep('party-reason'); again(); return true; }
  if (act === 'party-pick') { F.party = el.dataset.id; F.sponsors = []; keep('party-letter'); again(); return true; }
  if (act === 'party-approach') { F.approach = el.dataset.id; keep('party-letter'); again(); return true; }
  if (act === 'party-set') { F[el.dataset.field] = el.value; keep('party-letter'); again(); return true; }
  if (act === 'party-sponsor') { F.sponsors = el.checked ? [...new Set([...F.sponsors, el.value])] : F.sponsors.filter((x) => x !== el.value); keep('party-letter'); again(); return true; }
  if (act === 'party-debts') { F.debts = !!el.checked; keep('party-letter'); again(); return true; }
  if (act === 'party-leave') {
    const v = G.party();
    if (!(await confirmDialog({ title: `Leave the ${v.leave.partyName} party?`, body: 'You will sit as an independent from today. This cannot be taken back.', confirm: 'Leave the party', cancel: 'Stay', danger: true }))) return true;
    const r = say(G.partyAct('leave', { reason: F.reason, text: val('party-reason') }), 'milestone');
    if (r.ok) goTo('#party'); else again();
    return true;
  }
  if (act === 'party-answer') { say(G.partyAct('answer-warning', { how: el.dataset.id, text: val('party-explain') })); again(); return true; }
  if (act === 'party-return') { say(G.partyAct('ask-return'), 'milestone'); again(); return true; }
  if (act === 'party-hearing') {
    const id = el.dataset.id;
    if (id === 'walk' && !(await confirmDialog({ title: 'Walk out of the hearing?', body: 'You leave the party with it. This cannot be taken back.', confirm: 'Walk out', cancel: 'Stay in the room', danger: true }))) return true;
    const r = say(G.partyAct('hearing', { act: id, arg: id === 'defend' ? val('party-defence') : id === 'walk' ? val('party-walk') : el.dataset.arg || null }), id === 'decide' || id === 'walk' ? 'milestone' : 'info');
    if (r.ok && (id === 'walk' || (id === 'decide' && r.outcome === 'expelled'))) goTo('#party'); else { S.liveScroll = true; again(); }
    return true;
  }
  if (act === 'party-found') {
    if (!(await confirmDialog({ title: 'Found a new party?', body: 'You leave your own party, and any post in it, and lead the new one.', confirm: 'Found the party', cancel: 'Not yet', danger: true }))) return true;
    const r = say(G.partyAct('found', { template: el.dataset.id, name: val('party-found-name') }), 'milestone');
    again();
    return true;
  }
  if (act === 'party-apply') {
    const r = say(G.partyAct('apply', { party: F.party, approach: F.approach, goBetween: F.goBetween, sponsors: F.sponsors, terms: { post: F.post || null, nomination: F.nomination || null, debts: F.debts }, letter: val('party-letter') }), 'milestone');
    if (r.ok) location.hash = '#party/application'; else again();
    return true;
  }
  if (act === 'party-press') { say(G.partyAct('press', { act: el.dataset.id, text: val('party-letter') })); again(); return true; }
  if (act === 'party-withdraw') { if (!(await confirmDialog({ title: 'Withdraw your application?', body: 'They will remember that you asked and then walked away.', confirm: 'Withdraw', cancel: 'Leave it in', danger: true }))) return true; say(G.partyAct('withdraw')); again(); return true; }
  if (act === 'party-take') { const r = say(G.partyAct('take-offer', { style: F.style, reason: 'principle', text: val('party-reason') }), 'milestone'); if (r.ok) goTo('#party'); else again(); return true; }
  if (act === 'party-decline') { say(G.partyAct('decline-offer')); again(); return true; }
  if (act === 'party-ack') { G.partyAct('ack-application'); again(); return true; }
  if (act === 'party-invite') { const r = say(G.partyAct('invitation', { id: el.dataset.id, how: el.dataset.how, style: F.style, ask: el.dataset.ask }), el.dataset.how === 'accept' ? 'milestone' : 'info'); if (r.ok && el.dataset.how === 'accept') goTo('#party'); else again(); return true; }
  if (act === 'party-court') { say(G.partyAct('court', { side: el.dataset.id })); again(); return true; }
  if (act === 'party-sound') { say(G.partyAct('sound-out', { npcId: el.dataset.npc }), 'milestone'); again(); return true; }
  if (act === 'party-moment') { say(G.partyAct('aftermath', { id: el.dataset.moment, choice: el.dataset.id, text: val(`party-moment-${el.dataset.moment}`) }), 'milestone'); again(); return true; }
  if (act === 'party-open-case') { say(G.partyAct('open-case', { npcId: el.dataset.npc })); again(); return true; }
  if (act === 'party-case') { say(G.partyAct('decide-case', { id: el.dataset.case, decision: el.dataset.id }), 'milestone'); again(); return true; }
  if (act === 'party-applicant') { say(G.partyAct('decide-applicant', { id: el.dataset.app, decision: el.dataset.id }), 'milestone'); again(); return true; }
  return true;
}
// a redraw keeps what was typed
let kept = {};
function keep(...ids) { kept = {}; for (const id of ids) { const el = document.getElementById(id); if (el) kept[id] = el.value; } setTimeout(() => { for (const [id, t] of Object.entries(kept)) { const el = document.getElementById(id); if (el && !el.value) el.value = t; } }, 0); }
