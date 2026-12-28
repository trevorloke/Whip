// What may be tracked in the repository (realism plan, section 10; style bible 2, section 13). Masters, soundfonts,
// scene files and model weights stay outside it: no .wav, .sf2, .blend, .safetensors, .bin, .ckpt, .pt or .pth is
// ever tracked. No tracked file is over 2 MB outside allpol/assets, and none is over 20 MB anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { statSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const FORBIDDEN = ['wav', 'sf2', 'blend', 'safetensors', 'bin', 'ckpt', 'pt', 'pth'];
const MB = 1024 * 1024;

function tracked() {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * MB });
  return out.split('\0').filter(Boolean);
}

test('no master, soundfont, scene file or model weight is tracked', () => {
  const files = tracked();
  assert.ok(files.length > 100, `${files.length} tracked files read`);
  const re = new RegExp(`\\.(${FORBIDDEN.join('|')})$`, 'i');
  assert.deepEqual(files.filter((f) => re.test(f)), [], 'these are kept outside the repository');
});

test('no tracked file is over 2 MB outside allpol/assets, and none is over 20 MB anywhere', () => {
  const big = [];
  for (const f of tracked()) {
    const full = path.join(REPO, f);
    if (!existsSync(full)) continue; // deleted in the working tree, not yet committed
    const size = statSync(full).size;
    const cap = f.startsWith('allpol/assets/') ? 20 * MB : 2 * MB;
    if (size > cap) big.push(`${f}: ${size} bytes (the cap is ${cap})`);
  }
  assert.deepEqual(big, []);
});

test('.gitignore keeps the forbidden kinds out of a careless git add', () => {
  const lines = readFileSync(path.join(REPO, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
  for (const ext of FORBIDDEN) assert.ok(lines.includes(`*.${ext}`), `.gitignore lists *.${ext}`);
});
