// The shipped music, checked without ears: every file has a record and an index entry. The twelve pieces the owner
// chose by ear (design/realism/MUSIC-DIRECTION.md) must be the very files they heard (sha256), decode, not clip, and be
// as long and as loud as recorded; no gate of tone applies to a piece a person has said yes to. The title theme, which
// is built from its score, is also held to the gates of STYLE-2 section 11.1 (rules 6 and 7).
//
// Properties, not bytes: the soundfonts are system packages and are never committed, so nothing here compares
// a file with a fresh render. The record's figures are checked always; where ffmpeg is installed the file itself
// is decoded and measured again here, with the definitions written in tools/audio/analyse.py, and the two must agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const audio = new URL('assets/audio/', root);
const read = (rel) => JSON.parse(readFileSync(new URL(rel, audio), 'utf8'));
const records = readdirSync(new URL('items/', audio)).filter((f) => f.endsWith('.json')).sort().map((f) => read('items/' + f));
const music = records.filter((r) => r.kind === 'music');
// the files the owner heard and approved on 28 December 2026 (design/realism/progress/listening.md), by sha256
const APPROVED = {
  'late-sitting': 'c45940458b9ef33b19ab2bb74eb9d422f8dea9667abc6133ae83fe8e095988ab',
  'backbench-boogaloo': 'ab9b216aeb7f48b2b41196d610c55cde110d8a8de81f24895374c5deecc9ff85',
  'keep-on-burning': 'f275cf22f0aca890205f2f89b663ff7876adca160cffea0877b582a8ead27deb',
  'dapper-dan': 'd4f4240eb44b2d346a5d03ce0a03f604687b72d0da9dc1fe28cefc27af886eb7',
  'valse-soir-de-neige': '6dd654ae4033286f4cb4cb6aa016d63e7f87b40307bae4c58ab5659993c17ab9',
  'claire-fontaine': '07f682f8c6877b8f855fd3043106675811135d51171507e5ee1705f1d1ba3574',
  'allons-voir': 'f01b7e0f13449ac82ca5864ace1c43ee1a2a6db25fd542bec0e1987e67e294c2',
  westbound: 'b3e78e99cd319e112a963423cc68aaaf26ceb7b051a00efca4c821488efc07e1',
  'arena-lights': '2d5d5302dccdef546d2c355f4aa82e9dc2c8f95d2b836ca63ac21528e5da8d49',
  'prairie-highway': '67357920791ed0d232561d6dabd16138a756a5138862785f0f57550a2ca1eb79',
  sundown: 'd7767f4dbb9411656a4e35e0eba7ef92ae0c23e3000b4a4ba8d94913b3edacaa',
  'hotcake-syrup': '6e5224eebb1cdbf90f310f3bb3e7479367720d1619de499295c79163b4ed6001',
};
const built = music.filter((r) => !APPROVED[r.id]); // from its score: the gates of tone apply
const FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0;
const SKIP = FFMPEG ? false : 'ffmpeg is not installed: the files are not measured here (the records are still checked)';

// the gates (the same numbers as GATES in tools/audio/analyse.py)
const G = { lufs: -18, lufsTol: 0.5, truePeakMax: -1.5, centroid: [1100, 2600], presenceMin: -14, silenceMax: 1.5, dcMax: 0.001, seamMax: 0.01,
  stretchCentroidMin: 900, cueBytesMax: 2800000, musicBytesMax: 23000000, approvedLufs: -16, approvedPeakMax: -1.4 };

// ---------------------------------------------------------------- measuring (Welch, as scipy.signal.welch does it)
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len; const wr = Math.cos(ang); const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1; let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k; const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci; const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function spectrum(mono, sr) {       // mean power per bin: Hann 8192, hop 4096, the mean of each segment removed
  const N = 8192; const hop = N / 2; const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const p = new Float64Array(N / 2 + 1); const re = new Float64Array(N); const im = new Float64Array(N);
  for (let s = 0; s + N <= mono.length; s += hop) {
    let mean = 0; for (let i = 0; i < N; i++) mean += mono[s + i]; mean /= N;
    for (let i = 0; i < N; i++) { re[i] = (mono[s + i] - mean) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) p[k] += (re[k] * re[k] + im[k] * im[k]) * (k === 0 || k === N / 2 ? 1 : 2);
  }
  return { p, hz: (k) => k * sr / N };
}
function measure(path, loopSeconds) {
  const SR = 44100;
  const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 });
  assert.equal(dec.status, 0, 'ffmpeg decodes the file: ' + String(dec.stderr).slice(0, 200));
  const x = new Float32Array(dec.stdout.buffer, dec.stdout.byteOffset, dec.stdout.byteLength >> 2);
  const n = x.length >> 1; const mono = new Float64Array(n);
  let dcL = 0; let dcR = 0; let clipped = 0;
  for (let i = 0; i < n; i++) {
    const l = x[2 * i]; const r = x[2 * i + 1]; mono[i] = (l + r) / 2; dcL += l; dcR += r;
    if (Math.abs(l) >= 0.999) clipped++; if (Math.abs(r) >= 0.999) clipped++;
  }
  const { p, hz } = spectrum(mono, SR);
  let num = 0; let den = 0; let mid = 0; let hi = 0;
  for (let k = 0; k < p.length; k++) { const f = hz(k); num += f * p[k]; den += p[k]; if (f >= 200 && f < 2000) mid += p[k]; if (f >= 2000 && f < 8000) hi += p[k]; }
  // silence: 50 ms windows of the mono sum under -60 dBFS RMS; the longest run anywhere
  const w = Math.round(SR * 0.05); let run = 0; let longest = 0;
  for (let s = 0; s + w <= n; s += w) {
    let e = 0; for (let i = s; i < s + w; i++) e += mono[i] * mono[i];
    if (10 * Math.log10(e / w + 1e-20) < -60) { run++; longest = Math.max(longest, run); } else run = 0;
  }
  // The seam. A file starts and ends in silence, and the engine splices nothing: it starts the next pass exactly one
  // period after the last while the tail rings on. So the only step a join can add is the file's first sample (the
  // next pass entering) or its last (the tail leaving). The step between the two samples either side of the seam,
  // in the steady state, is also measured: it is the music's own slope plus that added step, and must be no steeper
  // than the steepest moment anywhere else in the piece.
  const seam = Math.max(Math.abs(x[0]), Math.abs(x[1]), Math.abs(x[2 * n - 2]), Math.abs(x[2 * n - 1]));
  let across = null; let steepest = null;
  if (loopSeconds) {
    const L = Math.round(loopSeconds * SR); assert.ok(L < n && n < 2 * L, 'the file is longer than its loop period (it carries its tail) and shorter than two');
    const y = (i, c) => x[2 * i + c] + (i + L < n ? x[2 * (i + L) + c] : 0);   // one period with the last pass's tail over its start
    across = 0; steepest = 0;
    for (const c of [0, 1]) {
      across = Math.max(across, Math.abs(y(0, c) - y(L - 1, c)));
      for (let i = 1; i < L; i++) steepest = Math.max(steepest, Math.abs(y(i, c) - y(i - 1, c)));
    }
  }
  // tone by stretch: every eight seconds that is not near-silent, measured the same way (a bright ending must not hide a dull opening)
  const w8 = 8 * SR; let dullC = Infinity; let dullP = Infinity;
  for (let i = 0; i < n - w8 / 2; i += w8) {
    const end = Math.min(n, i + w8); let e = 0; for (let k = 2 * i; k < 2 * end; k++) e += x[k] * x[k];
    if (10 * Math.log10(e / (2 * (end - i)) + 1e-20) < -40) continue;
    const s8 = spectrum(mono.subarray(i, end), SR); let a = 0; let b = 0; let lo8 = 0; let hi8 = 0;
    for (let k = 0; k < s8.p.length; k++) { const f = s8.hz(k); a += f * s8.p[k]; b += s8.p[k]; if (f >= 200 && f < 2000) lo8 += s8.p[k]; if (f >= 2000 && f < 8000) hi8 += s8.p[k]; }
    dullC = Math.min(dullC, a / b); dullP = Math.min(dullP, 10 * Math.log10(hi8 / lo8));
  }
  const eb = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const sum = eb.stderr.slice(eb.stderr.lastIndexOf('Summary:'));
  const num1 = (re) => Number(sum.match(re)[1]);
  return { seconds: n / SR, lufs: num1(/I:\s*(-?[\d.]+)/), truePeak: num1(/Peak:\s*(-?[\d.]+)/), centroid: num / den, presence: 10 * Math.log10(hi / mid),
    silence: longest * 0.05, dc: Math.max(Math.abs(dcL / n), Math.abs(dcR / n)), clipped, seam, across, steepest, dullC, dullP };
}
function gates(m, label) {
  assert.ok(Math.abs(m.lufs - G.lufs) <= G.lufsTol, `${label}: ${m.lufs} LUFS is within ${G.lufsTol} of ${G.lufs}`);
  assert.ok(m.truePeak <= G.truePeakMax, `${label}: true peak ${m.truePeak} dBTP is at or under ${G.truePeakMax}`);
  assert.ok(m.centroid >= G.centroid[0] && m.centroid <= G.centroid[1], `${label}: spectral centroid ${Math.round(m.centroid)} Hz lies in ${G.centroid.join(' to ')} (743 was muffled)`);
  assert.ok(m.presence >= G.presenceMin, `${label}: the 2 to 8 kHz band is ${m.presence.toFixed(1)} dB against 200 Hz to 2 kHz, no more than 14 dB under`);
  assert.ok(m.dullC >= G.stretchCentroidMin, `${label}: no eight-second stretch has its centroid under ${G.stretchCentroidMin} Hz (the dullest is at ${Math.round(m.dullC)})`);
  assert.ok(m.dullP >= G.presenceMin, `${label}: no eight-second stretch has its 2 to 8 kHz band more than 14 dB under (the dullest is ${m.dullP.toFixed(1)})`);
  assert.ok(m.silence <= G.silenceMax, `${label}: no silence over ${G.silenceMax} s (longest ${m.silence.toFixed(2)} s)`);
  assert.ok(m.dc <= G.dcMax, `${label}: no DC offset (${m.dc})`);
  assert.equal(m.clipped, 0, `${label}: no clipped sample`);
  assert.ok(m.seam < G.seamMax, `${label}: the step a join adds (${m.seam}) is under 1 per cent of full scale`);
  if (m.across != null) assert.ok(m.across <= m.steepest, `${label}: the step across the seam (${m.across}) is no steeper than the steepest moment of the piece (${m.steepest})`);
}
const fromRecord = (r) => ({ lufs: r.measured.integrated_lufs, truePeak: r.measured.true_peak_dbtp, centroid: r.measured.centroid_hz, presence: r.measured.presence_db,
  silence: r.measured.longest_silence_s, dc: Math.max(...r.measured.dc_offset.map(Math.abs)), clipped: r.measured.clipped_samples, seam: r.measured.seam_step, across: r.measured.step_across_seam, steepest: r.measured.largest_step_anywhere,
  dullC: r.measured.dullest_stretch.centroid_hz, dullP: r.measured.dullest_stretch.presence_db });

// ---------------------------------------------------------------- files, records, index
test('the music is the thirteen pieces the owner chose, and the twelve they heard are here byte for byte', () => {
  assert.deepEqual(music.map((r) => r.id).sort(), ['hill-1979', ...Object.keys(APPROVED)].sort());
  for (const [id, sha] of Object.entries(APPROVED)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(`music/${id}.mp3`, audio))).digest('hex'), sha, `${id} is the file the owner heard`);
    const r = music.find((x) => x.id === id);
    assert.equal(r.gain_db, -2, `${id}: turned down 2 dB to sit with the title theme`);
    assert.ok(r.heard.by === 'the owner' && r.heard.on === '2026-12-28' && /approved/.test(r.heard.note), `${id}: heard and approved`);
  }
});

test('every music file has a record, every record its file, and the record describes that very file', () => {
  const files = readdirSync(new URL('music/', audio)).sort();
  for (const f of files) assert.match(f, /^[a-z0-9-]+\.mp3$/, `${f}: an MP3 named by its id`);
  assert.deepEqual(files, music.map((r) => r.files[0].replace('music/', '')).sort(), 'files and records match one to one');
  let total = 0;
  for (const r of music) {
    assert.deepEqual(r.files, [`music/${r.id}.mp3`]);
    const bytes = readFileSync(new URL(r.files[0], audio));
    assert.equal(bytes.length, r.bytes, `${r.id}: size as recorded`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), r.sha256, `${r.id}: the record was measured from this file`);
    assert.ok(r.bytes <= G.cueBytesMax, `${r.id}: ${r.bytes} bytes is within the largest-cue budget`);
    assert.equal(bytes.subarray(0, 3).toString('latin1') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), true, `${r.id}: an MP3 stream`);
    total += r.bytes;
  }
  assert.ok(total <= G.musicBytesMax, `music totals ${total} bytes, within its 23 MB`);
});

test('the index is what tools/audio/build_index.py writes from the records', () => {
  const index = read('index.json');
  const want = { v: 1, music: {}, sfx: {} };
  for (const r of records) {
    want[r.kind === 'music' ? 'music' : 'sfx'][r.id] = { file: r.files[0], v: r.sha256.slice(0, 8), bytes: r.bytes, seconds: r.seconds,
      loop_s: r.loop ? r.loop.period_s : null, lufs: r.measured.integrated_lufs, title: r.title };
    for (const k of ['gain_db', 'ch', 'rate']) if (r[k] != null) want[r.kind === 'music' ? 'music' : 'sfx'][r.id][k] = r[k];
    if (r.takes) want.sfx[r.id].takes = r.takes.slice(1).map((t) => ({ file: t.file, v: t.sha256.slice(0, 8), bytes: t.bytes, seconds: t.seconds }));
  }
  assert.deepEqual(index, want);
  assert.deepEqual(Object.keys(index.music), Object.keys(index.music).slice().sort(), 'sorted, so the file is stable');
});

test('lengths: a loop is a whole number of bars and carries its tail; nothing is cut short', () => {
  for (const r of music) {
    assert.ok(r.seconds >= 5 && r.seconds <= 140, `${r.id}: ${r.seconds} s`);
    if (r.form === 'loop') {
      assert.ok(r.loop, `${r.id}: a loop has a period`);
      assert.ok(Math.abs(r.loop.period_s - r.bars * 4 * 60 / r.tempo_bpm) < 1e-6, `${r.id}: the period ${r.loop.period_s} s is exactly ${r.bars} bars at ${r.tempo_bpm}`);
      const tail = r.seconds - r.loop.period_s;
      assert.ok(tail >= 0.5 && tail <= 8, `${r.id}: the file carries ${tail.toFixed(2)} s of tail past the period`);
    } else assert.equal(r.loop, null);
  }
  const by = Object.fromEntries(music.map((r) => [r.id, r]));
  assert.ok(music.every((r) => r.loop === null), 'a piece plays through once: none of the thirteen loops');
  assert.ok(by['hill-1979'].seconds > 60 && by['hill-1979'].seconds < 72);
});

/** What a piece approved by ear is still held to: it is whole, it does not clip, and it is as loud as the others. */
function sound(m, label) {
  assert.ok(Math.abs(m.lufs - G.approvedLufs) <= G.lufsTol, `${label}: ${m.lufs} LUFS`);
  assert.ok(m.truePeak <= G.approvedPeakMax, `${label}: true peak ${m.truePeak} dBTP`);
  assert.equal(m.clipped, 0, `${label}: no clipped sample`);
  assert.ok(m.silence <= G.silenceMax, `${label}: no gap over ${G.silenceMax} s (${m.silence.toFixed(2)})`);
  assert.ok(m.dc <= G.dcMax && m.seam < G.seamMax, `${label}: it starts and ends in silence (${m.seam}), with no DC (${m.dc})`);
}
const seen = (r) => ({ lufs: r.measured.integrated_lufs, truePeak: r.measured.true_peak_dbtp, clipped: r.measured.clipped_samples, silence: r.measured.longest_silence_s, dc: Math.max(...r.measured.dc_offset.map(Math.abs)), seam: r.measured.seam_step });

test('the records: the title theme passes every gate, the approved pieces are whole, unclipped and even in loudness', () => {
  for (const r of built) gates(fromRecord(r), r.id + ' (record)');
  for (const r of music.filter((x) => APPROVED[x.id])) sound(seen(r), r.id + ' (record)');
});

test('every approved file, decoded and measured here, agrees with its record', { skip: SKIP }, () => {
  for (const r of music.filter((x) => APPROVED[x.id])) {
    const m = measure(new URL(r.files[0], audio).pathname, 0);
    sound(m, r.id + ' (file)');
    assert.ok(Math.abs(m.seconds - r.seconds) < 0.05, `${r.id}: ${m.seconds.toFixed(3)} s against ${r.seconds} recorded`);
    assert.ok(Math.abs(m.lufs - r.measured.integrated_lufs) <= 0.2 && Math.abs(m.truePeak - r.measured.true_peak_dbtp) <= 0.3, `${r.id}: loudness and peak as recorded`);
  }
});

test('the title theme, decoded and measured here, passes the same gates and agrees with its record', { skip: SKIP }, () => {
  for (const r of built) {
    const m = measure(new URL(r.files[0], audio).pathname, r.loop ? r.loop.period_s : 0);
    gates(m, r.id + ' (file)');
    const rec = fromRecord(r);
    assert.ok(Math.abs(m.seconds - r.seconds) < 0.05, `${r.id}: ${m.seconds.toFixed(3)} s against ${r.seconds} recorded`);
    assert.ok(Math.abs(m.lufs - rec.lufs) <= 0.2 && Math.abs(m.truePeak - rec.truePeak) <= 0.3, `${r.id}: loudness and peak as recorded`);
    assert.ok(Math.abs(m.centroid - rec.centroid) <= rec.centroid * 0.03, `${r.id}: centroid ${Math.round(m.centroid)} against ${rec.centroid} recorded`);
    assert.ok(Math.abs(m.presence - rec.presence) <= 0.5, `${r.id}: tone band ${m.presence.toFixed(2)} against ${rec.presence} recorded`);
    assert.ok(Math.abs(m.dullC - rec.dullC) <= rec.dullC * 0.04 && Math.abs(m.dullP - rec.dullP) <= 0.6, `${r.id}: the dullest stretch ${Math.round(m.dullC)} Hz, ${m.dullP.toFixed(1)} dB against ${rec.dullC} Hz, ${rec.dullP} dB recorded`);
    assert.ok(Math.abs(m.seam - rec.seam) <= 0.002, `${r.id}: seam ${m.seam} against ${rec.seam} recorded`);
  }
});

test('the measuring itself can tell a muffled file from a clear one', { skip: SKIP }, () => {
  // two seconds of a 300 Hz tone with a little 3 kHz: dull. The same with the 3 kHz raised: inside the band.
  const tone = (hi) => spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc=0.2*sin(2*PI*300*t)+${hi}*sin(2*PI*3000*t):s=44100:d=2`, '-ac', '2', '-f', 'f32le', '-'], { maxBuffer: 1 << 24 });
  const dull = tone(0.01); const clear = tone(0.2);
  const cent = (buf) => {
    const x = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength >> 2); const mono = new Float64Array(x.length >> 1);
    for (let i = 0; i < mono.length; i++) mono[i] = (x[2 * i] + x[2 * i + 1]) / 2;
    const { p, hz } = spectrum(mono, 44100); let num = 0; let den = 0; let mid = 0; let hi = 0;
    for (let k = 0; k < p.length; k++) { const f = hz(k); num += f * p[k]; den += p[k]; if (f >= 200 && f < 2000) mid += p[k]; if (f >= 2000 && f < 8000) hi += p[k]; }
    return { centroid: num / den, presence: 10 * Math.log10(hi / mid) };
  };
  const d = cent(dull.stdout); const c = cent(clear.stdout);
  assert.ok(Math.abs(d.centroid - (300 * 0.04 + 3000 * 0.0001) / 0.0401) < 15, `a known mix measures where arithmetic says: ${d.centroid}`);
  assert.ok(Math.abs(d.presence - 20 * Math.log10(0.01 / 0.2)) < 0.3, `and its band ratio: ${d.presence}`);
  assert.ok(d.centroid < G.centroid[0] && d.presence < G.presenceMin, 'the dull one fails both tone gates');
  assert.ok(Math.abs(c.centroid - 1650) < 15, `the even mix measures halfway between its two tones: ${c.centroid}`);
  assert.ok(c.centroid >= G.centroid[0] && c.presence >= G.presenceMin, 'the clear one passes both');
});

test('no master, stem or soundfont is kept beside the cues or the tools', () => {
  const bad = /\.(wav|sf2|sf3|sfz|flac|aiff?)$/i;
  const walk = (url, out = []) => { for (const e of readdirSync(url, { withFileTypes: true })) { if (e.isDirectory()) walk(new URL(e.name + '/', url), out); else out.push(url.pathname + e.name); } return out; };
  for (const dir of ['assets/audio/', 'tools/audio/']) {
    if (!existsSync(new URL(dir, root))) continue;
    assert.deepEqual(walk(new URL(dir, root)).filter((f) => bad.test(f)), [], `${dir} holds only scores, scripts, encoded cues and records`);
  }
  assert.ok(statSync(new URL('tools/audio/build.sh', root)).isFile(), 'the one command that rebuilds the score');
});
