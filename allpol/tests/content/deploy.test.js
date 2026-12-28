// The deploy (Cloudflare Pages): the headers file is in the deploy output, and the page asks for a reload when a
// module fails to load (the likely cause of an unreproducible start error right after a deploy).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));

test('_headers sits in the deploy output and makes every AllPol file revalidate', () => {
  const toml = readFileSync(path.join(REPO, 'wrangler.toml'), 'utf8');
  const out = (toml.match(/^pages_build_output_dir\s*=\s*"([^"]+)"/m) || [])[1];
  assert.ok(out, 'wrangler.toml names the deploy output');
  const file = path.join(REPO, out, '_headers');
  assert.ok(existsSync(file), `${file} is in the deploy output`);
  const rules = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  const at = rules.findIndex((l) => /^\/allpol\/\*\s*$/.test(l));
  assert.ok(at >= 0, 'a rule for /allpol/*');
  const hdr = rules.slice(at + 1).filter((l) => /^\s/.test(l)).map((l) => l.trim());
  assert.ok(hdr.some((h) => /^Cache-Control:\s*no-cache, must-revalidate$/i.test(h)), hdr.join(' | '));
});

test('index.html loads the game with a dynamic import that falls back to a reload card', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  // the sources, or in a release commit the build made from them (tools/build/release.mjs)
  assert.match(html, /import\('\.\/(ui\/app|dist\/app-[A-Z0-9]{8})\.js'\)\.then\(\(m\) => m\.boot\(\)\)\.catch\(updated\)/);
  assert.match(html, /AllPol was updated/);
  assert.doesNotMatch(html, /^import \{ boot \}/m, 'no static import that would fail with a blank page');
});
