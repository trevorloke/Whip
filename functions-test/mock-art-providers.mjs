// One local server standing in for the three image providers (Gemini, OpenAI, xAI) in the live art tests.
// Base URLs: `${url}/gemini`, `${url}/openai`, `${url}/xai`. Each provider has a mode:
//   success     a small valid image (JPEG for Gemini and xAI, WebP for OpenAI)
//   refusal     HTTP 400 with a policy error
//   error       HTTP 500
//   slow        success after `slowMs` (default 2500)
//   oversize    a "JPEG" over 1 MB
//   not-an-image  base64 of something that is not WebP, JPEG or PNG
// Every request is recorded: {provider, path, headers, body}. Nothing here calls out.
import http from "node:http";

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
export const WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0x00]);

const providerOf = (path) => (path.startsWith("/gemini/") ? "gemini" : path.startsWith("/openai/") ? "openai" : path.startsWith("/xai/") ? "xai" : null);

function answer(provider, bytes) {
  const data = bytes.toString("base64");
  if (provider === "gemini") return { candidates: [{ content: { role: "model", parts: [{ inlineData: { mimeType: "image/jpeg", data } }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 1120 } };
  if (provider === "openai") return { created: 1, data: [{ b64_json: data }], usage: { input_tokens: 300, output_tokens: 1000 } };
  return { data: [{ b64_json: data }] };
}

export async function startMockArtProviders() {
  const modes = { gemini: "success", openai: "success", xai: "success" };
  const requests = [];
  let slowMs = 2500;
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", async () => {
      const provider = providerOf(req.url);
      let body = null;
      try { body = JSON.parse(raw); } catch { body = raw; }
      if (!provider || req.method !== "POST") { res.writeHead(404); return res.end(); }
      requests.push({ provider, path: req.url, headers: { ...req.headers }, body });
      const mode = modes[provider];
      const send = (status, obj) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
      if (mode === "refusal") return send(400, { error: { code: 400, message: "The request was refused by policy." } });
      if (mode === "error") return send(500, { error: { message: "upstream broke" } });
      if (mode === "slow") await new Promise((r) => setTimeout(r, slowMs));
      if (mode === "oversize") return send(200, answer(provider, Buffer.concat([JPEG.subarray(0, 4), Buffer.alloc(1024 * 1024 + 100, 7)])));
      if (mode === "not-an-image") return send(200, answer(provider, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")));
      return send(200, answer(provider, provider === "openai" ? WEBP : JPEG));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    requests,
    set(provider, mode) { modes[provider] = mode; },
    reset() { for (const p of Object.keys(modes)) modes[p] = "success"; },
    setSlowMs(ms) { slowMs = ms; },
    close: () => new Promise((r) => server.close(r)),
  };
}
