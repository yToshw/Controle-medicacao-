import {
  BULAS,
  calculateDoseForWeight,
  checkClinicalAlerts,
  ESTRATEGIAS,
  findBulaForMed,
  FORMULAS,
} from "../clinical-data.js";
import { daysUntil, escapeHtml, formatDateBr, formatMl, getStatus } from "../utils.js";

function getLiveStockSummary(meds, matchList) {
  const found = (meds || []).filter((m) => {
    const lower = m.name.toLowerCase();
    return matchList.some((k) => lower.includes(k));
  });
  if (found.length === 0) return null;
  const total = found.reduce((s, m) => s + m.current, 0);
  const maxCap = found.reduce((s, m) => s + m.capacity, 0);
  return { total, st: getStatus(total, maxCap), firstId: found[0].id };
}

export function renderBulasView(state) {
  const tbody = document.getElementById("bulaTableBody");
  const detailList = document.getElementById("bulaDetailList");
  const thCalc = document.getElementById("thCalcCol");
  const animalSelect = document.getElementById("calcAnimalSelect");
  const pregWarn = document.getElementById("calcPregnantWarn");
  if (!tbody || !detailList) return;

  if (animalSelect) {
    const current = animalSelect.value;
    const opts = [`<option value="">— Informar peso manual —</option>`];
    for (const a of state.animals || []) {
      opts.push(`<option value="ani:${escapeHtml(a.id)}">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` (${escapeHtml(a.name)})` : ""} — ${a.lastWeightKg || 0} kg${a.isPregnant ? " [PRENHE]" : ""}</option>`);
    }
    for (const l of state.lots || []) {
      if (l.avgWeightKg > 0) {
        opts.push(`<option value="lot:${escapeHtml(l.id)}">Lote ${escapeHtml(l.name)} — médio ${l.avgWeightKg} kg</option>`);
      }
    }
    animalSelect.innerHTML = opts.join("");
    animalSelect.value = current;
  }

  let selectedAnimal = null;
  if (state.calcTarget && state.calcTarget.startsWith("ani:")) {
    selectedAnimal = (state.animals || []).find((a) => a.id === state.calcTarget.slice(4)) || null;
  }
  if (pregWarn) {
    pregWarn.style.display = selectedAnimal?.isPregnant ? "block" : "none";
  }

  const w = Number(state.calcWeightVal) || 0;
  const showCalc = w > 0;
  if (thCalc) thCalc.style.display = showCalc ? "" : "none";
  const q = (state.bulaSearch || "").toLowerCase();

  const filtered = BULAS.filter((b) => {
    if (!q) return true;
    return `${b.name} ${b.category} ${b.ativo} ${b.brilha} ${b.carencia} ${b.alerta}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${showCalc ? 5 : 4}" style="text-align:center;color:var(--text-muted);">Nenhuma bula encontrada.</td></tr>`;
    detailList.innerHTML = "";
    return;
  }

  tbody.innerHTML = filtered
    .map((b) => {
      let calcCell = "";
      if (showCalc) {
        const c = calculateDoseForWeight(b, w);
        const sites = c.injectionSites > 1 ? ` (${c.injectionSites} pts)` : "";
        calcCell = `<td><span class="calc-result">${escapeHtml(c.label)}${sites}</span></td>`;
      }
      const blocked = selectedAnimal?.isPregnant && b.pregnantBlocked;
      return `
        <tr>
          <td><strong>${escapeHtml(b.name)}</strong>${blocked ? ` <span class="badge low">EVITAR PRENHE</span>` : ""}</td>
          <td>${escapeHtml(b.dose)}</td>
          ${calcCell}
          <td>${escapeHtml(b.via)}</td>
          <td>${escapeHtml(b.freq)}</td>
        </tr>
      `;
    })
    .join("");

  detailList.innerHTML = filtered
    .map((b) => {
      const stock = getLiveStockSummary(state.meds, b.match);
      const stockBadge = stock ? `<span class="badge ${stock.st}">${formatMl(stock.total)}</span>` : "";
      return `
        <div class="acc-card">
          <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
            <span class="acc-title-wrap">
              <span class="acc-title">${escapeHtml(b.name)}</span>
              <span class="acc-sub">${escapeHtml(b.category)} · ${escapeHtml(b.ativo)}</span>
            </span>
            <span class="acc-right">${stockBadge}<span class="acc-chevron">&#9662;</span></span>
          </button>
          <div class="acc-body">
            <p><strong>Dose:</strong> ${escapeHtml(b.dose)} · <strong>Via:</strong> ${escapeHtml(b.via)} · <strong>Frequência:</strong> ${escapeHtml(b.freq)}</p>
            <p><strong>Onde brilha:</strong> ${escapeHtml(b.brilha)}</p>
            <p><strong>Carência:</strong> ${escapeHtml(b.carencia)}</p>
            ${b.alerta ? `<div class="alert-inline"><strong>Atenção:</strong> ${escapeHtml(b.alerta)}</div>` : ""}
          </div>
        </div>
      `;
    })
    .join("");
}

export function renderFormulasView(state, actions) {
  const customEl = document.getElementById("customFormulaList");
  const listEl = document.getElementById("formulaList");
  if (!listEl) return;
  const q = (state.formulaSearch || "").toLowerCase();

  // 1. Fórmulas Personalizadas salvas pelo usuário
  if (customEl) {
    const customList = (state.customFormulas || []).filter((cf) => {
      if (!q) return true;
      const hay = `${cf.name} ${cf.disease || ""} ${cf.note || ""} ${(cf.items || []).map((i) => i.medicationName).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    if (customList.length === 0) {
      customEl.innerHTML = (state.customFormulas || []).length === 0
        ? `<div class="empty-state" style="padding:16px;">Nenhuma fórmula personalizada criada ainda. Clique em <strong>+ Fórmula Personalizada</strong> para montar seu combo e descontar tudo do estoque de uma vez.</div>`
        : `<div class="empty-state" style="padding:16px;">Nenhuma fórmula personalizada encontrada para essa busca.</div>`;
    } else {
      customEl.innerHTML = customList
        .map((cf) => {
          const medNames = (cf.items || []).map((i) => i.medicationName).filter(Boolean);
          const alerts = checkClinicalAlerts(medNames);
          const itemsHtml = (cf.items || [])
            .map((it) => {
              const med = (state.meds || []).find((m) => m.id === it.medicationId)
                || (state.meds || []).find((m) => m.name.toLowerCase() === (it.medicationName || "").toLowerCase());
              const st = med ? getStatus(med.current, med.capacity, med.minStockMl) : "warn";
              const pill = med
                ? `<span class="stock-inline pct-${st}">Estoque: ${formatMl(med.current)}</span>`
                : `<span class="stock-inline pct-low">Fora do estoque</span>`;
              return `<li><strong>${escapeHtml(med?.name || it.medicationName)}</strong>: ${formatMl(it.doseMl)} ${pill}</li>`;
            })
            .join("");

          const alertsHtml = alerts
            .map((a) => `<div class="alert-inline"><strong>${escapeHtml(a.title)}:</strong> ${escapeHtml(a.message)}</div>`)
            .join("");

          return `
            <div class="acc-card open">
              <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
                <span class="acc-title-wrap">
                  <span class="acc-title">${escapeHtml(cf.name)}</span>
                  <span class="acc-sub">${escapeHtml(cf.disease || "Fórmula personalizada")}${cf.note ? ` · ${escapeHtml(cf.note)}` : ""}</span>
                </span>
                <span class="acc-right">
                  <span class="badge info">${(cf.items || []).length} remédio(s)</span>
                  <span class="acc-chevron">&#9662;</span>
                </span>
              </button>
              <div class="acc-body">
                <div class="combo-block" style="margin-top:0;">
                  <div class="combo-block-title">
                    <span>Composição do Combo</span>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      <button type="button" class="btn-sm btn-primary" data-apply-custom="${escapeHtml(cf.id)}">Aplicar e Descontar</button>
                      <button type="button" class="btn-sm" data-edit-custom="${escapeHtml(cf.id)}">Editar</button>
                      <button type="button" class="btn-sm btn-danger" data-del-custom="${escapeHtml(cf.id)}">Excluir</button>
                    </div>
                  </div>
                  <ul>${itemsHtml}</ul>
                  ${alertsHtml}
                </div>
              </div>
            </div>
          `;
        })
        .join("");

      customEl.querySelectorAll("button[data-apply-custom]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cf = (state.customFormulas || []).find((x) => x.id === btn.dataset.applyCustom);
          if (!cf) return;
          const items = (cf.items || []).map((it) => {
            const med = (state.meds || []).find((m) => m.id === it.medicationId)
              || (state.meds || []).find((m) => m.name.toLowerCase() === (it.medicationName || "").toLowerCase());
            return {
              medicationId: med?.id || it.medicationId || state.meds?.[0]?.id || "",
              doseMl: Number(it.doseMl) || 10,
            };
          });
          actions.openApplyModal(items, { disease: cf.disease || cf.name, note: cf.note || "" });
        });
      });

      customEl.querySelectorAll("button[data-edit-custom]").forEach((btn) => {
        btn.addEventListener("click", () => actions.openCustomFormulaModal(btn.dataset.editCustom));
      });

      customEl.querySelectorAll("button[data-del-custom]").forEach((btn) => {
        btn.addEventListener("click", () => actions.deleteCustomFormula(btn.dataset.delCustom));
      });
    }
  }

  // 2. Fórmulas / Protocolos padrão
  const filtered = FORMULAS.filter((f) => {
    if (!q) return true;
    const combosText = f.combos.map((c) => `${c.name} ${c.alert || ""} ${c.items.map((i) => `${i.label} ${i.text}`).join(" ")}`).join(" ");
    return `${f.title} ${f.subtitle} ${combosText}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhuma fórmula padrão encontrada para essa busca.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((f, idx) => `
      <div class="acc-card${q || idx === 0 ? " open" : ""}">
        <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
          <span class="acc-title-wrap">
            <span class="acc-title">${escapeHtml(f.title)}</span>
            <span class="acc-sub">${escapeHtml(f.subtitle)}</span>
          </span>
          <span class="acc-right">
            <span class="badge">${f.combos.length} ${f.combos.length > 1 ? "opções" : "combo"}</span>
            <span class="acc-chevron">&#9662;</span>
          </span>
        </button>
        <div class="acc-body">
          ${f.combos
            .map((c, cIdx) => `
              <div class="combo-block">
                <div class="combo-block-title">
                  <span>${escapeHtml(c.name)}</span>
                  <button type="button" class="btn-sm btn-primary" data-apply-combo="${escapeHtml(f.id)}:${cIdx}">Aplicar Combo</button>
                </div>
                <ul>
                  ${c.items
                    .map((item) => {
                      const st = getLiveStockSummary(state.meds, item.medMatch);
                      const pill = st ? `<span class="stock-inline pct-${st.st}">Estoque: ${formatMl(st.total)}</span>` : "";
                      return `<li><strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)} ${pill}</li>`;
                    })
                    .join("")}
                </ul>
                ${c.alert ? `<div class="alert-inline"><strong>Importante:</strong> ${escapeHtml(c.alert)}</div>` : ""}
              </div>
            `)
            .join("")}
        </div>
      </div>
    `)
    .join("");

  listEl.querySelectorAll("button[data-apply-combo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [fid, cIdx] = btn.dataset.applyCombo.split(":");
      const proto = FORMULAS.find((x) => x.id === fid);
      const combo = proto?.combos?.[Number(cIdx)];
      if (!combo) return;
      const items = [];
      for (const it of combo.items) {
        const st = getLiveStockSummary(state.meds, it.medMatch);
        if (st?.firstId) {
          const med = state.meds.find((m) => m.id === st.firstId);
          const bula = med ? findBulaForMed(med.bulaKey || med.name) : null;
          items.push({
            medicationId: st.firstId,
            doseMl: bula?.ratePerKg ? Math.round(200 * bula.ratePerKg * 10) / 10 : 10,
          });
        }
      }
      actions.openApplyModal(items, { disease: proto.title.replace(/^\d+\.\s*/, "") });
    });
  });
}

export function renderAlertsView(state) {
  const el = document.getElementById("estrategiaList");
  if (!el) return;

  const lowMeds = (state.meds || []).filter((m) => getStatus(m.current, m.capacity, m.minStockMl) === "low");
  const expiring = (state.meds || []).filter((m) => {
    const d = daysUntil(m.expiresAt);
    return d !== null && d <= 30;
  });

  const lowHtml = lowMeds.length
    ? `<ul>${lowMeds.map((m) => `<li><strong>${escapeHtml(m.name)}</strong>: ${formatMl(m.current)} de ${formatMl(m.capacity)}</li>`).join("")}</ul>`
    : `<p>Nenhum frasco no vermelho no momento.</p>`;

  const expHtml = expiring.length
    ? `<ul>${expiring.map((m) => {
        const d = daysUntil(m.expiresAt);
        return `<li><strong>${escapeHtml(m.name)}</strong> (Lote ${escapeHtml(m.lotNumber || "-")}): <strong>${d <= 0 ? "VENCIDO" : `vence em ${d}d`}</strong> (${formatDateBr(m.expiresAt)})</li>`;
      }).join("")}</ul>`
    : `<p>Nenhum frasco vencido ou vencendo nos próximos 30 dias.</p>`;

  const liveLowCard = `
    <div class="acc-card open">
      <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
        <span class="acc-title-wrap">
          <span class="acc-title">Frascos no vermelho (&le; 20% ou abaixo do mínimo)</span>
          <span class="acc-sub">Atualizado automaticamente com o estoque</span>
        </span>
        <span class="acc-right"><span class="badge ${lowMeds.length ? "low" : "ok"}">${lowMeds.length} itens</span><span class="acc-chevron">&#9662;</span></span>
      </button>
      <div class="acc-body">${lowHtml}</div>
    </div>
  `;

  const liveExpCard = `
    <div class="acc-card open">
      <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
        <span class="acc-title-wrap">
          <span class="acc-title">Validades próximas (&le; 30 dias)</span>
          <span class="acc-sub">Evita perda e uso de frasco vencido</span>
        </span>
        <span class="acc-right"><span class="badge ${expiring.length ? "warn" : "ok"}">${expiring.length} itens</span><span class="acc-chevron">&#9662;</span></span>
      </button>
      <div class="acc-body">${expHtml}</div>
    </div>
  `;

  const staticCards = ESTRATEGIAS.map((s) => `
    <div class="acc-card open">
      <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
        <span class="acc-title-wrap"><span class="acc-title">${escapeHtml(s.title)}</span></span>
        <span class="acc-right">${s.badge ? `<span class="badge ${s.badgeType}">${escapeHtml(s.badge)}</span>` : ""}<span class="acc-chevron">&#9662;</span></span>
      </button>
      <div class="acc-body">${s.html}</div>
    </div>
  `).join("");

  el.innerHTML = liveLowCard + liveExpCard + staticCards;
}
