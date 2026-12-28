// The shipped music, checked without ears: every file has a record and an index entry, and each cue is held to
// the gates of STYLE-2 section 11.1 (rules 6 and 7): length, loudness and true peak, tone (spectral centroid and
// the 2 to 8 kHz band against the 200 Hz to 2 kHz band), no silence gap, no DC offset, no clipped sample, a
// clean loop seam, and its size.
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
const FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0;
const SKIP = FFMPEG ? false : 'ffmpeg is not installed: the files are not measured here (the records are still checked)';

// the gates (the same numbers as GATES in tools/audio/analyse.py)
const G = { lufs: -18, lufsTol: 0.5, truePeakMax: -1.5, centroid: [1100, 2600], presenceMin: -14, silenceMax: 1.5, dcMax: 0.001, seamMax: 0.01,
  stretchCentroidMin: 900, cueBytesMax: 1600000, musicBytesMax: 18000000 };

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
test('the three cues heard most are in the library', () => {
  for (const id of ['hill-1979', 'wellington-street', 'desk-at-night']) assert.ok(music.some((r) => r.id === id), id);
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
  assert.ok(total <= G.musicBytesMax, `music totals ${total} bytes, within its 18 MB`);
});

test('the index is what tools/audio/build_index.py writes from the records', () => {
  const index = read('index.json');
  const want = { v: 1, music: {}, sfx: {} };
  for (const r of records) {
    want[r.kind === 'music' ? 'music' : 'sfx'][r.id] = { file: r.files[0], v: r.sha256.slice(0, 8), bytes: r.bytes, seconds: r.seconds,
      loop_s: r.loop ? r.loop.period_s : null, lufs: r.measured.integrated_lufs, title: r.title };
  }
  assert.deepEqual(index, want);
  assert.deepEqual(Object.keys(index.music), Object.keys(index.music).slice().sort(), 'sorted, so the file is stable');
});

test('lengths: a loop is a whole number of bars and carries its tail; nothing is cut short', () => {
  for (const r of music) {
    assert.ok(r.seconds >= 5 && r.seconds <= 130, `${r.id}: ${r.seconds} s`);
    if (r.form === 'loop') {
      assert.ok(r.loop, `${r.id}: a loop has a period`);
      assert.ok(Math.abs(r.loop.period_s - r.bars * 4 * 60 / r.tempo_bpm) < 1e-6, `${r.id}: the period ${r.loop.period_s} s is exactly ${r.bars} bars at ${r.tempo_bpm}`);
      const tail = r.seconds - r.loop.period_s;
      assert.ok(tail >= 0.5 && tail <= 8, `${r.id}: the file carries ${tail.toFixed(2)} s of tail past the period`);
    } else assert.equal(r.loop, null);
  }
  const by = Object.fromEntries(music.map((r) => [r.id, r]));
  assert.equal(by['wellington-street'].loop.period_s, 72);
  assert.equal(by['desk-at-night'].loop.period_s, 64);
  assert.ok(by['hill-1979'].seconds > 60 && by['hill-1979'].seconds < 72);
});

test('every record passes the gates: loudness, peak, tone (whole and by stretch), gaps, DC, clipping, seam', () => {
  for (const r of music) gates(fromRecord(r), r.id + ' (record)');
});

test('every file, decoded and measured here, passes the same gates and agrees with its record', { skip: SKIP }, () => {
  for (const r of music) {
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
