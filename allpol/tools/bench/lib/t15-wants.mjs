// The five who choose, three posts in a row by the same five. Rule under test: a want that somebody has met is gone, and
// he has a new one at the next count; a chair changes hands about once in two years. Does knowing them by heart still win?
import * as R from './rules.mjs'; import * as Ch from './chairs.mjs';
const N = 800, IDS = ['house', 'caucus', 'file', 'press', 'all'], pc = (x) => String(Math.round(100 * x)).padStart(3);
R.setT({});
const KINDS = Ch.K.kinds;
function wantsOf(seed, id, ep) { const q = R.rng(seed, 'want', id, ep); const a = q.pick(KINDS), b = q.pick(KINDS.filter((k) => k !== a)); const x = q.next(); return { loyal: 0, wants: [a, b], bar: x < 0.14 && !['project', 'seat'].includes(a) ? 'bought' : x < 0.3 ? 'pushed' : null }; }
// the habit: nearest to turning first; promise the want he had at the last count, without asking
const habit = (known) => (H, C, book, round, hours) => { let left = hours; const near = Ch.reading(H, C).rows.filter((q) => q.S < q.x.band + 3).sort((a, b) => b.S - a.S); for (const q of near) { if (left < 2) break; const m = { k: 'promise', kind: known[q.x.id] || 'credit' }; if (!R.legal(H, C, q.x, m, 1, book, round)) { const a = { k: 'argue' }; if (R.legal(H, C, q.x, a, 1, book, round)) { Ch.push(H, C, q.x, a, 1, book, H.person(q.x.m), round, 'you'); left -= 2; } continue; } Ch.push(H, C, q.x, m, 1, book, H.person(q.x.m), round, 'you'); left -= 2; } return hours - left; };
for (const renew of [false, true]) for (const D of [-5, 0, 5]) {
  const out = {};
  for (const bot of ['habit', 'careful', 'none']) { const w = [0, 0, 0]; let pr = 0;
    for (let s = 0; s < N; s++) { const book = R.newBook(), ep = Object.fromEntries(IDS.map((i) => [i, 0])), known = {}; const r = R.rng(s, 'L'), turn = R.rng(s, 'turnover');
      for (let k = 0; k < 3; k++) {
        const H = Ch.house({ seed: s, book }); H.person = (m) => wantsOf(s, m.id, renew ? ep[m.id] : 0);
        if (k === 0) for (const i of IDS) known[i] = H.person({ id: i }).wants[0]; // he learned them at the first count
        const people = IDS.map((id) => ({ id, L: 50 + D + r.normal(0, 6), them: 50, trust: 45 + r.normal(0, 8) })), C = Ch.open({ seed: s, id: 'post' + k, week: 1 + 13 * k, people });
        Ch.BOTS.habit = habit({ ...known }); const now = Object.fromEntries(IDS.map((i) => [i, H.person({ id: i }).wants[0]]));
        const z = Ch.run(H, C, bot, { rival: 2, pen: 'all' }); w[k] += z.won; pr += z.promises;
        for (const p of book.promises) if (p.status === 'open') p.status = 'kept';
        for (const x of C.mem) { if (x.pushes.some((p) => p.k === 'promise' && p.kind === now[x.id])) ep[x.id]++; else if (turn.chance(0.125)) ep[x.id] += 100; known[x.id] = now[x.id]; }
      } }
    out[bot] = [...w.map((x) => pc(x / N)), `(${(pr / N / 3).toFixed(1)} promises a post)`]; }
  console.log(renew ? 'wants change ' : 'wants stay   ', 'start', String(D).padStart(2), '|', Object.entries(out).map(([b, v]) => `${b.padEnd(7)} post 1, 2, 3: ${v.join(' ')}`).join(' | '));
}
