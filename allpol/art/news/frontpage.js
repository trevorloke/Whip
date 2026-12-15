// Newspapers: front pages (full / card / thumb), full article pages, editorials, columns, letters, obituaries,
// and a whole issue for the Newsstand (FORUM-UX §4: "meat on the bones"). All mastheads are fictional.
import { esc, PARTY } from '../util.js';
import { face } from '../faces.js';
import { masthead, longDate } from './masthead.js';

// English only (owner rule): a French-language paper keeps its nameplate and its motto, and everything else on
// the page (section tabs, labels, datelines, continuation lines) is set in English.
const EN = 'en';
import { pollBox } from './poll.js';
import { cartoon } from '../cartoons.js';
import { plate } from '../plates.js';
import { pictureFor, captionCut, seasonal } from './pictures.js';
import { extraEdition, magazineCover } from './extra.js';
import { cutTile } from '../cuts.js';

/** The printer's pointing hand, drawn (no glyph that falls outside the four faces): marks the player's own lines. */
export const HAND = '<svg class="np-hand" viewBox="0 0 24 12" width="22" height="11" aria-hidden="true" focusable="false"><path d="M1 4h9l1-2h8a1.6 1.6 0 0 1 0 3.2h-3v.6h1.6a1.4 1.4 0 0 1 0 2.8H16v.4h.6a1.3 1.3 0 0 1 0 2.6H9C5 11.6 3 10 1 9Z" fill="currentColor"/></svg>';
const paras = (body) => (Array.isArray(body) ? body : body ? [body] : []).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const byline = (who, opts = {}, prefix = 'By') => (who ? `<div class="ap-byline">${face(who, { size: 'xs', frame: 'news' })}<span>${esc(prefix)} <b>${esc(who.name || '')}</b>${who.role ? `<i>${esc(who.role)}</i>` : ''}</span></div>` : '');
const photoBlock = (who, opts = {}, caption) => (who ? `<figure class="ap-news-photo">${face(who, { size: opts.big ? 'lg' : 'md', frame: 'news' })}<figcaption>${esc(caption || who.name || '')}${who.role ? ` — ${esc(who.role)}` : ''}</figcaption></figure>` : '');
/**
 * One quiet line of actions under a story, as text links that go somewhere: discuss it (the story's own thread when
 * it has one, else a new post on the opinion boards), issue a release, write to the editor, call the reporter.
 */
export function storyActions(a = {}) {
  const t = (a.threads || [])[0];
  const links = [[t ? `#thread/${t.id}` : '#compose/columns', 'Discuss'], ['#compose/releases/press_release', 'Issue a release'], ['#compose/letters/letter', 'Write to the editor']];
  const rep = a.byline && a.byline.id && a.byline.kind !== 'player' ? a.byline : null;
  if (rep) links.push([`#person/${rep.id}`, `Call ${rep.name || 'the reporter'}`]);
  return `<p class="np-acts">${links.map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('<span aria-hidden="true"> · </span>')}</p>`;
}
const actionBar = (ref, lang, a) => `<nav class="np-acts-wrap" aria-label="Respond to the story">${storyActions(a || {})}</nav>`;

/**
 * The lead's picture (style bible 10): a wire slot across the lead columns with its caption under it. The newsprint
 * cut shows until a file lands in the manifest; a story about a named figure carries the drawn head as a small inset
 * wholly inside the frame. No id fits: null (the lead is then type-led).
 */
export function leadPicture(lead, used, opts = {}) {
  const id = seasonal(lead.picture || pictureFor(lead, used), opts.date || lead.date);
  if (!id) return '';
  const who = lead.photo || null;
  const inset = who ? `<span class="np-inset">${face(who, { size: 'sm', frame: 'news' })}</span>` : '';
  const capText = lead.photoCaption || (who ? `${who.name || ''}${who.role ? `, ${who.role}` : ''}. ${lead.deck || lead.headline || ''}` : lead.deck || lead.headline || '');
  return `<figure class="np-pic">${plate(id, { treatment: 'wire', ratio: '3:2', sizes: '(max-width: 640px) 100vw, 520px' }).replace('<figure class="pl ', '<div class="pl ').replace(/<\/figure>$/, `${inset}</div>`)}<figcaption class="np-cap">${esc(captionCut(capText, opts.capMax || 130))}</figcaption></figure>`;
}

/**
 * frontPage(frontPage, { size: 'full'|'card'|'thumb', actions?: bool }) -> html
 * Shapes: ARCH §8.2 FrontPage. Stories may carry `id` (article id) so CLIENT can open the full article.
 */
export function frontPage(fp, opts = {}) {
  const size = opts.size || 'full';
  const o = fp.outlet || {};
  const style = o.mastheadStyle || 'broadsheet_modern';
  const lang = EN;
  const lead = fp.lead || {};
  const cls = `ap-paper ap-paper--${esc(style)} ap-paper--${esc(size)}`;
  const mh = masthead(o, { date: fp.date, dateLine: fp.dateLine, edition: fp.edition, price: fp.price, weather: fp.weather });
  if (size === 'thumb' && style === 'monthly_magazine') return magazineCover({ outlet: o, date: fp.date, dateLine: fp.dateLine, price: fp.price, lead }, { size: 'thumb' });
  if (size === 'thumb') {
    return `<article class="${cls}" lang="${esc(lang)}" aria-label="${esc((o.name || '') + ': ' + (lead.headline || ''))}">${mh}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.photo ? `<div class="ap-thumb-photo">${face(lead.photo, { size: 'sm', frame: 'news' })}</div>` : ''}</article>`;
  }
  if (size === 'card') {
    return `<article class="${cls}" lang="${esc(lang)}">${mh}${lead.kicker ? `<div class="ap-kicker">${esc(lead.kicker)}</div>` : ''}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.deck ? `<p class="ap-deck">${esc(lead.deck)}</p>` : ''}<div class="ap-card-row">${lead.photo ? photoBlock(lead.photo, opts) : ''}<div class="ap-card-body">${byline(lead.byline, opts)}${paras((lead.body || []).slice(0, 1))}</div></div>${(fp.stories || []).length ? `<ul class="ap-briefs">${fp.stories.slice(0, 3).map((s) => `<li${s.tag === 'player' ? ' class="is-player"' : ''}>${esc(s.headline)}</li>`).join('')}</ul>` : ''}</article>`;
  }
  const tabloid = style === 'tabloid';
  const used = opts.used instanceof Set ? opts.used : new Set();
  const href = typeof opts.articleHref === 'function' ? opts.articleHref : null;
  const pic = leadPicture(lead, used, { date: fp.date });
  const more = lead.id && href ? `<a class="ap-more" href="${esc(href(lead.id))}">Continued inside ›</a>` : '';
  // the Inside index and the poll box stand at the foot of the lead column: the lead runs to the foot of the page and
  // the column beside it is never the only one with paper left (ui/kit/frontpage.js evens them out once laid out)
  const inside = fp.inside && fp.inside.length ? `<nav class="ap-inside np-move" aria-label="Inside"><b>Inside</b>${fp.inside.map((x) => `<span>${x.section ? `<a href="#${esc(x.section)}" data-section="${esc(x.section)}">${esc(x.label)}</a>` : x.href ? `<a href="${esc(x.href)}">${esc(x.label)}</a>` : esc(x.label)} <i>${esc(x.page || '')}</i></span>`).join('')}</nav>` : '';
  const poll = fp.poll ? `<div class="np-move np-poll">${pollBox(fp.poll, { lang })}</div>` : '';
  const leadHtml = `<section class="ap-fp-lead${pic ? '' : ' np-typeled'}"${lead.id ? ` data-article="${esc(lead.id)}"` : ''}>${lead.kicker ? `<div class="ap-kicker">${esc(lead.kicker)}</div>` : ''}<h2 class="ap-hl ap-hl--lead">${esc(lead.headline || '')}</h2>${lead.deck ? `<p class="ap-deck">${esc(lead.deck)}</p>` : ''}${pic || (lead.photo ? photoBlock(lead.photo, { ...opts, big: true }, lead.photoCaption) : '')}${byline(lead.byline, opts)}<div class="ap-cols np-body">${paras(lead.body)}</div>${more}<p class="np-thirty" aria-hidden="true">-30-</p><div class="np-foot">${inside}${poll}</div></section>`;
  const stories = (fp.stories || []).map((s, i) => `<section class="ap-fp-story${s.tag === 'player' ? ' is-player' : ''}${i ? ' np-move' : ''}"${s.id ? ` data-article="${esc(s.id)}"` : ''}><h3 class="ap-hl">${s.tag === 'player' ? `${HAND} ` : ''}${s.id && href ? `<a href="${esc(href(s.id))}">${esc(s.headline)}</a>` : esc(s.headline)}</h3>${s.photo ? `<div class="ap-story-photo">${face(s.photo, { size: 'sm', frame: 'news' })}</div>` : ''}${byline(s.byline, opts)}<div class="np-sbody">${paras(s.body)}</div></section>`).join('');
  const side = [
    fp.cartoon && !opts.noCartoon ? `<figure class="ap-fp-cartoon np-move">${cartoon(fp.cartoon, { width: 360 })}</figure>` : '',
    (fp.columns || []).map((c) => `<aside class="ap-fp-column np-move">${byline(c.voice, opts, 'Column')}<p>${esc(c.text)}</p></aside>`).join(''),
    (fp.teasers || []).map((t) => `<aside class="np-teaser np-move"><h4>${esc(t.label)}</h4><p class="np-teaser-h">${t.section ? `<a href="#${esc(t.section)}" data-section="${esc(t.section)}">${esc(t.headline)}</a>` : esc(t.headline)}</p>${t.text ? `<p>${esc(captionCut(t.text, 180))}</p>` : ''}</aside>`).join(''),
    (fp.letters || []).length ? `<aside class="ap-fp-letters np-move"><h4>${'Letters to the Editor'}</h4>${fp.letters.map((l) => `<blockquote><p>${esc(l.text)}</p><cite>— ${esc(l.from)}</cite></blockquote>`).join('')}</aside>` : '',
  ].join('');
  const folio = `<footer class="np-folio"><span>A1</span><span>${esc(o.name || '')}</span><span>${esc(fp.dateLine || longDate(fp.date))}</span></footer>`;
  return `<article class="${cls}${tabloid ? ' is-tabloid' : ''}" lang="${esc(lang)}">${mh}<div class="ap-fp-grid" data-fp-grid>${leadHtml}<div class="ap-fp-side">${stories}${side}</div></div><div class="np-fold" aria-hidden="true"></div>${folio}${opts.actions ? actionBar(lead.id, lang, { ...lead, byline: lead.byline }) : ''}</article>`;
}

/**
 * articlePage(article, { outlet, mode, actions }) -> html
 * article: { id, section?, headline, deck?, kicker?, byline: Who, dateline: 'OTTAWA', date, body: [para], pullQuote?, photo?: Who,
 *            photoCaption?, quotes?: [{who: Who, text}], threads?: [{id, title}], tags?: ['player'] }
 */
export function articlePage(a, opts = {}) {
  const o = opts.outlet || a.outlet || {};
  const lang = EN;
  const body = Array.isArray(a.body) ? a.body : [a.body || ''];
  const first = body[0] || '';
  const dl = a.dateline ? `<b class="ap-dateline">${esc(a.dateline.toUpperCase())}${a.via ? ` (${esc(a.via)})` : ''} — </b>` : '';
  const rest = body.slice(1);
  const pq = a.pullQuote ? `<blockquote class="ap-pullquote"><p>${esc(a.pullQuote.text || a.pullQuote)}</p>${a.pullQuote.who ? `<cite>— ${esc(a.pullQuote.who.name || a.pullQuote.who)}</cite>` : ''}</blockquote>` : '';
  const mid = Math.min(2, rest.length);
  const quotes = (a.quotes || []).map((q) => `<div class="ap-quote">${face(q.who, { size: 'sm', frame: 'news' })}<blockquote><p>${esc(q.text)}</p><cite>— ${esc(q.who && q.who.name)}${q.who && q.who.party && PARTY[q.who.party] ? ` (${esc(PARTY[q.who.party].tag)})` : ''}</cite></blockquote></div>`).join('');
  const threads = (a.threads || []).length ? `<aside class="ap-related"><h4>${'On the boards'}</h4><ul>${a.threads.map((t) => `<li><a href="#thread/${esc(t.id)}" data-thread="${esc(t.id)}">${esc(t.title)}</a></li>`).join('')}</ul></aside>` : '';
  return `<article class="ap-paper ap-article ap-paper--${esc(o.mastheadStyle || 'broadsheet_modern')}" lang="${esc(lang)}" data-article="${esc(a.id || '')}">`
    + `<div class="ap-article-flag">${esc(o.name || '')}${a.section ? ` · ${esc(a.section)}` : ''}${a.date ? ` · ${esc(longDate(a.date, lang))}` : ''}</div>`
    + (a.kicker ? `<div class="ap-kicker">${esc(a.kicker)}</div>` : '')
    + `<h2 class="ap-hl ap-hl--article">${esc(a.headline || '')}</h2>${a.deck ? `<p class="ap-deck">${esc(a.deck)}</p>` : ''}`
    + byline(a.byline, opts)
    + photoBlock(a.photo, { ...opts, big: true }, a.photoCaption)
    + `<div class="ap-article-body"><p class="ap-dropcap">${dl}${esc(first)}</p>${rest.slice(0, mid).map((p) => `<p>${esc(p)}</p>`).join('')}${pq}${quotes}${rest.slice(mid).map((p) => `<p>${esc(p)}</p>`).join('')}</div>`
    + threads + (opts.actions !== false ? actionBar(a.id, lang, a) : '') + '</article>';
}

/** editorial({headline, body, outlet}) -> html: the paper's own voice, unsigned. */
export function editorial(ed, opts = {}) {
  const o = opts.outlet || ed.outlet || {};
  const lang = EN;
  return `<article class="ap-paper ap-editorial" lang="${esc(lang)}"><div class="ap-article-flag">${'Editorial'} · ${esc(o.name || '')}</div><h2 class="ap-hl ap-hl--article">${esc(ed.headline || '')}</h2><div class="ap-article-body ap-cols">${paras(ed.body)}</div>${ed.stance ? `<p class="ap-ed-stance">${esc(ed.stance)}</p>` : ''}</article>`;
}

/** column({voice: Who, title, body|text, outletName}) -> html: a signed column with the columnist's caricature. */
export function column(c, opts = {}) {
  return `<article class="ap-paper ap-column"><header class="ap-column-head">${face(c.voice, { size: 'md', frame: 'news' })}<div><div class="ap-article-flag">${esc(c.outletName || '')}</div><h3 class="ap-hl">${esc(c.title || '')}</h3><div class="ap-column-by">${esc(c.voice ? c.voice.name : '')}</div></div></header><div class="ap-article-body">${paras(c.body || c.text)}</div></article>`;
}

/** letters([{from, text, headline?}]) -> html */
export function letters(list, opts = {}) {
  const lang = EN;
  return `<section class="ap-paper ap-letters"><h3 class="ap-hl">${'Letters to the Editor'}</h3>${(list || []).map((l) => `<div class="ap-letter">${l.headline ? `<h4>${esc(l.headline)}</h4>` : ''}<p>${esc(l.text)}</p><cite>${esc(l.from)}</cite></div>`).join('')}</section>`;
}

/** obituaries([{who: Who, text, born?, died?}]) -> html */
export function obituaries(list, opts = {}) {
  return `<section class="ap-paper ap-obits"><h3 class="ap-hl">${'Deaths'}</h3>${(list || []).map((x) => `<div class="ap-obit">${face(x.who, { size: 'sm', frame: 'news' })}<div><b>${esc(x.who ? x.who.name : '')}</b>${x.born ? ` <i>(${esc(x.born)}–${esc(x.died || '')})</i>` : ''}<p>${esc(x.text)}</p></div></div>`).join('')}</section>`;
}

/** Section furniture: each inside page has its own head (page number, a small cut, a spot rule), so pages differ at 390. */
const SECTION_FURNITURE = { news: ['printing-press', 'blue'], house: ['chamber', 'green'], business: ['bank', 'ochre'], opinion: ['typewriter', 'red'], world: ['jet-wing', 'blue'], riding: ['town-hall', 'green'] };
export function sectionHead(s, i = 0) {
  const [c, tint] = SECTION_FURNITURE[s.id] || ['street', 'ochre'];
  return `<header class="np-sec np-sec--${esc(tint)}"><span class="np-sec-pg">A${i + 1}</span>${cutTile(c, 28)}<h3 class="ap-section-head">${esc(s.title)}</h3></header>`;
}
/**
 * One inside page: a sheet set in columns, a rule between stories and one quiet line of actions under each. The
 * reporter's head shows once per run of stories by the same hand; the stories after carry the name alone.
 */
export function insideSection(s, i, o = {}) {
  let last = null;
  const stories = (s.articles || []).map((a) => {
    const by = a.byline || null;
    const same = by && last && (by.id ? by.id === last.id : by.name === last.name);
    last = by;
    const by1 = by ? (same ? `<div class="ap-byline np-byline--again"><span>By <b>${esc(by.name || '')}</b></span></div>` : byline(by)) : '';
    const body = Array.isArray(a.body) ? a.body.filter(Boolean) : [a.body || ''];
    const dl = a.dateline ? `<b class="ap-dateline">${esc(String(a.dateline).toUpperCase())} — </b>` : '';
    const quotes = (a.quotes || []).map((q) => `<blockquote class="np-q"><p>${esc(q.text)}</p><cite>${esc(q.who && q.who.name)}</cite></blockquote>`).join('');
    const pq = a.pullQuote ? `<blockquote class="ap-pullquote"><p>${esc(a.pullQuote.text || a.pullQuote)}</p></blockquote>` : '';
    const mine = (a.tags || []).includes('player');
    return `<article class="np-story${mine ? ' is-player' : ''}" data-article="${esc(a.id || '')}">${a.kicker ? `<div class="ap-kicker">${esc(a.kicker)}</div>` : ''}<h4 class="np-story-hl">${mine ? `${HAND} ` : ''}${esc(a.headline || '')}</h4>${a.deck ? `<p class="ap-deck">${esc(a.deck)}</p>` : ''}${by1}<p>${dl}${esc(body[0] || '')}</p>${body.slice(1, 3).map((p) => `<p>${esc(p)}</p>`).join('')}${pq}${quotes}${body.slice(3).map((p) => `<p>${esc(p)}</p>`).join('')}${storyActions(a)}</article>`;
  }).join('');
  return `<section class="ap-paper ap-issue-section np-section np-section--${esc(s.id)}" id="ap-sec-${esc(s.id)}" data-section="${esc(s.id)}">${sectionHead(s, i)}<div class="np-sheet">${stories}</div></section>`;
}

/**
 * newspaperIssue(issue, { mode, open?: articleId }) -> html : a whole paper for the Newsstand.
 * issue: { outlet, date, dateLine, edition, price, front: FrontPage, sections: [{id, title, articles: [Article]}],
 *          editorial, columns: [{voice, title, body}], letters, cartoon, poll, obituaries }
 */
export function newspaperIssue(issue, opts = {}) {
  const o = issue.outlet || (issue.front && issue.front.outlet) || {};
  const lang = EN;
  const sections = issue.sections || [];
  const nav = `<nav class="ap-issue-nav" aria-label="${esc(o.name || '')} sections"><a href="#front" data-section="front">${'Front page'}</a>${sections.map((s) => `<a href="#${esc(s.id)}" data-section="${esc(s.id)}">${esc(s.title)}</a>`).join('')}${issue.editorial ? `<a href="#opinion" data-section="opinion">${'Opinion'}</a>` : ''}</nav>`;
  const used = new Set();
  const inside = [...sections.slice(1).map((s, i) => ({ label: s.title, page: `A${i + 2}`, section: s.id })), ...(issue.editorial ? [{ label: 'Editorials and opinion', page: `A${sections.length + 1}`, section: 'opinion' }] : [])];
  // the rail's teasers: the paper's own editorial and the head of each inside page, each a link to its section
  const firstOf = (b) => (Array.isArray(b) ? b : [b]).filter(Boolean)[0] || '';
  const teasers = [...(issue.editorial ? [{ label: 'Editorial', headline: issue.editorial.headline, text: firstOf(issue.editorial.body), section: 'opinion' }] : []),
    ...sections.slice(1).map((s) => ({ s, a: (s.articles || [])[0] })).filter((x) => x.a).map(({ s, a }) => ({ label: s.title, headline: a.headline, text: firstOf(a.body), section: s.id })),
    ...(issue.columns || []).slice(0, 1).map((c) => ({ label: `Column: ${c.voice ? c.voice.name : ''}`.replace(/: $/, ''), headline: c.title, text: firstOf(c.body), section: 'opinion' }))];
  const magazine = (o.mastheadStyle || '') === 'monthly_magazine';
  const lines = [...(issue.front?.stories || []).map((x) => x.headline), ...sections.slice(1).map((x) => (x.articles || [])[0]?.headline)].filter(Boolean).slice(0, 3);
  const cover = magazine && issue.front ? magazineCover({ outlet: o, date: issue.front.date, dateLine: issue.front.dateLine, price: issue.front.price, lead: issue.front.lead, lines }) : '';
  const extra = issue.extra ? extraEdition({ outlet: o, date: issue.front?.date, dateLine: issue.front?.dateLine, price: issue.front?.price, ...issue.extra }) : '';
  const front = cover || !issue.front ? cover : frontPage({ ...issue.front, outlet: o, inside: issue.front.inside || inside, teasers: issue.front.teasers || teasers }, { mode: opts.mode, actions: true, used, articleHref: opts.articleHref, noCartoon: true });
  const secHtml = sections.map((s, i) => insideSection(s, i, o)).join('');
  const opinion = (issue.editorial || (issue.columns || []).length || (issue.letters || []).length || issue.cartoon)
    ? `<section class="ap-issue-section np-section np-section--opinion" data-section="opinion">${sectionHead({ id: 'opinion', title: 'Editorials and opinion' }, sections.length)}<div class="ap-opinion-grid">${issue.editorial ? editorial(issue.editorial, { outlet: o }) : ''}${issue.cartoon ? `<figure class="ap-paper ap-fp-cartoon">${cartoon(issue.cartoon, { width: 420 })}<figcaption class="np-toon-cap">${esc(o.name || '')}'s cartoon</figcaption></figure>` : ''}${(issue.columns || []).map((c) => column(c, opts)).join('')}${(issue.letters || []).length ? letters(issue.letters, { lang }) : ''}${issue.poll ? `<div class="ap-paper">${pollBox(issue.poll, { lang })}</div>` : ''}</div></section>`
    : '';
  const obits = (issue.obituaries || []).length ? obituaries(issue.obituaries, { mode: opts.mode, lang }) : '';
  return `<div class="ap-issue" data-outlet="${esc(o.id || '')}">${nav}${extra}${front}${secHtml}${opinion}${obits}</div>`;
}

/** The newsstand rack: one thumb per paper. */
export function newsstand(pages, opts = {}) {
  return `<div class="ap-rack">${(pages || []).map((fp) => `<button type="button" class="ap-rack-item" data-outlet="${esc(fp.outlet && fp.outlet.id)}">${frontPage(fp, { size: 'thumb' })}<span class="ap-rack-name">${esc(fp.outlet && fp.outlet.name)}</span></button>`).join('')}</div>`;
}
