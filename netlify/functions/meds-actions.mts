import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { applyMedications, restockMedication } from "./_lib/store.mts";
import type { ApplyMedicationsPayload, RestockPayload } from "./_lib/types.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const url = new URL(req.url);
  const path = url.pathname;

  try {
    if (path === "/api/meds/apply" && req.method === "POST") {
      const body = await parseJsonBody<ApplyMedicationsPayload>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const res = await applyMedications(context, {
        ...body,
        actor: body.actor || auth.actor,
        source: body.source || (auth.mode === "bot" ? "discord_text" : "web"),
      });
      return jsonResponse(res, 201);
    }

    if (path === "/api/meds/restock" && req.method === "POST") {
      const body = await parseJsonBody<RestockPayload>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const res = await restockMedication(context, {
        ...body,
        actor: body.actor || auth.actor,
        source: body.source || (auth.mode === "bot" ? "discord_text" : "web"),
      });
      return jsonResponse(res, 201);
    }

    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao executar ação de estoque.";
    console.error("Erro em /api/meds/actions:", err);
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: ["/api/meds/apply", "/api/meds/restock"],
  method: ["POST"],
};
