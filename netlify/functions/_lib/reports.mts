import {
  findBulaForMed,
  normalizeText,
  type ClinicalAlert,
} from "../../../shared/clinical-data.mts";
import {
  addDaysIsoDate,
  escapeCsvCell,
  getHudBarCapacity,
  round2,
  todayIsoDate,
} from "./http.mts";
import type {
  AnimalRecord,
  FarmDatabase,
  LotRecord,
  MedRecord,
  MovementRecord,
  PaddockRecord,
  SanitaryEventRecord,
  TreatmentDoseRecord,
  TreatmentRecord,
} from "./types.mts";

export function findMedByIdOrName(
  meds: MedRecord[],
  id?: string | null,
  name?: string | null
): MedRecord | undefined {
  if (id) {
    const exact = meds.find((m) => m.id === id);
    if (exact) return exact;
  }
  if (name) {
    const q = normalizeText(name);
    if (!q) return undefined;
    const activeMeds = meds.filter((m) => m.active !== false);
    const exactName = activeMeds.find((m) => normalizeText(m.name) === q);
    if (exactName) return exactName;

    // Prefere o frasco com maior saldo caso haja duplicata (ex: dois Tormicina LA)
    const partial = activeMeds
      .filter((m) => normalizeText(m.name).includes(q) || q.includes(normalizeText(m.name)))
      .sort((a, b) => b.current - a.current);
    if (partial.length > 0) return partial[0];

    // Match pela chave da bula (ex: "dipirona" -> "Analget (Dipirona 50%)", "enrofloxaxina" -> "Floxiclin")
    const bula = findBulaForMed(name);
    if (bula) {
      const byBula = activeMeds
        .filter((m) => m.bulaKey === bula.key || findBulaForMed(m.name)?.key === bula.key)
        .sort((a, b) => b.current - a.current);
      if (byBula.length > 0) return byBula[0];
    }

    // Match aproximado por prefixo/similaridade para pequenos erros de digitação ou áudio
    const qPrefix = q.slice(0, 6);
    if (qPrefix.length >= 4) {
      const fuzzy = activeMeds
        .filter((m) => {
          const mn = normalizeText(m.name);
          return mn.startsWith(qPrefix) || q.startsWith(mn.slice(0, Math.min(6, mn.length)));
        })
        .sort((a, b) => b.current - a.current);
      if (fuzzy.length > 0) return fuzzy[0];
    }
  }
  return undefined;
}

export function findAnimalByIdOrTag(
  animals: AnimalRecord[],
  id?: string | null,
  tag?: string | null
): AnimalRecord | undefined {
  if (id) {
    const byId = animals.find((a) => a.id === id);
    if (byId) return byId;
  }
  if (tag) {
    const q = normalizeText(tag).replace(/^brinco\s*/i, "").replace(/^bezerro\s*/i, "").replace(/^vaca\s*/i, "").replace(/^boi\s*/i, "").trim();
    if (!q) return undefined;
    const byTag = animals.find((a) => normalizeText(a.tagCode) === q);
    if (byTag) return byTag;
    const byName = animals.find((a) => a.name && normalizeText(a.name).includes(q));
    if (byName) return byName;
  }
  return undefined;
}

export function findLotByIdOrName(
  lots: LotRecord[],
  id?: string | null,
  name?: string | null
): LotRecord | undefined {
  if (id) {
    const byId = lots.find((l) => l.id === id);
    if (byId) return byId;
  }
  if (name) {
    const q = normalizeText(name);
    if (!q) return undefined;
    const exact = lots.find((l) => normalizeText(l.name) === q);
    if (exact) return exact;
    return lots.find((l) => normalizeText(l.name).includes(q) || q.includes(normalizeText(l.name)));
  }
  return undefined;
}

export function findPaddockByIdOrName(
  paddocks: PaddockRecord[],
  id?: string | null,
  name?: string | null
): PaddockRecord | undefined {
  if (id) {
    const byId = paddocks.find((p) => p.id === id);
    if (byId) return byId;
  }
  if (name) {
    const q = normalizeText(name);
    if (!q) return undefined;
    const exact = paddocks.find((p) => normalizeText(p.name) === q);
    if (exact) return exact;
    return paddocks.find((p) => normalizeText(p.name).includes(q) || q.includes(normalizeText(p.name)));
  }
  return undefined;
}

export function isLowStockMed(m: MedRecord): boolean {
  if (m.active === false) return false;
  const hudCap = getHudBarCapacity(m.current);
  const pct = hudCap > 0 ? (m.current / hudCap) * 100 : 0;
  return m.current <= m.minStockMl || pct <= 20;
}

export function computeSanitaryStatus(ev: SanitaryEventRecord, today: string): SanitaryEventRecord {
  if (ev.status === "scheduled" && ev.dueDate && ev.dueDate < today) {
    return { ...ev, status: "overdue" };
  }
  return ev;
}

export interface ActiveWithdrawalItem {
  treatmentId: string;
  animalId: string | null;
  animalLabel: string;
  lotId: string | null;
  lotName: string;
  disease: string;
  slaughterWithdrawalUntil: string | null;
  slaughterDaysLeft: number;
  milkWithdrawalUntil: string | null;
  milkDaysLeft: number;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso.slice(0, 10)}T12:00:00Z`).getTime();
  const b = new Date(`${toIso.slice(0, 10)}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function buildActiveWithdrawals(
  treatments: TreatmentRecord[],
  animals: AnimalRecord[],
  lots: LotRecord[]
): ActiveWithdrawalItem[] {
  const today = todayIsoDate();
  const animalMap = new Map(animals.map((a) => [a.id, a]));
  const lotMap = new Map(lots.map((l) => [l.id, l]));
  const items: ActiveWithdrawalItem[] = [];

  for (const t of treatments) {
    const slaughterActive = Boolean(t.slaughterWithdrawalUntil && t.slaughterWithdrawalUntil >= today);
    const milkActive = Boolean(t.milkWithdrawalUntil && t.milkWithdrawalUntil >= today);
    if (!slaughterActive && !milkActive) continue;

    const animal = t.animalId ? animalMap.get(t.animalId) : undefined;
    const lot = t.lotId ? lotMap.get(t.lotId) : (animal?.lotId ? lotMap.get(animal.lotId) : undefined);

    items.push({
      treatmentId: t.id,
      animalId: t.animalId,
      animalLabel: animal ? `${animal.tagCode}${animal.name ? ` (${animal.name})` : ""}` : "Sem brinco",
      lotId: lot?.id ?? t.lotId ?? null,
      lotName: lot?.name ?? "-",
      disease: t.disease,
      slaughterWithdrawalUntil: slaughterActive ? t.slaughterWithdrawalUntil : null,
      slaughterDaysLeft: slaughterActive && t.slaughterWithdrawalUntil ? daysBetween(today, t.slaughterWithdrawalUntil) : 0,
      milkWithdrawalUntil: milkActive ? t.milkWithdrawalUntil : null,
      milkDaysLeft: milkActive && t.milkWithdrawalUntil ? daysBetween(today, t.milkWithdrawalUntil) : 0,
    });
  }

  return items.sort((a, b) => b.slaughterDaysLeft - a.slaughterDaysLeft);
}

export function buildAgendaSummary(db: FarmDatabase, backend: "postgres" | "blobs", daysAhead = 7) {
  const today = todayIsoDate();
  const horizon = addDaysIsoDate(today, daysAhead);
  const expireHorizon = addDaysIsoDate(today, 30);

  const animalMap = new Map(db.animals.map((a) => [a.id, a]));
  const lotMap = new Map(db.lots.map((l) => [l.id, l]));
  const treatmentMap = new Map(db.treatments.map((t) => [t.id, t]));

  const pendingDosesToday: Array<TreatmentDoseRecord & { disease: string; animalLabel: string; lotName: string }> = [];
  const overdueDoses: Array<TreatmentDoseRecord & { disease: string; animalLabel: string; lotName: string }> = [];

  for (const d of db.treatmentDoses) {
    if (d.status !== "pending") continue;
    const dDate = d.scheduledFor.slice(0, 10);
    const tr = treatmentMap.get(d.treatmentId);
    if (!tr || tr.status !== "active") continue;
    const animal = tr.animalId ? animalMap.get(tr.animalId) : undefined;
    const lot = tr.lotId ? lotMap.get(tr.lotId) : (animal?.lotId ? lotMap.get(animal.lotId) : undefined);
    const enriched = {
      ...d,
      disease: tr.disease,
      animalLabel: animal ? `${animal.tagCode}${animal.name ? ` (${animal.name})` : ""}` : "Geral",
      lotName: lot?.name ?? "-",
    };
    if (dDate < today) overdueDoses.push(enriched);
    else if (dDate <= horizon) pendingDosesToday.push(enriched);
  }

  const sanitaryComputed = db.sanitaryEvents.map((e) => computeSanitaryStatus(e, today));
  const overdueSanitary = sanitaryComputed.filter((e) => e.status === "overdue");
  const upcomingSanitary = sanitaryComputed.filter(
    (e) => e.status === "scheduled" && e.dueDate >= today && e.dueDate <= horizon
  );

  const activeWithdrawals = buildActiveWithdrawals(db.treatments, db.animals, db.lots);
  const lowStockMeds = db.medications.filter(isLowStockMed);
  const expiringSoonMeds = db.medications.filter(
    (m) => m.active !== false && m.expiresAt && m.expiresAt <= expireHorizon
  );

  return {
    today,
    horizon,
    storageBackend: backend,
    counts: {
      overdueDoses: overdueDoses.length,
      pendingDosesToday: pendingDosesToday.length,
      overdueSanitary: overdueSanitary.length,
      upcomingSanitary: upcomingSanitary.length,
      activeWithdrawals: activeWithdrawals.length,
      lowStockMeds: lowStockMeds.length,
      expiringSoonMeds: expiringSoonMeds.length,
    },
    overdueDoses,
    pendingDosesToday,
    overdueSanitary,
    upcomingSanitary,
    activeWithdrawals,
    lowStockMeds,
    expiringSoonMeds,
  };
}

export function buildFinanceReport(
  db: FarmDatabase,
  opts: { month?: string } = {}
) {
  const monthFilter = opts.month && /^\d{4}-\d{2}$/.test(opts.month) ? opts.month : todayIsoDate().slice(0, 7);
  const today = todayIsoDate();
  const expireHorizon = addDaysIsoDate(today, 30);

  const validMovs = db.movements.filter((m) => !m.reverted);
  const monthMovs = validMovs.filter((m) => m.occurredAt.slice(0, 7) === monthFilter);

  const monthlySpendPurchases = round2(
    monthMovs.filter((m) => m.type === "IN").reduce((s, m) => s + (m.totalCostBrl || 0), 0)
  );
  const monthlySpendApplied = round2(
    monthMovs.filter((m) => m.type === "OUT").reduce((s, m) => s + (m.totalCostBrl || 0), 0)
  );
  const monthlySanitaryCost = round2(
    db.sanitaryEvents
      .filter((e) => e.completedAt && e.completedAt.slice(0, 7) === monthFilter)
      .reduce((s, e) => s + (e.costBrl || 0), 0)
  );

  const inventoryValueBrl = round2(
    db.medications
      .filter((m) => m.active !== false)
      .reduce((s, m) => s + Math.max(0, m.current) * Math.max(0, m.costPerMl || 0), 0)
  );

  const byDiseaseMap = new Map<string, { disease: string; costBrl: number; mlTotal: number; applications: number }>();
  const byCategoryMap = new Map<string, { category: string; costBrl: number; mlTotal: number; applications: number }>();

  for (const m of monthMovs) {
    if (m.type !== "OUT") continue;
    const disease = (m.diseaseReason || "Não especificado").trim();
    const dEntry = byDiseaseMap.get(disease) || { disease, costBrl: 0, mlTotal: 0, applications: 0 };
    dEntry.costBrl = round2(dEntry.costBrl + (m.totalCostBrl || 0));
    dEntry.mlTotal = round2(dEntry.mlTotal + Math.abs(m.deltaMl));
    dEntry.applications++;
    byDiseaseMap.set(disease, dEntry);

    const bula = findBulaForMed(m.medicationName);
    const cat = bula?.category || "Outros";
    const cEntry = byCategoryMap.get(cat) || { category: cat, costBrl: 0, mlTotal: 0, applications: 0 };
    cEntry.costBrl = round2(cEntry.costBrl + (m.totalCostBrl || 0));
    cEntry.mlTotal = round2(cEntry.mlTotal + Math.abs(m.deltaMl));
    cEntry.applications++;
    byCategoryMap.set(cat, cEntry);
  }

  const animalMap = new Map(db.animals.map((a) => [a.id, a]));
  const treatmentCosts = [...db.treatments]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 30)
    .map((t) => {
      const a = t.animalId ? animalMap.get(t.animalId) : undefined;
      return {
        id: t.id,
        disease: t.disease,
        animalLabel: a ? `${a.tagCode}${a.name ? ` (${a.name})` : ""}` : "Geral/Lote",
        startedAt: t.startedAt,
        status: t.status,
        totalCostBrl: round2(t.totalCostBrl || 0),
      };
    });

  const shoppingList = db.medications
    .filter((m) => isLowStockMed(m) || (m.expiresAt && m.expiresAt <= expireHorizon))
    .map((m) => {
      const suggestedMl = Math.max(m.capacity, m.minStockMl * 2, 100);
      const estCost = m.costPerMl > 0 ? round2(suggestedMl * m.costPerMl) : 0;
      const reason =
        m.expiresAt && m.expiresAt <= today
          ? "VENCIDO"
          : m.expiresAt && m.expiresAt <= expireHorizon
            ? `Vence em ${m.expiresAt}`
            : "Estoque baixo";
      return {
        id: m.id,
        name: m.name,
        currentMl: m.current,
        capacityMl: m.capacity,
        minStockMl: m.minStockMl,
        reason,
        suggestedBuyMl: suggestedMl,
        estimatedCostBrl: estCost,
      };
    });

  const whatsappLines: string[] = [
    `*LISTA DE REPOSIÇÃO — FARMÁCIA VETERINÁRIA*`,
    `Data: ${today.split("-").reverse().join("/")}`,
    `Mês (${monthFilter}): R$ ${monthlySpendApplied.toFixed(2).replace(".", ",")} aplicados | R$ ${monthlySpendPurchases.toFixed(2).replace(".", ",")} em compras`,
    `Capital em estoque: R$ ${inventoryValueBrl.toFixed(2).replace(".", ",")}`,
    ``,
  ];

  if (shoppingList.length === 0) {
    whatsappLines.push("Nenhum item precisando de reposição no momento.");
  } else {
    whatsappLines.push(`*Itens para repor (${shoppingList.length}):*`);
    for (const s of shoppingList) {
      const est = s.estimatedCostBrl > 0 ? ` (~R$ ${s.estimatedCostBrl.toFixed(2).replace(".", ",")})` : "";
      whatsappLines.push(`- ${s.name}: atual ${s.currentMl} ml / ${s.capacityMl} ml (${s.reason}) -> comprar ${s.suggestedBuyMl} ml${est}`);
    }
  }

  return {
    month: monthFilter,
    summary: {
      monthlySpendPurchases,
      monthlySpendApplied,
      monthlySanitaryCost,
      inventoryValueBrl,
      shoppingCount: shoppingList.length,
    },
    byDisease: [...byDiseaseMap.values()].sort((a, b) => b.costBrl - a.costBrl),
    byCategory: [...byCategoryMap.values()].sort((a, b) => b.costBrl - a.costBrl),
    treatmentCosts,
    shoppingList,
    whatsappText: whatsappLines.join("\n"),
  };
}

export function buildFinanceCsv(db: FarmDatabase, report: ReturnType<typeof buildFinanceReport>): string {
  const lines: string[] = [];
  lines.push(["SECAO", "ITEM", "TIPO/MOTIVO", "QTD/ML", "CUSTO_BRL", "DATA/STATUS"].map(escapeCsvCell).join(";"));
  lines.push(["RESUMO", "Capital em Estoque", "Farmacia", "", report.summary.inventoryValueBrl.toFixed(2), report.month].map(escapeCsvCell).join(";"));
  lines.push(["RESUMO", "Gasto Aplicado (mes)", "Saidas OUT", "", report.summary.monthlySpendApplied.toFixed(2), report.month].map(escapeCsvCell).join(";"));
  lines.push(["RESUMO", "Compras (mes)", "Entradas IN", "", report.summary.monthlySpendPurchases.toFixed(2), report.month].map(escapeCsvCell).join(";"));

  for (const s of report.shoppingList) {
    lines.push(["COMPRAS", s.name, s.reason, s.suggestedBuyMl, s.estimatedCostBrl.toFixed(2), `${s.currentMl}/${s.capacityMl} ml`].map(escapeCsvCell).join(";"));
  }

  for (const d of report.byDisease) {
    lines.push(["DOENCA", d.disease, `${d.applications} aplic.`, d.mlTotal, d.costBrl.toFixed(2), report.month].map(escapeCsvCell).join(";"));
  }

  for (const m of db.movements.filter((x) => !x.reverted).slice(0, 500)) {
    lines.push([
      "MOVIMENTO",
      m.medicationName,
      `${m.type} (${m.diseaseReason || m.source})`,
      m.deltaMl,
      (m.totalCostBrl || 0).toFixed(2),
      m.occurredAt.slice(0, 16).replace("T", " "),
    ].map(escapeCsvCell).join(";"));
  }

  return lines.join("\r\n");
}

export function mergeAlerts(base: ClinicalAlert[], extra: ClinicalAlert[]): ClinicalAlert[] {
  const seen = new Set<string>();
  const out: ClinicalAlert[] = [];
  for (const a of [...base, ...extra]) {
    if (seen.has(a.code)) continue;
    seen.add(a.code);
    out.push(a);
  }
  return out;
}
