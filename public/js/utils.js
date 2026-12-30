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

export function getHudBarCapacity(current) {
  const cur = Math.max(0, Number(current) || 0);
  if (cur <= 50) return 50;
  return 70 + Math.floor((cur - 50) / 20) * 20;
}

export function getStatus(current, _capacity, minStockMl) {
  const cur = Math.max(0, Number(current) || 0);
  const hudCap = getHudBarCapacity(cur);
  const pct = hudCap > 0 ? (cur / hudCap) * 100 : 0;
  if ((minStockMl && cur <= minStockMl) || pct <= 20) return "low";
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

export function birthDateFromAgeMonths(ageMonths, refDateIso = todayIso()) {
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

export function ageMonthsFromBirthDate(birthDate, refDateIso = todayIso()) {
  if (!birthDate) return null;
  const bStr = String(birthDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bStr)) return null;
  const [by, bm, bd] = bStr.split("-").map(Number);
  const [ry, rm, rd] = refDateIso.slice(0, 10).split("-").map(Number);
  let months = (ry - by) * 12 + (rm - bm);
  if (rd < bd) {
    const daysInRefMonth = new Date(Date.UTC(ry, rm, 0)).getUTCDate();
    if (!(rd === daysInRefMonth && bd > rd)) {
      months -= 1;
    }
  }
  return Math.max(0, months);
}

export function formatAgeMonths(months) {
  if (months === null || months === undefined) return "-";
  const m = Math.max(0, Math.floor(Number(months) || 0));
  if (m === 0) return "0 meses";
  if (m === 1) return "1 mês";
  if (m < 12) return `${m} meses`;
  const years = Math.floor(m / 12);
  const rem = m % 12;
  const yLabel = `${years} ${years === 1 ? "ano" : "anos"}`;
  if (rem === 0) return yLabel;
  const mLabel = `${rem} ${rem === 1 ? "mês" : "meses"}`;
  return `${yLabel} e ${mLabel}`;
}

export function formatAgeFromBirthDate(birthDate, refDateIso = todayIso()) {
  return formatAgeMonths(ageMonthsFromBirthDate(birthDate, refDateIso));
}

export function normalizeTabOrder(savedOrder, defaultOrder) {
  const defaults = Array.isArray(defaultOrder) ? [...defaultOrder] : [];
  if (!Array.isArray(savedOrder) || savedOrder.length === 0) return defaults;
  const allowed = new Set(defaults);
  const seen = new Set();
  const result = [];
  for (const key of savedOrder) {
    if (typeof key === "string" && allowed.has(key) && !seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  for (const key of defaults) {
    if (!seen.has(key)) result.push(key);
  }
  return result;
}

export function moveTabInOrder(order, fromTab, toTab, placeAfter = false) {
  const list = [...order];
  const fromIdx = list.indexOf(fromTab);
  const targetIdx = list.indexOf(toTab);
  if (fromIdx < 0 || targetIdx < 0 || fromTab === toTab) return list;
  const [moved] = list.splice(fromIdx, 1);
  let insertIdx = list.indexOf(toTab);
  if (placeAfter) insertIdx += 1;
  list.splice(insertIdx, 0, moved);
  return list;
}
