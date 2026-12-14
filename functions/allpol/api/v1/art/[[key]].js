// Live art (API.md "Live art"). POST /allpol/api/v1/art with {kind, slots} asks for a picture of a place; GET
// /allpol/api/v1/art/<key> serves one. Every picture is made once and served to every player. The prompt is built
// from enums only (_lib/art/prompts.js); the provider is the first in the kind's row list whose key is set; spend
// is reserved before each call and settled after it, under caps of its own. The answer is one of
//   {status: "ready", url}   the picture exists (or was just made)
//   {status: "pending"}      another request is making it right now
//   {status: "drawn"}        use the committed or drawn picture
// and never says why a picture is drawn. A 400 means the request was not made of the published words.
import { readConfig, configStatus } from "../../_lib/config.js";
import { json, readJson, HttpError } from "../../_lib/http.js";
import { authenticate } from "../../_lib/auth.js";
import { validate, composePrompt, cacheKey, isCacheKey } from "../../_lib/art/prompts.js";
import { availableRows, generate } from "../../_lib/art/providers.js";
import { getMarker, putImage, getImage, isDenied, dropImage, hasNegative, putNegative, lock, unlock, artSpent, playerImagesToday, reserveArt, settleArt, artRoom } from "../../_lib/art/store.js";

const BASE = "/allpol/api/v1/art/";
const drawn = () => json(200, { status: "drawn" });
const ready = (key) => json(200, { status: "ready", url: BASE + key });
const log = (o) => console.log(JSON.stringify({ evt: "allpol_art", ...o }));

function readBody(body) {
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes("kind") || !keys.includes("slots")) {
    throw new HttpError(400, "bad_request", "Ask for a picture as {kind, slots} with values from the published lists.");
  }
  return { kind: body.kind, slots: validate(body.kind, body.slots) };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const { pid } = await authenticate(request, env);
  const { kind, slots } = readBody(await readJson(request, 2048));
  if (!configStatus(env).kv) return drawn();
  const cfg = readConfig(env);
  const kv = env.ALLPOL_LIMITS;
  const key = await cacheKey(kind, slots);

  if (await isDenied(kv, key)) {
    await dropImage(kv, key);
    return drawn();
  }
  if (await getMarker(kv, key)) return ready(key);
  if (!cfg.art.live || (await hasNegative(kv, key))) return drawn();
  const rows = availableRows(kind, env);
  if (!rows.length) return drawn();

  const now = Date.now();
  const worst = Math.max(...rows.map((r) => r.priceMicros));
  const [spent, mine] = await Promise.all([artSpent(kv, now), playerImagesToday(kv, pid, now)]);
  if (!artRoom(cfg.art, spent, mine, worst)) {
    log({ kind, status: "capped" });
    return drawn();
  }

  const rid = crypto.randomUUID();
  if (!(await lock(kv, key, rid, cfg.lockVerifyMs))) return json(200, { status: "pending" });

  const work = (async () => {
    try {
      if (await getMarker(kv, key)) return "ready"; // made while we waited for the lock
      const prompt = composePrompt(kind, slots);
      let n = 0;
      const out = await generate(kind, prompt, env, {
        before: (r) => reserveArt(kv, { pid, rid: `${rid}-${n++}`, now: Date.now(), micros: r.priceMicros }),
        after: (h, res) => settleArt(kv, h, res.ok ? res.micros : 0),
      });
      if (out.ok) {
        await putImage(kv, key, out.bytes, { ct: out.contentType, p: out.provider, t: Date.now() });
        log({ kind, status: "made", provider: out.provider, tries: out.tried.length });
        return "ready";
      }
      await putNegative(kv, key);
      log({ kind, status: "failed", tries: out.tried.map((t) => `${t.provider}:${t.reason}`).join(",") });
      return "drawn";
    } catch (e) {
      log({ kind, status: "error", name: e?.name || "Error" });
      return "drawn";
    } finally {
      await unlock(kv, key, rid);
    }
  })();
  // A dropped connection must not lose a picture that has been paid for.
  if (typeof context.waitUntil === "function") context.waitUntil(work);
  return (await work) === "ready" ? ready(key) : drawn();
}

export async function onRequestGet({ env, params }) {
  const parts = Array.isArray(params?.key) ? params.key : params?.key ? [params.key] : [];
  const notFound = () => json(404, { error: "not_found", message: "No such picture." });
  if (parts.length !== 1 || !isCacheKey(parts[0])) return notFound();
  const kv = env.ALLPOL_LIMITS;
  if (!kv || typeof kv.getWithMetadata !== "function") return notFound();
  const key = parts[0];
  if (await isDenied(kv, key)) return notFound();
  const img = await getImage(kv, key);
  if (!img || !/^image\/(webp|jpeg|png)$/.test(img.ct || "")) return notFound();
  return new Response(img.bytes, {
    status: 200,
    headers: {
      "content-type": img.ct,
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": String(img.bytes.byteLength),
    },
  });
}
