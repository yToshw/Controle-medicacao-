import { escapeHtml, formatBrl, formatDateTimeBr, formatMl, sourceLabel } from "../utils.js";

export function renderHistoryView(state, actions) {
  const tbody = document.getElementById("historyTableBody");
  if (!tbody) return;

  const list = state.movements || [];
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Nenhuma movimentação registrada ainda.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((m) => {
      const isIn = m.deltaMl > 0;
      const typeBadge = isIn
        ? `<span class="badge ok">ENTRADA</span>`
        : m.type === "DISCARD"
          ? `<span class="badge warn">DESCARTE</span>`
          : `<span class="badge low">SAÍDA</span>`;
      const srcBadge = m.source.startsWith("discord")
        ? `<span class="badge info">${escapeHtml(sourceLabel(m.source))}</span>`
        : `<span class="badge">${escapeHtml(sourceLabel(m.source))}</span>`;
      const target = [m.animalLabel, m.lotName, m.paddockName].filter(Boolean).join(" · ") || "-";

      return `
        <tr class="${m.reverted ? "reverted-row" : ""}">
          <td>${formatDateTimeBr(m.occurredAt)}</td>
          <td>${typeBadge}</td>
          <td><strong>${escapeHtml(m.medicationName)}</strong><br><span style="font-size:0.76rem;color:var(--text-light);">${escapeHtml(m.diseaseReason || m.note || "")}</span></td>
          <td style="font-variant-numeric:tabular-nums;"><strong>${isIn ? "+" : ""}${formatMl(m.deltaMl)}</strong><br><span style="font-size:0.74rem;color:var(--text-light);">Saldo: ${formatMl(m.balanceAfterMl)}</span></td>
          <td>${m.totalCostBrl > 0 ? formatBrl(m.totalCostBrl) : "-"}</td>
          <td>${escapeHtml(target)}<br>${srcBadge}</td>
          <td>${m.reverted
            ? `<span class="badge">Desfeito</span>`
            : m.pendingSync
              ? `<span class="badge warn">Na fila (offline)</span>`
              : `<button class="btn-sm btn-danger" data-undo-mov="${escapeHtml(m.id)}">Desfazer</button>`}</td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("button[data-undo-mov]").forEach((btn) => {
    btn.addEventListener("click", () => actions.undoMovement(btn.dataset.undoMov));
  });
}
