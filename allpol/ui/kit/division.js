// A recorded division as the Votes and Proceedings print it (Big Board item 8): one sheet of bond with the motion,
// YEAS and NAYS as two big numerals, ONE result mark (a solid ink banner in words, the stamp beside it only as
// decoration), the House as a hemicycle coloured yea, nay and away, the player's own vote in a sentence, the faces of
// the members who broke from their party, and every name in columns. Used by the #vote page and the division posts.
import { art, esc, who } from '../core.js';
import { partyNames } from './board.js';

/** Members who voted against the way most of their own party voted, from the division's standing sequence. */
export function rebelsOf(sequence) {
  const side = {};
  for (const ph of sequence || []) for (const row of ph.rows || []) for (const id of row) side[id] = ph.phase === 'yeas' ? 'yea' : 'nay';
  const people = Object.keys(side).map((id) => { try { return who(id); } catch { return null; } }).filter(Boolean);
  const tally = {};
  for (const w of people) { const t = (tally[w.party] ||= { yea: 0, nay: 0 }); t[side[w.id]]++; }
  return people.filter((w) => { const t = tally[w.party]; return t && t.yea !== t.nay && side[w.id] !== (t.yea > t.nay ? 'yea' : 'nay'); });
}
/** The names on each side, from the sequence (empty when the record keeps no names). */
export function namesOf(sequence) {
  const out = { yeas: [], nays: [] };
  for (const ph of sequence || []) for (const row of ph.rows || []) for (const id of row) { let n = null; try { n = who(id)?.name; } catch { n = null; } if (n) out[ph.phase === 'yeas' ? 'yeas' : 'nays'].push(n); }
  return out;
}

/**
 * vpSheet({number, motion, when, yeas, nays, carried, fell, byParty, names:{yeas,nays}, rebels:[person],
 * playerVote, lineWord, free, total}) → the sheet.
 */
export function vpSheet(o = {}) {
  const yeas = +o.yeas || 0, nays = +o.nays || 0;
  const carried = o.carried != null ? !!o.carried : yeas > nays;
  const total = o.total || 282;
  const away = Math.max(0, total - yeas - nays);
  const words = `${carried ? 'CARRIED' : 'NEGATIVED'} ${yeas} to ${nays}`;
  const arc = art.seatArc({ yea: yeas, nay: nays, away }, { order: ['yea', 'nay', 'away'], total, majority: Math.floor(total / 2) + 1, names: { yea: 'Yeas', nay: 'Nays', away: 'Away or not voting' }, fills: { yea: 'var(--p-green)', nay: 'var(--p-red)', away: 'var(--p-rule)' }, label: `How the House divided: ${yeas} yeas, ${nays} nays, ${away} away or not voting.` });
  const pn = partyNames((o.byParty || []).map((r) => r.party));
  const parties = (o.byParty || []).length ? `<table class="ui-table pr-vp-parties"><caption class="ui-sr">By party</caption><thead><tr><th scope="col">Party</th><th scope="col">Yeas</th><th scope="col">Nays</th><th scope="col">Away</th></tr></thead><tbody>${o.byParty.map((r) => `<tr><th scope="row">${art.partyMark(r.party, 20)} ${esc(pn[r.party] || r.party)}</th><td>${esc(r.yeas)}</td><td>${esc(r.nays)}</td><td>${esc(r.absent ?? 0)}</td></tr>`).join('')}</tbody></table>` : '';
  const you = o.playerVote ? `<p class="pr-vp-you"><span class="pr-hand" aria-hidden="true">☛</span> You ${o.playerVote === 'yea' ? 'rose for the yeas' : o.playerVote === 'nay' ? 'rose for the nays' : o.playerVote === 'abstain' ? 'stayed in your seat' : 'were away'}${o.free ? ': a free vote, no whip instructed you.' : o.lineWord ? `; the whip's line was ${esc(o.lineWord)}.` : '.'}</p>` : '';
  const rebels = (o.rebels || []).length ? `<section class="pr-vp-rebels"><h4>Broke from their party (${o.rebels.length})</h4><ul>${o.rebels.slice(0, 12).map((w) => `<li>${(() => { try { return art.face(w, { size: 40, frame: 'round' }); } catch { return ''; } })()}<a href="#person/${esc(w.id)}">${esc(w.name)}</a></li>`).join('')}</ul>${o.rebels.length > 12 ? `<p class="pr-vp-more">And ${o.rebels.length - 12} more.</p>` : ''}</section>` : '';
  const N = o.names || {};
  const names = (N.yeas || []).length || (N.nays || []).length ? `<details class="pr-vp-names"><summary>Every name, as the Clerk read them</summary><div class="pr-vp-cols"><section><h4>Yeas (${(N.yeas || []).length})</h4><ul>${(N.yeas || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section><section><h4>Nays (${(N.nays || []).length})</h4><ul>${(N.nays || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section></div></details>` : '';
  return `<article class="g-stock stock--bond pr-vp${o.fell ? ' is-fell' : ''}" aria-label="${esc(`Division${o.number ? ` No. ${o.number}` : ''}: ${o.motion || ''}. ${words}.`)}">`
    + `<header class="pr-vp-head"><p class="pr-vp-k">Votes and Proceedings${o.number ? ` · Division No. ${esc(o.number)}` : ''}${o.when ? ` · ${esc(o.when)}` : ''}</p><h3 class="pr-vp-motion">${esc(o.motion || '')}</h3></header>`
    + `<div class="g-studio pr-vp-tally">${art.bigNumber({ value: yeas, label: 'Yeas' })}${art.bigNumber({ value: nays, label: 'Nays' })}</div>`
    + `<div class="pr-vp-result"><p class="pr-vp-banner" role="status" data-result>${esc(words)}${o.fell ? '<span>The government has lost the confidence of the House</span>' : ''}</p><span class="pr-vp-stamp" aria-hidden="true" data-stamp-in>${art.stamp(carried ? 'CARRIED' : 'NEGATIVED', { tone: carried && !o.fell ? 'green' : 'red', size: 110 })}</span></div>`
    + `${you}${arc}${parties}${rebels}${names}</article>`;
}
