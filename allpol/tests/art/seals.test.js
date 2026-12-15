// The offices' seals (art/seals.js): original drawings, one ink each, announced by name, with no lettering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import { contrast } from '../../art/tokens.js';

test('nine seals, each a single-ink drawing on bond with its office named for a screen reader', () => {
  assert.deepEqual([...A.SEAL_IDS].sort(), ['auditor', 'bank', 'clerk', 'court', 'elections', 'library', 'rideau', 'statcan', 'uplands']);
  const drawn = new Set();
  for (const k of A.SEAL_IDS) {
    const svg = A.seal(k, { size: 40 });
    assert.match(svg, /^<svg [^>]*role="img" aria-label="Seal: [^"]+"/, k);
    assert.doesNotMatch(svg, /<text|<image|NaN|undefined|url\(/, `${k}: no lettering, no pictures`);
    const inks = new Set([...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== 'none' && v !== '#FBF8EF'));
    assert.deepEqual([...inks], [A.SEALS[k].ink], `${k}: one ink`);
    assert.ok(contrast(A.SEALS[k].ink, '#FBF8EF') >= 7, `${k}: the ink reads on bond`);
    drawn.add(svg.replace(/#[0-9A-F]{6}/g, '').replace(/ap-seal--\w+|aria-label="[^"]+"/g, ''));
  }
  assert.equal(drawn.size, A.SEAL_IDS.length, 'no two seals share a drawing');
  assert.equal(A.seal('nope'), '');
});

test('posting offices find their seal; people do not', () => {
  assert.equal(A.sealKeyOf('fic_office_boc_office'), 'bank');
  assert.equal(A.sealKeyOf('fic_office_scc_registrar'), 'court');
  assert.equal(A.sealKeyOf('fic_office_of_the_clerk'), 'clerk');
  assert.equal(A.sealKeyOf('fic_office_government_house'), 'rideau');
  assert.equal(A.sealKeyOf('fic_office_chief_electoral_officer'), 'elections');
  assert.equal(A.sealKeyOf('fic_office_auditor_general'), 'auditor');
  assert.equal(A.sealKeyOf('fic_library_research'), 'library');
  assert.equal(A.sealKeyOf('fic_office_statcan_prices'), 'statcan');
  assert.equal(A.sealKeyOf('fic_office_yow_desk'), 'uplands');
  assert.equal(A.sealKeyOf('fic_bank_pym'), null);
  assert.equal(A.sealKeyOf('npc_joe_clark'), null);
  assert.equal(A.sealKeyOf(''), null);
  assert.match(A.letterhead('bank'), /class="ap-letterhead-office"[^>]*><svg[\s\S]*<b>Bank of Canada<\/b><span>234 Wellington Street, Ottawa<\/span>/);
});
