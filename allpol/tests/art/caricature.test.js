// Caricature policy and determinism (ARCH §13.3, DESIGN real-people rules).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as A from '../../art/index.js';
import { lookFor, caricature } from '../../art/faces.js';

const data = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const listOf = (d) => (Array.isArray(d) ? d : d.npcs || d.people || d.mps || Object.values(d).find(Array.isArray) || []);
const REAL = [...listOf(data('npcs-core.json')), ...listOf(data('npcs-mps.json'))].filter((p) => p && p.id && p.id.startsWith('npc_'));
const FIC = listOf(data('npcs-fictional.json')).filter((p) => p && p.id);

// the lit skin layer of the poster portrait (the shade tone sits under it)
const skinOf = (svg) => (svg.match(/class="ap-skin"[^>]* fill="(#[0-9a-f]{6})"/) || [])[1];

test('the real cast data is present', () => { assert.ok(REAL.length > 100, `real people: ${REAL.length}`); });

test('lookFor and caricature are byte-identical across calls', () => {
  for (const who of [...REAL.slice(0, 40), ...FIC.slice(0, 10), { id: 'gen_0042', gender: 'f', born: 1931 }]) {
    assert.deepEqual(lookFor(who), lookFor({ ...who }));
    assert.equal(caricature(who, { size: 72 }), caricature({ ...who }, { size: 72 }));
  }
});

test('caricatures are byte-identical across processes', () => {
  const ids = REAL.slice(0, 6).map((p) => p.id).concat(['gen_0007', 'fic_test']);
  const script = `import('${new URL('../../art/faces.js', import.meta.url).href}').then((m) => { const out = ${JSON.stringify(ids)}.map((id) => m.caricature({ id, gender: 'm', born: 1930 }, { size: 72 })); process.stdout.write(JSON.stringify(out)); });`;
  const run = () => execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  const a = run();
  assert.equal(a, run());
  assert.deepEqual(JSON.parse(a), ids.map((id) => caricature({ id, gender: 'm', born: 1930 }, { size: 72 })));
});

test('exaggerate clamps to 0.6 for real people, 0.8 otherwise', () => {
  assert.equal(A.normalizeLook({ exaggerate: 0.95 }, { real: true }).exaggerate, 0.6);
  assert.equal(A.normalizeLook({ exaggerate: 0.95 }).exaggerate, 0.8);
  for (const p of REAL) assert.ok(lookFor(p).exaggerate <= 0.6, `${p.id} exaggerate ${lookFor(p).exaggerate}`);
  for (const [id, l] of Object.entries(A.REAL_LOOKS)) assert.ok((l.exaggerate ?? 0) <= 0.6, `REAL_LOOKS.${id}`);
  // a hand-tuned or hinted look cannot push a real person past the cap
  const hinted = lookFor({ id: REAL[0].id, gender: 'm', born: 1930, lookHints: { exaggerate: 0.8 } });
  assert.ok(hinted.exaggerate <= 0.6);
});

test('the skin tone never changes with expression, exaggeration or age', () => {
  const looks = [A.DEFAULT_LOOK, ...[0, 3, 5, 7].map((skin) => ({ ...A.randomLook('skin' + skin), skin }))];
  for (const L of looks) {
    const want = A.SKIN[A.normalizeLook(L).skin];
    for (const expression of A.EXPRESSIONS) for (const exaggerate of [0, 0.3, 0.6, 0.8]) for (const age of [25, 50, 90]) {
      const svg = A.renderCaricature({ ...L, exaggerate, age }, { expression, size: 128 });
      assert.equal(skinOf(svg), want, `skin ${L.skin} ${expression} ${exaggerate} ${age}`);
      assert.equal(A.normalizeLook({ ...L, exaggerate, age }).skin, A.normalizeLook(L).skin);
    }
  }
});

test('skin comes only from the natural palette', () => {
  assert.equal(A.SKIN.length, 8);
  assert.equal(A.normalizeLook({ skin: 99 }).skin, A.SKIN.length - 1);
  assert.equal(A.normalizeLook({ skin: -4 }).skin, 0);
  assert.equal(A.LOOK_ENUMS.skin, undefined, 'skin is an index, never a free colour');
});

test('a signature feature can only be a neutral one (enum)', () => {
  assert.deepEqual([...A.LOOK_ENUMS.signature].sort(), ['brow', 'chin', 'ears', 'glasses', 'hair', 'jaw', 'jowls', 'none', 'smile']);
  for (const bad of ['nose', 'lips', 'eyes', 'skin', 'mouth', 'teeth']) {
    assert.ok(!A.LOOK_ENUMS.signature.includes(bad));
    assert.equal(A.normalizeLook({ signature: bad }).signature, 'none');
  }
  for (const [id, l] of Object.entries({ ...A.REAL_LOOKS, ...A.FICTIONAL_LOOKS })) {
    if (l.signature) assert.ok(A.LOOK_ENUMS.signature.includes(l.signature), id);
  }
});

test('every real person in the data gets a caricature; hand-tuned looks name real ids', () => {
  const ids = new Set(REAL.map((p) => p.id));
  for (const id of Object.keys(A.REAL_LOOKS)) assert.ok(ids.has(id), `REAL_LOOKS.${id} is not in data`);
  for (const p of REAL) assert.match(caricature(p, { size: 44 }), /^<svg/);
});

test('FICTIONAL_LOOKS mirror the lookHints in data', () => {
  const byId = new Map(FIC.map((p) => [p.id, p]));
  for (const [id, l] of Object.entries(A.FICTIONAL_LOOKS)) {
    assert.ok(byId.has(id), `FICTIONAL_LOOKS.${id} is not in data/npcs-fictional.json`);
    const hints = byId.get(id).lookHints || {};
    for (const [k, v] of Object.entries(hints)) if (k in A.DEFAULT_LOOK && k in l) assert.deepEqual(l[k], v, `${id}.${k}`);
  }
});

test('every archetype lookPreset exists', () => {
  const arch = listOf(data('archetypes.json'));
  for (const a of arch) if (a.lookPreset) assert.ok(A.PRESETS[a.lookPreset], `${a.id}: ${a.lookPreset}`);
});

test('randomLook is deterministic and valid for any seed', () => {
  for (let i = 0; i < 200; i++) {
    const L = A.randomLook('seed' + i, { gender: i % 2 ? 'f' : 'm', born: 1910 + (i % 50) });
    assert.deepEqual(L, A.randomLook('seed' + i, { gender: i % 2 ? 'f' : 'm', born: 1910 + (i % 50) }));
    assert.deepEqual(A.normalizeLook(L), L);
  }
});

// ---- three renderings of one LOOK (style bible 11)
test('every look renders in the three frames at 32, 44, 96 and 200 px, balanced and self-contained', async () => {
  const { balance, externalRefs } = await import('./_helpers.js');
  const reals = REAL.filter((p) => A.REAL_LOOKS[p.id]).slice(0, 10);
  const fics = FIC.slice(0, 10);
  assert.equal(reals.length, 10); assert.equal(fics.length, 10);
  for (const who of [...reals, ...fics]) for (const frame of ['poster', 'cut', 'sig']) for (const size of [32, 44, 96, 200]) {
    const svg = caricature(who, { size, frame, background: who.party || 'PC' });
    assert.match(svg, /^<svg/, `${who.id} ${frame} ${size}`);
    assert.equal(balance(svg, { svg: true }), null, `${who.id} ${frame} ${size}`);
    assert.deepEqual(externalRefs(svg), [], `${who.id} ${frame} ${size}`);
    assert.ok(svg.includes(`ap-cari--${frame}`), `${who.id} ${frame}`);
    assert.match(svg, new RegExp(`width="${size}"`));
  }
});

test('the cut is two inks: every solid fill is paper, ink or a dot screen; skin is paper', () => {
  for (const who of [...REAL.slice(0, 6), ...FIC.slice(0, 4)]) {
    const svg = caricature(who, { size: 96, frame: 'cut', background: 'paper' });
    const body = svg.replace(/<pattern[\s\S]*?<\/pattern>/g, '');
    const fills = [...body.matchAll(/\sfill="(#[0-9a-fA-F]{3,8})"/g)].map((m) => m[1].toUpperCase());
    for (const f of fills) assert.ok(['#FBF8EF', '#1B1A17'].includes(f), `${who.id}: fill ${f}`);
    const strokes = [...body.matchAll(/\sstroke="(#[0-9a-fA-F]{3,8})"/g)].map((m) => m[1].toUpperCase());
    for (const f of strokes) assert.ok(['#FBF8EF', '#1B1A17'].includes(f), `${who.id}: stroke ${f}`);
    assert.match(svg, /class="ap-skin"[^>]* fill="#FBF8EF"/);
    assert.ok(!/sun|filter/.test(svg));
  }
});

test('the sig: tight crop, no sun disc, a keyline, features larger', () => {
  const who = REAL.find((p) => p.id === 'npc_joe_clark');
  const sig = caricature(who, { size: 40, frame: 'sig', background: 'PC' });
  const poster = caricature(who, { size: 128, frame: 'poster', background: 'PC' });
  assert.match(sig, /viewBox="30 8 140 168"/);
  assert.ok(!/<circle cx="[\d.]+" cy="[\d.]+" r="5[06]" fill/.test(sig), 'no sun disc');
  assert.match(poster, /r="60"/, 'the poster keeps its sun');
  assert.match(sig, /vector-effect="non-scaling-stroke"/);
  assert.match(sig, /scale\(1\.4\)/, 'nose and mouth grow 40 per cent');
  // size decides when no frame is given
  assert.match(caricature(who, { size: 44 }), /ap-cari--sig/);
  assert.match(caricature(who, { size: 96 }), /ap-cari--poster/);
});

test('each leader\'s sig mark is drawn from the LOOK they already have', () => {
  const ok = {
    glasses: (l) => l.glasses !== 'none', pipe: (l) => l.prop === 'pipe', rose: (l) => l.prop === 'rose', cigarette: (l) => l.prop === 'cigarette',
    hair: (l) => l.hair !== 'bald', brow: (l) => l.brow >= 0.6 || l.signature === 'brow', ears: (l) => l.ears >= 0.6 || l.signature === 'ears', chin: (l) => l.chin >= 0.4 || ['chin', 'jaw'].includes(l.signature),
  };
  const byId = new Map(REAL.map((p) => [p.id, p]));
  for (const [id, mark] of Object.entries(A.SIG_MARKS)) {
    assert.ok(A.REAL_LOOKS[id], `${id} has a hand-tuned look`);
    assert.ok(ok[mark], `${id}: known mark ${mark}`);
    const L = lookFor(byId.get(id));
    assert.ok(ok[mark](L), `${id}: ${mark} is not in the LOOK`);
    const plain = A.renderCaricature(L, { size: 40, frame: 'sig', background: 'PC', real: true });
    const marked = caricature(byId.get(id), { size: 40, frame: 'sig', background: 'PC' });
    assert.notEqual(marked.replace(/id="[^"]*"|#[a-z0-9]+[a-z0-9]*(?=[)"])/g, ''), plain.replace(/id="[^"]*"|#[a-z0-9]+[a-z0-9]*(?=[)"])/g, ''), `${id}: the mark shows`);
  }
  // the four 1979 leaders are all marked, each differently
  const leaders = ['npc_joe_clark', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_fabien_roy'];
  assert.equal(new Set(leaders.map((id) => A.SIG_MARKS[id])).size, 4);
});

test('the aviator lens is one rounded teardrop, not a heart', async () => {
  const { aviatorLens } = await import('../../art/portrait.js');
  for (const k of [-1, 1]) {
    const d = aviatorLens(100, 100, 14, 11, k);
    assert.equal((d.match(/C/g) || []).length, 2, 'two smooth curves');
    // the lowest point is on the outer half, and nothing meets in a point on the centre line
    const pts = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    const low = pts.reduce((a, b) => (b[1] > a[1] ? b : a));
    assert.ok((low[0] - 100) * k > 0, `k=${k}: deepest toward the outside`);
  }
});

test('a neutral silhouette for a character with no title', () => {
  const svg = caricature({ id: 'player', name: 'You', silhouette: true }, { size: 96 });
  assert.match(svg, /ap-cari--silhouette/);
  assert.ok(!/ap-skin/.test(svg));
  assert.match(caricature({ id: 'player', name: 'You', silhouette: true }, { size: 40 }), /viewBox="30 8 140 168"/);
});
