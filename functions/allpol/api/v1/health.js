// GET /allpol/api/v1/health — is the API deployed and configured? Booleans only.
// `art` says whether live art is on and which image provider keys are set; it does not change `ok`.
import { configStatus, artStatus } from "../_lib/config.js";
import { json } from "../_lib/http.js";
import { BIBLE_VERSION } from "../_lib/bible.js";

export function onRequestGet({ env }) {
  const configured = configStatus(env);
  const ok = configured.anthropic_key && configured.token_secret && configured.kv;
  return json(ok ? 200 : 503, { ok, service: "allpol-api", api_version: 1, bible_version: BIBLE_VERSION, configured, art: artStatus(env) });
}
