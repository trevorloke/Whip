// The institutions' boards (owner feedback 7 Dec): the Bank of Canada, the Supreme Court, Uplands, Rideau Hall, the
// Privy Council Office and Treasury Board, Elections Canada, the Auditor General, the National Press Club, the
// Canadian Labour Congress, the Business Council and the Government Conference Centre. The engine keeps each room's
// record and says what a position can do there (engine/institutions.js); this file turns a room into threads for the
// forum, draws the small graphics of each reference post, and draws the panels where the player acts: the things to
// do on a board, a trip being played, visitors to meet.
import { S, st, g, who, extra, esc, art, weekOfLabel } from '../core.js';
import { INST_BY_ID, freeHours } from '../bridge.js';
import { tripPicture } from '../kit/liveslots.js';
import { econStrip } from '../kit/econ.js';

const hoursFree = (s) => Math.max(0, Math.round(freeHours(s) * 10) / 10);

const COL = { PC: '#1c3f94', LIB: '#d71920', NDP: '#f37021', SC: '#0b7a3e', PQ: '#3d8fd1', OTH: '#8a8f99' };
const cache = { key: null, views: {} };
/** One room's view, read once per render of the game. */
export function room(id) {
  const s = st();
  const key = `${S.version}|${s.week}|${s.phase}`;
  if (cache.key !== key) { cache.key = key; cache.views = {}; }
  return (cache.views[id] ||= g().institution(id));
}
// an office (the Registrar, the Bank, Government House) is not someone to ring; a named person may be
const OFFICE = /Office|Canada|Club|Congress|Council|House|desk|Secretariat|Reporter|Clerk|Secretary|Statistics/;
const author = (by) => (by?.id ? who(by.id) || extra(`fic_${by.id}`, 'A member', '') : by ? extra(OFFICE.test(by.name) ? `fic_office_${by.key}` : `fic_${by.key}`, by.name, by.role) : null);

/** A room as forum threads. P is the board module's post maker (kind, author, week, day, time, body, extra). */
export function instThreads(id, P) {
  const v = room(id);
  if (!v) return [];
  const s = st();
  const mine = (s.player.office?.work || []).filter((x) => x.board === id && x.narration);
  return v.threads.map((t) => {
    const posts = t.posts.map((p, i) => P(p.kind || 'post', author(p.by), p.week || t.week, p.day ?? 1, p.time || '10:00', p.paras, { id: `${t.id}-${i}`, ...(p.kind === 'release' ? { releaseFrom: p.from || p.by?.name } : {}), ...(p.fig ? { figure: figure(p.fig) } : {}) }));
    // what the player did in this room that week is on the thread too, as the turn report tells it
    const wk = /-w\d+$/.test(t.id) ? t.week : null;
    if (wk != null) for (const w of mine.filter((x) => x.week === wk)) posts.push(P('gm', null, wk, 5, '18:00', [String(w.narration)], { id: `${t.id}-me-${w.id}`, label: 'Your part in it', title: w.label }));
    return { id: t.id, title: t.title, starter: author(t.by), week: t.week, sticky: !!t.sticky, locked: !!t.locked, tags: t.tags || [], stage: t.stage, posts, order: t.sticky ? 9 : 0, inst: id, trip: t.trip || null, arrivals: t.arrivals || null };
  });
}

// ------------------------------------------------------------------------------------------------ the graphics
const n1 = (x) => (Math.round(x * 10) / 10).toString();
function spark(vals, { w = 150, h = 44 } = {}) {
  const v = vals.filter((x) => Number.isFinite(x));
  if (v.length < 3) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * (w - 8) + 4).toFixed(1)},${(h - 6 - ((y - lo) / span) * (h - 12)).toFixed(1)}`);
  const [lx, ly] = pts[pts.length - 1].split(',');
  return `<svg class="ui-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="From ${n1(v[0])} to ${n1(v[v.length - 1])}; low ${n1(lo)}, high ${n1(hi)}"><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" points="${pts.join(' ')}"/><circle cx="${lx}" cy="${ly}" r="3.2" fill="currentColor"/></svg>`;
}
const tile = (label, value, sub = '', graphic = '') => `<div class="ui-inst-tile"><span class="ui-inst-tile-k">${esc(label)}</span><b>${esc(value)}</b>${graphic}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const seatBar = (seats, total, majority) => `<div class="ui-inst-seats" role="img" aria-label="${esc(seats.map((x) => `${x.party} ${x.seats}`).join(', '))}; ${majority} for a majority"><div class="ui-inst-seatbar">${seats.map((x) => `<i style="width:${((100 * x.seats) / Math.max(1, total)).toFixed(2)}%;background:${COL[x.party] || COL.OTH}" title="${esc(x.party)} ${x.seats}"></i>`).join('')}<u style="left:${((100 * majority) / Math.max(1, total)).toFixed(2)}%"></u></div><p>${seats.map((x) => `<span><i style="background:${COL[x.party] || COL.OTH}"></i>${esc(x.party)} ${x.seats}</span>`).join('')}<span class="ui-inst-maj">${majority} for a majority</span></p></div>`;
const bar = (frac, cls = '') => `<span class="ui-inst-bar ${cls}"><i style="width:${Math.max(2, Math.min(100, frac * 100)).toFixed(0)}%"></i></span>`;
const table = (cap, head, rows, cls = '') => `<figure class="ui-ref ui-inst-fig ${cls}"><figcaption>${esc(cap)}</figcaption><div class="ui-ref-scroll"><table class="ui-table ui-ref-table"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></figure>`;
const money = (n) => `$${Math.round(n).toLocaleString('en-CA')}`;

export function figure(f) {
  if (!f) return '';
  if (f.kind === 'bank') {
    const H = f.hist || [];
    return `<figure class="ui-ref ui-inst-fig"><figcaption>The Bank's figures, Thursday by Thursday (${H.length} weeks). The line is the trend; the Bank Rate moves in steps.</figcaption><div class="ui-inst-tiles">
    </div>${econStrip(f.now, H)}<div class="ui-inst-tiles">
      ${tile('Prime', `${f.now.prime}%`, 'what the banks charge their best customers')}
      ${tile('A $50,000 mortgage', `${money(f.now.payment)} a month`, 'over 25 years, at a point above prime')}
      ${tile('New York', `${f.now.us}%`, 'short-term rates in the United States')}
    </div></figure>`;
  }
  if (f.kind === 'court') {
    const seats = [...f.bench.map((j) => `<li class="ui-bench-seat${j.cj ? ' is-cj' : ''}"><b>${esc(j.title)}</b><span>${esc(j.seat)} · since ${j.since} · ${j.age}</span><span class="ui-bench-lean" title="${esc(j.leanWord)}"><i style="left:${(50 - j.lean * 45).toFixed(0)}%"></i></span><small>${esc(j.leanWord)}; retires by ${j.retires}</small></li>`), ...f.vacancies.map((v) => `<li class="ui-bench-seat is-vacant"><b>Vacant</b><span>${esc(v.seat)}</span><small>was ${esc(v.from)}</small></li>`)].join('');
    const docket = f.docket.length ? table('The docket: the questions the live files have raised.', ['Question', 'Brought by', 'Where it stands'], f.docket.map((d) => `<tr><th scope="row">${esc(d.title.replace(/^./, (m) => m.toUpperCase()))}</th><td>${esc(d.by.replace(/,$/, ''))}</td><td>${esc(d.when)}</td></tr>`)) : '';
    return `<figure class="ui-ref ui-inst-fig"><figcaption>The bench. The marker shows how each judge has read the division of powers: left for Ottawa, right for the provinces.</figcaption><ul class="ui-bench">${seats}</ul><p class="ui-bench-key"><span>← for Ottawa</span><span>for the provinces →</span></p></figure>${docket}`;
  }
  if (f.kind === 'airport') {
    const rows = f.rows.map((r) => `<tr class="is-${esc(r.status.toLowerCase())}"><td>${esc(r.when)}</td><td>${esc(r.flight)}</td><th scope="row">${esc(r.dest.toUpperCase())}</th><td>${esc(r.event)}</td><td>${r.hours} h</td><td><b>${esc(r.status)}</b></td></tr>`).join('');
    const arr = f.arrivals.map((a) => `<tr><td>This week</td><th scope="row">${esc(a.from.toUpperCase())}</th><td>${esc(a.who.replace(/^./, (m) => m.toUpperCase()))}</td><td>${esc(a.head)}</td><td><b>${a.meet ? 'Receiving' : 'Closed'}</b></td></tr>`).join('');
    return `<figure class="ui-ref ui-inst-fig"><figcaption>Departures open to your position: this week's are boarding; the rest are on the calendar. Hours are the whole trip, door to door, out of your week of 112.</figcaption><div class="ui-ref-scroll"><table class="ui-flap"><caption>Departures · Départs</caption><thead><tr><th scope="col">When</th><th scope="col">Flight</th><th scope="col">To</th><th scope="col">For</th><th scope="col">Hours</th><th scope="col">Status</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No departures for you this week.</td></tr>'}</tbody></table></div><div class="ui-ref-scroll"><table class="ui-flap"><caption>Arrivals · Arrivées</caption><thead><tr><th scope="col">When</th><th scope="col">From</th><th scope="col">Who</th><th scope="col">Led by</th><th scope="col">Program</th></tr></thead><tbody>${arr}</tbody></table></div></figure>`;
  }
  if (f.kind === 'rideau') return `<figure class="ui-ref ui-inst-fig"><figcaption>The House as the Governor General counts it, and what is ahead at Rideau Hall.</figcaption>${seatBar(f.seats, f.total, f.majority)}${f.next.length ? `<ul class="ui-inst-cal">${f.next.map((x) => `<li><time>${esc(x.when)}</time><span>${esc(x.what)}</span></li>`).join('')}</ul>` : ''}</figure>`;
  if (f.kind === 'pco') return `${table('The ministry, as it stands.', ['Portfolio', 'Minister'], f.ministry.map((m) => `<tr><th scope="row">${esc(m.title)}</th><td>${esc(m.name)}</td></tr>`))}<figure class="ui-ref ui-inst-fig"><figcaption>The Board's ceiling on spending against the rise in prices.</figcaption><div class="ui-inst-tiles">${tile('Ceiling on new spending', `${f.ceiling}%`, 'what departments may plan for', bar(f.ceiling / 14))}${tile('Prices', `${f.cpi}%`, 'what everything costs more than last year', bar(f.cpi / 14, 'is-hot'))}</div></figure>`;
  if (f.kind === 'elections') {
    const tiers = [Math.min(f.electors, 15000), Math.max(0, Math.min(f.electors, 25000) - 15000) * 0.5, Math.max(0, f.electors - 25000) * 0.25];
    return `<figure class="ui-ref ui-inst-fig"><figcaption>The seats, and what a candidate may spend${f.riding ? ` in ${esc(f.riding)}` : ' in a riding of 45,000 electors'}.</figcaption>${seatBar(f.seats, f.total, f.majority)}<div class="ui-inst-tiles">${tile('Spending limit', money(f.limit), `${f.electors.toLocaleString('en-CA')} electors`)}${tile('First 15,000 electors', money(tiers[0]), '$1 each', bar(tiers[0] / f.limit))}${tile('Next 10,000', money(tiers[1]), '50 cents each', bar(tiers[1] / f.limit))}${tile('The rest', money(tiers[2]), '25 cents each', bar(tiers[2] / f.limit))}</div>${f.byes.length ? `<ul class="ui-inst-cal">${f.byes.map((b) => `<li><time>${esc(b.when || 'No writ yet')}</time><span>By-election: ${esc(b.riding)}</span></li>`).join('')}</ul>` : ''}</figure>`;
  }
  if (f.kind === 'auditor') { const top = Math.max(1, ...f.rows.map((r) => r.amount)); return table(`What the Auditor General has found: ${money(f.total)} in question.`, ['Subject', 'Department', 'In question', 'From', 'Status'], f.rows.map((r) => `<tr><th scope="row">${esc(r.what.replace(/^./, (m) => m.toUpperCase()))}</th><td>${esc(r.dept)}</td><td>${bar(r.amount / top, 'is-hot')}<small>${money(r.amount)}</small></td><td>${esc(r.from.replace(/^the /, ''))}</td><td><span class="ui-chip">${esc(r.status)}</span></td></tr>`)); }
  if (f.kind === 'pressclub') { const top = Math.max(1, ...f.watch.map((x) => x.v)); return `${table('Who the Gallery is watching: how well known each is to the press.', ['Member', 'Party', 'Known to the Gallery'], f.watch.map((x) => `<tr><th scope="row">${esc(x.name)}</th><td>${esc(x.party || '')}</td><td>${bar(x.v / top)}<small>${x.v}</small></td></tr>`))}<figure class="ui-ref ui-inst-fig"><div class="ui-inst-tiles">${tile(f.media ? 'Your standing in the Gallery' : 'Your standing with the press', `${f.mine} / 100`, '', bar(f.mine / 100))}</div></figure>`; }
  if (f.kind === 'clc') return `<figure class="ui-ref ui-inst-fig"><figcaption>What a pay packet is up against.</figcaption><div class="ui-inst-tiles">${tile('Prices', `${f.now.cpi}%`, 'rise over a year', bar(f.now.cpi / 14, 'is-hot'))}${tile('Settlements', `${f.now.settle}%`, 'average wage increase bargained', bar(f.now.settle / 14))}${tile('Out of work', `${f.now.u}%`, 'of the labour force', spark(f.hist.map((x) => x.u)))}${tile('Lost to disputes', f.now.days.toLocaleString('en-CA'), 'person-days this quarter')}</div></figure>`;
  if (f.kind === 'bcni') return `<figure class="ui-ref ui-inst-fig"><figcaption>The numbers on a chief executive's desk.</figcaption><div class="ui-inst-tiles">${tile('Bank Rate', `${f.now.bank}%`)}${tile('Prime', `${f.now.prime}%`, 'what a good customer pays')}${tile('The dollar', `${f.now.cad}¢ U.S.`)}${tile('Prices', `${f.now.cpi}%`, 'rise over a year')}${tile('Business confidence', `${f.now.conf} / 100`, '50 is neither hopeful nor afraid', bar(f.now.conf / 100))}</div></figure>`;
  if (f.kind === 'fmc') return `${table('The premiers, and how much friction each has with Ottawa (blue is calm, red is a quarrel).', ['Province', 'Premier', 'Party', 'Friction with Ottawa'], f.premiers.map((p) => `<tr><th scope="row">${esc(p.prov)}</th><td>${esc(p.name)}</td><td>${esc(p.party || '')}</td><td><span class="ui-ref-temp" style="--t:${p.temp}"></span><small>${p.temp}</small></td></tr>`))}${f.next ? `<ul class="ui-inst-cal"><li><time>${esc(f.next.when)}</time><span>First Ministers' Conference: ${esc(f.next.subject)}</span></li></ul>` : ''}`;
  return '';
}

// ------------------------------------------------------------------------------------------------ the panels
const hrs = (n) => `<span class="ui-chip">${n} h</span>`;
function told(id) {
  const s = st();
  const mine = (s.player.office?.work || []).filter((x) => x.board === id && x.week === s.week && x.narration);
  const BAND = { strong: [0.9, 'went very well'], fine: [0.6, 'went well enough'], poor: [0.25, 'went badly'] };
  return mine.length ? `<div class="ui-inst-told pr-told g-stock stock--bond"><h4>What you have done here this week</h4>${mine.map((w) => { const bd = BAND[w.band] || (w.band ? BAND.poor : null); return `<div class="ui-req pr-told-note"><b>${esc(w.label)}</b><p>${esc(w.narration)}</p>${bd ? art.meter(bd[0], { kind: 'bar', label: 'How it went', valueText: bd[1] }) : ''}</div>`; }).join('')}<p class="ui-help">It is in the turn report too.</p></div>` : '';
}
/** What this position can do on a board this week: every act with its hours, what it will do, and its buttons. */
export function actionsPanel(id) {
  const v = room(id);
  const B = INST_BY_ID[id];
  if (!v || !B) return '';
  if (id === 'airport') return airportPanel(v);
  const left = hoursFree(st());
  const tileOf = (a) => {
    const off = a.why ? ' disabled' : '';
    const btn = (o) => `<div class="ui-inst-opt"><button type="button" class="ui-btn ui-btn--small${o ? '' : ' ui-btn--ink'}" data-action="inst-act" data-board="${esc(id)}" data-id="${esc(a.id)}"${o ? ` data-arg="${esc(o.id)}"` : ''}${off}>${esc(o ? o.label : 'Do it')}</button>${o?.note ? `<small>${esc(o.note)}</small>` : ''}</div>`;
    return `<li class="ui-inst-act pr-acttile${a.why ? ' is-off' : ''}"><div class="ui-inst-act-h"><b>${esc(a.label)}</b><span class="pr-cost">${a.hours} h${a.cost ? ` · ${money(a.cost)}` : ''}</span></div><p>${esc(a.note)}</p>${a.why ? `<p class="ui-lockline">${art.icon('lock', { size: 14 })} ${esc(a.why)}</p>` : ''}<div class="ui-inst-opts">${a.opts?.length ? a.opts.map(btn).join('') : btn(null)}</div></li>`;
  };
  // the acts already spent this week fold away under one line, so the tiles left are the choices still open
  const spent = v.actions.filter((a) => a.why === 'Done this week.');
  const items = v.actions.filter((a) => a.why !== 'Done this week.').map(tileOf).join('');
  const done = spent.length ? `<details class="pr-spent"><summary>Done this turn: ${spent.map((a) => esc(a.label)).join('; ')}</summary><ul class="ui-inst-acts">${spent.map(tileOf).join('')}</ul></details>` : '';
  return `<aside class="ui-panel ui-inst" data-inst="${esc(id)}"><h3>${art.icon(B.icon, { size: 20 })} What you can do here this week</h3><p class="ui-help">${esc(B.name)}, ${esc(B.where)}. Each of these takes hours out of your week (you have <b>${left}</b> free) and is told in the turn report with what it moved. Nothing here is done for you.</p><ul class="ui-inst-acts pr-acttiles">${items || (spent.length ? '' : '<li class="ui-dim">Nothing for your position here this week. Read on.</li>')}</ul>${done}${told(id)}</aside>`;
}
function airportPanel(v) {
  const left = hoursFree(st());
  const open = v.trips.filter((t) => t.status !== 'coming');
  const rows = open.map((t) => `<li class="ui-inst-act"><div class="ui-inst-act-h"><b>${esc(t.event)}</b> ${hrs(t.hours)}${t.cost ? ` <span class="ui-chip">${money(t.cost)}</span>` : ''}</div><p>${t.fly} hours flying there and back, ${t.ground} on the ground in ${esc(t.place)}. ${t.status === 'boarded' ? 'You are on this trip.' : t.status === 'closed' ? 'You are away on another trip this week.' : ''}</p><div class="ui-inst-opts"><a class="ui-btn ui-btn--small${t.status === 'open' ? ' ui-btn--gold' : ''}" href="#thread/yow-t-${esc(t.id)}-${t.week}">${t.status === 'boarded' ? 'Go on with the trip ›' : 'See the trip ›'}</a></div></li>`).join('');
  const coming = v.trips.filter((t) => t.status === 'coming').slice(0, 6).map((t) => `<li><time>${esc(weekOfLabel(t.week))}</time><span>${esc(t.event)} (${t.hours} h)</span></li>`).join('');
  return `<aside class="ui-panel ui-inst" data-inst="airport"><h3>${art.icon('globe', { size: 20 })} Departures open to you this week</h3><p class="ui-help">The game books no trip for you. A trip takes its whole time, flying and on the ground, out of your week (you have <b>${left}</b> hours free), one trip a week. You play it in two choices; what comes of it is in the turn report.</p><ul class="ui-inst-acts">${rows || '<li class="ui-dim">Nothing leaves for your position this week.</li>'}</ul>${coming ? `<h4>In the coming weeks</h4><ul class="ui-inst-cal">${coming}</ul>` : ''}${told('airport')}</aside>`;
}
/** A trip's own thread: board it, then make the two choices. */
export function tripPanel(t) {
  const v = room('airport');
  const trip = v.trips.find((x) => x.key === t.trip);
  if (!trip) return '';
  const on = v.trip && v.trip.key === t.trip ? v.trip : null;
  const why = !on && (v.went ? 'You have already been abroad this week.' : hoursFree(st()) < trip.hours ? `Needs ${trip.hours} free hours; you have ${hoursFree(st())}.` : st().phase !== 'open' ? 'The week is over.' : null);
  if (!on) return `<aside class="ui-panel ui-inst ui-trip pr-pass g-stock stock--bond" data-trip="${esc(trip.key)}">${passStrip(trip)}<h3>${art.icon('globe', { size: 20 })} ${esc(trip.event)}</h3>${postcard(trip.place)}<p><b>${trip.hours} hours</b> of your week: ${trip.fly} flying there and back, ${trip.ground} on the ground in ${esc(trip.place)}.${trip.cost ? ` Your own share: ${money(trip.cost)}.` : ''} You will make two choices there. What you choose and how it goes comes home with you: your standing, the press, the people you travelled with, where the country stands on ${esc(trip.topic?.say || 'the file')}.</p>${why ? `<p class="ui-lockline">${art.icon('lock', { size: 14 })} ${esc(why)}</p>` : ''}<div class="ui-inst-opts"><button type="button" class="ui-btn ui-btn--gold" data-action="trip-go" data-key="${esc(trip.key)}"${why ? ' disabled' : ''}>Go: ${esc(trip.flight)} from Uplands (${trip.hours} h)</button></div></aside>`;
  const parts = on.parts.map((p) => `<p>${esc(p)}</p>`).join('');
  if (on.done) return `<aside class="ui-panel ui-inst ui-trip pr-pass g-stock stock--bond is-done" data-trip="${esc(trip.key)}">${passStrip(trip)}<h3>${art.icon('globe', { size: 20 })} Back from ${esc(on.place)}</h3>${postcard(trip.place)}${told('airport') || parts}</aside>`;
  return `<aside class="ui-panel ui-inst ui-trip pr-pass g-stock stock--bond is-on" data-trip="${esc(trip.key)}">${passStrip(trip)}<h3>${art.icon('globe', { size: 20 })} ${esc(on.place)}: choice ${on.step.n} of ${on.step.of}</h3>${postcard(trip.place)}${parts}<p class="ui-trip-q"><b>${esc(on.step.q)}</b></p><div class="ui-inst-opts ui-inst-opts--stack">${on.step.opts.map((o) => `<div class="ui-inst-opt"><button type="button" class="ui-btn ui-btn--gold" data-action="trip-pick" data-opt="${esc(o.id)}">${esc(o.label)}</button><small>${esc(o.note)}</small></div>`).join('')}</div></aside>`;
}
/** The arrivals thread: the visitors a position may meet. */
export function arrivalsPanel(t) {
  const list = t.arrivals || [];
  if (!list.length) return '';
  return `<aside class="ui-panel ui-inst" data-inst="arrivals"><h3>${art.icon('handshake', { size: 20 })} Visitors you can see this week</h3><p class="ui-help">Two hours each, out of your week (you have <b>${hoursFree(st())}</b> free). What you learn and who remembers you is told in the turn report.</p><ul class="ui-inst-acts">${list.map((a) => `<li class="ui-inst-act${a.why ? ' is-off' : ''}"><div class="ui-inst-act-h"><b>${esc(a.head)}</b> ${hrs(2)}</div><p>With ${esc(a.who)}, from ${esc(a.from)}. They are here to talk about ${esc(a.ask)}.</p>${a.why ? `<p class="ui-lockline">${art.icon('lock', { size: 14 })} ${esc(a.why)}</p>` : ''}<div class="ui-inst-opts"><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="inst-meet" data-id="${esc(a.id)}"${a.why ? ' disabled' : ''}>Meet them</button></div></li>`).join('')}</ul>${told('airport')}</aside>`;
}

/** The boarding pass's strip: from, to, flight and hours, in type (the pass is a stock; the words are HTML). */
function passStrip(trip) {
  return `<div class="pr-pass-strip"><span class="pr-pass-k">Boarding pass</span><dl><div><dt>From</dt><dd>Ottawa (Uplands)</dd></div><div><dt>To</dt><dd>${esc(trip.place)}</dd></div>${trip.flight ? `<div><dt>Flight</dt><dd>${esc(trip.flight)}</dd></div>` : ''}<div><dt>Hours</dt><dd>${trip.hours}</dd></div></dl></div>`;
}
/** The boarding pass's postcard of the destination: a photograph when one is held, else nothing (no lettering on it). */
function postcard(place) {
  const p = tripPicture(place);
  return art.plate(p.id, { ratio: '3:2', className: 'pl-postcard', sizes: '360px' });
}
