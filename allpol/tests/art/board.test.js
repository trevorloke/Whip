// The Big Board (art/board.js): every piece renders from fixtures, is labelled, carries a text or table equivalent,
// names parties in full (never a letter code), and never sets a value inside a party-coloured mark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';

const CODES = /(?:^|[\s>(,;:])(?:LIB|Lib|PC|NDP|SC|OTH|Ind)(?=[\s<),.;:]|$)/;
/** The visible text of an HTML string: tags and the visually hidden tables removed, attributes ignored. */
const visible = (html) => html.replace(/<div class="sb-sr"><table>[^]*?<\/table><\/div>/g, ' ').replace(/<svg[^]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noCodes = (html, what) => assert.doesNotMatch(visible(html), CODES, `${what}: no letter codes in what is shown`);
/** No numeral inside an element painted in a party's colour (a mark is empty; the value sits beside it). */
const emptyMarks = (html, what) => {
  for (const m of html.matchAll(/<(span|i|a)\b[^>]*class="[^"]*\b(sb-seg|sb-sq|sb-race-fill)\b[^"]*"[^>]*>([^<]*)<\/\1>/g)) assert.equal(m[3].trim(), '', `${what}: ${m[2]} carries no text`);
};
const LEADERS = { PC: { id: 'npc_clark', name: 'Joe Clark', party: 'PC' }, LIB: { id: 'npc_trudeau', name: 'Pierre Trudeau', party: 'LIB' }, NDP: { id: 'npc_broadbent', name: 'Ed Broadbent', party: 'NDP' } };
const SIX = { PC: 120, LIB: 100, NDP: 40, SC: 6, REFORM: 12, OTH: 4 };

test('lowerThird, bigNumber and statTile: labelled, with the change as a triangle and a signed number', () => {
  const l = A.lowerThird({ kicker: 'Election night · 22 May', title: 'The polls are closing', onAir: true, party: 'PC' });
  assert.match(l, /aria-label="On air: Election night · 22 May: The polls are closing"/);
  assert.match(visible(l), /On air/);
  assert.doesNotMatch(visible(l), /LIVE|ONLINE/);
  const b = A.bigNumber({ value: 133, label: 'Yeas', delta: -3 });
  assert.match(b, /aria-label="Yeas: 133"/);
  assert.match(b, /▼<\/span> −3<span class="sb-sr"> down/);
  const t = A.statTile({ label: 'Bank Rate', value: 14, unit: '%', delta: 0.5, spark: [11, 11.5, 12, 14], step: true });
  assert.match(t, /aria-label="Bank Rate: 14.0%, up 0.5"/);
  assert.match(t, /<svg class="sb-spark"[^>]*aria-hidden="true"/);
  assert.match(t, /H[\d.]+V[\d.]+/, 'the Bank Rate is a staircase');
});

test('seatBoard: a six-party House, full names, faces, change, the bar with the majority notch set outside', () => {
  const html = A.seatBoard({ seats: SIX, prev: { PC: 136, LIB: 114, NDP: 26, SC: 6 }, leaders: LEADERS, vote: { PC: 35.9, LIB: 40.1, NDP: 17.9, SC: 4.6, REFORM: 1, OTH: 0.5 }, names: { REFORM: 'Reform' } });
  for (const t of ['Progressive Conservative', 'Liberal', 'New Democratic', 'Social Credit', 'Reform', 'Independent and other', '142 for a majority', '35.9% of the vote']) assert.ok(visible(html).includes(t), t);
  assert.equal((html.match(/class="sb-ptile /g) || []).length, 6);
  assert.match(html, /data-person="npc_clark"/, 'the leader\'s face');
  assert.match(html, /<b class="sb-num sb-ptile-n" data-count="120"/);
  assert.match(html, /▼<\/span> −16/);
  assert.match(html, /<div class="sb-sr"><table><caption>Seats in a House of 282/);
  assert.match(html, /<svg[^>]*aria-label="Progressive Conservative logo"/, 'the real logo');
  noCodes(html, 'seatBoard'); emptyMarks(html, 'seatBoard');
  const bar = A.seatStack(SIX, { total: 282, majority: 142 });
  assert.equal((bar.match(/class="ui-seg /g) || []).length, 6);
  assert.match(bar, /left:50\.35%/);
});

test('seatGrid: 282 squares east to west, each a link to its riding; uncalled seats are open', () => {
  const ridings = [];
  for (const [prov, n] of [['NL', 7], ['PE', 4], ['NS', 11], ['NB', 10], ['QC', 75], ['ON', 95], ['MB', 14], ['SK', 14], ['AB', 21], ['BC', 28], ['YT', 1], ['NT', 2]]) for (let i = 0; i < n; i++) ridings.push({ id: `${prov}${i}`, name: `${prov} riding ${i}`, prov, party: ['PC', 'LIB', 'NDP'][i % 3], called: prov !== 'BC' });
  const html = A.seatGrid({ regions: A.byRegion(ridings), href: (id) => `#results/0/${id}` });
  assert.equal((html.match(/<a class="sb-sq/g) || []).length, 282);
  assert.equal((html.match(/is-open/g) || []).length, 28);
  assert.match(html, /aria-label="254 of 282 ridings called, by region"/);
  assert.match(html, /href="#results\/0\/NL0"[^>]*aria-label="NL riding 0: Progressive Conservative"/);
  const order = [...html.matchAll(/<h4 class="sb-grid-h">([^<]+)/g)].map((m) => m[1].trim());
  assert.deepEqual(order, ['Atlantic', 'Quebec', 'Ontario', 'The Prairies', 'British Columbia', 'The North']);
  noCodes(html, 'seatGrid'); emptyMarks(html, 'seatGrid');
});

test('seatArc: a true hemicycle, filled from the left, with a dot per seat and colours by seat for a division', () => {
  const html = A.seatArc(SIX, { names: { REFORM: 'Reform' } });
  assert.equal((html.match(/<circle/g) || []).length, 282);
  const first = html.match(/<circle cx="([\d.]+)"[^>]*data-party="(\w+)"/);
  assert.equal(first[2], 'PC');
  assert.ok(+first[1] < 200, 'the first party fills from the left');
  const div = A.seatArc({ yea: 133, nay: 128, away: 21 }, { order: ['yea', 'nay', 'away'], names: { yea: 'Yeas', nay: 'Nays', away: 'Away' }, fills: { yea: '#3FA862', nay: '#E0444A', away: '#5A6380' } });
  assert.match(div, /Yeas <b>133<\/b>/);
  assert.equal((div.match(/style="fill:#3FA862"/g) || []).length, 133);
  noCodes(html, 'seatArc');
});

test('raceBar: scaled to the leader with the scale labelled, the rope drawn, faces riding, values beside the bar', () => {
  const html = A.raceBar({ rows: [{ who: LEADERS.PC, party: 'PC', value: 1036, pct: 42.1 }, { who: { id: 'x1', name: 'Brian Mulroney', party: 'PC' }, party: 'PC', value: 874, pct: 35.5, mine: true }, { label: 'Undecided', party: 'vacant', pct: 22.4 }], line: { at: 50, label: '50 per cent to win' }, caption: 'The first ballot' });
  assert.match(html, /Scale: 0 to 54%/);
  assert.match(html, /50 per cent to win/);
  assert.match(html, /data-person="npc_clark"/);
  assert.match(html, /<b>1036<\/b> <small>42.1%<\/small>/);
  assert.match(html, /class="sb-race-row is-mine"/);
  assert.match(html, /<caption>The first ballot<\/caption>/);
  noCodes(html, 'raceBar'); emptyMarks(html, 'raceBar');
});

test('ridingCard: every candidate with votes and share, the gain ribbon, the margin and the swing', () => {
  const ballot = [{ name: 'Ann Lee', party: 'NDP', votes: 15230, pct: 41.2 }, { name: 'Bob Roy', party: 'LIB', votes: 14011, pct: 37.9, incumbent: true }, { name: 'Cy Day', party: 'PC', votes: 7300, pct: 19.8 }, { name: 'Di Fox', party: 'SC', votes: 410, pct: 1.1 }];
  const html = A.ridingCard({ name: 'Oshawa', prov: 'ON', ballot, prev: { winner: 'LIB' }, swing: { NDP: 6.1, LIB: -4.2, PC: -1.9 } });
  for (const c of ballot) { assert.ok(html.includes(c.name), c.name); assert.ok(html.includes(c.votes.toLocaleString('en-CA')), `${c.name} votes`); assert.ok(html.includes(c.pct.toFixed(1)), `${c.name} share`); }
  assert.match(visible(html), /New Democratic gain from Liberal/);
  assert.match(visible(html), /Margin 3.3 points \(1,219 votes\)/);
  assert.match(visible(html), /Swing New Democratic \+6.1/);
  assert.match(html, /<table class="sb-ballot ui-ballot">/);
  noCodes(html, 'ridingCard');
  assert.match(visible(A.ridingCard({ name: 'X', ballot, prev: { winner: 'NDP' } })), /New Democratic hold/);
});

test('swingometer, declared, callStrip, flapBoard and stageStrip', () => {
  const s = A.swingometer({ a: 'PC', b: 'LIB', swing: -3.4 });
  assert.match(s, /aria-label="Swingometer: A swing of 3.4 points to the Liberal/);
  assert.match(s, /--a:27.2deg/);
  assert.doesNotMatch(s, /<text/);
  const d = A.declared({ party: 'LIB', words: 'Liberal majority government' });
  assert.match(d, /role="status"/); assert.match(visible(d), /Declared Liberal majority government/);
  const c = A.callStrip([{ name: 'Oshawa', prov: 'ON', party: 'NDP', from: 'LIB' }, { name: 'Calgary Centre', prov: 'AB', party: 'PC', from: 'PC' }]);
  assert.match(visible(c), /New Democratic gain from Liberal/); assert.match(visible(c), /Progressive Conservative hold/);
  assert.match(c, /--i:1/);
  const f = A.flapBoard({ cols: [{ key: 'to', label: 'Destination', width: 12 }, { key: 'at', label: 'Departs', width: 5 }], rows: [{ to: 'Washington', at: '09:40' }] });
  assert.match(f, /<span class="sb-flap-c" style="--w:12">WASHINGTON<\/span>/);
  const st = A.stageStrip({ left: { who: LEADERS.LIB, party: 'LIB', role: 'Leader of the Opposition' }, right: { who: LEADERS.PC, party: 'PC', role: 'Prime Minister' }, chair: { label: 'Mr. Speaker', role: 'The Speaker' }, noise: 70 });
  assert.match(st, /role="meter"[^>]*aria-valuenow="70"[^>]*aria-label="The noise in the House: Uproar"/);
  assert.equal((st.match(/role="meter"/g) || []).length, 1, 'one noise meter');
  const chair = st.slice(st.indexOf('sb-stage-chair'), st.indexOf('sb-stage-p--right'));
  assert.doesNotMatch(chair, /Conservative|Liberal|sb-stage-party/, 'the Speaker carries no party');
  noCodes(st, 'stageStrip');
  // the one noise meter as the dial that anim setHeckle swings, its zone in words beside it
  const sd = A.stageStrip({ left: { who: LEADERS.LIB, party: 'LIB' }, right: { who: LEADERS.PC, party: 'PC' }, chair: { label: 'The Speaker' }, noise: 85, dial: true });
  assert.equal((sd.match(/ap-meter--dial/g) || []).length, 1, 'one dial');
  assert.match(sd, /data-noise="85"/);
  assert.match(sd, /class="sb-noise-z">Order!</);
});

test('a party founded in play takes its mark from its own variable', () => {
  A.registerParty('REFORM', { name: 'Reform', colour: '#2E8B57' });
  const html = A.seatStack({ PC: 140, REFORM: 20 }, { total: 282, majority: 142 });
  assert.match(html, /--m:var\(--party-REFORM-mark, #2E8B57\)/i);
});

test('provinceBars: twelve provinces east to west, counts beside empty marks, full names, a table', () => {
  const provs = Object.fromEntries(A.PROVINCES.map(([c], i) => [c, { seats: { PC: i + 1, LIB: 2, NDP: i % 3 }, vote: { PC: 40, LIB: 35, NDP: 20 } }]));
  const h = A.provinceBars({ provs, home: 'ON' });
  assert.equal((h.match(/class="sb-pb[ "]/g) || []).length, 12);
  assert.ok(h.indexOf('Newfoundland') < h.indexOf('British Columbia'));
  assert.match(h, /Ontario <small>\(yours\)<\/small>/);
  assert.match(h, /Vote: Conservative 40% · Liberal 35% · New Democrat 20%/);
  for (const m of h.matchAll(/<i class="sb-pb-seg"[^>]*>([^<]*)<\/i>/g)) assert.equal(m[1], '');
  assert.doesNotMatch(visible(h), CODES);
  assert.match(h, /<div class="sb-sr"><table><caption>Seats by province/);
});

test('ridingCard while counting: the leader is leading, nobody is elected', () => {
  const ballot = [{ name: 'A Person', party: 'PC', votes: 900, pct: 50 }, { name: 'B Person', party: 'LIB', votes: 800, pct: 44 }];
  const h = A.ridingCard({ name: 'Somewhere', prov: 'ON', ballot, final: false, counted: '30 of 120 polls reporting' });
  assert.doesNotMatch(h, /sb-elected/);
  assert.match(h, /Progressive Conservative leading/);
  assert.match(A.ridingCard({ name: 'Somewhere', prov: 'ON', ballot }), /sb-elected/);
});

test('raceBar carries its rope through every track, named on the scale; provinceMap takes pins without text', () => {
  const rb = A.raceBar({ rows: [{ label: 'A', party: 'LIB', pct: 40 }, { label: 'B', party: 'LIB', pct: 35 }], scaleTo: 'leader', line: { at: 50, label: '50% wins' } });
  assert.match(rb, /class="sb-race has-rope"[^>]*style="--rope-at:\d+(\.\d)?%"/);
  assert.match(rb, /<b class="sb-rope-key">50% wins<\/b>/);
  const m = A.provinceMap({ provinces: {} }, { labels: false, pins: [{ prov: 'ON', color: '#5B8BE6', label: 'Toronto' }, { prov: 'ON', color: '#E0444A', label: 'Ottawa' }, { prov: 'BC', color: '#EF8B1D', label: 'Vancouver' }] });
  assert.equal((m.match(/<g transform="translate\(/g) || []).length, 3, 'three pins');
  assert.doesNotMatch(m.slice(m.indexOf('ap-pins')), /<text/, 'no lettering on the pins');
});
