// Where photographs may ship, emblems, map, the Westminster chamber, the division animation, news nameplates and
// the size budgets (ARCH §13.3; realism plan, section 10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import * as A from '../../art/index.js';
import * as F from '../../art/fixtures.js';
import { PICTURES_MAX } from '../../tools/art/import.mjs';

const root = new URL('../../', import.meta.url);
const P = (rel) => new URL(rel, root);

// ---------------------------------------------------------------- photographs
test('photographs ship only in the picture, portrait and people libraries; nobody real has a print by default', () => {
  assert.ok(!existsSync(P('art/portrait-index.js')), 'art/portrait-index.js is gone');
  // the image files that ship: the four parties' real logos (owner: "use real logos"), the material tiles
  // (assets/tex/), and the three libraries the direction "On the Record" keeps its photographs in: places and
  // newspaper pictures (assets/gen/), file prints of invented people (assets/portraits/) and the genuine archive
  // prints of real people (assets/people/, built and off). No raster file ships anywhere else under assets/.
  const walk = (url, out = []) => { for (const e of readdirSync(url, { withFileTypes: true })) { if (e.isDirectory()) { if (!['logos', 'tex', 'gen', 'portraits', 'people'].includes(e.name)) walk(new URL(e.name + '/', url), out); } else out.push(e.name); } return out; };
  assert.ok(!walk(P('assets/')).some((f) => /\.(jpe?g|png|webp|gif|avif)$/i.test(f)), 'no raster images in assets/ outside logos/, tex/, gen/, portraits/ and people/');
  assert.deepEqual(readdirSync(P('assets/logos/')).sort(), ['lib.png', 'ndp.png', 'pc.png', 'sc.png']);
  for (const who of [F.CAST.clark, F.CAST.trudeau, { id: 'fic_somebody', name: 'Somebody', party: 'LIB' }]) {
    for (const mode of ['photo', 'caricature', undefined]) {
      const html = A.face(who, { mode, size: 'lg', credit: true, print: true });
      // an <img> is allowed only in a print; both libraries ship switched off, so by default nobody carries one,
      // and nobody is drawn: at this size a person is the name object
      assert.ok(!html.includes('<img'), `${who.id} ${mode}: no print by default`);
      assert.ok(!html.includes('ap-credit'), 'no photo-credit button');
      assert.ok(!html.includes('<svg'), `${who.id} ${mode}: nobody is drawn`);
      assert.match(html, /class="ap-seat-name">/);
    }
  }
  assert.equal(A.hasPhoto('npc_joe_clark'), false);
  assert.equal(A.portraitCredit('npc_joe_clark'), null);
  assert.equal(A.portraitCount(), 0);
  // the credits name the party logos; photographs, once there are any, are credited there too
  const credits = readFileSync(P('assets/CREDITS.md'), 'utf8');
  assert.match(credits, /party logos/i);
});

// ---------------------------------------------------------------- emblems
test('five parties × four variants, with the party name as text and the token colour', () => {
  const tokens = { PC: '#1f4aa0', LIB: '#cf2a2f', NDP: '#ef8b1d', SC: '#26753f', OTH: '#5d6675' };
  assert.deepEqual(A.PARTY_COLORS, tokens);
  const css = readFileSync(P('art/art.css'), 'utf8');
  for (const [p, c] of Object.entries(tokens)) {
    assert.ok(css.toLowerCase().includes(c), `art.css carries ${c}`);
    for (const variant of ['badge', 'rosette', 'flat', 'mono']) {
      const svg = A.emblem(p, { variant });
      assert.match(svg, new RegExp(`data-party="${p}"`));
      // a member of no party wears no drawn badge: a plain cloth tab in the independent grey, named in its label
      if (variant === 'badge' && p === 'OTH') { assert.match(svg, /^<span class="ap-emblem ap-emblem--plain"[^>]*role="img" aria-label="[^"]+"/); assert.doesNotMatch(svg, /<svg/); continue; }
      assert.match(svg, /<title>[^<]+<\/title>/);
      // the real logo sits on a plain white square with an ink keyline (style bible 8); every drawn emblem uses the token
      if (variant !== 'mono' && !(variant === 'badge' && p !== 'OTH')) assert.ok(svg.toLowerCase().includes(c), `${p} ${variant} uses ${c}`);
      if (variant === 'badge' && p !== 'OTH') assert.match(svg, /fill="#FFFFFF" stroke="#1B1A17" stroke-width="1"/, `${p} logo on a white square with a keyline`);
      // the four 1979 parties' default badge is their real logo (an image file); every other emblem names the party in text
      if (variant === 'badge' && p !== 'OTH') { assert.match(svg, /<image href="[^"]*assets\/logos\/\w+\.png"/, `${p} badge is the real logo`); assert.ok(existsSync(new URL(svg.match(/<image href="([^"]+)"/)[1])), `${p} logo file ships`); }
      else if (variant === 'flat') assert.match(svg, /<text[\s>]/, `${p} ${variant} names the party in text`);
      // the rosette carries no letters (they would render under 12px); its name is in the title and set beside it
      else if (variant === 'rosette') assert.doesNotMatch(svg, /<text[\s>]/, `${p} rosette has no lettering`);
      else {
        // the drawn disc carries the name round its rim only where the lettering reaches 12px; smaller, the name is in the title and the label
        assert.match(A.emblem(p, { variant, logo: false, size: 200 }), /<text[\s>]/, `${p} ${variant} names the party in text at 200px`);
        assert.doesNotMatch(A.emblem(p, { variant, logo: false, size: 40 }), /<text[\s>]/, `${p} ${variant} sets no lettering under 12px`);
      }
    }
  }
});

// ---------------------------------------------------------------- map
test('the map: 12 provinces and territories, NWT as one shape, labels and a matching table', () => {
  const svg = A.provinceMap(F.MAPVIEW, { labels: true });
  const provs = [...svg.matchAll(/data-prov="([A-Z]{2})"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(provs)].sort(), [...A.PROVINCE_CODES].sort());
  assert.equal(A.PROVINCE_CODES.length, 12);
  assert.ok(!/data-prov="NU"/.test(svg), 'no Nunavut in 1979');
  for (const code of A.PROVINCE_CODES) assert.match(svg, new RegExp(`>${code}<|>[^<]*${code}[^<]*<`), `label ${code}`);
  const table = A.provinceTable(F.MAPVIEW);
  const total = { PC: 0, LIB: 0, NDP: 0, SC: 0 };
  for (const v of Object.values(F.MAPVIEW.provinces)) for (const [k, s] of Object.entries(v.seats)) total[k] += s;
  assert.deepEqual(total, { PC: 136, LIB: 114, NDP: 26, SC: 6 });
  for (const code of A.PROVINCE_CODES) {
    const row = table.match(new RegExp(`<tr data-prov="${code}"[^>]*>(.*?)</tr>`));
    assert.ok(row, `table row ${code}`);
    const cells = [...row[1].matchAll(/<td>(\d+)<\/td>/g)].map((m) => Number(m[1]));
    const seats = F.MAPVIEW.provinces[code].seats;
    assert.equal(cells.at(-1), Object.values(seats).reduce((a, b) => a + b, 0), `${code} total`);
    assert.equal(cells[0], seats.PC || 0, `${code} PC`);
  }
  assert.match(table, /<tfoot><tr><th scope="row">Canada<\/th><td>136<\/td><td>114<\/td><td>26<\/td><td>6<\/td><td>0<\/td><td>282<\/td>/);
});

// ---------------------------------------------------------------- chamber
test('the chamber: 282 seats including the Speaker; the government on the Speaker\'s right', () => {
  const view = F.chamberFixture();
  const svg = A.chamber(view);
  const seats = [...svg.matchAll(/<g class="ap-seat[^"]*" data-mp="[^"]*" data-party="([A-Z]*)" data-side="(\w+)"[^>]*transform="translate\(([\d.]+) ([\d.]+)\)/g)];
  assert.equal(seats.length, 282);
  assert.equal(seats.filter((m) => m[2] === 'speaker').length, 1);
  const by = (side) => seats.filter((m) => m[2] === side);
  assert.equal(by('government').length, 136);
  assert.equal(by('opposition').length, 145);
  // landscape (default): the Speaker at the left, so his right hand is the bottom of the picture
  const [, , W, H] = svg.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  assert.ok(W > H);
  const spk = by('speaker')[0];
  assert.ok(Number(spk[3]) < W * 0.2, 'the Speaker sits at the head of the room');
  assert.ok(by('government').every((m) => Number(m[4]) > H / 2));
  assert.ok(by('opposition').every((m) => Number(m[4]) < H / 2));
  // portrait: the Speaker at the top, his right is screen left (seen from above, he faces down the room)
  const ps = A.chamber(view, { orientation: 'portrait' });
  const pseats = [...ps.matchAll(/data-side="(government|opposition)"[^>]*transform="translate\(([\d.]+) ([\d.]+)\)/g)];
  const pw = Number(ps.match(/viewBox="0 0 ([\d.]+)/)[1]);
  assert.ok(pseats.filter((m) => m[1] === 'government').every((m) => Number(m[2]) < pw / 2));
  assert.ok(pseats.filter((m) => m[1] === 'opposition').every((m) => Number(m[2]) > pw / 2));
  // furniture from the research: the Chair, the Table, the Mace, the Bar, galleries, labels; a printed plan, so no figure
  assert.doesNotMatch(svg, /class="ap-speaker"|ap-cari|<ellipse/, 'nobody is drawn in the plan');
  for (const s of [/class="ap-speakers-chair"/, /class="ap-table-of-house"/, /class="ap-mace"/, /THE BAR/, /PRESS GALLERY/, /SPEAKER&#39;S RIGHT/, /SPEAKER&#39;S LEFT/, /SERGEANT-AT-ARMS/]) assert.match(svg, s);
  assert.match(svg, /data-count="yeas"/);
  assert.match(svg, /class="ap-division-banner"/);
  assert.match(A.divisionText(view.division), /139/);
});

test('seat layout follows the research fill rule: leaders at seat 11, party blocks from the Speaker end', () => {
  const view = F.chamberFixture();
  const lay = A.layoutSeats(view.seats.filter((s) => s.side !== 'speaker'));
  const first = (party) => view.seats.find((s) => s.party === party && s.side !== 'speaker');
  assert.deepEqual(lay.get(first('PC').mpId), { side: 'government', row: 1, k: 11 });
  assert.deepEqual(lay.get(first('LIB').mpId), { side: 'opposition', row: 1, k: 11 });
  assert.equal(lay.get(first('SC').mpId).k, 25, 'the Créditistes have the last block');
  assert.equal(lay.get(first('SC').mpId).row, 1);
  const ndp = lay.get(first('NDP').mpId);
  assert.ok(ndp.k >= 20 && ndp.row === 1);
  const seen = new Set();
  for (const s of view.seats) { if (s.side === 'speaker') continue; const p = lay.get(s.mpId); const key = p.side + p.row + '-' + p.k; assert.ok(!seen.has(key), 'one member per place'); seen.add(key); assert.ok(p.row >= 1 && p.row <= 6 && p.k >= 1 && p.k <= 26); }
  // overflow: a 200-member government spills to the far end of the other side
  const big = Array.from({ length: 200 }, (_, i) => ({ mpId: 'g' + i, party: 'LIB', side: 'government' }));
  const L2 = A.layoutSeats(big);
  assert.equal([...big].filter((m) => L2.get(m.mpId)).length, 200);
  assert.ok([...big].some((m) => L2.get(m.mpId).side === 'opposition'));
});

test('the chamber shows a finished division: tally, badges and the result banner', () => {
  const view = F.chamberFixture();
  const svg = A.chamber(view, { showStanding: true });
  assert.equal((svg.match(/class="ap-seat[^"]*is-yea/g) || []).length, 139);
  assert.equal((svg.match(/class="ap-seat[^"]*is-nay/g) || []).length, 133);
  assert.match(svg, /data-count="yeas">139</);
  assert.match(svg, /CARRIED/);
  const cow = A.chamber(view, { committee: true });
  assert.match(cow, /ap-speakers-chair"[^>]*stroke-dasharray/, 'in committee the Speaker\'s chair is empty');
  assert.match(cow, /MACE BELOW THE TABLE/);
});

function fakeSvg(svgString) {
  // just enough DOM for animateDivision: seats with classList, counters with textContent, the banner group
  const mk = (attrs) => ({ attrs, cls: new Set(), textContent: '', innerHTML: '',
    getAttribute(k) { return this.attrs[k] ?? null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    classList: null });
  const seats = [...svgString.matchAll(/<g class="ap-seat[^"]*" data-mp="([^"]*)"/g)].map((m) => mk({ 'data-mp': m[1] }));
  for (const s of seats) s.classList = { add: (...c) => c.forEach((x) => s.cls.add(x)), remove: (...c) => c.forEach((x) => s.cls.delete(x)) };
  const yeas = mk({}), nays = mk({}), banner = mk({});
  return {
    seats, yeas, nays, banner,
    getAttribute: (k) => (k === 'viewBox' ? svgString.match(/viewBox="([^"]+)"/)[1] : null),
    querySelectorAll: (sel) => (sel === '.ap-seat' ? seats : []),
    querySelector: (sel) => (sel === '[data-count="yeas"]' ? yeas : sel === '[data-count="nays"]' ? nays : sel === '.ap-division-banner' ? banner : null),
  };
}

test('animateDivision resolves at once under reduced motion, in the final state', async () => {
  const view = F.chamberFixture();
  const el = fakeSvg(A.chamber(view));
  A.setMotion('reduce');
  const t0 = Date.now();
  const r = await A.animateDivision(el, view.division);
  A.setMotion('system');
  assert.ok(Date.now() - t0 < 50, 'no waiting');
  assert.deepEqual(r, { yeas: 139, nays: 133 });
  assert.equal(el.yeas.textContent, '139');
  assert.equal(el.nays.textContent, '133');
  assert.equal(el.seats.filter((s) => s.cls.has('is-yea')).length, 139);
  assert.equal(el.seats.filter((s) => s.cls.has('is-nay')).length, 133);
  assert.match(el.banner.innerHTML, /CARRIED/);
});

test('animateDivision stops at once when aborted (Skip)', async () => {
  const view = F.chamberFixture();
  const el = fakeSvg(A.chamber(view));
  A.setMotion('full');
  const ctl = new AbortController();
  const p = A.animateDivision(el, view.division, { signal: ctl.signal, pace: 1 });
  setTimeout(() => ctl.abort(), 30);
  const t0 = Date.now();
  const r = await p;
  A.setMotion('system');
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(r, { yeas: 139, nays: 133 });
  assert.equal(el.yeas.textContent, '139');
});

// ---------------------------------------------------------------- budgets
function du(url) {
  let total = 0;
  for (const e of readdirSync(url, { withFileTypes: true })) {
    const u = new URL(e.name + (e.isDirectory() ? '/' : ''), url);
    total += e.isDirectory() ? du(u) : statSync(u).size;
  }
  return total;
}
test('size budgets: assets ≤ 58 MB (pictures 30, textures 0.7, audio 26: music 23 and effects 3), art code ≤ 640 KB', () => {
  // the library of the direction "On the Record" (style bible 2, section 13), in bytes
  const size = (rel) => (existsSync(P(rel)) ? du(P(rel)) : 0);
  const assets = du(P('assets/'));
  assert.ok(assets <= 58_000_000, `assets ${assets}`);
  const pictures = size('assets/gen/') + size('assets/portraits/');
  assert.ok(pictures <= PICTURES_MAX, `pictures (gen and portraits) ${pictures}`);
  const textures = size('assets/tex/');
  assert.ok(textures <= 700_000, `textures ${textures}`);
  const audio = size('assets/audio/');
  assert.ok(audio <= 26_000_000, `audio ${audio}`);
  // shipped art code: everything under art/ except the dev gallery, the fixtures and the build-time scripts
  let art = 0;
  const walk = (url) => {
    for (const e of readdirSync(url, { withFileTypes: true })) {
      if (e.isDirectory()) { if (e.name !== 'build') walk(new URL(e.name + '/', url)); continue; }
      if (['gallery.html', 'fixtures.js'].includes(e.name)) continue;
      art += statSync(new URL(e.name, url)).size;
    }
  };
  walk(P('art/'));
  // 640 KB: the drawn cuts carry every picture slot while no generated picture exists, and run on to the sides of
  // the wide slots (art/cutwide.js) with the kinds of riding (art/cutplaces.js) beside them
  assert.ok(art <= 640 * 1024, `art ${art}`);
});

// ---------------------------------------------------------------- news kit
test('real papers get their own nameplates, matched by id or name; fictional ones keep the period styles', () => {
  const real = [['O-globe', 'The Globe and Mail'], ['O-star', 'The Toronto Star'], ['O-lapresse', 'La Presse'], ['O-ledevoir', 'Le Devoir'], ['O-ocitizen', 'The Ottawa Citizen'], ['O-ptbo', 'The Peterborough Examiner'], ['O-calherald', 'Calgary Herald'], ['O-chronicle', 'The Chronicle-Herald'], ['O-tsun', 'Toronto Sun'], ['O-gazette', 'The Gazette'], ['O-wfp', 'Winnipeg Free Press'], ['O-vsun', 'The Vancouver Sun'], ['O-macleans', "Maclean's"]];
  const keys = new Set();
  for (const [id, name] of real) {
    for (const o of [{ id, name, mastheadStyle: 'broadsheet_classic' }, { id: 'O-local-XX-001', name, mastheadStyle: 'broadsheet_modern' }]) {
      const h = A.masthead(o, { date: '1979-12-12' });
      const k = h.match(/data-nameplate="(\w+)"/);
      assert.ok(k, `${name} (${o.id}) has a nameplate`);
      keys.add(k[1]);
      assert.match(h, new RegExp(`aria-label="${A.esc(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
      assert.ok(!/<img/.test(h), 'drawn, not a logo image');
    }
  }
  assert.equal(keys.size, real.length);
  assert.ok(!/data-nameplate/.test(A.masthead({ name: 'The National Ledger', mastheadStyle: 'broadsheet_classic' })));
});

test('the real programmes get title cards; the ticker drops repeats and does not loop one headline', () => {
  assert.match(A.tvCard({ show: 'The National', network: 'CBC', lead: { headline: 'x' } }), /ap-ident--national/);
  assert.match(A.tvCard({ show: 'Le Téléjournal', network: 'Radio-Canada', lead: {} }), /ap-ident--telejournal/);
  assert.match(A.tvCard({ show: 'CTV National News', network: 'CTV', lead: {} }), /ap-ident--ctv/);
  assert.match(A.radioCard({ show: 'As It Happens', station: 'CBC Radio' }), /ap-ident--aih/);
  assert.ok(!/ap-ident/.test(A.tvCard({ show: 'The Nightly', network: 'DBC Television', lead: {} })));
  const one = A.ticker([{ text: 'Budget tonight' }, { text: 'Budget  tonight' }, 'budget tonight']);
  assert.equal((one.match(/class="ap-tick"/g) || []).length, 1);
  assert.match(one, /is-static/);
  assert.ok(!/ap-ticker-dup/.test(one));
  const two = A.ticker(['A', 'B', 'A']);
  assert.equal((two.match(/<span class="ap-tick">A</g) || []).length, 2, 'A once in the track and once in the loop copy');
  assert.match(two, /ap-ticker-dup/);
});

test('the seat count is a true hemicycle of dots, with the majority marked and every count beside its full name', () => {
  const svg = A.hemicycle({ PC: 136, LIB: 114, NDP: 26, SC: 6, OTH: 0, vacant: 0 }, { highlightParty: 'PC', majority: 142 });
  assert.equal((svg.match(/<circle/g) || []).length, 282, 'one dot a seat');
  assert.match(svg, /142 for a majority/);
  for (const t of ['Progressive Conservative <b>136</b>', 'Liberal <b>114</b>', 'New Democratic <b>26</b>', 'Social Credit <b>6</b>']) assert.ok(svg.includes(t), t);
  assert.doesNotMatch(svg, /<text/, 'no text drawn inside the svg');
  const [, , W, H] = svg.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  for (const m of svg.matchAll(/cx="([\d.]+)" cy="([\d.]+)"/g)) assert.ok(+m[1] > 0 && +m[1] < W && +m[2] > 0 && +m[2] < H, 'dots inside the frame');
  assert.match(svg, /<div class="sb-sr"><table>/);
});


test('the map prints a province code once, with its seat count, even when the view labels it by code', () => {
  const mv = { provinces: { ON: { seats: { PC: 57, LIB: 32, NDP: 6 }, label: 'ON' } } };
  const svg = A.provinceMap(mv, { labels: true });
  const lab = svg.match(/<g class="ap-prov-label"[^]*?<\/g>/g).find((g) => />ON</.test(g));
  assert.equal((lab.match(/>ON</g) || []).length, 1, 'ON once');
  assert.match(lab, />95</, 'with the seat total');
});

test('real-paper nameplates are drawn for AllPol: no globe for the Globe, no sunburst box for the Sun', () => {
  const globe = A.masthead({ id: 'O-globe', name: 'The Globe and Mail', mastheadStyle: 'broadsheet_classic' }, { date: '1979-12-12' });
  const sun = A.masthead({ id: 'O-tsun', name: 'The Toronto Sun', mastheadStyle: 'tabloid' }, { date: '1979-12-12' });
  assert.match(globe, /The Globe and Mail/);
  assert.doesNotMatch(globe, /<ellipse/, 'no drawn globe');
  assert.match(sun, /ap-np-band/);
  assert.doesNotMatch(sun, /ap-np-box|>SUN</, 'not the boxed SUN');
});

test('a poll with fewer than three readings draws bars with the change, not a lonely trend line', () => {
  const one = A.pollChart({ series: [{ week: 3, PC: 36, LIB: 40, NDP: 19 }] });
  assert.match(one, /<rect /);
  assert.doesNotMatch(one, /ap-poll-line/);
  assert.match(one, /trend line after three readings/);
  const two = A.pollChart({ series: [{ week: 3, PC: 36, LIB: 40, NDP: 19 }, { week: 4, PC: 34, LIB: 42, NDP: 19 }] });
  assert.match(two, />42 \(\+2\)</);
  const three = A.pollChart({ series: [{ week: 3, PC: 36, LIB: 40 }, { week: 4, PC: 34, LIB: 42 }, { week: 5, PC: 33, LIB: 43 }] });
  assert.match(three, /ap-poll-line/);
});
