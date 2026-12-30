import "dotenv/config";
import { Client, GatewayIntentBits, Partials } from "discord.js";
import { getCatalogSnapshot, farmApi } from "./apiClient.js";
import {
  analyzeImageAttachment,
  isAudioAttachment,
  isImageAttachment,
  parseAudioCommand,
  parseTextCommand,
} from "./aiParser.js";
import {
  buildAgendaEmbed,
  handleButtonInteraction,
  handleImageAnalysis,
  handleParsedIntent,
} from "./actionHandler.js";
import { startDailyScheduler } from "./scheduler.js";

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const CHANNEL_ID = (process.env.DISCORD_CHANNEL_ID || "").trim();
const AGENDA_CHANNEL_ID = (process.env.DISCORD_AGENDA_CHANNEL_ID || "").trim() || CHANNEL_ID;
const ALLOWED_USER_IDS = new Set(
  (process.env.DISCORD_ALLOWED_USER_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

if (!BOT_TOKEN || !CHANNEL_ID) {
  console.error("Configure DISCORD_BOT_TOKEN e DISCORD_CHANNEL_ID no arquivo .env.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once("clientReady", () => {
  console.log(`[bot] Online como ${client.user.tag} | Canal exclusivo: ${CHANNEL_ID}`);
  if (ALLOWED_USER_IDS.size === 0) {
    console.warn("[bot] ATENÇÃO: DISCORD_ALLOWED_USER_IDS está vazio! Defina seu ID de usuário no .env para maior segurança.");
  }
  startDailyScheduler(client, AGENDA_CHANNEL_ID);
});

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (message.channelId !== CHANNEL_ID) return;
  if (ALLOWED_USER_IDS.size > 0 && !ALLOWED_USER_IDS.has(message.author.id)) {
    return;
  }

  const content = (message.content || "").trim();
  const lower = content.toLowerCase();
  const audioAttachment = [...message.attachments.values()].find(isAudioAttachment);
  const imageAttachment = [...message.attachments.values()].find(isImageAttachment);

  try {
    // Atalhos diretos sem custo de IA
    if (!audioAttachment && !imageAttachment && (lower === "!ajuda" || lower === "!help")) {
      await handleParsedIntent(message, { intent: "unknown", transcript: content, summary: "Ajuda" }, "discord_text");
      return;
    }
    if (!audioAttachment && !imageAttachment && (lower === "!agenda" || lower === "!hoje")) {
      await message.channel.sendTyping();
      const agenda = await farmApi.getAgenda(7);
      await message.reply({ embeds: [buildAgendaEmbed(agenda)] });
      return;
    }
    if (!audioAttachment && !imageAttachment && lower === "!estoque") {
      await message.channel.sendTyping();
      await handleParsedIntent(message, { intent: "query_stock", transcript: content, summary: "Consulta estoque" }, "discord_text");
      return;
    }
    if (!audioAttachment && !imageAttachment && (lower === "!carencia" || lower === "!carência")) {
      await message.channel.sendTyping();
      await handleParsedIntent(message, { intent: "query_withdrawals", transcript: content, summary: "Consulta carências" }, "discord_text");
      return;
    }
    if (!audioAttachment && !imageAttachment && (lower === "!resumo" || lower === "!financeiro")) {
      await message.channel.sendTyping();
      await handleParsedIntent(message, { intent: "query_finance", transcript: content, summary: "Resumo financeiro" }, "discord_text");
      return;
    }

    if (!audioAttachment && !imageAttachment && !content) return;

    const kindLabel = imageAttachment ? "foto" : audioAttachment ? "áudio" : "texto";
    console.log(`[bot] Recebido de ${message.author.username} (${kindLabel}): ${content.slice(0, 80)}`);
    await message.channel.sendTyping();
    const typingTimer = setInterval(() => {
      message.channel.sendTyping().catch(() => {});
    }, 7000);

    try {
      const t0 = Date.now();
      const snapshot = await getCatalogSnapshot();
      console.log(`[bot] Snapshot carregado em ${Date.now() - t0}ms (${snapshot.meds.length} meds)`);

      if (imageAttachment) {
        const analysis = await analyzeImageAttachment(imageAttachment, content, snapshot);
        console.log(`[bot] Imagem analisada: modo=${analysis.detectedMode}`);
        await handleImageAnalysis(message, analysis, snapshot);
      } else if (audioAttachment) {
        const parsed = await parseAudioCommand(audioAttachment, content, snapshot);
        console.log(`[bot] Intent áudio: ${parsed.intent}`);
        await handleParsedIntent(message, parsed, "discord_audio");
      } else {
        const parsed = await parseTextCommand(content, snapshot);
        console.log(`[bot] Intent texto: ${parsed.intent}`);
        await handleParsedIntent(message, parsed, "discord_text");
      }
    } finally {
      clearInterval(typingTimer);
    }
  } catch (err) {
    console.error("[bot] Erro ao processar mensagem:", err);
    await message.reply(`Erro ao processar comando: ${err.message || "tente novamente."}`).catch(() => {});
  }
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isButton()) return;
  if (interaction.channelId !== CHANNEL_ID) return;
  try {
    await handleButtonInteraction(interaction, ALLOWED_USER_IDS);
  } catch (err) {
    console.error("[bot] Erro ao processar botão:", err);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: `Erro: ${err.message}`, ephemeral: true }).catch(() => {});
    }
  }
});

client.login(BOT_TOKEN);
