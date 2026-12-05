import { bearerToken, HttpError } from "./http.js";
import { verifyToken } from "./token.js";

/** The player behind the request's Bearer token, or a 401. */
export async function authenticate(request, env, now = Date.now()) {
  const token = bearerToken(request);
  if (!token) throw new HttpError(401, "missing_token", "Send the session token as `Authorization: Bearer <token>`.");
  const v = await verifyToken(token, env.TOKEN_SECRET, now);
  if (!v.ok) throw new HttpError(401, "invalid_token", "The session token is not valid. Start a new session.");
  if (v.expired) throw new HttpError(401, "expired_token", "The session token has expired. Renew it at POST /allpol/api/v1/session.");
  return { pid: v.payload.p, created: v.payload.c };
}
