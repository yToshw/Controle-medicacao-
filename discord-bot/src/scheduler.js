import cron from "node-cron";
import { farmApi } from "./apiClient.js";
import { buildAgendaEmbed } from "./actionHandler.js";

export function startDailyScheduler(client, channelId) {
  const schedule = process.env.CRON_SCHEDULE || "0 7 * * *";
  const timezone = process.env.TIMEZONE || "America/Sao_Paulo";

  if (!cron.validate(schedule)) {
    console.warn(`[scheduler] CRON_SCHEDULE inválido: "${schedule}". Agendador desativado.`);
    return;
  }

  cron.schedule(
    schedule,
    async () => {
      try {
        const channel = await client.channels.fetch(channelId);
        if (!channel || !channel.isTextBased()) {
          console.warn("[scheduler] Canal configurado não encontrado ou sem suporte a texto.");
          return;
        }
        const agenda = await farmApi.getAgenda(7);
        const embed = buildAgendaEmbed(agenda, "Lembrete Diário — Fazenda & Farmácia");
        await channel.send({ embeds: [embed] });
        console.log("[scheduler] Lembrete diário enviado.");
      } catch (err) {
        console.error("[scheduler] Erro ao enviar lembrete diário:", err);
      }
    },
    { timezone }
  );

  console.log(`[scheduler] Lembrete diário ativo (${schedule} · ${timezone}).`);
}
