import { api } from "./api.js";
import { birthDateFromAgeMonths, escapeHtml, formatBrl, formatMl, todayIso } from "./utils.js";

const MODE_HINTS = {
  shelf:
    "Fotografe remédios na prateleira ou balcão: a IA identifica todos, compara com seu estoque e avisa o que é duplicado ou melhor para trocar.",
  invoice:
    "Fotografe a Nota Fiscal ou cupom da agropecuária: a IA extrai os remédios, volumes, lotes, validades e preços para dar entrada automática.",
  herd:
    "Fotografe o caderno de pesagens/brincos ou uma foto do lote de bois: a IA conta os animais ou extrai brincos e pesos prontos para lançar.",
};

export async function compressImageToBase64(file, maxDim = 1400, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler arquivo de imagem."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo não é uma imagem válida."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível neste navegador."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({
          dataUrl,
          base64: dataUrl.replace(/^data:image\/jpeg;base64,/, ""),
          mimeType: "image/jpeg",
        });
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function createVisionScannerController({ state, showToast, refreshAfterMutation }) {
  let currentMode = "shelf";
  let currentImage = null;
  let lastAnalysis = null;

  const setStatus = (msg, isError = false) => {
    const el = document.getElementById("visionStatusBox");
    if (!el) return;
    el.style.color = isError ? "var(--low)" : "var(--primary)";
    el.textContent = msg;
  };

  const renderAnalysis = (analysis) => {
    const box = document.getElementById("visionResultBox");
    if (!box) return;
    lastAnalysis = analysis;

    const mode = analysis.detectedMode || currentMode;
    const parts = [];

    if (analysis.summary) {
      parts.push(`<div class="notice-bar clean" style="margin:6px 0;"><strong>Análise IA:</strong> ${escapeHtml(analysis.summary)}</div>`);
    }

    for (const alert of analysis.clinicalAlerts || []) {
      parts.push(`<div class="notice-bar warn" style="margin:5px 0;">⚠️ ${escapeHtml(alert)}</div>`);
    }

    if (mode === "shelf" && Array.isArray(analysis.shelfItems) && analysis.shelfItems.length > 0) {
      parts.push(`<div class="section-heading" style="margin-top:10px;">Medicamentos Identificados (${analysis.shelfItems.length})</div>`);
      parts.push(
        analysis.shelfItems
          .map((item, idx) => {
            const st = item.status || "new";
            const badge =
              st === "upgrade"
                ? `<span class="badge ok">⭐ UPGRADE / TROCA</span>`
                : st === "duplicate"
                  ? `<span class="badge warn">⚠️ DUPLICADO</span>`
                  : st === "already_have"
                    ? `<span class="badge">JÁ NO ESTOQUE</span>`
                    : `<span class="badge info">+ NOVO RECOMENDADO</span>`;
            const checked = st === "upgrade" || st === "new" ? "checked" : "";
            const cls = st === "upgrade" ? "status-upgrade" : st === "duplicate" ? "status-dup" : "status-new";
            return `
              <div class="vision-item-card ${cls}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <label class="embarque-check-label">
                    <input type="checkbox" data-vs-shelf="${idx}" ${checked}>
                    <strong>${escapeHtml(item.name)}</strong>
                  </label>
                  ${badge}
                </div>
                <div style="font-size:0.76rem;color:var(--text-light);margin-top:3px;">
                  ${item.activeIngredient ? `${escapeHtml(item.activeIngredient)}` : ""}
                  ${item.concentration ? ` (${escapeHtml(item.concentration)})` : ""}
                  ${item.volumeMl > 0 ? ` · ${formatMl(item.volumeMl)}` : ""}
                  ${item.estimatedPriceBrl > 0 ? ` · ~${formatBrl(item.estimatedPriceBrl)}` : ""}
                </div>
                ${item.replacesMed ? `<div style="margin-top:3px;"><strong>Comparado com seu estoque:</strong> ${escapeHtml(item.replacesMed)}</div>` : ""}
                <div style="margin-top:3px;"><strong>Benefício:</strong> ${escapeHtml(item.benefit || "-")}</div>
                <div style="margin-top:3px;color:var(--primary);font-weight:600;">→ ${escapeHtml(item.recommendation || "")}</div>
                ${item.withdrawalNote ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Carência: ${escapeHtml(item.withdrawalNote)}</div>` : ""}
              </div>
            `;
          })
          .join("")
      );
      parts.push(
        `<div style="margin-top:8px;display:flex;justify-content:flex-end;">
          <button type="button" class="btn-sm btn-ok" id="btnApplyShelfItems">Cadastrar / Repor Marcados no Estoque</button>
        </div>`
      );
    }

    if (mode === "invoice" && analysis.invoice?.items?.length > 0) {
      const inv = analysis.invoice;
      parts.push(
        `<div class="section-heading" style="margin-top:10px;">Itens da Nota${inv.supplier ? ` — ${escapeHtml(inv.supplier)}` : ""}${inv.totalBrl > 0 ? ` (${formatBrl(inv.totalBrl)})` : ""}</div>`
      );
      parts.push(
        inv.items
          .map((it, idx) => {
            const isMed = it.category === "med";
            const totalMl = it.totalMl || (it.quantityBottles || 1) * (it.volumePerBottleMl || 0);
            return `
              <div class="vision-item-card ${isMed ? "status-upgrade" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <label class="embarque-check-label">
                    <input type="checkbox" data-vs-inv="${idx}" ${isMed ? "checked" : ""}>
                    <strong>${escapeHtml(it.name)}</strong>
                  </label>
                  <span class="badge ${isMed ? "ok" : ""}">${isMed ? "REMÉDIO" : it.category === "feed" ? "RAÇÃO/INSUMO" : "OUTRO"}</span>
                </div>
                <div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px;">
                  ${it.matchedMedName ? `Vinculado a: <strong>${escapeHtml(it.matchedMedName)}</strong> · ` : ""}
                  ${totalMl > 0 ? `+${formatMl(totalMl)}` : ""}
                  ${it.totalPriceBrl > 0 ? ` · ${formatBrl(it.totalPriceBrl)}` : it.unitPriceBrl > 0 ? ` · ${formatBrl(it.unitPriceBrl)}/un` : ""}
                  ${it.lotNumber ? ` · Lote ${escapeHtml(it.lotNumber)}` : ""}
                  ${it.expiresAt ? ` · Val ${escapeHtml(it.expiresAt)}` : ""}
                </div>
              </div>
            `;
          })
          .join("")
      );
      parts.push(
        `<div style="margin-top:8px;display:flex;justify-content:flex-end;">
          <button type="button" class="btn-sm btn-ok" id="btnApplyInvoiceItems">Dar Entrada no Estoque &amp; Financeiro</button>
        </div>`
      );
    }

    if (mode === "herd" && analysis.herd) {
      const h = analysis.herd;
      parts.push(
        `<div class="notice-bar" style="margin:8px 0;">
          <strong>Contagem identificada:</strong> ${h.totalHeadCount || (h.entries || []).length} cabeça(s)
          ${h.categorySummary ? ` · ${escapeHtml(h.categorySummary)}` : ""}
          ${h.notes ? `<br><span style="font-size:0.77rem;">${escapeHtml(h.notes)}</span>` : ""}
        </div>`
      );
      if (Array.isArray(h.entries) && h.entries.length > 0) {
        parts.push(`<div class="section-heading">Animais / Pesagens Lidas (${h.entries.length})</div>`);
        parts.push(
          h.entries
            .map(
              (en, idx) => `
              <div class="vision-item-card status-new">
                <label class="embarque-check-label">
                  <input type="checkbox" data-vs-herd="${idx}" checked>
                  <strong>Brinco ${escapeHtml(en.tagCode || `#${idx + 1}`)}${en.name ? ` — ${escapeHtml(en.name)}` : ""}</strong>
                </label>
                <div style="font-size:0.77rem;color:var(--text-muted);margin-top:3px;">
                  ${en.weightKg > 0 ? `Peso: <strong>${en.weightKg} kg</strong>` : "Sem peso"}
                  ${en.sex ? ` · Sexo: ${escapeHtml(en.sex)}` : ""}
                  ${en.category ? ` · ${escapeHtml(en.category)}` : ""}
                  ${en.ageMonths > 0 ? ` · ${en.ageMonths}m` : ""}
                  ${en.note ? ` · ${escapeHtml(en.note)}` : ""}
                </div>
              </div>
            `
            )
            .join("")
        );
        parts.push(
          `<div style="margin-top:8px;display:flex;justify-content:flex-end;">
            <button type="button" class="btn-sm btn-ok" id="btnApplyHerdEntries">Lançar Pesagens / Animais Marcados</button>
          </div>`
        );
      }
    }

    box.innerHTML = parts.join("") || `<div class="empty-state">Nenhum item estruturado retornado.</div>`;

    box.querySelector("#btnApplyShelfItems")?.addEventListener("click", async () => {
      const checks = Array.from(box.querySelectorAll("input[data-vs-shelf]:checked"));
      if (!checks.length) {
        showToast("Marque pelo menos um medicamento.");
        return;
      }
      setStatus("Salvando medicamentos selecionados...");
      let okCount = 0;
      for (const chk of checks) {
        const item = analysis.shelfItems[Number(chk.dataset.vsShelf)];
        if (!item) continue;
        const existing = (state.meds || []).find(
          (m) => m.name.toLowerCase() === item.name.toLowerCase()
        );
        const vol = Number(item.volumeMl) > 0 ? Number(item.volumeMl) : 100;
        try {
          if (existing) {
            await api.restockMed({
              medicationId: existing.id,
              addMl: vol,
              bottleVolumeMl: vol,
              bottlePriceBrl: item.estimatedPriceBrl || undefined,
              note: `Scanner Foto IA: ${item.recommendation || ""}`.slice(0, 140),
              source: "web",
            });
          } else {
            await api.createMed({
              name: item.name,
              current: vol,
              capacity: vol,
              minStockMl: 20,
              bottlePriceBrl: item.estimatedPriceBrl || 0,
              note: [item.activeIngredient, item.benefit].filter(Boolean).join(" · ").slice(0, 140),
            });
          }
          okCount++;
        } catch {
          // continua próximos itens
        }
      }
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      setStatus(`Concluído! ${okCount} medicação(ões) lançada(s) no estoque.`);
      showToast(`${okCount} medicação(ões) adicionada(s)/reposta(s) no estoque!`);
    });

    box.querySelector("#btnApplyInvoiceItems")?.addEventListener("click", async () => {
      const checks = Array.from(box.querySelectorAll("input[data-vs-inv]:checked"));
      if (!checks.length) {
        showToast("Marque pelo menos um item da nota.");
        return;
      }
      setStatus("Dando entrada dos itens da NF no estoque...");
      let okCount = 0;
      for (const chk of checks) {
        const it = analysis.invoice.items[Number(chk.dataset.vsInv)];
        if (!it) continue;
        const totalMl =
          Number(it.totalMl) > 0
            ? Number(it.totalMl)
            : (Number(it.quantityBottles) || 1) * (Number(it.volumePerBottleMl) || 100);
        const bottleVol = Number(it.volumePerBottleMl) > 0 ? Number(it.volumePerBottleMl) : totalMl;
        const matchName = (it.matchedMedName || it.name || "").toLowerCase();
        const existing = (state.meds || []).find(
          (m) => m.name.toLowerCase() === matchName || m.name.toLowerCase().includes(matchName)
        );
        try {
          if (existing) {
            await api.restockMed({
              medicationId: existing.id,
              addMl: totalMl,
              bottleVolumeMl: bottleVol,
              bottlePriceBrl: it.unitPriceBrl || it.totalPriceBrl || undefined,
              lotNumber: it.lotNumber || undefined,
              expiresAt: it.expiresAt || undefined,
              note: `NF ${analysis.invoice.supplier || "Agropecuária"} (${analysis.invoice.date || todayIso()})`,
              source: "web",
            });
          } else {
            await api.createMed({
              name: it.name,
              current: totalMl,
              capacity: bottleVol,
              minStockMl: 20,
              lotNumber: it.lotNumber || "",
              expiresAt: it.expiresAt || null,
              bottlePriceBrl: it.unitPriceBrl || it.totalPriceBrl || 0,
              note: `NF ${analysis.invoice.supplier || "Agropecuária"}`,
            });
          }
          okCount++;
        } catch {
          // continua próximos itens
        }
      }
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      setStatus(`Entrada concluída! ${okCount} item(ns) lançado(s) no estoque e financeiro.`);
      showToast(`NF lançada: ${okCount} item(ns) no estoque!`);
    });

    box.querySelector("#btnApplyHerdEntries")?.addEventListener("click", async () => {
      const checks = Array.from(box.querySelectorAll("input[data-vs-herd]:checked"));
      if (!checks.length) {
        showToast("Marque pelo menos um animal.");
        return;
      }
      setStatus("Gravando animais e pesagens...");
      let okCount = 0;
      for (const chk of checks) {
        const en = analysis.herd.entries[Number(chk.dataset.vsHerd)];
        if (!en) continue;
        const tag = String(en.tagCode || "").trim();
        const existing = (state.animals || []).find(
          (a) =>
            (tag && String(a.tagCode).toLowerCase() === tag.toLowerCase()) ||
            (en.name && a.name && a.name.toLowerCase() === en.name.toLowerCase())
        );
        try {
          if (existing) {
            if (Number(en.weightKg) > 0) {
              await api.recordWeighing({
                animalId: existing.id,
                weightKg: Number(en.weightKg),
                weighedAt: todayIso(),
                note: en.note || "Lançado via Foto IA",
                source: "web",
              });
            }
          } else if (tag) {
            const created = await api.createAnimal({
              tagCode: tag,
              name: en.name || "",
              category: en.category || "Garrote",
              sex: en.sex === "F" ? "F" : "M",
              lastWeightKg: Number(en.weightKg) || 0,
              birthDate: en.ageMonths > 0 ? birthDateFromAgeMonths(en.ageMonths) : null,
              note: en.note || "Cadastrado via Foto IA",
            });
            if (Number(en.weightKg) > 0 && created?.animal?.id) {
              await api.recordWeighing({
                animalId: created.animal.id,
                weightKg: Number(en.weightKg),
                weighedAt: todayIso(),
                note: "Pesagem inicial (Foto IA)",
                source: "web",
              });
            }
          }
          okCount++;
        } catch {
          // continua próximos
        }
      }
      await refreshAfterMutation(["herd", "agenda"]);
      setStatus(`Concluído! ${okCount} registro(s) de rebanho/pesagem salvo(s).`);
      showToast(`${okCount} animal(is)/pesagem(ns) salvos!`);
    });
  };

  const bind = () => {
    document.querySelectorAll("[data-vision-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentMode = btn.dataset.visionMode || "shelf";
        document.querySelectorAll("[data-vision-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        const hint = document.getElementById("visionModeHint");
        if (hint) hint.textContent = MODE_HINTS[currentMode] || "";
      });
    });

    document.getElementById("visionFileInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        setStatus("Preparando imagem...");
        currentImage = await compressImageToBase64(file);
        const img = document.getElementById("visionPreviewImg");
        if (img) {
          img.src = currentImage.dataUrl;
          img.style.display = "block";
        }
        const btn = document.getElementById("btnRunVisionAnalyze");
        if (btn) btn.disabled = false;
        setStatus("Foto pronta! Toque em Analisar Foto com IA.");
      } catch (err) {
        setStatus(err.message || "Não foi possível carregar a foto.", true);
      }
    });

    document.getElementById("btnRunVisionAnalyze")?.addEventListener("click", async () => {
      if (!currentImage) {
        showToast("Selecione ou tire uma foto primeiro.");
        return;
      }
      if (!navigator.onLine) {
        setStatus("Sem internet: a análise por foto IA precisa de conexão.", true);
        return;
      }
      const btn = document.getElementById("btnRunVisionAnalyze");
      if (btn) btn.disabled = true;
      setStatus("Analisando imagem com IA veterinária... (aguarde alguns segundos)");
      try {
        const note = document.getElementById("visionNoteInput")?.value?.trim() || "";
        const res = await api.analyzeImage({
          mode: currentMode,
          imageBase64: currentImage.base64,
          mimeType: currentImage.mimeType,
          note,
        });
        setStatus("Análise concluída!");
        renderAnalysis(res.analysis || {});
      } catch (err) {
        setStatus(err.message || "Erro ao analisar foto.", true);
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  };

  const open = (mode = "shelf") => {
    currentMode = mode;
    document.querySelectorAll("[data-vision-mode]").forEach((b) => b.classList.toggle("active", b.dataset.visionMode === mode));
    const hint = document.getElementById("visionModeHint");
    if (hint) hint.textContent = MODE_HINTS[mode] || "";
    if (!lastAnalysis) setStatus("");
  };

  return { bind, open };
}
