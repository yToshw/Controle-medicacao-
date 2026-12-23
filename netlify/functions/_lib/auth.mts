import { createHmac, timingSafeEqual } from "node:crypto";
import type { Context } from "@netlify/functions";

export const SESSION_COOKIE_NAME = "fazenda_session";
const SESSION_TTL_SECONDS = 30 * 24 * 3600; // 30 dias

function getEnv(name: string): string {
  try {
    const netlifyGlobal = (globalThis as unknown as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify;
    const fromNetlify = netlifyGlobal?.env?.get?.(name);
    if (fromNetlify !== undefined) return String(fromNetlify).trim();
  } catch {
    // Fallback para process.env fora do runtime Netlify
  }
  return String(process.env[name] ?? "").trim();
}

export function getAppPin(): string {
  return getEnv("APP_PIN");
}

export function getApiBotToken(): string {
  return getEnv("API_BOT_TOKEN");
}

function getAuthSecret(): string {
  const explicit = getEnv("AUTH_SECRET");
  if (explicit) return explicit;
  const derived = `${getAppPin()}:${getApiBotToken()}:fazenda-v2`;
  return createHmac("sha256", "fazenda-fallback-salt").update(derived).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getAuthSecret()).update(payloadB64).digest("base64url");
}

function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function createSessionToken(): string {
  const payload = {
    role: "web",
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(b64);
  return `${b64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const b64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signPayload(b64);
  if (!safeEqual(sig, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as { exp?: number };
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSecureRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto") || "";
  if (proto.toLowerCase().includes("https")) return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function buildSessionCookie(req: Request, token: string): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(req: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

export function verifyPin(inputPin: string): boolean {
  const configured = getAppPin();
  if (!configured) return true;
  return safeEqual(String(inputPin ?? "").trim(), configured);
}

export interface AuthResult {
  ok: boolean;
  mode: "bot" | "web" | "open" | "none";
  actor: string;
  authRequired: boolean;
}

export function verifyRequestAuth(req: Request, _context?: Context): AuthResult {
  const botToken = getApiBotToken();
  const appPin = getAppPin();

  // 1) Bearer Token (Bot Discord ou integracoes server-to-server)
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (botToken && safeEqual(token, botToken)) {
      return { ok: true, mode: "bot", actor: "discord", authRequired: Boolean(appPin) };
    }
    return { ok: false, mode: "none", actor: "", authRequired: Boolean(appPin) };
  }

  // 2) Se APP_PIN nao esta configurado, permite acesso web direto (modo transicao)
  if (!appPin) {
    return { ok: true, mode: "open", actor: "web", authRequired: false };
  }

  // 3) Cookie de sessao HMAC
  const cookies = parseCookieHeader(req.headers.get("cookie"));
  const sessionToken = cookies[SESSION_COOKIE_NAME];
  if (verifySessionToken(sessionToken)) {
    return { ok: true, mode: "web", actor: "web", authRequired: true };
  }

  return { ok: false, mode: "none", actor: "", authRequired: true };
}
