import { escapeHtml, formatBrl, formatDateBr } from "../utils.js";

const TYPE_LABELS = {
  vaccine: "Vacina",
  deworming: "Vermífugo",
  ectoparasite: "Carrapato / Mosca",
  other: "Outro",
};

export function renderSanitaryView(state, actions) {
  const el = document.getElementById("sanitaryList");
  if (!el) return;

  const events = state.sanitaryEvents || [];
  if (events.length === 0) {
    el.innerHTML = `<div class="empty-state">Nenhum evento sanitário agendado. Cadastre vacinas (Clostridioses, Raiva, Aftosa, Brucelose) ou vermifugações.</div>`;
    return;
  }

  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Evento</th>
            <th>Tipo</th>
            <th>Lote</th>
            <th>Previsão</th>
            <th>Status</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          ${events
            .map((e) => {
              const badge =
                e.status === "done"
                  ? `<span class="badge ok">EM DIA</span>`
                  : e.status === "overdue"
                    ? `<span class="badge low">ATRASADO</span>`
                    : `<span class="badge warn">PENDENTE</span>`;
              return `
                <tr>
                  <td><strong>${escapeHtml(e.title)}</strong>${e.recurrenceDays ? `<br><span style="font-size:0.74rem;color:var(--text-light);">Repete a cada ${e.recurrenceDays}d</span>` : ""}</td>
                  <td>${escapeHtml(TYPE_LABELS[e.eventType] || e.eventType)}</td>
                  <td>${escapeHtml(e.lotName || "Todo o rebanho")}</td>
                  <td>${formatDateBr(e.dueDate)}${e.costBrl > 0 ? `<br><span style="font-size:0.74rem;color:var(--text-light);">${formatBrl(e.costBrl)}</span>` : ""}</td>
                  <td>${badge}</td>
                  <td style="white-space:nowrap;">
                    ${e.status !== "done" ? `<button class="btn-sm btn-ok" data-sact="done" data-id="${escapeHtml(e.id)}">Concluir</button>` : ""}
                    <button class="btn-sm btn-danger" data-sact="del" data-id="${escapeHtml(e.id)}">Excluir</button>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  el.querySelectorAll("button[data-sact]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sact === "done") actions.completeSanitary(btn.dataset.id);
      else actions.deleteSanitary(btn.dataset.id);
    });
  });
}
