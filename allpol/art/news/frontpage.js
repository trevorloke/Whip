// Newspapers: front pages (full / card / thumb), full article pages, editorials, columns, letters, obituaries,
// and a whole issue for the Newsstand (FORUM-UX §4: "meat on the bones"). All mastheads are fictional.
import { esc, PARTY } from '../util.js';
import { face } from '../faces.js';
import { masthead, longDate, WATERMARK } from './masthead.js';
import { pollBox } from './poll.js';
import { cartoon } from '../cartoons.js';

const paras = (body) => (Array.isArray(body) ? body : body ? [body] : []).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const byline = (who, opts = {}, prefix = 'By') => (who ? `<div class="ap-byline">${face(who, { size: 'xs', frame: opts.mode === 'photo' ? 'round' : 'news', mode: opts.mode })}<span>${esc(prefix)} <b>${esc(who.name || '')}</b>${who.role ? `<i>${esc(who.role)}</i>` : ''}</span></div>` : '');
const photoBlock = (who, opts = {}, caption) => (who ? `<figure class="ap-news-photo">${face(who, { size: opts.big ? 'lg' : 'md', frame: opts.mode === 'photo' ? 'none' : 'news', mode: opts.mode, credit: true })}<figcaption>${esc(caption || who.name || '')}${who.role ? ` — ${esc(who.role)}` : ''}</figcaption></figure>` : '');
const actionBar = (ref, lang) => `<div class="ap-news-actions" role="group" aria-label="${lang === 'fr' ? 'Réagir' : 'Respond'}">${[['discuss', 'Discuss in a thread'], ['respond', 'Issue a release'], ['letter', 'Write to the editor'], ['call', 'Call the reporter']].map(([a, t]) => `<button type="button" class="ap-btn ap-btn--small" data-action="${a}"${ref ? ` data-ref="${esc(ref)}"` : ''}>${esc(t)}</button>`).join('')}</div>`;

/**
 * frontPage(frontPage, { size: 'full'|'card'|'thumb', mode: 'caricature'|'photo', actions?: bool }) -> html
 * Shapes: ARCH §8.2 FrontPage. Stories may carry `id` (article id) so CLIENT can open the full article.
 */
export function frontPage(fp, opts = {}) {
  const size = opts.size || 'full';
  const o = fp.outlet || {};
  const style = o.mastheadStyle || 'broadsheet_modern';
  const lang = o.lang || 'en';
  const lead = fp.lead || {};
  const cls = `ap-paper ap-paper--${esc(style)} ap-paper--${esc(size)}`;
  const mh = masthead(o, { date: fp.date, dateLine: fp.dateLine, edition: fp.edition, price: fp.price, weather: fp.weather });
  const wm = `<div class="ap-watermark">${esc(fp.watermark || WATERMARK)}</div>`;
  if (size === 'thumb') {
    return `<article class="${cls}" lang="${esc(lang)}" aria-label="${esc((o.name || '') + ': ' + (lead.headline || ''))}">${mh}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.photo ? `<div class="ap-thumb-photo">${face(lead.photo, { size: 'sm', frame: 'news', mode: opts.mode })}</div>` : ''}</article>`;
  }
  if (size === 'card') {
    return `<article class="${cls}" lang="${esc(lang)}">${mh}${lead.kicker ? `<div class="ap-kicker">${esc(lead.kicker)}</div>` : ''}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.deck ? `<p class="ap-deck">${esc(lead.deck)}</p>` : ''}<div class="ap-card-row">${lead.photo ? photoBlock(lead.photo, opts) : ''}<div class="ap-card-body">${byline(lead.byline, opts)}${paras((lead.body || []).slice(0, 1))}</div></div>${(fp.stories || []).length ? `<ul class="ap-briefs">${fp.stories.slice(0, 3).map((s) => `<li${s.tag === 'player' ? ' class="is-player"' : ''}>${esc(s.headline)}</li>`).join('')}</ul>` : ''}${wm}</article>`;
  }
  const tabloid = style === 'tabloid';
  const leadHtml = `<section class="ap-fp-lead"${lead.id ? ` data-article="${esc(lead.id)}"` : ''}>${lead.kicker ? `<div class="ap-kicker">${esc(lead.kicker)}</div>` : ''}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.deck ? `<p class="ap-deck">${esc(lead.deck)}</p>` : ''}${photoBlock(lead.photo, { ...opts, big: true }, lead.photoCaption)}${byline(lead.byline, opts)}<div class="ap-cols">${paras(lead.body)}</div>${lead.id ? `<a class="ap-more" href="#article/${esc(lead.id)}" data-article="${esc(lead.id)}">${lang === 'fr' ? 'Suite en page A2' : 'Continued on A2'} ›</a>` : ''}</section>`;
  const stories = (fp.stories || []).map((s) => `<section class="ap-fp-story${s.tag === 'player' ? ' is-player' : ''}"${s.id ? ` data-article="${esc(s.id)}"` : ''}><h3 class="ap-hl">${esc(s.headline)}</h3>${s.photo ? `<div class="ap-story-photo">${face(s.photo, { size: 'sm', frame: 'news', mode: opts.mode })}</div>` : ''}${byline(s.byline, opts)}${paras(s.body)}</section>`).join('');
  const side = [
    fp.poll ? pollBox(fp.poll, { lang }) : '',
    fp.cartoon ? `<figure class="ap-fp-cartoon">${cartoon(fp.cartoon, { width: 360 })}</figure>` : '',
    (fp.columns || []).map((c) => `<aside class="ap-fp-column">${byline(c.voice, opts, lang === 'fr' ? 'Chronique' : 'Column')}<p>${esc(c.text)}</p></aside>`).join(''),
    (fp.letters || []).length ? `<aside class="ap-fp-letters"><h4>${lang === 'fr' ? 'Lettres' : 'Letters to the Editor'}</h4>${fp.letters.map((l) => `<blockquote><p>${esc(l.text)}</p><cite>— ${esc(l.from)}</cite></blockquote>`).join('')}</aside>` : '',
  ].join('');
  const inside = fp.inside && fp.inside.length ? `<nav class="ap-inside" aria-label="Inside"><b>${lang === 'fr' ? 'À l’intérieur' : 'Inside'}</b>${fp.inside.map((x) => `<span>${esc(x.label)} <i>${esc(x.page || '')}</i></span>`).join('')}</nav>` : '';
  return `<article class="${cls}${tabloid ? ' is-tabloid' : ''}" lang="${esc(lang)}">${mh}${inside}<div class="ap-fp-grid">${leadHtml}<div class="ap-fp-side">${stories}${side}</div></div>${opts.actions ? actionBar(lead.id, lang) : ''}${wm}</article>`;
}

/**
 * articlePage(article, { outlet, mode, actions }) -> html
 * article: { id, section?, headline, deck?, kicker?, byline: Who, dateline: 'OTTAWA', date, body: [para], pullQuote?, photo?: Who,
 *            photoCaption?, quotes?: [{who: Who, text}], threads?: [{id, title}], tags?: ['player'] }
 */
export function articlePage(a, opts = {}) {
  const o = opts.outlet || a.outlet || {};
  const lang = o.lang || 'en';
  const body = Array.isArray(a.body) ? a.body : [a.body || ''];
  const first = body[0] || '';
  const dl = a.dateline ? `<b class="ap-dateline">${esc(a.dateline.toUpperCase())}${a.via ? ` (${esc(a.via)})` : ''} — </b>` : '';
  const rest = body.slice(1);
  const pq = a.pullQuote ? `<blockquote class="ap-pullquote"><p>${esc(a.pullQuote.text || a.pullQuote)}</p>${a.pullQuote.who ? `<cite>— ${esc(a.pullQuote.who.name || a.pullQuote.who)}</cite>` : ''}</blockquote>` : '';
  const mid = Math.min(2, rest.length);
  const quotes = (a.quotes || []).map((q) => `<div class="ap-quote">${face(q.who, { size: 'sm', frame: 'news', mode: opts.mode })}<blockquote><p>${esc(q.text)}</p><cite>— ${esc(q.who && q.who.name)}${q.who && q.who.party && PARTY[q.who.party] ? ` (${esc(PARTY[q.who.party].tag)})` : ''}</cite></blockquote></div>`).join('');
  const threads = (a.threads || []).length ? `<aside class="ap-related"><h4>${lang === 'fr' ? 'Discussions liées' : 'On the boards'}</h4><ul>${a.threads.map((t) => `<li><a href="#thread/${esc(t.id)}" data-thread="${esc(t.id)}">${esc(t.title)}</a></li>`).join('')}</ul></aside>` : '';
  return `<article class="ap-paper ap-article ap-paper--${esc(o.mastheadStyle || 'broadsheet_modern')}" lang="${esc(lang)}" data-article="${esc(a.id || '')}">`
    + `<div class="ap-article-flag">${esc(o.name || '')}${a.section ? ` · ${esc(a.section)}` : ''}${a.date ? ` · ${esc(longDate(a.date, lang))}` : ''}</div>`
    + (a.kicker ? `<div class="ap-kicker">${esc(a.kicker)}</div>` : '')
    + `<h2 class="ap-hl ap-hl--article">${esc(a.headline || '')}</h2>${a.deck ? `<p class="ap-deck">${esc(a.deck)}</p>` : ''}`
    + byline(a.byline, opts)
    + photoBlock(a.photo, { ...opts, big: true }, a.photoCaption)
    + `<div class="ap-article-body"><p class="ap-dropcap">${dl}${esc(first)}</p>${rest.slice(0, mid).map((p) => `<p>${esc(p)}</p>`).join('')}${pq}${quotes}${rest.slice(mid).map((p) => `<p>${esc(p)}</p>`).join('')}</div>`
    + threads + (opts.actions !== false ? actionBar(a.id, lang) : '') + `<div class="ap-watermark">${esc(WATERMARK)}</div></article>`;
}

/** editorial({headline, body, outlet}) -> html: the paper's own voice, unsigned. */
export function editorial(ed, opts = {}) {
  const o = opts.outlet || ed.outlet || {};
  const lang = o.lang || 'en';
  return `<article class="ap-paper ap-editorial" lang="${esc(lang)}"><div class="ap-article-flag">${lang === 'fr' ? 'Éditorial' : 'Editorial'} · ${esc(o.name || '')}</div><h2 class="ap-hl ap-hl--article">${esc(ed.headline || '')}</h2><div class="ap-article-body ap-cols">${paras(ed.body)}</div>${ed.stance ? `<p class="ap-ed-stance">${esc(ed.stance)}</p>` : ''}</article>`;
}

/** column({voice: Who, title, body|text, outletName}) -> html: a signed column with the columnist's caricature. */
export function column(c, opts = {}) {
  return `<article class="ap-paper ap-column"><header class="ap-column-head">${face(c.voice, { size: 'md', frame: 'news', mode: opts.mode })}<div><div class="ap-article-flag">${esc(c.outletName || '')}</div><h3 class="ap-hl">${esc(c.title || '')}</h3><div class="ap-column-by">${esc(c.voice ? c.voice.name : '')}</div></div></header><div class="ap-article-body">${paras(c.body || c.text)}</div></article>`;
}

/** letters([{from, text, headline?}]) -> html */
export function letters(list, opts = {}) {
  const lang = opts.lang || 'en';
  return `<section class="ap-paper ap-letters"><h3 class="ap-hl">${lang === 'fr' ? 'Lettres à la rédaction' : 'Letters to the Editor'}</h3>${(list || []).map((l) => `<div class="ap-letter">${l.headline ? `<h4>${esc(l.headline)}</h4>` : ''}<p>${esc(l.text)}</p><cite>${esc(l.from)}</cite></div>`).join('')}</section>`;
}

/** obituaries([{who: Who, text, born?, died?}]) -> html */
export function obituaries(list, opts = {}) {
  return `<section class="ap-paper ap-obits"><h3 class="ap-hl">${opts.lang === 'fr' ? 'Nécrologie' : 'Deaths'}</h3>${(list || []).map((x) => `<div class="ap-obit">${face(x.who, { size: 'sm', frame: 'news', mode: opts.mode })}<div><b>${esc(x.who ? x.who.name : '')}</b>${x.born ? ` <i>(${esc(x.born)}–${esc(x.died || '')})</i>` : ''}<p>${esc(x.text)}</p></div></div>`).join('')}</section>`;
}

/**
 * newspaperIssue(issue, { mode, open?: articleId }) -> html : a whole paper for the Newsstand.
 * issue: { outlet, date, dateLine, edition, price, front: FrontPage, sections: [{id, title, articles: [Article]}],
 *          editorial, columns: [{voice, title, body}], letters, cartoon, poll, obituaries }
 */
export function newspaperIssue(issue, opts = {}) {
  const o = issue.outlet || (issue.front && issue.front.outlet) || {};
  const lang = o.lang || 'en';
  const sections = issue.sections || [];
  const nav = `<nav class="ap-issue-nav" aria-label="${esc(o.name || '')} sections"><a href="#front" data-section="front">${lang === 'fr' ? 'La une' : 'Front page'}</a>${sections.map((s) => `<a href="#${esc(s.id)}" data-section="${esc(s.id)}">${esc(s.title)}</a>`).join('')}${issue.editorial ? `<a href="#opinion" data-section="opinion">${lang === 'fr' ? 'Opinions' : 'Opinion'}</a>` : ''}</nav>`;
  const front = issue.front ? frontPage({ ...issue.front, outlet: o }, { mode: opts.mode, actions: true }) : '';
  const secHtml = sections.map((s) => `<section class="ap-issue-section" id="ap-sec-${esc(s.id)}" data-section="${esc(s.id)}"><h3 class="ap-section-head">${esc(s.title)}</h3>${(s.articles || []).map((a) => articlePage(a, { outlet: o, mode: opts.mode, actions: true })).join('')}</section>`).join('');
  const opinion = (issue.editorial || (issue.columns || []).length || (issue.letters || []).length || issue.cartoon)
    ? `<section class="ap-issue-section" data-section="opinion"><h3 class="ap-section-head">${lang === 'fr' ? 'Opinions' : 'Editorials and opinion'}</h3><div class="ap-opinion-grid">${issue.editorial ? editorial(issue.editorial, { outlet: o }) : ''}${issue.cartoon ? `<figure class="ap-paper ap-fp-cartoon">${cartoon(issue.cartoon, { width: 420 })}</figure>` : ''}${(issue.columns || []).map((c) => column(c, opts)).join('')}${(issue.letters || []).length ? letters(issue.letters, { lang }) : ''}${issue.poll ? `<div class="ap-paper">${pollBox(issue.poll, { lang })}</div>` : ''}</div></section>`
    : '';
  const obits = (issue.obituaries || []).length ? obituaries(issue.obituaries, { mode: opts.mode, lang }) : '';
  return `<div class="ap-issue" data-outlet="${esc(o.id || '')}">${nav}${front}${secHtml}${opinion}${obits}</div>`;
}

/** The newsstand rack: one thumb per paper. */
export function newsstand(pages, opts = {}) {
  return `<div class="ap-rack">${(pages || []).map((fp) => `<button type="button" class="ap-rack-item" data-outlet="${esc(fp.outlet && fp.outlet.id)}">${frontPage(fp, { size: 'thumb', mode: opts.mode })}<span class="ap-rack-name">${esc(fp.outlet && fp.outlet.name)}</span></button>`).join('')}</div>`;
}
