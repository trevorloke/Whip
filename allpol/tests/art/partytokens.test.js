// partyTokens(colour): every party, fixed or founded in play, gets a fill that may carry text, its name as text on
// paper and on a dark ground, and a mark for the dark grounds, each at AA against every ground of the style bible
// (design/STYLE-2.md, section 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, partyTokens, PARTY_TOKENS, tokensOf } from '../../art/tokens.js';
import { registerParty, PARTY, partyTokens as fromUtil, rng } from '../../art/util.js';

// the papers a party's name may sit on as coloured text (never pink or manila: ink there): the sheet and its well by
// day and by lamp, newsprint and card in both looks
const DAY_TEXT = ['#FBF8EF', '#EFE9DA', '#E6E0D0', '#D9D2C0', '#E9E2CF', '#DCD4BF', '#EFE6D0', '#DDD4BE'];
// the desk by day and by lamp, the rail and the studio, where the light name and the marks sit
const DARK = ['#1E3A2B', '#12100C', '#17140F', '#0F1830', '#18244A', '#22315F'];
const FIXED = {
  PC: { fill: '#1F4AA0', textDay: '#1F4AA0', textNight: '#8FB4F2', markStudio: '#5B8BE6' },
  LIB: { fill: '#CF2A2F', textDay: '#A61B1B', textNight: '#FF8F88', markStudio: '#E0444A' },
  NDP: { fill: '#EF8B1D', textDay: '#8A4200', textNight: '#FFB25A', markStudio: '#EF8B1D' },
  SC: { fill: '#26753F', textDay: '#1F5E34', textNight: '#7FD69A', markStudio: '#3FA862' },
  OTH: { fill: '#5D6675', textDay: '#4A5260', textNight: '#B7BFCC', markStudio: '#8791A3' },
};

function assertReadable(T, label) {
  for (const k of ['fill', 'onFill', 'textDay', 'textNight', 'markStudio']) assert.match(T[k], /^#[0-9A-F]{6}$/i, `${label}: ${k}`);
  assert.ok(contrast(T.onFill, T.fill) >= 4.5, `${label}: text on the fill ${contrast(T.onFill, T.fill).toFixed(2)}`);
  for (const g of DAY_TEXT) assert.ok(contrast(T.textDay, g) >= 4.5, `${label}: name on ${g} ${contrast(T.textDay, g).toFixed(2)}`);
  for (const g of DARK) {
    assert.ok(contrast(T.textNight, g) >= 4.5, `${label}: name at night on ${g} ${contrast(T.textNight, g).toFixed(2)}`);
    assert.ok(contrast(T.markStudio, g) >= 3, `${label}: mark on ${g} ${contrast(T.markStudio, g).toFixed(2)}`);
  }
}

test('the five fixed parties carry the style bible values, and every one of them reads', () => {
  for (const [id, want] of Object.entries(FIXED)) {
    const T = PARTY_TOKENS[id];
    for (const [k, v] of Object.entries(want)) assert.equal(T[k], v, `${id} ${k}`);
    assert.equal(T.onFill, id === 'NDP' ? '#1B1A17' : '#FFFFFF', `${id}: orange carries ink, the rest white`);
    assertReadable(T, id);
    assert.equal(tokensOf(id, '#000000'), T, `${id}: the fixed values win over any colour`);
  }
});

test('fifty random colours, and the awkward ones, all come out readable on every ground', () => {
  const r = rng('partytokens');
  const hex = () => '#' + Array.from({ length: 3 }, () => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('');
  const colours = Array.from({ length: 50 }, hex).concat(['#FFFFFF', '#000000', '#FFFF00', '#00FF00', '#0000FF', '#FF00FF', '#808080', '#E8D44D', '#7FD8E8']);
  for (const c of colours) assertReadable(partyTokens(c), c);
});

test('a party founded in play is registered with its four values; util re-exports the same function', () => {
  assert.equal(fromUtil, partyTokens);
  const P = registerParty('REFORM', { name: 'Reform', colour: '#2E8B57' });
  assert.ok(P.tokens, 'registerParty attaches the tokens');
  assert.deepEqual(P.tokens, partyTokens('#2E8B57'));
  assertReadable(PARTY.REFORM.tokens, 'REFORM');
  assert.equal(partyTokens('not a colour').fill, partyTokens('#6B5B95').fill, 'a bad colour falls back to violet');
});
