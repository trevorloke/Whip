// Write the credits from the item records (the credits seam: design/realism/batches.json).
//
//   node tools/credits/build.mjs [--assets <dir>] [--check]
//
// Reads every record under assets/{gen,tex,portraits,audio}/items/ and the hand-written assets/credits/static.md,
// and writes assets/CREDITS.md (for people) and assets/credits.json (for the Credits section in Settings).
// Both are generated: never edit or merge them by hand. After a rebase conflict in either, run this again.
// The same records always give the same bytes, so a second run changes nothing.
//
// - A record must pass tools/credits/lib.mjs (author, source, one of the six licence values, changes; an outside work
//   states the licence of our adapted file; a generated picture names its model, checkpoint, prompt, seed and two
//   reviewers). One bad record stops the build and nothing is written.
// - Groups, in order: photographs; photographs under share-alike; renders and textures; generated pictures; music
//   and sound; then the two hand-written tables, party logos and fonts.
// - Each distinct sample set a piece of music was rendered with is listed once, with its author and licence.
// - Under the table of music and sound: each recording's credit line, and each share-alike notice with a link to our file.
// - The share-alike count is printed and written into both files.
// - The real-people layer (assets/people/) is left out entirely while assets/people/index.json says it is disabled.
// --check writes nothing and exits 1 when either file on disk differs from what would be written.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLPOL, LICENCES, OUTSIDE, GENERATED, SHARE_ALIKE, problems, isShareAlike, peopleEnabled, readRecords, fileNames, madeWith, pretty } from './lib.mjs';

export const GROUPS = [
  { id: 'photographs', title: 'Photographs', note: 'Real photographs under public domain, CC0 or CC BY terms, as each source states them. Our cropped and graded files are offered under the terms shown.' },
  { id: 'photographs-share-alike', title: 'Photographs under share-alike', note: 'Real photographs under a CC BY-SA licence. Our cropped and graded file of each is offered under that same licence.' },
  { id: 'renders-textures', title: 'Renders and textures', note: 'Made for the game by the scripts in allpol/tools/. Original to the project; an outside photograph inside a render has its own line.' },
  { id: 'generated', title: 'Generated pictures', note: 'Made on our own machine by an open model from fixed prompts. They depict no real person and no real building, and carry no lettering. Two people looked at every one.' },
  { id: 'music-sound', title: 'Music and sound', note: 'Music written and rendered for the game, with the sample sets each piece uses; recordings by musicians, under the licences they chose; and effects cut from recordings or made by our own scripts. A recording inside one of our own sounds has its own line.' },
  { id: 'party-logos', title: 'Party logos', note: 'The four parties\' real logos of the period, used only to identify the parties.', fixed: true },
  { id: 'fonts', title: 'Fonts', note: 'Web fonts loaded from Google Fonts.', fixed: true },
];

const groupOf = (e) => {
  if (e.dir === 'audio') return 'music-sound';
  if (e.rec.licence === GENERATED) return 'generated';
  if (e.rec.licence === SHARE_ALIKE) return 'photographs-share-alike';
  if (OUTSIDE.includes(e.rec.licence)) return 'photographs';
  return 'renders-textures';
};
const display = (licence, name) => { const s = name || licence || ''; return s.charAt(0).toUpperCase() + s.slice(1); };

/** One row of credits.json for a record. Every row has the same first eight keys. */
function rowOf(e) {
  const r = e.rec;
  const row = {
    id: r.id, kind: r.kind || e.kind, title: r.title || r.id, author: r.author, source: r.source,
    licence: display(r.licence, r.licence_name), licence_class: r.licence, licence_url: r.licence_url || null,
    our_file: r.licence_of_our_file || null, changes: r.changes, date: r.date || null, files: fileNames(r),
  };
  if (Array.isArray(r.includes) && r.includes.length) row.includes = r.includes.map((i) => ({ title: i.title || null, author: i.author, source: i.source, licence: display(i.licence, i.licence_name), licence_class: i.licence, licence_url: i.licence_url || null, changes: i.changes }));
  if (madeWith(r).length) row.made_with = madeWith(r).map((m) => ({ name: m.name, author: m.author || null, source: m.source || null, licence: m.licence, licence_note: m.licence_note || null, sha256: m.sha256 || null }));
  if (r.kind === 'music' || r.kind === 'sfx') Object.assign(row, { recording: r.how === 'recorded', made_by: r.made_by || null, credit_line: r.credit_line || null, share_alike_notice: r.share_alike_notice || null });
  if (r.licence === GENERATED) Object.assign(row, { model: r.model, model_licence: r.model_licence, checkpoint_sha256: r.checkpoint_sha256, prompt_hash: r.prompt_hash, seed: r.seed, reviewed_by: r.reviewed_by });
  return row;
}

/** The hand-written file: its text either side of the records mark, and its two tables as rows. */
export function readStatic(file) {
  const text = readFileSync(file, 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');
  const [before, after = ''] = text.split(/^<!-- RECORDS -->\s*$/m);
  const tables = {};
  for (const sec of after.split(/^## /m).slice(1)) {
    const name = sec.split('\n')[0].trim();
    const lines = sec.split('\n').filter((l) => /^\|/.test(l.trim()));
    if (lines.length < 3) continue;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const head = cells(lines[0]).map((h) => h.toLowerCase());
    tables[name] = lines.slice(2).map((l) => Object.fromEntries(cells(l).map((c, i) => [head[i], c.replace(/`/g, '')])));
  }
  const row = (t) => ({ id: t.file || t.family, kind: t.file ? 'logo' : 'font', title: t.what || `${t.family}: ${t['used for']}`, author: t.author, source: t.source, licence: t.licence, licence_class: null, licence_url: null, our_file: null, changes: t.changes, date: null, files: t.file ? [t.file] : [] });
  return { before: before.trimEnd(), after: after.trim(), logos: (tables['Party logos'] || []).map(row), fonts: (tables.Fonts || []).map(row) };
}

const cell = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '/').trim() || 'not stated';
const link = (text, url) => (url && /^https?:/.test(url) ? `[${cell(text)}](${url})` : cell(text));
const sourceCell = (src) => { const s = String(src || ''); if (!/^https?:/.test(s)) return /^[\w./-]+$/.test(s) && /[./]/.test(s) ? `\`${s}\`` : cell(s); const host = /commons\.wikimedia\.org/.test(s) ? 'Wikimedia Commons' : /loc\.gov/.test(s) ? 'Library of Congress' : /archive\.org/.test(s) ? 'Internet Archive' : new URL(s).hostname; return `[${host}](${s})`; };

/** What a sound is made with: a recording, our own script, both, or the sample sets and models its record names. */
function soundOf(r) {
  const sets = (r.made_with || []).map((m) => cell(m.name));
  if (sets.length) return sets.join('; ');
  if (r.recording) return 'recording';
  return (r.includes || []).length ? 'recording and our own script' : 'our own script';
}
/** Under the table: the credit each musician's licence asks for, and the notice of each share-alike recording with a link to our file of it. */
function creditLines(rows) {
  const lines = rows.filter((r) => r.credit_line), shared = rows.filter((r) => r.share_alike_notice), out = [];
  const titles = new Map(); // one line may be the credit for several pieces: printed once, with each piece it is for
  for (const r of lines) titles.set(r.credit_line.trim(), [...(titles.get(r.credit_line.trim()) || []), r.title]);
  if (lines.length) out.push('### Credit lines', '', 'The credit for each recording, in the form its maker or its licence asks for.', '', ...[...titles].map(([line, of]) => `- **${of.join('; ')}.** ${line}`), '');
  if (shared.length) out.push('### Recordings under share-alike', '', ...shared.map((r) => `- **${r.title}.** ${r.files.reduce((t, f) => t.replaceAll(`assets/audio/${f}`, `[assets/audio/${f}](audio/${f})`), r.share_alike_notice.trim())}`), '');
  return out;
}

function tableFor(group, rows) {
  const out = [];
  if (group.id === 'generated') {
    out.push('| Picture | What | Model | Model licence | Checkpoint | Prompt and seed | Reviewed by | Changes |', '|---|---|---|---|---|---|---|---|');
    for (const r of rows) out.push(`| \`${r.id}\` | ${cell(r.title)} | ${cell(r.model)} | ${cell(r.model_licence)} | \`${String(r.checkpoint_sha256).slice(0, 12)}\` | prompt \`${String(r.prompt_hash).slice(0, 12)}\`, seed ${r.seed} | ${cell((r.reviewed_by || []).join(', '))} | ${cell(r.changes)} |`);
    return out;
  }
  if (group.id === 'music-sound') {
    out.push('| Piece | What | Author | Source | Licence | Made with | Changes |', '|---|---|---|---|---|---|---|');
    for (const r of rows) {
      out.push(`| \`${r.id}\` | ${cell(r.title)} | ${cell(r.author)} | ${sourceCell(r.source)} | ${link(r.licence, r.licence_url)} | ${soundOf(r)} | ${cell(r.changes)} |`);
      for (const i of r.includes || []) out.push(`| \`${r.id}\`, inside it | ${cell(i.title)} | ${cell(i.author)} | ${sourceCell(i.source)} | ${link(i.licence, i.licence_url)} | recording | ${cell(i.changes)} |`);
    }
    return out;
  }
  const outside = group.id.startsWith('photographs');
  out.push(outside ? '| Picture | What | Author | Date | Source | Licence | Our file is offered under | Changes |' : '| Picture | What | Author | Source | Licence | Changes |', outside ? '|---|---|---|---|---|---|---|---|' : '|---|---|---|---|---|---|');
  for (const r of rows) {
    out.push(outside
      ? `| \`${r.id}\` | ${cell(r.title)} | ${cell(r.author)} | ${cell(r.date)} | ${sourceCell(r.source)} | ${link(r.licence, r.licence_url)} | ${cell(r.our_file)} | ${cell(r.changes)} |`
      : `| \`${r.id}\` | ${cell(r.title)} | ${cell(r.author)} | ${sourceCell(r.source)} | ${cell(r.licence)} | ${cell(r.changes)} |`);
    for (const i of r.includes || []) out.push(outside
      ? `| \`${r.id}\`, inside it | ${cell(i.title)} | ${cell(i.author)} | not stated | ${sourceCell(i.source)} | ${link(i.licence, i.licence_url)} | ${cell(r.our_file || i.licence)} | ${cell(i.changes)} |`
      : `| \`${r.id}\`, inside it | ${cell(i.title)} | ${cell(i.author)} | ${sourceCell(i.source)} | ${link(i.licence, i.licence_url)} | ${cell(i.changes)} |`);
  }
  return out;
}

/** Everything the two files hold, or the list of problems that stops them being written. */
export function credits(assets = path.join(ALLPOL, 'assets')) {
  const people = peopleEnabled(assets);
  const entries = readRecords(assets).filter((e) => !e.layer || people);
  const bad = entries.flatMap((e) => problems(e.rec, `${e.dir}/items/${e.name}.json`).concat(e.rec.id === e.name ? [] : [`${e.dir}/items/${e.name}.json: the id inside is ${JSON.stringify(e.rec.id)}`]));
  if (bad.length) return { problems: bad };
  const fixed = readStatic(path.join(assets, 'credits', 'static.md'));
  const rows = Object.fromEntries(GROUPS.map((g) => [g.id, []]));
  for (const e of entries) rows[groupOf(e)].push(rowOf(e));
  for (const k of Object.keys(rows)) rows[k].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  rows['party-logos'] = fixed.logos; rows.fonts = fixed.fonts;
  // each distinct sample set once, with the pieces that use it
  const sets = new Map();
  for (const r of rows['music-sound']) for (const m of r.made_with || []) { if (!sets.has(m.name)) sets.set(m.name, { ...m, used_in: [] }); sets.get(m.name).used_in.push(r.id); }
  const sampleSets = [...sets.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const shareAlike = entries.filter((e) => isShareAlike(e.rec)).map((e) => e.rec.id).sort();
  const shareAlikeFixed = [...fixed.logos, ...fixed.fonts].filter((r) => /^CC BY-SA/i.test(r.licence)).map((r) => r.id);
  const counts = { records: entries.length, share_alike: shareAlike.length, share_alike_ids: shareAlike, share_alike_logos: shareAlikeFixed.length, groups: Object.fromEntries(GROUPS.map((g) => [g.id, rows[g.id].length])) };
  const json = { v: 1, licences: LICENCES, people_layer: people, counts, groups: GROUPS.map((g) => ({ id: g.id, title: g.title, note: g.note, rows: rows[g.id] })), sample_sets: sampleSets };

  const n = (k, one, many) => `${counts.groups[k]} ${counts.groups[k] === 1 ? one : many}`;
  const md = [fixed.before, '', '## In this build', '',
    `${counts.records} recorded ${counts.records === 1 ? 'item' : 'items'}: ${n('photographs', 'photograph', 'photographs')}, ${n('photographs-share-alike', 'photograph', 'photographs')} under share-alike, ${n('renders-textures', 'render or texture', 'renders and textures')}, ${n('generated', 'generated picture', 'generated pictures')}, ${n('music-sound', 'piece of music or sound', 'pieces of music and sound')}.`,
    '',
    `Share-alike: ${counts.share_alike} of the recorded items ${counts.share_alike === 1 ? 'is' : 'are'} under a share-alike licence${shareAlike.length ? ` (${shareAlike.map((s) => `\`${s}\``).join(', ')})` : ''}${counts.share_alike_logos ? `, and so ${counts.share_alike_logos === 1 ? 'is one party logo' : `are ${counts.share_alike_logos} party logos`} (${shareAlikeFixed.map((s) => `\`${s}\``).join(', ')})` : ''}.`,
    ''];
  for (const g of GROUPS.filter((x) => !x.fixed)) {
    md.push(`## ${g.title}`, '', g.note, '');
    if (rows[g.id].length) md.push(...tableFor(g, rows[g.id]), ''); else md.push('None in this build.', '');
    if (g.id === 'music-sound') md.push(...creditLines(rows[g.id]));
    if (g.id === 'music-sound' && sampleSets.length) {
      md.push('### Sample sets', '', 'The instruments are played from these sample sets. Each is listed once, with its author and its licence as its own notes state it.', '',
        '| Sample set | Author | Source | Licence | Used in |', '|---|---|---|---|---|',
        ...sampleSets.map((m) => `| ${cell(m.name)} | ${cell(m.author)} | ${sourceCell(m.source)} | ${cell(m.licence_note || m.licence)} | ${m.used_in.map((i) => `\`${i}\``).join(', ')} |`), '');
    }
  }
  md.push(fixed.after, '', '## About this file', '', 'This file and `credits.json` are written by `allpol/tools/credits/build.mjs` from the record kept beside each asset (`items/<id>.json`) and from `allpol/assets/credits/static.md`. To change a credit, change the record and run the tool.', '');
  return { problems: [], json, md: md.join('\n'), counts };
}

export function build({ assets = path.join(ALLPOL, 'assets'), check = false, log = console.log } = {}) {
  const c = credits(assets);
  if (c.problems.length) return { ok: false, problems: c.problems };
  const want = { 'CREDITS.md': c.md, 'credits.json': pretty(c.json) };
  const stale = [];
  for (const [name, text] of Object.entries(want)) {
    const f = path.join(assets, name);
    if (existsSync(f) && readFileSync(f, 'utf8') === text) continue;
    stale.push(name);
    if (!check) writeFileSync(f, text);
  }
  log(`credits: ${c.counts.records} records; share-alike ${c.counts.share_alike}${c.counts.share_alike_logos ? ` (and ${c.counts.share_alike_logos} party logo)` : ''}; ${Object.entries(c.counts.groups).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  return { ok: true, stale, counts: c.counts, problems: [] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  const assets = a.includes('--assets') ? path.resolve(a[a.indexOf('--assets') + 1]) : undefined;
  const check = a.includes('--check');
  const r = build({ assets, check });
  if (!r.ok) { for (const p of r.problems) console.error(p); console.error(`${r.problems.length} problem(s): nothing written`); process.exit(1); }
  if (check) { console.log(r.stale.length ? `out of date: ${r.stale.join(', ')} (run node tools/credits/build.mjs)` : 'assets/CREDITS.md and assets/credits.json are up to date'); process.exit(r.stale.length ? 1 : 0); }
  console.log(r.stale.length ? `wrote ${r.stale.map((s) => `assets/${s}`).join(' and ')}` : 'nothing to write: both files are up to date');
}
