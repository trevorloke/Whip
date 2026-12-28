// Item records: one JSON file per picture, texture, portrait or sound, kept beside the asset in <dir>/items/<id>.json.
// The credits (assets/CREDITS.md, assets/credits.json), the picture index and the tests all read them through here.
//
// A record:
//   id                    the slot, tile, portrait or cue id; the file is items/<id>.json
//   files                 the delivered files, relative to the asset directory: strings, or {file, type, w, h, bytes, cap}
//   title                 what it is, in a few words (shown in the credits)
//   how                   archival | rendered | procedural | generated | composed | recorded | synthesised
//   author                who made the source (for our own work: "AllPol project")
//   source                the source page's address, or the script that made it
//   licence               one of the six values of LICENCES, exactly
//   licence_name          the licence as the source states it ("CC BY-SA 3.0"); for our own work the same as licence
//   licence_url           the licence's address, where it has one
//   licence_of_our_file   outside work only: the licence our adapted file is offered under (share-alike: the same licence)
//   changes               what we did to it ("Cropped to 16:9, graded, resized"), or "None"
//   date, tool, made, reviewed, reviewed_by
//   includes              outside work inside our own (the photograph behind the rendered window): [{title, author, source,
//                         licence, licence_name, licence_url, changes}], each under one of the four outside licences
//   credit_line           sound: the credit a recording's maker or licence asks for, word for word
//   share_alike_notice    sound: that our cut is under the recording's own licence, naming the file as assets/audio/<file>
//   made_with             sample sets and models used, with their own licences as stated: [{name, author, source, licence,
//                         licence_note, sha256}]. The audio records call this list `samples`; both names are read.
// A generated record also carries model, model_licence, checkpoint_sha256, prompt_hash, seed and two names in reviewed_by.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLPOL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const LICENCES = ['public domain', 'CC0', 'CC BY', 'CC BY-SA', 'original to the project', 'generated on our own machine'];
export const OUTSIDE = ['public domain', 'CC0', 'CC BY', 'CC BY-SA'];
export const GENERATED = 'generated on our own machine';
export const ORIGINAL = 'original to the project';
export const SHARE_ALIKE = 'CC BY-SA';

/** The asset directories that hold item records, in the order the credits list them. */
export const RECORD_DIRS = [
  { dir: 'gen', kind: 'picture' },
  { dir: 'tex', kind: 'texture' },
  { dir: 'portraits', kind: 'portrait' },
  { dir: 'people', kind: 'person', layer: true },   // real people's prints: left out of the credits while the layer is off
  { dir: 'audio', kind: 'sound' },
];

/**
 * The licence class (one of the four outside values) for a licence as a source states it, or null when it is not one
 * we accept. "CC BY-SA 3.0", "cc-by-sa-4.0", "CC BY 2.0", "CC0 1.0", "Public domain", "PD-USGov" and the like.
 */
export function licenceClass(stated) {
  const s = String(stated || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (!s) return null;
  if (/(^|-)(nc|nd)(-|$)|non-?commercial|no-?deriv|fair-?use|non-?free|all-rights/.test(s)) return null;
  if (/^cc-?0|^cc-zero|^cc-pd|creative-commons-zero/.test(s)) return 'CC0';
  if (/^pd(-|$)|^public-domain/.test(s)) return 'public domain';
  if (/^cc-by-sa(-|$)|attribution-share-?alike/.test(s)) return 'CC BY-SA';
  if (/^cc-by(-\d|$)/.test(s)) return 'CC BY';
  return null;
}

const has = (v) => typeof v === 'string' && v.trim().length > 0;
export const fileNames = (rec) => {
  const list = Array.isArray(rec.files) ? rec.files : rec.files && typeof rec.files === 'object' ? Object.values(rec.files) : [];
  const out = list.map((f) => (typeof f === 'string' ? f : f && f.file)).filter(has);
  if (has(rec.file)) out.push(rec.file);
  return out;
};

/** The sample sets and models a record says it was made with (`made_with`, or `samples` in the audio records). */
export const madeWith = (rec) => (Array.isArray(rec.made_with) ? rec.made_with : Array.isArray(rec.samples) ? rec.samples : []);

/** Everything wrong with one record, as plain sentences. An empty list means the record may be credited. */
export function problems(rec, where = '') {
  const p = [];
  const at = `${where || rec.id || '(record)'}: `;
  if (!has(rec.id)) p.push(at + 'no id');
  for (const k of ['author', 'source', 'changes']) if (!has(rec[k])) p.push(at + `no ${k}`);
  if (!LICENCES.includes(rec.licence)) p.push(at + `licence ${JSON.stringify(rec.licence)} is not one of the six values`);
  if (OUTSIDE.includes(rec.licence)) {
    if (!has(rec.licence_of_our_file)) p.push(at + 'an outside work must state the licence of our adapted file');
    if (!has(rec.licence_name)) p.push(at + 'no licence_name (the licence as the source states it)');
    else if (licenceClass(rec.licence_name) !== rec.licence) p.push(at + `licence_name ${JSON.stringify(rec.licence_name)} is not a ${rec.licence} licence`);
    if (rec.licence === SHARE_ALIKE && has(rec.licence_name) && rec.licence_of_our_file !== rec.licence_name) p.push(at + `a share-alike work is offered under the same licence: licence_of_our_file must be ${JSON.stringify(rec.licence_name)}`);
    if ((rec.licence === 'CC BY' || rec.licence === SHARE_ALIKE) && !has(rec.licence_url)) p.push(at + 'no licence_url');
  }
  if (rec.licence === GENERATED || rec.how === 'generated') {
    if (rec.licence !== GENERATED) p.push(at + 'a generated picture carries the licence "generated on our own machine"');
    for (const k of ['model', 'model_licence', 'prompt_hash']) if (!has(rec[k])) p.push(at + `a generated record needs ${k}`);
    if (!/^[0-9a-f]{64}$/.test(String(rec.checkpoint_sha256 || ''))) p.push(at + 'a generated record needs checkpoint_sha256 (64 hex digits)');
    if (!Number.isInteger(rec.seed)) p.push(at + 'a generated record needs an integer seed');
    const by = Array.isArray(rec.reviewed_by) ? rec.reviewed_by.filter(has) : [];
    if (new Set(by).size < 2) p.push(at + 'a generated record needs two different reviewers in reviewed_by');
  }
  for (const [i, inc] of (Array.isArray(rec.includes) ? rec.includes : []).entries()) {
    for (const k of ['author', 'source', 'changes']) if (!has(inc[k])) p.push(at + `includes[${i}] has no ${k}`);
    if (!OUTSIDE.includes(inc.licence)) p.push(at + `includes[${i}]: licence ${JSON.stringify(inc.licence)} is not public domain, CC0, CC BY or CC BY-SA`);
    else if (licenceClass(inc.licence_name) !== inc.licence) p.push(at + `includes[${i}]: licence_name ${JSON.stringify(inc.licence_name)} is not a ${inc.licence} licence`);
  }
  for (const [i, m] of madeWith(rec).entries()) {
    if (!has(m.name) || !has(m.licence)) p.push(at + `made_with[${i}] needs a name and a licence`);
  }
  return p;
}

/** True when the record, or anything inside it, is under a share-alike licence. */
export const isShareAlike = (rec) => rec.licence === SHARE_ALIKE || (Array.isArray(rec.includes) && rec.includes.some((i) => i.licence === SHARE_ALIKE));

/** Is the real-people layer switched on? It is off unless assets/people/index.json says "enabled": true. */
export function peopleEnabled(assets) {
  try { return JSON.parse(readFileSync(path.join(assets, 'people', 'index.json'), 'utf8')).enabled === true; } catch { return false; }
}

/** Every record under <assets>/<dir>/items, sorted by directory then id: [{dir, kind, layer, file, rec}]. */
export function readRecords(assets = path.join(ALLPOL, 'assets')) {
  const out = [];
  for (const d of RECORD_DIRS) {
    const items = path.join(assets, d.dir, 'items');
    if (!existsSync(items)) continue;
    for (const f of readdirSync(items).filter((n) => n.endsWith('.json')).sort()) {
      const file = path.join(items, f);
      let rec;
      try { rec = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${path.relative(assets, file)} is not valid JSON: ${e.message}`); }
      out.push({ ...d, file, name: f.replace(/\.json$/, ''), rec });
    }
  }
  return out;
}

/** JSON as every generated file here is written: two-space indent, a final newline. */
export const pretty = (v) => JSON.stringify(v, null, 2) + '\n';
