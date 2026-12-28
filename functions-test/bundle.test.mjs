// The live site and the server tests run the committed bundle, _worker.js/index.js, not
// functions/ (allpol/SETUP.md 2.6). This test fails when the bundle is out of date.
// It builds functions/ again, in a folder of its own, and compares the two files. Only
// names that change from one build to the next are evened out: the random names of
// wrangler's temporary files, and the relative path to node_modules, which depends on
// where the packages are installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function evenOut(text) {
  return text
    .replace(/functionsRoutes([-_])0[._]\d+(?:e[-_]?\d+)?/g, "functionsRoutes$1N")
    .replace(/(?:\.\.\/)+(?:[\w.-]+\/)*?(node_modules|\.wrangler)\//g, "$1/")
    .replace(/\.wrangler\/tmp\/pages-\w+/g, ".wrangler/tmp/pages-N");
}

test("the committed bundle is what functions/ builds to today", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "allpol-bundle-"));
  try {
    // wrangler builds only where there is no _worker.js yet, so not in the repository itself.
    copyFileSync(path.join(ROOT, "wrangler.toml"), path.join(dir, "wrangler.toml"));
    for (const d of ["functions", "allpol", "node_modules"]) if (existsSync(path.join(ROOT, d))) symlinkSync(path.join(ROOT, d), path.join(dir, d));
    execFileSync("npx", ["wrangler", "pages", "functions", "build", "--outdir", "_worker.js"], { cwd: dir, stdio: "pipe", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
    assert.deepEqual(readdirSync(path.join(ROOT, "_worker.js")), readdirSync(path.join(dir, "_worker.js")), "the bundle is one file");
    const [committed, fresh] = [ROOT, dir].map((d) => evenOut(readFileSync(path.join(d, "_worker.js", "index.js"), "utf8")).split("\n"));
    const at = fresh.findIndex((line, i) => line !== committed[i]);
    const same = at < 0 && fresh.length === committed.length;
    assert.ok(same, `_worker.js is out of date: run \`npm run build:worker\` and commit it. First difference at line ${at + 1}:\n  built now: ${(fresh[at] || "").slice(0, 200)}\n  committed: ${(committed[at] || "").slice(0, 200)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
