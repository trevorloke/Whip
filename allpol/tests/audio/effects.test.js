// The effects and the rooms, checked without ears: each has its record and its files, is as loud as the plan asks, does
// not clip, starts and ends in silence, and a loop carries the end that the next pass is laid over. Until a person has
// heard one it plays quietly and its record says so. Where ffmpeg is installed every file is decoded and measured here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = new URL('../../', import.meta.url), audio = new URL('assets/audio/', root);
const read = (rel) => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const records = readdirSync(new URL('items/', audio)).filter((f) => f.endsWith('.json')).map((f) => read('assets/audio/items/' + f)).filter((r) => r.kind === 'sfx');
const by = Object.fromEntries(records.map((r) => [r.id, r]));
const index = read('assets/audio/index.json');
const SKIP = spawnSync('ffmpeg', ['-version']).status === 0 ? false : 'ffmpeg is not installed: the files are not measured here (the records are still checked)';
const G = { tol: 0.5, peak: -2.9, ends: 0.004, dc: 0.001, joinDb: 3, total: 3000000, shot: 9, bedPeriod: [6, 32], bedBytes: 260000 };
const DESK = ['key-press', 'paper-slide', 'paper-settle', 'denied', 'pencil-tick', 'pencil-rub', 'file-drawer', 'hired-handshake-chair', 'handset-lift', 'handset-down', 'lamp-switch', 'newspaper-thump', 'typewriter-return', 'page-turn', 'typewriter-key'];
const takesOf = (r) => r.takes || [{ file: r.files[0], bytes: r.bytes, sha256: r.sha256, seconds: r.seconds, lufs: r.measured.integrated_lufs, true_peak_dbtp: r.measured.true_peak_dbtp }];

test('the desk, the crowds, the rooms, the machines and the bells are in the library', () => {
  for (const id of [...DESK, 'telephone-ring', 'rubber-stamp', 'tv-switch-on', 'desk-thump', 'murmur-approve', 'murmur-shame', 'crowd-cheer', 'crowd-groan', 'applause-hall', 'room-chamber', 'room-hall',
    'room-office-day', 'room-office-night', 'bed-clock', 'bed-radiator', 'bed-street', 'rain-on-glass', 'teletype-loop', 'division-bell-loop', 'footsteps-corridor',
    'tv-switch-off', 'teletype-bells', 'count-tick', 'flap-board', 'camera-shutters', 'pen-scratch', 'bell-toll', 'room-hill-outdoor', 'room-north', 'room-newsroom', 'room-tube', 'top-of-the-hour']) assert.ok(index.sfx[id] && by[id], id);
});

test('files and records match one to one, by size and hash, within the budget', () => {
  const files = readdirSync(new URL('sfx/', audio)).map((f) => 'sfx/' + f).sort(); let total = 0;
  assert.deepEqual(files, records.flatMap((r) => r.files).sort());
  for (const r of records) for (const [i, t] of takesOf(r).entries()) {
    const b = readFileSync(new URL(t.file, audio)); total += b.length;
    assert.equal(t.file, r.files[i]); assert.equal(b.length, t.bytes, t.file); assert.equal(createHash('sha256').update(b).digest('hex'), t.sha256, `${t.file}: the record was measured from this file`);
    if (r.loop) assert.ok(b.length <= G.bedBytes, `${t.file}: ${b.length} bytes`);
  }
  assert.ok(total <= G.total, `${total} bytes of effects`); console.log(`${records.length} effects in ${files.length} files, ${total} bytes`);
});

test('levels: a foreground sound -20 LUFS, a touch -26, a bed -30, each as the plan\'s own table gives it', () => {
  const plan = Object.fromEntries(read('design/realism/assets.json').sound_effects.effects.map((e) => [e.id, e]));
  for (const r of records) {
    const target = String(plan[r.id]?.level ?? ''), m = target.match(/-\d+/);
    if (m && !/lower/.test(target)) assert.equal(r.measured.asked_lufs, Number(m[0]), `${r.id}: the level asked for`);
    assert.ok(r.measured.asked_lufs <= (r.level_class === 'bed' ? -22 : -20), r.id);
    for (const t of takesOf(r)) {
      if (r.measured.held_by_peak) assert.ok(t.lufs <= r.measured.asked_lufs + G.tol, t.file); else assert.ok(Math.abs(t.lufs - r.measured.asked_lufs) <= G.tol, `${t.file}: ${t.lufs} LUFS`);
      assert.ok(t.true_peak_dbtp <= G.peak, `${t.file}: true peak ${t.true_peak_dbtp}`);
    }
  }
});

test('a sound no person has heard plays quietly and says so', () => {
  for (const r of records) {
    if (r.heard?.by) { assert.match(r.heard.on, /^\d{4}-\d{2}-\d{2}$/); continue; }
    assert.ok(r.gain_db <= (r.level_class === 'foreground' ? -6 : -3), `${r.id}: turned down until it is heard`); assert.match(r.heard.note, /No person has listened/); assert.equal(index.sfx[r.id].gain_db, r.gain_db);
  }
});

test('a loop states its period to the millisecond and its file is longer by the end that the next pass is laid over; a one-shot is short', () => {
  for (const r of records) {
    if (!r.loop) { assert.ok(r.seconds <= G.shot, `${r.id}: ${r.seconds} s`); continue; }
    const { period_s: P, tail_s: T } = r.loop;
    assert.ok(Math.abs(P * 1000 - Math.round(P * 1000)) < 1e-6 && P >= G.bedPeriod[0] && P <= G.bedPeriod[1], `${r.id}: ${P} s`);
    assert.ok(T >= 0.05 && T < P / 2 && Math.abs(P + T - r.seconds) < 0.002, `${r.id}: carries ${T} s`); assert.equal(index.sfx[r.id].loop_s, P); assert.equal(r.ch, 1);
    assert.ok(Math.abs(r.measured.join_step_db) <= G.joinDb, `${r.id}: the join is ${r.measured.join_step_db} dB from the bed's own level`);
  }
});

test('every file, decoded and measured here: whole, unclipped, silent at both ends, level as recorded', { skip: SKIP }, () => {
  for (const r of records) for (const t of takesOf(r)) {
    const path = new URL(t.file, audio).pathname, d = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-'], { maxBuffer: 1 << 26 }); assert.equal(d.status, 0);
    const x = new Float32Array(d.stdout.buffer, d.stdout.byteOffset, d.stdout.byteLength >> 2), n = x.length; let sum = 0, top = 0;
    for (const v of x) { sum += v; top = Math.max(top, Math.abs(v)); }
    assert.ok(Math.abs(n / 44100 - t.seconds) < 0.03, `${t.file}: ${n / 44100} s`); assert.ok(top < 0.999, `${t.file}: no clipped sample`); assert.ok(Math.abs(sum / n) <= G.dc, `${t.file}: DC ${sum / n}`);
    assert.ok(Math.max(Math.abs(x[0]), Math.abs(x[n - 1])) <= G.ends, `${t.file}: starts and ends in silence`);
    const f = 'aformat=channel_layouts=mono,pan=stereo|c0=c0|c1=c0,' + (r.loop ? 'ebur128=peak=true' : 'adelay=600:all=1,apad=pad_dur=0.6,ebur128=peak=true:metadata=1,ametadata=mode=print:key=lavfi.r128.M:file=-');
    const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', f, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 24 });
    const lufs = r.loop ? Number(e.stderr.slice(e.stderr.lastIndexOf('Summary:')).match(/I:\s*(-?[\d.]+)/)[1]) : Math.max(...[...e.stdout.matchAll(/lavfi\.r128\.M=(-?[\d.]+)/g)].map((m) => Number(m[1])));
    assert.ok(Math.abs(lufs - t.lufs) <= 0.3, `${t.file}: ${lufs} LUFS against ${t.lufs} recorded`);
  }
});

test('the news ident: five to eight seconds, made here from nothing, and a sound rather than a tune', () => {
  const r = by['top-of-the-hour'], src = readFileSync(new URL('tools/audio/synth/ident.py', root), 'utf8');
  assert.ok(r.seconds >= 5 && r.seconds <= 8, `${r.seconds} s`); assert.equal(r.made_by, 'synthesised'); assert.equal(r.licence, 'original to the project'); assert.equal(r.source, 'tools/audio/synth/ident.py');
  // every pitch it can sound is a D, an A or an E: one chord, struck once. The pitches are the only frequencies given by name.
  const line = src.match(/^D1, .*$/m)[0], hz = line.split('=')[1].split(',').map(Number);
  assert.equal(hz.length, 7); for (const f of hz) assert.ok([2, 9, 4].includes(((Math.round(69 + 12 * Math.log2(f / 440)) % 12) + 12) % 12), `${f} Hz is a D, an A or an E`);
});

test('the division bells are real bells', () => {
  const r = by['division-bell-loop'];
  assert.equal(r.made_by, 'recorded'); assert.equal([r, ...(r.includes || [])].length, 2, 'two recordings of bells');
});
