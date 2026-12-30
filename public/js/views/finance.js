import { escapeHtml, formatBrl, formatMl } from "../utils.js";

function renderHorizontalChart(items, labelKey, valueKey, color = "var(--primary)") {
  const valid = (items || []).filter((it) => Number(it[valueKey]) > 0).slice(0, 6);
  if (valid.length === 0) return "";
  const maxVal = Math.max(...valid.map((it) => Number(it[valueKey]) || 0), 1);
  return `
    <div class="chart-bars">
      ${valid
        .map((it) => {
          const val = Number(it[valueKey]) || 0;
          const pct = Math.max(4, Math.round((val / maxVal) * 100));
          return `
            <div class="chart-bar-row">
              <span class="chart-bar-label" title="${escapeHtml(it[labelKey])}">${escapeHtml(it[labelKey])}</span>
              <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${pct}%;background:${color};"></div></div>
              <span class="chart-bar-val">${formatBrl(val)}</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

export function renderFinanceView(state) {
  const el = document.getElementById("financeContent");
  if (!el) return;

  const rep = state.finance;
  if (!rep) {
    el.innerHTML = `<div class="empty-state">Carregando relatório financeiro...</div>`;
    return;
  }

  const s = rep.summary || {};
  const byDiseaseRows = (rep.byDisease || [])
    .map((d) => `<tr><td><strong>${escapeHtml(d.disease)}</strong></td><td>${d.applications}</td><td>${formatMl(d.mlTotal)}</td><td>${formatBrl(d.costBrl)}</td></tr>`)
    .join("");
  const byCatRows = (rep.byCategory || [])
    .map((c) => `<tr><td><strong>${escapeHtml(c.category)}</strong></td><td>${c.applications}</td><td>${formatMl(c.mlTotal)}</td><td>${formatBrl(c.costBrl)}</td></tr>`)
    .join("");
  const shopRows = (rep.shoppingList || [])
    .map((item) => `<tr><td><strong>${escapeHtml(item.name)}</strong></td><td>${formatMl(item.currentMl)} / ${formatMl(item.capacityMl)}</td><td><span class="badge low">${escapeHtml(item.reason)}</span></td><td>${formatMl(item.suggestedBuyMl)}</td><td>${item.estimatedCostBrl > 0 ? formatBrl(item.estimatedCostBrl) : "-"}</td></tr>`)
    .join("");

  el.innerHTML = `
    <div class="summary-grid">
      <div class="summary-card">
        <div class="label">Capital em Estoque</div>
        <div class="value">${formatBrl(s.inventoryValueBrl)}</div>
      </div>
      <div class="summary-card warn">
        <div class="label">Aplicado no mês</div>
        <div class="value">${formatBrl(s.monthlySpendApplied)}</div>
      </div>
      <div class="summary-card">
        <div class="label">Compras no mês</div>
        <div class="value">${formatBrl(s.monthlySpendPurchases)}</div>
      </div>
      <div class="summary-card alert">
        <div class="label">Itens p/ Repor</div>
        <div class="value">${s.shoppingCount || 0}</div>
      </div>
    </div>

    <div class="grid-2">
      <div>
        <div class="section-heading">Gasto por Doença (${escapeHtml(rep.month)})</div>
        ${renderHorizontalChart(rep.byDisease, "disease", "costBrl", "var(--primary)")}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Doença / Motivo</th><th>Aplic.</th><th>Volume</th><th>Custo</th></tr></thead>
            <tbody>${byDiseaseRows || `<tr><td colspan="4" style="color:var(--text-muted);text-align:center;">Sem aplicações com custo neste mês.</td></tr>`}</tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="section-heading">Gasto por Categoria (${escapeHtml(rep.month)})</div>
        ${renderHorizontalChart(rep.byCategory, "category", "costBrl", "var(--info)")}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Categoria</th><th>Aplic.</th><th>Volume</th><th>Custo</th></tr></thead>
            <tbody>${byCatRows || `<tr><td colspan="4" style="color:var(--text-muted);text-align:center;">Sem dados neste mês.</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="section-heading">Lista Inteligente de Reposição</div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Medicação</th><th>Atual / Escala</th><th>Motivo</th><th>Sugestão</th><th>Custo Est.</th></tr></thead>
        <tbody>${shopRows || `<tr><td colspan="5" style="color:var(--ok);text-align:center;">Nenhum item pendente de reposição!</td></tr>`}</tbody>
      </table>
    </div>

    <div class="section-heading">
      <span>Resumo Pronto para WhatsApp</span>
      <button type="button" class="btn-sm btn-primary" id="btnCopyWhatsapp">Copiar Texto</button>
    </div>
    <textarea class="whatsapp-box" id="whatsappTextBox" readonly>${escapeHtml(rep.whatsappText || "")}</textarea>
  `;

  const btnCopy = document.getElementById("btnCopyWhatsapp");
  if (btnCopy) {
    btnCopy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(rep.whatsappText || "");
        btnCopy.textContent = "Copiado!";
        setTimeout(() => { btnCopy.textContent = "Copiar Texto"; }, 2000);
      } catch {
        const box = document.getElementById("whatsappTextBox");
        if (box) { box.select(); document.execCommand("copy"); }
      }
    });
  }
}
