// The offices' seals (art/seals.js): an emboss with the office's letters in it and no drawing, announced by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import { readFileSync } from 'node:fs';
import { contrast } from '../../art/tokens.js';

test('nine marks, the letters of its office pressed into the paper, with the office named for a screen reader', () => {
  assert.deepEqual([...A.SEAL_IDS].sort(), ['auditor', 'bank', 'clerk', 'court', 'elections', 'library', 'rideau', 'statcan', 'uplands']);
  for (const k of A.SEAL_IDS) {
    const html = A.seal(k, { size: 40 });
    assert.match(html, /^<span class="m-emboss" [^>]*role="img" aria-label="Seal: [^"]+"[^>]*><b aria-hidden="true">[A-Z]{2,3}<\/b><\/span>$/, `${k}: a ring with its letters in it, never a blank one`);
    assert.ok(html.includes(A.SEALS[k].name), k);
    assert.doesNotMatch(html, /<svg|<image|NaN|undefined|url\(/, `${k}: nothing is drawn`);
    assert.ok(contrast(A.SEALS[k].ink, '#FBF8EF') >= 7, `${k}: the letterhead's ink reads on bond`);
  }
  assert.equal(A.seal('nope'), '', 'nobody else has a seal');
});

test('the ring is pressed, not printed: light and shade only, no colour of its own', () => {
  const css = readFileSync(new URL('../../ui/styles/material.css', import.meta.url), 'utf8');
  const rule = css.match(/\.m-emboss \{([^}]*)\}/);
  assert.ok(rule, 'material.css has the emboss');
  assert.doesNotMatch(rule[1], /border:\s*\d/, 'no outline');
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
  assert.match(A.letterhead('bank'), /class="ap-letterhead-office"[^>]*><div><b>Bank of Canada<\/b><span>234 Wellington Street, Ottawa<\/span>/);
});
