import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse } from "./_lib/http.mts";
import { listMovements, undoMovement } from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const id = context.params?.id;

  try {
    if (id && req.method === "POST") {
      const res = await undoMovement(context, id);
      return jsonResponse(res, res.status);
    }

    if (!id && req.method === "GET") {
      const url = new URL(req.url);
      const data = await listMovements(context, {
        type: url.searchParams.get("type") || undefined,
        source: url.searchParams.get("source") || undefined,
        animalId: url.searchParams.get("animalId") || undefined,
        medicationId: url.searchParams.get("medicationId") || undefined,
        q: url.searchParams.get("q") || undefined,
        limit: Number(url.searchParams.get("limit") || "150"),
      });
      return jsonResponse(data);
    }

    return jsonResponse({ error: "Método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao consultar histórico.";
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: ["/api/movements", "/api/movements/:id/undo"],
  method: ["GET", "POST"],
};
