import { randomUUID } from "node:crypto";

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      ...(extraHeaders || {}),
    },
  });
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response("\uFEFF" + csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function parseJsonBody<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 12)}`;
}

export function getHudBarCapacity(current: number): number {
  const cur = Math.max(0, Number(current) || 0);
  if (cur <= 50) return 50;
  return 70 + Math.floor((cur - 50) / 20) * 20;
}

export function autoScaleCapacity(current: number, capacity: number): number {
  const safeCap = Math.max(1, Number(capacity) || 100);
  if (current <= safeCap) return safeCap;
  return Math.ceil(current / 100) * 100;
}

export function round2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function round4(val: number): number {
  return Math.round((Number(val) || 0) * 10000) / 10000;
}

export function todayIsoDate(): string {
  // Data local America/Sao_Paulo (UTC-3 sem horario de verao)
  const br = new Date(Date.now() - 3 * 3600 * 1000);
  return br.toISOString().slice(0, 10);
}

export function addDaysIsoDate(baseDate: string | Date, days: number): string {
  const d = typeof baseDate === "string" ? new Date(`${baseDate.slice(0, 10)}T12:00:00Z`) : new Date(baseDate.getTime());
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(days)));
  return d.toISOString().slice(0, 10);
}

export function toDateOnly(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val).trim();
  if (!s) return null;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

export function birthDateFromAgeMonths(ageMonths: number, refDateIso = todayIsoDate()): string {
  const safeMonths = Math.max(0, Math.round(Number(ageMonths) || 0));
  const [y, m, d] = refDateIso.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) - safeMonths;
  const targetYear = Math.floor(total / 12);
  const targetMonthZero = ((total % 12) + 12) % 12;
  const daysInMonth = new Date(Date.UTC(targetYear, targetMonthZero + 1, 0)).getUTCDate();
  const targetDay = Math.min(d, daysInMonth);
  const mm = String(targetMonthZero + 1).padStart(2, "0");
  const dd = String(targetDay).padStart(2, "0");
  return `${targetYear}-${mm}-${dd}`;
}

export function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(";") || s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
