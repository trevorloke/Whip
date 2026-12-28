// Local generation (batch A3): the recipe and the prompt file that tools/art/localgen.py reads.
// The recipe names .safetensors weights only, each with a sha256; the script refuses anything else.
// Every prompt is a fixed string, inside the model's token limit, made only of plain words from the list below,
// names nobody, and carries a negative line. Nothing here runs the model: the measurements are in
// design/realism/progress/A3.md and in the recipe's "measured" block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_REAL } from '../../tools/real-names.mjs';
import { buildingHit } from '../../tools/art/real-buildings.mjs';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const recipe = JSON.parse(read('tools/art/localgen.json'));
const prompts = JSON.parse(read('tools/art/prompts.local.json'));
const script = read('tools/art/localgen.py');
const all = Object.entries(prompts.sets).flatMap(([set, items]) => items.map((it) => ({ set, ...it })));
const portraits = all.filter((p) => p.presents);

// The closed vocabulary. A new word in a prompt is added here on purpose, by a person who has read it:
// plain words for age, hair, clothing, rooms and the look. Never a name of a person, a place, a building or a brand.
const WORDS = new Set(`a african afro american and arms at available back backdrop badge bald balding banner bare beard black blazer blouse bobbed bouffant
bow brown bun canada car cardigan cartoon cat celebrity chairs chinese clean close collar colour combed corduroy crew crowd
curled curly cut dark deformed digital dress drooping empty extra eye face fair famous fashion feathered fifties film
fingers forties framed full glamour glasses grain grey greying hair hands headshot heavy her his illustration in
indian jacket knit knitted lapels large late leather length letters light lined logo long low makeup man meeting metal mm
model modern moustache muted narrow native necklace neckline oak official old olive over panelled parted parting pearl people
permed person photograph piece pin placard plaid plain plastic politician portrait press reading receding render
rimmed room safari set shaggy shaven shirt short shoulder shoulders side sideburns sign sixties skin small south asian smartphone
smooth soft straight striped stubble studio suit sweater swept table tall teenager temples text the thick thin
thinning thirties three tie trimmed turtleneck tweed twinset up vest watermark wavy white wide windows wire with woman
wood wool year young youthful
actor aviator broad bushy curtain english head messy tilted dutch ears french german going greek irish italian middle scottish to ukrainian waves
an above across along apartment around away barn behind benches beside blue boarded boats brick buildings burner burnt cabbages cabinets cables camera canvas cargo cars ceiling city classroom cluster coat
community construction control corner corridor country courtroom cranes crates deep desk desks dim dock doors drawer dusk factory faded falling far fence few field fields filing fishing flag flash flat flooded floor
focus fog folders folding forest frame freight from front frozen glowing ground hall hanging harbour heaps high highway hills hooks horizon house houses huge laid lamp lamps lane lectern lights logs lot mail map
marching market microphones monitors muddy new news night nursery of oil on one open orange out paper parked pedestal pipe pleated poles posts potatoes quiet rail railing railway red refinery rising road roofs round row
rows runway sacks sawmill scale school screen sections seen ship shop shore sky smoke smokestacks snow snowy sorting spruce stacks stage stall standing steam steel still storm street studs switches telephone television
tied towers town tracks tractor transmission trees two under voltage wall water weathered wet wheat wooden yard yellow airport`.split(/\s+/));

const pieces = (s) => s.match(/[a-z]+|\d+|[^\sa-z\d]/g) || [];
const words = (s) => s.match(/[a-z]+/g) || [];

test('the recipe names safetensors weights only, each pinned and hashed', () => {
  assert.equal(recipe.v, 1);
  const models = Object.entries(recipe.models);
  assert.ok(models.length >= 1 && recipe.models.portrait, 'a portrait model is chosen');
  for (const [name, m] of models) {
    for (const part of [m.checkpoint, m.vae].filter(Boolean)) {
      assert.match(part.file, /\.safetensors$/, `${name}: ${part.file} is a .safetensors file`);
      assert.doesNotMatch(part.file, /\.(bin|ckpt|pt|pth|pkl)$/);
      assert.match(part.sha256, /^[0-9a-f]{64}$/, `${name}: ${part.file} has a sha256`);
      assert.match(part.revision, /^[0-9a-f]{40}$/, `${name}: ${part.file} is pinned to a revision`);
      assert.ok(part.repo && part.licence && /^https:\/\//.test(part.licence_url) && /^https:\/\//.test(part.source), `${name}: source and licence recorded`);
      assert.ok(Number.isInteger(part.bytes) && part.bytes > 1e6);
      for (const f of part.config_files || []) assert.match(f, /\.(json|txt)$/);
    }
    for (const f of m.config.files) assert.match(f, /\.(json|txt)$/, `${name}: ${f} is a text config, never weights`);
    assert.equal(m.settings.dtype, 'bfloat16');
    assert.ok(m.settings.steps >= 8 && m.settings.steps <= 40 && m.settings.guidance >= 1 && m.settings.guidance <= 9);
    assert.ok(['sd15', 'sdxl'].includes(m.family));
  }
  assert.equal(new Set(models.flatMap(([, m]) => [m.checkpoint.sha256, m.vae && m.vae.sha256].filter(Boolean))).size >= 1, true);
});

test('the script refuses pickle files, works offline and takes the render lock', () => {
  assert.match(script, /torch\.load = no_pickle/, 'torch.load is replaced by a refusal');
  assert.match(script, /if not path\.endswith\('\.safetensors'\):\s*\n\s*die\(/, 'a path that is not .safetensors is refused');
  assert.match(script, /def weight_file\(rec, part\):[\s\S]{0,200}path = weight_path\(rec, part\)/, 'every file that is read goes through that refusal');
  assert.match(script, /got != part\['sha256'\]/, 'every weight file is checked against the recipe');
  assert.match(script, /use_safetensors=True/);
  assert.match(script, /HF_HUB_OFFLINE'\] = '1'/);
  assert.match(script, /torch\.autocast\('cpu', dtype=torch\.bfloat16\)/);
  assert.match(script, /with-render-lock/);
  assert.doesNotMatch(script, /pytorch_model|\.ckpt|allow_pickle|weights_only/, 'no pickle format is named anywhere');
  // prompts come from the file only: no prompt argument, nothing read from a person at run time
  assert.doesNotMatch(script, /add_argument\('--(prompt|negative|text)/);
  assert.doesNotMatch(script, /\binput\(|sys\.stdin/);
  assert.doesNotMatch(script, /api[_-]?key|token\s*=|Authorization/i, 'no key or token');
});

const HAS_PY = spawnSync('python3', ['-c', 'import json, hashlib, argparse'], { encoding: 'utf8' }).status === 0;
test('the script itself refuses a recipe that names a pickle file or leaves out a hash', { skip: HAS_PY ? false : 'python3 is not installed (SETUP.md section 8)' }, () => {
  const tool = fileURLToPath(new URL('tools/art/localgen.py', root));
  const dir = mkdtempSync(path.join(tmpdir(), 'localgen-'));
  const run = (rec) => {
    const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
    if (rec) { writeFileSync(path.join(dir, 'r.json'), JSON.stringify(rec)); env.LOCALGEN_RECIPE = path.join(dir, 'r.json'); } else delete env.LOCALGEN_RECIPE;
    return spawnSync('python3', [tool, 'check'], { encoding: 'utf8', env });
  };
  try {
    const good = run(null);
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /ok portrait .*\.safetensors/);
    for (const bad of ['diffusion_pytorch_model.bin', 'model.ckpt', 'weights.pt', 'model.safetensors.bin']) {
      const rec = structuredClone(recipe);
      rec.models.portrait.checkpoint.file = bad;
      const r = run(rec);
      assert.equal(r.status, 2, `${bad} must be refused`);
      assert.match(r.stderr, /refused: .* is not a \.safetensors file/);
    }
    const rec = structuredClone(recipe);
    rec.models.portrait.vae.sha256 = '';
    const r = run(rec);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /refused: .* has no sha256/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every prompt is inside the token limit', () => {
  const limit = prompts.token_limit;
  assert.ok(limit <= 75, 'the limit leaves room for the start and end marks of a 77-token window');
  assert.ok(all.length >= 25);
  for (const p of all) {
    assert.ok(Number.isInteger(p.tokens), `${p.set}/${p.id}: counted by localgen.py tokens --write`);
    assert.ok(p.tokens <= limit, `${p.set}/${p.id}: ${p.tokens} tokens`);
    // the recorded count cannot be stale: every word, number and mark is at least one token, and none is more than three
    const n = pieces(p.prompt).length;
    assert.ok(p.tokens >= n, `${p.set}/${p.id}: recorded ${p.tokens} tokens but the line has ${n} pieces; run localgen.py tokens --write`);
    assert.ok(p.tokens <= n * 3);
    assert.ok(n <= limit - 4, `${p.set}/${p.id}: ${n} pieces leaves no margin`);
  }
  for (const [name, line] of Object.entries(prompts.negative)) {
    const t = prompts.negative_tokens[name];
    assert.ok(Number.isInteger(t) && t <= limit && t >= pieces(line).length, `negative ${name}: ${t} tokens`);
  }
});

test('every prompt carries a negative line that excludes what a prompt cannot', () => {
  for (const p of all) {
    const neg = prompts.negative[p.negative];
    assert.ok(neg, `${p.set}/${p.id}: negative "${p.negative}" exists`);
    for (const w of ['text', 'letters', 'logo', 'watermark', 'cartoon', 'illustration', 'render']) assert.ok(words(neg).includes(w), `${p.id}: negative excludes ${w}`);
    if (p.presents) {
      for (const w of ['celebrity', 'famous person', 'politician', 'modern', 'badge', 'pin', 'glamour']) assert.ok(neg.includes(w), `${p.id}: negative excludes ${w}`);
      if (p.age_band !== '30 to 39') assert.ok(/\byoung\b/.test(neg) && /\byouthful\b/.test(neg), `${p.id}: an older sitter excludes young`);
    } else {
      for (const w of ['people', 'face', 'sign', 'banner']) assert.ok(words(neg).includes(w), `${p.id}: a place excludes ${w}`);
    }
  }
});

test('no prompt names a person, a place, an outlet or the project', () => {
  const people = [];
  for (const f of ['data/npcs-core.json', 'data/npcs-mps.json']) people.push(...JSON.parse(read(f)).map((x) => x.name));
  people.push(...JSON.parse(read('data/npcs-fictional.json')).people.map((x) => x.name));
  assert.ok(people.length > 300);
  const lines = [...all.map((p) => [`${p.set}/${p.id}`, p.prompt]), ...Object.entries(prompts.negative).map(([k, v]) => [`negative ${k}`, v])];
  for (const [id, line] of lines) {
    assert.match(line, /^[a-z0-9 ,-]+$/, `${id}: lower-case plain words only`);
    for (const w of words(line)) assert.ok(WORDS.has(w), `${id}: "${w}" is not in the vocabulary`);
    const flat = ` ${words(line).join(' ')} `;
    for (const name of people) {
      const n = (name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]+/g) || []).join(' ');
      assert.ok(!flat.includes(` ${n} `), `${id} names ${name}`);
    }
    for (const name of ALL_REAL) if (name.split(/\s+/).length >= 2) assert.ok(!flat.includes(` ${name.toLowerCase()} `), `${id} names ${name}`);
    assert.doesNotMatch(line, /allpol|whip|https?:|www\./);
  }
  // a real building is only ever a real photograph
  for (const p of all) assert.equal(buildingHit(p.prompt), null, `${p.set}/${p.id} asks for a real building`);
  // nothing in the positive line asks for lettering, and nobody is asked to look like anybody
  for (const p of all) assert.doesNotMatch(p.prompt, /\b(text|letters?|lettering|sign|logo|caption|headline|named?|looks? like|resembl)/, `${p.set}/${p.id}`);
});

// A word for where a sitter's family comes from stands beside the second "man" or "woman" (batch A7): the model ignores
// "dark skin" and "brown skin" in a black and white print, and a sheet of forty faces is not balanced without it. The
// pool (batch A11) says it of every sitter: without it the model gives the same light-skinned face again and again.
test('a portrait prompt says age and sex first and twice, and ends with the look', () => {
  const tail = ', 1979 official portrait photograph, plain grey studio backdrop, soft light, black and white film, grain';
  const decade = { '30 to 39': 'thirties', '40 to 49': 'forties', '50 to 59': 'fifties', '60 and over': 'sixties' };
  for (const p of portraits) {
    assert.ok(['man', 'woman'].includes(p.presents));
    const [first, second, third, fourth] = p.prompt.split(',');
    assert.ok(new RegExp(`^${p.presents} in (his|her) (late )?${decade[p.age_band]}$`).test(first), `${p.id}: opens with age and sex`);
    assert.equal(`${third},${fourth}`, ' headshot, face close-up', `${p.id}: the framing follows the age and sex`);
    const age = Number((second.match(/a (\d+) year old (?:black african |indian |south asian |chinese |native american |scottish |irish |french |italian |ukrainian |german |dutch |greek |english )?(man|woman)$/) || [])[1]);
    assert.ok(age, `${p.id}: says the age and sex a second time`);
    const [lo, hi] = p.age_band === '60 and over' ? [60, 79] : p.age_band.split(' to ').map(Number);
    assert.ok(age >= lo && age <= hi, `${p.id}: ${age} is in ${p.age_band}`);
    assert.equal((p.prompt.match(new RegExp(`\\b${p.presents}\\b`, 'g')) || []).length, 2);
    assert.ok(!new RegExp(`\\b${p.presents === 'man' ? 'woman' : 'man'}\\b`).test(p.prompt));
    assert.ok(p.prompt.endsWith(tail), `${p.id}: the look comes last`);
    assert.ok(Number.isInteger(p.seed), `${p.id}: a fixed seed`);
  }
});

test('ids and seeds are unique, and the measuring grid is two sexes by four ages by two looks', () => {
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (const items of Object.values(prompts.sets)) assert.equal(new Set(items.map((p) => p.seed)).size, items.length);
  const grid = prompts.sets.grid16;
  assert.equal(grid.length, 16);
  assert.equal(new Set(grid.map((p) => `${p.presents}|${p.age_band}|${p.look}`)).size, 16);
  for (const sex of ['man', 'woman']) for (const band of ['30 to 39', '40 to 49', '50 to 59', '60 and over']) assert.equal(grid.filter((p) => p.presents === sex && p.age_band === band).length, 2);
});
