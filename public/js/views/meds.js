import { findBulaForMed } from "../clinical-data.js";
import { daysUntil, escapeHtml, formatBrl, formatDateBr, formatMl, getStatus } from "../utils.js";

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

  const filtered = meds.filter((m) => {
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

  const listEl = document.getElementById("medList");
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhuma medicação encontrada para este filtro.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((med) => {
      const pct = med.capacity > 0 ? Math.min(100, Math.round((med.current / med.capacity) * 100)) : 0;
      const status = getStatus(med.current, med.capacity, med.minStockMl);
      const halfMl = med.capacity / 2;
      const bula = findBulaForMed(med.bulaKey || med.name);

      const metaParts = [];
      if (med.lotNumber) metaParts.push(`Lote: <strong>${escapeHtml(med.lotNumber)}</strong>`);
      if (med.expiresAt) {
        const d = daysUntil(med.expiresAt);
        const cls = d !== null && d <= 0 ? "exp-danger" : d !== null && d <= 30 ? "exp-warn" : "";
        const label = d !== null && d <= 0 ? `VENCIDO (${formatDateBr(med.expiresAt)})` : `Val: ${formatDateBr(med.expiresAt)}`;
        metaParts.push(`<span class="${cls}">${label}</span>`);
      }
      if (med.costPerMl > 0) {
        metaParts.push(`Custo: <strong>${formatBrl(med.costPerMl)}/ml</strong>`);
      }
      if (med.minStockMl > 0) {
        metaParts.push(`Mín: ${formatMl(med.minStockMl)}`);
      }

      return `
        <article class="med-card is-${status}">
          <div class="med-top">
            <div class="med-name-wrap">
              <span class="med-name">${escapeHtml(med.name)}</span>
              ${med.note ? `<span class="med-note">${escapeHtml(med.note)}</span>` : ""}
            </div>
            <div class="med-readout">
              <span class="med-current">${formatMl(med.current)}</span>
              <span class="med-capacity">/ ${formatMl(med.capacity)}</span>
              <span class="med-pct pct-${status}">${pct}%</span>
            </div>
          </div>

          ${metaParts.length ? `<div class="med-meta-row">${metaParts.join(" · ")}</div>` : ""}

          <div class="bar-wrapper" title="${formatMl(med.current)} de ${formatMl(med.capacity)} (${pct}%)">
            <div class="bar-fill ${status}" style="width: ${pct}%"></div>
            <div class="bar-ticks">
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
              <div class="bar-tick"></div>
            </div>
            <div class="bar-center-label">
              <span>0 ml</span>
              <span>${formatMl(halfMl)}</span>
              <span>${formatMl(med.capacity)}</span>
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
              <button class="btn-sm" data-act="edit" data-id="${escapeHtml(med.id)}">Editar</button>
              <button class="btn-sm btn-danger" data-act="delete" data-id="${escapeHtml(med.id)}">Excluir</button>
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
      const act = btn.dataset.act;
      const id = btn.dataset.id;
      if (act === "delta") actions.adjustMl(id, Number(btn.dataset.delta));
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
