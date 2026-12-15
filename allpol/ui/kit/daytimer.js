// The fortnight as a Day-Timer page: one ruled sheet of bond for the two weeks of a turn, a date gutter on the
// left, the entries typed on the line. Days with nothing on them run together into one line ("Thu 7 to Sun 10:
// open") so the page shows what is booked, not a grid of empty boxes. Pure: a string from the engine's diary days.
import { esc } from '../core.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dnum = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? { d: +m[3], mon: MON[+m[2] - 1] } : { d: '', mon: '' }; };

/** One week as ruled lines: busy days on their own line, runs of two or more open days on one. */
function lines(days, today) {
  const out = [];
  for (let i = 0; i < days.length;) {
    const d = days[i];
    const busy = (d.entries || []).length > 0 || d.date === today;
    if (busy) { out.push({ from: d, to: d, entries: d.entries || [], today: d.date === today }); i++; continue; }
    let j = i;
    while (j + 1 < days.length && !(days[j + 1].entries || []).length && days[j + 1].date !== today) j++;
    out.push({ from: d, to: days[j], entries: [], today: false });
    i = j + 1;
  }
  return out;
}
const dayName = (d) => { const n = dnum(d.date); return `${esc(d.dow || '')} ${n.d}`; };
function line(l) {
  const one = l.from === l.to;
  const hol = l.entries.some((e) => e.kind === 'holiday');
  const when = one ? dayName(l.from) : `${dayName(l.from)}–${dnum(l.to.date).d}`;
  const body = l.entries.length
    ? l.entries.map((e) => `<span class="pr-dt-entry pr-dt-entry--${esc(e.kind || 'event')}">${e.time ? `<time>${esc(e.time)}</time> ` : ''}${esc(e.label)}</span>`).join('')
    : `<span class="pr-dt-open">${one ? 'Open' : 'Open days'}</span>`;
  return `<li class="pr-dt-line${l.today ? ' is-today' : ''}${hol ? ' is-holiday' : ''}${l.entries.length ? '' : ' is-open'}"><span class="pr-dt-day">${when}</span><span class="pr-dt-what">${body}</span></li>`;
}

/**
 * dayTimer(weeks: [{label, days}], { today, title, note }) -> html. Each week is {label, days} with days from the
 * engine's diary(); the page is a single bond sheet, the weeks side by side from 760px.
 */
export function dayTimer(weeks, opts = {}) {
  const list = (weeks || []).filter((w) => w && (w.days || []).length);
  const first = list[0]?.days[0], last = list[list.length - 1]?.days.slice(-1)[0];
  const span = first && last ? `${dnum(first.date).d} ${dnum(first.date).mon}–${dnum(last.date).d} ${dnum(last.date).mon}` : '';
  return `<section class="pr-daytimer g-stock stock--bond" aria-label="${esc(opts.title || 'The diary')}${span ? `, ${esc(span)}` : ''}"><header class="pr-dt-head"><span class="pr-dt-title">${esc(opts.title || 'The diary')}</span>${span ? `<span class="pr-dt-span">${esc(span)}</span>` : ''}</header><div class="pr-dt-weeks">${list.map((w) => `<div class="pr-dt-week"><h3 class="pr-dt-wk">${esc(w.label || '')}</h3><ol class="pr-dt-lines">${lines(w.days, opts.today).map(line).join('')}</ol></div>`).join('')}</div>${opts.note ? `<p class="pr-dt-note">${esc(opts.note)}</p>` : ''}</section>`;
}
