import { escapeHtml, formatBrl } from "../utils.js";
import {
  buildLotClosureWhatsappText,
  buildViabilityWhatsappText,
  calculateLotClosure,
  calculateViability,
  LOT_CLOSURE_DEFAULT,
  MALE_CALF_PRESET,
  MY_FARM_PRESET,
  parseFlexibleNumber,
  VIDEO_BASE_PRESET,
  VIDEO_REFERENCE,
} from "../viability-calc.js";

const DRAFT_STORAGE_KEY = "fazenda_viability_draft_v2";
const CLOSURE_STORAGE_KEY = "fazenda_viability_closure_v1";
const SUBTAB_STORAGE_KEY = "fazenda_viability_subtab_v1";
const SCENARIOS_STORAGE_KEY = "fazenda_viability_scenarios_v1";

function fmtDec(val, decimals = 2) {
  return Number(val || 0).toFixed(decimals).replace(".", ",");
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignora quota
  }
}

function loadDraft() {
  const saved = loadJson(DRAFT_STORAGE_KEY, null);
  return saved && typeof saved === "object"
    ? { ...MY_FARM_PRESET, ...saved }
    : { ...MY_FARM_PRESET };
}

function loadClosureDraft() {
  const saved = loadJson(CLOSURE_STORAGE_KEY, null);
  return saved && typeof saved === "object"
    ? { ...LOT_CLOSURE_DEFAULT, ...saved }
    : { ...LOT_CLOSURE_DEFAULT };
}

function loadActiveSubTab() {
  try {
    const raw = localStorage.getItem(SUBTAB_STORAGE_KEY);
    return raw === "buy" ? "buy" : "closure";
  } catch {
    return "closure";
  }
}

function loadSavedScenarios() {
  const saved = loadJson(SCENARIOS_STORAGE_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

async function copyTextWithFeedback(text, btn, defaultLabel) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const tmp = document.createElement("textarea");
    tmp.value = text;
    tmp.style.position = "fixed";
    tmp.style.opacity = "0";
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand("copy");
    document.body.removeChild(tmp);
  }
  if (btn) {
    btn.textContent = "Copiado!";
    setTimeout(() => {
      btn.textContent = defaultLabel;
    }, 1800);
  }
}

let activeSubTab = loadActiveSubTab();
let closureDraft = loadClosureDraft();
let currentDraft = loadDraft();
let savedScenarios = loadSavedScenarios();
let initialized = false;

function syncSubTabUi(container) {
  const isClosure = activeSubTab !== "buy";
  const closurePanel = container.querySelector("#viabPanelClosure");
  const buyPanel = container.querySelector("#viabPanelBuy");
  if (closurePanel) closurePanel.style.display = isClosure ? "" : "none";
  if (buyPanel) buyPanel.style.display = isClosure ? "none" : "";

  container.querySelectorAll("[data-viab-subtab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.viabSubtab === (isClosure ? "closure" : "buy"));
  });
}

function syncNutritionModeUi(container) {
  const isDaily = currentDraft.nutritionMode !== "video_pv";
  const dailyBox = container.querySelector("#viabDailyFeedBox");
  const videoNotice = container.querySelector("#viabVideoModeHint");
  const advVideoBox = container.querySelector("#viabVideoPvBox");
  if (dailyBox) dailyBox.style.display = isDaily ? "" : "none";
  if (videoNotice) videoNotice.style.display = isDaily ? "none" : "";
  if (advVideoBox) advVideoBox.style.display = isDaily ? "none" : "";

  container.querySelectorAll("[data-viab-mode]").forEach((btn) => {
    const active = btn.dataset.viabMode === (isDaily ? "daily_feed" : "video_pv");
    btn.classList.toggle("active", active);
  });
}

function syncClosureInputsFromDraft(container) {
  container.querySelectorAll("[data-clos-field]").forEach((el) => {
    const key = el.dataset.closField;
    if (!(key in closureDraft)) return;
    if (el.type === "checkbox") {
      el.checked = Boolean(closureDraft[key]);
    } else {
      el.value = closureDraft[key] === 0 && key === "originalPurchaseTotalBrl"
        ? ""
        : String(closureDraft[key]);
    }
  });
}

function syncBuyInputsFromDraft(container) {
  container.querySelectorAll("[data-viab-field]").forEach((el) => {
    const key = el.dataset.viabField;
    if (!(key in currentDraft)) return;
    if (key === "replacementPricePerHead") {
      el.value = currentDraft[key] > 0 ? String(currentDraft[key]) : "";
    } else {
      el.value = String(currentDraft[key]);
    }
  });
}

function renderClosureOutputs(container) {
  const calc = calculateLotClosure(closureDraft);
  const { input, perHead, totals, buyingPower, shares } = calc;

  const repQtyWrap = container.querySelector("#closRepQtyWrap");
  if (repQtyWrap) repQtyWrap.style.display = input.sameReplacementQty ? "none" : "";

  const sameQtyLabel = container.querySelector("#closSameQtyLabel");
  if (sameQtyLabel) {
    sameQtyLabel.textContent = `Repor a mesma quantidade (${input.soldQuantity} cab)`;
  }

  const freeStatus = totals.freeProfitBrl > 0 ? "ok" : totals.freeProfitBrl < 0 ? "alert" : "warn";

  // 1. KPIs principais (apenas 3 números diretos)
  const kpiEl = container.querySelector("#closKpis");
  if (kpiEl) {
    const freeSub =
      totals.freeProfitBrl >= 0
        ? `${formatBrl(perHead.freeProfitBrl)}/cab · ${fmtDec(shares.freeProfitPct, 1)}% da venda`
        : `Faltam ${formatBrl(Math.abs(totals.freeProfitBrl))} para fechar reposição + comida`;

    const repSub = shares.hasOriginalPurchase
      ? `${totals.retainedInHerdBrl >= 0 ? "+" : "-"}${formatBrl(Math.abs(totals.retainedInHerdBrl))} vs compra antiga`
      : `${formatBrl(input.replacementPricePerHeadBrl)}/cab`;

    const accCardValue = shares.hasOriginalPurchase
      ? formatBrl(totals.accountingProfitBrl)
      : "—";
    const accCardSub = shares.hasOriginalPurchase
      ? `${totals.retainedInHerdBrl >= 0 ? `${formatBrl(totals.retainedInHerdBrl)} retido no rebanho` : `${formatBrl(Math.abs(totals.retainedInHerdBrl))} economia reposição`} · ROI ${fmtDec(shares.roiHistoricalPct, 1)}%`
      : "Informe quanto pagou antes para ver o lucro contábil";

    kpiEl.innerHTML = `
      <div class="summary-card ${freeStatus}">
        <div class="label">Lucro Livre no Bolso</div>
        <div class="value">${formatBrl(totals.freeProfitBrl)}</div>
        <div class="viab-sub">${freeSub}</div>
      </div>
      <div class="summary-card">
        <div class="label">Reposição (${totals.replacementQuantity} cab)</div>
        <div class="value">${formatBrl(totals.replacementTotalBrl)}</div>
        <div class="viab-sub">${repSub}</div>
      </div>
      <div class="summary-card ${shares.hasOriginalPurchase && totals.accountingProfitBrl > 0 ? "ok" : ""}">
        <div class="label">Lucro Contábil (Patrimônio)</div>
        <div class="value">${accCardValue}</div>
        <div class="viab-sub">${accCardSub}</div>
      </div>
    `;
  }

  // 2. Médias por cabeça dentro do card de entrada
  const metaEl = container.querySelector("#closMetaInfo");
  if (metaEl) {
    metaEl.innerHTML = `
      <span>Venda/cab: <strong>${formatBrl(perHead.saleBrl)}</strong></span>
      <span>Comida/cab: <strong>${formatBrl(perHead.feedAndCostsBrl)}</strong></span>
      ${
        shares.hasOriginalPurchase
          ? `<span>Compra antiga/cab: <strong>${formatBrl(perHead.originalPurchaseBrl)}</strong></span>`
          : ""
      }
    `;
  }

  // 3. Fechamento visual ("Para onde vai o dinheiro da venda")
  const breakdownEl = container.querySelector("#closBreakdownArea");
  if (breakdownEl) {
    const denom = Math.max(
      totals.saleTotalBrl,
      totals.replacementTotalBrl + totals.feedAndCostsTotalBrl,
      1
    );
    const repBarPct = Math.max(0, Math.min(100, (totals.replacementTotalBrl / denom) * 100));
    const feedBarPct = Math.max(0, Math.min(100 - repBarPct, (totals.feedAndCostsTotalBrl / denom) * 100));
    const freeBarPct =
      totals.freeProfitBrl > 0
        ? Math.max(0, Math.min(100 - repBarPct - feedBarPct, (totals.freeProfitBrl / denom) * 100))
        : 0;

    let proofHtml = "";
    if (shares.hasOriginalPurchase) {
      if (totals.retainedInHerdBrl >= 0) {
        proofHtml = `
          <div class="viab-proof-box">
            <strong>Prova real (Contábil → Livre):</strong> seu patrimônio cresceu <strong>${formatBrl(totals.accountingProfitBrl)}</strong>.
            Como a reposição passou de <strong>${formatBrl(perHead.originalPurchaseBrl)}</strong> para <strong>${formatBrl(input.replacementPricePerHeadBrl)}/cab</strong>,
            <strong>${formatBrl(totals.retainedInHerdBrl)}</strong> ficaram retidos dentro do rebanho novo e
            <strong>${formatBrl(totals.freeProfitBrl)}</strong> sobram livres em dinheiro.
          </div>
        `;
      } else {
        proofHtml = `
          <div class="viab-proof-box">
            <strong>Prova real (Contábil → Livre):</strong> lucro contábil de <strong>${formatBrl(totals.accountingProfitBrl)}</strong>.
            Como você gastará <strong>${formatBrl(Math.abs(totals.retainedInHerdBrl))}</strong> a menos na reposição do que no lote passado,
            o dinheiro livre no bolso sobe para <strong>${formatBrl(totals.freeProfitBrl)}</strong>.
          </div>
        `;
      }
    }

    const powerHtml =
      input.replacementPricePerHeadBrl > 0
        ? `Sem sacar lucro (<strong>${formatBrl(totals.availableAfterFeedBrl)}</strong> disponíveis após comida), dá para comprar até <strong>${buyingPower.maxHeadsWithAvailable} cabeças</strong> hoje (sobra ${formatBrl(buyingPower.leftoverAfterMaxHeadsBrl)}).`
        : "Informe o preço do animal hoje para calcular quantas cabeças o dinheiro compra.";

    const cashNoteHtml = input.feedAlreadyPaid
      ? `<strong>Comida já paga antes:</strong> os <strong>${formatBrl(totals.feedAndCostsTotalBrl)}</strong> que voltam dentro da venda já ficam de caixa para o trato do próximo lote.`
      : `<strong>Comida a pagar agora:</strong> pague os <strong>${formatBrl(totals.feedAndCostsTotalBrl)}</strong>, compre a reposição (${formatBrl(totals.replacementTotalBrl)}) e o restante fica livre.`;

    breakdownEl.innerHTML = `
      <div class="viab-split-bar" aria-label="Distribuição do valor da venda">
        <div class="viab-split-seg rep" style="width:${repBarPct.toFixed(1)}%"></div>
        <div class="viab-split-seg feed" style="width:${feedBarPct.toFixed(1)}%"></div>
        ${
          totals.freeProfitBrl >= 0
            ? `<div class="viab-split-seg free" style="width:${freeBarPct.toFixed(1)}%"></div>`
            : `<div class="viab-split-seg deficit" style="width:${Math.max(0, 100 - repBarPct - feedBarPct).toFixed(1)}%"></div>`
        }
      </div>
      <div class="viab-split-legend">
        <span><i class="viab-dot rep"></i>Reposição ${fmtDec(shares.replacementPct, 1)}%</span>
        <span><i class="viab-dot feed"></i>Comida ${fmtDec(shares.feedPct, 1)}%</span>
        <span><i class="viab-dot ${totals.freeProfitBrl >= 0 ? "free" : "deficit"}"></i>${totals.freeProfitBrl >= 0 ? "Lucro livre" : "Déficit"} ${fmtDec(Math.abs(shares.freeProfitPct), 1)}%</span>
      </div>

      <div class="viab-breakdown">
        <div class="viab-breakdown-row">
          <span>Venda do lote (${input.soldQuantity} cab × ${formatBrl(perHead.saleBrl)})</span>
          <strong>${formatBrl(totals.saleTotalBrl)}</strong>
        </div>
        <div class="viab-breakdown-row">
          <span>(−) Reposição hoje (${totals.replacementQuantity} cab × ${formatBrl(input.replacementPricePerHeadBrl)})</span>
          <strong>−${formatBrl(totals.replacementTotalBrl)}</strong>
        </div>
        <div class="viab-breakdown-row">
          <span>(−) Comida e custos do lote</span>
          <strong>−${formatBrl(totals.feedAndCostsTotalBrl)}</strong>
        </div>
        <div class="viab-breakdown-row is-total ${totals.freeProfitBrl < 0 ? "is-neg" : ""}">
          <span>(=) ${totals.freeProfitBrl >= 0 ? "Lucro Livre no Bolso" : "Falta p/ Repor + Comida"}</span>
          <strong>${formatBrl(totals.freeProfitBrl)}</strong>
        </div>
      </div>

      ${proofHtml}

      <div class="viab-proof-box" style="margin-bottom:0;">
        <div>${powerHtml}</div>
        <div style="margin-top:4px;">${cashNoteHtml}</div>
      </div>
    `;
  }
}

function renderBuyOutputs(container) {
  syncNutritionModeUi(container);

  const calc = calculateViability(currentDraft);
  const { input, phases, nutrition, perHead, lot, replacement, metrics, buyTargets, arrobaSensitivity } = calc;
  const isDaily = input.nutritionMode === "daily_feed";

  const profitStatus = perHead.profitBrl > 0 ? "ok" : perHead.profitBrl < 0 ? "alert" : "warn";
  const monthlyStatus =
    metrics.monthlyCompoundReturnPct >= 2.5
      ? "ok"
      : metrics.monthlyCompoundReturnPct >= 1
      ? "warn"
      : "alert";

  const kpiEl = container.querySelector("#viabKpis");
  if (kpiEl) {
    const headSub = replacement.hasCustomReplacement
      ? `Livre repondo a ${formatBrl(replacement.pricePerHeadBrl)}: ${formatBrl(replacement.freeProfitPerHeadBrl)}/cab`
      : isDaily
      ? `Trato: ${formatBrl(nutrition.dailyFeedTotalPerHeadDay)}/cab/dia (${formatBrl(nutrition.dailyFeedTotalPerHeadMonth)}/m)`
      : `Ref. vídeo: ${formatBrl(VIDEO_REFERENCE.profitPerHeadBrl)}`;

    kpiEl.innerHTML = `
      <div class="summary-card ${profitStatus}">
        <div class="label">Lucro / Cabeça</div>
        <div class="value">${formatBrl(perHead.profitBrl)}</div>
        <div class="viab-sub">${headSub}</div>
      </div>
      <div class="summary-card ${profitStatus}">
        <div class="label">Lucro Lote (${input.quantity} cab)</div>
        <div class="value">${formatBrl(lot.totalProfitBrl)}</div>
        <div class="viab-sub">Venda: ${formatBrl(lot.totalRevenueBrl)}</div>
      </div>
      <div class="summary-card ${monthlyStatus}">
        <div class="label">Retorno Mensal</div>
        <div class="value">${fmtDec(metrics.monthlyCompoundReturnPct, 2)}% a.m.</div>
        <div class="viab-sub">Tempo: ${fmtDec(phases.totalMonths, 1)} meses · ROI ${fmtDec(metrics.roiTotalPct, 1)}%</div>
      </div>
      <div class="summary-card">
        <div class="label">Arroba Equilíbrio</div>
        <div class="value">${formatBrl(metrics.breakEvenArrobaBrl)}/@</div>
        <div class="viab-sub">Compra: ${formatBrl(metrics.buyPricePerKg)}/kg vivo</div>
      </div>
    `;
  }

  const elBuyInfo = container.querySelector("#viabBuyInfo");
  if (elBuyInfo) {
    elBuyInfo.innerHTML = `
      <span>Compra lote: <strong>${formatBrl(lot.acquisitionTotalBrl)}</strong></span>
      <span>@ comprada: <strong>${formatBrl(metrics.buyPricePerArroba)}/@</strong> (${metrics.agioArrobaPct >= 0 ? "+" : ""}${fmtDec(metrics.agioArrobaPct, 1)}%)</span>
      <span>Carcaça final: <strong>${fmtDec(perHead.finalArrobas, 2)} @</strong> em <strong>${fmtDec(phases.totalMonths, 1)} m</strong></span>
    `;
  }

  const elNutrInfo = container.querySelector("#viabNutrInfo");
  if (elNutrInfo) {
    if (isDaily) {
      elNutrInfo.innerHTML = `
        <span>Trato: <strong>${formatBrl(nutrition.dailyFeedTotalPerHeadDay)}/cab/dia</strong> (${formatBrl(nutrition.dailyFeedTotalPerHeadMonth)}/mês)</span>
        <span>Lote todo: <strong>${fmtDec(nutrition.feedTotalKgLot, 0)} kg ração</strong> + <strong>${fmtDec(nutrition.silageTotalTonsLot, 1)} t silagem</strong></span>
        <span>Custeio total (c/ terra e extras): <strong>${formatBrl(perHead.operationalCostBrl)}/cab</strong></span>
      `;
    } else {
      elNutrInfo.innerHTML = `
        <span>Modo Vídeo (% PV): <strong>${formatBrl(nutrition.totalSupCostPerHead)}/cab</strong> (~${nutrition.recriaBagsLot + nutrition.engordaBagsLot} sc no lote)</span>
        <span>Custeio total: <strong>${formatBrl(perHead.operationalCostBrl)}/cab</strong></span>
      `;
    }
  }

  const advHint = container.querySelector("#viabAdvHint");
  if (advHint) {
    advHint.textContent = `GMD ${fmtDec(input.gmdRecriaKgDay, 2)}/${fmtDec(input.gmdEngordaKgDay, 2)} · Terra ${formatBrl(input.landCostPerHeadMonth)}/m · Outras ${formatBrl(input.otherExpensesPerHeadMonth)}/m${isDaily ? "" : " · Modo Vídeo"}`;
  }

  // Resumo Direto do Lote (limpo, 5 linhas)
  const simpleSummaryEl = container.querySelector("#viabSimpleSummary");
  if (simpleSummaryEl) {
    const freeIsNeg = replacement.freeProfitLotBrl < 0;
    const repRowHtml = replacement.hasCustomReplacement
      ? `
        <div class="viab-breakdown-row is-total ${freeIsNeg ? "is-neg" : ""}">
          <span>(=) Lucro Livre repondo a ${formatBrl(replacement.pricePerHeadBrl)}/cab (Venda − Custos − Reposição)</span>
          <strong>${formatBrl(replacement.freeProfitPerHeadBrl)}/cab · ${formatBrl(replacement.freeProfitLotBrl)} lote</strong>
        </div>
      `
      : `
        <div class="viab-breakdown-row is-sub">
          <span>Lucro Livre (repondo ao mesmo preço de ${formatBrl(input.pricePerHead)}/cab)</span>
          <strong>${formatBrl(replacement.freeProfitPerHeadBrl)}/cab · ${formatBrl(replacement.freeProfitLotBrl)} lote</strong>
        </div>
      `;

    simpleSummaryEl.innerHTML = `
      <div class="viab-breakdown" style="margin-top:12px;margin-bottom:0;">
        <div class="viab-breakdown-row">
          <span>Venda prevista (${fmtDec(perHead.finalArrobas, 2)} @ × ${formatBrl(input.arrobaPriceBrl)}/@ · ${input.quantity} cab)</span>
          <strong>${formatBrl(perHead.effectiveRevenueBrl)}/cab · ${formatBrl(lot.totalRevenueBrl)}</strong>
        </div>
        <div class="viab-breakdown-row">
          <span>(−) Compra do lote (${input.quantity} cab × ${formatBrl(input.pricePerHead)})</span>
          <strong>−${formatBrl(perHead.purchaseBrl)}/cab · −${formatBrl(lot.acquisitionTotalBrl)}</strong>
        </div>
        <div class="viab-breakdown-row">
          <span>(−) Comida + Custos (${fmtDec(phases.totalMonths, 1)} meses · ${formatBrl(metrics.costPerArrobaProduced)}/@ prod.)</span>
          <strong>−${formatBrl(perHead.operationalCostBrl)}/cab · −${formatBrl(lot.operationalTotalBrl)}</strong>
        </div>
        <div class="viab-breakdown-row is-total ${perHead.profitBrl < 0 ? "is-neg" : ""}">
          <span>(=) Lucro Contábil Estimado</span>
          <strong>${formatBrl(perHead.profitBrl)}/cab · ${formatBrl(lot.totalProfitBrl)}</strong>
        </div>
        ${repRowHtml}
      </div>
    `;
  }

  // Planilha detalhada (dentro do details de análise)
  const summaryEl = container.querySelector("#viabVideoSummary");
  if (summaryEl) {
    const costBlocksHtml = isDaily
      ? `
          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>CUSTOS: MEU TRATO (RAÇÃO + SILAGEM)</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>Ração (${fmtDec(input.feedKgPerHeadDay, 2)} kg/d × ${formatBrl(input.feedPricePerKg)}/kg)</span><strong>${formatBrl(nutrition.feedMonthlyCostPerHead)}/mês (${formatBrl(nutrition.feedTotalCostPerHead)} tot.)</strong></div>
            <div class="viab-sheet-row"><span>Silagem (${fmtDec(input.silageKgPerHeadDay, 1)} kg/d × ${formatBrl(input.silagePricePerKg)}/kg)</span><strong>${formatBrl(nutrition.silageMonthlyCostPerHead)}/mês (${formatBrl(nutrition.silageTotalCostPerHead)} tot.)</strong></div>
            <div class="viab-sheet-row"><span>Total alimentação/cab</span><strong>${formatBrl(nutrition.dailyFeedTotalPerHeadDay)}/dia · ${formatBrl(nutrition.dailyFeedTotalPerHeadMonth)}/mês</strong></div>
            <div class="viab-sheet-row"><span>Volume p/ lote (${input.quantity} cab)</span><strong>${fmtDec(nutrition.feedTotalKgLot, 0)} kg ração · ${fmtDec(nutrition.silageTotalTonsLot, 1)} t silagem</strong></div>
          </div>

          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>CUSTOS FIXOS &amp; MANEJO</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>Terra própria (cab/mês)</span><strong>${formatBrl(input.landCostPerHeadMonth)} (${formatBrl(perHead.landCostBrl)} tot.)</strong></div>
            <div class="viab-sheet-row"><span>Outras despesas (cab/mês)</span><strong>${formatBrl(input.otherExpensesPerHeadMonth)} (${formatBrl(perHead.otherExpensesBrl)} tot.)</strong></div>
            <div class="viab-sheet-row"><span>Frete / Sanitário extra</span><strong>${formatBrl(perHead.extraBrl)}/cab</strong></div>
            <div class="viab-sheet-row"><span>Custeio total operacional</span><strong>${formatBrl(perHead.operationalCostBrl)}/cab</strong></div>
          </div>
      `
      : `
          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>CUSTOS: RECRIA</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>Terra própria (cab/mês)</span><strong>${formatBrl(input.landCostPerHeadMonth)} (${formatBrl(perHead.landCostBrl)} tot.)</strong></div>
            <div class="viab-sheet-row"><span>Suplementação recria</span><strong>${formatBrl(input.recriaBagPriceBrl)} / sc ${fmtDec(input.recriaBagWeightKg, 0)}kg</strong></div>
            <div class="viab-sheet-row"><span>Peso na recria</span><strong>${fmtDec(input.initialWeightKg, 0)} a ${fmtDec(input.recriaEndWeightKg, 0)} kg</strong></div>
            <div class="viab-sheet-row"><span>Produto (${escapeHtml(input.recriaProductName)})</span><strong>${formatBrl(nutrition.recriaSupCostPerHead)}/cab</strong></div>
          </div>

          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>CUSTOS: ENGORDA</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>Peso na engorda</span><strong>${fmtDec(input.recriaEndWeightKg, 0)} a ${fmtDec(input.finalWeightKg, 0)} kg</strong></div>
            <div class="viab-sheet-row"><span>Produto (${escapeHtml(input.engordaProductName)})</span><strong>${formatBrl(nutrition.engordaSupCostPerHead)}/cab</strong></div>
            <div class="viab-sheet-row"><span>GMD engorda</span><strong>${fmtDec(input.gmdEngordaKgDay, 3)} kg/dia (${phases.daysEngorda} d)</strong></div>
            <div class="viab-sheet-row"><span>Outras despesas (cab/mês)</span><strong>${formatBrl(input.otherExpensesPerHeadMonth)} (${formatBrl(perHead.otherExpensesBrl)} tot.)</strong></div>
          </div>
      `;

    summaryEl.innerHTML = `
      <div class="viab-sheet">
        <div class="viab-sheet-header">RESUMO COMPLETO DO LOTE</div>
        <div class="viab-sheet-grid">
          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>AQUISIÇÃO</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>Quantidade</span><strong>${input.quantity} cabeças</strong></div>
            <div class="viab-sheet-row"><span>Valor por cabeça</span><strong>${formatBrl(input.pricePerHead)}</strong></div>
            <div class="viab-sheet-row"><span>Investimento aquisição</span><strong>${formatBrl(lot.acquisitionTotalBrl)}</strong></div>
            <div class="viab-sheet-row"><span>Peso inicial → final</span><strong>${fmtDec(input.initialWeightKg, 0)} → ${fmtDec(input.finalWeightKg, 0)} kg</strong></div>
          </div>

          <div class="viab-sheet-block">
            <div class="viab-sheet-subhead"><span>DESEMPENHO</span><span>VALOR</span></div>
            <div class="viab-sheet-row"><span>GMD recria / engorda</span><strong>${fmtDec(input.gmdRecriaKgDay, 3)} / ${fmtDec(input.gmdEngordaKgDay, 3)} kg/dia</strong></div>
            <div class="viab-sheet-row"><span>GMD médio ponderado</span><strong>${fmtDec(phases.weightedGmdKgDay, 3)} kg/dia</strong></div>
            <div class="viab-sheet-row"><span>Tempo total</span><strong>${fmtDec(phases.totalMonths, 1)} meses (${phases.totalDays} d)</strong></div>
            <div class="viab-sheet-row"><span>Carcaça final (RC ${fmtDec(input.carcassYieldPct, 0)}%)</span><strong>${fmtDec(perHead.finalArrobas, 2)} @ (+${fmtDec(perHead.arrobasProduced, 2)} @)</strong></div>
          </div>

          ${costBlocksHtml}

          <div class="viab-sheet-block viab-sheet-result">
            <div class="viab-sheet-subhead"><span>RESULTADO FINAL</span><span>POR CABEÇA / LOTE</span></div>
            <div class="viab-sheet-row"><span>Receita bruta (${formatBrl(input.arrobaPriceBrl)}/@)</span><strong>${formatBrl(perHead.effectiveRevenueBrl)} / ${formatBrl(lot.totalRevenueBrl)}</strong></div>
            <div class="viab-sheet-row"><span>Custo total (compra + custeio)</span><strong>${formatBrl(perHead.totalCostBrl)} / ${formatBrl(lot.totalInvestedBrl)}</strong></div>
            <div class="viab-sheet-row viab-highlight"><span>Lucro líquido contábil</span><strong>${formatBrl(perHead.profitBrl)} / ${formatBrl(lot.totalProfitBrl)}</strong></div>
            <div class="viab-sheet-row viab-highlight"><span>Retorno mensal / ROI</span><strong>${fmtDec(metrics.monthlyCompoundReturnPct, 2)}% a.m. (ROI ${fmtDec(metrics.roiTotalPct, 1)}%)</strong></div>
          </div>
        </div>
      </div>
    `;
  }

  // Tabela: Quanto posso pagar por cabeça?
  const targetsEl = container.querySelector("#viabBuyTargetsBody");
  if (targetsEl) {
    targetsEl.innerHTML = buyTargets
      .map(
        (t) => `
        <tr>
          <td><strong>${escapeHtml(t.label)}</strong></td>
          <td><strong>${formatBrl(t.maxBuyPerHead)}</strong></td>
          <td>${formatBrl(t.maxBuyPerKg)}/kg</td>
          <td>${formatBrl(t.maxBuyLot)}</td>
          <td>
            <span class="badge ${t.isBelowCurrent ? "ok" : "low"}">
              ${t.isBelowCurrent ? "Dentro" : "Acima"}
            </span>
          </td>
        </tr>
      `
      )
      .join("");
  }

  // Tabela: Sensibilidade da arroba
  const sensEl = container.querySelector("#viabSensitivityBody");
  if (sensEl) {
    sensEl.innerHTML = arrobaSensitivity
      .map((s) => {
        const cls = s.profitPerHead > 0 ? "ok" : "low";
        const baseTag = s.delta === 0 ? ` <span class="badge info">Base</span>` : "";
        return `
          <tr>
            <td><strong>${formatBrl(s.arrobaPriceBrl)}/@</strong>${baseTag}</td>
            <td>${formatBrl(s.revenuePerHead)}</td>
            <td><span class="badge ${cls}">${formatBrl(s.profitPerHead)}</span></td>
            <td><strong>${formatBrl(s.profitLot)}</strong></td>
            <td>${fmtDec(s.monthlyCompoundPct, 2)}% a.m.</td>
          </tr>
        `;
      })
      .join("");
  }

  const waBox = container.querySelector("#viabWhatsappBox");
  if (waBox) {
    waBox.value = buildViabilityWhatsappText(calc);
  }

  renderSavedScenariosList(container);
}

function renderSavedScenariosList(container) {
  const countEl = container.querySelector("#viabSavedCount");
  if (countEl) {
    countEl.textContent = savedScenarios.length
      ? `${savedScenarios.length} salvo(s)`
      : "Nenhum salvo";
  }

  const listEl = container.querySelector("#viabSavedList");
  if (!listEl) return;
  if (savedScenarios.length === 0) {
    listEl.innerHTML = `<div class="empty-state" style="padding:12px;">Nenhuma cotação salva ainda. Clique em <strong>+ Salvar</strong> no topo para comparar lotes lado a lado.</div>`;
    return;
  }

  listEl.innerHTML = `
    <div class="table-wrap" style="margin-bottom:10px;">
      <table>
        <thead>
          <tr>
            <th>Cenário</th>
            <th>Lote</th>
            <th>Compra/cab</th>
            <th>Peso</th>
            <th>Lucro/cab</th>
            <th>Retorno a.m.</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          ${savedScenarios
            .map((sc) => {
              const c = calculateViability(sc.data);
              const cls = c.perHead.profitBrl > 0 ? "ok" : "low";
              return `
                <tr>
                  <td><strong>${escapeHtml(sc.data.name)}</strong><br><span style="font-size:0.74rem;color:var(--text-light);">${escapeHtml(sc.savedAt || "")}</span></td>
                  <td>${c.input.quantity} cab</td>
                  <td>${formatBrl(c.input.pricePerHead)}</td>
                  <td>${fmtDec(c.input.initialWeightKg, 0)}→${fmtDec(c.input.finalWeightKg, 0)} kg</td>
                  <td><span class="badge ${cls}">${formatBrl(c.perHead.profitBrl)}</span></td>
                  <td><strong>${fmtDec(c.metrics.monthlyCompoundReturnPct, 2)}%</strong></td>
                  <td>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      <button type="button" class="btn-sm" data-viab-load="${escapeHtml(sc.id)}">Carregar</button>
                      <button type="button" class="btn-sm btn-danger" data-viab-del="${escapeHtml(sc.id)}">✕</button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  listEl.querySelectorAll("button[data-viab-load]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = savedScenarios.find((s) => s.id === btn.dataset.viabLoad);
      if (!found) return;
      currentDraft = { ...MY_FARM_PRESET, ...found.data };
      saveJson(DRAFT_STORAGE_KEY, currentDraft);
      syncBuyInputsFromDraft(container);
      renderBuyOutputs(container);
    });
  });

  listEl.querySelectorAll("button[data-viab-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      savedScenarios = savedScenarios.filter((s) => s.id !== btn.dataset.viabDel);
      saveJson(SCENARIOS_STORAGE_KEY, savedScenarios);
      renderSavedScenariosList(container);
    });
  });
}

function renderAll(container) {
  syncSubTabUi(container);
  renderClosureOutputs(container);
  renderBuyOutputs(container);
}

function buildSkeleton(container) {
  container.innerHTML = `
    <div class="viab-top-bar">
      <div class="sub-tabs" style="margin:0;">
        <button type="button" class="sub-tab btn-sm" data-viab-subtab="closure">Lucro &amp; Reposição (Venda)</button>
        <button type="button" class="sub-tab btn-sm" data-viab-subtab="buy">Simular Compra (Bezerro)</button>
      </div>
    </div>

    <!-- SUB-ABA 1: FECHAMENTO DE VENDA & REPOSIÇÃO -->
    <div id="viabPanelClosure">
      <div class="viab-formula-pill">
        <strong>Fórmula do Lucro Real:</strong> Lucro Livre = Venda − Comida/Custos − Reposição Hoje
      </div>

      <div class="summary-grid" id="closKpis"></div>

      <div class="grid-2">
        <div class="data-card is-info">
          <div class="viab-card-title">1. Dados da Venda e Reposição</div>
          <div class="form-row">
            <div class="form-group">
              <label for="closQty">Animais vendidos (cab)</label>
              <input type="number" min="1" step="1" id="closQty" data-clos-field="soldQuantity">
            </div>
            <div class="form-group">
              <label for="closSale">Valor total da venda (R$)</label>
              <input type="text" inputmode="decimal" id="closSale" data-clos-field="saleTotalBrl" placeholder="Ex: 65000">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="closFeed">Comida e custos do lote (R$)</label>
              <input type="text" inputmode="decimal" id="closFeed" data-clos-field="feedAndCostsTotalBrl" placeholder="Ex: 13700">
            </div>
            <div class="form-group">
              <label for="closRepPrice">Preço p/ repor hoje (R$/cab)</label>
              <input type="text" inputmode="decimal" id="closRepPrice" data-clos-field="replacementPricePerHeadBrl" placeholder="Ex: 3500">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="closOrigBuy">Quanto pagou nesse lote antes (R$)</label>
              <input type="text" inputmode="decimal" id="closOrigBuy" data-clos-field="originalPurchaseTotalBrl" placeholder="Opcional (p/ lucro contábil)">
            </div>
            <div class="form-group" id="closRepQtyWrap" style="display:none;">
              <label for="closRepQty">Quantos quer recomprar (cab)</label>
              <input type="number" min="0" step="1" id="closRepQty" data-clos-field="replacementQuantity">
            </div>
          </div>

          <div class="viab-check-stack">
            <label>
              <input type="checkbox" id="closSameQty" data-clos-field="sameReplacementQty">
              <span id="closSameQtyLabel">Repor a mesma quantidade</span>
            </label>
            <label>
              <input type="checkbox" id="closFeedPaid" data-clos-field="feedAlreadyPaid">
              <span>Comida já foi paga durante a engorda (valor volta pro caixa do próximo trato)</span>
            </label>
          </div>

          <div class="viab-meta-strip" id="closMetaInfo"></div>

          <div class="viab-actions-row">
            <button type="button" class="btn-sm" id="btnClosExample">Exemplo 11 cab (65k)</button>
            <button type="button" class="btn-sm btn-primary" id="btnClosGoSimulate">Simular compra desse lote →</button>
          </div>
        </div>

        <div class="data-card is-ok">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div class="viab-card-title" style="margin:0;">2. Para Onde Vai o Dinheiro da Venda</div>
            <button type="button" class="btn-sm btn-ok" id="btnClosCopyWa">Copiar WhatsApp</button>
          </div>
          <div id="closBreakdownArea"></div>
        </div>
      </div>
    </div>

    <!-- SUB-ABA 2: SIMULADOR DE COMPRA DE BEZERRO (SIMPLIFICADO) -->
    <div id="viabPanelBuy" style="display:none;">
      <div class="toolbar">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn-sm btn-primary" id="btnViabPresetMine">Minha Fazenda</button>
          <button type="button" class="btn-sm" id="btnViabPresetMale">Macho (RC 52%)</button>
          <button type="button" class="btn-sm" id="btnViabPresetVideo">Base Vídeo (${escapeHtml(VIDEO_REFERENCE.source)})</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-sm btn-ok" id="btnViabSaveScenario">+ Salvar</button>
          <button type="button" class="btn-sm" id="btnViabCopyWaTop">Copiar WhatsApp</button>
        </div>
      </div>

      <div class="summary-grid" id="viabKpis"></div>

      <div class="grid-2">
        <!-- Card 1: Essencial Compra & Venda -->
        <div class="data-card is-info">
          <div class="viab-card-title">1. Compra &amp; Venda</div>
          <div class="form-row">
            <div class="form-group">
              <label for="viabQty">Quantidade (cab)</label>
              <input type="number" id="viabQty" min="1" step="1" data-viab-field="quantity">
            </div>
            <div class="form-group">
              <label for="viabPrice">Valor compra (R$/cab)</label>
              <input type="text" inputmode="decimal" id="viabPrice" data-viab-field="pricePerHead">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="viabWeightInit">Peso inicial (kg)</label>
              <input type="text" inputmode="decimal" id="viabWeightInit" data-viab-field="initialWeightKg">
            </div>
            <div class="form-group">
              <label for="viabWeightFinal">Peso final (kg)</label>
              <input type="text" inputmode="decimal" id="viabWeightFinal" data-viab-field="finalWeightKg">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="viabArroba">Arroba na venda (R$/@)</label>
              <input type="text" inputmode="decimal" id="viabArroba" data-viab-field="arrobaPriceBrl">
            </div>
            <div class="form-group">
              <label for="viabRc">Rendimento carcaça (%)</label>
              <input type="text" inputmode="decimal" id="viabRc" data-viab-field="carcassYieldPct">
              <div class="cap-presets" style="margin-top:4px;">
                <button type="button" class="btn-sm" data-viab-rc="50">50%</button>
                <button type="button" class="btn-sm" data-viab-rc="52">52%</button>
                <button type="button" class="btn-sm" data-viab-rc="53">53%</button>
              </div>
            </div>
          </div>
          <div class="viab-meta-strip" id="viabBuyInfo"></div>
        </div>

        <!-- Card 2: Trato Diário & Reposição -->
        <div class="data-card is-warn">
          <div class="viab-card-title">2. Trato Diário &amp; Reposição</div>

          <div id="viabDailyFeedBox">
            <div class="form-row">
              <div class="form-group">
                <label for="viabFeedKg">Ração (kg/cab/dia)</label>
                <input type="text" inputmode="decimal" id="viabFeedKg" data-viab-field="feedKgPerHeadDay">
              </div>
              <div class="form-group">
                <label for="viabFeedPrice">Preço ração (R$/kg)</label>
                <input type="text" inputmode="decimal" id="viabFeedPrice" data-viab-field="feedPricePerKg">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label for="viabSilageKg">Silagem (kg/cab/dia)</label>
                <input type="text" inputmode="decimal" id="viabSilageKg" data-viab-field="silageKgPerHeadDay">
              </div>
              <div class="form-group">
                <label for="viabSilagePrice">Preço silagem (R$/kg)</label>
                <input type="text" inputmode="decimal" id="viabSilagePrice" data-viab-field="silagePricePerKg">
              </div>
            </div>
          </div>

          <div id="viabVideoModeHint" class="viab-proof-box" style="display:none;">
            Usando <strong>Modelo Vídeo (% PV)</strong> na suplementação. Edite os sacos em <strong>Ajustes avançados</strong> abaixo ou
            <button type="button" class="btn-sm" data-viab-mode="daily_feed" style="margin-left:4px;">Voltar p/ Meu Trato</button>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="viabRepPrice">Reposição prevista na venda (R$/cab) <span style="font-weight:400;color:var(--text-light);">(opcional — vazio usa o preço de compra)</span></label>
            <input type="text" inputmode="decimal" id="viabRepPrice" data-viab-field="replacementPricePerHead" placeholder="Ex: 3500">
          </div>

          <div class="viab-meta-strip" id="viabNutrInfo"></div>
        </div>
      </div>

      <!-- Resumo direto em 5 linhas -->
      <div id="viabSimpleSummary"></div>

      <!-- Acordeão 1: Ajustes avançados -->
      <details class="viab-details">
        <summary>
          <span>Ajustes avançados (GMD, Terra, Extras, Modo Vídeo)</span>
          <span class="viab-details-hint" id="viabAdvHint"></span>
        </summary>
        <div class="viab-details-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <div class="form-group" style="flex:1 1 220px;margin:0;">
              <label for="viabName">Nome da Simulação / Oferta</label>
              <input type="text" id="viabName" data-viab-field="name" data-viab-type="text" placeholder="Ex: Lote Fazenda Vizinha">
            </div>
            <div class="sub-tabs" style="margin:0;">
              <button type="button" class="sub-tab btn-sm" data-viab-mode="daily_feed">Meu Trato</button>
              <button type="button" class="sub-tab btn-sm" data-viab-mode="video_pv">Modelo Vídeo (% PV)</button>
            </div>
          </div>

          <div class="form-row-3">
            <div class="form-group">
              <label for="viabWeightRecria">Peso fim recria (kg)</label>
              <input type="text" inputmode="decimal" id="viabWeightRecria" data-viab-field="recriaEndWeightKg">
            </div>
            <div class="form-group">
              <label for="viabGmdRecria">GMD Recria (kg/dia)</label>
              <input type="text" inputmode="decimal" id="viabGmdRecria" data-viab-field="gmdRecriaKgDay">
            </div>
            <div class="form-group">
              <label for="viabGmdEngorda">GMD Engorda (kg/dia)</label>
              <input type="text" inputmode="decimal" id="viabGmdEngorda" data-viab-field="gmdEngordaKgDay">
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="viabLand">Terra própria / aluguel (R$/cab/mês)</label>
              <input type="text" inputmode="decimal" id="viabLand" data-viab-field="landCostPerHeadMonth">
            </div>
            <div class="form-group">
              <label for="viabOther">Outras despesas (R$/cab/mês)</label>
              <input type="text" inputmode="decimal" id="viabOther" data-viab-field="otherExpensesPerHeadMonth">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="viabExtra">Frete / Comissão / Sanitário extra (R$/cab)</label>
              <input type="text" inputmode="decimal" id="viabExtra" data-viab-field="extraPerHeadBrl">
            </div>
            <div class="form-group">
              <label for="viabMort">Mortalidade estimada (%)</label>
              <input type="text" inputmode="decimal" id="viabMort" data-viab-field="mortalityPct">
            </div>
          </div>

          <div id="viabVideoPvBox" style="display:none;margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
            <div class="form-row-3">
              <div class="form-group">
                <label for="viabRecProd">Recria — Produto</label>
                <input type="text" id="viabRecProd" data-viab-field="recriaProductName" data-viab-type="text">
              </div>
              <div class="form-group">
                <label for="viabRecPv">Consumo (% PV)</label>
                <input type="text" inputmode="decimal" id="viabRecPv" data-viab-field="recriaIntakePctPv">
              </div>
              <div class="form-group">
                <label for="viabRecBag">Preço saco / kg (R$)</label>
                <div style="display:flex;gap:4px;">
                  <input type="text" inputmode="decimal" id="viabRecBag" data-viab-field="recriaBagPriceBrl" title="Preço do saco (R$)">
                  <input type="number" min="1" step="1" id="viabRecBagKg" data-viab-field="recriaBagWeightKg" style="width:62px;" title="Peso do saco (kg)">
                </div>
              </div>
            </div>
            <div class="form-row-3">
              <div class="form-group">
                <label for="viabEngProd">Engorda — Produto</label>
                <input type="text" id="viabEngProd" data-viab-field="engordaProductName" data-viab-type="text">
              </div>
              <div class="form-group">
                <label for="viabEngPv">Consumo (% PV)</label>
                <input type="text" inputmode="decimal" id="viabEngPv" data-viab-field="engordaIntakePctPv">
              </div>
              <div class="form-group">
                <label for="viabEngBag">Preço saco / kg (R$)</label>
                <div style="display:flex;gap:4px;">
                  <input type="text" inputmode="decimal" id="viabEngBag" data-viab-field="engordaBagPriceBrl" title="Preço do saco (R$)">
                  <input type="number" min="1" step="1" id="viabEngBagKg" data-viab-field="engordaBagWeightKg" style="width:62px;" title="Peso do saco (kg)">
                </div>
              </div>
            </div>
          </div>
        </div>
      </details>

      <!-- Acordeão 2: Teto de Compra, Sensibilidade & Planilha -->
      <details class="viab-details">
        <summary>
          <span>Teto de compra, Sensibilidade da arroba &amp; Planilha completa</span>
          <span class="viab-details-hint">Clique para expandir</span>
        </summary>
        <div class="viab-details-body">
          <div class="grid-2" style="margin-bottom:12px;">
            <div>
              <div class="section-heading" style="margin-top:0;">Quanto Posso Pagar por Cabeça?</div>
              <div class="table-wrap" style="margin-bottom:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Meta</th>
                      <th>Teto/cab</th>
                      <th>Teto/kg</th>
                      <th>Lote</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody id="viabBuyTargetsBody"></tbody>
                </table>
              </div>
            </div>

            <div>
              <div class="section-heading" style="margin-top:0;">Sensibilidade da Arroba na Venda</div>
              <div class="table-wrap" style="margin-bottom:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Arroba</th>
                      <th>Receita/cab</th>
                      <th>Lucro/cab</th>
                      <th>Lote</th>
                      <th>a.m.</th>
                    </tr>
                  </thead>
                  <tbody id="viabSensitivityBody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <div id="viabVideoSummary"></div>
        </div>
      </details>

      <!-- Acordeão 3: Cenários Salvos & Texto WhatsApp -->
      <details class="viab-details">
        <summary>
          <span>Cenários salvos &amp; Texto WhatsApp</span>
          <span class="viab-details-hint" id="viabSavedCount"></span>
        </summary>
        <div class="viab-details-body">
          <div id="viabSavedList"></div>
          <div class="section-heading" style="margin-top:8px;">
            <span>Texto pronto para WhatsApp</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn-sm" id="btnViabPrint">Imprimir / PDF</button>
              <button type="button" class="btn-sm btn-primary" id="btnViabCopyWa">Copiar Texto</button>
            </div>
          </div>
          <textarea class="whatsapp-box" id="viabWhatsappBox" readonly></textarea>
        </div>
      </details>
    </div>
  `;

  syncClosureInputsFromDraft(container);
  syncBuyInputsFromDraft(container);

  // Sub-tab switch
  container.querySelectorAll("[data-viab-subtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSubTab = btn.dataset.viabSubtab === "buy" ? "buy" : "closure";
      try {
        localStorage.setItem(SUBTAB_STORAGE_KEY, activeSubTab);
      } catch {
        // ignora
      }
      syncSubTabUi(container);
    });
  });

  // Closure inputs
  container.querySelectorAll("[data-clos-field]").forEach((el) => {
    const evt = el.type === "checkbox" ? "change" : "input";
    el.addEventListener(evt, () => {
      const key = el.dataset.closField;
      if (el.type === "checkbox") {
        closureDraft[key] = Boolean(el.checked);
        if (key === "sameReplacementQty" && el.checked) {
          closureDraft.replacementQuantity = closureDraft.soldQuantity;
          const qtyInput = container.querySelector("#closRepQty");
          if (qtyInput) qtyInput.value = String(closureDraft.replacementQuantity);
        }
      } else {
        closureDraft[key] = parseFlexibleNumber(el.value, 0);
        if (key === "soldQuantity" && closureDraft.sameReplacementQty) {
          closureDraft.replacementQuantity = closureDraft.soldQuantity;
          const qtyInput = container.querySelector("#closRepQty");
          if (qtyInput) qtyInput.value = String(closureDraft.replacementQuantity);
        }
      }
      saveJson(CLOSURE_STORAGE_KEY, closureDraft);
      renderClosureOutputs(container);
    });
  });

  container.querySelector("#btnClosExample")?.addEventListener("click", () => {
    closureDraft = { ...LOT_CLOSURE_DEFAULT };
    saveJson(CLOSURE_STORAGE_KEY, closureDraft);
    syncClosureInputsFromDraft(container);
    renderClosureOutputs(container);
  });

  container.querySelector("#btnClosGoSimulate")?.addEventListener("click", () => {
    const c = calculateLotClosure(closureDraft);
    currentDraft = {
      ...currentDraft,
      name: `Reposição ${c.totals.replacementQuantity} cab`,
      quantity: Math.max(1, c.totals.replacementQuantity || c.input.soldQuantity),
      pricePerHead: c.input.replacementPricePerHeadBrl > 0
        ? c.input.replacementPricePerHeadBrl
        : currentDraft.pricePerHead,
    };
    saveJson(DRAFT_STORAGE_KEY, currentDraft);
    syncBuyInputsFromDraft(container);
    activeSubTab = "buy";
    try {
      localStorage.setItem(SUBTAB_STORAGE_KEY, activeSubTab);
    } catch {
      // ignora
    }
    renderAll(container);
  });

  const btnClosCopy = container.querySelector("#btnClosCopyWa");
  btnClosCopy?.addEventListener("click", () => {
    const text = buildLotClosureWhatsappText(calculateLotClosure(closureDraft));
    copyTextWithFeedback(text, btnClosCopy, "Copiar WhatsApp");
  });

  // Buy simulator inputs
  container.querySelectorAll("[data-viab-field]").forEach((el) => {
    el.addEventListener("input", () => {
      const key = el.dataset.viabField;
      if (el.dataset.viabType === "text") {
        currentDraft[key] = el.value;
      } else {
        currentDraft[key] = parseFlexibleNumber(el.value, 0);
      }
      saveJson(DRAFT_STORAGE_KEY, currentDraft);
      renderBuyOutputs(container);
    });
  });

  // Nutrition mode toggle
  container.querySelectorAll("[data-viab-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentDraft.nutritionMode = btn.dataset.viabMode;
      saveJson(DRAFT_STORAGE_KEY, currentDraft);
      renderBuyOutputs(container);
    });
  });

  // RC quick presets
  container.querySelectorAll("[data-viab-rc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentDraft.carcassYieldPct = Number(btn.dataset.viabRc);
      saveJson(DRAFT_STORAGE_KEY, currentDraft);
      syncBuyInputsFromDraft(container);
      renderBuyOutputs(container);
    });
  });

  // Preset buttons
  container.querySelector("#btnViabPresetMine")?.addEventListener("click", () => {
    currentDraft = { ...MY_FARM_PRESET, replacementPricePerHead: 0 };
    saveJson(DRAFT_STORAGE_KEY, currentDraft);
    syncBuyInputsFromDraft(container);
    renderBuyOutputs(container);
  });

  container.querySelector("#btnViabPresetVideo")?.addEventListener("click", () => {
    currentDraft = { ...VIDEO_BASE_PRESET, replacementPricePerHead: 0 };
    saveJson(DRAFT_STORAGE_KEY, currentDraft);
    syncBuyInputsFromDraft(container);
    renderBuyOutputs(container);
  });

  container.querySelector("#btnViabPresetMale")?.addEventListener("click", () => {
    currentDraft = { ...MALE_CALF_PRESET, replacementPricePerHead: 0 };
    saveJson(DRAFT_STORAGE_KEY, currentDraft);
    syncBuyInputsFromDraft(container);
    renderBuyOutputs(container);
  });

  const btnSave = container.querySelector("#btnViabSaveScenario");
  btnSave?.addEventListener("click", () => {
    const nowLabel = new Date().toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    savedScenarios = [
      {
        id: `sc_${Date.now()}`,
        savedAt: nowLabel,
        data: { ...currentDraft },
      },
      ...savedScenarios,
    ].slice(0, 15);
    saveJson(SCENARIOS_STORAGE_KEY, savedScenarios);
    renderSavedScenariosList(container);
    btnSave.textContent = "Salvo!";
    setTimeout(() => {
      btnSave.textContent = "+ Salvar";
    }, 1500);
  });

  container.querySelector("#btnViabPrint")?.addEventListener("click", () => window.print());

  const btnCopyTop = container.querySelector("#btnViabCopyWaTop");
  btnCopyTop?.addEventListener("click", () => {
    const text = buildViabilityWhatsappText(calculateViability(currentDraft));
    copyTextWithFeedback(text, btnCopyTop, "Copiar WhatsApp");
  });

  const btnCopy = container.querySelector("#btnViabCopyWa");
  btnCopy?.addEventListener("click", () => {
    const box = container.querySelector("#viabWhatsappBox");
    const text = box?.value || buildViabilityWhatsappText(calculateViability(currentDraft));
    copyTextWithFeedback(text, btnCopy, "Copiar Texto");
  });
}

export function renderViabilityView() {
  const container = document.getElementById("viabilityContent");
  if (!container) return;
  if (!initialized) {
    buildSkeleton(container);
    initialized = true;
  }
  renderAll(container);
}
