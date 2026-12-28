// The computer players and the other side's broker. Everybody here sees only what a player would see.
import * as R from './rules.mjs';
const { T: _t } = R;
const TT = () => R.T;
// ------------------------------------------------------------------------------------------------ reading the count
/** A side's own count: the odds of winning, and what moving one member would do to them. */
export function reading(H, C, who, side, book, { ahead = 0, round = null } = {}) {
  const T = TT();
  let mu = 0, va = 0; const rows = [];
  const sur = T.surprise[C.conf];
  for (const x of C.mem) {
    if (x.away) { rows.push({ x, S: null }); continue; }
    const sounded = who === 'you' ? !!x.sounded : false;
    const S = x.fixed ? x.S : R.seen(H, C, x, who, sounded);
    const e = R.doubt(H, C, x, who, sounded);
    const sd = Math.sqrt(e * e + T.wobble * T.wobble + ahead * ahead * 16);
    const [y, n] = R.odds(S, x.band, sd);
    mu += (y - n) * (1 - sur); va += (y + n - (y - n) ** 2) + sur;
    rows.push({ x, S, sd, y, n });
  }
  // an honest count allows for the evenings the other side still has, and for one's own hopes
  if (who === 'you' && round !== null) { const his = Math.max(0, TT().rounds - round - (side > 0 ? 1 : 0)); mu -= side * (T.allow.pace * his + T.allow.last); va += T.allow.sd ** 2; }
  const win = (m, v) => { const s = Math.sqrt(Math.max(0.3, v)); return side > 0 ? 1 - R.phi((0.5 - m) / s) : R.phi((0.5 - m) / s); };
  const P = win(mu, va);
  const swing = (r, dS) => { const [y, n] = R.odds(r.S + dS, r.x.band, r.sd); return win(mu + (y - n) - (r.y - r.n), va + (y + n - (y - n) ** 2) - (r.y + r.n - (r.y - r.n) ** 2)) - P; };
  const gain = (dm) => win(mu + dm, va) - P;
  return { mu, va, P, rows, swing, gain, win };
}
const kindFor = (H, x, knows, r) => { const P = H.person(x.m); return knows ? P.wants[0] : r.pick(['cover', 'visit', 'project', 'file', 'credit']); };

// ------------------------------------------------------------------------------------------------ the other side
export const STYLES = { steady: { steady: 1.5, promise: 0.8, argue: 1, press: 0.6, fetch: 1.2, breaks: 0.08 }, raider: { steady: 0.8, promise: 1.1, argue: 1.2, press: 1.4, fetch: 1, breaks: 0.25 }, paymaster: { steady: 0.9, promise: 1.6, argue: 0.8, press: 0.8, fetch: 1, breaks: 0.45 } };
export function brokerEvening(H, C, side, book, round, { hours, who = 'broker', noise = 0.25 } = {}) {
  const T = TT(), st = STYLES[H.brokerStyle] || STYLES.raider;
  let left = hours; const did = [];
  const r = R.rng(H.seed, C.v.id, who, 'evening', round, H.salt || 0);
  for (let g = 0; g < 6 && left >= 1; g++) {
    const V = reading(H, C, who, side, book);
    const stays = T.stays && C.conf === 'confidence' && (who === 'broker' || T.stays > 1);
    if (!stays && (V.P > 0.985 || V.P < 0.01)) break;
    let best = null;
    for (const row of V.rows) {
      const x = row.x;
      if (x.fixed) continue;
      if (x.away) { const m = { k: 'fetch' }; if (T.h.fetch <= left && R.legal(H, C, x, m, side, book, round, who)) { const u = V.gain(side * 0.75) * st.fetch / T.h.fetch * (1 + noise * r.normal(0, 1)); if (!best || u > best.u) best = { u, x, m }; } continue; }
      if (Math.abs(row.S) > x.band + 30) continue;
      const knows = R.rng(H.seed, 'brokerknows', C.v.parl, x.id).chance(0.6), Pn = H.person(x.m);
      for (const m of [{ k: 'steady' }, { k: 'argue' }, { k: 'promise', kind: kindFor(H, x, knows, R.rng(H.seed, 'bk', x.id)) }, { k: 'press' }]) {
        if (T.h[m.k] > left || !R.legal(H, C, x, m, side, book, round, who)) continue;
        // he does not know what puts a member off unless he knows the member
        const guess = R.worth(H, C, x, m, side, book, knows ? Pn : { ...Pn, bar: null });
        if (guess <= 0) continue;
        const u = V.swing(row, side * guess) * (st[m.k] || 1) / T.h[m.k] * (1 + noise * r.normal(0, 1));
        if (!best || u > best.u) best = { u, x, m };
      }
    }
    if (!best || (!stays && best.u < 0.002)) break;
    R.play(H, C, best.x, best.m, side, book, H.person(best.x.m), round, who);
    left -= T.h[best.m.k]; did.push([best.x.id, best.m.k, best.m.kind]);
  }
  return did;
}
/** The player's own side has a fixer too. He sees what the rival sees, works fewer hours, and tells the player what he did. */
export function colleagueEvening(H, C, side, round) {
  const hours = TT().colleague; if (!hours || !H.otherParty) return;
  const k = [H.party, H.otherParty, H.side, H.brokerStyle];
  H.party = k[1]; H.otherParty = k[0]; H.side = -side; H.brokerStyle = 'steady';
  brokerEvening(H, C, side, (C.colleague ||= R.newBook({ standing: 55, word: 50 })), round, { hours, who: 'colleague' });
  [H.party, H.otherParty, H.side, H.brokerStyle] = k;
}
/** Each side's own whip's office: a word with its most doubtful member. It works whether or not the player does. */
export function deputyEvening(H, C, side, party, round, book) {
  const T = TT(); let left = T.deputyHours;
  while (left >= T.h.steady) {
    let best = null;
    for (const x of C.mem) {
      if (x.fixed || x.away || x.you || x.m.party !== party) continue;
      if (x.pushes.some((p) => p.side === side && p.k === 'steady')) continue;
      const S = x.S0 + R.rng(H.seed, C.v.id, x.id, 'err', 'dep' + side).normal(0, 8), z = S * side - x.band;
      if (z > 18 || z < -14) continue;
      const u = Math.abs(z - 2); if (!best || u < best.u) best = { u, x };
    }
    if (!best) return;
    const x = best.x, n = T.steady * T.fade[Math.min(x.n[side], 3)] * (H.person(x.m).bar === 'pushed' ? 0.3 : 1) * side;
    x.n[side]++; x.pushes.push({ by: 'dep' + side, side, k: 'steady', n, round, hours: 0, heard: {}, before: x.S }); x.S += n;
    left -= T.h.steady;
  }
}

// ------------------------------------------------------------------------------------------------ the players
const menu = (T) => [{ k: 'argue' }, ...R.KINDS.map((kind) => ({ k: 'promise', kind })), { k: 'favour' }, { k: 'press' }, { k: 'steady' }, { k: 'pair' }];
/** What the player believes a move is worth: exact once he has sounded the member, a fair guess before. */
export function expected(H, C, x, m, side, book) {
  const known = book.known[`${H.parl}|${x.id}`];
  const P = H.person(x.m);
  if ((book.shut?.[x.id] || 0) > C.week && m.k !== 'press') return 0;
  if (known && known.met === (book.met[x.id] || 0)) return R.worth(H, C, x, m, side, book, P);
  if (m.k === 'promise') return R.T.kinds[m.kind].v * 0.5 * R.belief(book, x.id) * R.T.fade[Math.min(x.n[side], 3)];
  if (m.k === 'argue') return (R.T.argue.base + 2 + ((book.trust[x.id] ?? 40) - 40) / R.T.argue.trust) * R.T.fade[Math.min(x.n[side], 3)] * R.weight(book);
  return R.worth(H, C, x, m, side, book, { ...P, bar: null }) * (m.k === 'press' || m.k === 'steady' ? 0.72 : 1);
}
export function sound(H, x, book) { x.sounded = true; book.known[`${H.parl}|${x.id}`] = { met: book.met[x.id] || 0 }; x.pushes.push({ by: 'you', side: 0, k: 'sound', n: 0, round: -1, hours: R.T.h.sound }); }

export const PLAYERS = {
  nothing: { evening: () => 0, keep: 'all', quiet: false, lend: () => true },
  /** Any legal move on anybody in doubt. */
  random: {
    keep: 'half', quiet: false, lend: (r) => r.chance(0.5),
    evening(H, C, side, book, round, hours) {
      const T = TT(), r = R.rng(H.seed, C.v.id, 'random', round); let left = hours;
      for (let g = 0; g < 8 && left > 0; g++) {
        const V = reading(H, C, 'you', side, book, { round });
        const pool = V.rows.filter((q) => !q.x.fixed && !q.x.you && (q.x.away || Math.abs(q.S) < q.x.band + 28));
        const q = r.pick(pool); if (!q) break;
        const ms = [...menu(T), { k: 'fetch' }, { k: 'sound' }].filter((m) => T.h[m.k] <= left && (m.k === 'sound' ? !q.x.away && !q.x.sounded : R.legal(H, C, q.x, m, side, book, round)));
        const m = r.pick(ms); if (!m) continue;
        if (m.k === 'sound') sound(H, q.x, book); else R.play(H, C, q.x, m, side, book, H.person(q.x.m), round, 'you');
        left -= T.h[m.k];
      }
      return hours - left;
    },
  },
  /** The lowest price on the list, every time: the fewest hours now for a member one move away. */
  cheapest: {
    keep: 'leftover', quiet: false, lend: (r, m) => Math.abs(m) > 2,      // he keeps it when it costs him nothing today
    evening(H, C, side, book, round, hours) {
      const T = TT(); let left = hours;
      for (let g = 0; g < 8 && left > 0; g++) {
        const V = reading(H, C, 'you', side, book, { round });
        if (V.mu * side > 2.5) break;
        let best = null;
        for (const q of V.rows) {
          const x = q.x; if (x.fixed || x.you) continue;
          if (x.away) { if (T.h.fetch <= left && R.legal(H, C, x, { k: 'fetch' }, side, book, round)) { const p = [T.h.fetch, 0]; if (!best || p[0] < best.p[0] || (p[0] === best.p[0] && p[1] < best.p[1])) best = { x, m: { k: 'fetch' }, p }; } continue; }
          const z = q.S * side; if (z > x.band + 4) continue;
          const need = z < -x.band ? -x.band - z : x.band - z;
          for (const m of menu(T)) {
            if (T.h[m.k] > left || !R.legal(H, C, x, m, side, book, round)) continue;
            const w = expected(H, C, x, m, side, book); if (w <= need) continue;
            const p = [T.h[m.k], need]; if (!best || p[0] < best.p[0] || (p[0] === best.p[0] && p[1] < best.p[1])) best = { x, m, p };
          }
        }
        if (!best) break;
        R.play(H, C, best.x, best.m, side, book, H.person(best.x.m), round, 'you'); left -= T.h[best.m.k];
      }
      return hours - left;
    },
  },
  /** Counts the odds, sounds people out, thinks about the reply, and about what each promise will cost in the spring. */
  ahead: {
    keep: 'all', quiet: true, pick: true, lend: (r, m, imp) => imp < 3 || Math.abs(m) > 4,
    evening(H, C, side, book, round, hours, ctx) { return aheadEvening(H, C, side, book, round, hours, ctx, {}); },
  },
};
export function aheadEvening(H, C, side, book, round, hours, ctx = {}, opt = {}) {
  const T = TT(); let left = hours; const imp = R.importance(C.v), leftRounds = T.rounds - 1 - round;
  const price = { hour: 0.006, later: 0.002 * (1 + (ctx.owedHours || 0) / 20), standing: 0.002 * (book.standing < 25 ? 2.5 : 1), favour: 0.06, ...(opt.price || {}) };
  for (let g = 0; g < 10 && left > 0; g++) {
    const V = reading(H, C, 'you', side, book, { round });
    if (V.P > 0.94 || (V.P < 0.02 && round > 0)) break;
    // the sheet: only the names a player is shown (those nearest to a change of mind that would help)
    if (opt.sheet && !C.sheet) {
      const z = V.rows.filter((q) => !q.x.fixed && !q.x.you && (!H.inv || H.inv.has(q.x.id)) && (q.x.away ? R.legal(H, C, q.x, { k: 'fetch' }, side, book, round) : q.S * side < q.x.band + 6)).map((q) => ({ id: q.x.id, u: q.x.away ? 2 : Math.abs(q.S * side - (q.S * side < -q.x.band ? -q.x.band : q.x.band)) }));
      C.sheet = new Set(z.sort((a, b) => a.u - b.u).slice(0, opt.sheet).map((q) => q.id));
    }
    let best = null;
    const consider = (u, x, m) => { if (opt.only && !opt.only(m)) return; if (opt.first && round === 0 && g === 0 && !opt.first(m)) return; if ((u > 0 || (opt.first && round === 0 && g === 0)) && (!best || u > best.u)) best = { u, x, m }; };
    for (const q of V.rows) {
      const x = q.x; if (x.fixed || x.you || (C.sheet && !C.sheet.has(x.id))) continue;
      if (x.away) { const m = { k: 'fetch' }; if (T.h.fetch <= left && R.legal(H, C, x, m, side, book, round)) consider((V.gain(side * 0.75) * imp - T.fetchStanding * price.standing) / T.h.fetch - price.hour, x, m); continue; }
      if (Math.abs(q.S) > x.band + 30) continue;
      let top = 0;
      for (const m of menu(T)) {
        if (!R.legal(H, C, x, m, side, book, round)) continue;
        const w = expected(H, C, x, m, side, book); if (w <= 0) continue;
        const d = V.swing(q, side * w) * imp;
        top = Math.max(top, d / T.h[m.k]);
        if (T.h[m.k] > left) continue;
        let cost = 0;
        if (m.k === 'promise') { const K = T.kinds[m.kind]; cost = K.h * price.later + K.s * (m.kind === 'vote' ? 0.6 : 1) * price.standing; }
        if (m.k === 'favour') cost = price.favour;
        if (m.k === 'press') cost = 0.02; if (m.k === 'pair') cost = T.pairStanding * price.standing;
        consider((d - cost) / T.h[m.k] - price.hour, x, m);
      }
      // what he wants and where he stands is worth an hour when he could decide it
      if (!x.sounded && left >= 1 + T.h.promise && !(opt.noSound)) consider(top * (book.known[`${H.parl}|${x.id}`] ? 0.45 : 1.25) - price.hour, x, { k: 'sound' });
    }
    if (!best) break;
    if (best.m.k === 'sound') sound(H, best.x, book);
    else R.play(H, C, best.x, best.m, side, book, H.person(best.x.m), round, 'you');
    left -= T.h[best.m.k];
  }
  return hours - left;
}
/** Players who only ever use one kind of move (they still count odds and sound people out): is any move enough alone? */
for (const k of ['argue', 'promise', 'favour', 'press', 'steady', 'fetch', 'pair']) PLAYERS[`only-${k}`] = { lend: PLAYERS.ahead.lend, keep: 'all', quiet: k === 'favour', pick: true, evening: (H, C, side, book, round, hours, ctx) => aheadEvening(H, C, side, book, round, hours, ctx, { only: (m) => m.k === k || m.k === 'sound', noSound: ['steady', 'fetch', 'pair', 'favour'].includes(k), price: { favour: 0.02 } }) };

/** Never keeps his word (everything else as the careful player): does lying pay? */
PLAYERS.liar = { ...PLAYERS.ahead, keep: 'none', lend: () => false, evening: (H, C, side, book, round, hours, ctx) => aheadEvening(H, C, side, book, round, hours, ctx, { price: { later: 0, standing: 0.001 } }) };
/** Good at tonight's vote, blind to the spring: no price put on promises, favours or standing. */
PLAYERS.tonight = { ...PLAYERS.ahead, quiet: false, evening: (H, C, side, book, round, hours, ctx) => aheadEvening(H, C, side, book, round, hours, ctx, { price: { later: 0, standing: 0, favour: 0, hour: 0.001 } }) };
/** Looks ahead, but never sounds anybody out. */
PLAYERS.blind = { ...PLAYERS.ahead, evening: (H, C, side, book, round, hours, ctx) => aheadEvening(H, C, side, book, round, hours, ctx, { noSound: true }) };
/** The careful player, shown only so many names for the whole vote. */
for (const n of [3, 5, 7, 10]) PLAYERS[`sheet${n}`] = { ...PLAYERS.ahead, evening: (H, C, side, book, round, hours, ctx) => aheadEvening(H, C, side, book, round, hours, ctx, { sheet: n }) };
