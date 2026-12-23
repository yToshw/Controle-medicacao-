import { api, ApiError } from "./api.js";
import {
  calculateDoseForWeight,
  checkClinicalAlerts,
  findBulaForMed,
  INITIAL_MEDS,
} from "./clinical-data.js";
import {
  autoScaleCapacity,
  escapeHtml,
  formatBrl,
  formatMl,
  parseNum,
  todayIso,
} from "./utils.js";
import { renderFinanceView } from "./views/finance.js";
import { renderHerdView } from "./views/herd.js";
import { renderHistoryView } from "./views/history.js";
import { renderMedicationsView } from "./views/meds.js";
import { renderProtocolsView } from "./views/protocols.js";
import {
  renderAlertsView,
  renderBulasView,
  renderFormulasView,
} from "./views/reference.js";
import { renderSanitaryView } from "./views/sanitary.js";

const LOCAL_MEDS_KEY = "fazenda_meds_cache_v2";

const state = {
  meds: [],
  movements: [],
  animals: [],
  lots: [],
  paddocks: [],
  weighings: [],
  paddockHistory: [],
  treatments: [],
  withdrawals: [],
  sanitaryEvents: [],
  customFormulas: [],
  agenda: null,
  finance: null,
  financeMonth: todayIso().slice(0, 7),
  storageBackend: "blobs",
  authRequired: false,
  authenticated: true,
  activeTab: "estoque",
  herdSubTab: "animals",
  searchQuery: "",
  currentFilter: "all",
  herdSearch: "",
  bulaSearch: "",
  formulaSearch: "",
  calcTarget: "",
  calcWeightVal: 0,
  historyFilters: { type: "", source: "", q: "" },
  applyRows: [],
  customFormulaRows: [],
  applyEditTarget: null,
  lastUndoMovementId: null,
};

let toastTimer = null;

function setSyncStatus(mode, text) {
  const pill = document.getElementById("syncPill");
  const label = document.getElementById("syncText");
  if (pill) pill.className = `sync-pill ${mode}`;
  if (label) label.textContent = text;
}

function setDbChip(backend) {
  const chip = document.getElementById("dbChip");
  if (!chip) return;
  chip.textContent = backend === "postgres" ? "Postgres" : "Blobs";
  chip.title =
    backend === "postgres"
      ? "Persistência estruturada em Postgres"
      : "Persistência estruturada gratuita via Netlify Blobs";
}

function showToast(msg, undoOpts = null) {
  const toast = document.getElementById("toast");
  const text = document.getElementById("toastText");
  const btn = document.getElementById("toastUndoBtn");
  if (!toast || !text || !btn) return;

  text.textContent = msg;
  if (undoOpts?.onUndo) {
    btn.style.display = "";
    btn.textContent = undoOpts.label || "Desfazer";
    btn.onclick = async () => {
      toast.classList.remove("show");
      await undoOpts.onUndo();
    };
  } else {
    btn.style.display = "none";
    btn.onclick = null;
  }

  toast.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), undoOpts ? 6500 : 3500);
}

function saveMedsCache() {
  try {
    localStorage.setItem(LOCAL_MEDS_KEY, JSON.stringify(state.meds));
  } catch {
    // ignora erro de quota
  }
}

function loadMedsCache() {
  try {
    const raw = localStorage.getItem(LOCAL_MEDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch {
    return null;
  }
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("open");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

function showPinOverlay(show, errorMsg = "") {
  const overlay = document.getElementById("pinOverlay");
  const errEl = document.getElementById("pinError");
  const input = document.getElementById("pinInput");
  if (!overlay) return;
  overlay.classList.toggle("open", Boolean(show));
  if (errEl) errEl.textContent = errorMsg;
  if (show && input) {
    input.value = "";
    setTimeout(() => input.focus(), 50);
  }
}

function updateLogoutVisibility() {
  const btn = document.getElementById("btnLogout");
  if (!btn) return;
  btn.style.display = state.authRequired && state.authenticated ? "" : "none";
}

function updateTabBadgesAndStrip() {
  const c = state.agenda?.counts || {};
  const setBadge = (id, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
      el.textContent = String(count);
      el.style.display = "";
    } else {
      el.style.display = "none";
    }
  };

  setBadge("badgeMedLow", c.lowStockMeds || 0);
  setBadge("badgeProtocol", (c.overdueDoses || 0) + (c.activeWithdrawals || 0));
  setBadge("badgeSanitary", c.overdueSanitary || 0);
  setBadge("badgeAlerts", (c.lowStockMeds || 0) + (c.expiringSoonMeds || 0));

  const strip = document.getElementById("agendaStrip");
  if (!strip) return;

  const parts = [];
  if (c.overdueDoses > 0) parts.push(`<strong>${c.overdueDoses}</strong> dose(s) atrasada(s)`);
  if (c.pendingDosesToday > 0) parts.push(`<strong>${c.pendingDosesToday}</strong> dose(s) prevista(s) (7d)`);
  if (c.overdueSanitary > 0) parts.push(`<strong>${c.overdueSanitary}</strong> evento(s) sanitário(s) atrasado(s)`);
  if (c.activeWithdrawals > 0) parts.push(`<strong>${c.activeWithdrawals}</strong> animal(is) em carência`);
  if (c.lowStockMeds > 0) parts.push(`<strong>${c.lowStockMeds}</strong> frasco(s) no vermelho`);
  if (c.expiringSoonMeds > 0) parts.push(`<strong>${c.expiringSoonMeds}</strong> vencendo em &le;30d`);

  const hasDanger = (c.overdueDoses || 0) > 0 || (c.overdueSanitary || 0) > 0 || (c.lowStockMeds || 0) > 0;
  if (parts.length === 0) {
    strip.className = "agenda-strip clean";
    strip.innerHTML = `<span><strong>Tudo em dia:</strong> sem doses atrasadas, carências ativas ou frascos no vermelho.</span>`;
  } else {
    strip.className = `agenda-strip${hasDanger ? " danger" : ""}`;
    strip.innerHTML = `<span>${parts.join(" · ")}</span>`;
  }
}

const actions = {
  async adjustMl(id, delta) {
    const med = state.meds.find((m) => m.id === id);
    if (!med) return;
    const nextCurrent = Math.max(0, Math.round((med.current + delta) * 100) / 100);
    const nextCap = autoScaleCapacity(nextCurrent, med.capacity);

    med.current = nextCurrent;
    med.capacity = nextCap;
    renderCurrentAndStats();
    saveMedsCache();

    try {
      setSyncStatus("syncing", "Salvando...");
      await api.updateMed(id, {
        current: nextCurrent,
        capacity: nextCap,
        reason: delta > 0 ? `Ajuste rápido (+${delta} ml)` : `Aplicação rápida (${delta} ml)`,
      });
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      const latestMov = state.movements.find((m) => m.medicationId === id && !m.reverted);
      showToast(
        `${med.name}: ${formatMl(nextCurrent)} (${delta > 0 ? "+" : ""}${delta} ml)`,
        latestMov ? { onUndo: () => actions.undoMovement(latestMov.id) } : null
      );
    } catch (err) {
      setSyncStatus("offline", "Erro ao salvar");
      showToast(err.message || "Falha ao atualizar estoque.");
      await loadAll();
    }
  },

  openEditMedModal(id = null) {
    const form = document.getElementById("medForm");
    if (!form) return;
    form.reset();
    const title = document.getElementById("medModalTitle");
    const med = id ? state.meds.find((m) => m.id === id) : null;

    document.getElementById("medId").value = med?.id || "";
    document.getElementById("medName").value = med?.name || "";
    document.getElementById("medCurrent").value = med ? String(med.current) : "";
    document.getElementById("medCapacity").value = med ? String(med.capacity) : "100";
    document.getElementById("medMinStock").value = med ? String(med.minStockMl || 0) : "20";
    document.getElementById("medLot").value = med?.lotNumber || "";
    document.getElementById("medExpires").value = med?.expiresAt ? String(med.expiresAt).slice(0, 10) : "";
    document.getElementById("medPrice").value = med?.bottlePriceBrl ? String(med.bottlePriceBrl) : "";
    document.getElementById("medNote").value = med?.note || "";
    updateMedCostPreview();
    if (title) title.textContent = med ? "Editar Medicação" : "Nova Medicação";
    openModal("medModal");
  },

  async deleteMed(id) {
    const med = state.meds.find((m) => m.id === id);
    if (!med) return;
    if (!confirm(`Excluir "${med.name}" do estoque?`)) return;
    try {
      setSyncStatus("syncing", "Excluindo...");
      await api.deleteMed(id);
      await refreshAfterMutation(["meds", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      showToast(`${med.name} excluída.`);
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Falha ao excluir medicação.");
    }
  },

  openApplyModal(items = [], opts = {}) {
    state.applyRows = (items && items.length ? items : [{ medicationId: state.meds[0]?.id || "", doseMl: 10 }]).map(
      (it) => ({
        medicationId: it.medicationId || state.meds[0]?.id || "",
        doseMl: Number(it.doseMl) > 0 ? Number(it.doseMl) : 10,
      })
    );

    populateAnimalLotPaddockSelects("applyAnimal", "applyLot", "applyPaddock");
    document.getElementById("applyAnimal").value = opts.animalId || "";
    document.getElementById("applyLot").value = opts.lotId || "";
    document.getElementById("applyPaddock").value = opts.paddockId || "";
    document.getElementById("applyDisease").value = opts.disease || "";
    document.getElementById("applyDuration").value = opts.durationDays ? String(opts.durationDays) : "";
    document.getElementById("applyInterval").value = "24";
    document.getElementById("applyNote").value = opts.note || "";
    document.getElementById("applyCreateTreatment").checked = true;

    renderApplyItemRows();
    updateApplyAlertsPreview();
    openModal("applyModal");
  },

  openRestockModal(medId = "") {
    const form = document.getElementById("restockForm");
    if (!form) return;
    form.reset();
    const sel = document.getElementById("restockMed");
    sel.innerHTML = state.meds
      .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (atual: ${formatMl(m.current)})</option>`)
      .join("");
    if (medId) sel.value = medId;
    const med = state.meds.find((m) => m.id === sel.value);
    document.getElementById("restockAddMl").value = med?.capacity ? String(med.capacity) : "100";
    document.getElementById("restockBottleVol").value = med?.capacity ? String(med.capacity) : "100";
    document.getElementById("restockPrice").value = med?.bottlePriceBrl ? String(med.bottlePriceBrl) : "";
    document.getElementById("restockLot").value = "";
    document.getElementById("restockExpires").value = "";
    updateRestockCostPreview();
    openModal("restockModal");
  },

  async undoMovement(id) {
    try {
      setSyncStatus("syncing", "Desfazendo...");
      await api.undoMovement(id);
      await refreshAfterMutation(["meds", "movements", "treatments", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      showToast("Movimentação desfeita e estoque restaurado.");
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Não foi possível desfazer.");
    }
  },

  openAnimalModal(id = null) {
    const form = document.getElementById("animalForm");
    if (!form) return;
    form.reset();
    populateLotAndPaddockSelects("animalLot", "animalPaddock");
    const ani = id ? state.animals.find((a) => a.id === id) : null;
    document.getElementById("animalId").value = ani?.id || "";
    document.getElementById("animalTag").value = ani?.tagCode || "";
    document.getElementById("animalName").value = ani?.name || "";
    document.getElementById("animalCategory").value = ani?.category || "Bezerro";
    document.getElementById("animalSex").value = ani?.sex || "F";
    document.getElementById("animalWeight").value = ani?.lastWeightKg ? String(ani.lastWeightKg) : "";
    document.getElementById("animalLot").value = ani?.lotId || "";
    document.getElementById("animalPaddock").value = ani?.paddockId || "";
    document.getElementById("animalPregnant").checked = Boolean(ani?.isPregnant);
    document.getElementById("animalNote").value = ani?.note || "";
    document.getElementById("animalModalTitle").textContent = ani ? "Editar Animal" : "Novo Animal";
    openModal("animalModal");
  },

  async deleteAnimal(id) {
    const ani = state.animals.find((a) => a.id === id);
    if (!ani || !confirm(`Excluir animal brinco ${ani.tagCode}?`)) return;
    try {
      await api.deleteAnimal(id);
      await refreshAfterMutation(["herd", "treatments", "agenda"]);
      showToast("Animal removido.");
    } catch (err) {
      showToast(err.message || "Erro ao excluir animal.");
    }
  },

  openLotModal() {
    document.getElementById("lotForm").reset();
    populatePaddockSelect("lotPaddock");
    openModal("lotModal");
  },

  async deleteLot(id) {
    const lot = state.lots.find((l) => l.id === id);
    if (!lot || !confirm(`Excluir lote "${lot.name}"?`)) return;
    try {
      await api.deleteLot(id);
      await refreshAfterMutation(["herd", "agenda"]);
      showToast("Lote removido.");
    } catch (err) {
      showToast(err.message || "Erro ao excluir lote.");
    }
  },

  openPaddockModal() {
    document.getElementById("paddockForm").reset();
    openModal("paddockModal");
  },

  async deletePaddock(id) {
    const p = state.paddocks.find((x) => x.id === id);
    if (!p || !confirm(`Excluir piquete "${p.name}"?`)) return;
    try {
      await api.deletePaddock(id);
      await refreshAfterMutation(["herd"]);
      showToast("Piquete removido.");
    } catch (err) {
      showToast(err.message || "Erro ao excluir piquete.");
    }
  },

  openWeighModal({ animalId = "", lotId = "" } = {}) {
    document.getElementById("weighForm").reset();
    populateAnimalSelect("weighAnimal");
    populateLotSelect("weighLot");
    document.getElementById("weighAnimal").value = animalId || "";
    document.getElementById("weighLot").value = lotId || "";
    document.getElementById("weighDate").value = todayIso();
    openModal("weighModal");
  },

  openMovePaddockModal(lotId = "") {
    document.getElementById("movePaddockForm").reset();
    populateLotSelect("moveLot");
    populatePaddockSelect("moveToPaddock", false);
    if (lotId) document.getElementById("moveLot").value = lotId;
    openModal("movePaddockModal");
  },

  async completeDose(doseId) {
    try {
      setSyncStatus("syncing", "Aplicando dose...");
      await api.completeDose(doseId);
      await refreshAfterMutation(["meds", "movements", "treatments", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      showToast("Dose registrada e descontada do estoque!");
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao concluir dose.");
    }
  },

  async linkTreatmentAnimal(treatmentId, animalId) {
    try {
      setSyncStatus("syncing", "Vinculando animal...");
      await api.updateTreatment(treatmentId, { animalId });
      await refreshAfterMutation(["treatments", "movements", "herd", "agenda"]);
      setSyncStatus("synced", "Sincronizado");
      showToast("Animal vinculado e carência transferida!");
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao vincular animal.");
    }
  },

  async clearPendingDoses(treatmentId) {
    if (!confirm("Remover as doses futuras pendentes e encerrar este tratamento? (A carência continua ativa.)")) return;
    try {
      setSyncStatus("syncing", "Encerrando pendentes...");
      await api.updateTreatment(treatmentId, { clearPendingDoses: true });
      await refreshAfterMutation(["treatments", "agenda"]);
      setSyncStatus("synced", "Sincronizado");
      showToast("Doses futuras removidas! Carência preservada.");
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao cancelar doses pendentes.");
    }
  },

  openSanitaryModal() {
    document.getElementById("sanitaryForm").reset();
    populateLotSelect("sanitaryLot");
    document.getElementById("sanitaryDueDate").value = todayIso();
    openModal("sanitaryModal");
  },

  async completeSanitary(id) {
    try {
      await api.updateSanitary(id, { status: "done" });
      await refreshAfterMutation(["sanitary", "agenda"]);
      showToast("Evento sanitário concluído! (Se recorrente, próximo já foi agendado.)");
    } catch (err) {
      showToast(err.message || "Erro ao concluir evento.");
    }
  },

  async deleteSanitary(id) {
    if (!confirm("Excluir este evento sanitário?")) return;
    try {
      await api.deleteSanitary(id);
      await refreshAfterMutation(["sanitary", "agenda"]);
      showToast("Evento sanitário excluído.");
    } catch (err) {
      showToast(err.message || "Erro ao excluir evento.");
    }
  },

  openCustomFormulaModal(id = null) {
    const form = document.getElementById("customFormulaForm");
    if (!form) return;
    form.reset();
    const cf = id ? state.customFormulas.find((f) => f.id === id) : null;
    document.getElementById("cfId").value = cf?.id || "";
    document.getElementById("cfName").value = cf?.name || "";
    document.getElementById("cfDisease").value = cf?.disease || "";
    document.getElementById("cfNote").value = cf?.note || "";
    document.getElementById("cfModalTitle").textContent = cf ? "Editar Fórmula Personalizada" : "Nova Fórmula Personalizada";

    if (cf && Array.isArray(cf.items) && cf.items.length > 0) {
      state.customFormulaRows = cf.items.map((it) => {
        const med = state.meds.find((m) => m.id === it.medicationId)
          || state.meds.find((m) => m.name.toLowerCase() === (it.medicationName || "").toLowerCase());
        return {
          medicationId: med?.id || state.meds[0]?.id || "",
          doseMl: Number(it.doseMl) > 0 ? Number(it.doseMl) : 10,
        };
      });
    } else {
      state.customFormulaRows = [
        { medicationId: state.meds[0]?.id || "", doseMl: 10 },
        { medicationId: state.meds[1]?.id || state.meds[0]?.id || "", doseMl: 10 },
      ];
    }

    renderCustomFormulaItemRows();
    updateCustomFormulaAlertsPreview();
    openModal("customFormulaModal");
  },

  async deleteCustomFormula(id) {
    const cf = state.customFormulas.find((f) => f.id === id);
    if (!cf || !confirm(`Excluir a fórmula personalizada "${cf.name}"?`)) return;
    try {
      await api.deleteFormula(id);
      await refreshAfterMutation(["formulas"]);
      showToast(`Fórmula "${cf.name}" excluída.`);
    } catch (err) {
      showToast(err.message || "Erro ao excluir fórmula.");
    }
  },
};

function populatePaddockSelect(elId, includeEmpty = true) {
  const el = document.getElementById(elId);
  if (!el) return;
  const empty = includeEmpty ? `<option value="">— Nenhum —</option>` : "";
  el.innerHTML = empty + state.paddocks.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
}

function populateLotSelect(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<option value="">— Nenhum —</option>` + state.lots.map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join("");
}

function populateAnimalSelect(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML =
    `<option value="">— Nenhum —</option>` +
    state.animals
      .map(
        (a) =>
          `<option value="${escapeHtml(a.id)}">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` (${escapeHtml(a.name)})` : ""}${a.lastWeightKg > 0 ? ` · ${a.lastWeightKg} kg` : ""}${a.isPregnant ? " [PRENHE]" : ""}</option>`
      )
      .join("");
}

function populateLotAndPaddockSelects(lotId, padId) {
  populateLotSelect(lotId);
  populatePaddockSelect(padId);
}

function populateAnimalLotPaddockSelects(aniId, lotId, padId) {
  populateAnimalSelect(aniId);
  populateLotSelect(lotId);
  populatePaddockSelect(padId);
}

function renderApplyItemRows() {
  const container = document.getElementById("applyItemsContainer");
  if (!container) return;
  const medOptions = state.meds
    .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${formatMl(m.current)})</option>`)
    .join("");

  container.innerHTML = state.applyRows
    .map(
      (row, idx) => `
      <div class="apply-item-row" data-idx="${idx}">
        <select data-field="medicationId">${medOptions}</select>
        <input type="text" inputmode="decimal" data-field="doseMl" value="${escapeHtml(String(row.doseMl))}" placeholder="mL">
        <button type="button" class="btn-sm btn-danger" data-remove-idx="${idx}" ${state.applyRows.length <= 1 ? "disabled" : ""}>✕</button>
      </div>
    `
    )
    .join("");

  container.querySelectorAll(".apply-item-row").forEach((rowEl) => {
    const idx = Number(rowEl.dataset.idx);
    const sel = rowEl.querySelector('select[data-field="medicationId"]');
    const inp = rowEl.querySelector('input[data-field="doseMl"]');
    sel.value = state.applyRows[idx].medicationId;
    sel.addEventListener("change", () => {
      state.applyRows[idx].medicationId = sel.value;
      updateApplyAlertsPreview();
    });
    inp.addEventListener("input", () => {
      state.applyRows[idx].doseMl = parseNum(inp.value, 0);
      updateApplyAlertsPreview();
    });
  });

  container.querySelectorAll("button[data-remove-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.removeIdx);
      if (state.applyRows.length > 1) {
        state.applyRows.splice(idx, 1);
        renderApplyItemRows();
        updateApplyAlertsPreview();
      }
    });
  });
}

function updateApplyAlertsPreview() {
  const box = document.getElementById("applyAlertsBox");
  if (!box) return;
  const animalId = document.getElementById("applyAnimal")?.value || "";
  const animal = animalId ? state.animals.find((a) => a.id === animalId) : null;
  const medNames = state.applyRows
    .map((r) => state.meds.find((m) => m.id === r.medicationId)?.name)
    .filter(Boolean);

  const alerts = checkClinicalAlerts(medNames, { isPregnant: Boolean(animal?.isPregnant) });
  let totalCost = 0;
  for (const r of state.applyRows) {
    const m = state.meds.find((x) => x.id === r.medicationId);
    if (m && r.doseMl > 0) {
      totalCost += r.doseMl * (m.costPerMl || 0);
      if (m.current < r.doseMl) {
        alerts.push({
          severity: "warning",
          title: `Estoque baixo: ${m.name}`,
          message: `Saldo atual ${formatMl(m.current)}, dose informada ${formatMl(r.doseMl)}.`,
        });
      }
    }
  }

  const htmlParts = [];
  if (totalCost > 0) {
    htmlParts.push(`<div class="notice-bar" style="margin:6px 0;"><strong>Custo estimado:</strong> ${formatBrl(totalCost)}</div>`);
  }
  for (const a of alerts) {
    const cls = a.severity === "critical" || a.severity === "danger" ? "danger" : "warn";
    htmlParts.push(`<div class="notice-bar ${cls}" style="margin:6px 0;"><strong>${escapeHtml(a.title)}:</strong> ${escapeHtml(a.message)}</div>`);
  }
  box.innerHTML = htmlParts.join("");
}

function recalcApplyDosesFromTarget() {
  const aniId = document.getElementById("applyAnimal")?.value || "";
  const lotId = document.getElementById("applyLot")?.value || "";
  const ani = aniId ? state.animals.find((a) => a.id === aniId) : null;
  const lot = lotId ? state.lots.find((l) => l.id === lotId) : null;
  const weight = ani?.lastWeightKg > 0 ? ani.lastWeightKg : (lot?.avgWeightKg > 0 ? lot.avgWeightKg : 0);

  if (weight <= 0) {
    showToast("Selecione um animal ou lote com peso registrado.");
    return;
  }

  let updated = 0;
  for (const row of state.applyRows) {
    const med = state.meds.find((m) => m.id === row.medicationId);
    const bula = med ? findBulaForMed(med.bulaKey || med.name) : null;
    if (bula?.ratePerKg) {
      const calc = calculateDoseForWeight(bula, weight);
      if (calc.recommendedMl && calc.recommendedMl > 0) {
        row.doseMl = Math.round(calc.recommendedMl * 10) / 10;
        updated++;
      }
    }
  }
  renderApplyItemRows();
  updateApplyAlertsPreview();
  showToast(
    updated > 0
      ? `Doses recalculadas para ${weight} kg (${updated} item(ns)).`
      : `Peso ${weight} kg detectado, mas as medicações selecionadas não têm regra linear por kg.`
  );
}

function updateMedCostPreview() {
  const el = document.getElementById("medCostPreview");
  if (!el) return;
  const price = parseNum(document.getElementById("medPrice")?.value, 0);
  const cap = parseNum(document.getElementById("medCapacity")?.value, 0);
  el.textContent = price > 0 && cap > 0 ? `Custo calculado: ${formatBrl(price / cap)} / ml` : "";
}

function updateRestockCostPreview() {
  const el = document.getElementById("restockCostPreview");
  if (!el) return;
  const price = parseNum(document.getElementById("restockPrice")?.value, 0);
  const vol = parseNum(document.getElementById("restockBottleVol")?.value, 0);
  el.textContent = price > 0 && vol > 0 ? `Novo custo médio do frasco: ${formatBrl(price / vol)} / ml` : "";
}

function renderCustomFormulaItemRows() {
  const container = document.getElementById("cfItemsContainer");
  if (!container) return;
  const medOptions = state.meds
    .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${formatMl(m.current)})</option>`)
    .join("");

  container.innerHTML = state.customFormulaRows
    .map(
      (row, idx) => `
      <div class="apply-item-row" data-cf-idx="${idx}">
        <select data-cf-field="medicationId">${medOptions}</select>
        <input type="text" inputmode="decimal" data-cf-field="doseMl" value="${escapeHtml(String(row.doseMl))}" placeholder="mL">
        <button type="button" class="btn-sm btn-danger" data-cf-remove="${idx}" ${state.customFormulaRows.length <= 1 ? "disabled" : ""}>✕</button>
      </div>
    `
    )
    .join("");

  container.querySelectorAll(".apply-item-row").forEach((rowEl) => {
    const idx = Number(rowEl.dataset.cfIdx);
    const sel = rowEl.querySelector('select[data-cf-field="medicationId"]');
    const inp = rowEl.querySelector('input[data-cf-field="doseMl"]');
    sel.value = state.customFormulaRows[idx].medicationId;
    sel.addEventListener("change", () => {
      state.customFormulaRows[idx].medicationId = sel.value;
      updateCustomFormulaAlertsPreview();
    });
    inp.addEventListener("input", () => {
      state.customFormulaRows[idx].doseMl = parseNum(inp.value, 0);
      updateCustomFormulaAlertsPreview();
    });
  });

  container.querySelectorAll("button[data-cf-remove]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.cfRemove);
      if (state.customFormulaRows.length > 1) {
        state.customFormulaRows.splice(idx, 1);
        renderCustomFormulaItemRows();
        updateCustomFormulaAlertsPreview();
      }
    });
  });
}

function updateCustomFormulaAlertsPreview() {
  const box = document.getElementById("cfAlertsBox");
  if (!box) return;
  const medNames = state.customFormulaRows
    .map((r) => state.meds.find((m) => m.id === r.medicationId)?.name)
    .filter(Boolean);
  const alerts = checkClinicalAlerts(medNames);
  let totalCost = 0;
  for (const r of state.customFormulaRows) {
    const m = state.meds.find((x) => x.id === r.medicationId);
    if (m && r.doseMl > 0) totalCost += r.doseMl * (m.costPerMl || 0);
  }
  const html = [];
  if (totalCost > 0) {
    html.push(`<div class="notice-bar" style="margin:6px 0;"><strong>Custo estimado do combo:</strong> ${formatBrl(totalCost)}</div>`);
  }
  for (const a of alerts) {
    const cls = a.severity === "critical" || a.severity === "danger" ? "danger" : "warn";
    html.push(`<div class="notice-bar ${cls}" style="margin:6px 0;"><strong>${escapeHtml(a.title)}:</strong> ${escapeHtml(a.message)}</div>`);
  }
  box.innerHTML = html.join("");
}

function renderCurrentAndStats() {
  renderMedicationsView(state, actions);
  renderHistoryView(state, actions);
  renderHerdView(state, actions);
  renderProtocolsView(state, actions);
  renderSanitaryView(state, actions);
  renderFinanceView(state);
  renderBulasView(state);
  renderFormulasView(state, actions);
  renderAlertsView(state);
  updateTabBadgesAndStrip();
  setDbChip(state.storageBackend);
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".main-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tab}`);
  });
  if (tab === "financeiro" && !state.finance) {
    loadFinance().catch(() => {});
  }
}

async function loadFinance() {
  state.finance = await api.getFinance(state.financeMonth);
  renderFinanceView(state);
}

async function refreshAfterMutation(scopes = ["meds", "agenda"]) {
  const tasks = [];
  if (scopes.includes("meds")) {
    tasks.push(
      api.getMeds().then((d) => {
        state.meds = d.meds || [];
        state.storageBackend = d.storageBackend || state.storageBackend;
        saveMedsCache();
      })
    );
  }
  if (scopes.includes("movements")) {
    tasks.push(
      api.getMovements(state.historyFilters).then((d) => {
        state.movements = d.movements || [];
      })
    );
  }
  if (scopes.includes("herd")) {
    tasks.push(
      api.getHerd().then((d) => {
        state.animals = d.animals || [];
        state.lots = d.lots || [];
        state.paddocks = d.paddocks || [];
        state.weighings = d.weighings || [];
        state.paddockHistory = d.paddockHistory || [];
      })
    );
  }
  if (scopes.includes("treatments")) {
    tasks.push(
      api.getTreatments().then((d) => {
        state.treatments = d.treatments || [];
        state.withdrawals = d.withdrawals || d.activeWithdrawals || [];
      })
    );
  }
  if (scopes.includes("sanitary")) {
    tasks.push(
      api.getSanitary().then((d) => {
        state.sanitaryEvents = d.events || [];
      })
    );
  }
  if (scopes.includes("formulas")) {
    tasks.push(
      api.getFormulas().then((d) => {
        state.customFormulas = d.formulas || [];
      })
    );
  }
  if (scopes.includes("agenda")) {
    tasks.push(
      api.getAgenda(7).then((d) => {
        state.agenda = d;
      })
    );
  }
  if (scopes.includes("finance")) {
    tasks.push(
      api.getFinance(state.financeMonth).then((d) => {
        state.finance = d;
      })
    );
  }

  await Promise.all(tasks);
  renderCurrentAndStats();
}

async function loadAll() {
  try {
    setSyncStatus("syncing", "Sincronizando...");
    await refreshAfterMutation(["meds", "movements", "herd", "treatments", "sanitary", "formulas", "agenda", "finance"]);
    setSyncStatus("synced", "Sincronizado");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      state.authenticated = false;
      updateLogoutVisibility();
      showPinOverlay(true);
      setSyncStatus("offline", "Bloqueado");
      return;
    }
    const cached = loadMedsCache();
    state.meds = cached || INITIAL_MEDS.map((m) => ({ ...m, minStockMl: 20, lotNumber: "", expiresAt: null, bottlePriceBrl: 0, costPerMl: 0, active: true }));
    setSyncStatus("offline", "Offline (cache local)");
    renderCurrentAndStats();
  }
}

async function boot() {
  try {
    const auth = await api.authMe();
    state.authRequired = Boolean(auth.authRequired);
    state.authenticated = Boolean(auth.authenticated);
    updateLogoutVisibility();
    if (state.authRequired && !state.authenticated) {
      showPinOverlay(true);
      setSyncStatus("offline", "Aguardando PIN");
      return;
    }
  } catch {
    // tenta carregar normalmente (modo offline usa cache)
  }
  await loadAll();
}

function bindEvents() {
  window.addEventListener("fazenda:unauthorized", () => {
    if (state.authRequired) {
      state.authenticated = false;
      updateLogoutVisibility();
      showPinOverlay(true, "Sessão expirada. Digite o PIN novamente.");
    }
  });

  // PIN login
  document.getElementById("pinForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = document.getElementById("pinInput").value.trim();
    const errEl = document.getElementById("pinError");
    try {
      await api.login(pin);
      state.authenticated = true;
      updateLogoutVisibility();
      showPinOverlay(false);
      await loadAll();
    } catch (err) {
      if (errEl) errEl.textContent = err.message || "PIN incorreto.";
    }
  });

  document.getElementById("btnLogout")?.addEventListener("click", async () => {
    await api.logout().catch(() => {});
    state.authenticated = false;
    updateLogoutVisibility();
    showPinOverlay(true);
  });

  // Header
  document.getElementById("btnSyncNow")?.addEventListener("click", () => loadAll());
  document.getElementById("btnNewMed")?.addEventListener("click", () => actions.openEditMedModal());
  document.getElementById("btnQuickApply")?.addEventListener("click", () => actions.openApplyModal());

  // Main tabs
  document.querySelectorAll(".main-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Sub-tabs rebanho
  document.querySelectorAll(".herd-sub-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.herdSubTab = btn.dataset.sub;
      renderHerdView(state, actions);
    });
  });

  // Filtros Medicações
  document.getElementById("searchInput")?.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderMedicationsView(state, actions);
  });
  document.querySelectorAll(".filter-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.currentFilter = btn.dataset.filter;
      document.querySelectorAll(".filter-tab").forEach((b) => b.classList.toggle("active", b === btn));
      renderMedicationsView(state, actions);
    });
  });

  // Filtros Histórico
  const reloadHistory = async () => {
    state.historyFilters = {
      type: document.getElementById("histTypeFilter")?.value || "",
      source: document.getElementById("histSourceFilter")?.value || "",
      q: document.getElementById("histSearch")?.value || "",
    };
    try {
      await refreshAfterMutation(["movements"]);
    } catch (err) {
      showToast(err.message || "Erro ao filtrar histórico.");
    }
  };
  document.getElementById("histTypeFilter")?.addEventListener("change", reloadHistory);
  document.getElementById("histSourceFilter")?.addEventListener("change", reloadHistory);
  document.getElementById("histSearch")?.addEventListener("input", reloadHistory);

  // Botões Rebanho
  document.getElementById("btnNewAnimal")?.addEventListener("click", () => actions.openAnimalModal());
  document.getElementById("btnNewLot")?.addEventListener("click", () => actions.openLotModal());
  document.getElementById("btnNewPaddock")?.addEventListener("click", () => actions.openPaddockModal());
  document.getElementById("btnWeigh")?.addEventListener("click", () => actions.openWeighModal());
  document.getElementById("btnMovePaddock")?.addEventListener("click", () => actions.openMovePaddockModal());
  document.getElementById("herdSearch")?.addEventListener("input", (e) => {
    state.herdSearch = e.target.value;
    renderHerdView(state, actions);
  });

  // Sanitário
  document.getElementById("btnNewSanitary")?.addEventListener("click", () => actions.openSanitaryModal());

  // Financeiro
  document.getElementById("financeMonth")?.addEventListener("change", async (e) => {
    state.financeMonth = e.target.value || todayIso().slice(0, 7);
    await loadFinance();
  });
  document.getElementById("btnExportCsv")?.addEventListener("click", () => {
    window.location.href = api.getFinanceCsvUrl(state.financeMonth);
  });
  document.getElementById("btnPrintReport")?.addEventListener("click", () => window.print());

  // Bulas & Fórmulas
  document.getElementById("calcAnimalSelect")?.addEventListener("change", (e) => {
    state.calcTarget = e.target.value;
    if (state.calcTarget.startsWith("ani:")) {
      const ani = state.animals.find((a) => a.id === state.calcTarget.slice(4));
      if (ani?.lastWeightKg > 0) {
        state.calcWeightVal = ani.lastWeightKg;
        document.getElementById("calcWeight").value = String(ani.lastWeightKg);
      }
    } else if (state.calcTarget.startsWith("lot:")) {
      const lot = state.lots.find((l) => l.id === state.calcTarget.slice(4));
      if (lot?.avgWeightKg > 0) {
        state.calcWeightVal = lot.avgWeightKg;
        document.getElementById("calcWeight").value = String(lot.avgWeightKg);
      }
    }
    renderBulasView(state);
  });
  document.getElementById("calcWeight")?.addEventListener("input", (e) => {
    state.calcWeightVal = parseNum(e.target.value, 0);
    renderBulasView(state);
  });
  document.getElementById("bulaSearch")?.addEventListener("input", (e) => {
    state.bulaSearch = e.target.value;
    renderBulasView(state);
  });
  document.getElementById("formulaSearch")?.addEventListener("input", (e) => {
    state.formulaSearch = e.target.value;
    renderFormulasView(state, actions);
  });
  document.getElementById("btnNewCustomFormula")?.addEventListener("click", () => actions.openCustomFormulaModal());
  document.getElementById("btnApplyAdHocCombo")?.addEventListener("click", () => {
    const rows = [
      { medicationId: state.meds[0]?.id || "", doseMl: 10 },
      { medicationId: state.meds[1]?.id || state.meds[0]?.id || "", doseMl: 10 },
    ];
    actions.openApplyModal(rows, { disease: "Combo personalizado" });
  });
  document.getElementById("btnAddCfItem")?.addEventListener("click", () => {
    state.customFormulaRows.push({ medicationId: state.meds[0]?.id || "", doseMl: 10 });
    renderCustomFormulaItemRows();
    updateCustomFormulaAlertsPreview();
  });

  const saveCustomFormula = async (andApply) => {
    const id = document.getElementById("cfId").value;
    const name = document.getElementById("cfName").value.trim();
    const disease = document.getElementById("cfDisease").value.trim();
    const note = document.getElementById("cfNote").value.trim();
    const items = state.customFormulaRows
      .filter((r) => r.medicationId && r.doseMl > 0)
      .map((r) => ({
        medicationId: r.medicationId,
        medicationName: state.meds.find((m) => m.id === r.medicationId)?.name || "",
        doseMl: r.doseMl,
      }));
    if (!name) {
      showToast("Informe o nome da fórmula personalizada.");
      return;
    }
    if (items.length === 0) {
      showToast("Adicione pelo menos um remédio com dose > 0 mL.");
      return;
    }
    try {
      setSyncStatus("syncing", "Salvando fórmula...");
      if (id) await api.updateFormula(id, { name, disease, note, items });
      else await api.createFormula({ name, disease, note, items });
      closeModal("customFormulaModal");
      await refreshAfterMutation(["formulas"]);
      setSyncStatus("synced", "Sincronizado");
      showToast(id ? `Fórmula "${name}" atualizada.` : `Fórmula "${name}" salva!`);
      if (andApply) {
        actions.openApplyModal(
          items.map((i) => ({ medicationId: i.medicationId, doseMl: i.doseMl })),
          { disease: disease || name, note }
        );
      }
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao salvar fórmula personalizada.");
    }
  };

  document.getElementById("customFormulaForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await saveCustomFormula(false);
  });
  document.getElementById("btnSaveAndApplyFormula")?.addEventListener("click", async () => {
    await saveCustomFormula(true);
  });

  // Fechar modais
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.remove("open");
    });
  });

  // Presets de capacidade no modal de medicação
  document.querySelectorAll("[data-cap-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("medCapacity").value = btn.dataset.capPreset;
      updateMedCostPreview();
    });
  });
  document.getElementById("medPrice")?.addEventListener("input", updateMedCostPreview);
  document.getElementById("medCapacity")?.addEventListener("input", updateMedCostPreview);

  // Submit Medicação
  document.getElementById("medForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("medId").value;
    const payload = {
      name: document.getElementById("medName").value.trim(),
      current: parseNum(document.getElementById("medCurrent").value, 0),
      capacity: parseNum(document.getElementById("medCapacity").value, 100),
      minStockMl: parseNum(document.getElementById("medMinStock").value, 20),
      lotNumber: document.getElementById("medLot").value.trim(),
      expiresAt: document.getElementById("medExpires").value || null,
      bottlePriceBrl: parseNum(document.getElementById("medPrice").value, 0),
      note: document.getElementById("medNote").value.trim(),
    };
    try {
      if (id) await api.updateMed(id, payload);
      else await api.createMed(payload);
      closeModal("medModal");
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      showToast(id ? "Medicação atualizada." : "Medicação cadastrada.");
    } catch (err) {
      showToast(err.message || "Erro ao salvar medicação.");
    }
  });

  // Modal Aplicar
  document.getElementById("btnAddApplyItem")?.addEventListener("click", () => {
    state.applyRows.push({ medicationId: state.meds[0]?.id || "", doseMl: 10 });
    renderApplyItemRows();
    updateApplyAlertsPreview();
  });
  document.getElementById("btnAutoCalcDose")?.addEventListener("click", recalcApplyDosesFromTarget);
  document.getElementById("applyAnimal")?.addEventListener("change", updateApplyAlertsPreview);

  document.getElementById("applyForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const items = state.applyRows.filter((r) => r.medicationId && r.doseMl > 0);
    if (items.length === 0) {
      showToast("Informe ao menos uma medicação com dose > 0 mL.");
      return;
    }
    const payload = {
      items,
      animalId: document.getElementById("applyAnimal").value || null,
      lotId: document.getElementById("applyLot").value || null,
      paddockId: document.getElementById("applyPaddock").value || null,
      disease: document.getElementById("applyDisease").value.trim() || "Aplicação clínica",
      durationDays: parseNum(document.getElementById("applyDuration").value, 0) || undefined,
      intervalHours: parseNum(document.getElementById("applyInterval").value, 24) || 24,
      createTreatment: document.getElementById("applyCreateTreatment").checked,
      note: document.getElementById("applyNote").value.trim(),
      source: "web",
    };
    try {
      setSyncStatus("syncing", "Registrando aplicação...");
      const res = await api.applyMeds(payload);
      closeModal("applyModal");
      await refreshAfterMutation(["meds", "movements", "treatments", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      const firstMov = res.movements?.[0];
      showToast(
        `Aplicação salva (${formatBrl(res.totalCostBrl || 0)}).`,
        firstMov ? { onUndo: () => actions.undoMovement(firstMov.id) } : null
      );
    } catch (err) {
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao registrar aplicação.");
    }
  });

  // Modal Repor
  document.getElementById("restockPrice")?.addEventListener("input", updateRestockCostPreview);
  document.getElementById("restockBottleVol")?.addEventListener("input", updateRestockCostPreview);
  document.getElementById("restockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      medicationId: document.getElementById("restockMed").value,
      addMl: parseNum(document.getElementById("restockAddMl").value, 0),
      bottleVolumeMl: parseNum(document.getElementById("restockBottleVol").value, 0) || undefined,
      bottlePriceBrl: parseNum(document.getElementById("restockPrice").value, 0) || undefined,
      lotNumber: document.getElementById("restockLot").value.trim() || undefined,
      expiresAt: document.getElementById("restockExpires").value || undefined,
      note: document.getElementById("restockNote").value.trim(),
      source: "web",
    };
    try {
      const res = await api.restockMed(payload);
      closeModal("restockModal");
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      showToast(
        `Reposição registrada (+${formatMl(payload.addMl)}).`,
        res.movement ? { onUndo: () => actions.undoMovement(res.movement.id) } : null
      );
    } catch (err) {
      showToast(err.message || "Erro ao repor estoque.");
    }
  });

  // Modal Animal
  document.getElementById("animalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("animalId").value;
    const payload = {
      tagCode: document.getElementById("animalTag").value.trim(),
      name: document.getElementById("animalName").value.trim(),
      category: document.getElementById("animalCategory").value,
      sex: document.getElementById("animalSex").value,
      lastWeightKg: parseNum(document.getElementById("animalWeight").value, 0),
      lotId: document.getElementById("animalLot").value || null,
      paddockId: document.getElementById("animalPaddock").value || null,
      isPregnant: document.getElementById("animalPregnant").checked,
      note: document.getElementById("animalNote").value.trim(),
    };
    try {
      if (id) await api.updateAnimal(id, payload);
      else await api.createAnimal(payload);
      closeModal("animalModal");
      await refreshAfterMutation(["herd", "agenda"]);
      showToast(id ? "Animal atualizado." : "Animal cadastrado.");
    } catch (err) {
      showToast(err.message || "Erro ao salvar animal.");
    }
  });

  // Modal Lote
  document.getElementById("lotForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api.createLot({
        name: document.getElementById("lotName").value.trim(),
        category: document.getElementById("lotCategory").value.trim(),
        paddockId: document.getElementById("lotPaddock").value || null,
        headCount: parseNum(document.getElementById("lotHeads").value, 0),
        avgWeightKg: parseNum(document.getElementById("lotAvgWeight").value, 0),
        note: document.getElementById("lotNote").value.trim(),
      });
      closeModal("lotModal");
      await refreshAfterMutation(["herd"]);
      showToast("Lote cadastrado.");
    } catch (err) {
      showToast(err.message || "Erro ao salvar lote.");
    }
  });

  // Modal Piquete
  document.getElementById("paddockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api.createPaddock({
        name: document.getElementById("paddockName").value.trim(),
        areaHa: parseNum(document.getElementById("paddockArea").value, 0),
        capacityHeads: parseNum(document.getElementById("paddockCap").value, 0),
        forageType: document.getElementById("paddockForage").value.trim(),
        note: document.getElementById("paddockNote").value.trim(),
      });
      closeModal("paddockModal");
      await refreshAfterMutation(["herd"]);
      showToast("Piquete cadastrado.");
    } catch (err) {
      showToast(err.message || "Erro ao salvar piquete.");
    }
  });

  // Modal Pesagem
  document.getElementById("weighForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await api.recordWeighing({
        animalId: document.getElementById("weighAnimal").value || null,
        lotId: document.getElementById("weighLot").value || null,
        weightKg: parseNum(document.getElementById("weighKg").value, 0),
        weighedAt: document.getElementById("weighDate").value || undefined,
        note: document.getElementById("weighNote").value.trim(),
        source: "web",
      });
      closeModal("weighModal");
      await refreshAfterMutation(["herd"]);
      const gmd = res.weighing?.gmdKgDay;
      showToast(
        gmd !== null && gmd !== undefined
          ? `Pesagem salva! GMD: ${String(gmd).replace(".", ",")} kg/dia`
          : "Pesagem registrada!"
      );
    } catch (err) {
      showToast(err.message || "Erro ao registrar pesagem.");
    }
  });

  // Modal Mover Piquete
  document.getElementById("movePaddockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api.movePaddock({
        lotId: document.getElementById("moveLot").value || null,
        toPaddockId: document.getElementById("moveToPaddock").value || null,
        note: document.getElementById("moveNote").value.trim(),
        source: "web",
      });
      closeModal("movePaddockModal");
      await refreshAfterMutation(["herd"]);
      showToast("Lote movimentado para novo piquete!");
    } catch (err) {
      showToast(err.message || "Erro ao mover lote.");
    }
  });

  // Modal Evento Sanitário
  document.getElementById("sanitaryForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api.createSanitary({
        title: document.getElementById("sanitaryTitle").value.trim(),
        eventType: document.getElementById("sanitaryType").value,
        lotId: document.getElementById("sanitaryLot").value || null,
        dueDate: document.getElementById("sanitaryDueDate").value,
        recurrenceDays: parseNum(document.getElementById("sanitaryRecurrence").value, 0),
        costBrl: parseNum(document.getElementById("sanitaryCost").value, 0),
        note: document.getElementById("sanitaryNote").value.trim(),
      });
      closeModal("sanitaryModal");
      await refreshAfterMutation(["sanitary", "agenda"]);
      showToast("Evento sanitário agendado.");
    } catch (err) {
      showToast(err.message || "Erro ao salvar evento sanitário.");
    }
  });

  // Backup JSON export/import
  document.getElementById("btnExportJson")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), meds: state.meds }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `backup-farmacia-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("inputImportJson")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : parsed?.meds;
      if (!Array.isArray(list)) throw new Error("Arquivo inválido.");
      await api.putMedsBulk(list);
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      showToast(`Backup importado (${list.length} medicações).`);
    } catch (err) {
      showToast(err.message || "Erro ao importar backup JSON.");
    } finally {
      e.target.value = "";
    }
  });

  // Set default finance month input
  const fm = document.getElementById("financeMonth");
  if (fm) fm.value = state.financeMonth;
}

bindEvents();
boot();
