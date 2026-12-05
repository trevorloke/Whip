// Anything under /allpol/api/ that is not a known endpoint.
import { errorJson } from "./_lib/http.js";

export function onRequest() {
  return errorJson(404, "not_found", "No such AllPol API endpoint.");
}
