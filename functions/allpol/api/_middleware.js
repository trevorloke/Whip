// Runs before every /allpol/api/* route: origin policy, CORS for localhost dev,
// no-store headers, and a last-resort error handler that never leaks details.
import { readConfig } from "./_lib/config.js";
import { corsHeaders, errorJson, originAllowed, HttpError } from "./_lib/http.js";

export async function onRequest(context) {
  const { request, env } = context;
  const cfg = readConfig(env);
  const origin = request.headers.get("origin");
  const allowed = originAllowed(origin, cfg);
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    if (!allowed) return errorJson(403, "origin_not_allowed", "This origin may not call the AllPol API.");
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  // Browsers always send Origin on POST. Requests that change state or spend
  // money must come from the site (or a localhost dev server). A GET without an
  // Origin is a same-origin navigation or a script: allowed, it only reads.
  if (method !== "GET" && method !== "HEAD" && !allowed) {
    return errorJson(403, "origin_not_allowed", "This origin may not call the AllPol API.");
  }
  if (origin && !allowed) {
    return errorJson(403, "origin_not_allowed", "This origin may not call the AllPol API.");
  }

  let response;
  try {
    response = await context.next();
  } catch (err) {
    if (err instanceof HttpError) {
      response = errorJson(err.status, err.code, err.message, err.extra);
    } else {
      // No error text, stack or request content goes back to the client or the log.
      console.log(JSON.stringify({ evt: "allpol_error", path: new URL(request.url).pathname, name: err?.name ?? "Error" }));
      response = errorJson(500, "internal", "Something went wrong on our side.", { desk_mode: true });
    }
  }
  if (allowed && origin) {
    response = new Response(response.body, response);
    for (const [k, v] of Object.entries(corsHeaders(origin))) response.headers.set(k, v);
  }
  return response;
}
