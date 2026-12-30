export const VIDEO_REFERENCE = {
  source: "@casaldapecuaria_",
  title: "Compensa pagar R$ 100.000,00 em 33 bezerras?",
  timeMonths: 10,
  profitPerHeadBrl: 1598.92,
  arrobaPriceBrl: 390,
};

export const VIDEO_BASE_PRESET = {
  name: "Base do Vídeo — 33 Bezerras",
  nutritionMode: "video_pv",
  quantity: 33,
  pricePerHead: 3000,
  initialWeightKg: 200,
  recriaEndWeightKg: 330,
  finalWeightKg: 390,
  gmdRecriaKgDay: 0.6,
  gmdEngordaKgDay: 1.0,
  landCostPerHeadMonth: 15,
  otherExpensesPerHeadMonth: 3,
  recriaProductName: "Proteinado 0,1% PV",
  recriaIntakePctPv: 0.1,
  recriaBagPriceBrl: 80,
  recriaBagWeightKg: 30,
  engordaProductName: "Prot. energ. 0,3% PV",
  engordaIntakePctPv: 0.3,
  engordaBagPriceBrl: 70,
  engordaBagWeightKg: 30,
  feedKgPerHeadDay: 0.5,
  feedPricePerKg: 1.55,
  silageKgPerHeadDay: 4.0,
  silagePricePerKg: 0.5,
  arrobaPriceBrl: 390,
  carcassYieldPct: 50,
  extraPerHeadBrl: 0,
  mortalityPct: 0,
};

export const MY_FARM_PRESET = {
  ...VIDEO_BASE_PRESET,
  name: "Minha Fazenda — Ração + Silagem",
  nutritionMode: "daily_feed",
  feedKgPerHeadDay: 0.5,
  feedPricePerKg: 1.55,
  silageKgPerHeadDay: 4.0,
  silagePricePerKg: 0.5,
};

export const MALE_CALF_PRESET = {
  ...MY_FARM_PRESET,
  name: "Bezerro Macho — Minha Fazenda (RC 52%)",
  pricePerHead: 3300,
  initialWeightKg: 210,
  recriaEndWeightKg: 380,
  finalWeightKg: 510,
  gmdRecriaKgDay: 0.65,
  gmdEngordaKgDay: 1.1,
  carcassYieldPct: 52,
  arrobaPriceBrl: 390,
};

export const LOT_CLOSURE_DEFAULT = {
  soldQuantity: 11,
  saleTotalBrl: 65000,
  feedAndCostsTotalBrl: 13700,
  originalPurchaseTotalBrl: 17000,
  replacementPricePerHeadBrl: 3500,
  sameReplacementQty: true,
  replacementQuantity: 11,
  feedAlreadyPaid: false,
};

export function parseFlexibleNumber(value, fallback = 0) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : fallback;
  }
  const cleaned = String(value ?? "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return fallback;

  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  }

  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function round3(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000;
}

function pos(n, fallback = 0) {
  const v = typeof n === "number" ? n : parseFlexibleNumber(n, NaN);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

export function normalizeLotClosureInput(raw = {}) {
  const base = { ...LOT_CLOSURE_DEFAULT, ...(raw || {}) };
  const soldQuantity = Math.max(1, Math.round(pos(base.soldQuantity, LOT_CLOSURE_DEFAULT.soldQuantity)));
  const sameReplacementQty = base.sameReplacementQty !== false;
  const replacementQuantity = sameReplacementQty
    ? soldQuantity
    : Math.max(0, Math.round(pos(base.replacementQuantity, soldQuantity)));

  return {
    soldQuantity,
    saleTotalBrl: pos(base.saleTotalBrl, 0),
    feedAndCostsTotalBrl: pos(base.feedAndCostsTotalBrl, 0),
    originalPurchaseTotalBrl: pos(base.originalPurchaseTotalBrl, 0),
    replacementPricePerHeadBrl: pos(base.replacementPricePerHeadBrl, 0),
    sameReplacementQty,
    replacementQuantity,
    feedAlreadyPaid: Boolean(base.feedAlreadyPaid),
  };
}

export function calculateLotClosure(rawInput = {}) {
  const input = normalizeLotClosureInput(rawInput);

  const salePerHeadBrl = input.saleTotalBrl / input.soldQuantity;
  const originalPurchasePerHeadBrl = input.originalPurchaseTotalBrl / input.soldQuantity;
  const feedAndCostsPerHeadBrl = input.feedAndCostsTotalBrl / input.soldQuantity;

  const historicalTotalCostBrl = input.originalPurchaseTotalBrl + input.feedAndCostsTotalBrl;
  const accountingProfitBrl = input.saleTotalBrl - historicalTotalCostBrl;
  const accountingProfitPerHeadBrl = accountingProfitBrl / input.soldQuantity;

  const sameQtyReplacementTotalBrl = input.soldQuantity * input.replacementPricePerHeadBrl;
  const replacementTotalBrl = input.replacementQuantity * input.replacementPricePerHeadBrl;

  // Fórmula principal: Lucro Livre = Venda - Comida/Custos - Reposição Hoje
  const freeProfitBrl =
    input.saleTotalBrl - input.feedAndCostsTotalBrl - replacementTotalBrl;
  const freeProfitPerHeadBrl = freeProfitBrl / input.soldQuantity;
  const freeProfitSameQtyBrl =
    input.saleTotalBrl - input.feedAndCostsTotalBrl - sameQtyReplacementTotalBrl;

  // Ponte contábil -> livre: retainedInHerdBrl + freeProfitBrl === accountingProfitBrl
  const retainedInHerdBrl = replacementTotalBrl - input.originalPurchaseTotalBrl;
  const priceDiffPerHeadBrl = input.replacementPricePerHeadBrl - originalPurchasePerHeadBrl;

  const availableAfterFeedBrl = input.saleTotalBrl - input.feedAndCostsTotalBrl;
  const maxHeadsWithAvailable =
    input.replacementPricePerHeadBrl > 0
      ? Math.floor(Math.max(0, availableAfterFeedBrl) / input.replacementPricePerHeadBrl)
      : 0;
  const leftoverAfterMaxHeadsBrl =
    input.replacementPricePerHeadBrl > 0
      ? Math.max(0, availableAfterFeedBrl) - maxHeadsWithAvailable * input.replacementPricePerHeadBrl
      : Math.max(0, availableAfterFeedBrl);

  const replacementSharePct =
    input.saleTotalBrl > 0 ? (replacementTotalBrl / input.saleTotalBrl) * 100 : 0;
  const feedSharePct =
    input.saleTotalBrl > 0 ? (input.feedAndCostsTotalBrl / input.saleTotalBrl) * 100 : 0;
  const freeProfitSharePct =
    input.saleTotalBrl > 0 ? (freeProfitBrl / input.saleTotalBrl) * 100 : 0;
  const roiHistoricalPct =
    historicalTotalCostBrl > 0 ? (accountingProfitBrl / historicalTotalCostBrl) * 100 : 0;

  return {
    input,
    perHead: {
      saleBrl: round2(salePerHeadBrl),
      originalPurchaseBrl: round2(originalPurchasePerHeadBrl),
      feedAndCostsBrl: round2(feedAndCostsPerHeadBrl),
      replacementBrl: round2(input.replacementPricePerHeadBrl),
      priceDiffBrl: round2(priceDiffPerHeadBrl),
      accountingProfitBrl: round2(accountingProfitPerHeadBrl),
      freeProfitBrl: round2(freeProfitPerHeadBrl),
    },
    totals: {
      saleTotalBrl: round2(input.saleTotalBrl),
      feedAndCostsTotalBrl: round2(input.feedAndCostsTotalBrl),
      originalPurchaseTotalBrl: round2(input.originalPurchaseTotalBrl),
      historicalTotalCostBrl: round2(historicalTotalCostBrl),
      accountingProfitBrl: round2(accountingProfitBrl),
      replacementQuantity: input.replacementQuantity,
      replacementTotalBrl: round2(replacementTotalBrl),
      sameQtyReplacementTotalBrl: round2(sameQtyReplacementTotalBrl),
      freeProfitBrl: round2(freeProfitBrl),
      freeProfitSameQtyBrl: round2(freeProfitSameQtyBrl),
      retainedInHerdBrl: round2(retainedInHerdBrl),
      availableAfterFeedBrl: round2(availableAfterFeedBrl),
    },
    buyingPower: {
      maxHeadsWithAvailable,
      leftoverAfterMaxHeadsBrl: round2(leftoverAfterMaxHeadsBrl),
      headsDeltaFromSold: maxHeadsWithAvailable - input.soldQuantity,
    },
    shares: {
      replacementPct: round2(replacementSharePct),
      feedPct: round2(feedSharePct),
      freeProfitPct: round2(freeProfitSharePct),
      roiHistoricalPct: round2(roiHistoricalPct),
      hasOriginalPurchase: input.originalPurchaseTotalBrl > 0,
    },
  };
}

export function buildLotClosureWhatsappText(calc) {
  const brl = (v) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const i = calc.input;
  const p = calc.perHead;
  const t = calc.totals;
  const bp = calc.buyingPower;

  const lines = [
    `*FECHAMENTO DE VENDA & REPOSIÇÃO (${i.soldQuantity} cab)*`,
    `• Fórmula: Lucro Livre = Venda − Comida/Custos − Reposição Hoje`,
    `• Venda do lote: ${brl(t.saleTotalBrl)} (${brl(p.saleBrl)}/cab)`,
    `• Comida e custos: ${brl(t.feedAndCostsTotalBrl)} (${brl(p.feedAndCostsBrl)}/cab)`,
    `• Reposição hoje (${t.replacementQuantity} cab × ${brl(i.replacementPricePerHeadBrl)}): ${brl(t.replacementTotalBrl)}`,
    `• *Lucro Livre no Bolso:* ${brl(t.freeProfitBrl)} (${brl(p.freeProfitBrl)}/cab)`,
  ];

  if (calc.shares.hasOriginalPurchase) {
    const retLabel =
      t.retainedInHerdBrl >= 0
        ? `Retido no rebanho (alta reposição): ${brl(t.retainedInHerdBrl)}`
        : `Folga na reposição (mais barata): ${brl(Math.abs(t.retainedInHerdBrl))}`;
    lines.push(
      `• Lucro Contábil (compra antiga ${brl(t.originalPurchaseTotalBrl)}): ${brl(t.accountingProfitBrl)}`,
      `  ↳ ${retLabel} | Livre: ${brl(t.freeProfitBrl)}`
    );
  }

  if (i.replacementPricePerHeadBrl > 0) {
    lines.push(
      `• Sem sacar lucro (${brl(t.availableAfterFeedBrl)} após comida): compra até ${bp.maxHeadsWithAvailable} cab (sobra ${brl(bp.leftoverAfterMaxHeadsBrl)})`
    );
  }

  return lines.join("\n");
}

export function normalizeViabilityInput(raw = {}) {
  const base = { ...MY_FARM_PRESET, ...(raw || {}) };
  const initialWeightKg = Math.max(1, pos(base.initialWeightKg, 200));
  const finalWeightKg = Math.max(initialWeightKg, pos(base.finalWeightKg, 390));
  const recriaEndWeightKg = Math.min(
    finalWeightKg,
    Math.max(initialWeightKg, pos(base.recriaEndWeightKg, 330))
  );
  const nutritionMode = base.nutritionMode === "video_pv" ? "video_pv" : "daily_feed";

  return {
    name: String(base.name || "Simulação de Compra").trim() || "Simulação de Compra",
    nutritionMode,
    quantity: Math.max(1, Math.round(pos(base.quantity, 33))),
    pricePerHead: pos(base.pricePerHead, 3000),
    initialWeightKg,
    recriaEndWeightKg,
    finalWeightKg,
    gmdRecriaKgDay: Math.max(0.05, pos(base.gmdRecriaKgDay, 0.6)),
    gmdEngordaKgDay: Math.max(0.05, pos(base.gmdEngordaKgDay, 1.0)),
    landCostPerHeadMonth: pos(base.landCostPerHeadMonth, 15),
    otherExpensesPerHeadMonth: pos(base.otherExpensesPerHeadMonth, 3),
    recriaProductName: String(base.recriaProductName || "Proteinado 0,1% PV").trim(),
    recriaIntakePctPv: pos(base.recriaIntakePctPv, 0.1),
    recriaBagPriceBrl: pos(base.recriaBagPriceBrl, 80),
    recriaBagWeightKg: Math.max(1, pos(base.recriaBagWeightKg, 30)),
    engordaProductName: String(base.engordaProductName || "Prot. energ. 0,3% PV").trim(),
    engordaIntakePctPv: pos(base.engordaIntakePctPv, 0.3),
    engordaBagPriceBrl: pos(base.engordaBagPriceBrl, 70),
    engordaBagWeightKg: Math.max(1, pos(base.engordaBagWeightKg, 30)),
    feedKgPerHeadDay: pos(base.feedKgPerHeadDay, 0.5),
    feedPricePerKg: pos(base.feedPricePerKg, 1.55),
    silageKgPerHeadDay: pos(base.silageKgPerHeadDay, 4.0),
    silagePricePerKg: pos(base.silagePricePerKg, 0.5),
    arrobaPriceBrl: pos(base.arrobaPriceBrl, 390),
    carcassYieldPct: Math.min(65, Math.max(35, pos(base.carcassYieldPct, 50))),
    extraPerHeadBrl: pos(base.extraPerHeadBrl, 0),
    mortalityPct: Math.min(30, pos(base.mortalityPct, 0)),
    replacementPricePerHead:
      base.replacementPricePerHead === "" ||
      base.replacementPricePerHead === null ||
      base.replacementPricePerHead === undefined
        ? 0
        : pos(base.replacementPricePerHead, 0),
  };
}

export function calculateViability(rawInput = {}) {
  const input = normalizeViabilityInput(rawInput);

  // 1. Ganhos e tempos por fase
  const gainRecriaKg = Math.max(0, input.recriaEndWeightKg - input.initialWeightKg);
  const gainEngordaKg = Math.max(0, input.finalWeightKg - input.recriaEndWeightKg);
  const totalGainKg = gainRecriaKg + gainEngordaKg;

  const daysRecria = gainRecriaKg > 0 ? gainRecriaKg / input.gmdRecriaKgDay : 0;
  const daysEngorda = gainEngordaKg > 0 ? gainEngordaKg / input.gmdEngordaKgDay : 0;
  const totalDays = daysRecria + daysEngorda;
  const monthsRecria = daysRecria / 30;
  const monthsEngorda = daysEngorda / 30;
  const totalMonths = totalDays / 30;
  const weightedGmdKgDay = totalDays > 0 ? totalGainKg / totalDays : 0;

  // 2A. Suplementação estilo vídeo (% PV na recria e engorda)
  const avgWeightRecriaKg = (input.initialWeightKg + input.recriaEndWeightKg) / 2;
  const recriaDailyKg = avgWeightRecriaKg * (input.recriaIntakePctPv / 100);
  const recriaTotalKg = recriaDailyKg * daysRecria;
  const recriaCostPerKg = input.recriaBagPriceBrl / input.recriaBagWeightKg;
  const recriaSupCostPerHead = recriaTotalKg * recriaCostPerKg;
  const recriaSupCostPerMonth = monthsRecria > 0 ? recriaSupCostPerHead / monthsRecria : 0;

  const avgWeightEngordaKg = (input.recriaEndWeightKg + input.finalWeightKg) / 2;
  const engordaDailyKg = avgWeightEngordaKg * (input.engordaIntakePctPv / 100);
  const engordaTotalKg = engordaDailyKg * daysEngorda;
  const engordaCostPerKg = input.engordaBagPriceBrl / input.engordaBagWeightKg;
  const engordaSupCostPerHead = engordaTotalKg * engordaCostPerKg;
  const engordaSupCostPerMonth = monthsEngorda > 0 ? engordaSupCostPerHead / monthsEngorda : 0;

  // 2B. Trato diário da fazenda (Ração + Silagem)
  const feedDailyCostPerHead = input.feedKgPerHeadDay * input.feedPricePerKg;
  const feedMonthlyCostPerHead = feedDailyCostPerHead * 30;
  const feedTotalKgPerHead = input.feedKgPerHeadDay * totalDays;
  const feedTotalCostPerHead = feedDailyCostPerHead * totalDays;

  const silageDailyCostPerHead = input.silageKgPerHeadDay * input.silagePricePerKg;
  const silageMonthlyCostPerHead = silageDailyCostPerHead * 30;
  const silageTotalKgPerHead = input.silageKgPerHeadDay * totalDays;
  const silageTotalCostPerHead = silageDailyCostPerHead * totalDays;

  const dailyFeedTotalPerHeadDay = feedDailyCostPerHead + silageDailyCostPerHead;
  const dailyFeedTotalPerHeadMonth = dailyFeedTotalPerHeadDay * 30;
  const dailyFeedTotalCostPerHead = feedTotalCostPerHead + silageTotalCostPerHead;

  const totalNutritionCostPerHead =
    input.nutritionMode === "daily_feed"
      ? dailyFeedTotalCostPerHead
      : recriaSupCostPerHead + engordaSupCostPerHead;

  // 3. Custos fixos / mensais + extras
  const landCostPerHead = input.landCostPerHeadMonth * totalMonths;
  const otherExpensesPerHead = input.otherExpensesPerHeadMonth * totalMonths;
  const operationalCostPerHead =
    landCostPerHead + otherExpensesPerHead + totalNutritionCostPerHead + input.extraPerHeadBrl;
  const totalCostPerHead = input.pricePerHead + operationalCostPerHead;

  // 4. Arrobas, receita e lucro
  const yieldRatio = input.carcassYieldPct / 100;
  const initialArrobas = (input.initialWeightKg * yieldRatio) / 15;
  const finalArrobas = (input.finalWeightKg * yieldRatio) / 15;
  const arrobasProduced = Math.max(0, finalArrobas - initialArrobas);

  const grossRevenuePerHead = finalArrobas * input.arrobaPriceBrl;
  const effectiveRevenuePerHead = grossRevenuePerHead * (1 - input.mortalityPct / 100);
  const profitPerHead = effectiveRevenuePerHead - totalCostPerHead;

  // 5. Totais do lote e reposição (Lucro Livre = Venda - Custos - Reposição)
  const acquisitionTotalBrl = input.quantity * input.pricePerHead;
  const operationalTotalBrl = input.quantity * operationalCostPerHead;
  const totalInvestedBrl = input.quantity * totalCostPerHead;
  const totalRevenueBrl = input.quantity * effectiveRevenuePerHead;
  const totalProfitBrl = input.quantity * profitPerHead;

  const replacementPricePerHeadBrl =
    input.replacementPricePerHead > 0 ? input.replacementPricePerHead : input.pricePerHead;
  const replacementTotalLotBrl = input.quantity * replacementPricePerHeadBrl;
  const freeProfitPerHeadBrl =
    effectiveRevenuePerHead - operationalCostPerHead - replacementPricePerHeadBrl;
  const freeProfitLotBrl = freeProfitPerHeadBrl * input.quantity;
  const retainedInHerdLotBrl = (replacementPricePerHeadBrl - input.pricePerHead) * input.quantity;
  const hasCustomReplacement =
    input.replacementPricePerHead > 0 &&
    Math.abs(replacementPricePerHeadBrl - input.pricePerHead) >= 0.01;

  // 6. Indicadores de decisão para compra
  const buyPricePerKg = input.pricePerHead / input.initialWeightKg;
  const buyPricePerArroba = initialArrobas > 0 ? input.pricePerHead / initialArrobas : 0;
  const agioArrobaPct =
    input.arrobaPriceBrl > 0
      ? ((buyPricePerArroba - input.arrobaPriceBrl) / input.arrobaPriceBrl) * 100
      : 0;
  const costPerArrobaProduced =
    arrobasProduced > 0 ? operationalCostPerHead / arrobasProduced : 0;
  const breakEvenArrobaBrl =
    finalArrobas > 0 && 1 - input.mortalityPct / 100 > 0
      ? totalCostPerHead / (finalArrobas * (1 - input.mortalityPct / 100))
      : 0;

  const roiTotalPct = totalCostPerHead > 0 ? (profitPerHead / totalCostPerHead) * 100 : 0;
  const netMarginPct =
    effectiveRevenuePerHead > 0 ? (profitPerHead / effectiveRevenuePerHead) * 100 : 0;
  const monthlySimpleReturnPct = totalMonths > 0 ? roiTotalPct / totalMonths : 0;
  const monthlyCompoundReturnPct =
    totalCostPerHead > 0 && effectiveRevenuePerHead > 0 && totalMonths > 0
      ? (Math.pow(effectiveRevenuePerHead / totalCostPerHead, 1 / totalMonths) - 1) * 100
      : 0;

  // 7. Quanto pagar por cabeça para atingir retornos-alvo mensais
  const targetMonthlyRates = [0, 1.5, 2.5, 3.5, 4.0];
  const buyTargets = targetMonthlyRates.map((targetPct) => {
    const factor = totalMonths > 0 ? Math.pow(1 + targetPct / 100, totalMonths) : 1;
    const maxTotalCost = factor > 0 ? effectiveRevenuePerHead / factor : 0;
    const maxBuyPerHead = Math.max(0, maxTotalCost - operationalCostPerHead);
    const maxBuyPerKg = maxBuyPerHead / input.initialWeightKg;
    const maxBuyLot = maxBuyPerHead * input.quantity;
    return {
      targetMonthlyPct: targetPct,
      label: targetPct === 0 ? "Empate (0%/mês)" : `${targetPct.toFixed(1).replace(".", ",")}% ao mês`,
      maxBuyPerHead: round2(maxBuyPerHead),
      maxBuyPerKg: round2(maxBuyPerKg),
      maxBuyLot: round2(maxBuyLot),
      isBelowCurrent: input.pricePerHead <= maxBuyPerHead,
    };
  });

  // 8. Sensibilidade do preço da arroba
  const arrobaDeltas = [-50, -25, 0, 25, 50];
  const arrobaSensitivity = arrobaDeltas.map((delta) => {
    const price = Math.max(50, input.arrobaPriceBrl + delta);
    const revHead = finalArrobas * price * (1 - input.mortalityPct / 100);
    const profHead = revHead - totalCostPerHead;
    const profLot = profHead * input.quantity;
    const mCompound =
      totalCostPerHead > 0 && revHead > 0 && totalMonths > 0
        ? (Math.pow(revHead / totalCostPerHead, 1 / totalMonths) - 1) * 100
        : 0;
    return {
      delta,
      arrobaPriceBrl: round2(price),
      revenuePerHead: round2(revHead),
      profitPerHead: round2(profHead),
      profitLot: round2(profLot),
      monthlyCompoundPct: round2(mCompound),
    };
  });

  return {
    input,
    phases: {
      gainRecriaKg: round2(gainRecriaKg),
      gainEngordaKg: round2(gainEngordaKg),
      totalGainKg: round2(totalGainKg),
      daysRecria: Math.round(daysRecria),
      daysEngorda: Math.round(daysEngorda),
      totalDays: Math.round(totalDays),
      monthsRecria: round2(monthsRecria),
      monthsEngorda: round2(monthsEngorda),
      totalMonths: round2(totalMonths),
      weightedGmdKgDay: round3(weightedGmdKgDay),
    },
    nutrition: {
      mode: input.nutritionMode,
      avgWeightRecriaKg: round2(avgWeightRecriaKg),
      recriaDailyKg: round3(recriaDailyKg),
      recriaTotalKg: round2(recriaTotalKg),
      recriaCostPerKg: round2(recriaCostPerKg),
      recriaSupCostPerHead: round2(recriaSupCostPerHead),
      recriaSupCostPerMonth: round2(recriaSupCostPerMonth),
      avgWeightEngordaKg: round2(avgWeightEngordaKg),
      engordaDailyKg: round3(engordaDailyKg),
      engordaTotalKg: round2(engordaTotalKg),
      engordaCostPerKg: round2(engordaCostPerKg),
      engordaSupCostPerHead: round2(engordaSupCostPerHead),
      engordaSupCostPerMonth: round2(engordaSupCostPerMonth),
      recriaBagsLot: Math.ceil((recriaTotalKg * input.quantity) / input.recriaBagWeightKg),
      engordaBagsLot: Math.ceil((engordaTotalKg * input.quantity) / input.engordaBagWeightKg),
      // Meu Trato (Ração + Silagem)
      feedDailyCostPerHead: round3(feedDailyCostPerHead),
      feedMonthlyCostPerHead: round2(feedMonthlyCostPerHead),
      feedTotalKgPerHead: round2(feedTotalKgPerHead),
      feedTotalCostPerHead: round2(feedTotalCostPerHead),
      feedTotalKgLot: round2(feedTotalKgPerHead * input.quantity),
      silageDailyCostPerHead: round3(silageDailyCostPerHead),
      silageMonthlyCostPerHead: round2(silageMonthlyCostPerHead),
      silageTotalKgPerHead: round2(silageTotalKgPerHead),
      silageTotalCostPerHead: round2(silageTotalCostPerHead),
      silageTotalTonsLot: round2((silageTotalKgPerHead * input.quantity) / 1000),
      dailyFeedTotalPerHeadDay: round3(dailyFeedTotalPerHeadDay),
      dailyFeedTotalPerHeadMonth: round2(dailyFeedTotalPerHeadMonth),
      dailyFeedTotalCostPerHead: round2(dailyFeedTotalCostPerHead),
      totalSupCostPerHead: round2(totalNutritionCostPerHead),
      totalSupKgLot: round2(
        (input.nutritionMode === "daily_feed"
          ? feedTotalKgPerHead + silageTotalKgPerHead
          : recriaTotalKg + engordaTotalKg) * input.quantity
      ),
    },
    perHead: {
      purchaseBrl: round2(input.pricePerHead),
      landCostBrl: round2(landCostPerHead),
      otherExpensesBrl: round2(otherExpensesPerHead),
      supplementationBrl: round2(totalNutritionCostPerHead),
      extraBrl: round2(input.extraPerHeadBrl),
      operationalCostBrl: round2(operationalCostPerHead),
      totalCostBrl: round2(totalCostPerHead),
      initialArrobas: round2(initialArrobas),
      finalArrobas: round2(finalArrobas),
      arrobasProduced: round2(arrobasProduced),
      grossRevenueBrl: round2(grossRevenuePerHead),
      effectiveRevenueBrl: round2(effectiveRevenuePerHead),
      profitBrl: round2(profitPerHead),
    },
    lot: {
      acquisitionTotalBrl: round2(acquisitionTotalBrl),
      operationalTotalBrl: round2(operationalTotalBrl),
      totalInvestedBrl: round2(totalInvestedBrl),
      totalRevenueBrl: round2(totalRevenueBrl),
      totalProfitBrl: round2(totalProfitBrl),
    },
    replacement: {
      hasCustomReplacement,
      pricePerHeadBrl: round2(replacementPricePerHeadBrl),
      totalLotBrl: round2(replacementTotalLotBrl),
      freeProfitPerHeadBrl: round2(freeProfitPerHeadBrl),
      freeProfitLotBrl: round2(freeProfitLotBrl),
      retainedInHerdLotBrl: round2(retainedInHerdLotBrl),
    },
    metrics: {
      buyPricePerKg: round2(buyPricePerKg),
      buyPricePerArroba: round2(buyPricePerArroba),
      agioArrobaPct: round2(agioArrobaPct),
      costPerArrobaProduced: round2(costPerArrobaProduced),
      breakEvenArrobaBrl: round2(breakEvenArrobaBrl),
      roiTotalPct: round2(roiTotalPct),
      netMarginPct: round2(netMarginPct),
      monthlySimpleReturnPct: round2(monthlySimpleReturnPct),
      monthlyCompoundReturnPct: round2(monthlyCompoundReturnPct),
    },
    buyTargets,
    arrobaSensitivity,
  };
}

export function buildViabilityWhatsappText(calc) {
  const brl = (v) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const num = (v, d = 2) => Number(v || 0).toFixed(d).replace(".", ",");
  const i = calc.input;
  const p = calc.phases;
  const n = calc.nutrition;
  const h = calc.perHead;
  const l = calc.lot;
  const m = calc.metrics;

  const dietLine =
    i.nutritionMode === "daily_feed"
      ? `• Trato diário: Ração ${num(i.feedKgPerHeadDay, 2)} kg/d (${brl(i.feedPricePerKg)}/kg) + Silagem ${num(i.silageKgPerHeadDay, 1)} kg/d (${brl(i.silagePricePerKg)}/kg) = ${brl(n.dailyFeedTotalPerHeadDay)}/cab/d (${brl(n.dailyFeedTotalPerHeadMonth)}/mês)`
      : `• Suplementação (% PV): ${i.recriaProductName} (${brl(n.recriaSupCostPerHead)}) + ${i.engordaProductName} (${brl(n.engordaSupCostPerHead)})`;

  return [
    `*SIMULAÇÃO COMPRA DE BEZERRO — ${i.name}*`,
    `• Lote: ${i.quantity} cabeças × ${brl(i.pricePerHead)} = ${brl(l.acquisitionTotalBrl)}`,
    `• Peso: ${num(i.initialWeightKg, 0)} kg → ${num(i.finalWeightKg, 0)} kg (Recria até ${num(i.recriaEndWeightKg, 0)} kg)`,
    `• Preço compra: ${brl(m.buyPricePerKg)}/kg vivo (${brl(m.buyPricePerArroba)}/@)`,
    `• Desempenho: GMD Recria ${num(i.gmdRecriaKgDay, 3)} kg/d | Engorda ${num(i.gmdEngordaKgDay, 3)} kg/d | Tempo: ${num(p.totalMonths, 1)} meses (${p.totalDays} d)`,
    dietLine,
    `• Custos/cab: Terra ${brl(h.landCostBrl)} + Alimentação ${brl(h.supplementationBrl)} + Outras ${brl(h.otherExpensesBrl)}${h.extraBrl > 0 ? ` + Extras ${brl(h.extraBrl)}` : ""} = ${brl(h.operationalCostBrl)}`,
    `• Custo total/cab: ${brl(h.totalCostBrl)} (Lote: ${brl(l.totalInvestedBrl)})`,
    `• Venda: ${num(h.finalArrobas, 2)} @ (RC ${num(i.carcassYieldPct, 0)}%) × ${brl(i.arrobaPriceBrl)}/@ = ${brl(h.effectiveRevenueBrl)}/cab`,
    `• *Lucro/cab:* ${brl(h.profitBrl)} | *Lucro Lote:* ${brl(l.totalProfitBrl)}`,
    ...(calc.replacement?.hasCustomReplacement
      ? [
          `• *Lucro Livre (repondo a ${brl(calc.replacement.pricePerHeadBrl)}/cab):* ${brl(calc.replacement.freeProfitPerHeadBrl)}/cab | Lote: ${brl(calc.replacement.freeProfitLotBrl)}`,
        ]
      : []),
    `• *Retorno:* ${num(m.monthlyCompoundReturnPct, 2)}%/mês (ROI ${num(m.roiTotalPct, 1)}%) | *Equilíbrio:* ${brl(m.breakEvenArrobaBrl)}/@`,
  ].join("\n");
}
