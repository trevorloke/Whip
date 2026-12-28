// The inputs as objects (style bible 2, section 8; ui/styles/inputs.css draws them). Small string builders: each one
// returns a real form element inside its own label, with the kit class the style sheet and the tests look for.
//   ring    a radio: an option ringed in pencil (a note under it makes no difference to the keys)
//   tick    a checkbox: a pencilled tick in a printed square
//   line    typed entry on a ruled line          lines   the same for longer writing
//   pick    a choice from a long list            wheel   a range: a knurled wheel
//   pages   the tabbed pages of one file: links, or buttons with role="tab"
// `attrs` is trusted markup written by the screens (data-*, maxlength); everything else is escaped here.
import { esc } from '../../art/index.js';

const on = (x, word) => (x ? ` ${word}` : '');
export const ring = ({ name, value, label, note = '', checked = false, disabled = false, attrs = '', cls = '' }) =>
  `<label class="ui-opt${cls ? ` ${cls}` : ''}${checked ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}"><input class="k-ring" type="radio" name="${esc(name)}" value="${esc(value)}" ${attrs}${on(checked, 'checked')}${on(disabled, 'disabled')}><b>${esc(label)}</b>${note ? `<span>${esc(note)}</span>` : ''}</label>`;
export const tick = ({ label, value = 'on', checked = false, disabled = false, attrs = '' }) =>
  `<label class="ui-opt ui-opt--check${checked ? ' is-on' : ''}"><input class="k-tick" type="checkbox" value="${esc(value)}" ${attrs}${on(checked, 'checked')}${on(disabled, 'disabled')}><b>${esc(label)}</b></label>`;
export const line = ({ label, value = '', type = 'text', placeholder = '', attrs = '' }) =>
  `<label class="ui-field"><span>${esc(label)}</span><input class="k-line" type="${esc(type)}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attrs}></label>`;
export const lines = ({ label, value = '', rows = 4, placeholder = '', attrs = '' }) =>
  `<label class="ui-field"><span>${esc(label)}</span><textarea class="k-lines" rows="${+rows}" placeholder="${esc(placeholder)}" ${attrs}>${esc(value)}</textarea></label>`;
/** options: [[value, label, chosen?]] */
export const pick = ({ label, options = [], attrs = '' }) =>
  `<label class="ui-field"><span>${esc(label)}</span><select class="k-pick" ${attrs}>${options.map(([v, l, s]) => `<option value="${esc(v)}"${on(s, 'selected')}>${esc(l)}</option>`).join('')}</select></label>`;
/** value, min and max are numbers; `unit` is said after the number to a screen reader ("35 per cent"). */
export const wheel = ({ label, value, min = 0, max = 100, step = 5, unit = '', attrs = '' }) =>
  `<label class="pr-wheel" style="--v:${+value}"><span class="pr-wheel-k">${esc(label)}</span><span class="pr-wheel-slot"><input class="k-wheel" type="range" min="${+min}" max="${+max}" step="${+step}" value="${+value}" ${attrs} aria-label="${esc(label)}" aria-valuetext="${esc(`${+value}${unit ? ` ${unit}` : ''}`)}"></span><output class="pr-wheel-n">${+value}</output></label>`;
/** items: [{ label, href, on, attrs }]. With hrefs a nav of links; without, buttons in a tablist. */
export const pages = ({ label, items, cls = '' }) => {
  const links = items.every((x) => x.href);
  return `<${links ? 'nav' : 'div'} class="k-pages${cls ? ` ${cls}` : ''}" aria-label="${esc(label)}"${links ? '' : ' role="tablist"'}>${items.map((x) => (links
    ? `<a class="k-page${x.on ? ' is-on' : ''}" href="${esc(x.href)}"${x.on ? ' aria-current="page"' : ''} ${x.attrs || ''}>${esc(x.label)}</a>`
    : `<button type="button" class="k-page${x.on ? ' is-on' : ''}" role="tab" aria-selected="${!!x.on}" ${x.attrs || ''}>${esc(x.label)}</button>`)).join('')}</${links ? 'nav' : 'div'}>`;
};
