// The newscast as a programme you watch (style bible 6, 9, 10): a television set capped at 560px with the channel's
// own dress (strap colour, desk, backdrop slot), and a rundown played as slides on its screen. No text is set over a
// picture: the picture fills the screen above the strap, a solid band along the foot of the screen. Beside it (above it on
// a phone) the script, typed on canary copy paper. Pure string functions; ui/kit/newscast.js steps through the slides.
//   tvCard(tv) -> html: the set showing the programme's open (the title card above it)
//   newscast(b, { graphics, faces }) -> html
//   tvSlide(segment, ctx) -> html: open | report | graphic | interview | panel | close
//   studioGraphic(graphic) -> html: bars that grow, a tally or a table, in studio type
//   placeOf(speaker) / placePlate(place) -> the place strap and the plate behind a filed report
import { esc, PARTY } from '../util.js';
import { face, printOf } from '../faces.js';
import { plate } from '../plates.js';
import { broadcastKey, ident } from './broadcast.js';

/** Each network's dress: strap, desk and backdrop slot. All text on the set is English. */
export const DRESS = {
  national: { set: 'set-national', strap: 'red', desk: 'curve' },
  ctv: { set: 'set-private', strap: 'navy', desk: 'long' },
  telejournal: { set: 'set-telejournal', strap: 'blue', desk: 'round' },
};
export const dressOf = (b) => DRESS[broadcastKey(b) || ''] || DRESS.national;
export const SEG_LABEL = { open: 'Tonight', report: 'Report', graphic: 'On screen', interview: 'Interview', panel: 'The panel', close: 'Sign-off' };

/** "Elaine Prowse, in Calgary" -> { name: 'Elaine Prowse', place: 'Calgary' }. */
export function placeOf(speaker = '') {
  const m = String(speaker || '').match(/^([^,]+),\s*(.+)$/);
  if (!m) return { name: String(speaker || ''), place: '' };
  const place = m[2].replace(/^(in|on|at|outside|with)\s+(the\s+)?/i, '').replace(/^\w/, (c) => c.toUpperCase());
  return { name: m[1].trim(), place };
}
/** The plate behind a filed report, from where it was filed. */
export function placePlate(place = '') {
  const p = String(place).toLowerCase();
  if (/calgary|edmonton|alberta|oil patch/.test(p)) return 'region-alberta';
  if (/halifax|st\. john|moncton|charlottetown|atlantic/.test(p)) return 'region-atlantic';
  if (/quebec|montreal|québec|montréal/.test(p)) return 'region-quebec';
  if (/winnipeg|regina|saskatoon|prairie/.test(p)) return 'region-prairie';
  if (/vancouver|victoria|british columbia/.test(p)) return 'region-bc';
  if (/toronto/.test(p)) return 'region-toronto';
  if (/convention/.test(p)) return 'event-convention-hall';
  if (/campaign|trail|tour/.test(p)) return 'event-campaign-bus';
  if (/riding/.test(p)) return 'region-ontario-town';
  if (/foyer|commons|corridor|caucus/.test(p)) return 'place-commons';
  if (/langevin/.test(p)) return 'place-langevin';
  if (/wellington/.test(p)) return 'place-wellington';
  return 'place-centre-block';
}

/** A graphic from the engine's own figures, in studio type: bars that grow (the value set beside each bar), a tally, a table. */
export function studioGraphic(gr) {
  if (!gr) return '';
  const rows = gr.rows || [];
  const max = gr.max || Math.max(1, ...rows.map((r) => +r.value || 0));
  const body = gr.kind === 'tally'
    ? `<div class="ui-gfx-tally">${rows.map((r) => `<div><b>${esc(r.value)}</b><span>${esc(r.label)}</span></div>`).join('')}</div>`
    : gr.kind === 'table'
      ? `<table class="ui-gfx-table"><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.value)}</td>${r.note ? `<td>${esc(r.note)}</td>` : ''}</tr>`).join('')}</tbody></table>`
      : `<ol class="ui-gfx-bars">${rows.map((r, i) => `<li style="--i:${i}"><span class="ui-gfx-l">${esc(r.label)}</span><span class="ui-gfx-track"><i class="ui-gfx-bar ui-gfx-bar--${esc(r.party || 'OTH')}" style="width:${Math.max(1.5, Math.min(100, ((+r.value || 0) / max) * 100)).toFixed(1)}%"></i></span><b class="ui-gfx-v">${esc(r.value)}${esc(gr.unit || '')}</b>${r.note != null && r.note !== '' ? `<em class="ui-gfx-n">${esc(r.note)}</em>` : '<em class="ui-gfx-n"></em>'}</li>`).join('')}</ol>`;
  return `<figure class="ui-gfx ui-gfx--${esc(gr.kind || 'bars')}" role="img" aria-label="${esc(`${gr.title}: ${rows.map((r) => `${r.label} ${r.value}${gr.unit || ''}`).join(', ')}`)}"><figcaption>${esc(gr.title)}</figcaption>${body}${gr.foot ? `<p class="ui-gfx-foot">${esc(gr.foot)}</p>` : ''}</figure>`;
}

const person = (name, faces = {}) => faces[name] || { id: `tv-${String(name || 'x').toLowerCase().replace(/[^a-z]+/g, '-')}`, name: name || '', kind: 'generated', gender: '?' };
const strap = (kicker, title, d) => `<div class="sb-tv-strap sb-tv-strap--${esc(d.strap)}"><span class="sb-tv-k">${esc(kicker)}</span><span class="sb-tv-t">${esc(title)}</span></div>`;
/** The talk of an interview or a panel: "Name (Tag): line" turns. */
const turns = (text) => String(text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t) => { const m = t.match(/^([A-ZÀ-Ý][^:(]{1,40}?)(?:\s*\(([^)]+)\))?:\s+(.*)$/s); return m ? { name: m[1].trim(), tag: m[2] || '', line: m[3] } : null; }).filter(Boolean);

/** One segment as a slide on the screen. ctx: { anchor, show, network, dress, graphics, faces, index }. */
export function tvSlide(sg = {}, ctx = {}) {
  const d = ctx.dress || DRESS.national;
  const anchor = ctx.anchor || null;
  const kind = SEG_LABEL[sg.kind] ? sg.kind : 'report';
  // a picture fills the screen above the strap when its slot holds one; with none the screen is a caption slab (a
  // typed card of the time), never a drawn set, a drawn anchor or an empty frame
  const backdrop = (id, ratio) => { const pic = id ? plate(id, { ratio, treatment: 'plate', alt: '' }) : ''; return pic ? `<div class="sb-tv-backdrop">${pic}</div>` : ''; };
  const slab = (k, t, n) => `<div class="sb-tv-slab">${k ? `<span class="sb-tv-slab-k">${esc(k)}</span>` : ''}${t ? `<span class="sb-tv-slab-t">${esc(t)}</span>` : ''}${n ? `<span class="sb-tv-slab-n">${esc(n)}</span>` : ''}</div>`;
  let inner = '';
  if (kind === 'open' || kind === 'close') {
    // the newsreader is a broadcaster's still where the library holds one
    const still = anchor ? printOf(anchor, { size: 'lg' }) : '';
    const top = still ? `<div class="sb-tv-anchor">${still}</div>` : backdrop(d.set, '16:9')
      || (kind === 'open' ? slab(ctx.network || '', ctx.network ? '' : 'The national news', anchor?.name ? `With ${anchor.name}` : '') : slab(ctx.network || '', ctx.show || '', ''));
    inner = top + strap(kind === 'open' ? (ctx.show || 'Tonight') : 'Good night', kind === 'open' ? (sg.title && sg.title !== 'Tonight' ? sg.title : ctx.headline || 'Tonight') : `${anchor?.name || ''}${ctx.network ? `, ${ctx.network}` : ''}`, d);
  } else if (kind === 'report') {
    const { name, place } = placeOf(sg.speaker);
    const pic = backdrop(placePlate(place), '3:2');
    inner = pic ? pic + strap([place, name].filter(Boolean).join(' · ') || 'Report', sg.title || '', d)
      : slab(name ? 'Voice of' : 'Report', name || place || '', name && place ? place : '') + strap('Report', sg.title || '', d);
  } else if (kind === 'graphic') {
    const gr = (ctx.graphics || []).find((x) => x.id === sg.graphicId) || null;
    inner = `<div class="sb-tv-gfx">${gr ? studioGraphic(gr) : `<p class="sb-tv-gfx-t">${esc(sg.title || '')}</p>`}</div>`;
  } else {
    const ts = turns(sg.text);
    const names = kind === 'interview' ? [anchor?.name, sg.speaker].filter(Boolean) : [...new Set(ts.map((t) => t.name))].filter((n) => n !== anchor?.name).slice(0, 3);
    const who = names.map((n) => (n === anchor?.name ? anchor : person(n, ctx.faces)));
    // each speaker is a still where one is held, and otherwise a super: the name, the office and the party's bar
    const box = (w) => {
      const still = printOf(w, { size: 'md' });
      const line = w.role || (w.party && PARTY[w.party] ? PARTY[w.party].name : '');
      const bar = w.party && PARTY[w.party] && !w.press ? PARTY[w.party].color : '';
      return still ? `<figure class="sb-tv-box">${still}<figcaption>${esc(w.name || '')}</figcaption></figure>`
        : `<div class="sb-tv-box sb-tv-box--super"${bar ? ` style="--bar:${bar}"` : ''}><b>${esc(w.name || '')}</b>${line ? `<span>${esc(line)}</span>` : ''}</div>`;
    };
    inner = `<div class="sb-tv-boxes sb-tv-boxes--${who.length}">${who.map(box).join('')}</div>`
      + strap(SEG_LABEL[kind], sg.title || '', d);
  }
  return `<div class="sb-tv-slide sb-tv-slide--${kind}" data-slide="${ctx.index ?? 0}" role="group" aria-roledescription="slide" aria-label="${esc(`${(ctx.index ?? 0) + 1} of ${ctx.total || 1}: ${SEG_LABEL[kind]}, ${sg.title || ''}`)}"${ctx.index ? ' hidden' : ''}>${inner}</div>`;
}

/** The script: typed on canary copy paper, one item per segment; each item jumps the set to its slide. */
function script(b, segs) {
  const talk = (sg) => sg.kind === 'panel' || sg.kind === 'interview';
  const line = (sg, t) => { const m = talk(sg) ? t.match(/^([A-ZÀ-Ý][^:]{1,48}):\s+(.*)$/s) : null; return m ? `<p class="ui-segment-line"><b>${esc(m[1])}</b> ${esc(m[2])}</p>` : `<p>${esc(t)}</p>`; };
  return `<ol class="ui-cast sb-script g-stock stock--canary" aria-label="${esc(`${b.show || 'The newscast'}: the script`)}">${segs.map((sg, i) => {
    const paras = String(sg.text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean);
    return `<li class="ui-segment ui-segment--${esc(sg.kind)}" data-seg="${i}"${i ? '' : ' aria-current="step"'}><header><button type="button" class="sb-script-go" data-action="tv-go" data-seg="${i}"><span class="ui-segment-kind">${esc(SEG_LABEL[sg.kind] || 'Report')}</span>${sg.title && sg.title !== SEG_LABEL[sg.kind] ? `<span class="sb-script-h">${esc(sg.title)}</span>` : ''}</button>${sg.speaker && !talk(sg) ? `<span class="ui-segment-by">${esc(sg.speaker)}</span>` : ''}</header>${paras.map((t) => line(sg, t)).join('')}</li>`;
  }).join('')}</ol>`;
}

/**
 * newscast({show, network, outletId, anchor, headline, segments}, { graphics, faces }) -> html: the set with its slides
 * and controls (Previous, Play or Pause, Next, a pip per segment), and the script. Paused on the first slide.
 */
export function newscast(b = {}, opts = {}) {
  const segs = (b.segments || []).length ? b.segments : [{ kind: 'open', title: b.headline || 'Tonight', speaker: b.anchor?.name || '', text: b.headline || '' }];
  const d = dressOf(b);
  const key = broadcastKey(b) || 'national';
  const ctx = { anchor: b.anchor || null, show: b.show || 'The National', network: b.network || '', headline: b.headline || '', dress: d, graphics: opts.graphics || [], faces: opts.faces || {}, total: segs.length };
  const slides = segs.map((sg, i) => tvSlide(sg, { ...ctx, index: i })).join('');
  const pips = segs.map((sg, i) => `<button type="button" class="sb-pip" data-action="tv-go" data-seg="${i}" aria-label="${esc(`Segment ${i + 1}: ${SEG_LABEL[sg.kind] || 'Report'}`)}"${i ? '' : ' aria-current="step"'}></button>`).join('');
  return `<div class="sb-cast" data-newscast data-segs="${segs.length}">`
    + `<section class="ap-tv ap-tv--${esc(key)} sb-tv" aria-label="${esc(`${ctx.show}, ${ctx.network}`)}" tabindex="-1">${ident(broadcastKey(b))}`
    + `<div class="ap-tv-set"><div class="ap-tv-screen sb-tv-screen" aria-live="polite">${slides}${BARS}</div></div>`
    + `<div class="sb-tv-ctl" role="group" aria-label="Play the newscast"><button type="button" class="ui-btn ui-btn--small" data-action="tv-prev" aria-label="Previous segment" aria-disabled="true">Previous</button><button type="button" class="ui-btn ui-btn--small sb-tv-play" data-action="tv-play" aria-pressed="false">Play</button><button type="button" class="ui-btn ui-btn--small" data-action="tv-next" aria-label="Next segment"${segs.length > 1 ? '' : ' aria-disabled="true"'}>Next</button><span class="sb-pips">${pips}</span></div>`
    + `</section>${script(b, segs)}</div>`;
}

const BARS = '<div class="ap-tv-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="ap-tv-scan" aria-hidden="true"></div>';
/** tvCard(tv) -> html. tv: {show, network, anchor: Who, lead: {headline, text, who?}, items: [{headline, text, who}]}: the open on the set. */
export function tvCard(tv, opts = {}) {
  const t = tv || {};
  const lead = t.lead || {};
  const key = broadcastKey(t);
  const d = dressOf(t);
  const slide = tvSlide({ kind: 'open', title: lead.headline || '' }, { anchor: t.anchor || null, show: t.show || 'The National', network: t.network || '', headline: lead.headline || '', dress: d, index: 0, total: 1 });
  return `<article class="ap-tv${key ? ' ap-tv--' + key : ''} sb-tv" aria-label="${esc((t.show || 'The National') + ': ' + (lead.headline || ''))}">`
    + ident(key)
    + `<div class="ap-tv-set"><div class="ap-tv-screen sb-tv-screen">${slide}${BARS}</div></div>`
    + (lead.text ? `<p class="ap-tv-script"><b>${esc(t.anchor ? t.anchor.name : '')}:</b> ${esc(lead.text)}</p>` : '')
    + ((t.items || []).length ? `<ol class="ap-tv-items">${t.items.map((it) => `<li>${it.who ? face(it.who, { size: 'xs' }) : ''}<div>${it.who && it.who.name ? `<i class="ap-tv-who">${esc(it.who.name)}</i>` : ''}<b>${esc(it.headline)}</b>${it.text ? `<span>${esc(it.text)}</span>` : ''}</div></li>`).join('')}</ol>` : '')
    + `</article>`;
}
