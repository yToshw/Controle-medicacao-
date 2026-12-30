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
        const [agenda, fin] = await Promise.all([
          farmApi.getAgenda(7),
          farmApi.getFinance().catch(() => null),
        ]);
        const embed = buildAgendaEmbed(agenda, "Lembrete Diário — Fazenda & Farmácia");
        const leavingSoon = (agenda.activeWithdrawals || []).filter(
          (w) => w.slaughterDaysLeft !== undefined && w.slaughterDaysLeft <= 2
        );
        if (leavingSoon.length > 0) {
          embed.addFields({
            name: `🟢 Liberando p/ abate em breve (${leavingSoon.length})`,
            value: leavingSoon
              .slice(0, 8)
              .map((w) => `• **${w.animalLabel}** (${w.slaughterDaysLeft === 0 ? "HOJE" : `em ${w.slaughterDaysLeft}d`})`)
              .join("\n"),
          });
        }
        if (fin?.shoppingList?.length > 0) {
          embed.addFields({
            name: `🛒 Lista prioritária de compras (${fin.shoppingList.length})`,
            value: fin.shoppingList
              .slice(0, 8)
              .map((s) => `• **${s.name}** (atual ${s.currentMl} ml · sugerido +${s.suggestedBuyMl} ml)`)
              .join("\n"),
          });
        }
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
