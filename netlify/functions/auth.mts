import type { Config, Context } from "@netlify/functions";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  getAppPin,
  verifyPin,
  verifyRequestAuth,
} from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path === "/api/auth/me" && req.method === "GET") {
    const auth = verifyRequestAuth(req, context);
    return jsonResponse({
      authenticated: auth.ok,
      authRequired: Boolean(getAppPin()),
      mode: auth.mode,
    });
  }

  if (path === "/api/auth/login" && req.method === "POST") {
    const body = await parseJsonBody<{ pin?: string }>(req);
    const pin = String(body?.pin ?? "");
    if (!verifyPin(pin)) {
      return jsonResponse({ ok: false, error: "PIN incorreto." }, 401);
    }
    const token = createSessionToken();
    return jsonResponse(
      { ok: true, authenticated: true, authRequired: Boolean(getAppPin()) },
      200,
      { "Set-Cookie": buildSessionCookie(req, token) }
    );
  }

  if (path === "/api/auth/logout" && req.method === "POST") {
    return jsonResponse(
      { ok: true, authenticated: false },
      200,
      { "Set-Cookie": buildClearSessionCookie(req) }
    );
  }

  return jsonResponse({ error: "Rota ou método não permitido." }, 405);
};

export const config: Config = {
  path: ["/api/auth/login", "/api/auth/logout", "/api/auth/me"],
  method: ["GET", "POST"],
};
