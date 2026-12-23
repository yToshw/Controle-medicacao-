import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  completeTreatmentDose,
  listActiveWithdrawals,
  listTreatments,
  updateTreatment,
} from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const url = new URL(req.url);
  const path = url.pathname;
  const id = context.params?.id;

  try {
    if (path === "/api/withdrawals" && req.method === "GET") {
      return jsonResponse(await listActiveWithdrawals(context));
    }

    if (path.startsWith("/api/treatments/doses/") && id && req.method === "POST") {
      const res = await completeTreatmentDose(context, id, {
        actor: auth.actor,
        source: auth.mode === "bot" ? "discord_text" : "web",
      });
      return jsonResponse(res, res.status);
    }

    if (path === "/api/treatments" && req.method === "GET") {
      const status = url.searchParams.get("status") || undefined;
      return jsonResponse(await listTreatments(context, status));
    }

    if (id && req.method === "PATCH") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const updated = await updateTreatment(context, id, body);
      if (!updated) return jsonResponse({ error: "Tratamento não encontrado." }, 404);
      return jsonResponse({ ok: true, treatment: updated });
    }

    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao processar tratamentos.";
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: [
    "/api/treatments",
    "/api/treatments/:id",
    "/api/treatments/doses/:id/complete",
    "/api/withdrawals",
  ],
  method: ["GET", "POST", "PATCH"],
};
