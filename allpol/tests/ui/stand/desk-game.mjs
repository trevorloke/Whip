// A stand-in for the game, for the bare stand of the desk and the morning page (desk.html) and for their tests: it
// holds a sheet of the fixtures and answers the methods the pages call, by the plainest version of the rules. The
// real rules are the engine's. It works in the browser and in Node.
const clone = (v) => JSON.parse(JSON.stringify(v));
const hoursOf = (p) => (/evening/.test(p.hours || '') ? 0 : Number.parseInt(p.hours, 10) || 0);

/** The sheet of a case: the case laid over the first fortnight. */
export function sheetOf(base, more, name) {
  const c = name && name !== 'first-fortnight' ? more.sheets[name] : null;
  const s = { ...clone(base), ...clone(c || {}) };
  if (c?.only) s.six = s.six.filter((p) => c.only.includes(p.id));
  delete s.only;
  for (const f of s.folders || []) for (const k of ['yes', 'no']) f[k] = f[k].filter((id) => s.six.some((p) => p.id === id));
  return s;
}

/** standIn({ base, more, morning, cases }) → the methods of Game that the pages call, playing one case after another. */
export function standIn({ base, more, morning, cases = ['first-fortnight', 'recess', 'debts'], light = null }) {
  const share = { afternoon: 0.5, dusk: 0.8, night: 1 }[light];
  let round = 0, s = sheetOf(base, more, cases[0]), page = null;
  const open = () => 44 + (s.notice?.kind === 'question' ? 32 : 0);
  const claims = new Map();
  function settle() {
    const d = s.diary, yes = s.six.filter((p) => p.answered === 'yes' || p.answered === 'keep');
    d.lines = [...yes.map((p) => ({ id: p.id, label: p.name.replace(/^Rev\. /, ''), hours: /evening/.test(p.hours) ? 'evenings' : p.hours.replace(' hours', '') })), ...[...claims].map(([k, h]) => ({ id: `claim:${k}`, label: h.label, hours: String(h.hours) }))];
    const people = yes.reduce((n, p) => n + hoursOf(p), 0) + s.six.filter((p) => p.answered === 'no').length;
    d.planned = Math.min(d.open, people + [...claims.values()].reduce((n, h) => n + h.hours, 0));
    d.over = people > open() ? `That is ${people - open()} hours more than people can have. It comes out of the riding.` : null;
    for (const p of s.six) p.over = !p.answered && people + hoursOf(p) > open() ? 'That leaves nothing for the riding.' : null;
  }
  const at = (id) => s.six.find((p) => p.id === id);
  return {
    log: [],
    get round() { return round; },
    desk() { const d = clone(s); if (share) d.diary.planned = Math.round(d.diary.open * share); return d; },
    answer(id, how) { this.log.push(['answer', id, how]); at(id).answered = how; settle(); },
    settleWord(id, how) { this.log.push(['settleWord', id, how]); at(id).answered = how; settle(); },
    takeFolder(id) {
      this.log.push(['takeFolder', id]);
      const f = s.folders.find((x) => x.id === id);
      claims.clear();
      for (const x of s.folders) x.taken = x === f;
      for (const p of s.six) if (!p.owed) p.answered = f.yes.includes(p.id) ? 'yes' : f.no.includes(p.id) ? 'no' : p.answered;
      for (const h of f.hours) claims.set(h.claim, h);
      settle();
    },
    clearDiary() { this.log.push(['clearDiary']); claims.clear(); for (const p of s.six) p.answered = null; for (const f of s.folders) f.taken = false; settle(); },
    setClaim(claim, hours) { this.log.push(['setClaim', claim, hours]); if (hours) claims.get(claim).hours = hours; else claims.delete(claim); settle(); },
    endFortnight() {
      this.log.push(['endFortnight']);
      const own = more.mornings[cases[round]] || {};
      page = { ...clone(morning), ...clone(own) };
      // the played pages belong to the played answers: whoever was answered otherwise says so in one plain line
      const played = { yes: 1, no: 1, word: 1, keep: 1 };
      page.did = page.did.filter((d) => { const p = s.six.find((x) => x.who === d.who); return !p || played[p.answered]; });
      for (const p of s.six) if (!p.answered && p.trust !== 'Gone' && page.did.length < 5) page.did.push({ who: p.who, name: p.name, line: `${p.name} heard nothing from you,`, because: 'because you left it.', more: null });
      round = Math.min(round + 1, cases.length - 1);
      claims.clear();
      s = sheetOf(base, more, cases[round]);
      return { morning: true };
    },
    morning: () => clone(page || { ...morning, ...(more.mornings[cases[0]] || {}) }),
  };
}
