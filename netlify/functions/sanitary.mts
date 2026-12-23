import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  createSanitaryEvent,
  deleteSanitaryEvent,
  listSanitaryEvents,
  updateSanitaryEvent,
} from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const id = context.params?.id;

  try {
    if (!id && req.method === "GET") {
      return jsonResponse(await listSanitaryEvents(context));
    }
    if (!id && req.method === "POST") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      return jsonResponse({ ok: true, event: await createSanitaryEvent(context, body) }, 201);
    }
    if (id && req.method === "PATCH") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const res = await updateSanitaryEvent(context, id, body);
      if (!res) return jsonResponse({ error: "Evento sanitário não encontrado." }, 404);
      return jsonResponse({ ok: true, ...res });
    }
    if (id && req.method === "DELETE") {
      const ok = await deleteSanitaryEvent(context, id);
      if (!ok) return jsonResponse({ error: "Evento sanitário não encontrado." }, 404);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao processar calendário sanitário.";
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: ["/api/sanitary", "/api/sanitary/:id"],
  method: ["GET", "POST", "PATCH", "DELETE"],
};
