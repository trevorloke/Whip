// The pictures seam at boot (style bible 2, section 6.3): the slot list (assets/plates/manifest.json) and the file
// index (assets/gen/index.json) are read once, same origin, and the index is laid over the slot list by id for the
// art kit's plate(). On any failure both are empty and every slot shows nothing. One capture-phase 'error' listener
// takes away a picture that fails to load, with the band that held it, and puts a name card where a file print
// failed. markShot() says, after each redraw, whether the screen shows a stage picture (class st-none on #stage
// when it shows none). No spinner, no status line, no mount. Live art is off in this direction.
import { setPlateManifest, setPlateFiles, markPlateFailed, MORE_SLOTS, LIVE_ART, setPortraitLibrary, setPeoplePrints, markPrintFailed } from '../../art/index.js';

export { LIVE_ART };

async function read(fetchImpl, path) {
  try {
    const r = await fetchImpl(new URL(path, document.baseURI).href);
    if (r && r.ok) return await r.json();
  } catch { /* an unread list is an empty list */ }
  return null;
}

let loading = null;
/** Load the slot list and the file index once; resolves to the number of slots that hold a photograph. */
export function loadPlates(fetchImpl = (u) => fetch(u)) {
  if (loading) return loading;
  loading = (async () => {
    const [list, index] = await Promise.all([read(fetchImpl, 'assets/plates/manifest.json'), read(fetchImpl, 'assets/gen/index.json')]);
    const slots = Array.isArray(list) ? list.filter((e) => e && typeof e.id === 'string') : [];
    const have = new Set(slots.map((e) => e.id));
    setPlateManifest([...MORE_SLOTS.filter((e) => !have.has(e.id)), ...slots], { base: 'assets/' });
    setPlateFiles(index);
    return index && index.v === 1 && index.files ? Object.keys(index.files).length : 0;
  })();
  return loading;
}

let people = null;
/**
 * The two indexes of people's prints (the library of invented people's portraits, and the genuine photographs of
 * real people), read once, the first time a game is on screen: the title asks for neither. Resolves to true when
 * either is switched on, so the caller redraws; both are off until the owner says otherwise.
 */
export function loadPeople(fetchImpl = (u) => fetch(u)) {
  if (people) return people;
  people = (async () => {
    const [lib, ppl] = await Promise.all([read(fetchImpl, 'assets/portraits/index.json'), read(fetchImpl, 'assets/people/index.json')]);
    const a = setPortraitLibrary(lib, { base: 'assets/' });
    const b = setPeoplePrints(ppl);
    return a + b > 0;
  })();
  return people;
}

let installed = false;
/**
 * A picture that fails to load is taken away (errors do not bubble, so listen in the capture phase): the figure
 * goes, and so does a band that held nothing else ([data-pl-wrap]); the slot is remembered as failed, so the next
 * redraw follows its fallback and asks for nothing twice. A file print that fails gives way to the name card that
 * stands behind it. onFail(kind, id) is told, once per failure.
 */
export function installPlateErrors(root = document, onFail = null) {
  if (installed) return;
  installed = true;
  // a picture that was held back until it arrived (is-wait) fades in over the slot's tint when it does
  root.addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList?.contains('is-wait')) t.classList.remove('is-wait'); }, true);
  root.addEventListener('error', (e) => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    if (t.classList?.contains('pl-img')) {
      const fig = t.closest('.pl');
      const id = fig?.dataset?.shows || fig?.dataset?.plate || '';
      markPlateFailed(id);
      const wrap = fig?.parentElement?.closest?.('[data-pl-wrap]');
      (fig || t).remove();
      if (wrap && !wrap.querySelector('.pl')) wrap.remove();
      markShot();
      try { onFail?.('plate', id); } catch { /* the page goes on */ }
    } else if (t.classList?.contains('ap-print')) {
      const fig = t.closest('.ap-face');
      const id = fig?.dataset?.print || '';
      markPrintFailed(id);
      t.remove();
      fig?.querySelector('.ap-print-credit')?.remove();
      fig?.classList.add('is-noprint');
      const card = fig?.querySelector('.ap-seat[hidden]');
      if (card) card.hidden = false;
      try { onFail?.('print', id); } catch { /* the page goes on */ }
    }
  }, true);
}

/**
 * The shot of the screen that is up: 'picture' when a stage slot shows its photograph in the page, else 'none'.
 * With none, #stage carries st-none and nothing stands between the rail and the first sheet.
 */
export function markShot(doc = globalThis.document) {
  const stage = doc?.getElementById?.('stage');
  if (!stage) return 'none';
  const has = !!doc.querySelector('#ui-root figure.pl[data-plate]:not([data-optional])');
  stage.classList.toggle('st-none', !has);
  // a picture already in hand shows at once; one still on its way waits on the tint and fades in when it lands
  for (const img of doc.querySelectorAll('#ui-root img.pl-img:not(.is-now):not(.is-wait)')) img.classList.add(img.complete && img.naturalWidth > 0 ? 'is-now' : 'is-wait');
  return has ? 'picture' : 'none';
}
