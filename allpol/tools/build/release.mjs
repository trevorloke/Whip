#!/usr/bin/env node
// The release build: the same game in a dozen files instead of two hundred and sixty.
//
// AllPol is written, tested and previewed as plain ES modules: what is in the repository is what the browser runs. That
// is right for building and slow for a first visit: the browser finds the modules layer by layer (the title after 4.6 s
// on a good line and 14.3 s on a slow phone, 28 December 2026). A release therefore carries, beside the sources:
//
//   dist/app-<hash>.js and its few parts   the game's code, minified; the sound engine, the map and the weather stay
//                                          apart and are fetched when they are first needed, as before
//   dist/style-<hash>.css                  the page's own style sheets in their order, in one file
//   index.html                             the same page, asking for those two instead
//
// Nothing else changes: data, pictures, sound and the late family sheets are the same files under the same addresses,
// and every name in dist/ carries a hash of its content, so a browser keeps it for a year (_headers) and a new release
// is never mixed with an old one. The build is made in the release commit on main only; it is never committed on a
// working branch, where it would be in everybody's way.
//
//   node allpol/tools/build/release.mjs              builds in place (allpol/dist/ and allpol/index.html)
//   node allpol/tools/build/release.mjs --out <dir>  writes the same files under <dir>, the checkout is left alone
//
// esbuild comes with wrangler (package.json at the repository root).
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(fileURLToPath(new URL('../..', import.meta.url)));  // allpol/
const slashes = (p) => p.split(sep).join('/');
/** The address of a file of the game as seen from dist/. */
const fromDist = (file) => `../${slashes(relative(SITE, file))}`;

/** A module that asks where it is gets the address of its own source, wherever the build has put its code. */
const whereItWas = {
  name: 'where-it-was',
  setup(b) {
    b.onLoad({ filter: /\.js$/ }, async ({ path }) => {
      const src = await readFile(path, 'utf8');
      return src.includes('import.meta.url') ? { contents: src.replaceAll('import.meta.url', `new URL(${JSON.stringify(fromDist(path))}, import.meta.url).href`), loader: 'js' } : null;
    });
  },
};
/** A style sheet's picture addresses, as seen from dist/. A drawing written into the sheet (data:) is passed over whole, with the addresses inside it. */
const ADDRESS = /url\(\s*(?:"data:[^"]*"|'data:[^']*'|(['"]?)(?!data:|https?:|#|\/)([^'")]+)\1)\s*\)/g;
const rebased = (css, file) => css.replace(ADDRESS, (all, _, to) => (to ? `url("${posix.join('..', posix.dirname(slashes(relative(SITE, file))), to)}")` : all));

/** @returns {Promise<{ files: { name, bytes }[], html: string }>} */
export async function release(out = SITE) {
  const dist = join(out, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  let html = await readFile(join(SITE, 'index.html'), 'utf8');
  if (html.includes('dist/app-')) throw new Error('allpol/index.html is a built page: put the source page back first (git checkout <working branch> -- allpol/index.html)');

  const js = await build({
    entryPoints: { app: join(SITE, 'ui/app.js') }, outdir: dist, entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]',
    bundle: true, splitting: true, format: 'esm', minify: true, target: ['es2022'], legalComments: 'none', external: ['node:*'],
    plugins: [whereItWas], metafile: true, logLevel: 'error', absWorkingDir: SITE,
  });
  const outputs = Object.entries(js.metafile.outputs);
  const [app, info] = outputs.find(([, o]) => o.entryPoint);
  // everything the first page needs, asked for at once instead of one part after another
  const first = new Set([app]);
  for (const f of first) for (const i of js.metafile.outputs[f].imports) if (i.kind === 'import-statement' && !i.external) first.add(i.path);
  const name = (f) => posix.basename(slashes(f));

  const LINK = /<link rel="stylesheet" href="((?!https?:)[^"]+)">\n/g;
  const sheets = [...html.matchAll(LINK)].map((m) => join(SITE, m[1]));
  if (!sheets.length) throw new Error('no style sheets found in index.html');
  const css = (await transform((await Promise.all(sheets.map(async (f) => rebased(await readFile(f, 'utf8'), f)))).join('\n'), { loader: 'css', minify: true, target: ['es2022', 'chrome111', 'safari16.4', 'firefox113'] })).code;
  const style = `style-${createHash('sha256').update(css).digest('hex').slice(0, 8).toUpperCase()}.css`;
  await writeFile(join(dist, style), css);

  let put = false;
  html = html.replace(LINK, () => { if (put) return ''; put = true; return `<link rel="stylesheet" href="dist/${style}">\n${[...first].map((f) => `<link rel="modulepreload" href="dist/${name(f)}">`).join('\n')}\n`; });
  const boot = "import('./ui/app.js')";
  if (html.split(boot).length !== 2) throw new Error('index.html does not start the game the way this build expects');
  html = html.replace(boot, `import('./dist/${name(app)}')`);
  await writeFile(join(out, 'index.html'), html);

  const files = [];
  for (const f of (await readdir(dist)).sort()) files.push({ name: f, bytes: (await readFile(join(dist, f))).length });
  return { files, html, modules: Object.keys(js.metafile.inputs).length, sheets: sheets.length, app: name(app), size: info.bytes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--out');
  const out = at > 0 ? resolve(process.argv[at + 1]) : SITE;
  await mkdir(out, { recursive: true });
  const r = await release(out);
  for (const f of r.files) console.log(`${String(f.bytes).padStart(9)}  dist/${f.name}`);
  console.log(`${r.modules} modules and ${r.sheets} style sheets in ${r.files.length} files, ${r.files.reduce((n, f) => n + f.bytes, 0).toLocaleString('en-CA')} bytes; index.html asks for dist/${r.app}`);
}
