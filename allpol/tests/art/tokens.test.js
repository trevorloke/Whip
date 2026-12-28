// The colour tokens of "On the Record" (design/STYLE-2.md, section 2): every text and ground pair the style sheet
// promises is held to its floor here (7:1 for ink on a sheet, 4.5:1 for other text, 3:1 for marks and rules), by
// reading ui/styles/print.css itself; and the rules of the one light (three shadow stacks, all falling down and to
// the right; no text-shadow but on typed ink and a television caption). Plain node, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrast, PARTY_TOKENS, partyTokens, GROUNDS, INK, LIGHT_GROUNDS, DARK_GROUNDS } from '../../art/tokens.js';

const sheet = (name) => readFileSync(new URL(`../../ui/styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = sheet('print.css');
/** The custom properties a rule declares, by exact selector text. */
function block(selector) {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `print.css has a rule for ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const DAY = block(':root');
const NIGHT = { ...DAY, ...block(':root[data-look="night"]') };
const hex = (set, name) => { const v = set[name]; assert.match(v || '', /^#[0-9A-Fa-f]{6}$/, `${name} is a hex colour`); return v; };
const pair = (label, fg, bg, need) => { const r = contrast(fg, bg); assert.ok(r >= need, `${label}: ${fg} on ${bg} is ${r.toFixed(2)}, needs ${need}`); };

test('the sheet: light paper and the same dark inks by day and by lamp; ink, second ink, red, blue and green read on it', () => {
  for (const [look, T] of [['day', DAY], ['lamp', NIGHT]]) {
    const grounds = ['--p-paper', '--p-bond', '--p-sunk'].map((g) => [g, hex(T, g)]);
    for (const [g, bg] of grounds) {
      for (const t of ['--p-ink', '--p-ink2', '--p-red', '--p-blue', '--p-green', '--p-goldtext']) pair(`${look} ${t} on ${g}`, hex(T, t), bg, 4.5);
      // running text is ink, held to 7:1 wherever a sheet or a well carries it
      pair(`${look} running text on ${g}`, hex(T, '--p-ink'), bg, 7);
    }
    // the second ink may run as text on the sheet itself (7:1), not in a well
    pair(`${look} the second ink on the sheet`, hex(T, '--p-ink2'), hex(T, '--p-paper'), 7);
    // hairlines and input borders: 3:1 on the sheet
    for (const [g, bg] of grounds.slice(0, 2)) pair(`${look} --p-rule on ${g}`, hex(T, '--p-rule'), bg, 3);
    pair(`${look} the red key`, hex(T, '--p-on-redfill'), hex(T, '--p-redfill'), 4.5);
    pair(`${look} ink on the gold fill`, hex(T, '--p-on-gold'), hex(T, '--p-gold'), 4.5);
    pair(`${look} the selected state`, hex(T, '--p-on-ink'), hex(T, '--p-ink'), 4.5);
    // the ink fill as a ground
    for (const t of ['--i-ink', '--i-ink2', '--i-red', '--i-blue', '--i-green', '--i-goldtext']) { pair(`${look} ${t} on the ink fill`, hex(T, t), hex(T, '--i-paper'), 4.5); pair(`${look} ${t} on the ink fill's card`, hex(T, t), hex(T, '--i-bond'), 4.5); }
    pair(`${look} --i-rule on the ink fill`, hex(T, '--i-rule'), hex(T, '--i-paper'), 3);
    // gold is a fill under ink, never text on paper
    assert.ok(contrast(hex(T, '--p-gold'), hex(T, '--p-paper')) < 3, `${look}: gold is not a text colour on the sheet`);
  }
  // the lamp changes the paper and nothing else on the sheet: the inks are the same
  for (const t of ['--p-ink', '--p-ink2', '--p-rule', '--p-red', '--p-blue', '--p-green', '--p-goldtext', '--p-redfill', '--p-gold']) assert.equal(NIGHT[t], DAY[t], `${t} is the same ink by lamp`);
  assert.equal(hex(DAY, '--p-paper'), '#FBF8EF'); assert.equal(hex(NIGHT, '--p-paper'), '#E6E0D0');
});

test('the desk: leather by day, the same leather in shadow by lamp; labels, the rail, the key and brass read on it', () => {
  assert.equal(hex(DAY, '--d-desk'), '#1E3A2B'); assert.equal(hex(NIGHT, '--d-desk'), '#12100C');
  for (const [look, T] of [['day', DAY], ['lamp', NIGHT]]) {
    for (const g of ['--d-desk', '--d-raise', '--d-sunk']) {
      for (const t of ['--d-ink', '--d-gilt', '--d-dim', '--d-red', '--d-link', '--d-green']) pair(`${look} ${t} on ${g}`, hex(T, t), hex(T, g), 4.5);
      pair(`${look} --d-rule on ${g}`, hex(T, '--d-rule'), hex(T, g), 3);
    }
    // a sheet lying on the desk stands out from it (the batch asks 2.5:1 from a screenshot; the tokens give far more)
    for (const g of ['--p-paper', '--p-sunk', '--a-card', '--a-newsprint']) pair(`${look} ${g} against the desk`, hex(T, g), hex(T, '--d-desk'), 2.5);
    for (const g of ['--d-rail', '--d-rail2']) for (const t of ['--d-rail-ink', '--d-rail-dim', '--d-rail-gold', '--d-red', '--d-link']) pair(`${look} ${t} on ${g}`, hex(T, t), hex(T, g), 4.5);
    for (const g of ['--k-cap', '--k-cap2']) pair(`${look} cut ink on the key ${g}`, hex(T, '--k-ink'), hex(T, g), 7);
    // brass reads flat, with no filter: 7:1 at the light end of the plate, 5.5:1 at the dark end
    pair(`${look} cut letters on brass`, hex(T, '--m-brass-ink'), hex(T, '--m-brass'), 7);
    pair(`${look} cut letters on the plate's dark end`, hex(T, '--m-brass-ink'), hex(T, '--m-brass2'), 5.5);
  }
  for (const t of ['--d-rail', '--d-rail-ink', '--d-rail-dim', '--d-rail-gold', '--m-brass', '--m-brass2', '--m-brass-ink']) assert.equal(NIGHT[t], DAY[t], `${t} does not change by lamp`);
});

test('one light: three shadow stacks, every one falling down and to the right', () => {
  assert.ok(parseFloat(DAY['--lx']) < 0 && parseFloat(DAY['--ly']) < 0, 'the light comes from the upper left');
  for (const k of ['--sh-1', '--sh-2', '--sh-3']) {
    const layers = DAY[k].split(/,(?![^(]*\))/).map((x) => x.trim());
    assert.ok(layers.length >= 3, `${k} is a stack`);
    for (const l of layers) {
      assert.ok(!/inset/.test(l), `${k} casts outward`);
      const [x, y] = l.match(/-?[\d.]+(?:px)?/g).map(parseFloat);
      assert.ok(x >= 0 && y >= 0, `${k}: ${l} falls down and to the right`);
    }
  }
  assert.equal(DAY['--lift-1'], 'var(--sh-1)'); assert.equal(DAY['--lift-2'], 'var(--sh-3)');
  assert.ok(Object.keys(DAY).filter((k) => /^--sh-/.test(k)).length === 3, 'three stacks and no others');
});

test('stocks: dark ink on every paper, in both looks; bond type on carbon; ink on the spot tints', () => {
  for (const [look, T] of [['day', DAY], ['night', NIGHT]]) {
    for (const stock of ['--a-newsprint', '--a-bond', '--a-pink', '--a-manila', '--a-canary', '--a-card']) {
      const bg = hex(T, stock);
      for (const t of ['--a-ink', '--a-ink2', '--a-red', '--a-blue', '--a-green']) pair(`${look} ${t} on ${stock}`, hex(T, t), bg, 4.5);
      pair(`${look} --a-rule on ${stock}`, hex(T, '--a-rule'), bg, 3);
      pair(`${look} gold lettering (#5F3F04) on ${stock}`, '#5F3F04', bg, 4.5);
    }
    pair(`${look} carbon`, hex(T, '--a-on-carbon'), hex(T, '--a-carbon'), 4.5);
    for (const tint of ['--a-tint-blue', '--a-tint-red', '--a-tint-green', '--a-tint-ochre']) pair(`${look} ink on ${tint}`, hex(T, '--a-ink'), hex(T, tint), 4.5);
  }
  // the carbon stock's own second colours, written in its rule
  const carbon = css.slice(css.indexOf('\n.stock--carbon {'));
  for (const m of carbon.slice(0, carbon.indexOf('}')).matchAll(/--p-(ink2|rule|red|blue|green|goldtext):\s*(#[0-9A-Fa-f]{6})/g)) pair(`carbon --p-${m[1]}`, m[2], hex(DAY, '--a-carbon'), m[1] === 'rule' ? 3 : 4.5);
});

test('studio: text, dim, gold, on-air, up and down on all three fields; the same in both looks', () => {
  for (const g of ['--s-bg', '--s-bg2', '--s-bg3']) {
    for (const t of ['--s-text', '--s-dim', '--s-gold', '--s-live', '--s-up', '--s-down', '--s-link']) pair(`${t} on ${g}`, hex(DAY, t), hex(DAY, g), 4.5);
    assert.equal(NIGHT[g], DAY[g], `${g} does not change at night`);
  }
  pair('studio ground on gold', hex(DAY, '--s-bg'), hex(DAY, '--s-gold'), 4.5);
  const studio = css.slice(css.indexOf('\n.g-studio,'));
  const rule = studio.slice(0, studio.indexOf('}')).match(/--p-rule:\s*(#[0-9A-Fa-f]{6})/)[1];
  for (const g of ['--s-bg', '--s-bg2', '--s-bg3']) pair(`the studio's rule on ${g}`, rule, hex(DAY, g), 3);
});

test('party: fills carry their text; names read on every paper and on the desk, the rail and the studio; marks read on the dark grounds', () => {
  const dayGrounds = [...Object.values(GROUNDS.day), ...Object.values(GROUNDS.night), ...Object.values(GROUNDS.newsprint), ...Object.values(GROUNDS.card)];
  const darkGrounds = [...Object.values(GROUNDS.desk), ...Object.values(GROUNDS.studio)];
  assert.deepEqual([LIGHT_GROUNDS, DARK_GROUNDS], [dayGrounds, darkGrounds]);
  for (const id of ['PC', 'LIB', 'NDP', 'SC', 'OTH']) {
    const fill = hex(DAY, `--party-${id}-fill`), on = hex(DAY, `--party-${id}-on`);
    pair(`${id} fill`, on, fill, 4.5);
    for (const g of dayGrounds) pair(`${id} as text on paper`, hex(DAY, `--party-${id}-text-day`), g, 4.5);
    for (const g of darkGrounds) { pair(`${id} as text on a dark ground`, hex(DAY, `--party-${id}-text-night`), g, 4.5); pair(`${id} mark on a dark ground`, hex(DAY, `--party-${id}-mark-night`), g, 3); }
    // art/tokens.js mirrors the sheet
    const T = PARTY_TOKENS[id];
    assert.deepEqual([T.fill, T.on, T.text, T.textNight, T.markNight].map((c) => c.toUpperCase()), [fill, on, hex(DAY, `--party-${id}-text-day`), hex(DAY, `--party-${id}-text-night`), hex(DAY, `--party-${id}-mark-night`)].map((c) => c.toUpperCase()), `${id} tokens match print.css`);
  }
  // only ink is written on the orange
  assert.equal(hex(DAY, '--party-NDP-on').toUpperCase(), INK);
  // the old Social Credit green is not a text carrier
  assert.ok(contrast('#FFFFFF', '#2F8A4C') < 4.5);
});

test('partyTokens: a party founded in play gets the same four values from its one colour', () => {
  for (const c of ['#6B5B95', '#FFD400', '#00A3A3', '#111111', '#F5F5F5', '#3D8FD1', '#7A5C2E', '#FF69B4', '#0B7A3E', '#8A8F99']) {
    const T = partyTokens(c);
    pair(`${c} fill`, T.on, T.fill, 4.5);
    for (const g of LIGHT_GROUNDS) pair(`${c} text on paper`, T.text, g, 4.5);
    for (const g of DARK_GROUNDS) { pair(`${c} text on a dark ground`, T.textNight, g, 4.5); pair(`${c} mark on a dark ground`, T.markNight, g, 3); }
  }
  assert.deepEqual(partyTokens('nonsense'), partyTokens('#6B5B95'));
});

test('grounds: art/tokens.js and print.css agree; a stated sheet equals the root; the desk re-points every name', () => {
  assert.deepEqual(Object.values(GROUNDS.day), ['--p-paper', '--p-bond', '--p-sunk'].map((k) => DAY[k]));
  assert.deepEqual(Object.values(GROUNDS.night), ['--p-paper', '--p-bond', '--p-sunk'].map((k) => NIGHT[k]));
  assert.deepEqual(GROUNDS.desk, { day: DAY['--d-desk'], night: NIGHT['--d-desk'], rail: DAY['--d-rail'] });
  assert.deepEqual(Object.values(GROUNDS.studio), ['--s-bg', '--s-bg2', '--s-bg3'].map((k) => DAY[k]));
  assert.deepEqual([GROUNDS.newsprint.day, GROUNDS.newsprint.night], [DAY['--a-newsprint'], NIGHT['--a-newsprint']]);
  assert.deepEqual([GROUNDS.card.day, GROUNDS.card.night], [DAY['--a-card'], NIGHT['--a-card']]);
  const chromeDay = block('.g-chrome'), chromeNight = block(':root[data-look="night"] .g-chrome');
  for (const k of Object.keys(chromeDay).filter((n) => /^--[pi]-/.test(n))) assert.equal(chromeDay[k], DAY[k], `.g-chrome ${k} equals :root`);
  for (const k of Object.keys(chromeNight).filter((n) => /^--[pi]-/.test(n))) assert.equal(chromeNight[k], NIGHT[k], `night .g-chrome ${k} equals the night root`);
  // a stated sheet says every ink again (it may lie on the desk, where the names mean leather and labels)
  for (const k of ['--p-paper', '--p-bond', '--p-sunk', '--p-ink', '--p-ink2', '--p-rule', '--p-red', '--p-blue', '--p-green', '--p-gold', '--p-goldtext', '--p-on-ink']) assert.ok(chromeDay[k], `.g-chrome states ${k}`);
  assert.deepEqual(Object.keys(chromeNight).sort(), ['--p-bond', '--p-on-ink', '--p-paper', '--p-sunk'], 'the lamp changes only the paper of a sheet');
  // the page column of every screen is a sheet by name, in both looks
  for (const sel of ['.ui-main', '.ui-plain']) {
    assert.match(css, new RegExp(`\\n[^{}]*\\${sel},[^{}]*\\n\\.g-chrome \\{`), `${sel} is a sheet`);
    assert.match(css, new RegExp(`:root\\[data-look="night"\\] \\${sel},[^{}]*\\n:root\\[data-look="night"\\] \\.g-chrome \\{`), `${sel} is a sheet by lamp`);
  }
  // the desk is <body>: every sheet name is re-pointed at the leather and its labels, and the old names follow
  const at = css.indexOf('\nbody, .g-desk {');
  assert.ok(at >= 0, 'print.css states the desk on body');
  const desk = Object.fromEntries([...css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  assert.deepEqual([desk['--p-paper'], desk['--p-ink'], desk['--p-ink2'], desk['--p-red'], desk['--p-blue']], ['var(--d-desk)', 'var(--d-ink)', 'var(--d-dim)', 'var(--d-red)', 'var(--d-link)']);
  for (const k of ['--u-text', '--u-dim', '--u-paper', '--ap-text', '--ap-bg']) assert.ok(desk[k], `the desk restates ${k}`);
  // a party's name on the desk's furniture and on the rail takes its light colour
  const dark = block('.g-desk, .g-rail, .pr-plate, .pr-strip, .ui-tabs, .ui-foot');
  for (const id of ['PC', 'LIB', 'NDP', 'SC', 'OTH']) assert.deepEqual([dark[`--party-${id}-text`], dark[`--party-${id}-mark`]], [`var(--party-${id}-text-night)`, `var(--party-${id}-mark-night)`]);
});

test('the sheet is linked after the older sheets, with one font request for four families', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('ui/styles/print.css') > html.indexOf('ui/styles/convention.css'), 'print.css comes after convention.css');
  const fonts = [...html.matchAll(/fonts\.googleapis\.com\/css2\?([^"]+)"/g)];
  assert.equal(fonts.length, 1, 'one font request');
  assert.deepEqual([...fonts[0][1].matchAll(/family=([^:&]+)/g)].map((m) => m[1].replace(/\+/g, ' ')), ['Archivo', 'Newsreader', 'Courier Prime', 'UnifrakturMaguntia']);
});

test('text-shadow: only on typed ink and inside a television caption', () => {
  assert.match(css, /\n\*:not\(\.m-typed, \.m-typed \*, \.tube \*\), \*::before, \*::after \{ text-shadow: none !important; \}/, 'the guard in print.css lets only .m-typed and .tube through');
  for (const name of ['print.css', 'shell.css', 'stage.css', 'material.css']) {
    for (const m of sheet(name).matchAll(/([^{}]+)\{([^{}]*text-shadow:\s*(?!\s|none)[^{}]*)\}/g)) {
      assert.ok(m[1].split(',').every((sel) => /\.m-typed\b|\.tube\b/.test(sel)), `${name}: ${m[1].trim()} sets a text-shadow`);
    }
  }
  assert.match(sheet('material.css'), /\.m-typed \{[^}]*text-shadow:/, 'typed ink has its spread');
});
