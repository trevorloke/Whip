// The one dialog: a typed memo that asks a question and waits for an answer. It replaces the browser's confirm().
// A sheet of bond in the middle of the desk (a bottom sheet on phones); the page behind cannot be reached while it
// is open: focus stays inside it, Escape or a click beside it cancels, and focus goes back to whatever opened it.
import { esc } from '../core.js';

let seq = 0;
let open = null; // { resolve, close } of the dialog on screen: a second question cancels the first
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * confirmDialog({ title, body, confirm, cancel, danger }) → Promise<boolean>
 *   title    the question, in a few words (plain text)
 *   body     one or two sentences on what will happen (plain text; an array makes paragraphs)
 *   confirm  the label of the key that goes ahead (default "Go ahead")
 *   cancel   the label of the key that backs out (default "Cancel")
 *   danger   true when it cannot be undone: the confirm key is the red one, and focus starts on Cancel
 * Resolves true on confirm, false on cancel, Escape, a click beside the sheet, or when another dialog opens.
 */
export function confirmDialog({ title = 'Are you sure?', body = '', confirm = 'Go ahead', cancel = 'Cancel', danger = false } = {}) {
  const doc = globalThis.document;
  if (!doc?.body) return Promise.resolve(false);
  if (open) open.close(false);
  const id = `pr-dialog-${++seq}`;
  const opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
  const paras = (Array.isArray(body) ? body : [body]).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('');
  const veil = doc.createElement('div');
  veil.className = 'pr-dialog-veil';
  veil.dataset.dialog = '';
  veil.innerHTML = `<div class="pr-dialog g-stock stock--bond" role="alertdialog" aria-modal="true" aria-labelledby="${id}-t"${paras ? ` aria-describedby="${id}-b"` : ''} tabindex="-1">
    <p class="pr-dialog-k" aria-hidden="true">Memorandum <span>for your decision</span></p>
    <h2 id="${id}-t">${esc(title)}</h2>
    ${paras ? `<div class="pr-dialog-body" id="${id}-b">${paras}</div>` : ''}
    <div class="pr-dialog-keys"><button type="button" class="ui-btn" data-dialog-cancel>${esc(cancel)}</button><button type="button" class="ui-btn ${danger ? 'ui-btn--act' : 'ui-btn--ink'}" data-dialog-ok>${esc(confirm)}</button></div>
  </div>`;
  const sheet = veil.firstElementChild;
  return new Promise((resolve) => {
    let done = false;
    const close = (answer) => {
      if (done) return;
      done = true;
      doc.removeEventListener('keydown', onKey, true);
      veil.remove();
      doc.documentElement.classList.remove('pr-locked');
      if (open && open.close === close) open = null;
      // focus goes back to the control that asked (if it is still on the page)
      try { if (opener && doc.contains(opener)) opener.focus({ preventScroll: true }); } catch { /* ignore */ }
      resolve(!!answer);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); return; }
      if (e.key !== 'Tab') return;
      const items = [...sheet.querySelectorAll(FOCUSABLE)];
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      const at = doc.activeElement;
      if (!sheet.contains(at)) { e.preventDefault(); first.focus(); } else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    veil.addEventListener('click', (e) => {
      // the sheet's own keys never reach the page's click handler
      e.stopPropagation();
      if (e.target.closest('[data-dialog-ok]')) close(true);
      else if (e.target.closest('[data-dialog-cancel]') || e.target === veil) close(false);
    });
    doc.addEventListener('keydown', onKey, true);
    open = { resolve, close };
    doc.documentElement.classList.add('pr-locked');
    doc.body.appendChild(veil);
    (sheet.querySelector(danger ? '[data-dialog-cancel]' : '[data-dialog-ok]') || sheet).focus({ preventScroll: true });
  });
}
/** Close whatever dialog is open as a cancel (a route change does this). */
export function closeDialog() { if (open) open.close(false); }
