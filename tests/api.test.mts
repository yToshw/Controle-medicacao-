import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Context } from "@netlify/functions";
import agendaHandler from "../netlify/functions/agenda.mts";
import aiHandler from "../netlify/functions/ai.mts";
import authHandler from "../netlify/functions/auth.mts";
import formulasHandler from "../netlify/functions/formulas.mts";
import herdHandler from "../netlify/functions/herd.mts";
import medsHandler from "../netlify/functions/meds.mts";
import movementsHandler from "../netlify/functions/movements.mts";
import reportsHandler from "../netlify/functions/reports.mts";
import sanitaryHandler from "../netlify/functions/sanitary.mts";
import treatmentsHandler from "../netlify/functions/treatments.mts";
import {
  disableMemoryStoreForTests,
  enableMemoryStoreForTests,
} from "../netlify/functions/_lib/store.mts";
import { birthDateFromAgeMonths } from "../netlify/functions/_lib/http.mts";
import {
  applySnapshotToState,
  enqueueOfflineOp,
  filterMovementsLocally,
  flushOfflineQueue,
  isNetworkError,
  loadOfflineQueue,
  loadOfflineSnapshot,
  makeLocalId,
  recomputeLocalAgenda,
  saveOfflineSnapshot,
} from "../public/js/offline.js";
import {
  ageMonthsFromBirthDate,
  formatAgeMonths,
  getHudBarCapacity,
  getStatus,
  moveTabInOrder,
  normalizeTabOrder,
} from "../public/js/utils.js";
import {
  buildEmbarqueWhatsappText,
  buildSigenBrackets,
} from "../public/js/views/herd.js";
import {
  buildLotClosureWhatsappText,
  buildViabilityWhatsappText,
  calculateLotClosure,
  calculateViability,
  LOT_CLOSURE_DEFAULT,
  MY_FARM_PRESET,
  parseFlexibleNumber,
  VIDEO_BASE_PRESET,
} from "../public/js/viability-calc.js";
import {
  calculateFormulaItemDose,
  checkClinicalAlerts,
  FORMULAS,
} from "../shared/clinical-data.mts";

const BASE = "https://controle-de-medicacao.netlify.app";

function makeCtx(params: Record<string, string> = {}): Context {
  return {
    params,
    deploy: { context: "production" },
  } as unknown as Context;
}

function makeReq(
  path: string,
  opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
): Request {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  return new Request(`${BASE}${path}`, {
    method: opts.method || "GET",
    headers,
    body,
  });
}

describe("Fazenda & Farmácia Veterinária API v2", () => {
  const prevPin = process.env.APP_PIN;
  const prevToken = process.env.API_BOT_TOKEN;
  const prevSecret = process.env.AUTH_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.NETLIFY_DB_URL;
    process.env.APP_PIN = "4321";
    process.env.API_BOT_TOKEN = "bot-secret-token-123";
    process.env.AUTH_SECRET = "test-hmac-secret-xyz";
    enableMemoryStoreForTests();
  });

  afterEach(() => {
    disableMemoryStoreForTests();
    if (prevPin === undefined) delete process.env.APP_PIN;
    else process.env.APP_PIN = prevPin;
    if (prevToken === undefined) delete process.env.API_BOT_TOKEN;
    else process.env.API_BOT_TOKEN = prevToken;
    if (prevSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prevSecret;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  });

  it("bloqueia sem credencial, aceita Bearer bot token e cookie de sessão PIN", async () => {
    const unauth = await medsHandler(makeReq("/api/meds"), makeCtx());
    assert.equal(unauth.status, 401);

    const badPin = await authHandler(
      makeReq("/api/auth/login", { method: "POST", body: { pin: "0000" } }),
      makeCtx()
    );
    assert.equal(badPin.status, 401);

    const loginRes = await authHandler(
      makeReq("/api/auth/login", { method: "POST", body: { pin: "4321" } }),
      makeCtx()
    );
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get("set-cookie") || "";
    assert.match(setCookie, /fazenda_session=/);
    assert.match(setCookie, /HttpOnly/i);
    const cookieHeader = setCookie.split(";")[0];

    const meRes = await authHandler(
      makeReq("/api/auth/me", { headers: { Cookie: cookieHeader } }),
      makeCtx()
    );
    const meJson = await meRes.json();
    assert.equal(meJson.authenticated, true);
    assert.equal(meJson.authRequired, true);

    const cookieMeds = await medsHandler(
      makeReq("/api/meds", { headers: { Cookie: cookieHeader } }),
      makeCtx()
    );
    assert.equal(cookieMeds.status, 200);

    const botMeds = await medsHandler(
      makeReq("/api/meds", { headers: { Authorization: "Bearer bot-secret-token-123" } }),
      makeCtx()
    );
    assert.equal(botMeds.status, 200);
    const data = await botMeds.json();
    assert.ok(Array.isArray(data.meds) && data.meds.length >= 15);
    assert.equal(data.storageBackend, "blobs");
  });

  it("migra dados legados e mantém compatibilidade com PUT /api/meds", async () => {
    enableMemoryStoreForTests([
      { id: "leg-1", name: "Floxiclin", current: 75, capacity: 100, note: "Legado" },
    ]);
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };

    const getRes = await medsHandler(makeReq("/api/meds", { headers: authHeader }), makeCtx());
    const getData = await getRes.json();
    assert.equal(getData.meds.length, 1);
    assert.equal(getData.meds[0].name, "Floxiclin");
    assert.equal(getData.meds[0].current, 75);

    const putRes = await medsHandler(
      makeReq("/api/meds", {
        method: "PUT",
        headers: authHeader,
        body: { meds: [{ id: "leg-1", name: "Floxiclin", current: 65, capacity: 100 }] },
      }),
      makeCtx()
    );
    assert.equal(putRes.status, 200);

    const movRes = await movementsHandler(makeReq("/api/movements", { headers: authHeader }), makeCtx());
    const movData = await movRes.json();
    assert.equal(movData.movements.length, 1);
    assert.equal(movData.movements[0].deltaMl, -10);
  });

  it("rebanho CRUD, pesagem com GMD e mudança de piquete", async () => {
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };

    const p1Res = await herdHandler(
      makeReq("/api/paddocks", { method: "POST", headers: authHeader, body: { name: "Piquete 1", areaHa: 10, capacityHeads: 25 } }),
      makeCtx()
    );
    const p2Res = await herdHandler(
      makeReq("/api/paddocks", { method: "POST", headers: authHeader, body: { name: "Piquete 5", areaHa: 15, capacityHeads: 30 } }),
      makeCtx()
    );
    assert.equal(p1Res.status, 201);
    const { paddock: p1 } = await p1Res.json();
    const { paddock: p2 } = await p2Res.json();

    const lotRes = await herdHandler(
      makeReq("/api/lots", { method: "POST", headers: authHeader, body: { name: "Lote 2", paddockId: p1.id, headCount: 20, avgWeightKg: 280 } }),
      makeCtx()
    );
    assert.equal(lotRes.status, 201);
    const { lot } = await lotRes.json();

    const aniRes = await herdHandler(
      makeReq("/api/animals", {
        method: "POST",
        headers: authHeader,
        body: { tagCode: "14", name: "Mimosa", category: "Vaca", sex: "F", isPregnant: true, lotId: lot.id, lastWeightKg: 300 },
      }),
      makeCtx()
    );
    assert.equal(aniRes.status, 201);
    const { animal } = await aniRes.json();

    // Primeira pesagem em 2026-01-01 e segunda em 2026-01-31 (+30 kg em 30 dias = 1.0 kg/dia)
    await herdHandler(
      makeReq("/api/weighings", { method: "POST", headers: authHeader, body: { animalId: animal.id, weightKg: 300, weighedAt: "2026-01-01" } }),
      makeCtx()
    );
    const w2Res = await herdHandler(
      makeReq("/api/weighings", { method: "POST", headers: authHeader, body: { animalId: animal.id, weightKg: 330, weighedAt: "2026-01-31" } }),
      makeCtx()
    );
    assert.equal(w2Res.status, 201);
    const w2Data = await w2Res.json();
    assert.equal(w2Data.weighing.gmdKgDay, 1);

    const moveRes = await herdHandler(
      makeReq("/api/paddocks/move", { method: "POST", headers: authHeader, body: { lotId: lot.id, toPaddockId: p2.id } }),
      makeCtx()
    );
    assert.equal(moveRes.status, 201);
    const moveData = await moveRes.json();
    assert.equal(moveData.toPaddock.id, p2.id);

    // Shape exato enviado pelo bot do Discord (por nome)
    const moveByNameRes = await herdHandler(
      makeReq("/api/paddocks/move", { method: "POST", headers: authHeader, body: { lotName: "Lote 2", toPaddockName: "Piquete 1" } }),
      makeCtx()
    );
    assert.equal(moveByNameRes.status, 201);
    const moveByNameData = await moveByNameRes.json();
    assert.equal(moveByNameData.toPaddock.id, p1.id);
  });

  it("aplica combo com alertas clínicos, carência, doses futuras, reposição e undo único", async () => {
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };

    // Cadastra vaca prenhe brinco 99
    await herdHandler(
      makeReq("/api/animals", {
        method: "POST",
        headers: authHeader,
        body: { tagCode: "99", category: "Vaca", sex: "F", isPregnant: true, lastWeightKg: 400 },
      }),
      makeCtx()
    );

    // Repõe Izoot B12 para registrar preço e auto-escala
    const restockRes = await medsHandler(
      makeReq("/api/meds/restock", {
        method: "POST",
        headers: authHeader,
        body: { medicationName: "Izoot B12", addMl: 100, bottleVolumeMl: 100, bottlePriceBrl: 100, lotNumber: "L1" },
      }),
      makeCtx({ id: "restock" })
    );
    assert.equal(restockRes.status, 201);
    const restockData = await restockRes.json();
    assert.equal(restockData.med.costPerMl, 1);
    assert.ok(restockData.med.capacity >= restockData.med.current);

    // Aplica Pirosan + Izoot B12 + Perical + Tormicina LA + Dexa na vaca prenhe
    const applyRes = await medsHandler(
      makeReq("/api/meds/apply", {
        method: "POST",
        headers: authHeader,
        body: {
          items: [
            { medicationName: "Pirosan", doseMl: 10 },
            { medicationName: "Izoot B12", doseMl: 10 },
            { medicationName: "Perical B12", doseMl: 20 },
            { medicationName: "Tormicina LA", doseMl: 15 },
            { medicationName: "Dexa", doseMl: 5 },
          ],
          animalTag: "99",
          disease: "TPB teste",
          durationDays: 3,
          source: "discord_audio",
        },
      }),
      makeCtx({ id: "apply" })
    );
    assert.equal(applyRes.status, 201);
    const applyData = await applyRes.json();

    assert.ok(applyData.alerts.some((a: { code: string; title: string; message: string }) => /DIMINAZENO|IMIDOCARB|PIROSAN|IZOOT/i.test(`${a.code} ${a.title} ${a.message}`)));
    assert.ok(applyData.alerts.some((a: { code: string; title: string; message: string }) => /PERICAL|CALCIO|OXITETRACICLINA|TORMICINA/i.test(`${a.code} ${a.title} ${a.message}`)));
    assert.ok(applyData.alerts.some((a: { code: string; title: string; message: string }) => /PRENHE|GESTANTE|DEXA/i.test(`${a.code} ${a.title} ${a.message}`)));

    assert.ok(applyData.treatment.slaughterWithdrawalUntil);
    assert.ok(applyData.treatment.milkWithdrawalUntil);
    assert.ok(applyData.doses.some((d: { status: string }) => d.status === "pending"));
    assert.equal(applyData.totalCostBrl, 10); // 10 ml Izoot @ R$ 1,00/ml

    // Desfaz movimentação do Izoot B12 e confirma bloqueio de double-undo (409)
    const izootMov = applyData.movements.find((m: { medicationName: string }) =>
      m.medicationName.toLowerCase().includes("izoot")
    );
    const medsBeforeUndo = await (await medsHandler(makeReq("/api/meds", { headers: authHeader }), makeCtx())).json();
    const izootBeforeUndo = medsBeforeUndo.meds.find((m: { id: string }) => m.id === izootMov.medicationId);

    const undo1 = await movementsHandler(
      makeReq(`/api/movements/${izootMov.id}/undo`, { method: "POST", headers: authHeader }),
      makeCtx({ id: izootMov.id })
    );
    assert.equal(undo1.status, 200);

    const medsAfterUndo = await (await medsHandler(makeReq("/api/meds", { headers: authHeader }), makeCtx())).json();
    const izootAfterUndo = medsAfterUndo.meds.find((m: { id: string }) => m.id === izootMov.medicationId);
    assert.equal(izootAfterUndo.current, izootBeforeUndo.current + 10);

    const undo2 = await movementsHandler(
      makeReq(`/api/movements/${izootMov.id}/undo`, { method: "POST", headers: authHeader }),
      makeCtx({ id: izootMov.id })
    );
    assert.equal(undo2.status, 409);

    // Withdrawals list
    const wdRes = await treatmentsHandler(makeReq("/api/withdrawals", { headers: authHeader }), makeCtx());
    const wdData = await wdRes.json();
    assert.ok(wdData.withdrawals.length >= 1);
  });

  it("sanitário atrasado + recorrência, agenda, calculadora de dose e relatório financeiro", async () => {
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };

    const createSan = await sanitaryHandler(
      makeReq("/api/sanitary", {
        method: "POST",
        headers: authHeader,
        body: { title: "Clostridioses", eventType: "vaccine", dueDate: "2020-01-01", recurrenceDays: 180, costBrl: 120 },
      }),
      makeCtx()
    );
    assert.equal(createSan.status, 201);
    const { event } = await createSan.json();

    const listSan = await (await sanitaryHandler(makeReq("/api/sanitary", { headers: authHeader }), makeCtx())).json();
    assert.equal(listSan.events[0].status, "overdue");

    const doneRes = await sanitaryHandler(
      makeReq(`/api/sanitary/${event.id}`, { method: "PATCH", headers: authHeader, body: { status: "done" } }),
      makeCtx({ id: event.id })
    );
    assert.equal(doneRes.status, 200);
    const doneData = await doneRes.json();
    assert.equal(doneData.event.status, "done");
    assert.ok(doneData.nextScheduledEvent && doneData.nextScheduledEvent.dueDate > "2020-01-01");

    // Calculadora de dose (publica)
    const doseRes = await agendaHandler(makeReq("/api/clinical/dose?med=Pirosan&weight=300"), makeCtx());
    assert.equal(doseRes.status, 200);
    const doseData = await doseRes.json();
    assert.equal(doseData.recommendedMl, 15);
    assert.ok(doseData.injectionSites >= 2);

    // Agenda
    const agRes = await agendaHandler(makeReq("/api/agenda?days=7", { headers: authHeader }), makeCtx());
    assert.equal(agRes.status, 200);
    const agData = await agRes.json();
    assert.ok(agData.counts);

    // Financeiro JSON, CSV e WhatsApp
    const finJsonRes = await reportsHandler(makeReq("/api/reports/finance", { headers: authHeader }), makeCtx());
    assert.equal(finJsonRes.status, 200);
    const finJson = await finJsonRes.json();
    assert.ok(finJson.summary);
    assert.ok(finJson.whatsappText.length > 10);

    const finCsvRes = await reportsHandler(makeReq("/api/reports/finance?format=csv", { headers: authHeader }), makeCtx());
    assert.equal(finCsvRes.status, 200);
    assert.match(finCsvRes.headers.get("content-type") || "", /text\/csv/);

    const finWaRes = await reportsHandler(makeReq("/api/reports/finance?format=whatsapp", { headers: authHeader }), makeCtx());
    assert.equal(finWaRes.status, 200);
    assert.match(await finWaRes.text(), /Fazenda|Estoque|Reposi|Resumo/i);
  });

  it("cria, edita, aplica e exclui fórmula personalizada descontando todos os remédios do estoque", async () => {
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };

    const medsBefore = (await (await medsHandler(makeReq("/api/meds", { headers: authHeader }), makeCtx())).json()).meds;
    const flox = medsBefore.find((m: { name: string }) => /floxiclin/i.test(m.name));
    const hep = medsBefore.find((m: { name: string }) => /hepavet/i.test(m.name));
    assert.ok(flox && hep);

    const createRes = await formulasHandler(
      makeReq("/api/formulas", {
        method: "POST",
        headers: authHeader,
        body: {
          name: "Combo Teste Fazenda",
          disease: "Diarreia",
          items: [
            { medicationId: flox.id, doseMl: 10 },
            { medicationId: hep.id, doseMl: 5 },
          ],
          note: "Aplicar em lados opostos",
        },
      }),
      makeCtx()
    );
    assert.equal(createRes.status, 201);
    const { formula } = await createRes.json();
    assert.equal(formula.items.length, 2);

    const listData = await (await formulasHandler(makeReq("/api/formulas", { headers: authHeader }), makeCtx())).json();
    assert.equal(listData.formulas.length, 1);

    // Atualiza dose de um item
    const patchRes = await formulasHandler(
      makeReq(`/api/formulas/${formula.id}`, {
        method: "PATCH",
        headers: authHeader,
        body: {
          items: [
            { medicationId: flox.id, doseMl: 12 },
            { medicationId: hep.id, doseMl: 5 },
          ],
        },
      }),
      makeCtx({ id: formula.id })
    );
    assert.equal(patchRes.status, 200);
    const updatedFormula = (await patchRes.json()).formula;

    // Aplica todos os itens da fórmula personalizada e confirma desconto no estoque
    const applyRes = await medsHandler(
      makeReq("/api/meds/apply", {
        method: "POST",
        headers: authHeader,
        body: {
          items: updatedFormula.items.map((it: { medicationId: string; doseMl: number }) => ({
            medicationId: it.medicationId,
            doseMl: it.doseMl,
          })),
          disease: updatedFormula.disease,
        },
      }),
      makeCtx({ id: "apply" })
    );
    assert.equal(applyRes.status, 201);

    const medsAfter = (await (await medsHandler(makeReq("/api/meds", { headers: authHeader }), makeCtx())).json()).meds;
    const floxAfter = medsAfter.find((m: { id: string }) => m.id === flox.id);
    const hepAfter = medsAfter.find((m: { id: string }) => m.id === hep.id);
    assert.equal(floxAfter.current, Math.max(0, flox.current - 12));
    assert.equal(hepAfter.current, Math.max(0, hep.current - 5));

    const delRes = await formulasHandler(
      makeReq(`/api/formulas/${formula.id}`, { method: "DELETE", headers: authHeader }),
      makeCtx({ id: formula.id })
    );
    assert.equal(delRes.status, 200);

    // Resolve sinônimo/typo de princípio ativo (ex: "enrofloxaxina" -> Floxiclin)
    const synRes = await medsHandler(
      makeReq("/api/meds/apply", {
        method: "POST",
        headers: authHeader,
        body: {
          items: [{ medicationName: "enrofloxaxina", doseMl: 15 }],
          disease: "Teste sinônimo",
        },
      }),
      makeCtx({ id: "apply" })
    );
    assert.equal(synRes.status, 201);
    const synData = await synRes.json();
    assert.match(synData.movements[0].medicationName, /Floxiclin/i);
    // Sem durationDays explícito -> apenas 1 dose já aplicada, nenhuma pendente futura
    assert.equal(synData.doses.filter((d: { status: string }) => d.status === "pending").length, 0);
    assert.equal(synData.treatment.status, "completed");

    // Vincula tratamento posterior a um animal (ex: "foi aplicado no Gerson") e transfere carência + movimentações
    const gersonRes = await herdHandler(
      makeReq("/api/animals", {
        method: "POST",
        headers: authHeader,
        body: { tagCode: "520528", name: "Gerson", category: "Boi", sex: "M" },
      }),
      makeCtx()
    );
    const { animal: gerson } = await gersonRes.json();

    const linkRes = await treatmentsHandler(
      makeReq(`/api/treatments/${synData.treatment.id}`, {
        method: "PATCH",
        headers: authHeader,
        body: { animalTag: "Gerson" },
      }),
      makeCtx({ id: synData.treatment.id })
    );
    assert.equal(linkRes.status, 200);
    const linkData = await linkRes.json();
    assert.equal(linkData.treatment.animalId, gerson.id);

    const wdAfterLink = await (await treatmentsHandler(makeReq("/api/withdrawals", { headers: authHeader }), makeCtx())).json();
    assert.ok(wdAfterLink.withdrawals.some((w: { animalId: string; animalLabel: string }) => w.animalId === gerson.id && /Gerson/i.test(w.animalLabel)));
  });

  it("calcula birthDate a partir da idade em meses e atualiza mensalmente automaticamente", async () => {
    const authHeader = { Authorization: "Bearer bot-secret-token-123" };
    const bday = birthDateFromAgeMonths(8, "2026-12-25");
    assert.equal(bday, "2026-04-25");
    assert.equal(ageMonthsFromBirthDate(bday, "2026-12-25"), 8);
    assert.equal(ageMonthsFromBirthDate(bday, "2027-01-24"), 8);
    assert.equal(ageMonthsFromBirthDate(bday, "2027-01-25"), 9);
    assert.equal(ageMonthsFromBirthDate(bday, "2027-04-25"), 12);
    assert.equal(formatAgeMonths(12), "1 ano");
    assert.equal(formatAgeMonths(15), "1 ano e 3 meses");

    // Cria animal via API passando apenas ageMonths
    const res = await herdHandler(
      makeReq("/api/animals", {
        method: "POST",
        headers: authHeader,
        body: { tagCode: "99001", name: "Novilho Idade", category: "Garrote", sex: "M", ageMonths: 10 },
      }),
      makeCtx()
    );
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.ok(created.animal.birthDate);
    assert.equal(ageMonthsFromBirthDate(created.animal.birthDate), 10);

    // Atualiza idade via PATCH
    const patchRes = await herdHandler(
      makeReq(`/api/animals/${created.animal.id}`, {
        method: "PATCH",
        headers: authHeader,
        body: { ageMonths: 14 },
      }),
      makeCtx({ id: created.animal.id })
    );
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(ageMonthsFromBirthDate(patched.animal.birthDate), 14);
  });

  it("calcula viabilidade de compra de bezerro com a base do vídeo e o trato real (ração + silagem)", () => {
    const calc = calculateViability(VIDEO_BASE_PRESET);
    assert.equal(calc.input.quantity, 33);
    assert.equal(calc.lot.acquisitionTotalBrl, 99000);
    assert.equal(calc.perHead.finalArrobas, 13);
    assert.equal(calc.perHead.grossRevenueBrl, 5070);
    assert.ok(Math.abs(calc.perHead.profitBrl - 1598.92) < 2, `Lucro esperado próximo de R$ 1.598,92, veio ${calc.perHead.profitBrl}`);
    assert.ok(calc.metrics.breakEvenArrobaBrl > 250 && calc.metrics.breakEvenArrobaBrl < 280);
    assert.equal(calc.buyTargets.length, 5);
    assert.equal(calc.arrobaSensitivity.length, 5);

    const mine = calculateViability(MY_FARM_PRESET);
    assert.equal(mine.nutrition.feedDailyCostPerHead, 0.775);
    assert.equal(mine.nutrition.silageDailyCostPerHead, 2);
    assert.equal(mine.nutrition.dailyFeedTotalPerHeadDay, 2.775);
    assert.equal(mine.nutrition.dailyFeedTotalPerHeadMonth, 83.25);
    assert.ok(mine.perHead.profitBrl > 1100 && mine.perHead.profitBrl < 1200);

    const wa = buildViabilityWhatsappText(mine);
    assert.match(wa, /Trato diário/);
    assert.match(wa, /Lucro\/cab/);

    // Reposição prevista mais cara no simulador de compra reduz lucro livre sem alterar lucro contábil
    const mineRep = calculateViability({ ...MY_FARM_PRESET, replacementPricePerHead: 3500 });
    assert.equal(mineRep.perHead.profitBrl, mine.perHead.profitBrl);
    assert.equal(mineRep.replacement.hasCustomReplacement, true);
    assert.equal(mineRep.replacement.freeProfitPerHeadBrl, Math.round((mine.perHead.profitBrl - 500) * 100) / 100);
    assert.match(buildViabilityWhatsappText(mineRep), /Lucro Livre/);
  });

  it("calcula fechamento de venda & reposição (Venda − Comida − Reposição Hoje) e parser BR", () => {
    assert.equal(parseFlexibleNumber("65.000"), 65000);
    assert.equal(parseFlexibleNumber("13 700"), 13700);
    assert.equal(parseFlexibleNumber("R$ 65.000,50"), 65000.5);
    assert.equal(parseFlexibleNumber("1,55"), 1.55);
    assert.equal(parseFlexibleNumber("0.500"), 0.5);

    const closure = calculateLotClosure(LOT_CLOSURE_DEFAULT);
    assert.equal(closure.totals.saleTotalBrl, 65000);
    assert.equal(closure.totals.feedAndCostsTotalBrl, 13700);
    assert.equal(closure.totals.originalPurchaseTotalBrl, 17000);
    assert.equal(closure.totals.accountingProfitBrl, 34300);
    assert.equal(closure.totals.replacementTotalBrl, 38500);
    assert.equal(closure.totals.freeProfitBrl, 12800);
    assert.equal(closure.totals.retainedInHerdBrl, 21500);
    // Prova real: retido no rebanho + lucro livre === lucro contábil
    assert.equal(
      closure.totals.retainedInHerdBrl + closure.totals.freeProfitBrl,
      closure.totals.accountingProfitBrl
    );
    // Fechamento exato: reposição + comida + lucro livre === venda
    assert.equal(
      closure.totals.replacementTotalBrl +
        closure.totals.feedAndCostsTotalBrl +
        closure.totals.freeProfitBrl,
      closure.totals.saleTotalBrl
    );
    assert.equal(closure.buyingPower.maxHeadsWithAvailable, 14);
    assert.equal(closure.buyingPower.leftoverAfterMaxHeadsBrl, 2300);

    const wa = buildLotClosureWhatsappText(closure);
    assert.match(wa, /Lucro Livre no Bolso/);
    assert.match(wa, /12\.800,00/);
  });

  it("ajusta automaticamente doses das fórmulas por peso (430 kg) e alerta Pirosan × Floxiclin / Ferro", () => {
    const tpb = FORMULAS.find((f) => f.id === "tpb");
    assert.ok(tpb && tpb.combos.length >= 2);
    const optA = tpb.combos[0];
    const byKey = Object.fromEntries(
      optA.items.map((it) => [it.bulaKey, calculateFormulaItemDose(it, 430).calc])
    );
    assert.equal(byKey.pirosan?.recommendedMl, 21.5);
    assert.equal(byKey.pirosan?.injectionSites, 3);
    assert.equal(byKey.tormicina_la?.recommendedMl, 43);
    assert.equal(byKey.tormicina_la?.injectionSites, 5);
    assert.equal(byKey.liverton?.recommendedMl, 43);
    assert.equal(byKey.hepavet?.recommendedMl, 10);

    const optB = tpb.combos[1];
    const izootItem = optB.items.find((it) => it.bulaKey === "izoot");
    assert.ok(izootItem);
    assert.equal(calculateFormulaItemDose(izootItem, 430).calc?.recommendedMl, 10.8);

    const tpbPrev = FORMULAS.find((f) => f.id === "tpb_prevencao");
    assert.ok(tpbPrev && tpbPrev.combos.some((c) => c.sanitaryPresets && c.sanitaryPresets.length > 0));

    const alerts = checkClinicalAlerts(["Pirosan", "Floxiclin", "Hepavet"]);
    assert.ok(alerts.some((a) => a.code === "PIROSAN_FLOX"));
    assert.ok(alerts.some((a) => a.code === "FLOX_IRON"));
  });

  it("PWA: manifest.webmanifest é válido e sw.js precache cobre todos os arquivos estáticos de public/", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const manifestPath = path.join(publicDir, "manifest.webmanifest");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      icons: Array<{ src: string }>;
    };
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.display, "standalone");
    assert.ok(manifest.icons.length >= 2);
    for (const ic of manifest.icons) {
      const abs = path.join(publicDir, ic.src.replace(/^\//, ""));
      assert.ok(fs.existsSync(abs), `Ícone do manifest ausente: ${ic.src}`);
    }

    const swSrc = fs.readFileSync(path.join(publicDir, "sw.js"), "utf8");
    const match = swSrc.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
    assert.ok(match, "PRECACHE_URLS não encontrado em public/sw.js");
    const urls = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(urls.includes("/"));
    assert.ok(urls.includes("/index.html"));
    assert.ok(urls.includes("/js/offline.js"));

    for (const u of urls) {
      if (u === "/") continue;
      const abs = path.join(publicDir, u.replace(/^\//, ""));
      assert.ok(fs.existsSync(abs), `Arquivo em PRECACHE_URLS não existe: ${u}`);
    }

    // Garante que nenhum arquivo público estático (exceto sw.js) ficou de fora do precache
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else out.push("/" + path.relative(publicDir, full).replace(/\\/g, "/"));
      }
      return out;
    };
    const publicFiles = walk(publicDir).filter((p) => p !== "/sw.js");
    for (const fileUrl of publicFiles) {
      assert.ok(urls.includes(fileUrl), `Arquivo público ausente do PRECACHE_URLS: ${fileUrl}`);
    }
  });

  it("Modo Offline: persiste snapshot, agrupa delta de +/- mL, aplica em cima do saldo real e resolve IDs locais na fila", async () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
    };

    // Classificação de erro de rede vs HTTP API
    assert.equal(isNetworkError(new TypeError("Failed to fetch"), { onLine: true }), true);
    assert.equal(isNetworkError({ status: 401, message: "Não autorizado" }, { onLine: false }), false);
    assert.equal(isNetworkError({ status: 400, message: "Dados inválidos" }, { onLine: true }), false);

    // Snapshot completo + hidratação + agenda local + filtro de movimentos offline
    const initialState = {
      storageBackend: "blobs",
      financeMonth: "2026-12",
      meds: [
        { id: "med-1", name: "Floxiclin", current: 10, capacity: 100, minStockMl: 20, expiresAt: null, active: true },
        { id: "med-2", name: "Pirosan", current: 80, capacity: 100, minStockMl: 20, expiresAt: null, active: true },
      ],
      movements: [
        { id: "m1", type: "OUT", source: "web", medicationName: "Floxiclin", deltaMl: -10, diseaseReason: "Pneumonia" },
        { id: "m2", type: "IN", source: "discord_audio", medicationName: "Pirosan", deltaMl: 50, diseaseReason: "Reposição" },
      ],
      allCachedMovements: [
        { id: "m1", type: "OUT", source: "web", medicationName: "Floxiclin", deltaMl: -10, diseaseReason: "Pneumonia" },
        { id: "m2", type: "IN", source: "discord_audio", medicationName: "Pirosan", deltaMl: 50, diseaseReason: "Reposição" },
      ],
      animals: [{ id: "ani-1", tagCode: "536019", name: "Boi 1", lastWeightKg: 420 }],
      lots: [],
      paddocks: [],
      weighings: [],
      paddockHistory: [],
      treatments: [],
      withdrawals: [],
      sanitaryEvents: [{ id: "s1", title: "Aftosa", dueDate: "2020-01-01", status: "overdue" }],
      customFormulas: [],
      agenda: null,
      finance: { month: "2026-12", summary: { totalSpendBrl: 120 } },
      lastSyncedAt: null as string | null,
    };

    const savedAt = saveOfflineSnapshot(initialState, mockStorage);
    assert.ok(savedAt);

    const restored: Record<string, unknown> = {};
    const snap = loadOfflineSnapshot(mockStorage);
    assert.ok(snap);
    applySnapshotToState(restored, snap);
    assert.equal((restored.animals as unknown[]).length, 1);
    assert.equal((restored.meds as unknown[]).length, 2);

    const agenda = recomputeLocalAgenda(restored);
    assert.equal(agenda.counts.lowStockMeds, 1);
    assert.equal(agenda.counts.overdueSanitary, 1);

    const filtered = filterMovementsLocally(initialState.movements, { type: "IN", source: "discord_audio", q: "piro" });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, "m2");

    // Agrupamento de cliques consecutivos de +/- mL no mesmo frasco
    enqueueOfflineOp({ kind: "adjustMl", label: "Flox (-5)", payload: { id: "med-1", medName: "Floxiclin", delta: -5 } }, mockStorage);
    enqueueOfflineOp({ kind: "adjustMl", label: "Flox (-5)", payload: { id: "med-1", medName: "Floxiclin", delta: -5 } }, mockStorage);
    assert.equal(loadOfflineQueue(mockStorage).length, 1);
    assert.equal(loadOfflineQueue(mockStorage)[0].payload.delta, -10);

    // Encadeamento offline: cria animal com ID local -> pesa esse mesmo animal
    const localAniId = makeLocalId("ani");
    enqueueOfflineOp(
      { kind: "createAnimal", label: "Novo animal", payload: { localId: localAniId, payload: { tagCode: "999999" } } },
      mockStorage
    );
    enqueueOfflineOp(
      { kind: "recordWeighing", label: "Pesagem 380kg", payload: { animalId: localAniId, weightKg: 380 } },
      mockStorage
    );
    assert.equal(loadOfflineQueue(mockStorage).length, 3);

    // Simula que, enquanto o celular estava offline, o Bot Discord mudou o Floxiclin de 100 -> 80 ml no servidor
    // e que a internet cai logo após o createAnimal (antes do recordWeighing)
    let updatedPayload: { current?: number } | null = null;
    let recordedWeighPayload: { animalId?: string; weightKg?: number } | null = null;
    let dropWeighOnce = true;

    const mockApi = {
      getMeds: async () => ({ meds: [{ id: "med-1", name: "Floxiclin", current: 80, capacity: 100 }] }),
      updateMed: async (_id: string, body: { current?: number }) => {
        updatedPayload = body;
        return { ok: true, med: { id: "med-1", current: body.current, capacity: 100 } };
      },
      createAnimal: async () => ({ ok: true, animal: { id: "srv-ani-42", tagCode: "999999" } }),
      recordWeighing: async (body: { animalId?: string; weightKg?: number }) => {
        if (dropWeighOnce) {
          dropWeighOnce = false;
          throw new TypeError("Failed to fetch");
        }
        recordedWeighPayload = body;
        return { ok: true, weighing: { id: "w-1" } };
      },
    };

    const firstFlush = await flushOfflineQueue(mockApi, { storage: mockStorage, nav: { onLine: true } });
    assert.equal(firstFlush.synced, 2);
    assert.equal(firstFlush.remaining, 1);
    assert.equal(firstFlush.stoppedOffline, true);
    // Delta -10 aplicado sobre os 80 ml reais do servidor => 70 ml (sem sobrescrever o bot!)
    assert.equal(updatedPayload?.current, 70);
    // Mesmo após queda de rede no meio da fila, o ID local pendente já foi reescrito para srv-ani-42 no storage!
    assert.equal(loadOfflineQueue(mockStorage)[0].payload.animalId, "srv-ani-42");

    // Reconexão conclui o item restante usando o ID real do servidor
    const secondFlush = await flushOfflineQueue(mockApi, { storage: mockStorage, nav: { onLine: true } });
    assert.equal(secondFlush.synced, 1);
    assert.equal(secondFlush.remaining, 0);
    assert.equal(recordedWeighPayload?.animalId, "srv-ani-42");
    assert.equal(recordedWeighPayload?.weightKg, 380);
  });

  it("HUD dinâmica de dosagem (piso 50 mL + degraus de 20 mL) e reordenação livre das abas", () => {
    // Trava mínima em 50 mL
    assert.equal(getHudBarCapacity(0), 50);
    assert.equal(getHudBarCapacity(10), 50);
    assert.equal(getHudBarCapacity(30), 50);
    assert.equal(getHudBarCapacity(50), 50);
    // Acima de 50 mL sobe de 20 em 20 mantendo folga
    assert.equal(getHudBarCapacity(51), 70);
    assert.equal(getHudBarCapacity(59), 70);
    assert.equal(getHudBarCapacity(70), 90);
    assert.equal(getHudBarCapacity(350), 370);
    assert.equal(getHudBarCapacity(370), 390);

    // Remédio com 350 mL num frasco original de 500 mL (ou 50 mL num frasco de 200 mL) NÃO cai no vermelho à toa
    assert.equal(getStatus(350, 500, 20), "ok");
    assert.equal(getStatus(50, 200, 20), "ok");
    assert.equal(getStatus(30, 200, 20), "ok");
    assert.equal(getStatus(25, 200, 20), "warn");
    assert.equal(getStatus(10, 200, 20), "low");
    assert.equal(getStatus(15, 100, 20), "low"); // abaixo do minStockMl (20)

    // Reordenação das abas
    const defaults = ["estoque", "historico", "rebanho", "formulas", "alertas"];
    const movedTo3rd = moveTabInOrder(defaults, "formulas", "rebanho", false);
    assert.deepEqual(movedTo3rd, ["estoque", "historico", "formulas", "rebanho", "alertas"]);
    const movedTo1st = moveTabInOrder(movedTo3rd, "formulas", "estoque", false);
    assert.deepEqual(movedTo1st, ["formulas", "estoque", "historico", "rebanho", "alertas"]);
    const movedToEnd = moveTabInOrder(movedTo1st, "formulas", "alertas", true);
    assert.deepEqual(movedToEnd, ["estoque", "historico", "rebanho", "alertas", "formulas"]);

    // Normalização ignora chaves inválidas/duplicadas e anexa abas novas
    assert.deepEqual(
      normalizeTabOrder(["formulas", "formulas", "inexistente", "estoque"], defaults),
      ["formulas", "estoque", "historico", "rebanho", "alertas"]
    );
  });

  it("Checklist de Embarque/GTA agrupa faixas SIGEN+ com alerta de carência e /api/ai exige autenticação", async () => {
    const selected = [
      { id: "a1", tagCode: "536019", name: "Boi 1", sex: "M", lastWeightKg: 450, birthDate: birthDateFromAgeMonths(18) },
      { id: "a2", tagCode: "536015", name: "Novilha", sex: "F", lastWeightKg: 390, birthDate: birthDateFromAgeMonths(28) },
      { id: "a3", tagCode: "540478", name: "Bezerro", sex: "M", lastWeightKg: 210, birthDate: birthDateFromAgeMonths(9) },
    ];
    const brackets = buildSigenBrackets(selected);
    assert.equal(brackets["0-12"].M, 1);
    assert.equal(brackets["13-24"].M, 1);
    assert.equal(brackets["25-36"].F, 1);

    const wdMap = new Map([["a1", { slaughterWithdrawalUntil: "2027-01-25" }]]);
    const txt = buildEmbarqueWhatsappText(selected, wdMap);
    assert.match(txt, /CHECKLIST DE EMBARQUE/);
    assert.match(txt, /EM CARÊNCIA DE ABATE/);
    assert.match(txt, /536019/);

    // Endpoint /api/ai bloqueia sem auth e valida payload
    const unauth = await aiHandler(
      makeReq("/api/ai/analyze-image", { method: "POST", body: {} }),
      makeCtx()
    );
    assert.equal(unauth.status, 401);

    const authHeader = { Authorization: "Bearer bot-secret-token-123" };
    const badImg = await aiHandler(
      makeReq("/api/ai/analyze-image", { method: "POST", headers: authHeader, body: { mode: "shelf" } }),
      makeCtx()
    );
    assert.equal(badImg.status, 400);
  });
});
