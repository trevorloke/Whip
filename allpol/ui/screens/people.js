// People: the Rolodex (cards with faces, party emblems and regard as a word), a person's page (their public file,
// what they remember of you, what is owed, promises, conversations, and ways to get in touch), and your Career
// (the campaign poster, the five bars, merit, objectives, the next door, milestones and the scrapbook).
import { S, g, st, W, art, esc, toast, touch, who, weekOfLabel, inWeekOf } from '../core.js';
import { CHANNELS, partyLong } from '../bridge.js';
import { partyPanel } from './party.js';
import { storyPanels, mount as storyMount, onAction as storyAction } from './story.js';

export function mount(root) {
  storyMount(root);
  root.querySelector('[data-nom-riding]')?.addEventListener('change', (ev) => { NOM.rid = ev.target.value; NOM.confirm = false; S.keepScroll = true; S.render(); });
}

export function render({ sub, args }) {
  if (sub === 'person') return person(args[0]);
  if (sub === 'career') return career();
  if (sub === 'cabinet') return cabinetPage();
  return rolodex(args[0] || '');
}

// ------------------------------------------------------------------------------------------------ the Rolodex
let filter = 'all';
function rolodex() {
  const r = g().view('rolodex');
  const groups = { all: 'Everyone', PC: 'Tories', LIB: 'Grits', NDP: 'New Democrats', SC: 'Créditistes', none: 'No party' };
  const list = r.people.filter((p) => filter === 'all' || (filter === 'none' ? !p.party : p.party === filter));
  return `<section class="ui-rolodex"><header class="ui-pagehead"><h1>The Rolodex</h1><p>${r.count} cards. Regard is a word, never a number: Enemy, Cool, Neutral, Warm, Ally.</p></header>
  <div class="ui-chips" role="group" aria-label="Filter">${Object.entries(groups).map(([k, l]) => `<button type="button" class="ui-btn ui-btn--small${filter === k ? ' ui-btn--gold' : ''}" data-action="rolo-filter" data-f="${k}">${esc(l)}</button>`).join('')}</div>
  <div class="ui-cards-grid">${list.map((p) => `<a class="ui-rolocard" href="#person/${esc(p.id)}">${art.personCard(p, { note: p.regard?.label })}</a>`).join('') || '<p class="ui-empty">No cards.</p>'}</div><p><a class="ui-btn" href="#pm/new">Find anyone by name: members, candidates past and present ›</a></p></section>`;
}

// ------------------------------------------------------------------------------------------------ a person
function person(id) {
  const s = st();
  if (id === s.player.id) return career();
  let v = null;
  try { v = g().view(`npc:${id}`); } catch { v = null; }
  const w = v?.who || who(id);
  if (!w) return `<section class="ui-panel"><p>Nobody by that name is on file.</p><a href="#rolodex">The Rolodex</a></section>`;
  const raw = W().npcs[id] || s.generated?.[id] || {};
  const sitting = g().view('desk').sitting;
  const facts = [raw.riding ? `Member for ${raw.riding}${raw.prov ? `, ${raw.prov}` : ''}` : null, raw.firstElected ? `First elected ${raw.firstElected}` : null, raw.born && raw.real ? `Born ${raw.born}` : null, raw.kind === 'reporter' || raw.kind === 'media' ? (raw.outlet ? `Writes for ${raw.outlet}` : 'Press Gallery') : null,
    // a candidate's record: where they stood, and how each run went
    raw.candidate ? `${raw.kind === 'mp' ? 'Elected' : 'Stood'} in ${W().ridingById[raw.candidate.rid]?.name || 'a riding'} for the ${partyLong(raw.candidate.party)}s` : null,
    raw.lastRun ? `Last run: ${raw.lastRun.kind === 'n' ? `the nomination, ${raw.lastRun.won ? 'won' : 'lost'}` : `${raw.lastRun.kind === 'b' ? 'by-election' : 'general election'}, ${raw.lastRun.pct}%, ${raw.lastRun.won ? 'won' : 'lost'}`} (${weekOfLabel(raw.lastRun.week)})` : null,
    s.npcs?.[id]?.status === 'defeated' ? 'Lost the seat at the last election; still in public life' : null].filter(Boolean);
  const okCh = g().channelsFor(id);
  const chans = Object.entries(CHANNELS).filter(([k]) => okCh.includes(k));
  void sitting;
  return `<section class="ui-person"><p class="ui-kicker"><a href="#rolodex">The Rolodex</a></p>
  <div class="ui-person-head">${art.face(w, { size: 'xl', frame: 'card', credit: true })}<div><h1>${esc(w.name)} ${w.party ? art.partyChip(w.party) : ''}</h1><p>${esc(w.role || v?.role || '')}</p>${facts.length ? `<p class="ui-dim">${facts.map(esc).join(' · ')}</p>` : ''}${w.regard ? `<div class="ui-regard">${art.meter(null, { kind: 'regard5', band: w.regard.band5, range: w.regard.range, label: 'Your regard' })}<b>${esc(w.regard.label)}</b></div>` : ''}${w.real ? '<p class="ui-dim">A real person of 1979, in their public role. Words the game gives them are invented.</p>' : ''}</div></div>
  <div class="ui-panel"><h2>Get in touch</h2><div class="ui-chips">${chans.map(([k, c]) => `<button type="button" class="ui-btn ui-btn--small" data-action="person-talk" data-npc="${esc(id)}" data-channel="${k}">${art.icon({ phone: 'telephone', note: 'scroll', meeting: 'handshake', dinner: 'glass', letter: 'envelope' }[k] || 'speech', { size: 14 })} ${esc(c.label)}</button>`).join('')}</div></div>
  ${v ? `<div class="ui-person-grid"><div class="ui-panel"><h2>What they remember</h2>${v.memory.length ? `<ul>${v.memory.slice(-8).reverse().map((m) => `<li>${esc(typeof m === 'string' ? m : m.text || m.label || '')}${m.week ? ` <i class="ui-dim">${esc(weekOfLabel(m.week))}</i>` : ''}</li>`).join('')}</ul>` : '<p class="ui-dim">Nothing yet. You are a name on a list.</p>'}
  <p>Favours: ${v.owed.toYou ? `they owe you ${v.owed.toYou}` : 'they owe you nothing'}; ${v.owed.byYou ? `you owe them ${v.owed.byYou}` : 'you owe them nothing'}.</p></div>
  <div class="ui-panel"><h2>Promises</h2>${v.promises.length ? `<ul>${v.promises.map((p) => `<li>${esc(p.text || p.label || '')} <span class="ui-chip">${esc(p.status || 'open')}</span>${p.dueWeek ? ` <i>due ${esc(inWeekOf(p.dueWeek))}</i>` : ''}</li>`).join('')}</ul>` : '<p class="ui-dim">None.</p>'}
  <h2>Conversations</h2>${v.threads.length ? `<ul>${v.threads.map((t) => `<li><a href="#pm/${esc(t.id)}">${esc(t.topic || CHANNELS[t.channel]?.label || 'Conversation')}</a></li>`).join('')}</ul>` : '<p class="ui-dim">None yet.</p>'}</div></div>` : ''}</section>`;
}

// ------------------------------------------------------------------------------------------------ career
function career() {
  const s = st();
  const c = g().view('career');
  const r = W().ridingById[s.player.ridingId];
  const look = s.player.look || null;
  const ms = g().milestones();
  const scrap = s.press.scrapbook || [];
  return `<section class="ui-career"><header class="ui-pagehead"><h1>${esc(c.who.name)}</h1><p>${esc(c.who.role)}${s.player.position === 'media' ? '' : ` · ${esc(c.membership || partyLong(s.player.party))}`} · ${esc(weekOfLabel(s.week))}</p></header>
  <div class="ui-career-grid"><div class="ui-poster">${look ? art.posterPreview(look, { party: s.player.party, name: c.who.name, riding: s.player.ridingDeferred ? '' : r?.name || '' }) : art.face(c.who, { size: 'xl', frame: 'card' })}<button type="button" class="ui-btn ui-btn--small" data-action="edit-look">Change your likeness</button><div id="ui-builder" class="ui-builder" hidden></div></div>
  <div><div class="ui-panel"><h2>Where you stand</h2><ul class="ui-bars">${c.bars.map((b) => `<li class="ui-bar ui-bar--${esc(b.band)}">${art.meter(b.value / 100, { kind: 'bar', label: `${b.label} · ${Math.round(b.value)}`, band: b.band })}</li>`).join('')}</ul></div>
  ${doorPanel(c)}</div></div>
  <div class="ui-panel"><h2>This quarter's objectives</h2>${c.objectives.map((o) => `<div class="ui-obj"><h3>${esc(o.patron.charAt(0).toUpperCase() + o.patron.slice(1))} <span class="ui-chip">${esc(o.status)}</span></h3><ul>${o.items.map((i) => `<li class="${i.done ? 'is-done' : ''}">${i.done ? '✓' : '○'} ${esc(i.text)}</li>`).join('')}</ul></div>`).join('') || '<p class="ui-dim">None set.</p>'}</div>
  <div class="ui-panel"><h2>Milestones</h2>${ms.length ? art.badgeShelf(ms) : '<p class="ui-dim">Your first milestone is a week away.</p>'}</div>
  <div class="ui-panel"><h2>Rivals and friends</h2><div class="ui-chips">${(c.rivals || []).slice(0, 6).map((w) => `<a class="ui-rival" href="#person/${esc(w.id)}">${art.face(w, { size: 'sm' })}<span>${art.nameTag(w)}</span></a>`).join('')}</div></div>
  <div class="ui-panel"><h2>The scrapbook</h2>${scrap.length ? `<div class="ui-rack ui-rack--small">${scrap.map((x) => { const fp = s.press.feed[x.week]?.pages?.find((p) => p.outlet.id === x.outletId); return fp ? `<a class="ui-rack-item" href="#news/paper/${x.week}/${esc(x.outletId)}">${art.frontPage(fp, { size: 'thumb' })}<span>${esc(weekOfLabel(x.week))}</span></a>` : ''; }).join('')}</div>` : '<p class="ui-dim">Clip front pages from the Newsstand.</p>'}</div>
  ${(c.accomplishments || []).length ? `<div class="ui-panel"><h2>Accomplishments</h2><ul>${c.accomplishments.map((a) => `<li>${esc(a.label || a.text || a)}</li>`).join('')}</ul></div>` : ''}
  ${c.cabinet ? `<div class="ui-panel ui-cab-link"><h2>${c.minister ? esc(c.minister.title) : 'The ministry'}</h2><p>${c.minister ? 'Your department, its bills, the cabinet room and your questions in the House.' : 'You are Prime Minister: build your cabinet.'}</p><a class="ui-btn ui-btn--gold" href="#cabinet">${c.minister ? 'Your ministry ›' : 'Build your cabinet ›'}</a></div>` : ''}${nominationPanel()}${partyPanel()}${partyRecord(c)}${racesPanel()}
  ${storyPanels()}</section>`;
}

/** The next door (careers batch 6): the post in view, what stands in the way, when the next round is and what counts. */
function doorPanel(c) {
  const nd = c.nextDoor;
  const merit = c.merit ? `<p>Merit: ${Math.round(c.merit.merit || 0)} of 100.</p><ul class="ui-merit">${(c.merit.terms || []).map((t) => `<li>${art.meter(t.max ? t.value / t.max : 0, { kind: 'bar', label: t.label, showValue: true, valueText: `${Math.round(t.value * 10) / 10} / ${t.max}` })}</li>`).join('')}</ul>` : '';
  if (!nd) return `<div class="ui-panel ui-door"><h2>The next door</h2><p class="ui-dim">No door in view.</p>${merit}</div>`;
  const unmet = (nd.unmet || []).map((u) => `<li>${esc(u.req)}: ${esc(typeof u.have === 'number' ? `${Math.round(u.have * 10) / 10} of ${u.need}` : `${u.have} (needed: ${u.need})`)}${(u.how || []).length ? ` <span class="ui-dim">(what moves it: ${esc(u.how.join(', ').replace(/_/g, ' '))})</span>` : ''}</li>`).join('');
  return `<div class="ui-panel ui-door"><h2>The next door</h2><p><b>${esc(nd.label)}</b> ${nd.ok ? art.stamp('ELIGIBLE', { tone: '#2f8a4c', size: 80 }) : ''}</p>${nd.note ? `<p>${esc(nd.note)}</p>` : ''}${unmet ? `<ul>${unmet}</ul>` : ''}
  ${nd.nextRound ? `<p class="ui-door-round">The next round: <b>${esc(nd.nextRoundWords)}</b> (${esc(weekOfLabel(nd.nextRound))}).${nd.rounds ? ` ${esc(nd.rounds)} round${nd.rounds === 1 ? '' : 's'} held so far.` : ''}</p>` : ''}
  ${(nd.counts || []).length ? `<p>What counts with the people who decide:</p><ul class="ui-door-counts">${nd.counts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${merit}</div>`;
}

// ------------------------------------------------------------------------------------------------ the ministry
const CAUSE = { swearing: 'the new Prime Minister named the ministry', periodic: 'the periodic shuffle', vacancy: 'a chair at the table fell vacant' };
/** A minister's office and the cabinet table; for a Prime Minister, the builder (careers batch 6). */
function cabinetPage() {
  const s = st();
  const v = g().cabinet();
  const me = v.minister;
  const head = `<header class="ui-pagehead"><p class="ui-kicker"><a href="#career">Career</a></p><h1>${v.pm ? 'Build your cabinet' : me ? esc(me.title) : 'The ministry'}</h1><p>${v.pm ? 'You are Prime Minister: the portfolios are yours to give. Each choice is remembered by the one chosen and by the one moved out.' : me ? `Sworn ${esc(weekOfLabel(me.since))}. The department of ${esc(me.department)} answers to you; you answer to the House.` : 'Who sits at the cabinet table, and how a member gets there.'}</p></header>`;
  const work = me ? `<div class="ui-panel ui-cab-work"><h2>Your department</h2><div class="ui-tray-acts"><a class="ui-btn" href="#board/department">The deputy minister's office ›</a><a class="ui-btn" href="#board/cabinet">The cabinet room ›</a><a class="ui-btn ui-btn--gold" href="#compose/cabinet/cabinet_memo">Write a memorandum to Cabinet</a><a class="ui-btn" href="#qp">Question Period: your questions ›</a></div>
    <h3>The department's bills</h3>${v.bills.length ? `<ul class="ui-cab-bills">${v.bills.map((b) => `<li><b>${esc(b.id)}</b> ${esc(b.title)} <span class="ui-dim">(${esc(b.status === 'notice' ? 'on notice' : `at ${b.at} reading`)})</span> ${b.led ? '<span class="ui-chip">you are leading it</span>' : `<button type="button" class="ui-btn ui-btn--small" data-action="cab-lead" data-id="${esc(b.id)}">Lead it through the House</button>`}</li>`).join('')}</ul>` : '<p class="ui-dim">No bill of the department is before the House just now.</p>'}</div>` : '';
  const door = !me && !v.pm && v.door ? `<div class="ui-panel"><h2>The way in</h2>${v.door.ok ? '<p>You meet every test. The next shuffle decides.</p>' : `<ul>${v.door.unmet.map((u) => `<li>${esc(u.req)}: ${esc(String(u.have))} (needed: ${esc(String(u.need))})</li>`).join('')}</ul>`}<p class="ui-dim">The next shuffle: ${esc(weekOfLabel(v.nextShuffle))}.</p></div>` : '';
  const B = v.builder;
  const builder = B ? `<div class="ui-panel ui-cab-builder"><h2>The portfolios</h2><ul class="ui-cab-list">${B.portfolios.map((x, i) => `<li><b>${esc(x.title)}</b>: ${x.holder ? `<a href="#person/${esc(x.holder.id)}">${esc(x.holder.name)}</a>` : '<i>vacant</i>'}${x.picked ? ' <span class="ui-chip">your choice</span>' : ''}
    <span class="ui-cab-pick"><select data-cab-pick="${i}" aria-label="Choose a minister for ${esc(x.title)}"><option value="">Choose…</option>${B.bench.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.inCabinet ? ' (in cabinet)' : ''} · regard ${esc(m.regard)}</option>`).join('')}</select><button type="button" class="ui-btn ui-btn--small" data-action="cab-appoint" data-i="${i}" data-title="${esc(x.title)}">Appoint</button></span></li>`).join('')}</ul></div>` : '';
  const table = `<div class="ui-panel"><h2>The cabinet table</h2><ul class="ui-cab-table">${v.table.map((m) => `<li>${m.player ? `<b>${esc(m.name)} (you)</b>` : `<a href="#person/${esc(m.id)}">${esc(m.name)}</a>`} · ${esc(m.title)}</li>`).join('')}</ul></div>`;
  const shuffles = v.shuffles.length ? `<div class="ui-panel"><h2>Shuffles</h2><ul>${v.shuffles.map((x) => `<li>${esc(weekOfLabel(x.week))}: ${esc(CAUSE[x.cause] || x.cause)}.${x.in.length ? ` In: ${esc(x.in.join(', '))}.` : ''}${x.out.length ? ` Out: ${esc(x.out.join(', '))}.` : ''}${x.mine?.up ? ` <b>You: ${esc(x.mine.up)}.</b>` : x.mine?.out ? ' <b>You were dropped.</b>' : x.mine?.passed ? ' You were considered and passed over.' : ''}</li>`).join('')}</ul><p class="ui-dim">The next shuffle: ${esc(weekOfLabel(v.nextShuffle))}.</p></div>` : '';
  void s;
  return `<section class="ui-cabinet">${head}${work}${builder}${door}${table}${shuffles}</section>`;
}

// Seeking a nomination (batch 5): any partisan without a seat. The door says what is given up; a second click confirms.
const NOM = { confirm: false, rid: '' };
function nominationPanel() {
  const d = g().nominationDoor();
  if (!d) return '';
  if (!d.ok) return `<div class="ui-panel ui-nomdoor"><h2>Seek a nomination</h2><p class="ui-dim">${esc(d.why)}</p></div>`;
  let pick = '';
  if (d.needsRiding) {
    const all = g().ridingChoices();
    pick = `<label class="ui-field"><span>The riding</span><select data-nom-riding><option value="">Choose a riding…</option>${Object.entries(all).map(([pv, rs]) => `<optgroup label="${esc(pv)}">${rs.filter((r) => !r.closed).map((r) => `<option value="${esc(r.id)}" ${NOM.rid === r.id ? 'selected' : ''}>${esc(r.name)}${r.holderParty ? ` (${esc(r.holderParty)})` : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  }
  const ready = !d.needsRiding || NOM.rid;
  return `<div class="ui-panel ui-nomdoor"><h2>Seek the nomination</h2><p>${d.riding ? `Run for the House in <b>${esc(d.riding)}</b>.` : 'Run for the House: choose the riding first.'} ${esc(d.closed || d.preview)}</p>${pick}
  <p><b>What you give up:</b></p><ul>${d.gives.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${d.leave ? `<p class="ui-help">${esc(d.leave)}</p>` : ''}
  <div class="ui-tray-acts">${NOM.confirm ? `<button type="button" class="ui-btn ui-btn--gold" data-action="nom-seek-confirm">Yes: give it up and seek the nomination</button><button type="button" class="ui-btn" data-action="nom-seek-cancel">Not now</button>` : `<button type="button" class="ui-btn ui-btn--gold" data-action="nom-seek" ${ready && !d.closed ? '' : 'disabled'}>Seek the nomination</button>`}</div></div>`;
}

function racesPanel() {
  const races = g().races();
  if (!races.length) return '';
  return `<div class="ui-panel ui-races"><h2>Leadership races</h2>${races.map((r) => `<div class="ui-race"><h3>${esc(r.partyName)} ${r.status === 'open' ? `<span class="ui-chip">convention in ${esc(r.weeksLeft)} weeks</span>` : `<span class="ui-chip">won by ${esc(r.winner)} in ${esc(r.ballots.length)} ballot${r.ballots.length === 1 ? '' : 's'}</span>`}</h3>
  <ul>${r.candidates.map((c) => `<li><a href="#person/${esc(c.id)}">${esc(c.name)}</a>${c.player ? ' (you)' : ''}${c.rising ? ' <span class="ui-chip">new face</span>' : ''} · ${esc(c.support)} support${r.status === 'open' && r.party === st().player.party && st().player.party !== 'OTH' && st().player.position !== 'media' && !r.endorsed && !c.player ? ` <button type="button" class="ui-btn ui-btn--small" data-action="race-endorse" data-id="${esc(c.id)}">Endorse</button>` : ''}${r.endorsed === c.id ? ' <b>(your endorsement)</b>' : ''}</li>`).join('')}</ul>
  <div class="ui-tray-acts">${r.canRun ? '<button type="button" class="ui-btn ui-btn--gold" data-action="race-run">Run for the leadership</button>' : ''}<a class="ui-btn" href="#race/${esc(r.id)}">${r.status === 'open' ? 'Platforms, delegates and debates ›' : 'Watch convention night ›'}</a></div></div>`).join('')}</div>`;
}
/** The dated party history (member, suspended, independent, joined): part of the Career record. */
function partyRecord(c) {
  const h = c.partyHistory || [];
  if (h.length < 2) return '';
  return `<div class="ui-panel"><h2>Party record</h2><ul class="ui-live-trail">${h.map((x) => `<li><small>${esc(x.when)}</small> ${esc(x.text)}</li>`).join('')}</ul></div>`;
}

let builder = null;
export async function onAction(act, el) {
  if (await storyAction(act, el)) return true;
  if (act === 'cab-lead') { const r = g().cabinetAct('lead', el.dataset.id); toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'milestone' : 'error', ms: 6000 }); S.keepScroll = true; S.render(); return true; }
  if (act === 'cab-appoint') { const sel = document.querySelector(`[data-cab-pick="${el.dataset.i}"]`); const r = g().cabinetAct('appoint', el.dataset.title, sel?.value || null); toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'info' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'nom-seek') { NOM.confirm = true; S.keepScroll = true; S.render(); return true; }
  if (act === 'nom-seek-cancel') { NOM.confirm = false; S.keepScroll = true; S.render(); return true; }
  if (act === 'nom-seek-confirm') { const r = g().seekNomination(NOM.rid || null); NOM.confirm = false; toast(r.ok ? esc(r.text) : esc(r.error), { kind: r.ok ? 'milestone' : 'error', ms: 6000 }); if (r.ok) { location.hash = r.contest === 'nomination' ? '#nomination' : '#office'; return true; } S.keepScroll = true; S.render(); return true; }
  if (act === 'race-endorse') { const r = g().endorse(el.dataset.id); toast(r.ok ? 'Your endorsement is in the papers.' : esc(r.error), { kind: r.ok ? 'info' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'race-run') { const r = g().enterRace(); toast(r.ok ? 'You are in the race.' : esc(r.error), { kind: r.ok ? 'milestone' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'rolo-filter') { filter = el.dataset.f; S.keepScroll = true; S.render(); return true; }
  if (act === 'person-talk') {
    const r = g().openThread({ npcId: el.dataset.npc, channel: el.dataset.channel, topic: '' });
    touch();
    if (r.threadId) location.hash = `#pm/${r.threadId}`; else toast(esc(r.reason || 'No answer.'), { kind: 'warn' });
    return true;
  }
  if (act === 'edit-look') {
    const box = document.getElementById('ui-builder');
    if (!box) return true;
    if (!box.hidden) { box.hidden = true; builder?.destroy?.(); S.render(); return true; }
    box.hidden = false;
    const s = st();
    builder = art.avatarBuilder(box, { look: s.player.look || undefined, gender: s.player.gender || 'm', born: s.player.born || 1940, name: s.player.name, party: s.player.party, riding: s.player.ridingDeferred ? '' : W().ridingById[s.player.ridingId]?.name || '', seed: `player-${s.player.name}`, onChange: (look) => { g().setLook(look); } });
    el.textContent = 'Done';
    return true;
  }
  return false;
}
