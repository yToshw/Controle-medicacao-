import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  createCustomFormula,
  deleteCustomFormula,
  listCustomFormulas,
  updateCustomFormula,
} from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const id = context.params?.id;

  try {
    if (!id && req.method === "GET") {
      return jsonResponse(await listCustomFormulas(context));
    }
    if (!id && req.method === "POST") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const formula = await createCustomFormula(context, body);
      return jsonResponse({ ok: true, formula }, 201);
    }
    if (id && req.method === "PATCH") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const formula = await updateCustomFormula(context, id, body);
      if (!formula) return jsonResponse({ error: "Fórmula personalizada não encontrada." }, 404);
      return jsonResponse({ ok: true, formula });
    }
    if (id && req.method === "DELETE") {
      const ok = await deleteCustomFormula(context, id);
      if (!ok) return jsonResponse({ error: "Fórmula personalizada não encontrada." }, 404);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao processar fórmulas personalizadas.";
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: ["/api/formulas", "/api/formulas/:id"],
  method: ["GET", "POST", "PATCH", "DELETE"],
};
