import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  createAnimal,
  createLot,
  createPaddock,
  deleteAnimal,
  deleteLot,
  deletePaddock,
  listHerd,
  movePaddock,
  recordWeighing,
  updateAnimal,
  updateLot,
  updatePaddock,
} from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  const url = new URL(req.url);
  const path = url.pathname;
  const id = context.params?.id;

  try {
    // Troca de piquete
    if (path === "/api/paddocks/move" && req.method === "POST") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      const res = await movePaddock(context, {
        ...body,
        source: String(body.source ?? (auth.mode === "bot" ? "discord_text" : "web")),
      });
      return jsonResponse(res, 201);
    }

    // Pesagens
    if (path === "/api/weighings") {
      if (req.method === "GET") {
        const herd = await listHerd(context);
        return jsonResponse({ weighings: herd.weighings });
      }
      if (req.method === "POST") {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        const res = await recordWeighing(context, {
          ...body,
          source: String(body.source ?? (auth.mode === "bot" ? "discord_text" : "web")),
        });
        return jsonResponse(res, 201);
      }
    }

    // Piquetes
    if (path.startsWith("/api/paddocks")) {
      if (req.method === "GET" && !id) {
        const herd = await listHerd(context);
        return jsonResponse({ paddocks: herd.paddocks, history: herd.paddockHistory });
      }
      if (req.method === "POST" && !id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        return jsonResponse({ ok: true, paddock: await createPaddock(context, body) }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        const updated = await updatePaddock(context, id, body);
        return updated ? jsonResponse({ ok: true, paddock: updated }) : jsonResponse({ error: "Piquete não encontrado." }, 404);
      }
      if (req.method === "DELETE" && id) {
        const ok = await deletePaddock(context, id);
        return ok ? jsonResponse({ ok: true }) : jsonResponse({ error: "Piquete não encontrado." }, 404);
      }
    }

    // Lotes
    if (path.startsWith("/api/lots")) {
      if (req.method === "GET" && !id) {
        const herd = await listHerd(context);
        return jsonResponse({ lots: herd.lots, paddocks: herd.paddocks });
      }
      if (req.method === "POST" && !id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        return jsonResponse({ ok: true, lot: await createLot(context, body) }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        const updated = await updateLot(context, id, body);
        return updated ? jsonResponse({ ok: true, lot: updated }) : jsonResponse({ error: "Lote não encontrado." }, 404);
      }
      if (req.method === "DELETE" && id) {
        const ok = await deleteLot(context, id);
        return ok ? jsonResponse({ ok: true }) : jsonResponse({ error: "Lote não encontrado." }, 404);
      }
    }

    // Animais
    if (path.startsWith("/api/animals")) {
      if (req.method === "GET" && !id) {
        const herd = await listHerd(context);
        return jsonResponse(herd);
      }
      if (req.method === "POST" && !id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        return jsonResponse({ ok: true, animal: await createAnimal(context, body) }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
        const updated = await updateAnimal(context, id, body);
        return updated ? jsonResponse({ ok: true, animal: updated }) : jsonResponse({ error: "Animal não encontrado." }, 404);
      }
      if (req.method === "DELETE" && id) {
        const ok = await deleteAnimal(context, id);
        return ok ? jsonResponse({ ok: true }) : jsonResponse({ error: "Animal não encontrado." }, 404);
      }
    }

    return jsonResponse({ error: "Rota ou método não permitido." }, 405);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao processar rebanho.";
    console.error("Erro em herd.mts:", err);
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: [
    "/api/animals",
    "/api/animals/:id",
    "/api/lots",
    "/api/lots/:id",
    "/api/paddocks",
    "/api/paddocks/:id",
    "/api/weighings",
    "/api/paddocks/move",
  ],
  method: ["GET", "POST", "PATCH", "DELETE"],
};
