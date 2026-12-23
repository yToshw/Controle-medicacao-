import { escapeHtml, formatBrl, formatDateBr, formatDateTimeBr, formatMl } from "../utils.js";

export function renderProtocolsView(state, actions) {
  const wdEl = document.getElementById("withdrawalsList");
  const trEl = document.getElementById("treatmentsList");
  if (!wdEl || !trEl) return;

  const withdrawals = state.withdrawals || [];
  if (withdrawals.length === 0) {
    wdEl.innerHTML = `<div class="notice-bar clean">Nenhum animal em carência ativa de abate ou leite no momento.</div>`;
  } else {
    wdEl.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Animal / Brinco</th>
              <th>Lote</th>
              <th>Motivo</th>
              <th>Carência Abate</th>
              <th>Carência Leite</th>
            </tr>
          </thead>
          <tbody>
            ${withdrawals
              .map((w) => `
                <tr>
                  <td><strong>${escapeHtml(w.animalLabel)}</strong></td>
                  <td>${escapeHtml(w.lotName)}</td>
                  <td>${escapeHtml(w.disease)}</td>
                  <td>${w.slaughterWithdrawalUntil ? `<span class="badge low">${formatDateBr(w.slaughterWithdrawalUntil)} (${w.slaughterDaysLeft}d)</span>` : `<span class="badge ok">Liberado</span>`}</td>
                  <td>${w.milkWithdrawalUntil ? `<span class="badge warn">${formatDateBr(w.milkWithdrawalUntil)} (${w.milkDaysLeft}d)</span>` : `<span class="badge ok">Liberado</span>`}</td>
                </tr>
              `)
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  const treatments = state.treatments || [];
  if (treatments.length === 0) {
    trEl.innerHTML = `<div class="empty-state">Nenhum tratamento registrado ainda. Use o botão <strong>Aplicar</strong> na aba Medicações.</div>`;
    return;
  }

  trEl.innerHTML = `<div class="card-list">${treatments
    .map((t) => {
      const pending = (t.doses || []).filter((d) => d.status === "pending");
      const statusBadge =
        t.status === "active"
          ? `<span class="badge warn">EM ANDAMENTO (${pending.length} dose(s) pendente(s))</span>`
          : t.status === "completed"
            ? `<span class="badge ok">CONCLUÍDO</span>`
            : `<span class="badge">CANCELADO</span>`;

      const dosesHtml = (t.doses || [])
        .map((d) => `
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.82rem;">
            <span>
              <strong>${escapeHtml(d.medicationName)}</strong> · ${formatMl(d.doseMl)} ${d.via ? `(${escapeHtml(d.via)})` : ""} ·
              Prevista: ${formatDateTimeBr(d.scheduledFor)}
            </span>
            <span>
              ${d.status === "done"
                ? `<span class="badge ok">Aplicada</span>`
                : `<button class="btn-sm btn-ok" data-complete-dose="${escapeHtml(d.id)}">Dar dose agora</button>`}
            </span>
          </div>
        `)
        .join("");

      return `
        <div class="data-card ${t.status === "active" ? "is-warn" : "is-ok"}">
          <div class="med-top">
            <div class="med-name-wrap">
              <span class="med-name">${escapeHtml(t.disease)}</span>
              ${statusBadge}
            </div>
            <div class="med-readout" style="display:flex;align-items:center;gap:6px;">
              ${pending.length > 0 ? `<button type="button" class="btn-sm btn-danger" data-clear-pending="${escapeHtml(t.id)}">Cancelar pendentes</button>` : ""}
              <strong>${t.totalCostBrl > 0 ? formatBrl(t.totalCostBrl) : "-"}</strong>
            </div>
          </div>
          <div class="med-meta-row">
            <span>Animal: <strong>${escapeHtml(t.animalLabel)}</strong></span>
            <span>Lote: <strong>${escapeHtml(t.lotName)}</strong></span>
            <span>Início: ${formatDateTimeBr(t.startedAt)}</span>
            ${t.slaughterWithdrawalUntil ? `<span>Abate livre: <strong>${formatDateBr(t.slaughterWithdrawalUntil)}</strong></span>` : ""}
            <span style="margin-left:auto;display:inline-flex;align-items:center;gap:4px;">
              <select class="btn-sm" data-link-treatment="${escapeHtml(t.id)}" style="padding:2px 6px;font-size:0.75rem;border:1px solid var(--border);border-radius:4px;">
                <option value="">${t.animalId ? "Trocar animal..." : "Vincular animal..."}</option>
                ${(state.animals || [])
                  .map((a) => `<option value="${escapeHtml(a.id)}" ${t.animalId === a.id ? "selected" : ""}>${escapeHtml(a.tagCode)}${a.name ? ` (${escapeHtml(a.name)})` : ""}</option>`)
                  .join("")}
              </select>
            </span>
          </div>
          <div>${dosesHtml}</div>
        </div>
      `;
    })
    .join("")}</div>`;

  trEl.querySelectorAll("button[data-complete-dose]").forEach((btn) => {
    btn.addEventListener("click", () => actions.completeDose(btn.dataset.completeDose));
  });
  trEl.querySelectorAll("select[data-link-treatment]").forEach((sel) => {
    sel.addEventListener("change", () => {
      if (sel.value) actions.linkTreatmentAnimal(sel.dataset.linkTreatment, sel.value);
    });
  });
  trEl.querySelectorAll("button[data-clear-pending]").forEach((btn) => {
    btn.addEventListener("click", () => actions.clearPendingDoses(btn.dataset.clearPending));
  });
}
