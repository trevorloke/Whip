// What people did about the player in the turn, and why (engine/deeds.js decides it, engine/turnwords.js has it worded):
// one paragraph a person, the name first, beside the person's card tab. On the turn in review and on "While you were away".
// With nobody to tell of there is no panel at all.
import { art, esc } from '../core.js';

/**
 * @param {{id, name, text, face}[]} people  view('wrap').people or view('ff').people
 * @param {{title?: string}} o
 */
export function peoplePanel(people, { title = 'What they did about it' } = {}) {
  const rows = (people || []).filter((x) => x?.name && String(x.text || '').trim());
  if (!rows.length) return '';
  return `<section class="ui-people" aria-labelledby="people-h"><h2 id="people-h">${esc(title)}</h2><ul>${rows.map(person).join('')}</ul></section>`;
}
function person(x) {
  const text = String(x.text).trim(), own = text.startsWith(x.name);
  const name = x.id ? `<a href="#person/${esc(encodeURIComponent(x.id))}">${esc(x.name)}</a>` : esc(x.name);
  const mark = art.face(x.face || { name: x.name }, { size: 'sm' });
  return `<li><div class="ui-people-mark">${mark}</div><p><b class="ui-people-name">${name}</b>${esc(own ? text.slice(x.name.length) : `: ${text}`)}</p></li>`;
}
