export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function parseNum(str, fallback = 0) {
  const normalized = String(str ?? "").trim().replace(",", ".");
  const val = parseFloat(normalized);
  return Number.isFinite(val) ? val : fallback;
}

export function formatMl(val) {
  const n = Number(val) || 0;
  return Number.isInteger(n) ? `${n} ml` : `${n.toFixed(1).replace(".", ",")} ml`;
}

export function formatBrl(val) {
  const n = Number(val) || 0;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDateBr(iso) {
  if (!iso) return "-";
  const s = String(iso).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  }
  return s;
}

export function formatDateTimeBr(iso) {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

export function todayIso() {
  const br = new Date(Date.now() - 3 * 3600 * 1000);
  return br.toISOString().slice(0, 10);
}

export function daysUntil(isoDate) {
  if (!isoDate) return null;
  const a = new Date(`${todayIso()}T12:00:00Z`).getTime();
  const b = new Date(`${String(isoDate).slice(0, 10)}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function getStatus(current, capacity, minStockMl) {
  const pct = capacity > 0 ? (current / capacity) * 100 : 0;
  if ((minStockMl && current <= minStockMl) || pct <= 20) return "low";
  if (pct <= 50) return "warn";
  return "ok";
}

export function autoScaleCapacity(current, capacity) {
  const cap = Math.max(1, Number(capacity) || 100);
  if (current <= cap) return cap;
  return Math.ceil(current / 100) * 100;
}

export function sourceLabel(src) {
  if (!src) return "Web";
  if (src === "discord_audio") return "Discord Áudio";
  if (src === "discord_text" || src === "discord") return "Discord Texto";
  return "Web";
}
