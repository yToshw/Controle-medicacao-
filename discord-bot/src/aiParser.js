import { GoogleGenAI, Type } from "@google/genai";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash"];
const MODEL_TIMEOUT_MS = 25000;

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Timeout (${Math.round(ms / 1000)}s) em ${label}`);
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function generateWithFallback(ai, params) {
  const candidates = [MODEL, ...FALLBACK_MODELS.filter((m) => m !== MODEL)];
  let lastErr = null;
  for (const model of candidates) {
    const t0 = Date.now();
    try {
      const res = await withTimeout(
        ai.models.generateContent({ model, ...params }),
        MODEL_TIMEOUT_MS,
        model
      );
      console.log(`[ai] ${model} respondeu em ${Date.now() - t0}ms`);
      return res;
    } catch (err) {
      lastErr = err;
      const status = err?.status;
      console.warn(`[ai] ${model} falhou (${status || "err"}) em ${Date.now() - t0}ms: ${String(err?.message || err).slice(0, 140)}`);
      if (![404, 429, 500, 503, 504].includes(status)) {
        throw err;
      }
    }
  }
  throw lastErr || new Error("Nenhum modelo Gemini respondeu.");
}

let aiClient = null;
function getAi() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY não configurada no .env do bot.");
  if (!aiClient) aiClient = new GoogleGenAI({ apiKey: key });
  return aiClient;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      enum: [
        "apply_meds",
        "update_last_treatment",
        "restock_med",
        "record_weighing",
        "move_paddock",
        "query_stock",
        "query_dose",
        "query_withdrawals",
        "query_agenda",
        "query_finance",
        "unknown",
      ],
      description:
        "Uma das ações: apply_meds, update_last_treatment, restock_med, record_weighing, move_paddock, query_stock, query_dose, query_withdrawals, query_agenda, query_finance, unknown",
    },
    transcript: {
      type: Type.STRING,
      description: "Transcrição fiel em português (se for áudio) ou texto original.",
    },
    summary: {
      type: Type.STRING,
      description: "Resumo curto e claro em português do que foi entendido.",
    },
    items: {
      type: Type.ARRAY,
      description: "Lista de medicações e doses para apply_meds.",
      items: {
        type: Type.OBJECT,
        properties: {
          medicationName: { type: Type.STRING },
          doseMl: { type: Type.NUMBER },
          via: { type: Type.STRING },
          durationDays: { type: Type.NUMBER },
        },
        required: ["medicationName", "doseMl"],
      },
    },
    medicationName: { type: Type.STRING },
    addMl: { type: Type.NUMBER },
    bottleVolumeMl: { type: Type.NUMBER },
    bottlePriceBrl: { type: Type.NUMBER },
    lotNumber: { type: Type.STRING },
    expiresAt: { type: Type.STRING, description: "Formato YYYY-MM-DD se mencionado." },
    animalTag: { type: Type.STRING, description: "Apenas código/brinco ou apelido curto." },
    lotName: { type: Type.STRING },
    paddockName: { type: Type.STRING },
    disease: { type: Type.STRING },
    durationDays: { type: Type.NUMBER },
    weightKg: { type: Type.NUMBER },
    note: { type: Type.STRING },
  },
  required: ["intent", "transcript", "summary"],
};

function buildSystemInstruction(snapshot) {
  const medNames = (snapshot.meds || []).map((m) => `${m.name} (${m.currentMl} ml)`).join(", ");
  const animalList = (snapshot.animals || [])
    .slice(0, 60)
    .map((a) => `${a.tagCode}${a.name ? `/${a.name}` : ""}${a.lastWeightKg ? ` ${a.lastWeightKg}kg` : ""}${a.isPregnant ? " [prenhe]" : ""}`)
    .join(", ");
  const lotList = (snapshot.lots || []).map((l) => l.name).join(", ");
  const paddockList = (snapshot.paddocks || []).map((p) => p.name).join(", ");

  return [
    "Você é o assistente veterinário e operacional de uma fazenda no Brasil.",
    "Sua tarefa é transcrever áudios (se houver) e converter mensagens livres sobre a farmácia veterinária e o rebanho em JSON estruturado.",
    "Mapeie nomes aproximados de remédios, lotes e piquetes para os nomes exatos cadastrados abaixo sempre que possível.",
    "",
    `Medicações cadastradas: ${medNames || "(nenhuma carregada)"}`,
    "Sinônimos de princípios ativos -> nome exato do frasco no estoque:",
    "- Enrofloxacina / Enrofloxacino / Enro -> Floxiclin",
    "- Dipirona -> Analget (Dipirona 50%)",
    "- Dexametasona / Corticoide -> Dexa (Calbos)",
    "- Oxitetraciclina LA -> Tormicina LA (ou Terramicina)",
    "- Sulfa / Sulfadiazina -> Tribissem",
    "- Diminazeno -> Pirosan | Imidocarb -> Izoot B12 (ou Imizol)",
    "- Cálcio -> Perical B12 | Butafosfan -> Catol | Antitóxico -> LiverTon",
    `Animais cadastrados: ${animalList || "(nenhum)"}`,
    `Lotes cadastrados: ${lotList || "(nenhum)"}`,
    `Piquetes cadastrados: ${paddockList || "(nenhum)"}`,
    "",
    "Regras de classificação:",
    "- Aplicação / baixa de remédio COM medicamentos e doses em mL -> intent: 'apply_meds' (preencha items[], animalTag/lotName/paddockName, disease). IMPORTANTE: NÃO preencha durationDays a menos que o usuário diga explicitamente quantos dias vai repetir (ex: 'por 3 dias'); o padrão é apenas baixa única hoje.",
    "- Complemento ou correção do último tratamento/aplicação SEM citar novas doses em mL (ex: 'foi aplicado no Gerson', 'era na Vermelhona', 'vincular ao brinco 520528', 'a doença era pneumonia') -> intent: 'update_last_treatment' (preencha animalTag, lotName e/ou disease).",
    "- Compra / reposição de frasco -> intent: 'restock_med' (preencha medicationName, addMl, bottleVolumeMl, bottlePriceBrl, lotNumber, expiresAt).",
    "- Pesagem de animal ou lote -> intent: 'record_weighing' (preencha animalTag ou lotName, weightKg).",
    "- Troca de piquete -> intent: 'move_paddock' (preencha lotName ou animalTag, paddockName).",
    "- Pergunta sobre estoque -> intent: 'query_stock' (preencha medicationName se citou um específico).",
    "- Pergunta de dose/bula por peso -> intent: 'query_dose' (preencha medicationName, weightKg e/ou animalTag).",
    "- Pergunta sobre animais em carência -> intent: 'query_withdrawals'.",
    "- Pergunta sobre agenda/doses do dia/vacinas/pendências -> intent: 'query_agenda'.",
    "- Pergunta sobre gastos/financeiro/lista de compras -> intent: 'query_finance'.",
    "- Mensagem fora do escopo ou ininteligível -> intent: 'unknown'.",
    "- Em números em português: 'vírgula' é decimal (ex: 2,5 ml = 2.5).",
  ].join("\n");
}

function inferAudioMimeType(attachment) {
  const ct = (attachment.contentType || "").toLowerCase();
  if (ct.startsWith("audio/")) return ct.split(";")[0];
  const name = (attachment.name || "").toLowerCase();
  if (name.endsWith(".ogg") || name.endsWith(".opus")) return "audio/ogg";
  if (name.endsWith(".mp3")) return "audio/mpeg";
  if (name.endsWith(".wav")) return "audio/wav";
  if (name.endsWith(".m4a")) return "audio/mp4";
  if (name.endsWith(".webm")) return "audio/webm";
  return "audio/ogg";
}

export function isAudioAttachment(attachment) {
  const ct = (attachment.contentType || "").toLowerCase();
  const name = (attachment.name || "").toLowerCase();
  return (
    ct.startsWith("audio/") ||
    /\.(ogg|opus|mp3|wav|m4a|webm)$/i.test(name)
  );
}

export function isImageAttachment(attachment) {
  const ct = (attachment.contentType || "").toLowerCase();
  const name = (attachment.name || "").toLowerCase();
  return (
    ct.startsWith("image/") ||
    /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(name)
  );
}

function inferImageMimeType(attachment) {
  const ct = (attachment.contentType || "").toLowerCase();
  if (ct.startsWith("image/")) return ct.split(";")[0];
  const name = (attachment.name || "").toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

const IMAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedMode: { type: Type.STRING, enum: ["shelf", "invoice", "herd"] },
    summary: { type: Type.STRING },
    clinicalAlerts: { type: Type.ARRAY, items: { type: Type.STRING } },
    shelfItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          activeIngredient: { type: Type.STRING },
          volumeMl: { type: Type.NUMBER },
          status: { type: Type.STRING, enum: ["upgrade", "new", "duplicate", "already_have"] },
          replacesMed: { type: Type.STRING },
          benefit: { type: Type.STRING },
          recommendation: { type: Type.STRING },
          estimatedPriceBrl: { type: Type.NUMBER },
        },
        required: ["name", "status", "benefit", "recommendation"],
      },
    },
    invoice: {
      type: Type.OBJECT,
      properties: {
        supplier: { type: Type.STRING },
        date: { type: Type.STRING },
        totalBrl: { type: Type.NUMBER },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              matchedMedName: { type: Type.STRING },
              category: { type: Type.STRING, enum: ["med", "feed", "other"] },
              quantityBottles: { type: Type.NUMBER },
              volumePerBottleMl: { type: Type.NUMBER },
              totalMl: { type: Type.NUMBER },
              unitPriceBrl: { type: Type.NUMBER },
              totalPriceBrl: { type: Type.NUMBER },
              lotNumber: { type: Type.STRING },
              expiresAt: { type: Type.STRING },
            },
            required: ["name", "category"],
          },
        },
      },
    },
    herd: {
      type: Type.OBJECT,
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
              sex: { type: Type.STRING },
              category: { type: Type.STRING },
              ageMonths: { type: Type.NUMBER },
              note: { type: Type.STRING },
            },
          },
        },
      },
    },
  },
  required: ["detectedMode", "summary"],
};

export async function analyzeImageAttachment(attachment, caption, snapshot) {
  const ai = getAi();
  const res = await fetch(attachment.url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar imagem do Discord (HTTP ${res.status}).`);
  }
  const arrayBuf = await res.arrayBuffer();
  if (arrayBuf.byteLength > 15 * 1024 * 1024) {
    throw new Error("Imagem muito grande (máximo 15 MB).");
  }
  const base64Image = Buffer.from(arrayBuf).toString("base64");
  const mimeType = inferImageMimeType(attachment);

  const medNames = (snapshot.meds || []).map((m) => `${m.name} (${m.currentMl} ml)`).join(", ");
  const animalList = (snapshot.animals || [])
    .slice(0, 60)
    .map((a) => `${a.tagCode}${a.name ? `/${a.name}` : ""}${a.lastWeightKg ? ` ${a.lastWeightKg}kg` : ""}`)
    .join(", ");

  const systemInstruction = [
    "Você é médico-veterinário auditor de farmácia e manejo bovino no Sul do Brasil (SC).",
    "Detecte automaticamente se a foto é:",
    "1) shelf: prateleira/balcão com frascos de remédios — identifique todos, compare com o estoque atual, explique o benefício de cada um, marque duplicidades (ex: várias oxitetraciclinas) e destaque explicitamente UPGRADES/TROCAS (ex: AINE não-abortivo vs Dexa; Izoot B12 28d vs Imizol 241d; penicilina cobrindo lacuna).",
    "2) invoice: nota fiscal ou cupom de agropecuária — extraia fornecedor, data, total e itens (remédios com totalMl, preço, lote e validade; rações como feed).",
    "3) herd: caderno/folha de pesagem e brincos (transcreva entries[]) OU foto real de lote de bois (conte totalHeadCount e descreva categorias).",
    "",
    `Estoque atual: ${medNames || "(vazio)"}`,
    `Animais cadastrados: ${animalList || "(nenhum)"}`,
    "Preserve regras clínicas: nunca juntar Pirosan + Izoot/Imizol; Dexa é abortiva em prenhes; priorize carência curta para corte.",
  ].join("\n");

  const response = await generateWithFallback(ai, {
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { data: base64Image, mimeType } },
          {
            text: caption
              ? `Analise a imagem com precisão. Legenda do pecuarista: ${caption}`
              : "Analise esta imagem automaticamente (prateleira de remédios, NF de agropecuária ou bois/pesagens) e retorne o JSON.",
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: IMAGE_SCHEMA,
      temperature: 0.15,
    },
  });

  return JSON.parse(response.text || "{}");
}

export async function parseTextCommand(text, snapshot) {
  const ai = getAi();
  const response = await generateWithFallback(ai, {
    contents: [
      {
        role: "user",
        parts: [{ text: `Mensagem do usuário:\n${text}` }],
      },
    ],
    config: {
      systemInstruction: buildSystemInstruction(snapshot),
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const raw = response.text || "{}";
  return JSON.parse(raw);
}

export async function parseAudioCommand(attachment, extraText, snapshot) {
  const ai = getAi();
  const res = await fetch(attachment.url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar áudio do Discord (HTTP ${res.status}).`);
  }
  const arrayBuf = await res.arrayBuffer();
  const maxBytes = 18 * 1024 * 1024;
  if (arrayBuf.byteLength > maxBytes) {
    throw new Error("Áudio muito grande (máximo 18 MB).");
  }
  const base64Audio = Buffer.from(arrayBuf).toString("base64");
  const mimeType = inferAudioMimeType(attachment);

  const parts = [
    {
      inlineData: {
        data: base64Audio,
        mimeType,
      },
    },
    {
      text: extraText
        ? `Transcreva o áudio em português e interprete a solicitação. Texto complementar: ${extraText}`
        : "Transcreva este áudio em português e interprete a solicitação para o JSON estruturado.",
    },
  ];

  const response = await generateWithFallback(ai, {
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: buildSystemInstruction(snapshot),
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const raw = response.text || "{}";
  return JSON.parse(raw);
}
