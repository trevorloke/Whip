// A post decided by five people: how often each kind of player gets it, by how far ahead or behind he starts.
import * as R from './rules.mjs'; import * as Ch from './chairs.mjs';
const N = +(process.argv[2] || 400), patch = JSON.parse(process.argv[3] || '{}'); Ch.setK(patch); const phi = R.phi;
for (const rival of (process.argv[4]||'2,4').split(',').map(Number)) { console.log(`rival has ${rival} hours a fortnight`, JSON.stringify(patch));
for (const D of [-15, -10, -5, 0, 5, 10, 15]) {
  const o = {};
  for (const bot of Object.keys(Ch.BOTS)) { let w = 0, h = 0, pr = 0; for (let s = 0; s < N; s++) { const book = R.newBook(), H = Ch.house({ seed: s, book }), r = R.rng(s, 'L'); const people = ['serve', 'whip', 'chair', 'press', 'secretary'].map((id) => ({ id, L: 50 + D + r.normal(0, 6), them: 50, trust: 45 + r.normal(0, 8) })); const C = Ch.open({ seed: s, id: 'post', week: 1, people }); const res = Ch.run(H, C, bot, { rival, pen: 'secretary' }); w += res.won; h += res.used; pr += res.promises; } o[bot] = [Math.round(100 * w / N), (h / N).toFixed(0), (pr / N).toFixed(1)]; }
  console.log(`start ${String(D).padStart(3)} | tested sum alone ${String(Math.round(100 * phi(D / 6.4))).padStart(3)} |`, Object.entries(o).map(([k, v]) => `${k} ${v[0]} (${v[1]}h, ${v[2]}p)`).join(' | '));
} }
