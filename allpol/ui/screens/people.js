// People: the Rolodex (cards with faces, party emblems and regard as a word), a person's page (their public file,
// what they remember of you, what is owed, promises, conversations, and ways to get in touch), and your Career
// (the campaign poster, the five bars, merit, objectives, the next door, milestones and the scrapbook).
import { S, g, st, W, art, esc, PARTY, toast, touch, who, weekOfLabel, inWeekOf, longIso } from '../core.js';
import { CHANNELS, partyLong } from '../bridge.js';
import { partyPanel } from './party.js';
import { regionPlateId } from '../forum/places.js';
import { loadMapKit } from '../kit/ridingmap.js';
import { storyPanels, mount as storyMount, onAction as storyAction } from './story.js';

export function mount(root) {
  storyMount(root);
  fillFileMap(root);
  const qi = root.querySelector('[data-rolo-q]');
  qi?.addEventListener('input', () => { rq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { S.keepScroll = true; S.render(); }, 250); });
  root.querySelector('[data-poster-slogan]')?.addEventListener('change', (ev) => { const r = g().setSlogan(ev.target.value); if (r?.ok) toast('The printer has the new slogan.'); });
  root.querySelector('[data-nom-riding]')?.addEventListener('change', (ev) => { NOM.rid = ev.target.value; NOM.confirm = false; S.keepScroll = true; S.render(); });
}

export function render({ sub, args }) {
  if (sub === 'person') return person(args[0]);
  if (sub === 'career') return career();
  if (sub === 'cabinet') return cabinetPage();
  if (sub === 'leader') return leaderPage();
  return rolodex(args[0] || '');
}

// ------------------------------------------------------------------------------------------------ the Rolodex
let filter = 'all';
let rq = '';
function rolodex() {
  const r = g().view('rolodex');
  const groups = { all: ['Everyone', null], PC: ['Progressive Conservative', 'PC'], LIB: ['Liberal', 'LIB'], NDP: ['New Democratic', 'NDP'], SC: ['Social Credit', 'SC'], none: ['No party', null] };
  const ql = rq.trim().toLowerCase();
  const list = r.people.filter((p) => (filter === 'all' || (filter === 'none' ? !p.party : p.party === filter)) && (!ql || String(p.name || '').toLowerCase().includes(ql) || String(p.role || '').toLowerCase().includes(ql)));
  return `<section class="ui-rolodex pr-rolodex"><header class="ui-pagehead"><h1>The Rolodex</h1><p>${r.count} cards. Regard is a word, never a number: Enemy, Cold, Neutral, Warm, Ally.</p></header>
  <div class="pr-rolo-tools"><div class="ui-chips pr-seg" role="group" aria-label="Filter">${Object.entries(groups).map(([k, [l, logo]]) => `<button type="button" class="ui-btn ui-btn--small${filter === k ? ' is-on' : ''}" aria-pressed="${filter === k}" data-action="rolo-filter" data-f="${k}">${logo ? `<span class="pr-pick-logo">${art.emblem(logo, { size: 16 })}</span>` : ''}${esc(l)}</button>`).join('')}</div>
  <label class="ui-field pr-rolo-q"><span>Search the cards</span><input class="k-line" type="search" data-rolo-q value="${esc(rq)}" placeholder="A name or a job"></label></div>
  <div class="ui-cards-grid pr-rolo-grid">${list.map((p) => `<a class="ui-rolocard" href="#person/${esc(p.id)}">${art.personCard(p)}</a>`).join('') || `<div class="pr-empty"><p>No card matches. <a href="#pm/new">Look everyone up by name ›</a></p></div>`}</div><p><a class="ui-btn" href="#pm/new">Find anyone by name: members, candidates past and present ›</a></p></section>`;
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
  const facts = [raw.riding ? `Member for ${raw.riding}${raw.prov ? `, ${raw.prov}` : ''}` : null, raw.kind === 'reporter' || raw.kind === 'media' ? (raw.outlet ? `Writes for ${raw.outlet}` : 'Press Gallery') : null,
    // a candidate's record: where they stood, and how each run went
    raw.candidate ? `${raw.kind === 'mp' ? 'Elected' : 'Stood'} in ${W().ridingById[raw.candidate.rid]?.name || 'a riding'} for the ${partyLong(raw.candidate.party)}s` : null,
    raw.lastRun ? `Last run: ${raw.lastRun.kind === 'n' ? `the nomination, ${raw.lastRun.won ? 'won' : 'lost'}` : `${raw.lastRun.kind === 'b' ? 'by-election' : 'general election'}, ${raw.lastRun.pct}%, ${raw.lastRun.won ? 'won' : 'lost'}`} (${weekOfLabel(raw.lastRun.week)})` : null,
    s.npcs?.[id]?.status === 'defeated' ? 'Lost the seat at the last election; still in public life' : null].filter(Boolean);
  const okCh = g().channelsFor(id);
  const chans = Object.entries(CHANNELS).filter(([k]) => okCh.includes(k));
  void sitting;
  const plateId = raw.prov ? regionPlateId({ prov: raw.prov }) : null;
  const memory = v?.memory?.length ? `<div class="ui-panel"><h2>What they remember</h2><ul class="pr-dated">${v.memory.slice(-8).reverse().map((m) => `<li>${m.week ? `<time>${esc(weekOfLabel(m.week).replace(/^Week of /, ''))}</time>` : ''}<span>${esc(typeof m === 'string' ? m : m.text || m.label || '')}</span></li>`).join('')}</ul></div>` : '';
  const owed = v && (v.owed.toYou || v.owed.byYou) ? `<p class="pr-owed">Favours: ${v.owed.toYou ? `they owe you ${v.owed.toYou}` : 'they owe you nothing'}; ${v.owed.byYou ? `you owe them ${v.owed.byYou}` : 'you owe them nothing'}.</p>` : '';
  const promises = v?.promises?.length ? `<div class="ui-panel"><h2>Promises</h2><ul>${v.promises.map((p) => `<li>${esc(p.text || p.label || '')} <span class="ui-chip">${esc(p.status || 'open')}</span>${p.dueWeek ? ` <i>due ${esc(inWeekOf(p.dueWeek))}</i>` : ''}</li>`).join('')}</ul></div>` : '';
  const convos = v?.threads?.length ? `<div class="ui-panel"><h2>Conversations</h2><ul>${v.threads.map((t) => `<li><a href="#pm/${esc(t.id)}">${esc(t.topic || CHANNELS[t.channel]?.label || 'Conversation')}</a></li>`).join('')}</ul></div>` : '';
  const none = v && !memory && !promises && !convos ? '<p class="pr-dossier-none">Nothing on file between you yet. You are a name on a list.</p>' : '';
  // the file holds a print by the person's role (art/people.js); a file without one is complete as it stands
  const print = art.printOf(w, { size: 'xl', credit: true });
  return `<section class="ui-person pr-person"><p class="ui-kicker"><a href="#rolodex">The Rolodex</a></p>
  <div class="ui-person-head pr-dossier${print ? '' : ' pr-dossier--plain'} g-stock stock--manila">${print ? `<span class="pr-portrait">${print}</span>` : ''}<div class="pr-dossier-text"><p class="pr-dossier-k">File</p><h1 class="pr-nameplate"><span class="m-brass"><span class="m-brass-cut">${esc(w.name)}</span></span></h1>${w.party ? `<p class="pr-dossier-party">${art.partyChip(w.party, { long: true })}</p>` : ''}<p>${esc(w.role || v?.role || '')}</p>${facts.length ? `<p class="pr-dossier-facts">${facts.map(esc).join(' · ')}</p>` : ''}${w.regard ? `<div class="ui-regard">${art.meter(null, { kind: 'regard5', band: w.regard.band5, range: w.regard.range, label: 'Your regard' })}</div>` : ''}${owed}</div>${plateId ? art.plateBand('pr-dossier-plate', plateId, { ratio: '3:2', sizes: '200px' }) : ''}</div>
  ${fileEntry(id, w, raw)}
  ${chans.length ? `<div class="pr-contact"><h2 class="pr-contact-h">Get in touch</h2><div class="pr-contact-row">${chans.map(([k, c]) => `<button type="button" class="pr-contact-obj pr-contact-obj--${esc(k)}" data-action="person-talk" data-npc="${esc(id)}" data-channel="${k}"><span>${esc(c.label)}</span></button>`).join('')}</div></div>` : ''}
  ${memory || promises || convos ? `<div class="ui-person-grid">${memory}${promises}${convos}</div>` : none}</section>`;
}

// What a file holds besides the name on it (style bible 2, 7.5): the Guide's entry in small print, the riding on a
// printed map, the seat ringed on the Clerk's plan, and what the papers have said, dated. Each is there when the
// record has it; nothing marks one that is not.
const PROV_WORD = { NL: 'Newfoundland', NF: 'Newfoundland', PE: 'Prince Edward Island', NS: 'Nova Scotia', NB: 'New Brunswick', QC: 'Quebec', ON: 'Ontario', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Northwest Territories' };
const firm = (raw, k) => !raw.real || ['firm', 'fairly_sure'].includes(raw.conf?.[k]);
/** The biographical entry: { name, lines } from the record alone; '' when the record holds too little for one. */
function guideText(id, w, raw, r) {
  const bio = raw.bio && typeof raw.bio === 'object' ? raw.bio : {};
  const home = String(bio.hometown || raw.hometown || '').replace(/, Canada$/, '');
  const born = firm(raw, 'born') ? (raw.bornDate ? longIso(raw.bornDate).replace(/^[A-Z][a-z]+day /, '') : raw.born || bio.born) : null;
  const out = [];
  if (r) out.push(`Member for ${r.name} (${PROV_WORD[r.prov] || r.prov}).`);
  if (w.party) out.push(`${partyLong(w.party)}.`);
  if (born) out.push(`Born ${raw.bornDate ? '' : 'in '}${born}${home ? ` at ${home}` : ''}.`); else if (home) out.push(`Of ${home}.`);
  if (bio.career) out.push(`${String(bio.career).replace(/\.$/, '')}.`);
  const all = (raw.firstElectedAll || [raw.firstElected]).filter(Boolean);
  if (all.length) out.push(`First elected to the House of Commons in ${all[0]}${all.length > 1 ? `; returned to it in ${all.slice(1).join(', ')}` : ''}.`);
  if (r?.votes1979 && r.mpNpcId === id && r.winner1979 === raw.party) {
    const v = Object.entries(r.votes1979).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    if (v.length > 1) out.push(`At the general election of 22 May 1979: ${v.map(([p, n]) => `${p === 'OTH' ? 'others' : partyLong(p)} ${n.toLocaleString('en-CA')}`).join('; ')}. Majority ${(v[0][1] - v[1][1]).toLocaleString('en-CA')}.`);
  }
  return out.length > 1 ? out.join(' ') : '';
}
/** Up to three pieces of the papers of this game that name the person, the newest first. */
function clippings(name) {
  const feed = st().press?.feed || {}, out = [], had = new Set(), used = new Set();
  for (const wk of Object.keys(feed).map(Number).sort((a, b) => b - a)) {
    for (const p of feed[wk]?.pages || []) {
      for (const x of [p.lead, ...(p.stories || [])]) {
        if (!x?.headline || had.has(x.headline)) continue;
        const text = [x.deck, ...(Array.isArray(x.body) ? x.body : [x.body])].filter((t) => typeof t === 'string');
        const lines = text.flatMap((t) => t.match(/[^.!?]+[.!?]+["”]?/g) || [t]).map((t) => t.trim()).filter((t) => t.includes(name));
        const line = lines.find((t) => !used.has(t)) || '';
        // the same words in a second paper are not a second clipping
        if (!line && !(x.headline.includes(name) && !lines.length)) continue;
        had.add(x.headline); used.add(line);
        out.push({ wk, outlet: p.outlet, when: p.dateLine, headline: x.headline, line: line.slice(0, 240) });
        break;
      }
      if (out.length === 3) return out;
    }
  }
  return out;
}
function fileEntry(id, w, raw) {
  let view = null;
  try { view = g().view('chamber'); } catch { view = null; }
  const place = view && w.name !== view.speaker?.name ? art.seatWords(view, id) : '';
  const sits = !!place || (view && view.speaker?.id === id);
  const byName = w.ridingName && Object.values(W().ridingById).find((x) => x.name === w.ridingName);
  const r = sits ? byName || W().ridingById[raw.ridingId] || null : null;
  const text = guideText(id, w, raw, r);
  const clips = clippings(w.name);
  if (!text && !r && !clips.length) return '';
  return `<div class="pr-file">${text ? `<div class="pr-file-guide g-stock stock--bond"><h2>From the Parliamentary Guide</h2><p><b>${esc(w.name)}.</b> ${esc(text)}</p></div>` : ''}
  ${r ? `<figure class="pr-file-map g-stock stock--bond"><div class="pr-file-mapbox" data-file-map="${esc(r.id)}" role="img" aria-label="${esc(`Map: the riding of ${r.name}, ${PROV_WORD[r.prov] || r.prov}`)}"></div><figcaption><b>${esc(r.name)}</b>, ${esc(PROV_WORD[r.prov] || r.prov)}</figcaption></figure>` : ''}
  ${place ? `<figure class="pr-file-seat g-stock stock--bond">${art.chamber({ ...view, division: null, seats: view.seats.map((x) => (x.isPlayer ? { ...x, isPlayer: false } : x)) }, { highlight: id, key: false, title: `The seating plan of the House: ${w.name}, ${place}` })}<figcaption><b>In the House:</b> ${esc(place)}</figcaption></figure>` : ''}
  ${clips.length ? `<div class="pr-file-clips"><h2>In the papers</h2>${clips.map((c) => `<article class="pr-file-clip g-stock stock--newsprint"><p class="pr-file-clip-k">${esc(c.outlet?.name || '')}, ${esc(c.when || '')}</p><h3><a href="#news/paper/${c.wk}/${esc(c.outlet?.id || '')}">${esc(c.headline)}</a></h3>${c.line ? `<p>${esc(c.line)}</p>` : ''}</article>`).join('')}</div>` : ''}</div>`;
}
/** The riding and its neighbours, cut from the game's 1976 map: ink lines, the riding itself hatched. */
async function fillFileMap(root) {
  const box = root.querySelector('[data-file-map]');
  if (!box) return;
  const rid = box.dataset.fileMap;
  try {
    const { geo } = await loadMapKit();
    if (!box.isConnected) return;
    // a city riding is not on the national sheet: it is on the inset of its city
    const frames = Object.keys(geo.features).sort((a, b) => (b === 'national') - (a === 'national'));
    const list = geo.features[frames.find((f) => geo.features[f].some((x) => x.id === rid))] || [];
    const me = list.find((x) => x.id === rid);
    if (!me) { box.closest('figure').remove(); return; }
    const [x0, y0, x1, y1] = me.bbox, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const h = Math.max((x1 - x0) / 1.5, y1 - y0) * 1.9, w = h * 1.5, vb = [cx - w / 2, cy - h / 2, w, h];
    const near = list.filter((x) => x.bbox[2] > vb[0] && x.bbox[0] < vb[0] + w && x.bbox[3] > vb[1] && x.bbox[1] < vb[1] + h);
    const k = h / 200;
    box.innerHTML = `<svg class="ap-map" viewBox="${vb.map((x) => x.toFixed(1)).join(' ')}" aria-hidden="true"><defs><pattern id="pr-hatch" width="${5 * k}" height="${5 * k}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V${5 * k}" stroke="#1B1A17" stroke-width="${1.6 * k}"/></pattern></defs>${near.map((x) => `<path d="${x.d}" fill="${x === me ? 'url(#pr-hatch)' : 'none'}" stroke="#1B1A17" stroke-width="${(x === me ? 1.9 : 0.7) * k}" stroke-linejoin="round" fill-rule="evenodd"/>`).join('')}</svg>`;
  } catch { box.closest('figure')?.remove(); }
}

// ------------------------------------------------------------------------------------------------ career
// the engine's work ids, as the office names them
const HOW_WORDS = { write_story: 'filing stories', work_sources: 'working your sources', news_story: 'news stories', column: 'columns', brief_principal: 'briefing your principal', speechwrite: 'speechwriting', nomination_work: 'nominations', membership_drive: 'membership drives', org_field: 'field work', org_recruit: 'recruiting candidates', org_list: 'the lists', senate_sitting: 'the Senate sittings', union_bargain: 'bargaining', union_rally: 'rallies', union_endorse: 'endorsements', mayor_council: 'council business', mayor_ottawa: 'the case in Ottawa', mayor_ribbon: 'ribbon-cuttings', mla_question: 'questions in the legislature', mla_file: 'provincial files', mla_organise: 'organising', lob_client: 'client work', lob_brief: 'briefs to ministers', lob_reception: 'receptions', biz_dinner: 'party dinners', biz_chamber: 'the chamber of commerce', biz_minister: 'meetings with ministers', cand_team: 'the campaign team', cand_chest: 'the war chest', cand_captains: 'poll captains', cand_members: 'members', cand_radio: 'radio', cand_casework: 'casework', cand_byhelp: 'by-election help', objectives: 'objectives', time: 'time' };
const howWord = (id) => HOW_WORDS[id] || String(id).replace(/^(lob|biz|mayor|mla|union|org|cand)_/, '').replace(/_/g, ' ');
function career() {
  const s = st();
  const c = g().view('career');
  const r = W().ridingById[s.player.ridingId];
  // the player's own file: the photograph they chose, when the library holds one; the name is on the brass plate
  const mine = art.printOf(c.who, { size: 'xl' });
  const ms = g().milestones();
  const scrap = s.press.scrapbook || [];
  return `<section class="ui-career"><header class="ui-pagehead"><h1 class="pr-nameplate"><span class="m-brass"><span class="m-brass-cut">${esc(c.who.name)}</span></span></h1><p>${esc(c.who.role)}${s.player.position === 'media' ? '' : ` · ${esc(c.membership || partyLong(s.player.party))}`} · ${esc(weekOfLabel(s.week))}</p></header>
  <div class="ui-career-grid${mine ? '' : ' ui-career-grid--plain'}">${mine ? `<div class="ui-poster">${mine}</div>` : ''}
  <div><div class="ui-panel"><h2>Where you stand</h2><ul class="ui-bars">${c.bars.map((b) => `<li class="ui-bar ui-bar--${esc(b.band)}">${art.meter(b.value / 100, { kind: 'bar', label: b.label, band: b.band })}</li>`).join('')}</ul></div>
  ${doorPanel(c)}${ladderPanel(c)}</div></div>
  <div class="ui-panel"><h2>This quarter's objectives</h2><div class="pr-patrons">${c.objectives.map((o) => `<div class="ui-obj pr-patron g-stock stock--bond">${art.meter(o.items.length ? o.items.filter((i) => i.done).length / o.items.length : 0, { kind: 'bar', label: 'Progress', valueText: `${o.items.filter((i) => i.done).length} of ${o.items.length}` })}<h3>${esc(o.label || o.patron.charAt(0).toUpperCase() + o.patron.slice(1))} <span class="ui-chip">${esc(o.status)}</span></h3><ul>${o.items.map((i) => `<li class="${i.done ? 'is-done' : ''}">${i.done ? '✓' : '○'} ${esc(i.text)}</li>`).join('')}</ul></div>`).join('') || '<p class="ui-dim">None set.</p>'}</div></div>
  <div class="ui-panel"><h2>Milestones</h2>${ms.length ? art.badgeShelf(ms) : '<p class="ui-dim">Your first milestone is a week away.</p>'}</div>
  <div class="ui-panel"><h2>Rivals and friends</h2><div class="ui-chips">${(c.rivals || []).slice(0, 6).map((w) => `<a class="ui-rival" href="#person/${esc(w.id)}">${art.face(w, { size: 'sm' })}<span><b>${esc(w.name)}</b>${w.party ? ` ${esc(PARTY[w.party]?.name || w.party)}` : ''}</span></a>`).join('')}</div></div>
  <div class="ui-panel pr-scrap g-stock stock--manila"><h2>The scrapbook</h2>${scrap.length ? `<div class="ui-rack ui-rack--small">${scrap.map((x) => { const fp = s.press.feed[x.week]?.pages?.find((p) => p.outlet.id === x.outletId); return fp ? `<a class="ui-rack-item" href="#news/paper/${x.week}/${esc(x.outletId)}">${art.frontPage(fp, { size: 'thumb' })}<span>${esc(weekOfLabel(x.week))}</span></a>` : ''; }).join('')}</div>` : '<p class="ui-dim">Clip front pages from the Newsstand.</p>'}</div>
  ${(c.accomplishments || []).length ? `<div class="ui-panel"><h2>Accomplishments</h2><ul>${c.accomplishments.map((a) => `<li>${esc(a.label || a.text || a)}</li>`).join('')}</ul></div>` : ''}
  ${c.leads ? `<div class="ui-panel ui-leader-link"><h2>The leader's office</h2><p>Critics, the opposition day, non-confidence, caucus in the chair and the leader's tour.</p><a class="ui-btn ui-btn--gold" href="#leader">The leader's office ›</a></div>` : ''}${c.cabinet ? `<div class="ui-panel ui-cab-link"><h2>${c.minister ? esc(c.minister.title) : 'The ministry'}</h2><p>${c.minister ? 'Your department, its bills, the cabinet room and your questions in the House.' : 'You are Prime Minister: build your cabinet.'}</p><a class="ui-btn ui-btn--gold" href="#cabinet">${c.minister ? 'Your ministry ›' : 'Build your cabinet ›'}</a></div>` : ''}${nominationPanel()}${changePanel()}${partyPanel()}${partyRecord(c)}${racesPanel()}
  ${storyPanels()}</section>`;
}

/** The next door (careers batch 6): the post in view, what stands in the way, when the next round is and what counts. */
/** Change careers (careers batch 6): the character is kept; the old job remembers how you left it. */
function changePanel() {
  const ch = g().careerChoices?.();
  if (!ch?.ok) return '';
  const opts = ch.options.map((o) => `<option value="${esc(o.id)}">${esc(o.label)} (start as ${esc(o.start.toLowerCase())})</option>`).join('');
  const outlets = ch.outlets.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');
  const hist = (ch.history || []).map((h) => `<li>${esc(weekOfLabel(h.week))}: left ${esc(POS_WORD[h.from] || h.from)} for ${esc(POS_WORD[h.to] || h.to)}${h.patron ? ` <span class="ui-dim">(${esc(h.patron.label)} now ${esc(Math.round(h.patron.now))})</span>` : ''}</li>`).join('');
  return `<details class="ui-panel ui-change"><summary><h2>Change careers</h2></summary><p>You keep your name, your record and everyone you know. You are ${esc(ch.fromLabel.toLowerCase())} now; leaving costs something:</p><ul class="ui-change-cost">${ch.cost.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  <label class="ui-field"><span>The new line of work</span><select class="k-pick" data-change-to>${opts}</select></label>
  <label class="ui-field" data-change-outlet-wrap><span>The paper (for the Gallery)</span><select class="k-pick" data-change-outlet>${outlets}</select></label>
  <p class="ui-dim">${esc(ch.nomination)}</p><button type="button" class="ui-btn k-stamp" data-action="change-career">Resign and make the move</button>${hist ? `<h3>Where you have been</h3><ul>${hist}</ul>` : ''}</details>`;
}
const POS_WORD = { staffer: 'the party staff', organiser: 'the party organisation', media: 'the Gallery', lobbyist: 'lobbying', union: 'the union', business: 'business', mla: 'the legislature', mayor: 'City Hall', senator: 'the Senate', mp: 'the House', candidate: 'the campaign' };
/** The position's own ladder (careers batch 6): the rungs, where you stand, and a rival outlet's offer. */
function ladderPanel(c) {
  const nd = c.nextDoor;
  if (!nd?.ladder) return '';
  const offers = (c.offers || []).map((o) => `<li class="ui-offer"><b>${esc(o.outletName)}</b> offers you ${esc(o.rungLabel.toLowerCase())}. <span class="ui-dim">It stands until ${esc(weekOfLabel(o.expires).replace(/^Week of /, 'the week of '))}.</span> <button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="offer" data-id="${esc(o.id)}" data-how="accept">Accept</button> <button type="button" class="ui-btn ui-btn--small" data-action="offer" data-id="${esc(o.id)}" data-how="decline">Decline</button></li>`).join('');
  return `<div class="ui-panel ui-ladder"><h2>The ladder</h2><ol class="ui-ladder-rungs">${nd.ladder.map((r) => `<li class="${r.current ? 'is-current' : r.held ? 'is-held' : ''}">${r.current ? '<b>' : ''}${esc(r.label)}${r.current ? ' (you are here)</b>' : ''}</li>`).join('')}</ol>${offers ? `<h3>Offers</h3><ul class="ui-offers">${offers}</ul>` : ''}</div>`;
}
function doorPanel(c) {
  const nd = c.nextDoor;
  const merit = c.merit ? `<p>Merit: ${Math.round(c.merit.merit || 0)} of 100.</p><ul class="ui-merit">${(c.merit.terms || []).map((t) => `<li>${art.meter(t.max ? t.value / t.max : 0, { kind: 'bar', label: t.label, showValue: true, valueText: `${Math.round(t.value * 10) / 10} / ${t.max}` })}</li>`).join('')}</ul>` : '';
  if (!nd) return `<div class="ui-panel ui-door"><h2>The next door</h2><p class="ui-dim">No door in view.</p>${merit}</div>`;
  const unmet = (nd.unmet || []).map((u) => `<li>${esc(u.req)}: ${esc(typeof u.have === 'number' ? `${Math.round(u.have * 10) / 10} of ${u.need}` : `${u.have} (needed: ${u.need})`)}${(u.how || []).length ? ` <span class="ui-dim">(what moves it: ${esc(u.how.map(howWord).join(', '))})</span>` : ''}</li>`).join('');
  const segs = (nd.unmet || []).filter((u) => typeof u.have === 'number' && u.need).map((u) => ({ label: u.req, f: Math.max(0, Math.min(1, u.have / u.need)) }));
  const bar = segs.length ? `<div class="pr-doorbar" role="img" aria-label="${esc(segs.map((x) => `${x.label}: ${Math.round(x.f * 100)} per cent of the way`).join('; '))}">${segs.map((x) => `<span><i style="width:${(x.f * 100).toFixed(0)}%"></i></span>`).join('')}</div>` : '';
  return `<div class="ui-panel ui-door"><h2>The next door</h2>${bar}<p><b>${esc(nd.label)}</b> ${nd.ok ? art.stamp('ELIGIBLE', { tone: '#2f8a4c', size: 80 }) : ''}</p>${nd.note ? `<p>${esc(nd.note)}</p>` : ''}${unmet ? `<ul>${unmet}</ul>` : ''}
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
    <span class="ui-cab-pick"><select class="k-pick" data-cab-pick="${i}" aria-label="Choose a minister for ${esc(x.title)}"><option value="">Choose…</option>${B.bench.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.inCabinet ? ' (in cabinet)' : ''} · regard ${esc(m.regard)}</option>`).join('')}</select><button type="button" class="ui-btn ui-btn--small" data-action="cab-appoint" data-i="${i}" data-title="${esc(x.title)}">Appoint</button></span></li>`).join('')}</ul></div>` : '';
  // the cabinet table is a row of records: the typed tab, the name and the portfolio, and a print in place of the
  // tab only where the game holds one (members' photographs, off unless the owner turns them on)
  const seatOf = (m) => {
    const w = who(m.id);
    const print = m.player ? '' : art.printOf(w, { size: 'md' });
    const inner = `<span class="ui-cab-seat-mark" aria-hidden="true">${print || art.face(w, { size: 'sm', name: false })}</span><span class="ui-cab-seat-text"><b>${esc(m.name)}${m.player ? ' (you)' : ''}</b><span>${esc(m.title)}</span></span>`;
    return `<li class="ui-cab-seat${print ? ' has-print' : ''}">${m.player ? `<span class="ui-cab-seat-in">${inner}</span>` : `<a class="ui-cab-seat-in" href="#person/${esc(m.id)}">${inner}</a>`}</li>`;
  };
  const table = `<div class="ui-panel"><h2>The cabinet table</h2><ul class="ui-cab-table">${v.table.map(seatOf).join('')}</ul></div>`;
  const shuffles = v.shuffles.length ? `<div class="ui-panel"><h2>Shuffles</h2><ul>${v.shuffles.map((x) => `<li>${esc(weekOfLabel(x.week))}: ${esc(CAUSE[x.cause] || x.cause)}.${x.in.length ? ` In: ${esc(x.in.join(', '))}.` : ''}${x.out.length ? ` Out: ${esc(x.out.join(', '))}.` : ''}${x.mine?.up ? ` <b>You: ${esc(x.mine.up)}.</b>` : x.mine?.out ? ' <b>You were dropped.</b>' : x.mine?.passed ? ' You were considered and passed over.' : ''}</li>`).join('')}</ul><p class="ui-dim">The next shuffle: ${esc(weekOfLabel(v.nextShuffle))}.</p></div>` : '';
  void s;
  return `<section class="ui-cabinet">${head}${work}${builder}${door}${table}${shuffles}</section>`;
}

// ------------------------------------------------------------------------------------------------ the leader's office
const REGION_WORD = { Atlantic: 'Atlantic Canada', Quebec: 'Quebec', Ontario: 'Ontario', Prairies: 'the Prairies', BC: 'British Columbia', North: 'the North' };
function leaderPage() {
  const v = g().leader();
  if (!v) return `<section class="ui-panel"><p>You do not lead a party.</p><a href="#career">Career</a></section>`;
  const nc = v.nonConfidence;
  const critics = v.government ? `<div class="ui-panel"><h2>The ministry</h2><p>Your party governs: the cabinet is yours to build.</p><a class="ui-btn ui-btn--gold" href="#cabinet">Build your cabinet ›</a></div>`
    : `<div class="ui-panel ui-critics"><h2>Your critics</h2><p class="ui-help">Each critic shadows a minister. How well they do follows their skill and, above all, what they think of you: a critic who resents the leader goes through the motions.</p><ul class="ui-cab-list">${v.critics.map((c, i) => `<li><b>${esc(c.dept)}</b>: ${c.critic ? `<a href="#person/${esc(c.critic.id)}">${esc(c.critic.name)}</a> <span class="ui-chip">${esc(c.critic.heart)}</span> <span class="ui-dim">showing ${esc(c.critic.value)}</span>` : '<i>vacant</i>'}
      <span class="ui-cab-pick"><select class="k-pick" data-critic-pick="${i}" aria-label="Choose the critic for ${esc(c.dept)}"><option value="">Choose…</option>${v.bench.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select><button type="button" class="ui-btn ui-btn--small" data-action="leader-critic" data-i="${i}" data-file="${esc(c.file)}">Name</button></span></li>`).join('')}</ul></div>`;
  const oppDay = v.government ? '' : `<div class="ui-panel"><h2>The next opposition day</h2>${v.oppDay ? `<p>Your pick: <b>${esc(v.oppDay.title)}</b>. The party moves on it at its next allotted day.</p>` : '<p class="ui-dim">No pick yet: the House leader will choose from the polls.</p>'}<div class="ui-chips">${v.issues.map((i) => `<button type="button" class="ui-btn ui-btn--small" data-action="leader-oppday" data-id="${esc(i.id)}">${esc(i.title)}</button>`).join('')}</div></div>`;
  const conf = nc ? `<div class="ui-panel ui-nc"><h2>Move non-confidence</h2>${nc.ok ? `<p>${esc(nc.preview)}</p><button type="button" class="ui-btn k-stamp" data-action="leader-nc">Give notice of the motion</button>` : `<p class="ui-dim">${esc(nc.why)}</p>`}</div>` : '';
  const chair = `<div class="ui-panel"><h2>The national caucus</h2>${v.chaired ? `<p>You chaired caucus this week (${esc(v.tones.find((t) => t.id === v.chaired)?.label || v.chaired)}).</p>` : `<p class="ui-help">You are in the chair this week. How do you run the room?</p><div class="ui-tray-acts">${v.tones.map((t) => `<button type="button" class="ui-btn" data-action="leader-chair" data-tone="${esc(t.id)}" title="${esc(t.preview)}">${esc(t.label)}</button>`).join('')}</div><ul class="ui-dim">${v.tones.map((t) => `<li><b>${esc(t.label)}:</b> ${esc(t.preview)}</li>`).join('')}</ul>`}</div>`;
  const tour = `<div class="ui-panel"><h2>The leader's tour</h2>${v.toured ? '<p>You are on the road this week.</p>' : `<p class="ui-help">Eight hours: halls, local candidates on the platform, the regional papers.</p><div class="ui-chips">${v.regions.map((r) => `<button type="button" class="ui-btn ui-btn--small" data-action="leader-tour" data-region="${esc(r)}">${esc(REGION_WORD[r] || r)}</button>`).join('')}</div>`}${v.tours.length ? `<ul>${v.tours.map((t) => `<li>${esc(weekOfLabel(t.week))}: ${esc(REGION_WORD[t.region] || t.region)} (${t.won ? 'full halls' : 'thin crowds'})</li>`).join('')}</ul>` : ''}</div>`;
  return `<section class="ui-leader"><header class="ui-pagehead"><p class="ui-kicker"><a href="#career">Career</a></p><h1>${v.pm ? "The Prime Minister's office" : "The leader's office"}</h1><p>In Question Period you open the leaders' round and set the attack line for every question your benches ask: <a href="#qp">Question Period ›</a></p></header>${critics}${conf}${oppDay}${chair}${tour}</section>`;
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
    pick = `<label class="ui-field"><span>The riding</span><select class="k-pick" data-nom-riding><option value="">Choose a riding…</option>${Object.entries(all).map(([pv, rs]) => `<optgroup label="${esc(pv)}">${rs.filter((r) => !r.closed).map((r) => `<option value="${esc(r.id)}" ${NOM.rid === r.id ? 'selected' : ''}>${esc(r.name)}${r.holderParty ? ` (${esc(r.holderParty)})` : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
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

export async function onAction(act, el) {
  if (await storyAction(act, el)) return true;
  if (act === 'leader-critic') { const sel = document.querySelector(`[data-critic-pick="${el.dataset.i}"]`); const r = g().leaderAct('critic', el.dataset.file, sel?.value || null); toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'info' : 'error' }); S.keepScroll = true; S.render(); return true; }
  if (['leader-oppday', 'leader-nc', 'leader-chair', 'leader-tour'].includes(act)) {
    let r;
    try { r = act === 'leader-oppday' ? g().leaderAct('oppday', el.dataset.id) : act === 'leader-nc' ? g().leaderAct('nonconfidence') : act === 'leader-chair' ? g().leaderAct('chair', el.dataset.tone) : g().leaderAct('tour', el.dataset.region); } catch (e) { r = { ok: false, error: e.message }; }
    toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'milestone' : 'error', ms: 7000 }); touch(); S.keepScroll = true; S.render(); return true;
  }
  if (act === 'change-career') {
    const to = document.querySelector('[data-change-to]')?.value, outlet = document.querySelector('[data-change-outlet]')?.value || null;
    const r = g().changeCareer(to, { outlet: to === 'media' ? outlet : null });
    toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'milestone' : 'error', ms: 8000 }); S.render(); return true;
  }
  if (act === 'offer') { const r = g().answerOffer(el.dataset.id, el.dataset.how); toast(esc(r.ok ? r.text : r.error), { kind: r.ok ? 'milestone' : 'error', ms: 6000 }); S.keepScroll = true; S.render(); return true; }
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
  return false;
}
