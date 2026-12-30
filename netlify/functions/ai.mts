import { GoogleGenAI, Type } from "@google/genai";
import type { Config, Context } from "@netlify/functions";
import { BULAS } from "../../shared/clinical-data.mts";
import { verifyRequestAuth } from "./_lib/auth.mts";
import { getHudBarCapacity, jsonResponse, parseJsonBody } from "./_lib/http.mts";
import {
  getAgenda,
  getFinanceReportData,
  listHerd,
  listMeds,
} from "./_lib/store.mts";

const VISION_MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
];

const LIVE_MODEL_PRIMARY = "models/gemini-3.1-flash-live-preview";
const LIVE_MODEL_FALLBACK = "models/gemini-2.5-flash-native-audio-latest";

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY não configurada nas variáveis de ambiente do Netlify.");
  }
  return new GoogleGenAI({ apiKey });
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">
) {
  const uniqueModels = [...new Set(VISION_MODELS.filter(Boolean))];
  let lastErr: unknown = null;
  for (const model of uniqueModels) {
    try {
      return await ai.models.generateContent({ model, ...params });
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      if (!status || ![404, 429, 500, 503, 504].includes(status)) {
        throw err;
      }
    }
  }
  throw lastErr || new Error("Nenhum modelo Gemini disponível no momento.");
}

const IMAGE_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedMode: {
      type: Type.STRING,
      enum: ["shelf", "invoice", "herd"],
      description: "shelf = frascos/prateleira de remédios; invoice = nota fiscal/cupom; herd = contagem de bois ou folha de pesagem/brincos.",
    },
    summary: {
      type: Type.STRING,
      description: "Resumo direto e útil em português para o pecuarista.",
    },
    clinicalAlerts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Alertas importantes: duplicidades de família (ex: tetraciclinas), abortivos em prenhe, carência longa vs curta.",
    },
    shelfItems: {
      type: Type.ARRAY,
      description: "Preencher quando houver remédios visíveis (prateleira, balcão, orçamento).",
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          activeIngredient: { type: Type.STRING },
          concentration: { type: Type.STRING },
          volumeMl: { type: Type.NUMBER },
          category: { type: Type.STRING },
          status: {
            type: Type.STRING,
            enum: ["upgrade", "new", "duplicate", "already_have"],
            description: "upgrade = melhor que algum item atual do estoque (sugerir troca); new = remédio novo útil que cobre lacuna; duplicate = mesma família/ativo já abundante; already_have = já existe igual.",
          },
          replacesMed: { type: Type.STRING, description: "Nome exato do remédio atual do estoque que este pode substituir/melhorar (se status=upgrade ou duplicate)." },
          benefit: { type: Type.STRING, description: "Principal benefício clínico para bovinos." },
          recommendation: { type: Type.STRING, description: "Recomendação direta (ex: Vale trocar o Imizol por carência 28d vs 241d)." },
          withdrawalNote: { type: Type.STRING },
          estimatedPriceBrl: { type: Type.NUMBER },
        },
        required: ["name", "status", "benefit", "recommendation"],
      },
    },
    invoice: {
      type: Type.OBJECT,
      description: "Preencher quando for Nota Fiscal, cupom ou orçamento de agropecuária.",
      properties: {
        supplier: { type: Type.STRING },
        date: { type: Type.STRING, description: "YYYY-MM-DD se legível" },
        totalBrl: { type: Type.NUMBER },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              matchedMedName: { type: Type.STRING, description: "Nome exato do remédio no estoque se corresponder a um existente." },
              category: { type: Type.STRING, enum: ["med", "feed", "other"] },
              quantityBottles: { type: Type.NUMBER },
              volumePerBottleMl: { type: Type.NUMBER },
              totalMl: { type: Type.NUMBER },
              unitPriceBrl: { type: Type.NUMBER },
              totalPriceBrl: { type: Type.NUMBER },
              lotNumber: { type: Type.STRING },
              expiresAt: { type: Type.STRING, description: "YYYY-MM-DD se legível" },
            },
            required: ["name", "category"],
          },
        },
      },
    },
    herd: {
      type: Type.OBJECT,
      description: "Preencher quando for folha/caderno de pesagem/brincos ou foto de lote de gado no curral/pasto.",
      properties: {
        kind: { type: Type.STRING, enum: ["weigh_sheet", "cattle_photo"] },
        totalHeadCount: { type: Type.NUMBER },
        categorySummary: { type: Type.STRING },
        notes: { type: Type.STRING },
        entries: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              tagCode: { type: Type.STRING },
              name: { type: Type.STRING },
              weightKg: { type: Type.NUMBER },
              sex: { type: Type.STRING, description: "M ou F se identificado" },
              category: { type: Type.STRING },
              ageMonths: { type: Type.NUMBER },
              lotName: { type: Type.STRING },
              note: { type: Type.STRING },
            },
          },
        },
      },
    },
  },
  required: ["detectedMode", "summary"],
};

async function buildFarmContextText(context: Context) {
  const [medsData, herdData, agendaData, finData] = await Promise.all([
    listMeds(context),
    listHerd(context),
    getAgenda(context, 7),
    getFinanceReportData(context),
  ]);

  const medsSummary = (medsData.meds || [])
    .map((m) => {
      const hudCap = getHudBarCapacity(m.current);
      const low = m.current <= m.minStockMl || (m.current / hudCap) * 100 <= 20;
      return `${m.name}: ${m.current} ml (frasco ${m.capacity} ml${low ? ", BAIXO/VERMELHO" : ""}${m.expiresAt ? `, val ${m.expiresAt}` : ""}${m.costPerMl > 0 ? `, R$${m.costPerMl}/ml` : ""})`;
    })
    .join("; ");

  const bulaSummary = BULAS.slice(0, 22)
    .map((b) => `${b.name} (${b.ativo || b.family || b.category || ""}): ${b.dose}, via ${b.via}, carência ${b.carencia}${b.alerta ? ` | ALERTA: ${b.alerta}` : ""}`)
    .join("\n");

  const animalsSummary = (herdData.animals || [])
    .slice(0, 80)
    .map((a) => `${a.tagCode}${a.name ? ` (${a.name})` : ""} ${a.sex || ""} ${a.category || ""}${a.lastWeightKg ? ` ${a.lastWeightKg}kg` : ""}${a.isPregnant ? " [PRENHE]" : ""}`)
    .join("; ");

  const withdrawalsSummary = (agendaData.activeWithdrawals || [])
    .map((w) => `${w.animalLabel} (${w.disease}): abate até ${w.slaughterWithdrawalUntil || "livre"}, leite até ${w.milkWithdrawalUntil || "livre"}`)
    .join("; ");

  const shoppingSummary = (finData.report.shoppingList || [])
    .map((s) => `${s.name} (atual ${s.currentMl} ml, motivo: ${s.reason}, sugerido +${s.suggestedBuyMl} ml)`)
    .join("; ");

  return {
    medsData,
    herdData,
    agendaData,
    finReport: finData.report,
    medsSummary,
    bulaSummary,
    animalsSummary,
    withdrawalsSummary,
    shoppingSummary,
  };
}

async function handleAnalyzeImage(req: Request, context: Context) {
  const body = await parseJsonBody<{
    mode?: "shelf" | "invoice" | "herd" | "auto";
    imageBase64?: string;
    mimeType?: string;
    note?: string;
  }>(req);

  if (!body || !body.imageBase64) {
    return jsonResponse({ error: "Envie uma imagem em base64 (imageBase64)." }, 400);
  }

  const rawBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/, "");
  if (rawBase64.length > 7_500_000) {
    return jsonResponse({ error: "Imagem muito grande. Reduza a resolução e tente novamente." }, 413);
  }

  const mimeType = body.mimeType || "image/jpeg";
  const mode = body.mode || "auto";
  const note = (body.note || "").trim();

  const ctx = await buildFarmContextText(context);
  const ai = getGeminiClient();

  const modeInstructions =
    mode === "shelf"
      ? "O usuário selecionou o modo PRATELEIRA / CONSULTOR DE REMÉDIOS. Identifique TODOS os medicamentos veterinários visíveis na foto (mesmo se forem 15 ou 20 frascos). Compare cada um com o estoque atual da fazenda, explique o benefício de cada um e destaque explicitamente: (1) quais são UPGRADE/TROCA melhores que algum remédio do estoque atual (ex: AINE não-abortivo vs Dexa, Imidocarb carência curta Izoot B12 28d vs Imizol 241d, penicilina cobrindo lacuna), (2) quais são NOVOS recomendados e (3) quais são DUPLICIDADE da mesma família (ex: mais oxitetraciclina quando já há estoque)."
      : mode === "invoice"
        ? "O usuário selecionou o modo NOTA FISCAL / CUPOM DE AGROPECUÁRIA. Extraia fornecedor, data, valor total e cada item comprado. Para remédios veterinários, tente mapear matchedMedName para o nome exato já cadastrado no estoque (se existir), calcule volumePerBottleMl, quantityBottles, totalMl, unitPriceBrl, totalPriceBrl, lote e validade. Classifique ração/sal/silagem como 'feed'."
        : mode === "herd"
          ? "O usuário selecionou o modo CONTAGEM DE BOIS & PESAGENS. Se for foto de folha/caderno/balança/planilha com brincos e pesos, transcreva TODAS as linhas em herd.entries (tagCode, name, weightKg, sex, category, ageMonths). Se for foto real de bois no pasto/curral, conte cuidadosamente quantas cabeças aparecem visíveis em herd.totalHeadCount, descreva as categorias visíveis em categorySummary e anote qualquer observação de escore/lote."
          : "Detecte automaticamente se a imagem é (shelf) prateleira/frascos de medicamentos, (invoice) nota fiscal/cupom de agropecuária ou (herd) folha de pesagem/brincos ou foto de bois no pasto/curral, e preencha os campos correspondentes com máxima precisão.";

  const systemInstruction = [
    "Você é um médico-veterinário especialista em pecuária bovina no Sul do Brasil (SC) e auditor de farmácia veterinária.",
    "Analise a imagem com precisão cirúrgica e responda em português (BR) no JSON estruturado pedido.",
    "",
    modeInstructions,
    "",
    "=== ESTOQUE ATUAL DA FAZENDA ===",
    ctx.medsSummary || "(vazio)",
    "",
    "=== ANIMAIS CADASTRADOS (AMOSTRA) ===",
    ctx.animalsSummary || "(nenhum)",
    "",
    "=== BASE CLÍNICA DE REFERÊNCIA DA FAZENDA ===",
    ctx.bulaSummary,
    "",
    "Regras de segurança clínica obrigatórias:",
    "- Nunca sugira misturar Pirosan com Izoot B12/Imizol.",
    "- Sempre sinalize corticoides (Dexa) como abortivos em vacas prenhes e valorize AINEs seguros (Meloxicam/Flunixina) como upgrade.",
    "- Sempre considere carência de abate para gado de corte (Izoot B12 28d muito superior a Imizol 241d; Landic bula nova 357d).",
    "- Não invente números ilegíveis: se um peso, brinco ou preço não estiver claro, deixe 0 ou vazio e avise em notes/clinicalAlerts.",
  ].join("\n");

  const res = await generateWithFallback(ai, {
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { data: rawBase64, mimeType } },
          {
            text: note
              ? `Analise esta imagem conforme as instruções. Observação do pecuarista: ${note}`
              : "Analise esta imagem conforme as instruções e retorne o JSON completo.",
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: IMAGE_ANALYSIS_SCHEMA,
      temperature: 0.15,
    },
  });

  const parsed = JSON.parse(res.text || "{}");
  return jsonResponse({ ok: true, analysis: parsed });
}

async function handleVoiceToken(context: Context) {
  const ai = getGeminiClient();
  const ctx = await buildFarmContextText(context);

  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
      newSessionExpireTime: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
      httpOptions: { apiVersion: "v1alpha" },
    },
  });

  const systemInstruction = [
    "Você é o assistente de voz da Fazenda & Farmácia Veterinária do Otávio, em Santa Catarina.",
    "Fale sempre em português do Brasil, de forma natural, direta, prática e concisa — como um gerente veterinário de confiança falando no viva-voz.",
    "Respostas curtas e claras (2 a 4 frases por turno, salvo se ele pedir a lista completa).",
    "Use as ferramentas (function calls) sempre que precisar consultar dados atualizados ou registrar aplicações, reposições ou pesagens.",
    "Antes de executar uma baixa grande ou alteração permanente, confirme rapidamente se tiver dúvida; quando ele pedir diretamente ('anota aí que apliquei...', 'comprei...', 'pesei...'), execute a ferramenta e confirme o saldo atualizado em voz alta.",
    "Sempre avise sobre segurança clínica: Dexa é abortiva em vacas prenhes; nunca juntar Pirosan com Izoot/Imizol; separar Perical B12 de Oxitetraciclinas.",
    "",
    "=== PANORAMA ATUAL DA FAZENDA (AO INICIAR LIGAÇÃO) ===",
    `Total de animais: ${(ctx.herdData.animals || []).length} | Lotes: ${(ctx.herdData.lots || []).length} | Piquetes: ${(ctx.herdData.paddocks || []).length}`,
    `Estoque atual: ${ctx.medsSummary || "vazio"}`,
    `Lista prioritária de compras: ${ctx.shoppingSummary || "nenhum item crítico"}`,
    `Animais em carência ativa: ${ctx.withdrawalsSummary || "nenhum"}`,
    `Doses atrasadas: ${ctx.agendaData.counts?.overdueDoses || 0} | Sanitário atrasado: ${ctx.agendaData.counts?.overdueSanitary || 0}`,
  ].join("\n");

  return jsonResponse({
    ok: true,
    token: token.name,
    model: LIVE_MODEL_PRIMARY,
    fallbackModel: LIVE_MODEL_FALLBACK,
    systemInstruction,
  });
}

async function handleVoiceTurn(req: Request, context: Context) {
  const body = await parseJsonBody<{
    text?: string;
    audioBase64?: string;
    mimeType?: string;
    history?: Array<{ role?: string; text?: string }>;
  }>(req);

  if (!body || (!body.text && !body.audioBase64)) {
    return jsonResponse({ error: "Envie texto ou áudio para o turno de voz." }, 400);
  }

  const ai = getGeminiClient();
  const ctx = await buildFarmContextText(context);

  const systemInstruction = [
    "Você é o assistente de voz da Fazenda & Farmácia Veterinária do Otávio (SC).",
    "Responda em português (BR) natural, direto e falável (sem markdown complexo, sem asteriscos ou tabelas — texto corrido pronto para leitura em voz alta).",
    "",
    `Estoque atual: ${ctx.medsSummary || "vazio"}`,
    `Lista de compras: ${ctx.shoppingSummary || "nenhum item no vermelho"}`,
    `Carências ativas: ${ctx.withdrawalsSummary || "nenhuma"}`,
    `Animais (${(ctx.herdData.animals || []).length}): ${ctx.animalsSummary || "nenhum"}`,
  ].join("\n");

  const parts: Array<Record<string, unknown>> = [];
  if (body.audioBase64) {
    parts.push({
      inlineData: {
        data: body.audioBase64.replace(/^data:[^;]+;base64,/, ""),
        mimeType: body.mimeType || "audio/webm",
      },
    });
  }
  const histText = (body.history || [])
    .slice(-6)
    .map((h) => `${h.role === "ai" ? "Assistente" : "Otávio"}: ${h.text}`)
    .join("\n");
  parts.push({
    text: [
      histText ? `Histórico recente:\n${histText}\n` : "",
      body.text
        ? `Pergunta do Otávio: ${body.text}`
        : "Ouça o áudio do Otávio, transcreva brevemente o que entendeu e responda de forma direta e prática em português.",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const res = await generateWithFallback(ai, {
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction,
      temperature: 0.25,
    },
  });

  return jsonResponse({
    ok: true,
    reply: (res.text || "").trim() || "Não consegui entender, pode repetir?",
  });
}

export default async (req: Request, context: Context) => {
  const auth = verifyRequestAuth(req, context);
  if (!auth.ok) return jsonResponse({ error: "Não autorizado." }, 401);

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  const url = new URL(req.url);
  const path = url.pathname;

  try {
    if (path === "/api/ai/analyze-image") {
      return await handleAnalyzeImage(req, context);
    }
    if (path === "/api/ai/voice-token") {
      return await handleVoiceToken(context);
    }
    if (path === "/api/ai/voice-turn") {
      return await handleVoiceTurn(req, context);
    }
    return jsonResponse({ error: "Endpoint de IA não encontrado." }, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao processar solicitação de IA.";
    console.error("Erro em /api/ai:", err);
    return jsonResponse({ error: message }, 500);
  }
};

export const config: Config = {
  path: ["/api/ai/analyze-image", "/api/ai/voice-token", "/api/ai/voice-turn"],
  method: ["POST"],
};
