import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import { createMed, deleteMed, listMeds, replaceMedsBulk, updateMed } from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) {
    return jsonResponse({ error: "Não autorizado." }, 401);
  }

  const id = context.params?.id;

  try {
    // /api/meds/:id
    if (id) {
      if (req.method === "PATCH") {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        const updated = await updateMed(context, id, {
          ...body,
          actor: String(body.actor ?? auth.actor),
          source: String(body.source ?? (auth.mode === "bot" ? "discord_text" : "web")),
        });
        if (!updated) return jsonResponse({ error: "Medicação não encontrada." }, 404);
        return jsonResponse({ ok: true, med: updated });
      }
      if (req.method === "DELETE") {
        const ok = await deleteMed(context, id);
        if (!ok) return jsonResponse({ error: "Medicação não encontrada." }, 404);
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ error: "Método não permitido." }, 405);
    }

    // /api/meds
    if (req.method === "GET") {
      const data = await listMeds(context);
      return jsonResponse(data);
    }

    if (req.method === "PUT") {
      const body = await parseJsonBody<{ meds?: unknown }>(req);
      if (!body || !Array.isArray(body.meds)) {
        return jsonResponse({ error: "Lista de medicações inválida." }, 400);
      }
      const res = await replaceMedsBulk(
        context,
        body.meds,
        auth.mode === "bot" ? "discord_text" : "web",
        auth.actor
      );
      return jsonResponse(res);
    }

    if (req.method === "POST") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const med = await createMed(context, {
        ...body,
        actor: String(body.actor ?? auth.actor),
        source: String(body.source ?? (auth.mode === "bot" ? "discord_text" : "web")),
      });
      return jsonResponse({ ok: true, med }, 201);
    }

    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro interno no servidor.";
    console.error("Erro em /api/meds:", err);
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: ["/api/meds", "/api/meds/:id"],
  method: ["GET", "PUT", "POST", "PATCH", "DELETE"],
};
