import crypto from "node:crypto";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { farmApi } from "./apiClient.js";

const PENDING_TTL_MS = 10 * 60 * 1000;
const pendingActions = new Map();
const undoRecords = new Map();
let lastTreatmentId = null;

function cleanupMaps() {
  const now = Date.now();
  for (const [k, v] of pendingActions.entries()) {
    if (now - v.createdAt > PENDING_TTL_MS) pendingActions.delete(k);
  }
  for (const [k, v] of undoRecords.entries()) {
    if (now - v.createdAt > 6 * 60 * 60 * 1000) undoRecords.delete(k);
  }
}

function fmtMl(n) {
  const val = Number(n) || 0;
  return Number.isInteger(val) ? `${val} ml` : `${val.toFixed(1).replace(".", ",")} ml`;
}

function fmtBrl(n) {
  return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function fmtDateBr(iso) {
  if (!iso) return "-";
  const s = String(iso).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  }
  return s;
}

export function buildAgendaEmbed(agenda, title = "Agenda da Fazenda") {
  const c = agenda.counts || {};
  const lines = [];

  if (agenda.overdueDoses?.length) {
    lines.push(
      `**Doses atrasadas (${agenda.overdueDoses.length})**\n` +
        agenda.overdueDoses
          .slice(0, 8)
          .map((d) => `• ${d.medicationName} (${fmtMl(d.doseMl)}) — ${d.animalLabel} · ${d.disease}`)
          .join("\n")
    );
  }
  if (agenda.pendingDosesToday?.length) {
    lines.push(
      `**Próximas doses (7d: ${agenda.pendingDosesToday.length})**\n` +
        agenda.pendingDosesToday
          .slice(0, 8)
          .map((d) => `• ${fmtDateBr(d.scheduledFor)} — ${d.medicationName} (${fmtMl(d.doseMl)}) · ${d.animalLabel}`)
          .join("\n")
    );
  }
  if (agenda.overdueSanitary?.length) {
    lines.push(
      `**Sanitário atrasado (${agenda.overdueSanitary.length})**\n` +
        agenda.overdueSanitary
          .slice(0, 6)
          .map((e) => `• ${e.title} (era ${fmtDateBr(e.dueDate)})`)
          .join("\n")
    );
  }
  if (agenda.upcomingSanitary?.length) {
    lines.push(
      `**Vacinas / Sanitário próximos (${agenda.upcomingSanitary.length})**\n` +
        agenda.upcomingSanitary
          .slice(0, 6)
          .map((e) => `• ${fmtDateBr(e.dueDate)} — ${e.title}`)
          .join("\n")
    );
  }
  if (agenda.activeWithdrawals?.length) {
    lines.push(
      `**Animais em carência (${agenda.activeWithdrawals.length})**\n` +
        agenda.activeWithdrawals
          .slice(0, 8)
          .map((w) => {
            const parts = [];
            if (w.slaughterWithdrawalUntil) parts.push(`Abate até ${fmtDateBr(w.slaughterWithdrawalUntil)}`);
            if (w.milkWithdrawalUntil) parts.push(`Leite até ${fmtDateBr(w.milkWithdrawalUntil)}`);
            return `• ${w.animalLabel}: ${parts.join(" | ")}`;
          })
          .join("\n")
    );
  }
  if (agenda.lowStockMeds?.length) {
    lines.push(
      `**Estoque no vermelho (${agenda.lowStockMeds.length})**\n` +
        agenda.lowStockMeds
          .slice(0, 10)
          .map((m) => `• ${m.name}: ${fmtMl(m.current)} / ${fmtMl(m.capacity)}`)
          .join("\n")
    );
  }
  if (agenda.expiringSoonMeds?.length) {
    lines.push(
      `**Validade próxima (${agenda.expiringSoonMeds.length})**\n` +
        agenda.expiringSoonMeds
          .slice(0, 6)
          .map((m) => `• ${m.name}: vence ${fmtDateBr(m.expiresAt)}`)
          .join("\n")
    );
  }

  const danger = (c.overdueDoses || 0) > 0 || (c.overdueSanitary || 0) > 0 || (c.lowStockMeds || 0) > 0;
  return new EmbedBuilder()
    .setTitle(title)
    .setColor(danger ? 0xdc2626 : 0x0f766e)
    .setDescription(lines.length ? lines.join("\n\n").slice(0, 4000) : "Tudo em dia! Sem pendências ou frascos no vermelho.")
    .setFooter({ text: `Data: ${fmtDateBr(agenda.today)} · Backend: ${agenda.storageBackend || "blobs"}` })
    .setTimestamp();
}

export async function handleParsedIntent(message, parsed, source) {
  cleanupMaps();
  const intent = parsed.intent || "unknown";
  const transcriptField =
    source === "discord_audio" && parsed.transcript
      ? `> *“${parsed.transcript.slice(0, 400)}”*\n\n`
      : "";

  // ===== Consultas imediatas =====
  if (intent === "query_stock") {
    const data = await farmApi.getMeds();
    const meds = data.meds || [];
    const q = (parsed.medicationName || "").toLowerCase().trim();
    const matched = q
      ? meds.filter((m) => m.name.toLowerCase().includes(q))
      : meds;

    const embed = new EmbedBuilder()
      .setTitle(q ? `Estoque: ${parsed.medicationName}` : "Estoque da Farmácia")
      .setColor(0x0f766e)
      .setDescription(
        transcriptField +
          (matched.length
            ? matched
                .slice(0, 25)
                .map((m) => {
                  const pct = m.capacity > 0 ? Math.round((m.current / m.capacity) * 100) : 0;
                  const mark = pct <= 20 ? "🔴" : pct <= 50 ? "🟡" : "🟢";
                  return `${mark} **${m.name}**: ${fmtMl(m.current)} / ${fmtMl(m.capacity)} (${pct}%)${m.expiresAt ? ` · Val: ${fmtDateBr(m.expiresAt)}` : ""}`;
                })
                .join("\n")
            : "Nenhuma medicação encontrada com esse nome.")
      );
    await message.reply({ embeds: [embed] });
    return;
  }

  if (intent === "query_dose") {
    if (!parsed.medicationName) {
      await message.reply("Informe qual medicamento quer consultar a dose (ex: *Qual a dose de Pirosan pra 300 kg?*).");
      return;
    }
    const res = await farmApi.calcDose(parsed.medicationName, parsed.weightKg || 0, parsed.animalTag || "");
    const lines = [
      `**Regra de bula:** ${res.doseRule}`,
      `**Via:** ${res.via} · **Freq.:** ${res.freq}`,
    ];
    if (res.weightKg > 0) {
      lines.push(`**Dose para ${res.weightKg} kg${res.animalLabel ? ` (${res.animalLabel})` : ""}:** **${res.recommendedLabel}**${res.injectionSites > 1 ? ` (dividir em ${res.injectionSites} pontos)` : ""}`);
    }
    lines.push(`**Carência:** ${res.carencia}`);
    if (res.alerta) lines.push(`⚠️ **Atenção:** ${res.alerta}`);
    for (const a of res.alerts || []) {
      lines.push(`${a.severity === "critical" || a.severity === "danger" ? "🚫" : "⚠️"} **${a.title}:** ${a.message}`);
    }
    const embed = new EmbedBuilder()
      .setTitle(`Bula / Dose: ${res.med}`)
      .setColor(res.alerts?.some((a) => a.severity === "critical" || a.severity === "danger") ? 0xdc2626 : 0x0284c7)
      .setDescription(transcriptField + lines.join("\n"));
    await message.reply({ embeds: [embed] });
    return;
  }

  if (intent === "query_withdrawals") {
    const data = await farmApi.getWithdrawals();
    const list = data.withdrawals || data.activeWithdrawals || [];
    const embed = new EmbedBuilder()
      .setTitle("Animais em Carência Ativa")
      .setColor(list.length ? 0xd97706 : 0x16a34a)
      .setDescription(
        transcriptField +
          (list.length
            ? list
                .map((w) => {
                  const p = [];
                  if (w.slaughterWithdrawalUntil) p.push(`Abate: **${fmtDateBr(w.slaughterWithdrawalUntil)}** (${w.slaughterDaysLeft}d)`);
                  if (w.milkWithdrawalUntil) p.push(`Leite: **${fmtDateBr(w.milkWithdrawalUntil)}** (${w.milkDaysLeft}d)`);
                  return `• **${w.animalLabel}** (${w.disease}) — ${p.join(" | ")}`;
                })
                .join("\n")
            : "Nenhum animal em carência ativa no momento.")
      );
    await message.reply({ embeds: [embed] });
    return;
  }

  if (intent === "query_agenda") {
    const agenda = await farmApi.getAgenda(7);
    await message.reply({ embeds: [buildAgendaEmbed(agenda)] });
    return;
  }

  if (intent === "query_finance") {
    const rep = await farmApi.getFinance();
    const embed = new EmbedBuilder()
      .setTitle(`Resumo Financeiro (${rep.month})`)
      .setColor(0x0f766e)
      .setDescription(transcriptField + "```" + (rep.whatsappText || "").slice(0, 3800) + "```");
    await message.reply({ embeds: [embed] });
    return;
  }

  // Se o usuário mandou só o animal/lote/doença sem citar doses, vincula ao último tratamento
  let effectiveIntent = intent;
  if (
    effectiveIntent === "apply_meds" &&
    (!Array.isArray(parsed.items) || parsed.items.filter((i) => i.medicationName && i.doseMl > 0).length === 0) &&
    (parsed.animalTag || parsed.lotName || parsed.disease)
  ) {
    effectiveIntent = "update_last_treatment";
  }

  if (effectiveIntent === "update_last_treatment") {
    if (!parsed.animalTag && !parsed.lotName && !parsed.disease) {
      await message.reply("Informe qual animal, lote ou doença deseja vincular ao último tratamento.");
      return;
    }
    let targetTreatmentId = lastTreatmentId;
    let targetSummary = "";
    if (!targetTreatmentId) {
      const trData = await farmApi.getTreatments();
      const latest = (trData.treatments || [])[0];
      if (latest) {
        targetTreatmentId = latest.id;
        targetSummary = `${latest.disease} (${(latest.doses || []).map((d) => d.medicationName).filter((v, i, a) => a.indexOf(v) === i).join(", ")})`;
      }
    }
    if (!targetTreatmentId) {
      await message.reply("Não encontrei nenhum tratamento recente para vincular.");
      return;
    }

    const res = await farmApi.updateTreatment(targetTreatmentId, {
      animalTag: parsed.animalTag || undefined,
      lotName: parsed.lotName || undefined,
      disease: parsed.disease || undefined,
    });
    const tr = res.treatment || {};
    const lines = [
      `Tratamento atualizado${targetSummary ? `: **${targetSummary}**` : ""}.`,
    ];
    if (parsed.animalTag) lines.push(`**Animal vinculado:** ${parsed.animalTag}`);
    if (parsed.lotName) lines.push(`**Lote vinculado:** ${parsed.lotName}`);
    if (parsed.disease) lines.push(`**Doença / Motivo:** ${parsed.disease}`);
    if (tr.slaughterWithdrawalUntil) lines.push(`**Carência abate transferida até:** ${fmtDateBr(tr.slaughterWithdrawalUntil)}`);
    if (tr.milkWithdrawalUntil) lines.push(`**Carência leite transferida até:** ${fmtDateBr(tr.milkWithdrawalUntil)}`);
    lines.push("Histórico de movimentações e ficha clínica atualizados automaticamente.");

    const embed = new EmbedBuilder()
      .setTitle("Tratamento e Carência Vinculados")
      .setColor(0x16a34a)
      .setDescription(transcriptField + lines.join("\n"))
      .setTimestamp();
    await message.reply({ embeds: [embed] });
    return;
  }

  // ===== Mutações (preview com Confirmar / Cancelar) =====
  if (!["apply_meds", "restock_med", "record_weighing", "move_paddock"].includes(effectiveIntent)) {
    const embed = new EmbedBuilder()
      .setTitle("Não entendi o comando")
      .setColor(0x64748b)
      .setDescription(
        transcriptField +
          "Exemplos que entendo por áudio ou texto:\n" +
          "• *Apliquei 10 ml de Floxiclin e 15 ml de Analget no bezerro 14 do piquete 3 por pneumonia*\n" +
          "• *Comprei um frasco de 100 ml de Izoot B12 por 95 reais*\n" +
          "• *Pesei o bezerro 14 com 185 kg*\n" +
          "• *Movi o lote 2 para o piquete 5*\n" +
          "• *Quanto tem de Hepavet?* / *Qual a dose de Pirosan pra 300 kg?*\n" +
          "• *Quais animais estão em carência?* / `!agenda` / `!estoque`"
      );
    await message.reply({ embeds: [embed] });
    return;
  }

  const lines = [];
  if (intent === "apply_meds") {
    const items = (parsed.items || []).filter((i) => i.medicationName && i.doseMl > 0);
    if (!items.length) {
      await message.reply("Não consegui identificar a medicação e a dose (mL). Pode repetir?");
      return;
    }
    lines.push("**Ação:** Aplicar medicação / dar baixa no estoque");
    lines.push("**Itens:** " + items.map((i) => `${i.medicationName} (${fmtMl(i.doseMl)})`).join(", "));
    if (parsed.animalTag) lines.push(`**Animal:** ${parsed.animalTag}`);
    if (parsed.lotName) lines.push(`**Lote:** ${parsed.lotName}`);
    if (parsed.paddockName) lines.push(`**Piquete:** ${parsed.paddockName}`);
    if (parsed.disease) lines.push(`**Motivo/Doença:** ${parsed.disease}`);
    if (parsed.durationDays) lines.push(`**Duração:** ${parsed.durationDays} dia(s)`);
  } else if (intent === "restock_med") {
    if (!parsed.medicationName || !parsed.addMl) {
      await message.reply("Preciso do nome da medicação e da quantidade (mL) comprada/reposta.");
      return;
    }
    lines.push("**Ação:** Reposição / Compra");
    lines.push(`**Medicação:** ${parsed.medicationName} (+${fmtMl(parsed.addMl)})`);
    if (parsed.bottlePriceBrl) lines.push(`**Valor:** ${fmtBrl(parsed.bottlePriceBrl)}`);
    if (parsed.lotNumber) lines.push(`**Lote:** ${parsed.lotNumber}`);
    if (parsed.expiresAt) lines.push(`**Validade:** ${fmtDateBr(parsed.expiresAt)}`);
  } else if (intent === "record_weighing") {
    if (!parsed.weightKg || (!parsed.animalTag && !parsed.lotName)) {
      await message.reply("Preciso do animal/lote e do peso (kg).");
      return;
    }
    lines.push("**Ação:** Registrar pesagem");
    if (parsed.animalTag) lines.push(`**Animal:** ${parsed.animalTag}`);
    if (parsed.lotName) lines.push(`**Lote:** ${parsed.lotName}`);
    lines.push(`**Peso:** ${parsed.weightKg} kg`);
  } else if (intent === "move_paddock") {
    if (!parsed.paddockName || (!parsed.lotName && !parsed.animalTag)) {
      await message.reply("Preciso do lote (ou animal) e do piquete de destino.");
      return;
    }
    lines.push("**Ação:** Troca de piquete");
    if (parsed.lotName) lines.push(`**Lote:** ${parsed.lotName}`);
    if (parsed.animalTag) lines.push(`**Animal:** ${parsed.animalTag}`);
    lines.push(`**Destino:** ${parsed.paddockName}`);
  }

  const tokenId = crypto.randomBytes(5).toString("hex");
  pendingActions.set(tokenId, {
    createdAt: Date.now(),
    userId: message.author.id,
    actor: message.author.username,
    source,
    parsed,
  });

  const embed = new EmbedBuilder()
    .setTitle("Confirme a ação")
    .setColor(0xd97706)
    .setDescription(transcriptField + lines.join("\n"))
    .setFooter({ text: `Origem: ${source === "discord_audio" ? "Áudio" : "Texto"} · Expira em 10 min` });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`confirm:${tokenId}`)
      .setLabel("Confirmar")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cancel:${tokenId}`)
      .setLabel("Cancelar")
      .setStyle(ButtonStyle.Secondary)
  );

  await message.reply({ embeds: [embed], components: [row] });
}

export async function handleImageAnalysis(message, analysis, snapshot) {
  cleanupMaps();
  const mode = analysis.detectedMode || "shelf";
  const lines = [];
  if (analysis.summary) lines.push(analysis.summary);

  for (const al of analysis.clinicalAlerts || []) {
    lines.push(`⚠️ ${al}`);
  }

  let hasActionable = false;
  let confirmLabel = "Confirmar";

  if (mode === "shelf" && Array.isArray(analysis.shelfItems) && analysis.shelfItems.length > 0) {
    lines.push(`\n**Medicamentos identificados (${analysis.shelfItems.length}):**`);
    for (const item of analysis.shelfItems.slice(0, 20)) {
      const icon =
        item.status === "upgrade"
          ? "⭐ **TROCA/UPGRADE**"
          : item.status === "duplicate"
            ? "⚠️ **DUPLICADO**"
            : item.status === "already_have"
              ? "✓ Já tem"
              : "🆕 **NOVO**";
      lines.push(
        `• ${icon} **${item.name}**${item.volumeMl ? ` (${fmtMl(item.volumeMl)})` : ""}${item.replacesMed ? ` vs *${item.replacesMed}*` : ""}\n  ${item.benefit} → _${item.recommendation}_`
      );
    }
    const recommended = analysis.shelfItems.filter((i) => i.status === "upgrade" || i.status === "new");
    if (recommended.length > 0) {
      hasActionable = true;
      confirmLabel = `Cadastrar/Repor ${recommended.length} Recomendado(s)`;
    }
  } else if (mode === "invoice" && analysis.invoice?.items?.length > 0) {
    const inv = analysis.invoice;
    lines.push(
      `\n**Nota Fiscal${inv.supplier ? ` — ${inv.supplier}` : ""}${inv.totalBrl ? ` (${fmtBrl(inv.totalBrl)})` : ""}:**`
    );
    for (const it of inv.items.slice(0, 20)) {
      const ml = it.totalMl || (it.quantityBottles || 1) * (it.volumePerBottleMl || 0);
      lines.push(
        `• **${it.name}** [${it.category === "med" ? "Remédio" : it.category === "feed" ? "Ração/Insumo" : "Outro"}]${ml ? ` · +${fmtMl(ml)}` : ""}${it.totalPriceBrl ? ` · ${fmtBrl(it.totalPriceBrl)}` : ""}`
      );
    }
    if (inv.items.some((i) => i.category === "med")) {
      hasActionable = true;
      confirmLabel = "Dar Entrada da NF no Estoque";
    }
  } else if (mode === "herd" && analysis.herd) {
    const h = analysis.herd;
    lines.push(
      `\n**Contagem identificada:** **${h.totalHeadCount || (h.entries || []).length} cabeça(s)**${h.categorySummary ? ` (${h.categorySummary})` : ""}`
    );
    if (h.notes) lines.push(h.notes);
    if (Array.isArray(h.entries) && h.entries.length > 0) {
      lines.push(
        "\n**Animais / Pesagens lidas:**\n" +
          h.entries
            .slice(0, 25)
            .map(
              (e) =>
                `• Brinco **${e.tagCode || "?"}**${e.name ? ` (${e.name})` : ""}${e.weightKg ? ` — **${e.weightKg} kg**` : ""}${e.sex ? ` · ${e.sex}` : ""}`
            )
            .join("\n")
      );
      hasActionable = true;
      confirmLabel = `Lançar ${h.entries.length} Registro(s) no Rebanho`;
    }
  }

  const titleMap = {
    shelf: "Scanner IA — Prateleira & Sugestões de Troca",
    invoice: "Scanner IA — Nota Fiscal Agropecuária",
    herd: "Scanner IA — Contagem de Bois & Pesagens",
  };

  const embed = new EmbedBuilder()
    .setTitle(titleMap[mode] || "Análise de Imagem IA")
    .setColor(0x0369a1)
    .setDescription(lines.join("\n").slice(0, 4000))
    .setTimestamp();

  const components = [];
  if (hasActionable) {
    const tokenId = crypto.randomBytes(5).toString("hex");
    pendingActions.set(tokenId, {
      createdAt: Date.now(),
      userId: message.author.id,
      actor: message.author.username,
      source: "discord_text",
      kind: "image_apply",
      analysis,
      snapshot,
    });
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`confirm_img:${tokenId}`)
          .setLabel(confirmLabel.slice(0, 80))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`cancel:${tokenId}`)
          .setLabel("Cancelar")
          .setStyle(ButtonStyle.Secondary)
      )
    );
  }

  await message.reply({ embeds: [embed], components });
}

export async function handleButtonInteraction(interaction, allowedUserIds) {
  cleanupMaps();
  const [action, tokenId] = (interaction.customId || "").split(":");
  if (!["confirm", "confirm_img", "cancel", "undo"].includes(action) || !tokenId) return;

  if (allowedUserIds.size > 0 && !allowedUserIds.has(interaction.user.id)) {
    await interaction.reply({ content: "Você não tem permissão para confirmar ações neste canal.", ephemeral: true });
    return;
  }

  if (action === "cancel") {
    pendingActions.delete(tokenId);
    const embed = EmbedBuilder.from(interaction.message.embeds[0] || new EmbedBuilder())
      .setTitle("Cancelado")
      .setColor(0x64748b);
    await interaction.update({ embeds: [embed], components: [] });
    return;
  }

  if (action === "undo") {
    const rec = undoRecords.get(tokenId);
    if (!rec || !rec.movementIds?.length) {
      await interaction.reply({ content: "Nada para desfazer ou registro expirado.", ephemeral: true });
      return;
    }
    await interaction.deferUpdate();
    const results = [];
    for (const mid of rec.movementIds) {
      try {
        await farmApi.undoMovement(mid);
        results.push(`✓ ${mid}`);
      } catch (err) {
        results.push(`✗ ${mid}: ${err.message}`);
      }
    }
    undoRecords.delete(tokenId);
    const embed = EmbedBuilder.from(interaction.message.embeds[0] || new EmbedBuilder())
      .setTitle("Ação Desfeita")
      .setColor(0x64748b)
      .addFields({ name: "Reversão", value: results.join("\n").slice(0, 1000) });
    await interaction.editReply({ embeds: [embed], components: [] });
    return;
  }

  if (action === "confirm_img") {
    const pending = pendingActions.get(tokenId);
    if (!pending || pending.kind !== "image_apply") {
      await interaction.reply({ content: "Essa análise de imagem expirou ou já foi aplicada.", ephemeral: true });
      return;
    }
    pendingActions.delete(tokenId);
    await interaction.deferUpdate();

    const { analysis, snapshot, actor } = pending;
    const mode = analysis.detectedMode || "shelf";
    const doneLines = [];
    try {
      if (mode === "shelf") {
        const items = (analysis.shelfItems || []).filter((i) => i.status === "upgrade" || i.status === "new");
        for (const it of items) {
          const existing = (snapshot.meds || []).find((m) => m.name.toLowerCase() === it.name.toLowerCase());
          const vol = Number(it.volumeMl) > 0 ? Number(it.volumeMl) : 100;
          if (existing) {
            await farmApi.restockMed({
              medicationId: existing.id,
              addMl: vol,
              bottleVolumeMl: vol,
              bottlePriceBrl: it.estimatedPriceBrl || undefined,
              source: "discord_text",
              actor,
              note: `Scanner Foto Discord: ${it.recommendation || ""}`.slice(0, 140),
            });
            doneLines.push(`• Reposto **${existing.name}** (+${fmtMl(vol)})`);
          } else {
            await farmApi.createMed({
              name: it.name,
              current: vol,
              capacity: vol,
              minStockMl: 20,
              bottlePriceBrl: it.estimatedPriceBrl || 0,
              note: [it.activeIngredient, it.benefit].filter(Boolean).join(" · ").slice(0, 140),
            });
            doneLines.push(`• Cadastrado **${it.name}** (${fmtMl(vol)})`);
          }
        }
      } else if (mode === "invoice") {
        const medsItems = (analysis.invoice?.items || []).filter((i) => i.category === "med");
        for (const it of medsItems) {
          const totalMl =
            Number(it.totalMl) > 0
              ? Number(it.totalMl)
              : (Number(it.quantityBottles) || 1) * (Number(it.volumePerBottleMl) || 100);
          const bottleVol = Number(it.volumePerBottleMl) > 0 ? Number(it.volumePerBottleMl) : totalMl;
          const key = (it.matchedMedName || it.name || "").toLowerCase();
          const existing = (snapshot.meds || []).find(
            (m) => m.name.toLowerCase() === key || m.name.toLowerCase().includes(key)
          );
          if (existing) {
            await farmApi.restockMed({
              medicationId: existing.id,
              addMl: totalMl,
              bottleVolumeMl: bottleVol,
              bottlePriceBrl: it.unitPriceBrl || it.totalPriceBrl || undefined,
              lotNumber: it.lotNumber || undefined,
              expiresAt: it.expiresAt || undefined,
              source: "discord_text",
              actor,
              note: `NF ${analysis.invoice?.supplier || "Agropecuária"}`,
            });
            doneLines.push(`• NF reposta: **${existing.name}** (+${fmtMl(totalMl)})`);
          } else {
            await farmApi.createMed({
              name: it.name,
              current: totalMl,
              capacity: bottleVol,
              minStockMl: 20,
              lotNumber: it.lotNumber || "",
              expiresAt: it.expiresAt || null,
              bottlePriceBrl: it.unitPriceBrl || it.totalPriceBrl || 0,
              note: `NF ${analysis.invoice?.supplier || "Agropecuária"}`,
            });
            doneLines.push(`• NF cadastrada: **${it.name}** (${fmtMl(totalMl)})`);
          }
        }
      } else if (mode === "herd") {
        for (const en of analysis.herd?.entries || []) {
          const tag = String(en.tagCode || "").trim();
          const existing = (snapshot.animals || []).find(
            (a) =>
              (tag && String(a.tagCode).toLowerCase() === tag.toLowerCase()) ||
              (en.name && a.name && a.name.toLowerCase() === en.name.toLowerCase())
          );
          if (existing && Number(en.weightKg) > 0) {
            await farmApi.recordWeighing({
              animalId: existing.id,
              weightKg: Number(en.weightKg),
              source: "discord_text",
            });
            doneLines.push(`• Pesagem **${existing.tagCode}**: ${en.weightKg} kg`);
          } else if (tag) {
            const created = await farmApi.createAnimal({
              tagCode: tag,
              name: en.name || "",
              category: en.category || "Garrote",
              sex: en.sex === "F" ? "F" : "M",
              lastWeightKg: Number(en.weightKg) || 0,
              note: en.note || "Foto via Discord",
            });
            if (Number(en.weightKg) > 0 && created?.animal?.id) {
              await farmApi.recordWeighing({
                animalId: created.animal.id,
                weightKg: Number(en.weightKg),
                source: "discord_text",
              });
            }
            doneLines.push(`• Novo animal **${tag}**${en.weightKg ? ` (${en.weightKg} kg)` : ""}`);
          }
        }
      }

      const embed = new EmbedBuilder()
        .setTitle("Foto Processada e Salva na Nuvem")
        .setColor(0x16a34a)
        .setDescription(doneLines.length ? doneLines.join("\n").slice(0, 4000) : "Nenhum item pendente para gravar.")
        .setTimestamp();
      await interaction.editReply({ embeds: [embed], components: [] });
    } catch (err) {
      const embed = new EmbedBuilder()
        .setTitle("Erro ao aplicar itens da foto")
        .setColor(0xdc2626)
        .setDescription(err.message || "Falha ao salvar itens.");
      await interaction.editReply({ embeds: [embed], components: [] });
    }
    return;
  }

  // confirm
  const pending = pendingActions.get(tokenId);
  if (!pending) {
    await interaction.reply({ content: "Essa confirmação expirou ou já foi processada.", ephemeral: true });
    return;
  }
  pendingActions.delete(tokenId);
  await interaction.deferUpdate();

  const { parsed, source, actor } = pending;
  try {
    let resultLines = [];
    let movementIds = [];

    if (parsed.intent === "apply_meds") {
      const res = await farmApi.applyMeds({
        items: parsed.items,
        animalTag: parsed.animalTag || undefined,
        lotName: parsed.lotName || undefined,
        paddockName: parsed.paddockName || undefined,
        disease: parsed.disease || "Aplicação via Discord",
        durationDays: parsed.durationDays || undefined,
        source,
        actor,
        note: parsed.transcript || "",
      });
      movementIds = (res.movements || []).map((m) => m.id);
      if (res.treatment?.id) lastTreatmentId = res.treatment.id;
      resultLines.push(
        "**Baixas realizadas:**\n" +
          (res.movements || [])
            .map((m) => `• **${m.medicationName}**: ${fmtMl(m.deltaMl)} (saldo: ${fmtMl(m.balanceAfterMl)})`)
            .join("\n")
      );
      if (res.animal) {
        resultLines.push(`**Animal:** ${res.animal.tagCode}${res.animal.name ? ` (${res.animal.name})` : ""}`);
      }
      if (res.totalCostBrl > 0) resultLines.push(`**Custo estimado:** ${fmtBrl(res.totalCostBrl)}`);
      if (res.treatment?.slaughterWithdrawalUntil) {
        resultLines.push(`**Carência abate até:** ${fmtDateBr(res.treatment.slaughterWithdrawalUntil)}`);
      }
      if (res.treatment?.milkWithdrawalUntil) {
        resultLines.push(`**Carência leite até:** ${fmtDateBr(res.treatment.milkWithdrawalUntil)}`);
      }
      const pendingDoses = (res.doses || []).filter((d) => d.status === "pending").length;
      if (pendingDoses > 0) resultLines.push(`**Próximas doses agendadas:** ${pendingDoses}`);
      for (const a of res.alerts || []) {
        resultLines.push(`${a.severity === "critical" || a.severity === "danger" ? "🚫" : "⚠️"} **${a.title}:** ${a.message}`);
      }
    } else if (parsed.intent === "restock_med") {
      const res = await farmApi.restockMed({
        medicationName: parsed.medicationName,
        addMl: parsed.addMl,
        bottleVolumeMl: parsed.bottleVolumeMl || parsed.addMl,
        bottlePriceBrl: parsed.bottlePriceBrl || undefined,
        lotNumber: parsed.lotNumber || undefined,
        expiresAt: parsed.expiresAt || undefined,
        source,
        actor,
        note: parsed.transcript || "",
      });
      if (res.movement?.id) movementIds = [res.movement.id];
      resultLines.push(
        `**${res.med?.name || parsed.medicationName}:** +${fmtMl(parsed.addMl)} (novo saldo: **${fmtMl(res.med?.current)}** / ${fmtMl(res.med?.capacity)})`
      );
      if (res.med?.costPerMl > 0) resultLines.push(`**Custo médio:** ${fmtBrl(res.med.costPerMl)}/ml`);
    } else if (parsed.intent === "record_weighing") {
      const res = await farmApi.recordWeighing({
        animalTag: parsed.animalTag || undefined,
        lotName: parsed.lotName || undefined,
        weightKg: parsed.weightKg,
        source,
      });
      const gmd = res.weighing?.gmdKgDay;
      resultLines.push(`Pesagem registrada: **${parsed.weightKg} kg**${gmd !== null && gmd !== undefined ? ` · GMD: **${gmd} kg/dia**` : ""}`);
    } else if (parsed.intent === "move_paddock") {
      const res = await farmApi.movePaddock({
        lotName: parsed.lotName || undefined,
        animalTag: parsed.animalTag || undefined,
        toPaddockName: parsed.paddockName,
        source,
      });
      resultLines.push(`Movimentação concluída para **${res.toPaddock?.name || parsed.paddockName}**.`);
    }

    const embed = new EmbedBuilder()
      .setTitle("Registrado na Nuvem")
      .setColor(0x16a34a)
      .setDescription(resultLines.join("\n\n").slice(0, 4000))
      .setTimestamp();

    const components = [];
    if (movementIds.length > 0) {
      const undoId = crypto.randomBytes(5).toString("hex");
      undoRecords.set(undoId, { createdAt: Date.now(), movementIds });
      components.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`undo:${undoId}`)
            .setLabel("Desfazer")
            .setStyle(ButtonStyle.Danger)
        )
      );
    }

    await interaction.editReply({ embeds: [embed], components });
  } catch (err) {
    const embed = new EmbedBuilder()
      .setTitle("Erro ao registrar")
      .setColor(0xdc2626)
      .setDescription(err.message || "Falha ao chamar a API.");
    await interaction.editReply({ embeds: [embed], components: [] });
  }
}
