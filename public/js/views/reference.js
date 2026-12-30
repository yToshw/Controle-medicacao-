import {
  BULAS,
  calculateDoseForWeight,
  calculateFormulaItemDose,
  checkClinicalAlerts,
  ESTRATEGIAS,
  findBulaForMed,
  FORMULAS,
} from "../clinical-data.js";
import { daysUntil, escapeHtml, formatDateBr, formatMl, getStatus } from "../utils.js";

function getLiveStockSummary(meds, matchList) {
  if (!matchList || matchList.length === 0) return null;
  const found = (meds || []).filter((m) => {
    const lower = m.name.toLowerCase();
    return matchList.some((k) => lower.includes(k));
  });
  if (found.length === 0) return null;
  const total = found.reduce((s, m) => s + m.current, 0);
  const maxCap = found.reduce((s, m) => s + m.capacity, 0);
  return { total, st: getStatus(total, maxCap), firstId: found[0].id };
}

function populateTargetSelect(selectEl, state) {
  if (!selectEl) return;
  const current = state.calcTarget || "";
  const opts = [`<option value="">— Informar peso manual —</option>`];
  for (const a of state.animals || []) {
    opts.push(
      `<option value="ani:${escapeHtml(a.id)}">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` (${escapeHtml(a.name)})` : ""} — ${a.lastWeightKg || 0} kg${a.isPregnant ? " [PRENHE]" : ""}</option>`
    );
  }
  for (const l of state.lots || []) {
    if (l.avgWeightKg > 0) {
      opts.push(`<option value="lot:${escapeHtml(l.id)}">Lote ${escapeHtml(l.name)} — médio ${l.avgWeightKg} kg</option>`);
    }
  }
  selectEl.innerHTML = opts.join("");
  selectEl.value = current;
}

function getSelectedTargetMeta(state) {
  const target = state.calcTarget || "";
  if (target.startsWith("ani:")) {
    const animal = (state.animals || []).find((a) => a.id === target.slice(4)) || null;
    return { animal, lot: null, animalId: animal?.id || "", lotId: animal?.lotId || "" };
  }
  if (target.startsWith("lot:")) {
    const lot = (state.lots || []).find((l) => l.id === target.slice(4)) || null;
    return { animal: null, lot, animalId: "", lotId: lot?.id || "" };
  }
  return { animal: null, lot: null, animalId: "", lotId: "" };
}

export function renderBulasView(state) {
  const tbody = document.getElementById("bulaTableBody");
  const detailList = document.getElementById("bulaDetailList");
  const thCalc = document.getElementById("thCalcCol");
  const animalSelect = document.getElementById("calcAnimalSelect");
  const weightInput = document.getElementById("calcWeight");
  const pregWarn = document.getElementById("calcPregnantWarn");
  if (!tbody || !detailList) return;

  populateTargetSelect(animalSelect, state);
  if (weightInput && document.activeElement !== weightInput) {
    weightInput.value = state.calcWeightVal > 0 ? String(state.calcWeightVal) : "";
  }

  const { animal: selectedAnimal } = getSelectedTargetMeta(state);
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
      const calcBadge = showCalc
        ? `<span class="calc-result">${escapeHtml(calculateDoseForWeight(b, w).label)}</span>`
        : "";
      return `
        <div class="acc-card">
          <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
            <span class="acc-title-wrap">
              <span class="acc-title">${escapeHtml(b.name)}</span>
              <span class="acc-sub">${escapeHtml(b.category)} · ${escapeHtml(b.ativo)}</span>
            </span>
            <span class="acc-right">${calcBadge}${stockBadge}<span class="acc-chevron">&#9662;</span></span>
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

function renderStockBadge(st, requiredMl = null) {
  if (!st) return "";
  if (requiredMl && requiredMl > 0 && st.total < requiredMl) {
    const missing = Math.round((requiredMl - st.total) * 10) / 10;
    return `<span class="stock-inline pct-low">Estoque: ${formatMl(st.total)} (falta ${formatMl(missing)})</span>`;
  }
  return `<span class="stock-inline pct-${st.st}">Estoque: ${formatMl(st.total)}</span>`;
}

export function renderFormulasView(state, actions) {
  const customEl = document.getElementById("customFormulaList");
  const listEl = document.getElementById("formulaList");
  const animalSelect = document.getElementById("formulaAnimalSelect");
  const weightInput = document.getElementById("formulaWeight");
  const hintEl = document.getElementById("formulaCalcHint");
  const clearBtn = document.getElementById("btnClearFormulaWeight");
  const pregWarn = document.getElementById("formulaPregnantWarn");
  if (!listEl) return;

  // Preserva cards abertos antes de re-renderizar (evita fechar ao digitar peso)
  const hadRenderedStd = listEl.querySelectorAll(".acc-card[data-formula-id]").length > 0;
  const openStdIds = new Set(
    Array.from(listEl.querySelectorAll(".acc-card.open[data-formula-id]")).map((el) => el.dataset.formulaId)
  );
  const hadRenderedCustom = customEl
    ? customEl.querySelectorAll(".acc-card[data-custom-id]").length > 0
    : false;
  const openCustomIds = customEl
    ? new Set(Array.from(customEl.querySelectorAll(".acc-card.open[data-custom-id]")).map((el) => el.dataset.customId))
    : new Set();

  populateTargetSelect(animalSelect, state);
  const w = Number(state.calcWeightVal) || 0;
  const hasWeight = w > 0;
  const weightLabel = `${String(Math.round(w * 10) / 10).replace(".", ",")} kg`;

  if (weightInput && document.activeElement !== weightInput) {
    weightInput.value = hasWeight ? String(w) : "";
  }
  if (clearBtn) {
    clearBtn.style.display = hasWeight || state.calcTarget ? "" : "none";
  }
  document.querySelectorAll("[data-formula-weight]").forEach((btn) => {
    btn.classList.toggle("active", hasWeight && Number(btn.dataset.formulaWeight) === w);
  });

  const { animal: selectedAnimal, animalId, lotId } = getSelectedTargetMeta(state);
  if (pregWarn) {
    pregWarn.style.display = selectedAnimal?.isPregnant ? "block" : "none";
  }
  if (hintEl) {
    hintEl.innerHTML = hasWeight
      ? `Todas as fórmulas ajustadas automaticamente para <strong>${escapeHtml(weightLabel)}</strong>`
      : "Informe o peso para ajustar todas as fórmulas automaticamente";
  }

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
          const alerts = checkClinicalAlerts(medNames, { isPregnant: Boolean(selectedAnimal?.isPregnant) });
          let hasAutoAdjustedAny = false;

          const itemsHtml = (cf.items || [])
            .map((it) => {
              const med = (state.meds || []).find((m) => m.id === it.medicationId)
                || (state.meds || []).find((m) => m.name.toLowerCase() === (it.medicationName || "").toLowerCase());
              const bula = findBulaForMed(med?.bulaKey || med?.name || it.medicationName || "");
              const calc = hasWeight && bula ? calculateDoseForWeight(bula, w) : null;
              const adjMl = calc?.recommendedMl && calc.recommendedMl > 0 ? calc.recommendedMl : null;
              if (adjMl !== null) hasAutoAdjustedAny = true;

              const st = med ? { total: med.current, st: getStatus(med.current, med.capacity, med.minStockMl) } : null;
              const pill = st
                ? renderStockBadge(st, adjMl ?? Number(it.doseMl))
                : `<span class="stock-inline pct-low">Fora do estoque</span>`;
              const blocked = selectedAnimal?.isPregnant && bula?.pregnantBlocked;
              const blockedBadge = blocked ? ` <span class="badge low">EVITAR PRENHE</span>` : "";

              if (adjMl !== null) {
                const pts = calc.injectionSites > 1 ? `<span class="formula-pts-pill">${calc.injectionSites} pts</span>` : "";
                return `<li><strong>${escapeHtml(med?.name || it.medicationName)}</strong>${blockedBadge}: <span class="formula-dose-pill">${escapeHtml(calc.label)}</span>${pts}<span class="formula-schedule">(salva: ${formatMl(it.doseMl)})</span> ${pill}</li>`;
              }
              return `<li><strong>${escapeHtml(med?.name || it.medicationName)}</strong>${blockedBadge}: ${formatMl(it.doseMl)} ${pill}</li>`;
            })
            .join("");

          const alertsHtml = alerts
            .map((a) => `<div class="alert-inline"><strong>${escapeHtml(a.title)}:</strong> ${escapeHtml(a.message)}</div>`)
            .join("");

          const isOpen = hadRenderedCustom ? openCustomIds.has(cf.id) : true;
          const applyBtns = hasWeight && hasAutoAdjustedAny
            ? `<button type="button" class="btn-sm btn-primary" data-apply-custom-weight="${escapeHtml(cf.id)}">Aplicar p/ ${escapeHtml(weightLabel)}</button>
               <button type="button" class="btn-sm" data-apply-custom="${escapeHtml(cf.id)}">Aplicar Salva</button>`
            : `<button type="button" class="btn-sm btn-primary" data-apply-custom="${escapeHtml(cf.id)}">Aplicar e Descontar</button>`;

          return `
            <div class="acc-card${isOpen ? " open" : ""}" data-custom-id="${escapeHtml(cf.id)}">
              <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
                <span class="acc-title-wrap">
                  <span class="acc-title">${escapeHtml(cf.name)}</span>
                  <span class="acc-sub">${escapeHtml(cf.disease || "Fórmula personalizada")}${cf.note ? ` · ${escapeHtml(cf.note)}` : ""}</span>
                </span>
                <span class="acc-right">
                  ${hasWeight && hasAutoAdjustedAny ? `<span class="badge ok">Ajustada ${escapeHtml(weightLabel)}</span>` : ""}
                  <span class="badge info">${(cf.items || []).length} remédio(s)</span>
                  <span class="acc-chevron">&#9662;</span>
                </span>
              </button>
              <div class="acc-body">
                <div class="combo-block" style="margin-top:0;">
                  <div class="combo-block-title">
                    <span>Composição do Combo</span>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      ${applyBtns}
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

      const openCustom = (cfId, useWeight) => {
        const cf = (state.customFormulas || []).find((x) => x.id === cfId);
        if (!cf) return;
        const items = (cf.items || []).map((it) => {
          const med = (state.meds || []).find((m) => m.id === it.medicationId)
            || (state.meds || []).find((m) => m.name.toLowerCase() === (it.medicationName || "").toLowerCase());
          let doseMl = Number(it.doseMl) || 10;
          if (useWeight && hasWeight) {
            const bula = findBulaForMed(med?.bulaKey || med?.name || it.medicationName || "");
            const calc = bula ? calculateDoseForWeight(bula, w) : null;
            if (calc?.recommendedMl && calc.recommendedMl > 0) doseMl = calc.recommendedMl;
          }
          return {
            medicationId: med?.id || it.medicationId || state.meds?.[0]?.id || "",
            doseMl,
          };
        });
        const weightNote = useWeight && hasWeight ? `Peso ref.: ${weightLabel}` : "";
        const note = [cf.note || "", weightNote].filter(Boolean).join(" · ");
        actions.openApplyModal(items, { disease: cf.disease || cf.name, note, animalId, lotId });
      };

      customEl.querySelectorAll("button[data-apply-custom]").forEach((btn) => {
        btn.addEventListener("click", () => openCustom(btn.dataset.applyCustom, false));
      });
      customEl.querySelectorAll("button[data-apply-custom-weight]").forEach((btn) => {
        btn.addEventListener("click", () => openCustom(btn.dataset.applyCustomWeight, true));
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
    const combosText = f.combos
      .map((c) => `${c.name} ${c.alert || ""} ${c.items.map((i) => `${i.label} ${i.text} ${i.schedule || ""}`).join(" ")}`)
      .join(" ");
    return `${f.title} ${f.subtitle} ${combosText}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhuma fórmula padrão encontrada para essa busca.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((f, idx) => {
      const isPreventiveProto = f.combos.every((c) => c.kind === "preventive");
      const isOpen = q ? true : hadRenderedStd ? openStdIds.has(f.id) : idx <= 1;
      const headerWeightBadge = hasWeight && !isPreventiveProto
        ? `<span class="badge ok">${escapeHtml(weightLabel)}</span>`
        : "";
      const countLabel = isPreventiveProto
        ? "Guia SC"
        : `${f.combos.length} ${f.combos.length > 1 ? "opções" : "combo"}`;

      return `
        <div class="acc-card${isOpen ? " open" : ""}" data-formula-id="${escapeHtml(f.id)}">
          <button type="button" class="acc-header" onclick="this.parentElement.classList.toggle('open')">
            <span class="acc-title-wrap">
              <span class="acc-title">${escapeHtml(f.title)}</span>
              <span class="acc-sub">${escapeHtml(f.subtitle)}</span>
            </span>
            <span class="acc-right">
              ${headerWeightBadge}
              <span class="badge${isPreventiveProto ? " info" : ""}">${countLabel}</span>
              <span class="acc-chevron">&#9662;</span>
            </span>
          </button>
          <div class="acc-body">
            ${f.combos
              .map((c, cIdx) => {
                const isPreventive = c.kind === "preventive";
                const applyBtnHtml = isPreventive
                  ? `<span class="badge info">Prevenção SC</span>`
                  : `<button type="button" class="btn-sm btn-primary" data-apply-combo="${escapeHtml(f.id)}:${cIdx}">${hasWeight ? `Aplicar p/ ${escapeHtml(weightLabel)}` : "Aplicar Combo"}</button>`;

                const presetsHtml = isPreventive && c.sanitaryPresets?.length
                  ? `<div class="sanitary-presets-row">${c.sanitaryPresets
                      .map(
                        (p, pIdx) =>
                          `<button type="button" class="btn-sm btn-ok" data-schedule-preset="${escapeHtml(f.id)}:${cIdx}:${pIdx}">+ Agendar: ${escapeHtml(p.title)}</button>`
                      )
                      .join("")}</div>`
                  : "";

                return `
                  <div class="combo-block${isPreventive ? " is-preventive" : ""}">
                    <div class="combo-block-title">
                      <span>${escapeHtml(c.name)}</span>
                      ${applyBtnHtml}
                    </div>
                    <ul>
                      ${c.items
                        .map((item) => {
                          if (isPreventive) {
                            return `<li><strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`;
                          }
                          const st = getLiveStockSummary(state.meds, item.medMatch);
                          const { bula, calc } = hasWeight ? calculateFormulaItemDose(item, w) : { bula: null, calc: null };
                          const reqMl = calc?.recommendedMl && calc.recommendedMl > 0 ? calc.recommendedMl : null;
                          const pill = renderStockBadge(st, reqMl);
                          const blocked = selectedAnimal?.isPregnant && bula?.pregnantBlocked;
                          const blockedBadge = blocked ? ` <span class="badge low">EVITAR PRENHE</span>` : "";

                          if (hasWeight && reqMl !== null) {
                            const pts = calc.injectionSites > 1
                              ? `<span class="formula-pts-pill">${calc.injectionSites} pontos (máx. ${calc.maxPerSiteMl} ml/pt)</span>`
                              : "";
                            const sched = item.schedule || `${bula.via} · ${bula.freq}`;
                            return `<li><strong>${escapeHtml(item.label)}:</strong>${blockedBadge} <span class="formula-dose-pill">${escapeHtml(calc.label)}</span>${pts}<span class="formula-schedule">${escapeHtml(sched)}</span> ${pill}</li>`;
                          }
                          return `<li><strong>${escapeHtml(item.label)}:</strong>${blockedBadge} ${escapeHtml(item.text)} ${pill}</li>`;
                        })
                        .join("")}
                    </ul>
                    ${presetsHtml}
                    ${c.alert ? `<div class="alert-inline"><strong>Importante:</strong> ${escapeHtml(c.alert)}</div>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll("button[data-apply-combo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [fid, cIdx] = btn.dataset.applyCombo.split(":");
      const proto = FORMULAS.find((x) => x.id === fid);
      const combo = proto?.combos?.[Number(cIdx)];
      if (!combo) return;
      const calcWeight = hasWeight ? w : 200;
      const items = [];
      let skippedPregnant = 0;

      for (const it of combo.items) {
        const st = getLiveStockSummary(state.meds, it.medMatch);
        if (!st?.firstId) continue;
        const med = state.meds.find((m) => m.id === st.firstId);
        const { bula, calc } = calculateFormulaItemDose(it, calcWeight);
        const resolvedBula = bula || (med ? findBulaForMed(med.bulaKey || med.name) : null);

        if (selectedAnimal?.isPregnant && resolvedBula?.pregnantBlocked) {
          skippedPregnant++;
          continue;
        }
        const finalCalc = calc || (resolvedBula ? calculateDoseForWeight(resolvedBula, calcWeight) : null);
        items.push({
          medicationId: st.firstId,
          doseMl: finalCalc?.recommendedMl && finalCalc.recommendedMl > 0 ? finalCalc.recommendedMl : 10,
        });
      }

      const noteParts = [];
      if (hasWeight) noteParts.push(`Peso ref.: ${weightLabel}`);
      if (skippedPregnant > 0) noteParts.push("Corticoide/restrito omitido (prenhe)");

      actions.openApplyModal(items, {
        disease: proto.title.replace(/^\d+\.\s*/, ""),
        animalId,
        lotId,
        note: noteParts.join(" · "),
      });
    });
  });

  listEl.querySelectorAll("button[data-schedule-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [fid, cIdx, pIdx] = btn.dataset.schedulePreset.split(":");
      const proto = FORMULAS.find((x) => x.id === fid);
      const preset = proto?.combos?.[Number(cIdx)]?.sanitaryPresets?.[Number(pIdx)];
      if (!preset) return;
      actions.openSanitaryModal(preset);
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
