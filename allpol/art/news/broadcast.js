// TV bulletin, radio phone-in, ticker, wire strip, gossip column and the Hansard record (ARCH §9.6).
// The real 1979 programmes (CBC's The National, As It Happens, Radio-Canada's Téléjournal, CTV National News)
// get original period-style title cards drawn for AllPol: wordmarks in our own lettering, no network logos.
import { esc, PARTY } from '../util.js';
import { face } from '../faces.js';
import { WATERMARK, longDate } from './masthead.js';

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
  telejournal: { top: 'RADIO-CANADA', name: 'LE TÉLÉJOURNAL', sub: 'Les nouvelles du soir' },
  ctv: { top: 'CTV', name: 'NATIONAL NEWS', sub: 'Eleven o’clock' },
  aih: { top: 'CBC RADIO', name: 'As It Happens', sub: 'The phone-out show, weeknights' },
  morningside: { top: 'CBC RADIO', name: 'Morningside', sub: 'Weekday mornings' },
  thehouse: { top: 'CBC RADIO', name: 'The House', sub: 'Saturday mornings, from Parliament Hill' },
};
/** A title card for the real programme, or ''. */
function ident(key) {
  const i = IDENT[key];
  if (!i) return '';
  return `<div class="ap-ident ap-ident--${key}" aria-hidden="true"><span class="ap-ident-top">${esc(i.top)}</span><b class="ap-ident-name">${esc(i.name)}</b><span class="ap-ident-sub">${esc(i.sub)}</span></div>`;
}

/** tvCard(tv, { mode }) -> html. tv: {show, network, anchor: Who, lead: {headline, text, who?}, items: [{headline, text, who}]} */
export function tvCard(tv, opts = {}) {
  const t = tv || {};
  const lead = t.lead || {};
  const maker = lead.who || (t.items && t.items[0] && t.items[0].who) || null;
  const key = broadcastKey(t);
  return `<article class="ap-tv${key ? ' ap-tv--' + key : ''}" aria-label="${esc((t.show || 'The National') + ' — ' + (lead.headline || ''))}">`
    + ident(key)
    + `<div class="ap-tv-set"><div class="ap-tv-screen"><div class="ap-tv-anchor">${face(t.anchor, { size: 'lg', frame: 'tv' })}</div>`
    + (maker ? `<div class="ap-tv-slide">${face(maker, { size: 'sm', frame: 'none', background: maker.party || 'night' })}</div>` : '')
    + `<div class="ap-tv-lower"><span class="ap-tv-show">${esc(t.show || 'The National')}</span><span class="ap-tv-hl">${esc(lead.headline || '')}</span></div><div class="ap-tv-scan" aria-hidden="true"></div></div>`
    + `<div class="ap-tv-knobs" aria-hidden="true"><i></i><i></i><span>${esc(t.network || '')}</span></div></div>`
    + (lead.text ? `<p class="ap-tv-script"><b>${esc(t.anchor ? t.anchor.name : '')}:</b> ${esc(lead.text)}</p>` : '')
    + ((t.items || []).length ? `<ol class="ap-tv-items">${t.items.map((it) => `<li>${it.who ? face(it.who, { size: 'xs' }) : ''}<div><b>${esc(it.headline)}</b>${it.text ? `<span>${esc(it.text)}</span>` : ''}</div></li>`).join('')}</ol>` : '')
    + `</article>`;
}

/** radioCard(radio, { mode }) -> html. radio: {show, station, freq?, host: Who, callers: [{from, text}], topic?} */
export function radioCard(radio, opts = {}) {
  const r = radio || {};
  const freq = r.freq || (String(r.station || '').match(/\d{3,4}/) || ['1050'])[0];
  const pos = Math.max(4, Math.min(96, ((Number(freq) - 540) / (1600 - 540)) * 100));
  const key = broadcastKey(r);
  return `<article class="ap-radio${key ? ' ap-radio--' + key : ''}" aria-label="${esc((r.show || 'Open Line') + ' on ' + (r.station || ''))}">` + ident(key)
    + `<div class="ap-radio-set"><div class="ap-radio-grille" aria-hidden="true"></div><div class="ap-radio-dial"><div class="ap-radio-scale">${[550, 700, 900, 1100, 1300, 1600].map((f) => `<span>${f}</span>`).join('')}</div><i class="ap-radio-needle" style="left:${pos.toFixed(1)}%"></i></div>`
    + `<div class="ap-radio-id"><b>${esc(r.station || '')}</b><span>${esc(r.show || 'Open Line')}</span><em class="ap-onair">ON AIR</em></div></div>`
    + `<div class="ap-radio-host">${face(r.host, { size: 'sm' })}<div><b>${esc(r.host ? r.host.name : '')}</b>${r.topic ? `<span>${esc(r.topic)}</span>` : ''}</div></div>`
    + `<ol class="ap-radio-calls">${(r.callers || []).map((c) => `<li><span class="ap-caller">${esc(c.from)}</span><p>${esc(c.text)}</p></li>`).join('')}</ol></article>`;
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

/** wireStrip([{text, urgent, at}], { service }) -> html: telex paper with sprocket holes. */
export function wireStrip(items, opts = {}) {
  return `<section class="ap-wire" aria-label="${esc(opts.service || 'The Wire')}"><div class="ap-wire-head">${esc((opts.service || 'CANADIAN WIRE SERVICE').toUpperCase())} — ${esc(opts.desk || 'OTTAWA BUREAU')}</div>${(items || []).map((w) => `<div class="ap-wire-item${w.urgent ? ' is-urgent' : ''}"><span class="ap-wire-at">${esc(w.at || '')}</span>${w.urgent ? '<b>BULLETIN</b> ' : ''}<span class="ap-wire-text">${esc(String(w.text || '').toUpperCase())}</span></div>`).join('')}<div class="ap-wire-end">-30-</div></section>`;
}

/** gossipColumn({columnist: Who, title?, items: [{id, text, status}]}) -> html, with rumour/confirmed/denied stamps. */
export function gossipColumn(g, opts = {}) {
  const x = g || {};
  const lab = { rumour: 'RUMOUR', confirmed: 'CONFIRMED', denied: 'DENIED' };
  return `<article class="ap-paper ap-gossip"><header class="ap-gossip-head">${face(x.columnist, { size: 'md', frame: 'news' })}<div><h3 class="ap-gossip-title">${esc(x.title || 'Gallery Gossip')}</h3><span class="ap-gossip-by">${esc(x.columnist ? x.columnist.name : '')}${x.outletName ? ` · ${esc(x.outletName)}` : ''}</span></div></header>`
    + `<ul class="ap-gossip-items">${(x.items || []).map((it) => `<li data-item="${esc(it.id || '')}"><p>${esc(it.text)}</p><span class="ap-rstamp ap-rstamp--${esc(it.status || 'rumour')}">${esc(lab[it.status] || 'RUMOUR')}</span></li>`).join('')}</ul></article>`;
}

/** hansard(entries, { lang, date, title }) -> html: the typeset record. */
export function hansard(entries, opts = {}) {
  const list = entries || [];
  const date = opts.date || (list[0] && list[0].date);
  const fr = opts.lang === 'fr';
  const who = (e) => {
    const s = e.speaker || {};
    const role = s.role ? ` (${esc(s.role)})` : e.riding ? ` (${esc(e.riding)})` : '';
    const hon = s.real || s.kind === 'real' || s.kind === 'player' ? (s.gender === 'f' ? (fr ? 'Mme' : 'Miss') : (fr ? 'M.' : 'Mr.')) : (s.gender === 'f' ? 'Mrs.' : 'Mr.');
    const nm = s.title || `${hon} ${s.name ? s.name.split(' ').slice(-1)[0] : ''}`;
    return `<b class="ap-hn-speaker">${esc(nm)}${role}:</b>`;
  };
  return `<article class="ap-paper ap-hansard" lang="${fr ? 'fr' : 'en'}"><header class="ap-hn-head"><div class="ap-hn-house">${fr ? 'CHAMBRE DES COMMUNES' : 'HOUSE OF COMMONS'}</div><div class="ap-hn-title">${fr ? 'DÉBATS' : 'DEBATES'}</div><div class="ap-hn-sub">${fr ? 'Compte rendu officiel' : '(Official Report)'}</div>${date ? `<div class="ap-hn-date">${esc(longDate(date, fr ? 'fr' : 'en'))}</div>` : ''}${opts.title ? `<div class="ap-hn-item">${esc(opts.title)}</div>` : ''}</header><div class="ap-hn-body">`
    + list.map((e) => `<div class="ap-hn-entry ap-hn-entry--${esc(e.kind || 'speech')}">${e.translation ? `<div class="ap-hn-tr">[${fr ? 'Traduction' : 'Translation'}]</div>` : ''}<p>${who(e)} ${esc(e.text)}</p>${(e.interjections || []).map((i) => `<p class="ap-hn-inter">${esc(i)}</p>`).join('')}</div>`).join('')
    + `</div><div class="ap-watermark">${esc(WATERMARK)}</div></article>`;
}

/** A small "who said it" line for statements, with the party tag. */
export function attribution(who) {
  if (!who) return '';
  return `${esc(who.name || '')}${who.party && PARTY[who.party] ? ` (${esc(PARTY[who.party].tag)})` : ''}`;
}
