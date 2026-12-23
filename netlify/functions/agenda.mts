import type { Config, Context } from "@netlify/functions";
import {
  calculateDoseForWeight,
  checkClinicalAlerts,
  findBulaForMed,
} from "../../shared/clinical-data.mts";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse } from "./_lib/http.mts";
import { findAnimalByIdOrTag } from "./_lib/reports.mts";
import { getAgenda, loadFarmDatabase } from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;

  // Calculadora de dose (publica para consultas rapidas; so le banco se animalTag for passado)
  if (path === "/api/clinical/dose" && req.method === "GET") {
    const medName = url.searchParams.get("med") || "";
    const bula = findBulaForMed(medName);
    if (!bula) {
      return jsonResponse({ error: `Bula não encontrada para "${medName}".` }, 404);
    }

    let weightKg = Number(url.searchParams.get("weight") || "0") || 0;
    let animalLabel = "";
    let isPregnant = false;
    const animalTag = url.searchParams.get("animalTag");
    if (animalTag) {
      const auth = verifyRequestAuth(req, context);
      if (auth.ok) {
        const handle = await loadFarmDatabase(context);
        const animal = findAnimalByIdOrTag(handle.db.animals, null, animalTag);
        if (animal) {
          if (weightKg <= 0 && animal.lastWeightKg > 0) weightKg = animal.lastWeightKg;
          animalLabel = `${animal.tagCode}${animal.name ? ` (${animal.name})` : ""}`;
          isPregnant = animal.isPregnant;
        }
      }
    }

    const calc = calculateDoseForWeight(bula, weightKg);
    const alerts = checkClinicalAlerts([bula.key], { isPregnant });

    return jsonResponse({
      med: bula.name,
      bulaKey: bula.key,
      weightKg,
      animalLabel: animalLabel || null,
      isPregnant,
      doseRule: bula.dose,
      recommendedMl: calc.recommendedMl,
      recommendedLabel: calc.label,
      maxPerSiteMl: calc.maxPerSiteMl,
      injectionSites: calc.injectionSites,
      via: bula.via,
      freq: bula.freq,
      slaughterWithdrawalDays: bula.slaughterWithdrawalDays,
      milkWithdrawalDays: bula.milkWithdrawalDays,
      carencia: bula.carencia,
      alerta: bula.alerta,
      alerts,
    });
  }

  // Agenda (protegida)
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  if (path === "/api/agenda" && req.method === "GET") {
    const days = Math.max(1, Math.min(60, Number(url.searchParams.get("days") || "7") || 7));
    return jsonResponse(await getAgenda(context, days));
  }

  return jsonResponse({ error: "Método não permitido." }, 405);
};

export const config: Config = {
  path: ["/api/agenda", "/api/clinical/dose"],
  method: ["GET"],
};
