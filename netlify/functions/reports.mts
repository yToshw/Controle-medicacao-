import type { Config, Context } from "@netlify/functions";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { csvResponse, jsonResponse } from "./_lib/http.mts";
import { buildFinanceCsv } from "./_lib/reports.mts";
import { getFinanceReportData } from "./_lib/store.mts";

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  if (req.method !== "GET") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  try {
    const url = new URL(req.url);
    const month = url.searchParams.get("month") || undefined;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const { db, report } = await getFinanceReportData(context, month);

    if (format === "csv") {
      return csvResponse(buildFinanceCsv(db, report), `relatorio-fazenda-${report.month}.csv`);
    }

    if (format === "whatsapp") {
      return new Response(report.whatsappText, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    return jsonResponse(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao gerar relatório financeiro.";
    return jsonResponse({ error: message }, 400);
  }
};

export const config: Config = {
  path: "/api/reports/finance",
  method: ["GET"],
};
