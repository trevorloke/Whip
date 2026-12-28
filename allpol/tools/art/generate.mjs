// Build-time picture generator, for the day a provider key exists (design/REALISM-PLAN.md, section 7). Nothing waits for
// it: the pictures in the game are real photographs, renders and prints made on our own machine. Reads
// tools/art/prompts.json and asks one image provider for each chosen slot, saving <id>.png|jpg|webp (by the bytes' real type) in a folder OUTSIDE the repository. Nothing it
// makes is committed directly: a person reviews every file at full size, then tools/art/import.mjs crops, sizes and
// lists it in the index with reviewed:false until the review is recorded.
//
// prompts.json holds only the slots a generated picture may fill. A slot that shows a real place has no prompt, because
// a real building is only ever a real photograph; a prompt that names or describes one is refused here as well. The
// portraits have their own prompts and their own reviews (tools/art/prompts.local.json) and are not made by this tool.
//
//   node tools/art/generate.mjs --out /some/folder [--ids a,b] [--family plate|wire|ink] [--provider gemini|openai|xai] [--dry-run]
//
// --dry-run prints every prompt whole with its sha256 and stops there: no key is needed, no request is made, nothing
// is written and nothing is spent.
//
// The provider is the one named, else the first of gemini, openai, xai whose key (GEMINI_API_KEY, OPENAI_API_KEY,
// XAI_API_KEY) is in the environment. Keys are read from the environment only, never from a file, and never printed.
import { readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROVIDERS, available, generateImage, buildRequest } from './providers.mjs';
import { buildingHit } from './real-buildings.mjs';
import { FAMILY_BLOCKS } from '../../../functions/allpol/api/_lib/art/style.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');

export function parseArgs(argv) {
  const o = { ids: null, family: null, provider: null, out: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') o.dryRun = true;
    else if (a === '--ids') o.ids = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--family') o.family = argv[++i];
    else if (a === '--provider') o.provider = argv[++i];
    else if (a === '--out') o.out = argv[++i];
    else throw new Error(`unknown argument: ${a}`);
  }
  return o;
}

/** The subject of a job: its prompt without the family's fixed blocks (null when the blocks are not the ones in style.js). */
export function subjectOf({ family, prompt }) {
  const b = FAMILY_BLOCKS[family];
  return b && prompt.startsWith(b.prefix) && prompt.endsWith(b.suffix) ? prompt.slice(b.prefix.length, prompt.length - b.suffix.length) : null;
}
const promptHash = (p) => createHash('sha256').update(p).digest('hex');
const real = (p) => { try { return realpathSync(p); } catch { return path.resolve(p); } };
/** True when `dir` is inside the repository checkout (generated files never land there directly). */
export const insideRepo = (dir) => { const d = real(dir), r = real(REPO); return d === r || d.startsWith(r + path.sep); };

export async function main(argv = process.argv.slice(2), { env = process.env, log = console.log, fetchImpl = fetch } = {}) {
  const o = parseArgs(argv);
  const all = JSON.parse(readFileSync(path.join(HERE, 'prompts.json'), 'utf8'));
  let jobs = all;
  if (o.ids) { const want = new Set(o.ids); jobs = jobs.filter((p) => want.has(p.id)); for (const id of want) if (!all.some((p) => p.id === id)) throw new Error(`no prompt for ${id}: a slot without one shows a real place, which is only ever a real photograph, or does not exist`); }
  if (o.family) jobs = jobs.filter((p) => p.family === o.family);
  for (const p of jobs) {
    const subject = subjectOf(p);
    if (subject === null) throw new Error(`${p.id}: the prompt is not in the style of functions/allpol/api/_lib/art/style.js`);
    const hit = buildingHit(subject);
    if (hit) throw new Error(`${p.id}: the prompt asks for a real building (${hit})`);
  }
  if (o.provider && !PROVIDERS[o.provider]) throw new Error(`unknown provider: ${o.provider} (gemini, openai or xai)`);
  const have = available(env);
  const provider = o.provider || have[0] || null;
  if (!o.dryRun) {
    if (!o.out) throw new Error('--out <folder outside the repository> is required');
    if (insideRepo(o.out)) throw new Error('--out must be outside the repository: generated files are reviewed before import');
    if (!provider || !have.includes(provider)) throw new Error(`no key for ${provider || 'any provider'}: set ${(o.provider ? [PROVIDERS[o.provider].key] : Object.values(PROVIDERS).map((p) => p.key)).join(', ')} in the environment`);
  }
  log(`${jobs.length} picture${jobs.length === 1 ? '' : 's'}, provider ${provider || 'none'}${o.dryRun ? ' (dry run)' : ''}`);
  const done = [];
  for (const job of jobs) {
    if (o.dryRun) {
      // what would be sent, without the key
      const req = provider ? buildRequest(provider, job, { key: '<key>', base: env[PROVIDERS[provider].baseVar] }) : null;
      log(`${job.id}  ${job.family} ${job.aspect}  sha256 ${promptHash(job.prompt)}${req ? `  → ${new URL(req.url).host}` : ''}\n  ${job.prompt}`);
      continue;
    }
    try {
      const img = await generateImage(provider, job, { env, fetchImpl });
      mkdirSync(o.out, { recursive: true });
      const file = path.join(o.out, `${job.id}.${img.ext}`);
      writeFileSync(file, img.bytes);
      done.push({ id: job.id, file, provider, promptHash: promptHash(job.prompt) });
      log(`${job.id}  saved ${path.basename(file)} (${img.bytes.length} bytes)`);
    } catch (e) {
      log(`${job.id}  not made: ${e.kind || 'error'} from ${e.provider || provider}`);
    }
  }
  if (!o.dryRun && done.length) {
    writeFileSync(path.join(o.out, 'generated.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), tool: done[0].provider, files: done.map(({ id, provider: p, promptHash: ph }) => ({ id, tool: `${p}:${PROVIDERS[p].model}`, promptHash: ph })) }, null, 1));
  }
  return done;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
