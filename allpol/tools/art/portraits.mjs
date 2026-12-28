// The portrait library: file prints of invented people (style bible 2, section 7; the portraits seam in
// design/realism/batches.json). Real people are never here: an id that starts with npc_ is refused everywhere.
//
//   node tools/art/portraits.mjs build --run DIR [--set fictional] [--only id,id] [--assets <dir>]
//   node tools/art/portraits.mjs index [--check] [--assets <dir>]
//   node tools/art/portraits.mjs cuts [--assets <dir>]
//   node tools/art/portraits.mjs check [--assets <dir>]
//   node tools/art/portraits.mjs sheet --out SHEET.jpg [--run DIR] [--set fictional] [--cols 6] [--size 256] [--plain]
//   node tools/art/portraits.mjs review --name "A. Reviewer" [--set fictional] [--only id,id] [--delete id,id --why "reason"]
//                                       [--likeness passed]
//
// The ledger, tools/art/portraits.json, is the record of the two reviews: for every set, which candidate of which
// prompt set was kept for which portrait id, where the eyes are (the crop is placed by hand), what the face shows
// (the attributes the plan records) and who looked at it; and every candidate that was deleted, with the reason.
//   { "v": 1, "library": "on" | "off", "reviews": [{ "name", "what", "date" }],
//     "name_families": { "british": ["Fraser", ...], ... },   (every surname of data/names.json, in one family each)
//     "sets": { "<set>": { "prompt_sets": ["fic25"], "counts": { "generated", "kept", "deleted" },
//       "kept": [{ "id", "candidate", "prompt_set", "eyes": [x, y], "head", "title", "presents", "age_band", "hair",
//                  "glasses", "facial_hair", "complexion", "reviewed_by": ["First", "Second"],
//                  "owner_likeness_review": "pending" }],
//                  (player and pool sets only, when the face reads one band from the one its prompt asked:
//                  "rebanded": "asked 40 to 49; reads in his fifties", and "age_band" is the band it reads as)
//                  ("tone": "face": the print is set by the skin, not by the whole picture, so that a face is as dark
//                  in the print as it is in the picture; every new portrait takes it)
//                  (pool set only: "names": ["british", "french"], the families of surnames the print can carry, for
//                  whoever gives prints to people; "note": what a reviewer wants remembered about the print)
//       "for_pool": [{ ...an entry as in "kept", "taken_out": "why" }],   (a good print that left a full cell of this
//                  set to make room; it keeps its reviews, is not built, and is A11's to take into the pool set)
//                  (pool set only: "from_player": "<the id it had there>" on a kept entry that came from that list; its
//                  candidate is counted under the player set, which generated it)
//       "deleted": { "<candidate>": "why" }, "without": { "<id>": "why this person has no print" },
//       "pending": ["<prompt set>/<candidate>"] } } }       (prompts of a queued job whose picture is not made yet)
//
// build   For each kept portrait of the set: the candidate's PNG in the run directory (tools/art/localgen.py run)
//         gets the file-print treatment (tools/art/treat.py fileprint, with the softening and grain the recipe gives
//         for a generated face) at 512x640 and 256x320, and is encoded as one-channel AVIF through the importer:
//             assets/portraits/<id>-512.<hash8>.avif, assets/portraits/<id>-256.<hash8>.avif
//             assets/portraits/items/<id>.json   (attributes, model, checkpoint, prompt hash, seed, both reviewers)
//         Then the index is rebuilt. A portrait without two different reviewers in the ledger is not built: a face
//         reaches the repository only after two people have looked at it. A portrait of the set that the ledger no
//         longer keeps is removed. Afterwards run node tools/credits/build.mjs.
// index   Writes assets/portraits/index.json from the records. Generated: never edited or merged by hand.
//             {"v":1,"enabled":true,"portraits":{
//             "<id>":{"set","presents","age_band","hair","glasses","facial_hair","complexion",
//                     "files":{"256":"<id>-256.<hash8>.avif","512":"<id>-512.<hash8>.avif"},"w":512,"h":640,"avg",
//                     "credit":{"author","licence"}},      (the full credit is in the record and in assets/credits.json)
//             ...}}
//         "enabled" is true only when there is at least one portrait, every record carries two different reviewers
//         and the ledger's "library" says "on". The owner's one word: set "library" to "off" and run this again.
//             A print of the pool also has "names": the families of surnames it can carry (never shown to a player).
//             A portrait with a byline cut also has "cut": {"file","w","h"}: one halftone, shown at half its width.
// cuts    The byline cuts, after build: for each authored press person, and for every print of the pool (the game gives
//         one to a weekly's editor or a phone-in host), the delivered 512x640 print inside its border as a baked halftone,
//             assets/portraits/<id>-cut-240.<hash8>.avif
//         A cut is remade only when its print has changed. Then the index is rebuilt.
// check   Everything wrong with the library, as plain sentences; exit 1 when there is anything.
// review  Records a reviewer's pass in the ledger: the name is added to every kept portrait of the set (or to the
//         ids given with --only, the ones on the reviewer's sheet); the ids given with --delete are moved to the
//         deleted list with the reason. --likeness passed records the owner's likeness review, which every kept
//         face carries as owner_likeness_review ("pending" until the owner has seen the contact sheet). Then run build.
// sheet   A contact sheet. With --run: the kept candidates of the ledger, treated from the run directory (the sheet
//         a second reviewer is given, before anything is built). Without: every portrait in the index, from the
//         delivered files (the owner's sheet). --plain leaves the ids off. The sheet is written where --out says:
//         outside the repository.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLPOL, GENERATED, pretty, problems as recordProblems } from '../credits/lib.mjs';
import { importPicture, checkFiles, hash8 } from './import.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const LEDGER = path.join(HERE, 'portraits.json');

export const SETS = ['fictional', 'player', 'pool'];
export const PRESENTS = ['man', 'woman'];
export const AGE_BANDS = ['30 to 39', '40 to 49', '50 to 59', '60 and over'];
export const HAIR = ['dark', 'brown', 'fair', 'grey', 'white', 'bald'];
export const FACIAL_HAIR = ['none', 'moustache', 'beard'];
export const COMPLEXIONS = [1, 2, 3, 4, 5];
// No tool and no builder can say that a face recalls nobody: that check is the owner's, on a contact sheet, before
// anything reaches main. Every kept face says where that stands, in the ledger and in its record.
export const LIKENESS = ['pending', 'passed'];
/** The delivered sizes and their byte caps (one-channel AVIF). */
export const SIZES = [{ w: 512, h: 640, cap: 26000 }, { w: 256, h: 320, cap: 6500 }];
// Which surnames a print of the pool can carry, so that the game does not hand a face to a name the eye would object to.
// It is about surnames and nothing else: it is never shown to a player, and nothing in the game says what a face "is".
// The ledger's "name_families" says which surnames of data/names.json belong to each word.
export const NAME_FAMILIES = ['british', 'french', 'germanic', 'nordic', 'slavic', 'italian', 'greek', 'portuguese', 'jewish', 'chinese', 'japanese', 'south_asian', 'northern'];
/** The byline cut: a halftone baked at twice the width it is shown at (120 CSS px), never resized by the browser. */
export const CUT = { w: 240, h: 300, pitch: 4, cap: 9000, quality: 42 };
const PRESS_KINDS = ['reporter', 'media'];
const CUT_NOTE = ' A byline cut: the same print, inside its border, as a baked halftone.';
export const QUALITY = 58;       // measured: about 11 kB at 512x640 and 5 kB at 256x320, grain kept

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const has = (v) => typeof v === 'string' && v.trim().length > 0;
const two = (by) => new Set((Array.isArray(by) ? by : []).filter(has)).size >= 2;
const sha256 = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

/** The age band a person of that age belongs to (a print never ages: the age when the file was opened). */
export function ageBand(age) {
  if (!(age >= 0)) return null;
  return age < 40 ? '30 to 39' : age < 50 ? '40 to 49' : age < 60 ? '50 to 59' : '60 and over';
}

/** Everything wrong with one portrait's attributes, as plain sentences. */
export function attributeProblems(a, where = a.id || '(portrait)') {
  const p = [];
  const at = `${where}: `;
  if (!has(a.id) || !/^[a-z0-9]+([-_][a-z0-9]+)*$/.test(a.id)) p.push(at + 'the id is lower-case letters, digits, hyphens and underscores');
  if (/^npc_/.test(String(a.id))) p.push(at + 'a real person never has a library portrait (an id that starts with npc_)');
  if (!SETS.includes(a.set)) p.push(at + `set ${JSON.stringify(a.set)} is not one of ${SETS.join(', ')}`);
  if (a.set === 'fictional' && !/^fic_/.test(String(a.id))) p.push(at + 'a portrait of the fictional set carries the id of its fic_ person');
  if (a.set !== 'fictional' && /^fic_/.test(String(a.id))) p.push(at + 'only the fictional set holds fic_ ids');
  if (!PRESENTS.includes(a.presents)) p.push(at + `presents ${JSON.stringify(a.presents)} is not man or woman`);
  if (!AGE_BANDS.includes(a.age_band)) p.push(at + `age_band ${JSON.stringify(a.age_band)} is not one of the four`);
  if (!HAIR.includes(a.hair)) p.push(at + `hair ${JSON.stringify(a.hair)} is not one of ${HAIR.join(', ')}`);
  if (typeof a.glasses !== 'boolean') p.push(at + 'glasses is true or false');
  if (!FACIAL_HAIR.includes(a.facial_hair)) p.push(at + `facial_hair ${JSON.stringify(a.facial_hair)} is not one of ${FACIAL_HAIR.join(', ')}`);
  if (!COMPLEXIONS.includes(a.complexion)) p.push(at + 'complexion is a step from 1 to 5');
  if (a.set === 'pool' ? !(Array.isArray(a.names) && a.names.length && new Set(a.names).size === a.names.length && a.names.every((n) => NAME_FAMILIES.includes(n))) : a.names !== undefined) p.push(at + 'a print of the pool, and no other, lists in "names" the families of surnames it can carry');
  if (a.presents === 'woman' && a.facial_hair !== 'none') p.push(at + 'a woman with facial hair is a missed brief');
  return p;
}

const ATTRS = ['set', 'presents', 'age_band', 'hair', 'glasses', 'facial_hair', 'complexion'];

/** The records under <assets>/portraits/items, sorted by id. */
export function readPortraitRecords(assets = path.join(ALLPOL, 'assets')) {
  const items = path.join(assets, 'portraits', 'items');
  return (existsSync(items) ? readdirSync(items).filter((n) => n.endsWith('.json')).sort() : []).map((n) => ({ name: n.replace(/\.json$/, ''), rec: read(path.join(items, n)) }));
}

/** Is the library switched on in the ledger? (The owner's one word.) */
export function libraryOn(ledgerFile = LEDGER) {
  try { return read(ledgerFile).library === 'on'; } catch { return false; }
}

/** The index as an object. Entries are sorted by id; a record for an npc_ id is never listed. */
export function portraitIndexOf(assets = path.join(ALLPOL, 'assets'), { on = libraryOn() } = {}) {
  const portraits = {};
  let reviewed = true;
  for (const { rec: r } of readPortraitRecords(assets)) {
    if (!has(r.id) || /^npc_/.test(r.id)) continue;
    const list = (Array.isArray(r.files) ? r.files : []).filter((f) => f && typeof f === 'object' && f.type !== 'webp');
    const cut = list.find((f) => f.layer === 'cut');
    const files = Object.fromEntries(list.filter((f) => !f.layer).sort((a, b) => a.w - b.w).map((f) => [String(f.w), f.file]));
    if (!Object.keys(files).length) continue;
    if (!two(r.reviewed_by)) reviewed = false;
    const e = {};
    for (const k of ATTRS) e[k] = r[k] === undefined ? null : r[k];
    if (Array.isArray(r.names)) e.names = r.names;
    Object.assign(e, { files, w: r.w, h: r.h, avg: r.avg || null, ...(cut ? { cut: { file: cut.file, w: cut.w, h: cut.h } } : {}), credit: { author: r.author, licence: r.licence_name || r.licence } });
    portraits[r.id] = e;
  }
  const ids = Object.keys(portraits).sort();
  return { v: 1, enabled: Boolean(on && reviewed && ids.length > 0), portraits: Object.fromEntries(ids.map((id) => [id, portraits[id]])) };
}

/** The index as text: one portrait a line. The empty library is the same bytes V0 committed. */
export function portraitIndexText(index) {
  const ids = Object.keys(index.portraits);
  if (!ids.length) return `{"v":${index.v},"enabled":${index.enabled},"portraits":{}}\n`;
  return `{"v":${index.v},"enabled":${index.enabled},"portraits":{\n${ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(index.portraits[id])}`).join(',\n')}\n}}\n`;
}

export function buildPortraitIndex({ assets = path.join(ALLPOL, 'assets'), check = false, ledger = LEDGER } = {}) {
  const file = path.join(assets, 'portraits', 'index.json');
  const index = portraitIndexOf(assets, { on: libraryOn(ledger) });
  const want = portraitIndexText(index);
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (!check && have !== want) { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, want); }
  return { same: have === want, count: Object.keys(index.portraits).length, enabled: index.enabled };
}

/** Everything wrong with the delivered library. */
export async function checkPortraits({ assets = path.join(ALLPOL, 'assets'), ledger = LEDGER } = {}) {
  const problems = [];
  const recs = readPortraitRecords(assets);
  for (const { name, rec } of recs) {
    if (rec.id !== name) problems.push(`portraits/items/${name}.json: the id inside is ${JSON.stringify(rec.id)}`);
    problems.push(...attributeProblems(rec, name), ...recordProblems(rec, `portraits/items/${name}.json`));
    if (!LIKENESS.includes(rec.owner_likeness_review)) problems.push(`${name}: owner_likeness_review is one of ${LIKENESS.join(', ')}`);
    if (rec.licence !== GENERATED) problems.push(`${name}: a library portrait is generated on our own machine; a photograph of a real person belongs to the people layer`);
    const sizes = (Array.isArray(rec.files) ? rec.files : []).filter((f) => !f.layer).map((f) => `${f.w}x${f.h}`).sort().join(' ');
    if (sizes !== SIZES.map((s) => `${s.w}x${s.h}`).sort().join(' ')) problems.push(`${name}: delivered as ${sizes || 'nothing'}, not 512x640 and 256x320`);
  }
  problems.push(...cutProblems(recs));
  const files = await checkFiles(assets, 'portraits');
  problems.push(...files.problems);
  const sharp = require('sharp');
  for (const { name, rec } of recs) for (const f of Array.isArray(rec.files) ? rec.files : []) {
    const file = path.join(assets, 'portraits', f.file);
    if (!existsSync(file)) continue;
    const st = await sharp(readFileSync(file)).stats();
    // a file print is one grey channel: every channel of the decoded picture is the same
    const means = st.channels.slice(0, 3).map((c) => c.mean);
    if (Math.max(...means) - Math.min(...means) > 0.6) problems.push(`${name}: ${f.file} is not a one-channel print`);
  }
  const indexFile = path.join(assets, 'portraits', 'index.json');
  const want = portraitIndexText(portraitIndexOf(assets, { on: libraryOn(ledger) }));
  if (!existsSync(indexFile)) problems.push('assets/portraits/index.json is missing: run node tools/art/portraits.mjs index');
  else if (readFileSync(indexFile, 'utf8') !== want) problems.push('assets/portraits/index.json is not what tools/art/portraits.mjs index writes: run it');
  return { problems, total: files.total, files: files.count, portraits: recs.length };
}

/** The ids whose records should carry a byline cut: the authored press people, and every print of the pool (a weekly's editor holds one). */
export function wantsCut(recs, peopleFile = path.join(ALLPOL, 'data', 'npcs-fictional.json')) {
  const press = new Set(read(peopleFile).people.filter((p) => PRESS_KINDS.includes(p.kind)).map((p) => p.id));
  return recs.map((r) => r.rec).filter((r) => r.set === 'pool' || press.has(r.id)).map((r) => r.id);
}

function cutProblems(recs) {
  const p = [];
  const want = new Set(wantsCut(recs));
  for (const { rec } of recs) {
    const cuts = (Array.isArray(rec.files) ? rec.files : []).filter((f) => f.layer);
    if (!want.has(rec.id)) { if (cuts.length) p.push(`${rec.id}: a byline cut belongs to the press and the pool only`); continue; }
    if (cuts.length !== 1 || cuts[0].layer !== 'cut' || cuts[0].w !== CUT.w || cuts[0].h !== CUT.h) { p.push(`${rec.id}: one byline cut at ${CUT.w}x${CUT.h}: run node tools/art/portraits.mjs cuts`); continue; }
    if (cuts[0].from !== printOf(rec).file) p.push(`${rec.id}: the byline cut was made from an earlier print: run node tools/art/portraits.mjs cuts`);
  }
  return p;
}
const printOf = (rec) => rec.files.find((f) => !f.layer && f.w === SIZES[0].w);

/** Bake the byline cuts: each is a halftone of the person's own delivered print, inside its white border. */
export async function buildCuts({ assets = path.join(ALLPOL, 'assets'), ledger = LEDGER, log = console.log } = {}) {
  const sharp = require('sharp');
  const py = python();
  if (!py) throw new Error('the halftone needs python3 with numpy and Pillow (SETUP.md section 8)');
  const recs = readPortraitRecords(assets);
  const want = new Set(wantsCut(recs));
  const dir = path.join(assets, 'portraits');
  const tmp = mkdtempSync(path.join(tmpdir(), 'cuts-'));
  let made = 0;
  try {
    for (const { name, rec } of recs) {
      const old = rec.files.filter((f) => f.layer);
      const print = printOf(rec);
      if (want.has(rec.id) ? old.length === 1 && old[0].from === print.file && old[0].w === CUT.w && old[0].h === CUT.h && existsSync(path.join(dir, old[0].file)) : !old.length) continue;
      for (const f of old) rmSync(path.join(dir, f.file), { force: true });
      rec.files = rec.files.filter((f) => !f.layer);
      rec.changes = rec.changes.replace(CUT_NOTE, '');
      if (want.has(rec.id)) {
        // the border is 20 px of the 512 px print; what is left is trimmed to 4:5 at the foot
        const src = path.join(tmp, `${rec.id}.png`), out = path.join(tmp, `${rec.id}-cut.png`);
        await sharp(readFileSync(path.join(dir, print.file))).extract({ left: 22, top: 22, width: 468, height: 585 }).toColourspace('srgb').png().toFile(src);
        const r = spawnSync(py, ['-I', path.join(HERE, 'treat.py'), 'halftone', src, out, '--width', String(CUT.w), '--pitch', String(CUT.pitch)], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`treat.py halftone failed for ${rec.id}: ${r.stderr || r.stdout}`);
        let buf = null, quality = CUT.quality;
        for (; quality >= 30; quality -= 4) { buf = await sharp(readFileSync(out)).toColourspace('b-w').avif({ quality, effort: 6, chromaSubsampling: '4:2:0' }).toBuffer(); if (buf.length <= CUT.cap) break; }
        if (buf.length > CUT.cap) throw new Error(`${rec.id}: the byline cut cannot be brought under ${CUT.cap} bytes`);
        const m = await sharp(buf).metadata();
        const file = `${rec.id}-cut-${CUT.w}.${hash8(buf)}.avif`;
        writeFileSync(path.join(dir, file), buf);
        rec.files.push({ file, type: 'avif', layer: 'cut', w: m.width, h: m.height, bytes: buf.length, cap: CUT.cap, quality, from: print.file });
        rec.changes += CUT_NOTE;
        made++;
        log(`${file}  ${m.width}x${m.height}  ${buf.length} bytes`);
      }
      writeFileSync(path.join(dir, 'items', `${name}.json`), pretty(rec));
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  const idx = buildPortraitIndex({ assets, ledger });
  log(`assets/portraits/index.json: ${idx.count} portraits, ${want.size} with a byline cut (${made} made now); now run: node tools/credits/build.mjs`);
  return { made, total: want.size };
}

/** A python that has numpy and Pillow (the treatment needs both), or null. PYTHON names one to try first. */
export function python() {
  for (const exe of [process.env.PYTHON, 'python3', 'python3.12'].filter(Boolean)) {
    if (spawnSync(exe, ['-c', 'import numpy, PIL'], { encoding: 'utf8' }).status === 0) return exe;
  }
  return null;
}

/** The file-print treatment of one PNG, written to `out` at `size` ("512x640"). Throws when the tool fails. */
function treat(py, src, out, size, k, fp) {
  const args = ['-I', path.join(HERE, 'treat.py'), 'fileprint', src, out, '--eyes', k.eyes.join(','), '--head', String(k.head), '--size', size, '--soften', String(fp.soften), '--grain', String(fp.grain), ...(k.tone === undefined ? [] : ['--tone', String(k.tone)])];
  const r = spawnSync(py, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`treat.py fileprint failed for ${k.id}: ${r.stderr || r.stdout}`);
}

function ledgerSet(ledgerFile, name) {
  const ledger = read(ledgerFile);
  const set = ledger.sets && ledger.sets[name];
  if (!set) throw new Error(`no set ${name} in ${path.basename(ledgerFile)}`);
  return { ledger, set };
}

/** Everything wrong with one set of the ledger against its run (the candidates named exist, nothing kept is also deleted). */
export function ledgerProblems(set, name, run = null) {
  const p = [];
  const kept = Array.isArray(set.kept) ? set.kept : [];
  const ids = new Set(), cands = new Set();
  for (const k of kept) {
    p.push(...attributeProblems({ ...k, set: name }, `${name}/${k.id}`));
    if (ids.has(k.id)) p.push(`${name}/${k.id}: kept twice`);
    if (cands.has(k.candidate)) p.push(`${name}/${k.id}: the candidate ${k.candidate} is given to two portraits`);
    ids.add(k.id); cands.add(k.candidate);
    if (set.deleted && [k.candidate, `${k.prompt_set}/${k.candidate}`].some((c) => Object.prototype.hasOwnProperty.call(set.deleted, c))) p.push(`${name}/${k.id}: the candidate ${k.candidate} is also on the deleted list`);
    if (!LIKENESS.includes(k.owner_likeness_review)) p.push(`${name}/${k.id}: owner_likeness_review is one of ${LIKENESS.join(', ')}`);
    if (!Array.isArray(k.eyes) || k.eyes.length !== 2 || !(k.head > 0 && k.head <= 1)) p.push(`${name}/${k.id}: eyes [x, y] and head (0 to 1) place the crop`);
    if (k.tone !== undefined && k.tone !== 'face') p.push(`${name}/${k.id}: tone is "face", or is left out`);
    if (k.rebanded !== undefined && (name === 'fictional' || !has(k.rebanded))) p.push(`${name}/${k.id}: only a print of the player or pool set is filed under another age band, and "rebanded" says why`);
    if (k.from_player !== undefined && (name !== 'pool' || !/^player-/.test(String(k.from_player)))) p.push(`${name}/${k.id}: only the pool takes a print from the player set, and "from_player" is the id it had there`);
    if (k.from_player === undefined && (!has(k.prompt_set) || (Array.isArray(set.prompt_sets) && !set.prompt_sets.includes(k.prompt_set)))) p.push(`${name}/${k.id}: prompt_set names one of the set's prompt sets`);
    if (run && k.prompt_set === run.set && !run.pictures.some((x) => x.id === k.candidate)) p.push(`${name}/${k.id}: the candidate ${k.candidate} is not in the run`);
  }
  for (const k of set.for_pool || []) {
    if (name !== 'player') p.push(`${name}/${k.id}: only the player set gives prints to the pool`);
    if (!has(k.taken_out)) p.push(`${name}/${k.id}: taken out without a reason`);
    if (cands.has(k.candidate) || Object.prototype.hasOwnProperty.call(set.deleted || {}, k.candidate)) p.push(`${name}/${k.id}: the candidate ${k.candidate} is given to the pool and is also kept or deleted`);
    if (ids.has(k.id)) p.push(`${name}/${k.id}: the id is still in use`);
  }
  for (const [c, why] of Object.entries(set.deleted || {})) if (!has(why)) p.push(`${name}: ${c} is deleted without a reason`);
  return p;
}

/** Build the kept portraits of one set of the ledger from a run directory. Returns the ids built and skipped. */
export async function buildPortraits({ run: runDir, set: setName = 'fictional', only = null, assets = path.join(ALLPOL, 'assets'), ledger: ledgerFile = LEDGER, log = console.log } = {}) {
  if (!runDir) throw new Error('give the run directory with --run (tools/art/localgen.py run --out DIR)');
  const py = python();
  if (!py) throw new Error('the file-print treatment needs python3 with numpy and Pillow (SETUP.md section 8)');
  const { set } = ledgerSet(ledgerFile, setName);
  const run = read(path.join(runDir, 'run.json'));
  if (!(set.prompt_sets || []).includes(run.set) && !set.kept.some((k) => k.from_player && k.prompt_set === run.set)) throw new Error(`the run in ${runDir} is of the prompt set ${run.set}; the ledger's ${setName} was reviewed from ${(set.prompt_sets || []).join(', ')}`);
  const bad = ledgerProblems(set, setName, run);
  if (bad.length) throw new Error(bad.join('\n'));
  const recipe = read(path.join(HERE, 'localgen.json'));
  const model = recipe.models[run.model];
  const fp = { soften: recipe.fileprint.soften, grain: recipe.fileprint.grain };
  const prompts = read(path.join(HERE, 'prompts.local.json'));
  const tmp = mkdtempSync(path.join(tmpdir(), 'portraits-'));
  const built = [], waiting = [];
  try {
    for (const k of set.kept) {
      if (k.prompt_set !== run.set || (only && !only.includes(k.id))) continue;
      if (!two(k.reviewed_by)) { waiting.push(k.id); continue; }
      const pic = run.pictures.find((x) => x.id === k.candidate);
      const src = path.join(runDir, pic.file);
      const prompt = (prompts.sets[run.set] || []).find((x) => x.id === k.candidate);
      if (!prompt || prompt.seed !== pic.seed) throw new Error(`${k.id}: the candidate ${k.candidate} is not in prompts.local.json with the run's seed`);
      const outs = SIZES.map((s) => path.join(tmp, `${k.id}-${s.w}.png`));
      SIZES.forEach((s, i) => treat(py, src, outs[i], `${s.w}x${s.h}`, k, fp));
      await importPicture({
        id: k.id, sources: outs, set: 'portraits', assets, exact: true, grey: true, aspect: '4:5', plan: null, noIndex: true,
        manifest: path.join(assets, 'plates', 'manifest.json'),
        widths: SIZES.map((s) => s.w), caps: SIZES.map((s) => s.cap), quality: QUALITY, webp: 0, focal: [0.5, 0.4],
        reviewedBy: k.reviewed_by,
        extra: { ...Object.fromEntries(ATTRS.map((a) => [a, a === 'set' ? setName : k[a]])), ...(k.names ? { names: k.names } : {}), owner_likeness_review: k.owner_likeness_review },
        credit: {
          title: k.title || `File print, ${setName} set`, date: String(run.made || '').slice(0, 4) || null, how: 'generated', licence: GENERATED, author: 'AllPol project',
          source: 'tools/art/localgen.py', tool: 'tools/art/localgen.py, tools/art/treat.py fileprint, tools/art/portraits.mjs',
          model: model.credit.model, model_licence: run.model_licence, checkpoint_sha256: run.checkpoint_sha256,
          prompt_hash: pic.prompt_hash, seed: pic.seed,
          changes: `Depicts no real person. Prompt ${run.set}/${k.candidate} of tools/art/prompts.local.json (generated picture sha256 ${sha256(src).slice(0, 16)}). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened ${fp.soften}, grain ${fp.grain}${k.tone === undefined ? '' : ', tone set by the skin'}, white border.`,
        },
      }, () => {});
      built.push(k.id);
      log(`${k.id}: built from ${k.candidate}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  for (const id of waiting) log(`${id}: waits for its second review (not built)`);
  // a portrait that is no longer kept (deleted at a later review), or has lost a reviewer, leaves the library
  const keep = new Set(set.kept.filter((k) => two(k.reviewed_by)).map((k) => k.id));
  for (const { name, rec } of readPortraitRecords(assets)) {
    if (rec.set !== setName || keep.has(rec.id)) continue;
    for (const f of Array.isArray(rec.files) ? rec.files : []) rmSync(path.join(assets, 'portraits', typeof f === 'string' ? f : f.file), { force: true });
    rmSync(path.join(assets, 'portraits', 'items', `${name}.json`), { force: true });
    log(`${name}: no longer kept, removed from the library`);
  }
  const idx = buildPortraitIndex({ assets, ledger: ledgerFile });
  log(`assets/portraits/index.json: ${idx.count} portrait${idx.count === 1 ? '' : 's'}, enabled ${idx.enabled}`);
  log('now run: node tools/credits/build.mjs');
  return { built, waiting };
}

/**
 * Record a review in the ledger: `name` is added to the reviewers of every kept portrait of the set (or of the ids
 * in `only`, the ones the reviewer was shown), except the ids
 * in `remove`, which go to the deleted list with `why` (and, in the fictional set, the person is listed under
 * "without"). The reviewer's pass is added to "reviews". Nothing is built: run build afterwards.
 */
export function recordReview({ name, set: setName = 'fictional', only = null, remove = [], why = '', what = '', likeness = null, date = new Date().toISOString().slice(0, 10), ledger: ledgerFile = LEDGER } = {}) {
  if (!has(name)) throw new Error('give the reviewer\'s name with --name');
  const { ledger, set } = ledgerSet(ledgerFile, setName);
  if (likeness !== null && !LIKENESS.includes(likeness)) throw new Error(`--likeness is one of ${LIKENESS.join(', ')}`);
  const seen = only ? [...new Set([...only, ...remove])] : set.kept.map((k) => k.id);
  const unknown = seen.filter((id) => !set.kept.some((k) => k.id === id));
  if (unknown.length) throw new Error(`not kept in ${setName}: ${unknown.join(', ')}`);
  if (remove.length && !has(why)) throw new Error('say why with --why (a deleted candidate always has a reason)');
  for (const k of set.kept.filter((x) => remove.includes(x.id))) {
    set.deleted[k.prompt_set === set.prompt_sets[0] ? k.candidate : `${k.prompt_set}/${k.candidate}`] = `${why} (deleted by ${name})`;
    if (setName === 'fictional') { set.without = set.without || {}; set.without[k.id] = `its one surviving candidate was deleted at the second review: ${why}`; }
  }
  set.kept = set.kept.filter((k) => !remove.includes(k.id));
  for (const k of set.kept.filter((x) => seen.includes(x.id))) {
    k.reviewed_by = [...new Set([...(k.reviewed_by || []), name])];
    if (likeness) k.owner_likeness_review = likeness;
  }
  set.counts = { ...set.counts, kept: set.kept.length, deleted: Object.keys(set.deleted).length };
  ledger.reviews = [...(ledger.reviews || []), { name, what: what || `A pass over ${seen.length} kept portrait${seen.length === 1 ? '' : 's'} of the ${setName} set on a contact sheet; ${remove.length} deleted.`, date }];
  writeFileSync(ledgerFile, JSON.stringify(ledger, null, 1) + '\n');
  return { kept: seen.length - remove.length, deleted: remove.length };
}

/** A contact sheet of treated prints. `cells` is [{ label, buf }] where buf is a 256x320 or 512x640 picture. */
async function sheetOf(cells, { cols = 6, size = 256, plain = false, title = '' } = {}) {
  const sharp = require('sharp');
  const cw = size, ch = Math.round(size * 1.25), pad = 12, label = plain ? 0 : 20, top = title ? 34 : 0;
  const rows = Math.ceil(cells.length / cols);
  const W = pad + cols * (cw + pad), H = top + pad + rows * (ch + label + pad);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const parts = [];
  const text = [];
  if (title) text.push(`<text x="${pad}" y="23" font-size="15">${esc(title)}</text>`);
  for (const [i, c] of cells.entries()) {
    const x = pad + (i % cols) * (cw + pad), y = top + pad + Math.floor(i / cols) * (ch + label + pad);
    parts.push({ input: await sharp(c.buf).resize(cw, ch).toColourspace('srgb').png().toBuffer(), left: x, top: y });
    if (!plain) text.push(`<text x="${x + 1}" y="${y + ch + 15}" font-size="${size >= 256 ? 13 : 10}">${esc(c.label)}</text>`);
  }
  parts.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g font-family="DejaVu Sans, Arial, sans-serif" fill="#d8d2c4">${text.join('')}</g></svg>`), left: 0, top: 0 });
  return sharp({ create: { width: W, height: H, channels: 3, background: '#24211d' } }).composite(parts).jpeg({ quality: 90 }).toBuffer();
}

export async function sheet({ out, run: runDir = null, set: setName = 'fictional', assets = path.join(ALLPOL, 'assets'), ledger: ledgerFile = LEDGER, cols = 6, size = 256, plain = false, title = '' } = {}) {
  if (!out) throw new Error('give the sheet a place with --out (outside the repository)');
  const rel = path.relative(path.resolve(ALLPOL, '..'), path.resolve(out));
  if (!rel.startsWith('..')) throw new Error('a contact sheet is never written inside the repository');
  const cells = [];
  if (runDir) {
    const py = python();
    if (!py) throw new Error('the file-print treatment needs python3 with numpy and Pillow (SETUP.md section 8)');
    const { set } = ledgerSet(ledgerFile, setName);
    const fp = read(path.join(HERE, 'localgen.json')).fileprint;
    // one run directory for each prompt set the kept candidates come from (--run DIR,DIR)
    const runs = Object.fromEntries(String(runDir).split(',').map((d) => { const r = read(path.join(d, 'run.json')); return [r.set, { dir: d, run: r }]; }));
    const tmp = mkdtempSync(path.join(tmpdir(), 'portraits-'));
    try {
      for (const k of set.kept) {
        const from = runs[k.prompt_set];
        const pic = from && from.run.pictures.find((x) => x.id === k.candidate);
        if (!pic) throw new Error(`${k.id}: the candidate ${k.prompt_set}/${k.candidate} is not in the run${Object.keys(runs).length > 1 ? 's' : ''} given`);
        const o = path.join(tmp, `${k.id}.png`);
        treat(py, path.join(from.dir, pic.file), o, size > 256 ? '512x640' : '256x320', k, fp);
        cells.push({ label: k.id, buf: readFileSync(o) });
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  } else {
    const index = portraitIndexOf(assets, { on: libraryOn(ledgerFile) });
    for (const [id, e] of Object.entries(index.portraits)) cells.push({ label: id, buf: readFileSync(path.join(assets, 'portraits', e.files[size > 256 ? '512' : '256'])) });
  }
  if (!cells.length) throw new Error('nothing to put on the sheet');
  writeFileSync(out, await sheetOf(cells, { cols, size, plain, title }));
  return { out, count: cells.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  const opt = (name, fallback = undefined) => (a.includes(name) ? a[a.indexOf(name) + 1] : fallback);
  const assets = opt('--assets') ? path.resolve(opt('--assets')) : undefined;
  const ledger = opt('--ledger') ? path.resolve(opt('--ledger')) : undefined;
  try {
    if (a[0] === 'build') {
      const r = await buildPortraits({ run: opt('--run') && path.resolve(opt('--run')), set: opt('--set', 'fictional'), only: opt('--only') ? opt('--only').split(',') : null, assets, ledger });
      console.log(`${r.built.length} built, ${r.waiting.length} waiting for a second review`);
    } else if (a[0] === 'index') {
      const r = buildPortraitIndex({ assets, ledger, check: a.includes('--check') });
      if (a.includes('--check')) { console.log(r.same ? `assets/portraits/index.json is up to date (${r.count} portraits, enabled ${r.enabled})` : 'assets/portraits/index.json is out of date: run node tools/art/portraits.mjs index'); process.exit(r.same ? 0 : 1); }
      console.log(`assets/portraits/index.json: ${r.count} portrait${r.count === 1 ? '' : 's'}, enabled ${r.enabled}${r.same ? ' (unchanged)' : ''}`);
    } else if (a[0] === 'cuts') {
      await buildCuts({ assets, ledger });
    } else if (a[0] === 'check') {
      const r = await checkPortraits({ assets, ledger });
      for (const p of r.problems) console.log(p);
      console.log(r.problems.length ? `${r.problems.length} problem(s)` : `the portrait library is in order (${r.portraits} portraits, ${r.files} files, ${r.total} bytes)`);
      process.exit(r.problems.length ? 1 : 0);
    } else if (a[0] === 'review') {
      const r = recordReview({ name: opt('--name'), set: opt('--set', 'fictional'), only: opt('--only') ? opt('--only').split(',') : null, remove: opt('--delete') ? opt('--delete').split(',') : [], why: opt('--why', ''), what: opt('--what', ''), likeness: opt('--likeness', null), ledger });
      console.log(`recorded: ${r.kept} kept, ${r.deleted} deleted; now run build for each run directory, then node tools/credits/build.mjs`);
    } else if (a[0] === 'sheet') {
      const r = await sheet({ out: opt('--out') && path.resolve(opt('--out')), run: opt('--run') && opt('--run').split(',').map((d) => path.resolve(d)).join(','), set: opt('--set', 'fictional'), assets, ledger, cols: Number(opt('--cols', 6)), size: Number(opt('--size', 256)), plain: a.includes('--plain'), title: opt('--title', '') });
      console.log(`sheet ${r.out}: ${r.count} prints`);
    } else {
      console.error('usage: node tools/art/portraits.mjs build --run DIR | index [--check] | cuts | check | sheet --out FILE [--run DIR] | review --name NAME [--delete id,id --why REASON]');
      process.exit(2);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
