// The print look's colour tokens: every text and ground pair the style sheet promises is held to WCAG AA here
// (4.5:1 for text, 3:1 for marks and rules), by reading ui/styles/print.css itself. Plain node, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrast, PARTY_TOKENS, partyTokens, GROUNDS, INK, LIGHT_GROUNDS, DARK_GROUNDS } from '../../art/tokens.js';

const css = readFileSync(new URL('../../ui/styles/print.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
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

test('chrome: ink, second ink, red, blue and green read on paper, bond and sunk, by day and at night', () => {
  for (const [look, T] of [['day', DAY], ['night', NIGHT]]) {
    const grounds = ['--p-paper', '--p-bond', '--p-sunk'].map((g) => [g, hex(T, g)]);
    for (const [g, bg] of grounds) {
      for (const t of ['--p-ink', '--p-ink2', '--p-red', '--p-blue', '--p-green', '--p-goldtext']) pair(`${look} ${t} on ${g}`, hex(T, t), bg, 4.5);
    }
    // hairlines and input borders: 3:1 on paper and bond
    for (const [g, bg] of grounds.slice(0, 2)) pair(`${look} --p-rule on ${g}`, hex(T, '--p-rule'), bg, 3);
    pair(`${look} the red key`, hex(T, '--p-on-redfill'), hex(T, '--p-redfill'), 4.5);
    pair(`${look} ink on the gold fill`, hex(T, '--p-on-gold'), hex(T, '--p-gold'), 4.5);
    pair(`${look} the selected state`, hex(T, '--p-on-ink'), hex(T, '--p-ink'), 4.5);
    // the ink fill as a ground
    for (const t of ['--i-ink', '--i-ink2', '--i-red', '--i-blue', '--i-green', '--i-goldtext']) { pair(`${look} ${t} on the ink fill`, hex(T, t), hex(T, '--i-paper'), 4.5); pair(`${look} ${t} on the ink fill's card`, hex(T, t), hex(T, '--i-bond'), 4.5); }
    pair(`${look} --i-rule on the ink fill`, hex(T, '--i-rule'), hex(T, '--i-paper'), 3);
  }
  // gold may be written as text only at night
  pair('night gold as text', hex(NIGHT, '--p-gold'), hex(NIGHT, '--p-paper'), 4.5);
});

test('stocks: dark ink on every paper, in both looks; bond type on carbon; ink on the spot tints', () => {
  for (const [look, T] of [['day', DAY], ['night', NIGHT]]) {
    for (const stock of ['--a-newsprint', '--a-bond', '--a-pink', '--a-manila', '--a-canary']) {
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

test('party: fills carry their text; names read on light and dark grounds; marks read at night', () => {
  const dayGrounds = [...Object.values(GROUNDS.day), GROUNDS.newsprint.day, GROUNDS.newsprint.night];
  const darkGrounds = [...Object.values(GROUNDS.night), ...Object.values(GROUNDS.studio)];
  for (const id of ['PC', 'LIB', 'NDP', 'SC', 'OTH']) {
    const fill = hex(DAY, `--party-${id}-fill`), on = hex(DAY, `--party-${id}-on`);
    pair(`${id} fill`, on, fill, 4.5);
    for (const g of dayGrounds) pair(`${id} as text by day`, hex(DAY, `--party-${id}-text-day`), g, 4.5);
    for (const g of darkGrounds) { pair(`${id} as text at night`, hex(DAY, `--party-${id}-text-night`), g, 4.5); pair(`${id} mark at night`, hex(DAY, `--party-${id}-mark-night`), g, 3); }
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
    for (const g of LIGHT_GROUNDS) pair(`${c} text by day`, T.text, g, 4.5);
    for (const g of DARK_GROUNDS) { pair(`${c} text at night`, T.textNight, g, 4.5); pair(`${c} mark at night`, T.markNight, g, 3); }
  }
  assert.deepEqual(partyTokens('nonsense'), partyTokens('#6B5B95'));
});

test('grounds: art/tokens.js and print.css agree; a stated chrome ground equals the root', () => {
  assert.deepEqual(Object.values(GROUNDS.day), ['--p-paper', '--p-bond', '--p-sunk'].map((k) => DAY[k]));
  assert.deepEqual(Object.values(GROUNDS.night), ['--p-paper', '--p-bond', '--p-sunk'].map((k) => NIGHT[k]));
  assert.deepEqual(Object.values(GROUNDS.studio), ['--s-bg', '--s-bg2', '--s-bg3'].map((k) => DAY[k]));
  assert.deepEqual([GROUNDS.newsprint.day, GROUNDS.newsprint.night], [DAY['--a-newsprint'], NIGHT['--a-newsprint']]);
  const chromeDay = block('.g-chrome'), chromeNight = block(':root[data-look="night"] .g-chrome');
  for (const k of Object.keys(chromeDay).filter((n) => /^--[pi]-/.test(n))) assert.equal(chromeDay[k], DAY[k], `.g-chrome ${k} equals :root`);
  for (const k of Object.keys(chromeNight).filter((n) => /^--[pi]-/.test(n))) assert.equal(chromeNight[k], NIGHT[k], `night .g-chrome ${k} equals the night root`);
});

test('the sheet is linked after the older sheets, with one font request for four families', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('ui/styles/print.css') > html.indexOf('ui/styles/convention.css'), 'print.css comes after convention.css');
  const fonts = [...html.matchAll(/fonts\.googleapis\.com\/css2\?([^"]+)"/g)];
  assert.equal(fonts.length, 1, 'one font request');
  assert.deepEqual([...fonts[0][1].matchAll(/family=([^:&]+)/g)].map((m) => m[1].replace(/\+/g, ' ')), ['Archivo', 'Newsreader', 'Courier Prime', 'UnifrakturMaguntia']);
  assert.ok(!/text-shadow:\s*(?!none|\s)/.test(css), 'no text-shadow in the print sheet');
});
