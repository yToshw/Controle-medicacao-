import { calculateDoseForWeight, findBulaForMed } from "../clinical-data.js";
import {
  daysUntil,
  escapeHtml,
  formatBrl,
  formatDateBr,
  formatMl,
  getHudBarCapacity,
  getStatus,
} from "../utils.js";

function estimateDoses400Kg(med, bula) {
  if (!bula || !bula.ratePerKg || !(med.current > 0)) return null;
  const calc = calculateDoseForWeight(bula, 400);
  if (!calc?.recommendedMl || calc.recommendedMl <= 0) return null;
  const doses = Math.floor(med.current / calc.recommendedMl);
  return { doses, mlPerDose: calc.recommendedMl };
}

export function renderMedicationsView(state, actions) {
  const container = document.getElementById("tab-estoque");
  if (!container) return;

  const meds = state.meds || [];
  const totalMl = meds.reduce((sum, m) => sum + (Number(m.current) || 0), 0);
  const lowCount = meds.filter((m) => getStatus(m.current, m.capacity, m.minStockMl) === "low").length;
  const invValue = meds.reduce((sum, m) => sum + Math.max(0, m.current) * Math.max(0, m.costPerMl || 0), 0);
  const expiringCount = meds.filter((m) => {
    const d = daysUntil(m.expiresAt);
    return d !== null && d <= 30;
  }).length;

  const statTotal = document.getElementById("statTotal");
  const statMl = document.getElementById("statMl");
  const statLow = document.getElementById("statLow");
  const statVal = document.getElementById("statValue");
  if (statTotal) statTotal.textContent = String(meds.length);
  if (statMl) statMl.textContent = formatMl(totalMl);
  if (statLow) statLow.textContent = String(lowCount);
  if (statVal) statVal.textContent = invValue > 0 ? formatBrl(invValue) : `${expiringCount} venc.`;

  const q = (state.searchQuery || "").toLowerCase();
  const filter = state.currentFilter || "all";
  const sortMode = state.medSort || "default";

  let filtered = meds.filter((m) => {
    const hay = `${m.name} ${m.note || ""} ${m.lotNumber || ""}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    const st = getStatus(m.current, m.capacity, m.minStockMl);
    if (filter === "low") return st === "low";
    if (filter === "exp") {
      const d = daysUntil(m.expiresAt);
      return d !== null && d <= 30;
    }
    if (filter === "ok") return st === "ok" || st === "warn";
    return true;
  });

  if (sortMode === "pct_asc") {
    filtered = [...filtered].sort((a, b) => {
      const pa = a.current / getHudBarCapacity(a.current);
      const pb = b.current / getHudBarCapacity(b.current);
      if (pa !== pb) return pa - pb;
      return a.current - b.current;
    });
  } else if (sortMode === "exp_asc") {
    filtered = [...filtered].sort((a, b) => {
      const da = daysUntil(a.expiresAt);
      const db = daysUntil(b.expiresAt);
      if (da === null && db === null) return a.name.localeCompare(b.name);
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  } else if (sortMode === "name_asc") {
    filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }

  const listEl = document.getElementById("medList");
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhuma medicação encontrada para este filtro.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((med) => {
      const hudCap = getHudBarCapacity(med.current);
      const pct = hudCap > 0 ? Math.min(100, Math.round((med.current / hudCap) * 100)) : 0;
      const status = getStatus(med.current, hudCap, med.minStockMl);
      const halfMl = hudCap / 2;
      const minPct =
        med.minStockMl > 0 && med.minStockMl < hudCap
          ? Math.min(98, Math.max(2, (med.minStockMl / hudCap) * 100))
          : null;
      const bula = findBulaForMed(med.bulaKey || med.name);
      const est = estimateDoses400Kg(med, bula);

      const metaParts = [];
      if (med.capacity > 0 && med.capacity !== hudCap) {
        metaParts.push(`Frasco: <strong>${formatMl(med.capacity)}</strong>`);
      }
      if (med.lotNumber) metaParts.push(`Lote: <strong>${escapeHtml(med.lotNumber)}</strong>`);
      if (med.expiresAt) {
        const d = daysUntil(med.expiresAt);
        const cls = d !== null && d <= 0 ? "exp-danger" : d !== null && d <= 30 ? "exp-warn" : "";
        const label =
          d !== null && d <= 0
            ? `VENCIDO (${formatDateBr(med.expiresAt)})`
            : `Val: ${formatDateBr(med.expiresAt)}`;
        metaParts.push(`<span class="${cls}">${label}</span>`);
      }
      if (med.costPerMl > 0) {
        metaParts.push(`Custo: <strong>${formatBrl(med.costPerMl)}/ml</strong>`);
      }
      if (med.minStockMl > 0) {
        metaParts.push(`Mín: ${formatMl(med.minStockMl)}`);
      }
      if (est) {
        metaParts.push(
          `<span class="dose-est-chip" title="Base: ${formatMl(est.mlPerDose)} por boi de 400 kg">~${est.doses} dose(s) 400kg</span>`
        );
      }

      return `
        <article class="med-card is-${status}">
          <div class="med-top">
            <div class="med-name-wrap">
              <span class="med-name">${escapeHtml(med.name)}</span>
              ${med.note ? `<span class="med-note">${escapeHtml(med.note)}</span>` : ""}
            </div>
            <div class="med-readout">
              <button type="button" class="med-current-btn" data-act="quick-ml" data-id="${escapeHtml(med.id)}" title="Toque para digitar o volume exato do frasco">${formatMl(med.current)}</button>
              <span class="med-capacity">/ ${formatMl(hudCap)}</span>
              <span class="med-pct pct-${status}">${pct}%</span>
            </div>
          </div>

          ${metaParts.length ? `<div class="med-meta-row">${metaParts.join(" · ")}</div>` : ""}

          <div class="bar-wrapper" title="${formatMl(med.current)} de ${formatMl(hudCap)} (escala dinâmica · frasco ${formatMl(med.capacity)})">
            <div class="bar-fill ${status}" style="width: ${pct}%"></div>
            ${minPct !== null ? `<div class="bar-min-marker" style="left: ${minPct}%" title="Alerta mínimo: ${formatMl(med.minStockMl)}"></div>` : ""}
            <div class="bar-ticks">
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
            </div>
            <div class="bar-center-label">
              <span>0 ml</span>
              <span>${formatMl(halfMl)}</span>
              <span>${formatMl(hudCap)}</span>
            </div>
          </div>

          <div class="med-controls">
            <div class="dose-buttons">
              <span class="dose-label">Rápido:</span>
              <button class="btn-sm" data-act="delta" data-id="${escapeHtml(med.id)}" data-delta="-1">-1</button>
              <button class="btn-sm" data-act="delta" data-id="${escapeHtml(med.id)}" data-delta="-5">-5</button>
              <button class="btn-sm" data-act="delta" data-id="${escapeHtml(med.id)}" data-delta="-10">-10</button>
              <button class="btn-sm" data-act="delta" data-id="${escapeHtml(med.id)}" data-delta="10">+10</button>
            </div>
            <div class="med-actions">
              <button class="btn-sm btn-primary" data-act="apply" data-id="${escapeHtml(med.id)}">Aplicar</button>
              <button class="btn-sm btn-ok" data-act="restock" data-id="${escapeHtml(med.id)}">Repor</button>
              ${bula ? `<button class="btn-sm" data-act="bula" data-id="${escapeHtml(med.id)}">Bula</button>` : ""}
              <details class="card-more">
                <summary aria-label="Mais opções">⋯</summary>
                <div class="card-more-menu">
                  <button type="button" data-act="quick-ml" data-id="${escapeHtml(med.id)}">Ajustar mL exato</button>
                  <button type="button" data-act="edit" data-id="${escapeHtml(med.id)}">Editar frasco</button>
                  <button type="button" class="btn-danger" data-act="delete" data-id="${escapeHtml(med.id)}">Excluir</button>
                </div>
              </details>
            </div>
          </div>

          ${bula ? `
            <div class="med-quick-bula" id="quick-bula-${escapeHtml(med.id)}">
              <div><strong>Dose:</strong> ${escapeHtml(bula.dose)} · <strong>Via:</strong> ${escapeHtml(bula.via)} · <strong>Freq.:</strong> ${escapeHtml(bula.freq)}</div>
              <div style="margin-top:4px;"><strong>Uso:</strong> ${escapeHtml(bula.brilha)}</div>
              <div style="margin-top:4px;"><strong>Carência:</strong> ${escapeHtml(bula.carencia)}</div>
              ${bula.alerta ? `<div class="alert-inline"><strong>Alerta:</strong> ${escapeHtml(bula.alerta)}</div>` : ""}
            </div>
          ` : ""}
        </article>
      `;
    })
    .join("");

  listEl.querySelectorAll("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const details = btn.closest("details");
      if (details) details.open = false;
      const act = btn.dataset.act;
      const id = btn.dataset.id;
      if (act === "delta") actions.adjustMl(id, Number(btn.dataset.delta));
      else if (act === "quick-ml") actions.quickSetMl(id);
      else if (act === "apply") actions.openApplyModal([{ medicationId: id, doseMl: 10 }]);
      else if (act === "restock") actions.openRestockModal(id);
      else if (act === "bula") {
        const el = document.getElementById(`quick-bula-${id}`);
        if (el) el.classList.toggle("open");
      } else if (act === "edit") actions.openEditMedModal(id);
      else if (act === "delete") actions.deleteMed(id);
    });
  });
}
