// People: the Rolodex (cards with faces, party emblems and regard as a word), a person's page (their public file,
// what they remember of you, what is owed, promises, conversations, and ways to get in touch), and your Career
// (the campaign poster, the five bars, merit, objectives, the next door, milestones and the scrapbook).
import { S, g, st, W, art, esc, toast, touch, who, weekOfLabel, inWeekOf } from '../core.js';
import { CHANNELS, partyLong } from '../bridge.js';

export function render({ sub, args }) {
  if (sub === 'person') return person(args[0]);
  if (sub === 'career') return career();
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
  const nd = c.nextDoor;
  return `<section class="ui-career"><header class="ui-pagehead"><h1>${esc(c.who.name)}</h1><p>${esc(c.who.role)}${s.player.position === 'media' ? '' : ` · ${esc(partyLong(s.player.party))}`} · ${esc(weekOfLabel(s.week))}</p></header>
  <div class="ui-career-grid"><div class="ui-poster">${look ? art.posterPreview(look, { party: s.player.party, name: c.who.name, riding: s.player.ridingDeferred ? '' : r?.name || '' }) : art.face(c.who, { size: 'xl', frame: 'card' })}<button type="button" class="ui-btn ui-btn--small" data-action="edit-look">Change your likeness</button><div id="ui-builder" class="ui-builder" hidden></div></div>
  <div><div class="ui-panel"><h2>Where you stand</h2><ul class="ui-bars">${c.bars.map((b) => `<li class="ui-bar ui-bar--${esc(b.band)}">${art.meter(b.value / 100, { kind: 'bar', label: `${b.label} · ${Math.round(b.value)}`, band: b.band })}</li>`).join('')}</ul></div>
  ${(s.player.position || 'mp') !== 'mp' ? '' : `<div class="ui-panel"><h2>The next door</h2>${nd ? `<p><b>${esc(nd.label)}</b> ${nd.ok ? art.stamp('ELIGIBLE', { tone: '#2f8a4c', size: 80 }) : ''}</p>${(nd.unmet || []).map((u) => `<p class="ui-dim">${esc(u.req)}: ${esc(typeof u.have === 'number' ? `${Math.round(u.have * 10) / 10} of ${u.need}` : `${u.have} (needed: ${u.need})`)}</p>`).join('')}` : '<p class="ui-dim">No door in view.</p>'}
  <p>Merit: ${Math.round(c.merit?.merit || 0)} of 100.</p><ul class="ui-merit">${(c.merit?.terms || []).map((t) => `<li>${art.meter(t.value / t.max, { kind: 'bar', label: t.label, showValue: true, valueText: `${Math.round(t.value * 10) / 10} / ${t.max}` })}</li>`).join('')}</ul></div>`}</div></div>
  <div class="ui-panel"><h2>This quarter's objectives</h2>${c.objectives.map((o) => `<div class="ui-obj"><h3>${esc(o.patron.charAt(0).toUpperCase() + o.patron.slice(1))} <span class="ui-chip">${esc(o.status)}</span></h3><ul>${o.items.map((i) => `<li class="${i.done ? 'is-done' : ''}">${i.done ? '✓' : '○'} ${esc(i.text)}</li>`).join('')}</ul></div>`).join('') || '<p class="ui-dim">None set.</p>'}</div>
  <div class="ui-panel"><h2>Milestones</h2>${ms.length ? art.badgeShelf(ms) : '<p class="ui-dim">Your first milestone is a week away.</p>'}</div>
  <div class="ui-panel"><h2>Rivals and friends</h2><div class="ui-chips">${(c.rivals || []).slice(0, 6).map((w) => `<a class="ui-rival" href="#person/${esc(w.id)}">${art.face(w, { size: 'sm' })}<span>${art.nameTag(w)}</span></a>`).join('')}</div></div>
  <div class="ui-panel"><h2>The scrapbook</h2>${scrap.length ? `<div class="ui-rack ui-rack--small">${scrap.map((x) => { const fp = s.press.feed[x.week]?.pages?.find((p) => p.outlet.id === x.outletId); return fp ? `<a class="ui-rack-item" href="#news/paper/${x.week}/${esc(x.outletId)}">${art.frontPage(fp, { size: 'thumb' })}<span>${esc(weekOfLabel(x.week))}</span></a>` : ''; }).join('')}</div>` : '<p class="ui-dim">Clip front pages from the Newsstand.</p>'}</div>
  ${(c.accomplishments || []).length ? `<div class="ui-panel"><h2>Accomplishments</h2><ul>${c.accomplishments.map((a) => `<li>${esc(a.label || a.text || a)}</li>`).join('')}</ul></div>` : ''}
  ${racesPanel()}${floorPanel()}
  ${s.player.bio ? `<div class="ui-panel"><h2>Biography</h2><p>${esc(s.player.bio)}</p></div>` : ''}</section>`;
}

function racesPanel() {
  const races = g().races();
  if (!races.length) return '';
  return `<div class="ui-panel ui-races"><h2>Leadership races</h2>${races.map((r) => `<div class="ui-race"><h3>${esc(r.partyName)} ${r.status === 'open' ? `<span class="ui-chip">convention in ${esc(r.weeksLeft)} weeks</span>` : `<span class="ui-chip">won by ${esc(r.winner)} in ${esc(r.ballots.length)} ballot${r.ballots.length === 1 ? '' : 's'}</span>`}</h3>
  <ul>${r.candidates.map((c) => `<li><a href="#person/${esc(c.id)}">${esc(c.name)}</a>${c.player ? ' (you)' : ''}${c.rising ? ' <span class="ui-chip">new face</span>' : ''} · ${esc(c.support)} support${r.status === 'open' && r.party === st().player.party && st().player.position !== 'media' && !r.endorsed && !c.player ? ` <button type="button" class="ui-btn ui-btn--small" data-action="race-endorse" data-id="${esc(c.id)}">Endorse</button>` : ''}${r.endorsed === c.id ? ' <b>(your endorsement)</b>' : ''}</li>`).join('')}</ul>
  <div class="ui-tray-acts">${r.canRun ? '<button type="button" class="ui-btn ui-btn--gold" data-action="race-run">Run for the leadership</button>' : ''}<a class="ui-btn" href="#race/${esc(r.id)}">${r.status === 'open' ? 'Platforms, delegates and debates ›' : 'Watch convention night ›'}</a></div></div>`).join('')}</div>`;
}
function floorPanel() {
  const s = st();
  if (s.player.position && s.player.position !== 'mp') return '';
  const parties = Object.values(s.parties).filter((p) => p.id !== s.player.party && !['defunct', 'merged'].includes(p.status) && (p.id === 'OTH' || p.seats > 0));
  return `<div class="ui-panel ui-floor"><h2>Cross the floor</h2><p class="ui-help">Leave your caucus for another party, or sit as an independent. Some who voted for you will feel betrayed; your old colleagues will remember; the new caucus will be wary at first.</p><div class="ui-tray-acts">${parties.map((p) => `<button type="button" class="ui-btn ui-btn--small" data-action="cross-floor" data-to="${esc(p.id)}">${esc(p.id === 'OTH' ? 'Sit as an independent' : `Join the ${p.short || p.name || p.id}`)}</button>`).join('')}</div></div>`;
}

let builder = null;
export async function onAction(act, el) {
  if (act === 'race-endorse') { const r = g().endorse(el.dataset.id); toast(r.ok ? 'Your endorsement is in the papers.' : esc(r.error), { kind: r.ok ? 'info' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'race-run') { const r = g().enterRace(); toast(r.ok ? 'You are in the race.' : esc(r.error), { kind: r.ok ? 'milestone' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'cross-floor') {
    if (!confirm('Cross the floor? This cannot be undone this Parliament.')) return true;
    const r = g().crossFloor(el.dataset.to); toast(r.ok ? 'You have crossed the floor.' : esc(r.error), { kind: r.ok ? 'milestone' : 'error' }); S.keepScroll = true; S.render(); return true;
  }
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
