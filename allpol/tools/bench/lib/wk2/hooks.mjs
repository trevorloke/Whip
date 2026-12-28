// Node loader hook. The engine is read from the checkout and never changed. A few engine files are swapped, in memory
// only, for patched copies in ./patched/. Relative imports inside a patched copy still resolve to the real engine.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const ENGINE = pathToFileURL('/home/user/whip/allpol/engine/').href;
const PATCHED = new URL('./patched/', import.meta.url).href;
export async function resolve(spec, ctx, next) {
  let parent = ctx.parentURL;
  if (parent && parent.startsWith(PATCHED) && spec.startsWith('.')) parent = ENGINE + parent.slice(PATCHED.length);
  const r = await next(spec, { ...ctx, parentURL: parent });
  if (r.url.startsWith(ENGINE)) {
    const rel = r.url.slice(ENGINE.length);
    const p = fileURLToPath(PATCHED + rel);
    if (existsSync(p)) return { ...r, url: pathToFileURL(p).href };
  }
  return r;
}
