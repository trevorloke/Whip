// The morning after: one sheet of paper in the first light, on the player's own desk, and the newspaper beside it
// (GAME-DIRECTION.md B4, B8 and B16). It takes the shape `morning` of Appendix 3 and says, in this order: the story of
// the fortnight in one line, what was counted and what the player had to do with it, up to five people with what each
// did and because of what, what is owed, a loss and the way back, whose bet was right, and one headline. Nothing on it
// changes while it is open, but a person's piece, which opens on their name. A page may add: did[].then, what followed;
// rest, the days nobody had asked for; bet.told, a line about the aide and not by them; desk, other words on the key.
//
//   useMorning({ page, sheet, open, onDesk })   whose morning it is; the router's render() and mount() do the rest
//   readAt(root, source)                         the same without a router; returns { leave }
//
// open: { news(), more() }: the newsstand, and the rest of the fortnight's paper. What leads nowhere is no button.
import { esc } from '../../art/index.js';
import { deskTop, deskVars } from '../kit/deskset.js';
import { moment } from '../kit/stage.js';
import { loadPlates, installPlateErrors } from '../kit/plate.js';
import { loadFaces, facesReady, lostFace, facePhoto } from '../desk/faces.js';
import { lay } from '../desk/lay.js';
import { print } from '../desk/pieces.js';

export const whole = true;
const LIGHT = 'morning';
let SOURCE = null, here = null;
export function useMorning(source) { SOURCE = source; }
export function render() { return SOURCE?.page ? morningHtml(SOURCE.page, SOURCE) : '<div class="dk"></div>'; }
export async function mount(root) {
  if (!SOURCE?.page) return;
  if (!facesReady()) { await Promise.all([loadPlates(), loadFaces()]); const el = root.querySelector('.dk'); if (!el) return; el.outerHTML = render(); }
  attach(root, SOURCE);
}
export async function readAt(root, source) {
  await Promise.all([loadPlates(), loadFaces()]);
  root.innerHTML = morningHtml(source.page, source);
  scrollTo(0, 0);
  return attach(root, source);
}

const dot = (s) => { const t = String(s || '').trim(); return !t || /[.!?”"]$/.test(t) ? t : `${t}.`; };
/** The way back is a line, or a thing that holds one. */
const lineOf = (v) => (v && typeof v === 'object' ? v.line : v);
const has = (v) => v != null && String(v).trim() !== '';

/** The deed: up to the first stop or comma, and the stop after a title is none. */
const deedOf = (line) => line.match(/^(?:\b(?:Mrs?|Ms|Dr|Rev|St|Hon)\.|[^.,])+/)?.[0] || '';
/** The words that open somebody's piece: the name, where the line has it; the deed, where it has not. */
function opener(d) {
  const line = dot(d.line).replace(/,\.$/, ','), why = has(d.because) ? dot(d.because) : '';
  const last = String(d.name || '').split(' ').pop().replace(/[^\p{L}’'-]/gu, ''), at = new RegExp(`(?:(?:Mr|Mrs|Miss|Dr|Rev)\\. )?(?:\\p{Lu}[\\p{L}.-]* )?${last}(?!\\p{L})`, 'u');
  const mark = (t) => { const m = last && t.match(at); return m ? `${esc(t.slice(0, m.index))}<u>${esc(m[0])}</u>${esc(t.slice(m.index + m[0].length))}` : ''; };
  const a = mark(line), b = a ? '' : mark(why);
  return `<span class="dk-did-line">${a || (b ? esc(line) : has(d.more) ? `<u>${esc(deedOf(line))}</u>${esc(line.slice(deedOf(line).length))}` : esc(line))}${why ? ` <em>${b || esc(why)}</em>` : ''}${has(d.then) ? ` ${esc(dot(d.then))}` : ''}</span>`;
}
/** One of those who did something about it: the print, the deed, and because. Their piece opens on the name. */
function deed(d, i) {
  const pic = facePhoto(d.name, { sizes: '64px' }) ? print(d.name, { sizes: '64px', cls: 'dk-print--s' }) : '<span class="dk-print dk-print--s is-blank dk-sheet" aria-hidden="true"></span>';
  return has(d.more)
    ? `<li><button type="button" class="dk-did" data-dk="more" aria-expanded="false" aria-controls="dk-more-${i}" data-focus-key="dk-did-${i}">${pic}${opener(d)}</button><p class="dk-did-more" id="dk-more-${i}" hidden>${esc(d.more)}</p></li>`
    : `<li><div class="dk-did">${pic}${opener(d)}</div></li>`;
}

/** A loss is a scene: the brass plate is off the wood and lies on the desk with its two screws, and beside it stands
 *  who has it now, why, and the way back. */
function loss(m) {
  const l = m.loss;
  if (!l) return '';
  return `<section class="dk-loss" aria-label="What you have lost"><div class="dk-loose"><span class="dk-plate-in dk-brass"><span class="dk-cut">${esc(l.label)}</span></span><i class="dk-screw"></i><i class="dk-screw"></i></div>
    <div class="dk-loss-slip dk-sheet">${l.name ? print(l.name, { sizes: '96px', cls: 'dk-print--m' }) : ''}<p><b class="sb-sr">${esc(l.label)}, lost. </b>${esc(dot(l.line))}</p>${has(lineOf(m.back)) ? `<p class="dk-wayback"><b>The way back:</b> ${esc(dot(lineOf(m.back)))}</p>` : ''}</div></section>`;
}

export function morningHtml(m, { open = {}, onDesk = null } = {}) {
  const f = m.first || {}, bet = m.bet, n = m.news;
  const after = [f.changed === true && !has(f.without) ? 'You changed it.' : f.without, f.yourVote, f.odds, f.nearest].filter(has);
  const news = n?.line ? `<span class="dk-news-in dk-sheet"><span class="dk-mast">${esc(n.paper)}</span> <span class="dk-head">${esc(n.line)}</span><span class="dk-cols" aria-hidden="true"></span></span>` : '';
  return `<div class="dk dk--am" data-light="${LIGHT}"><div class="dk-view"><div class="dk-stage" style="${esc(deskVars(LIGHT))}"><div class="dk-part" data-part="surface">${deskTop(LIGHT)}</div>
    <div class="dk-am-lay"><article class="dk-am dk-sheet">
      <p class="dk-am-date">${esc(m.when?.line || 'The morning after')}</p>
      <h1>${esc(dot(m.story))}</h1>
      ${has(f.result) ? `<section class="dk-am-first"><h2>${esc(dot(f.result))}</h2>${after.length ? `<p>${after.map((t) => esc(dot(t))).join(' ')}</p>` : ''}</section>` : ''}
      ${(m.did || []).length ? `<ul class="dk-am-did" aria-label="What they did about it">${m.did.slice(0, 5).map(deed).join('')}</ul>` : ''}
      ${has(m.rest) ? `<p class="dk-am-rest">${esc(dot(m.rest))}</p>` : ''}
      ${has(f.owe) ? `<p class="dk-am-owe">${esc(dot(f.owe))}</p>` : ''}
    </article>
    <div class="dk-am-side">
      ${loss(m)}
      ${bet?.aide ? `<p class="dk-bet dk-sheet"><b>${esc(String(bet.aide).split(' ')[0])} was ${bet.right ? 'right' : 'wrong'}.</b> ${bet.told ? esc(dot(bet.line)) : `“${esc(bet.line)}”`}${has(bet.of) ? ` <span>Right ${esc(String(bet.of).replace(' of ', ' times of '))}.</span>` : ''}</p>` : ''}
      ${news ? (open.news ? `<button type="button" class="dk-news dk-news--big" data-dk="news" data-focus-key="dk-news">${news}</button>` : `<div class="dk-news dk-news--big">${news}</div>`) : ''}
    </div>
    <p class="dk-am-go dk-sheet">${has(m.end) ? `<span class="dk-am-end">${esc(dot(m.end))}</span>` : ''}${onDesk ? `<button type="button" class="k-key" data-dk="desk" data-focus-key="dk-desk">${esc(m.desk || 'To your desk')}</button>` : ''}${open.more && has(m.more) ? `<button type="button" class="k-text" data-dk="rest" data-focus-key="dk-rest">${esc(m.more)}</button>` : ''}</p>
    </div></div></div></div>`;
}

const still = () => document.documentElement.classList.contains('is-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function attach(root, src) {
  here?.leave();
  const desk = root.querySelector('.dk');
  installPlateErrors(document);
  const relay = () => lay(desk);
  let frame = 0;
  const onSize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(relay); if (!desk.isConnected) leave(); };
  const go = {
    more: (el) => { const p = desk.querySelector(`#${el.getAttribute('aria-controls')}`), on = p.hidden; p.hidden = !on; el.setAttribute('aria-expanded', String(on)); if (on) moment('page-turn'); relay(); },
    desk: () => src.onDesk?.(), news: () => src.open?.news?.(), rest: () => src.open?.more?.(),
  };
  const onClick = (e) => { const el = e.target.closest?.('[data-dk]'); if (el && desk.contains(el)) go[el.dataset.dk]?.(el); };
  const onError = (e) => { if (e.target?.classList?.contains('dk-photo')) { lostFace(e.target.dataset.face); e.target.closest('.dk-print')?.classList.add('is-blank'); e.target.remove(); } };
  desk.addEventListener('click', onClick);
  desk.addEventListener('error', onError, true);
  addEventListener('resize', onSize);
  function leave() { removeEventListener('resize', onSize); cancelAnimationFrame(frame); if (here === me) here = null; }
  const me = { leave, relay };
  here = me;
  relay();
  document.fonts?.ready?.then(() => { if (desk.isConnected) relay(); });
  desk.querySelector('h1')?.setAttribute('tabindex', '-1');
  desk.querySelector('h1')?.focus({ preventScroll: true });
  if (!still()) unscrew(desk);
  return me;
}

/** The plate drops on the desk, and its screws after it; then the page says who has it. */
function unscrew(desk) {
  const loose = desk.querySelector('.dk-loose');
  if (!loose) return;
  const [plate, a, b] = loose.children, ease = 'cubic-bezier(.3,.1,.3,1.2)';
  plate.animate([{ transform: 'translate(-40px, -120px) rotate(9deg)', opacity: 0, offset: 0 }, { opacity: 1, offset: 0.4 }, { offset: 1 }], { duration: 620, delay: 500, easing: ease, fill: 'backwards' });
  [a, b].forEach((el, i) => el.animate([{ transform: `translate(${-30 - 20 * i}px, -90px)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 860 + 160 * i, easing: ease, fill: 'backwards' }));
  desk.querySelector('.dk-loss-slip').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 1300, fill: 'backwards' });
}
