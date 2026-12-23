import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Context } from "@netlify/functions";
import agendaHandler from "../netlify/functions/agenda.mts";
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
});
