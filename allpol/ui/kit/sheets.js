// The family sheets: a style sheet that belongs to one group of screens and is fetched when the first of them is
// drawn, never at first load. sheet(name) appends one <link> once and resolves when it is in (a sheet that will not
// load resolves too, after saying so: the kit under it still draws every control). A screen module awaits its sheet
// before its first draw. In Node there is no page: it resolves at once.
export const SHEETS = Object.freeze(['hill', 'builder', 'deskwork', 'file', 'newsprint', 'tube', 'bench', 'turn', 'night', 'hall', 'oath']);
const asked = new Map();
/** sheet(name) → Promise<boolean>: true once ui/styles/<name>.css is in force. */
export function sheet(name) {
  if (!SHEETS.includes(name)) return Promise.reject(new Error(`"${name}" is not a family sheet`));
  if (asked.has(name)) return asked.get(name);
  const doc = globalThis.document;
  if (!doc?.head?.appendChild) return Promise.resolve(false);
  const p = new Promise((resolve) => {
    const el = doc.createElement('link');
    el.rel = 'stylesheet';
    el.href = new URL(`../styles/${name}.css`, import.meta.url).href;
    el.dataset.sheet = name;
    el.addEventListener('load', () => resolve(true), { once: true });
    // gone wrong: the next screen that wants it asks again
    el.addEventListener('error', () => { console.warn(`the ${name} sheet did not load`); asked.delete(name); el.remove(); resolve(false); }, { once: true });
    doc.head.appendChild(el);
  });
  asked.set(name, p);
  return p;
}
