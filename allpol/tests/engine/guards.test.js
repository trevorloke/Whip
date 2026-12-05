// The forbidden-call grep and the import guard (ARCH §0, §13.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(m?js)$/.test(f) ? [p] : []; }) : []);
const code = (f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const imports = (f) => [...readFileSync(f, 'utf8').matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] || m[2]);

test('no Math.random, Date.now or argument-less new Date() in engine/', () => {
  for (const f of walk(join(ROOT, 'engine'))) {
    const c = code(f);
    assert.ok(!/Math\.random\s*\(/.test(c), `${f} uses Math.random`);
    assert.ok(!/Date\.now\s*\(/.test(c), `${f} uses Date.now`);
    assert.ok(!/new Date\(\s*\)/.test(c), `${f} uses new Date()`);
  }
});
test('engine/ never imports art/, ui/ or gm-prompts/ (nor design/)', () => {
  for (const f of walk(join(ROOT, 'engine'))) for (const m of imports(f)) assert.ok(!/(^|\/)(art|ui|gm-prompts|design)\//.test(m), `${f} imports ${m}`);
});
test('ui/ and art/ never import gm-prompts/; art/ imports only engine/ids.js from engine/', () => {
  for (const f of walk(join(ROOT, 'ui'))) for (const m of imports(f)) assert.ok(!/gm-prompts\//.test(m), `${f} imports ${m}`);
  for (const f of walk(join(ROOT, 'art'))) for (const m of imports(f)) {
    assert.ok(!/gm-prompts\//.test(m), `${f} imports ${m}`);
    if (/engine\//.test(m)) assert.ok(/engine\/ids\.js$/.test(m), `${f} imports ${m}`);
  }
});
test('engine modules are static ES modules (no require, no build step)', () => {
  for (const f of walk(join(ROOT, 'engine'))) assert.ok(!/\brequire\s*\(/.test(code(f)), `${f} uses require`);
});
