// The picture manifest at boot (style bible 10): assets/plates/manifest.json is read once (same origin) and handed
// to the art kit's plate(); on any failure the list is empty and every slot shows its drawn cut. One capture-phase
// 'error' listener removes a picture that fails to load so the cut underneath shows. No spinner, no status line.
import { setPlateManifest, markPlateFailed } from '../../art/index.js';
import { forgetLive } from './liveart.js';

let loading = null;
/** Load the manifest once; resolves to the number of entries with a file. */
export function loadPlates(fetchImpl = (u) => fetch(u)) {
  if (loading) return loading;
  loading = (async () => {
    let list = [];
    try {
      const r = await fetchImpl(new URL('assets/plates/manifest.json', document.baseURI).href);
      if (r && r.ok) { const j = await r.json(); if (Array.isArray(j)) list = j; }
    } catch { list = []; }
    setPlateManifest(list, { base: 'assets/' });
    return list.filter((e) => e && e.file).length;
  })();
  return loading;
}

let installed = false;
/** Remove any .pl picture that fails to load (errors do not bubble, so listen in the capture phase). */
export function installPlateErrors(root = document) {
  if (installed) return;
  installed = true;
  root.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList?.contains('pl-img')) {
      // remembered, so the next render draws the cut and asks for nothing (no request per render, no flicker)
      const src = t.getAttribute('src');
      markPlateFailed(src);
      forgetLive(src);
      t.remove();
    }
  }, true);
}
