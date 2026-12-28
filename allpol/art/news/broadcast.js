// TV bulletin, radio phone-in, ticker, wire strip, gossip column and the Hansard record (ARCH §9.6).
// The real 1979 programmes (CBC's The National, As It Happens, Radio-Canada's Téléjournal, CTV National News)
// get original period-style title cards drawn for AllPol: wordmarks in our own lettering, no network logos.
import { esc, PARTY } from '../util.js';
import { face } from '../faces.js';
import { longDate } from './masthead.js';

/** Which real programme a tv/radio object is, from its show, network, outlet id or name. */
export function broadcastKey(x) {
  const t = `${(x && x.show) || ''} | ${(x && x.network) || ''} | ${(x && (x.outletId || x.id)) || ''} | ${(x && (x.station || x.name)) || ''}`.toLowerCase();
  if (/as it happens|o-aih/.test(t)) return 'aih';
  if (/t[ée]l[ée]journal|radio-canada|o-telejournal/.test(t)) return 'telejournal';
  if (/\bctv\b|o-ctvnews/.test(t)) return 'ctv';
  if (/the national|o-national|\bcbc television\b/.test(t)) return 'national';
  if (/morningside/.test(t)) return 'morningside';
  if (/\bthe house\b|o-thehouse/.test(t)) return 'thehouse';
  return null;
}
const IDENT = {
  national: { top: 'CBC TELEVISION', name: 'THE NATIONAL', sub: 'Ten o’clock, coast to coast' },
  telejournal: { top: 'RADIO-CANADA', name: 'LE TÉLÉJOURNAL', sub: 'The evening news, coast to coast' },
  ctv: { top: 'CTV', name: 'NATIONAL NEWS', sub: 'Eleven o’clock' },
  aih: { top: 'CBC RADIO', name: 'As It Happens', sub: 'The phone-out show, weeknights' },
  morningside: { top: 'CBC RADIO', name: 'Morningside', sub: 'Weekday mornings' },
  thehouse: { top: 'CBC RADIO', name: 'The House', sub: 'Saturday mornings, from Parliament Hill' },
};
/** A title card for the real programme, or ''. */
export function ident(key) {
  const i = IDENT[key];
  if (!i) return '';
  return `<div class="ap-ident ap-ident--${key}" aria-hidden="true"><span class="ap-ident-top">${esc(i.top)}</span><b class="ap-ident-name">${esc(i.name)}</b><span class="ap-ident-sub">${esc(i.sub)}</span></div>`;
}

/**
 * radioCard(radio, { mode }) -> html. radio: {show, station, freq?, host: Who, callers: [{from, text}], topic?}
 * The set: the host's print by the dial where one is held, a lamp per caller's line (the one on air is lit), and the calls below,
 * each with its line's lamp. ui/kit/radio.js moves the air to the caller the listener reads.
 */
export function radioCard(radio, opts = {}) {
  const r = radio || {};
  const freq = r.freq || (String(r.station || '').match(/\d{3,4}/) || ['1050'])[0];
  // the marks stand evenly on the glass, so the needle is set between the two it falls between
  const at = [550, 700, 900, 1100, 1300, 1600], fq = Math.max(at[0], Math.min(at[5], Number(freq) || 1050));
  const k = Math.min(4, at.findLastIndex((m) => m <= fq)), pos = 4 + ((k + (fq - at[k]) / (at[k + 1] - at[k])) / 5) * 92;
  const key = broadcastKey(r);
  const calls = r.callers || [];
  const still = r.host ? face(r.host, { size: 'sm', frame: 'news' }) : ''; // the host's print by the dial, where one is held
  const lamps = calls.map((c, i) => `<i class="ap-lamp${i ? '' : ' is-lit'}" data-line="${i}"></i>`).join('');
  return `<article class="ap-radio${key ? ' ap-radio--' + key : ''}" data-radio aria-label="${esc((r.show || 'Open Line') + ' on ' + (r.station || ''))}">` + ident(key)
    + `<div class="ap-radio-set"><div class="ap-radio-grille" aria-hidden="true"></div>`
    + `<div class="ap-radio-face-row">${still ? `<span class="ap-radio-head">${still}</span>` : ''}<div class="ap-radio-dial"><div class="ap-radio-scale">${at.map((f) => `<span>${f}</span>`).join('')}</div><i class="ap-radio-needle" style="left:${pos.toFixed(1)}%"></i></div></div>`
    + `<div class="ap-radio-id"><b>${esc(r.station || '')}</b><span>${esc(r.show || 'Open Line')}</span><em class="ap-onair">ON AIR</em></div>`
    + (calls.length ? `<div class="ap-radio-lamps" aria-hidden="true"><span>Lines</span>${lamps}</div>` : '') + `</div>`
    + `<div class="ap-radio-host"><div><b>${esc(r.host ? r.host.name : '')}</b>${r.topic ? `<span>${esc(r.topic)}</span>` : ''}</div></div>`
    + `<ol class="ap-radio-calls">${calls.map((c, i) => `<li data-line="${i}" tabindex="0"${i ? '' : ' aria-current="true"'}><span class="ap-caller"><i class="ap-lamp${i ? '' : ' is-lit'}" aria-hidden="true"></i>Line ${i + 1}: ${esc(c.from)}<em class="ap-caller-air">${i ? '' : 'On air'}</em></span><p>${esc(c.text)}</p></li>`).join('')}</ol></article>`;
}

/** ticker([{text, outletId?, urgent?}], { label }) -> html. Items are de-duplicated; with two or more the track is
 *  doubled for a seamless loop, with one it stands still (no headline chasing itself). Reduced motion: static. */
export function ticker(items, opts = {}) {
  const seen = new Set();
  const uniq = (items || []).map((x) => (typeof x === 'string' ? { text: x } : x || {})).filter((it) => {
    const k = String(it.text || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const list = uniq.map((it) => `<span class="ap-tick${it.urgent ? ' is-urgent' : ''}">${esc(it.text)}</span>`).join('<span class="ap-tick-sep" aria-hidden="true">◆</span>');
  const loop = uniq.length > 1;
  return `<div class="ap-ticker${loop ? '' : ' is-static'}" role="marquee" aria-label="${esc(opts.label || 'Headlines')}"><b class="ap-ticker-label">${esc(opts.label || 'LATEST')}</b><div class="ap-ticker-view"><div class="ap-ticker-track">${list}${loop ? `<span class="ap-tick-sep" aria-hidden="true">◆</span><span class="ap-ticker-dup" aria-hidden="true">${list}<span class="ap-tick-sep">◆</span></span>` : ''}</div></div></div>`;
}

/**
 * wireStrip([{text, urgent, at, href?}], { service, desk, roll }) -> html: telex paper with sprocket holes. With an
 * href each bulletin is a link to its story; an urgent one is flagged BULLETIN in red ink beside the text. With roll
 * the strip is the Wire page's whole roll (each line carries data-type so the page can type it on).
 */
export function wireStrip(items, opts = {}) {
  const line = (w) => `<span class="ap-wire-text"${opts.roll ? ' data-type' : ''}>${esc(String(w.text || '').toUpperCase())}</span>`;
  return `<section class="ap-wire${opts.roll ? ' ap-wire--roll' : ''}" aria-label="${esc(opts.service || 'The Wire')}"><div class="ap-wire-head">${esc((opts.service || 'CANADIAN WIRE SERVICE').toUpperCase())} — ${esc(opts.desk || 'OTTAWA BUREAU')}</div>${(items || []).map((w) => `<div class="ap-wire-item${w.urgent ? ' is-urgent' : ''}"><span class="ap-wire-at">${esc(w.at || '')}</span>${w.urgent ? '<b class="ap-wire-flag">BULLETIN</b> ' : ''}${w.href ? `<a class="ap-wire-go" href="${esc(w.href)}">${line(w)}</a>` : line(w)}</div>`).join('')}<div class="ap-wire-end">-30-</div></section>`;
}

const KEYHOLE = '<svg class="ap-gossip-orn" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="15" r="5.5" fill="currentColor"/><path d="M16.5 18h7l2.5 13h-12Z" fill="currentColor"/></svg>';
/**
 * gossipColumn({columnist: Who, title?, outletName?, items: [{id, text, status, from?}]}) -> html: a column with a
 * standing head (the keyhole, the title, the line under it) and a rubber stamp on each item: RUMOUR, CONFIRMED or
 * DENIED, also set as the item's label for a screen reader. from names the paper that ran the item.
 */
export function gossipColumn(g, opts = {}) {
  const x = g || {};
  const lab = { rumour: 'RUMOUR', confirmed: 'CONFIRMED', denied: 'DENIED' };
  const items = x.items || [];
  return `<article class="ap-paper ap-gossip"><header class="ap-gossip-stand">${KEYHOLE}<div class="ap-gossip-nm"><h3 class="ap-gossip-title">${esc(x.title || 'Gallery Gossip')}</h3><p class="ap-gossip-tag">${esc(opts.tagline || 'Heard in the corridors of the Centre Block')}</p></div></header>`
    + `<div class="ap-gossip-head">${face(x.columnist, { size: 'md', frame: 'news' })}<span class="ap-gossip-by">${esc(x.columnist ? x.columnist.name : '')}${x.outletName ? ` · ${esc(x.outletName)}` : ''}</span></div>`
    + (items.length ? `<ul class="ap-gossip-items">${items.map((it) => `<li data-item="${esc(it.id || '')}"><p>${esc(it.text)}${it.from ? ` <span class="ap-gossip-from">${esc(it.from)}</span>` : ''}</p><span class="ap-rstamp ap-rstamp--${esc(lab[it.status] ? it.status : 'rumour')}">${esc(lab[it.status] || 'RUMOUR')}</span></li>`).join('')}</ul>`
      : `<p class="ap-gossip-quiet">${esc(opts.quiet || 'The Hot Room heard nothing it would print this week. The column returns next week.')}</p>`)
    + '</article>';
}

const HN_HAND = '<svg class="ap-hn-hand" viewBox="0 0 24 12" width="22" height="11" role="img" aria-label="Your words" focusable="false"><path d="M1 4h9l1-2h8a1.6 1.6 0 0 1 0 3.2h-3v.6h1.6a1.4 1.4 0 0 1 0 2.8H16v.4h.6a1.3 1.3 0 0 1 0 2.6H9C5 11.6 3 10 1 9Z" fill="currentColor"/></svg>';
/**
 * hansard(entries, { date, title, column, meId }) -> html: the typeset record. With column the report carries its
 * running head (the date, COMMONS DEBATES, the column number) and a column number every few entries. Speakers are
 * set in small capitals; the player's own lines (entry.mine, or a speaker whose id is meId) carry a pointing hand.
 * Entry kinds: qp, so43, speech (a speaker and words), heading (a rubric), proceeding (italic, no speaker), division.
 */
export function hansard(entries, opts = {}) {
  const list = entries || [];
  const date = opts.date || (list[0] && list[0].date);
  const fr = false; // English only (owner rule): the record is printed in English
  const who = (e) => {
    const s = e.speaker || {};
    const role = s.role ? ` (${esc(s.role)})` : e.riding ? ` (${esc(e.riding)})` : '';
    const hon = s.real || s.kind === 'real' || s.kind === 'player' ? (s.gender === 'f' ? (fr ? 'Mme' : 'Miss') : (fr ? 'M.' : 'Mr.')) : (s.gender === 'f' ? 'Mrs.' : 'Mr.');
    const nm = s.title || `${hon} ${s.name ? s.name.split(' ').slice(-1)[0] : ''}`;
    return `<b class="ap-hn-speaker">${esc(nm)}${role}:</b>`;
  };
  const col0 = Number(opts.column) || 0;
  const mine = (e) => !!e.mine || (opts.meId && e.speaker?.id === opts.meId);
  const entry = (e) => {
    const k = e.kind || 'speech';
    if (k === 'heading') return `<h4 class="ap-hn-h">${esc(e.text)}</h4>`;
    if (k === 'proceeding') return `<p class="ap-hn-proc">${esc(e.text)}</p>`;
    if (k === 'division') return `<p class="ap-hn-div${mine(e) ? ' is-mine' : ''}">${mine(e) ? `${HN_HAND} ` : ''}${esc(e.text)}${e.vote ? ` <span class="ap-hn-myvote">You voted ${esc(e.vote === 'yea' ? 'yea' : e.vote === 'nay' ? 'nay' : e.vote)}.</span>` : ''}</p>`;
    return `<div class="ap-hn-entry ap-hn-entry--${esc(k)}${mine(e) ? ' is-mine' : ''}">${e.translation ? `<div class="ap-hn-tr">[${fr ? 'Traduction' : 'Translation'}]</div>` : ''}<p>${mine(e) ? `${HN_HAND} ` : ''}${who(e)} ${esc(e.text)}</p>${(e.interjections || []).map((i) => `<p class="ap-hn-inter">${esc(i)}</p>`).join('')}</div>`;
  };
  const body = list.map((e, i) => (col0 && i && i % 6 === 0 ? `<span class="ap-hn-col">${col0 + i / 6}</span>` : '') + entry(e)).join('');
  const run = col0 ? `<div class="ap-hn-run"><span>${date ? esc(longDate(date, 'en')) : ''}</span><span>COMMONS DEBATES</span><span>${col0}</span></div>` : '';
  return `<article class="ap-paper ap-hansard${col0 ? ' ap-hansard--report' : ''}" lang="${fr ? 'fr' : 'en'}">${run}<header class="ap-hn-head"><div class="ap-hn-house">${fr ? 'CHAMBRE DES COMMUNES' : 'HOUSE OF COMMONS'}</div><div class="ap-hn-title">${fr ? 'DÉBATS' : 'DEBATES'}</div><div class="ap-hn-sub">${fr ? 'Compte rendu officiel' : '(Official Report)'}</div>${date ? `<div class="ap-hn-date">${esc(longDate(date, fr ? 'fr' : 'en'))}</div>` : ''}${opts.title ? `<div class="ap-hn-item">${esc(opts.title)}</div>` : ''}</header><div class="ap-hn-body">`
    + (col0 ? `<span class="ap-hn-col">${col0}</span>` : '') + body
    + '</div></article>';
}

/** A small "who said it" line for statements, with the party tag. */
export function attribution(who) {
  if (!who) return '';
  return `${esc(who.name || '')}${who.party && PARTY[who.party] ? ` (${esc(PARTY[who.party].tag)})` : ''}`;
}
