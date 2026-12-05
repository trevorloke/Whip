// Photo policy, emblems, map, chamber, the division animation and the size budgets (ARCH §13.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import * as A from '../../art/index.js';
import * as F from '../../art/fixtures.js';
import { PORTRAITS } from '../../art/portrait-index.js';
import { personKind } from '../../engine/ids.js';

const root = new URL('../../', import.meta.url);
const P = (rel) => new URL(rel, root);
const LICENCE = /^(Public domain.*|CC0.*|CC BY(-SA)? [\d.]+.*|Attribution|Attribution-ShareAlike)$/;
const KINDS = ['pd', 'cc0', 'cc-by', 'cc-by-sa'];

// ---------------------------------------------------------------- photos
const index = JSON.parse(readFileSync(P('assets/portraits/index.json'), 'utf8'));
const credits = readFileSync(P('assets/CREDITS.md'), 'utf8');

test('every portrait index entry is a free, credited, small photo of a real person', () => {
  assert.ok(Object.keys(index).length > 0);
  for (const [id, e] of Object.entries(index)) {
    assert.equal(personKind(id), 'real', `${id} must be a real person's id (no fic_/gen_/pc_)`);
    assert.ok(!/^(fic|gen|pc)_/.test(id));
    const f = P('assets/portraits/' + e.file);
    assert.ok(existsSync(f), `${e.file} on disk`);
    assert.ok(statSync(f).size <= 20 * 1024, `${e.file} ≤ 20 KB`);
    assert.match(e.licence, LICENCE, `${id} licence ${e.licence}`);
    assert.ok(KINDS.includes(e.licenceKind), `${id} kind ${e.licenceKind}`);
    assert.ok(e.author && e.author.trim(), `${id} author`);
    assert.match(e.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, `${id} file page`);
    assert.ok(e.credit && e.credit.includes(e.licence), `${id} credit`);
    assert.ok(credits.includes('`' + id + '`') && credits.includes(e.sourceUrl), `CREDITS.md lists ${id}`);
    assert.ok(!/\b(NC|ND|non-?commercial|no ?deriv|fair use)\b/i.test(e.licence));
  }
});

test('every file on disk is in the index, and art/portrait-index.js matches it', () => {
  const files = readdirSync(P('assets/portraits/')).filter((f) => f.endsWith('.jpg'));
  const indexed = new Set(Object.values(index).map((e) => e.file));
  for (const f of files) assert.ok(indexed.has(f), `${f} is not in index.json`);
  const FIELDS = ['file', 'name', 'title', 'author', 'licence', 'sourceUrl', 'credit', 'year', 'period'];
  assert.deepEqual(Object.keys(PORTRAITS).sort(), Object.keys(index).sort());
  for (const [id, e] of Object.entries(index)) for (const k of FIELDS) assert.deepEqual(PORTRAITS[id][k], e[k] ?? null, `${id}.${k}`);
});

test('portraits are only for real people in the data; photos outside the period are flagged', () => {
  const listOf = (d) => (Array.isArray(d) ? d : Object.values(d).find(Array.isArray) || []);
  const ids = new Set([...listOf(JSON.parse(readFileSync(P('data/npcs-core.json')))), ...listOf(JSON.parse(readFileSync(P('data/npcs-mps.json'))))].map((p) => p.id));
  for (const [id, e] of Object.entries(index)) {
    assert.ok(ids.has(id), `${id} not in data`);
    if (e.year != null && (e.year < 1968 || e.year > 1990)) assert.equal(e.period, false, `${id} (${e.year}) must be marked non-period`);
  }
  for (const id of Object.keys(index)) assert.equal(A.hasPhoto(id), index[id].period !== false);
});

test('face() uses the photo only in Photos mode, credits it, and never hotlinks', () => {
  const id = Object.keys(index).find((k) => index[k].period !== false);
  if (!id) return;
  const photo = A.face({ id, name: index[id].name, party: 'PC' }, { mode: 'photo', size: 'lg', credit: true });
  assert.match(photo, /<img [^>]*src="[^"]*portraits\/[^"]+\.jpg"/);
  assert.ok(!/src="https?:/.test(photo));
  assert.ok(photo.includes(A.esc(index[id].author)) || photo.includes(A.esc(index[id].credit)) || /title="[^"]*Wikimedia/.test(photo));
  const car = A.face({ id, name: index[id].name, party: 'PC' }, { mode: 'caricature', size: 'lg' });
  assert.ok(!car.includes('<img'));
  const fic = A.face({ id: 'fic_somebody', name: 'Somebody', party: 'LIB' }, { mode: 'photo' });
  assert.ok(!fic.includes('<img'), 'fictional people never get a photo');
});

// ---------------------------------------------------------------- emblems
test('five parties × four variants, with the party name as text and the token colour', () => {
  const tokens = { PC: '#1f4e9c', LIB: '#c8202f', NDP: '#f08a1c', SC: '#2e8b3d', OTH: '#7d8696' };
  assert.deepEqual(A.PARTY_COLORS, tokens);
  const css = readFileSync(P('art/art.css'), 'utf8');
  for (const [p, c] of Object.entries(tokens)) {
    assert.ok(css.toLowerCase().includes(c), `art.css carries ${c}`);
    for (const variant of ['badge', 'rosette', 'flat', 'mono']) {
      const svg = A.emblem(p, { variant });
      assert.match(svg, new RegExp(`data-party="${p}"`));
      assert.match(svg, /<title>[^<]+<\/title>/);
      if (variant !== 'mono') assert.ok(svg.toLowerCase().includes(c), `${p} ${variant} uses ${c}`);
      assert.match(svg, /<text[\s>]/, `${p} ${variant} names the party in text`);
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
  const seats = [...svg.matchAll(/<g class="ap-seat[^"]*" data-mp="[^"]*" data-party="([A-Z]*)" data-side="(\w+)"[^>]*transform="translate\(([\d.]+) /g)];
  assert.equal(seats.length, 282);
  assert.equal(seats.filter((m) => m[2] === 'speaker').length, 1);
  const by = (side) => seats.filter((m) => m[2] === side);
  assert.equal(by('government').length, 136);
  assert.equal(by('opposition').length, 145);
  const vb = svg.match(/viewBox="0 0 ([\d.]+)/)[1] / 2;
  // the Speaker faces down the chamber, so his right is screen left
  assert.ok(by('government').every((m) => Number(m[3]) < vb));
  assert.ok(by('opposition').every((m) => Number(m[3]) > vb));
  assert.match(A.divisionText(view.division), /139/);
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
test('size budgets: assets ≤ 8 MB, art code ≤ 400 KB', () => {
  const assets = du(P('assets/'));
  assert.ok(assets <= 8 * 1024 * 1024, `assets ${assets}`);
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
  assert.ok(art <= 400 * 1024, `art ${art}`);
});
