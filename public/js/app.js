import { api, ApiError } from "./api.js";
import {
  calculateDoseForWeight,
  checkClinicalAlerts,
  findBulaForMed,
  INITIAL_MEDS,
} from "./clinical-data.js";
import {
  applySnapshotToState,
  clearOfflineQueue,
  clearOfflineSnapshot,
  enqueueOfflineOp,
  filterMovementsLocally,
  flushOfflineQueue,
  isNetworkError,
  loadOfflineQueue,
  loadOfflineSnapshot,
  makeLocalId,
  recomputeLocalAgenda,
  removeOfflineOpById,
  saveOfflineSnapshot,
} from "./offline.js";
import { createVisionScannerController } from "./vision-scanner.js";
import { createVoiceCallController } from "./voice-call.js";
import {
  ageMonthsFromBirthDate,
  autoScaleCapacity,
  birthDateFromAgeMonths,
  escapeHtml,
  formatBrl,
  formatDateTimeBr,
  formatMl,
  moveTabInOrder,
  normalizeTabOrder,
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
import { renderViabilityView } from "./views/viability.js";

const THEME_KEY = "fazenda_theme_v1";
const TAB_ORDER_KEY = "fazenda_tab_order_v1";
const DEFAULT_TAB_ORDER = [
  "estoque",
  "historico",
  "rebanho",
  "protocolos",
  "sanitario",
  "financeiro",
  "viabilidade",
  "bulas",
  "formulas",
  "alertas",
];
const TAB_LABELS = {
  estoque: "Medicações",
  historico: "Histórico",
  rebanho: "Rebanho",
  protocolos: "Protocolos & Carência",
  sanitario: "Sanitário",
  financeiro: "Financeiro",
  viabilidade: "Compra Bezerro",
  bulas: "Bulas",
  formulas: "Fórmulas",
  alertas: "Alertas",
};

const state = {
  meds: [],
  movements: [],
  allCachedMovements: [],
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
  isOffline: false,
  lastSyncedAt: null,
  pendingQueueCount: 0,
  activeTab: "estoque",
  tabOrder: [...DEFAULT_TAB_ORDER],
  herdSubTab: "animals",
  searchQuery: "",
  currentFilter: "all",
  medSort: "default",
  herdSearch: "",
  herdAgeFilter: "",
  herdAgeMin: "",
  herdAgeMax: "",
  herdLotFilter: "",
  herdPaddockFilter: "",
  herdSexFilter: "",
  herdSort: "default",
  embarqueMode: false,
  embarqueSelectedIds: new Set(),
  lastFilteredAnimalIds: [],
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
let isSyncing = false;
let deferredInstallPrompt = null;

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

function persistLocalState({ syncedWithCloud = false } = {}) {
  recomputeLocalAgenda(state);
  const savedAt = saveOfflineSnapshot(state, undefined, { preserveSavedAt: !syncedWithCloud });
  if (syncedWithCloud && savedAt) {
    state.lastSyncedAt = savedAt;
  }
}

function updateOfflineUi() {
  const queue = loadOfflineQueue();
  state.pendingQueueCount = queue.length;

  const banner = document.getElementById("offlineBanner");
  const bannerText = document.getElementById("offlineBannerText");
  const footerInfo = document.getElementById("offlineFooterInfo");
  const viewQueueBtn = document.getElementById("btnViewOfflineQueue");
  if (viewQueueBtn) {
    viewQueueBtn.style.display = queue.length > 0 ? "" : "none";
    viewQueueBtn.textContent = `Ver fila (${queue.length})`;
  }

  if (footerInfo) {
    if (state.lastSyncedAt) {
      footerInfo.textContent = ` · Cache offline: ${formatDateTimeBr(state.lastSyncedAt)}`;
    } else if (state.meds.length > 0) {
      footerInfo.textContent = " · Cache local ativo";
    } else {
      footerInfo.textContent = "";
    }
  }

  if (banner && bannerText) {
    if (state.isOffline) {
      banner.style.display = "flex";
      banner.className = "offline-banner is-offline";
      const parts = ["Modo offline ativo (usando dados do aparelho)"];
      if (state.lastSyncedAt) parts.push(`última nuvem: ${formatDateTimeBr(state.lastSyncedAt)}`);
      if (queue.length > 0) parts.push(`${queue.length} alteração(ões) na fila`);
      bannerText.textContent = parts.join(" · ");
    } else if (queue.length > 0) {
      banner.style.display = "flex";
      banner.className = "offline-banner";
      bannerText.textContent = `${queue.length} alteração(ões) offline aguardando envio para a nuvem.`;
    } else {
      banner.style.display = "none";
    }
  }

  if (!isSyncing) {
    if (state.isOffline) {
      setSyncStatus("offline", queue.length > 0 ? `Offline · ${queue.length} na fila` : "Offline (cache local)");
    } else if (queue.length > 0) {
      setSyncStatus("pending", `${queue.length} pendente(s)`);
    }
  }
}

function prependLocalMovement(mov) {
  state.allCachedMovements = [mov, ...(state.allCachedMovements || [])];
  state.movements = filterMovementsLocally(state.allCachedMovements, state.historyFilters);
}

function queueOfflineMutation(kind, label, payload, applyLocalFn, toastMsg) {
  if (typeof applyLocalFn === "function") applyLocalFn();
  enqueueOfflineOp({ kind, label, payload });
  state.isOffline = true;
  persistLocalState({ syncedWithCloud: false });
  renderCurrentAndStats();
  updateOfflineUi();
  showToast(toastMsg);
}

function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0b1120" : "#0f766e");
  const btn = document.getElementById("btnThemeToggle");
  if (btn) btn.textContent = dark ? "☀️" : "🌙";
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    // ignora
  }
  if (saved === "dark" || saved === "light") {
    applyTheme(saved);
  } else {
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    applyTheme(prefersDark ? "dark" : "light");
  }
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignora
  }
  applyTheme(next);
}

function renderOfflineQueueModal() {
  const list = document.getElementById("offlineQueueList");
  if (!list) return;
  const queue = loadOfflineQueue();
  if (queue.length === 0) {
    list.innerHTML = `<div class="empty-state">Nenhuma alteração pendente na fila offline.</div>`;
    return;
  }
  list.innerHTML = `<div class="tab-order-list">${queue
    .map(
      (op, idx) => `
      <div class="tab-order-item">
        <div style="min-width:0;">
          <div style="font-size:0.86rem;font-weight:600;">${idx + 1}. ${escapeHtml(op.label || op.kind)}</div>
          <div style="font-size:0.74rem;color:var(--text-light);">${formatDateTimeBr(op.createdAt)}</div>
        </div>
        <button type="button" class="btn-sm btn-danger" data-drop-op="${escapeHtml(op.id)}">Descartar</button>
      </div>
    `
    )
    .join("")}</div>`;

  list.querySelectorAll("button[data-drop-op]").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeOfflineOpById(btn.dataset.dropOp);
      renderOfflineQueueModal();
      updateOfflineUi();
      showToast("Item removido da fila offline.");
    });
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // Ignora caso o navegador bloqueie SW (ex.: aba privada restrita)
  });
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

  const chips = [];
  if (c.overdueDoses > 0) {
    chips.push(`<button type="button" class="agenda-chip is-danger" data-agenda-jump="protocolos"><strong>${c.overdueDoses}</strong> dose(s) atrasada(s)</button>`);
  }
  if (c.pendingDosesToday > 0) {
    chips.push(`<button type="button" class="agenda-chip" data-agenda-jump="protocolos"><strong>${c.pendingDosesToday}</strong> dose(s) (7d)</button>`);
  }
  if (c.overdueSanitary > 0) {
    chips.push(`<button type="button" class="agenda-chip is-danger" data-agenda-jump="sanitario"><strong>${c.overdueSanitary}</strong> sanitário atrasado</button>`);
  }
  if (c.activeWithdrawals > 0) {
    chips.push(`<button type="button" class="agenda-chip" data-agenda-jump="protocolos"><strong>${c.activeWithdrawals}</strong> em carência</button>`);
  }
  if (c.lowStockMeds > 0) {
    chips.push(`<button type="button" class="agenda-chip is-danger" data-agenda-jump="estoque:low"><strong>${c.lowStockMeds}</strong> frasco(s) no vermelho</button>`);
  }
  if (c.expiringSoonMeds > 0) {
    chips.push(`<button type="button" class="agenda-chip" data-agenda-jump="estoque:exp"><strong>${c.expiringSoonMeds}</strong> vencendo &le;30d</button>`);
  }

  const hasDanger = (c.overdueDoses || 0) > 0 || (c.overdueSanitary || 0) > 0 || (c.lowStockMeds || 0) > 0;
  if (chips.length === 0) {
    strip.className = "agenda-strip clean";
    strip.innerHTML = `<span><strong>Tudo em dia:</strong> sem doses atrasadas, carências ativas ou frascos no vermelho.</span>`;
  } else {
    strip.className = `agenda-strip${hasDanger ? " danger" : ""}`;
    strip.innerHTML = chips.join("");
    strip.querySelectorAll("[data-agenda-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [tab, filter] = String(btn.dataset.agendaJump || "").split(":");
        if (tab === "estoque" && filter) {
          state.currentFilter = filter;
          document.querySelectorAll(".filter-tab").forEach((b) => b.classList.toggle("active", b.dataset.filter === filter));
          renderMedicationsView(state, actions);
        }
        if (tab) switchTab(tab);
      });
    });
  }
}

const actions = {
  async quickSetMl(id) {
    const med = state.meds.find((m) => m.id === id);
    if (!med) return;
    const raw = prompt(`Volume exato atual de "${med.name}" (em mL):`, String(med.current));
    if (raw === null) return;
    const nextVal = Math.max(0, Math.round(parseNum(raw, -1) * 100) / 100);
    if (nextVal < 0) {
      showToast("Valor inválido.");
      return;
    }
    const delta = Math.round((nextVal - med.current) * 100) / 100;
    if (delta === 0) return;
    await actions.adjustMl(id, delta);
  },

  embarqueToggle(animalId, checked) {
    if (checked) state.embarqueSelectedIds.add(animalId);
    else state.embarqueSelectedIds.delete(animalId);
    renderHerdView(state, actions);
  },

  embarqueSelectVisible() {
    for (const id of state.lastFilteredAnimalIds || []) {
      state.embarqueSelectedIds.add(id);
    }
    renderHerdView(state, actions);
  },

  embarqueClear() {
    state.embarqueSelectedIds.clear();
    renderHerdView(state, actions);
  },

  async copyText(text, successMsg = "Copiado!") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(successMsg);
    }
  },

  downloadJson(obj, filename, successMsg = "Arquivo exportado!") {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(successMsg);
  },
  async adjustMl(id, delta) {
    const med = state.meds.find((m) => m.id === id);
    if (!med) return;
    const nextCurrent = Math.max(0, Math.round((med.current + delta) * 100) / 100);
    const nextCap = autoScaleCapacity(nextCurrent, med.capacity);
    const reason = delta > 0 ? `Ajuste rápido (+${delta} ml)` : `Aplicação rápida (${delta} ml)`;

    med.current = nextCurrent;
    med.capacity = nextCap;
    renderCurrentAndStats();

    const saveOffline = () => {
      queueOfflineMutation(
        "adjustMl",
        `${med.name} (${delta > 0 ? "+" : ""}${delta} ml)`,
        { id, medName: med.name, delta, reason, fallbackCurrent: nextCurrent, fallbackCapacity: nextCap },
        () => {
          prependLocalMovement({
            id: makeLocalId("mov"),
            occurredAt: new Date().toISOString(),
            type: delta > 0 ? "IN" : "OUT",
            medicationId: id,
            medicationName: med.name,
            deltaMl: delta,
            balanceAfterMl: nextCurrent,
            totalCostBrl: Math.round(Math.abs(delta) * (med.costPerMl || 0) * 100) / 100,
            diseaseReason: reason,
            source: "web",
            pendingSync: true,
          });
        },
        `${med.name}: ${formatMl(nextCurrent)} (salvo offline · na fila)`
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      setSyncStatus("syncing", "Salvando...");
      await api.updateMed(id, {
        current: nextCurrent,
        capacity: nextCap,
        reason,
      });
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      const latestMov = state.movements.find((m) => m.medicationId === id && !m.reverted);
      showToast(
        `${med.name}: ${formatMl(nextCurrent)} (${delta > 0 ? "+" : ""}${delta} ml)`,
        latestMov ? { onUndo: () => actions.undoMovement(latestMov.id) } : null
      );
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir medicação exige conexão com a nuvem.");
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: desfazer movimentação exige conexão com a nuvem.");
        return;
      }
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
    const ageMonths = ani?.birthDate ? ageMonthsFromBirthDate(ani.birthDate) : null;
    if (ageMonths !== null) {
      if (ageMonths >= 12 && ageMonths % 12 === 0) {
        document.getElementById("animalAgeValue").value = String(ageMonths / 12);
        document.getElementById("animalAgeUnit").value = "years";
      } else {
        document.getElementById("animalAgeValue").value = String(ageMonths);
        document.getElementById("animalAgeUnit").value = "months";
      }
      form.dataset.initialAgeMonths = String(ageMonths);
      form.dataset.initialBirthDate = ani.birthDate;
    } else {
      document.getElementById("animalAgeValue").value = "";
      document.getElementById("animalAgeUnit").value = "months";
      form.dataset.initialAgeMonths = "";
      form.dataset.initialBirthDate = "";
    }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir animal exige conexão com a nuvem.");
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir lote exige conexão com a nuvem.");
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir piquete exige conexão com a nuvem.");
        return;
      }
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
    const saveOffline = () => {
      queueOfflineMutation(
        "completeDose",
        "Aplicar dose de protocolo",
        { doseId },
        () => {
          for (const t of state.treatments || []) {
            const dose = (t.doses || []).find((d) => d.id === doseId);
            if (!dose) continue;
            dose.status = "done";
            const med = state.meds.find(
              (m) => m.id === dose.medicationId || m.name.toLowerCase() === String(dose.medicationName || "").toLowerCase()
            );
            if (med && Number(dose.doseMl) > 0) {
              med.current = Math.max(0, Math.round((med.current - Number(dose.doseMl)) * 100) / 100);
              prependLocalMovement({
                id: makeLocalId("mov"),
                occurredAt: new Date().toISOString(),
                type: "OUT",
                medicationId: med.id,
                medicationName: med.name,
                deltaMl: -Number(dose.doseMl),
                balanceAfterMl: med.current,
                totalCostBrl: Math.round(Number(dose.doseMl) * (med.costPerMl || 0) * 100) / 100,
                diseaseReason: t.disease || "Protocolo",
                animalLabel: t.animalLabel,
                lotName: t.lotName,
                source: "web",
                pendingSync: true,
              });
            }
            if ((t.doses || []).every((d) => d.status === "done")) {
              t.status = "completed";
            }
            break;
          }
        },
        "Dose registrada offline! Será enviada quando a internet voltar."
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      setSyncStatus("syncing", "Aplicando dose...");
      await api.completeDose(doseId);
      await refreshAfterMutation(["meds", "movements", "treatments", "agenda", "finance"]);
      setSyncStatus("synced", "Sincronizado");
      showToast("Dose registrada e descontada do estoque!");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: vincular animal exige conexão com a nuvem.");
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: cancelar doses exige conexão com a nuvem.");
        return;
      }
      setSyncStatus("offline", "Erro");
      showToast(err.message || "Erro ao cancelar doses pendentes.");
    }
  },

  openSanitaryModal(preset = null) {
    document.getElementById("sanitaryForm").reset();
    populateLotSelect("sanitaryLot");
    document.getElementById("sanitaryDueDate").value = todayIso();
    if (preset) {
      document.getElementById("sanitaryTitle").value = preset.title || "";
      document.getElementById("sanitaryType").value = preset.eventType || "vaccine";
      document.getElementById("sanitaryRecurrence").value = String(preset.recurrenceDays || 0);
      document.getElementById("sanitaryNote").value = preset.note || "";
    }
    openModal("sanitaryModal");
  },

  async completeSanitary(id) {
    const saveOffline = () => {
      const ev = state.sanitaryEvents.find((e) => e.id === id);
      queueOfflineMutation(
        "completeSanitary",
        `Concluir sanitário: ${ev?.title || id}`,
        { id },
        () => {
          if (ev) ev.status = "done";
        },
        "Evento sanitário concluído offline! Será sincronizado depois."
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      await api.updateSanitary(id, { status: "done" });
      await refreshAfterMutation(["sanitary", "agenda"]);
      showToast("Evento sanitário concluído! (Se recorrente, próximo já foi agendado.)");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir evento sanitário exige conexão com a nuvem.");
        return;
      }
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
      if (isNetworkError(err)) {
        state.isOffline = true;
        updateOfflineUi();
        showToast("Sem internet: excluir fórmula exige conexão com a nuvem.");
        return;
      }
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
  renderViabilityView();
  renderBulasView(state);
  renderFormulasView(state, actions);
  renderAlertsView(state);
  updateTabBadgesAndStrip();
  setDbChip(state.storageBackend);
}

function loadTabOrder() {
  try {
    const raw = localStorage.getItem(TAB_ORDER_KEY);
    if (!raw) return [...DEFAULT_TAB_ORDER];
    return normalizeTabOrder(JSON.parse(raw), DEFAULT_TAB_ORDER);
  } catch {
    return [...DEFAULT_TAB_ORDER];
  }
}

function saveTabOrder(order) {
  state.tabOrder = normalizeTabOrder(order, DEFAULT_TAB_ORDER);
  try {
    localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(state.tabOrder));
  } catch {
    // ignora erro de quota
  }
  applyTabOrderToDom();
}

function applyTabOrderToDom() {
  const nav = document.getElementById("mainTabsNav");
  if (!nav) return;
  const byTab = new Map();
  nav.querySelectorAll(".main-tab").forEach((btn) => {
    if (btn.dataset.tab) byTab.set(btn.dataset.tab, btn);
  });
  for (const key of state.tabOrder) {
    const btn = byTab.get(key);
    if (btn) nav.appendChild(btn);
  }
}

function renderTabOrderModal() {
  const list = document.getElementById("tabOrderList");
  if (!list) return;

  list.innerHTML = state.tabOrder
    .map(
      (key, idx) => `
      <div class="tab-order-item" data-order-tab="${escapeHtml(key)}">
        <div class="tab-order-left">
          <span class="tab-drag-handle" data-drag-tab="${escapeHtml(key)}" title="Arrastar">⠿</span>
          <span class="tab-order-pos">${idx + 1}º</span>
          <span class="tab-order-name">${escapeHtml(TAB_LABELS[key] || key)}</span>
        </div>
        <div class="tab-order-controls">
          <button type="button" class="btn-sm" data-move-top="${escapeHtml(key)}" ${idx === 0 ? "disabled" : ""} title="Colocar em 1º">1º</button>
          <button type="button" class="btn-sm" data-move-up="${escapeHtml(key)}" ${idx === 0 ? "disabled" : ""} title="Subir">↑</button>
          <button type="button" class="btn-sm" data-move-down="${escapeHtml(key)}" ${idx === state.tabOrder.length - 1 ? "disabled" : ""} title="Descer">↓</button>
        </div>
      </div>
    `
    )
    .join("");

  list.querySelectorAll("button[data-move-top]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.moveTop;
      const next = [key, ...state.tabOrder.filter((k) => k !== key)];
      saveTabOrder(next);
      renderTabOrderModal();
    });
  });

  list.querySelectorAll("button[data-move-up]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.moveUp;
      const idx = state.tabOrder.indexOf(key);
      if (idx > 0) {
        const next = [...state.tabOrder];
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        saveTabOrder(next);
        renderTabOrderModal();
      }
    });
  });

  list.querySelectorAll("button[data-move-down]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.moveDown;
      const idx = state.tabOrder.indexOf(key);
      if (idx >= 0 && idx < state.tabOrder.length - 1) {
        const next = [...state.tabOrder];
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
        saveTabOrder(next);
        renderTabOrderModal();
      }
    });
  });

  // Arraste por toque (iPhone) e mouse via Pointer Events no handle ⠿
  list.querySelectorAll(".tab-drag-handle").forEach((handle) => {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const draggedKey = handle.dataset.dragTab;
      const itemEl = handle.closest(".tab-order-item");
      if (!draggedKey || !itemEl) return;

      itemEl.classList.add("is-dragging");
      handle.setPointerCapture?.(e.pointerId);

      const onMove = (ev) => {
        const y = ev.clientY;
        const rows = Array.from(list.querySelectorAll(".tab-order-item"));
        for (const row of rows) {
          const targetKey = row.dataset.orderTab;
          if (!targetKey || targetKey === draggedKey) continue;
          const rect = row.getBoundingClientRect();
          if (y >= rect.top && y <= rect.bottom) {
            const placeAfter = y > rect.top + rect.height / 2;
            const next = moveTabInOrder(state.tabOrder, draggedKey, targetKey, placeAfter);
            if (next.join(",") !== state.tabOrder.join(",")) {
              saveTabOrder(next);
              const byKey = new Map(rows.map((r) => [r.dataset.orderTab, r]));
              next.forEach((k, i) => {
                const r = byKey.get(k);
                if (r) {
                  list.appendChild(r);
                  const pos = r.querySelector(".tab-order-pos");
                  if (pos) pos.textContent = `${i + 1}º`;
                }
              });
            }
            break;
          }
        }
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        renderTabOrderModal();
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  });
}

function bindMainTabDragAndDrop() {
  const nav = document.getElementById("mainTabsNav");
  if (!nav) return;
  let draggedTab = null;

  const clearIndicators = () => {
    nav.querySelectorAll(".main-tab").forEach((b) => {
      b.classList.remove("dragging", "drag-over-left", "drag-over-right");
    });
  };

  nav.querySelectorAll(".main-tab").forEach((btn) => {
    btn.addEventListener("dragstart", (e) => {
      draggedTab = btn.dataset.tab || null;
      btn.classList.add("dragging");
      if (e.dataTransfer && draggedTab) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", draggedTab);
      }
    });

    btn.addEventListener("dragover", (e) => {
      if (!draggedTab || btn.dataset.tab === draggedTab) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      const rect = btn.getBoundingClientRect();
      const after = e.clientX > rect.left + rect.width / 2;
      btn.classList.toggle("drag-over-right", after);
      btn.classList.toggle("drag-over-left", !after);
    });

    btn.addEventListener("dragleave", () => {
      btn.classList.remove("drag-over-left", "drag-over-right");
    });

    btn.addEventListener("drop", (e) => {
      e.preventDefault();
      const targetTab = btn.dataset.tab;
      if (!draggedTab || !targetTab || draggedTab === targetTab) {
        clearIndicators();
        return;
      }
      const rect = btn.getBoundingClientRect();
      const after = e.clientX > rect.left + rect.width / 2;
      const next = moveTabInOrder(state.tabOrder, draggedTab, targetTab, after);
      saveTabOrder(next);
      clearIndicators();
      showToast("Ordem das abas atualizada.");
    });

    btn.addEventListener("dragend", () => {
      draggedTab = null;
      clearIndicators();
    });
  });
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".main-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.querySelectorAll(".bottom-nav-btn[data-btab]").forEach((b) => {
    b.classList.toggle("active", b.dataset.btab === tab);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tab}`);
  });
  if (tab === "financeiro" && !state.finance) {
    loadFinance().catch(() => {});
  }
  if (tab === "viabilidade") {
    renderViabilityView();
  }
}

async function loadFinance({ notifyIfOffline = false } = {}) {
  try {
    state.finance = await api.getFinance(state.financeMonth);
    persistLocalState({ syncedWithCloud: true });
    renderFinanceView(state);
    updateOfflineUi();
  } catch (err) {
    if (isNetworkError(err)) {
      state.isOffline = true;
      updateOfflineUi();
      renderFinanceView(state);
      if (notifyIfOffline) showToast("Sem internet: exibindo último relatório salvo no cache.");
      return;
    }
    throw err;
  }
}

async function refreshAfterMutation(scopes = ["meds", "agenda"]) {
  const tasks = [];
  if (scopes.includes("meds")) {
    tasks.push(
      api.getMeds().then((d) => {
        state.meds = d.meds || [];
        state.storageBackend = d.storageBackend || state.storageBackend;
      })
    );
  }
  if (scopes.includes("movements")) {
    const hasFilter = Boolean(
      state.historyFilters.type || state.historyFilters.source || state.historyFilters.q
    );
    tasks.push(
      api.getMovements(state.historyFilters).then((d) => {
        state.movements = d.movements || [];
        if (!hasFilter) {
          state.allCachedMovements = [...state.movements];
        }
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
  state.isOffline = false;
  persistLocalState({ syncedWithCloud: true });
  renderCurrentAndStats();
  updateOfflineUi();
}

function enterOfflineMode() {
  state.isOffline = true;
  if (!state.meds || state.meds.length === 0) {
    const snap = loadOfflineSnapshot();
    if (snap) {
      applySnapshotToState(state, snap);
      state.allCachedMovements = [...state.movements];
    } else {
      state.meds = INITIAL_MEDS.map((m) => ({
        ...m,
        minStockMl: 20,
        lotNumber: "",
        expiresAt: null,
        bottlePriceBrl: 0,
        costPerMl: 0,
        active: true,
      }));
    }
  }
  recomputeLocalAgenda(state);
  renderCurrentAndStats();
  updateOfflineUi();
}

async function syncWithServer({ silent = false, showToastOnClean = false } = {}) {
  if (isSyncing) return;
  if (!navigator.onLine) {
    enterOfflineMode();
    if (!silent) showToast("Sem internet no momento. Dados locais prontos para uso.");
    return;
  }

  isSyncing = true;
  try {
    setSyncStatus("syncing", "Sincronizando...");

    // Verifica sessão antes de enviar fila ou baixar dados
    const auth = await api.authMe();
    state.authRequired = Boolean(auth.authRequired);
    state.authenticated = Boolean(auth.authenticated);
    updateLogoutVisibility();
    if (state.authRequired && !state.authenticated) {
      showPinOverlay(true);
      setSyncStatus("offline", "Aguardando PIN");
      return;
    }

    // 1. Envia fila offline pendente em ordem FIFO
    const flushRes = await flushOfflineQueue(api, {
      onProgress: ({ current, total }) => {
        setSyncStatus("syncing", `Enviando fila (${current}/${total})...`);
      },
    });

    if (flushRes.unauthorized) {
      state.authenticated = false;
      updateLogoutVisibility();
      showPinOverlay(true, "Sessão expirada. Digite o PIN para enviar a fila offline.");
      setSyncStatus("offline", "Bloqueado");
      return;
    }

    if (flushRes.stoppedOffline) {
      enterOfflineMode();
      if (!silent) {
        showToast(
          flushRes.synced > 0
            ? `Enviadas ${flushRes.synced} alteração(ões); ${flushRes.remaining} seguem na fila offline.`
            : "Conexão instável. Alterações seguem seguras na fila local."
        );
      }
      return;
    }

    // 2. Baixa estado completo atualizado da nuvem e salva snapshot
    await refreshAfterMutation([
      "meds",
      "movements",
      "herd",
      "treatments",
      "sanitary",
      "formulas",
      "agenda",
      "finance",
    ]);
    setSyncStatus("synced", "Sincronizado");

    if (flushRes.synced > 0 && flushRes.failed.length > 0) {
      showToast(
        `Sincronizado! ${flushRes.synced} enviada(s); ${flushRes.failed.length} ignorada(s) por conflito.`
      );
    } else if (flushRes.synced > 0) {
      showToast(`Sincronizado! ${flushRes.synced} alteração(ões) offline enviada(s) para a nuvem.`);
    } else if (flushRes.failed.length > 0) {
      showToast(`${flushRes.failed.length} item(ns) antigo(s) da fila ignorado(s) por conflito.`);
    } else if (showToastOnClean) {
      showToast("Dados atualizados com a nuvem.");
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      state.authenticated = false;
      updateLogoutVisibility();
      showPinOverlay(true);
      setSyncStatus("offline", "Bloqueado");
      return;
    }
    enterOfflineMode();
    if (!silent) {
      showToast(
        isNetworkError(err)
          ? "Sem internet. Exibindo último backup salvo no aparelho."
          : err.message || "Erro ao sincronizar."
      );
    }
  } finally {
    isSyncing = false;
    updateOfflineUi();
  }
}

async function loadAll() {
  await syncWithServer({ silent: true });
}

async function boot() {
  initTheme();
  registerServiceWorker();

  // Aplica ordem personalizada das abas salva no aparelho e abre na 1ª aba definida pelo usuário
  state.tabOrder = loadTabOrder();
  applyTabOrderToDom();
  if (state.tabOrder[0]) {
    switchTab(state.tabOrder[0]);
  }

  // Hidratação instantânea com snapshot salvo no aparelho (abre na hora mesmo sem sinal)
  const cachedSnap = loadOfflineSnapshot();
  if (cachedSnap) {
    applySnapshotToState(state, cachedSnap);
    state.allCachedMovements = [...state.movements];
    recomputeLocalAgenda(state);
    renderCurrentAndStats();
    updateOfflineUi();
  }

  if (!navigator.onLine) {
    enterOfflineMode();
    return;
  }

  await syncWithServer({ silent: true });
}

function bindEvents() {
  window.addEventListener("fazenda:unauthorized", () => {
    if (state.authRequired) {
      state.authenticated = false;
      updateLogoutVisibility();
      showPinOverlay(true, "Sessão expirada. Digite o PIN novamente.");
    }
  });

  // Eventos de conectividade & instalação PWA
  window.addEventListener("online", () => {
    syncWithServer({ silent: false });
  });
  window.addEventListener("offline", () => {
    state.isOffline = true;
    updateOfflineUi();
    showToast("Sem internet: modo offline ativo. Alterações serão salvas na fila.");
  });
  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      navigator.onLine &&
      (state.isOffline || loadOfflineQueue().length > 0)
    ) {
      syncWithServer({ silent: true });
    }
  });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById("btnInstallPwa");
    if (btn) btn.style.display = "";
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    const btn = document.getElementById("btnInstallPwa");
    if (btn) btn.style.display = "none";
    showToast("App instalado na tela inicial!");
  });
  document.getElementById("btnInstallPwa")?.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => {});
    deferredInstallPrompt = null;
    const btn = document.getElementById("btnInstallPwa");
    if (btn) btn.style.display = "none";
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
      await syncWithServer({ silent: false });
    } catch (err) {
      if (errEl) errEl.textContent = err.message || "PIN incorreto.";
    }
  });

  document.getElementById("btnLogout")?.addEventListener("click", async () => {
    if (loadOfflineQueue().length > 0) {
      if (!confirm("Há alterações offline na fila ainda não enviadas. Deseja sair mesmo assim?")) return;
    }
    await api.logout().catch(() => {});
    clearOfflineSnapshot();
    state.authenticated = false;
    updateLogoutVisibility();
    showPinOverlay(true);
  });

  // Header & Offline banner
  document.getElementById("btnSyncNow")?.addEventListener("click", () =>
    syncWithServer({ silent: false, showToastOnClean: true })
  );
  document.getElementById("btnRetrySync")?.addEventListener("click", () =>
    syncWithServer({ silent: false, showToastOnClean: true })
  );
  document.getElementById("btnThemeToggle")?.addEventListener("click", toggleTheme);
  document.getElementById("btnViewOfflineQueue")?.addEventListener("click", () => {
    renderOfflineQueueModal();
    openModal("offlineQueueModal");
  });
  document.getElementById("btnClearOfflineQueue")?.addEventListener("click", () => {
    if (!confirm("Descartar todas as alterações offline pendentes?")) return;
    clearOfflineQueue();
    renderOfflineQueueModal();
    updateOfflineUi();
    showToast("Fila offline limpa.");
  });
  document.getElementById("btnFlushQueueNow")?.addEventListener("click", () => {
    closeModal("offlineQueueModal");
    syncWithServer({ silent: false, showToastOnClean: true });
  });

  // Controladores IA (Scanner de Foto + Ligação de Voz ao vivo)
  const visionCtrl = createVisionScannerController({ state, showToast, refreshAfterMutation });
  visionCtrl.bind();
  const voiceCtrl = createVoiceCallController({ refreshAfterMutation, showToast });
  voiceCtrl.bind();

  document.getElementById("btnVisionScanner")?.addEventListener("click", () => {
    visionCtrl.open("shelf");
    openModal("aiVisionModal");
  });
  document.getElementById("btnVoiceCall")?.addEventListener("click", () => {
    openModal("voiceCallModal");
  });

  document.getElementById("btnNewMed")?.addEventListener("click", () => actions.openEditMedModal());
  document.getElementById("btnQuickApply")?.addEventListener("click", () => actions.openApplyModal());

  // Bottom Nav Mobile + Sheet "Mais"
  const moreSheet = document.getElementById("mobileMoreSheet");
  const closeMoreSheet = () => moreSheet?.classList.remove("open");
  document.querySelectorAll(".bottom-nav-btn[data-btab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMoreSheet();
      switchTab(btn.dataset.btab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  document.getElementById("btnMobileMore")?.addEventListener("click", () => {
    moreSheet?.classList.add("open");
  });
  document.getElementById("btnCloseMoreSheet")?.addEventListener("click", closeMoreSheet);
  moreSheet?.addEventListener("click", (e) => {
    if (e.target === moreSheet) closeMoreSheet();
  });
  document.querySelectorAll("[data-more-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMoreSheet();
      switchTab(btn.dataset.moreTab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  document.querySelectorAll("[data-more-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMoreSheet();
      const act = btn.dataset.moreAct;
      if (act === "voice") openModal("voiceCallModal");
      else if (act === "vision") {
        visionCtrl.open("shelf");
        openModal("aiVisionModal");
      } else if (act === "order-tabs") {
        renderTabOrderModal();
        openModal("tabOrderModal");
      } else if (act === "theme") toggleTheme();
    });
  });

  // Main tabs + reordenação livre (arraste no PC e modal tátil no iPhone/PC)
  document.querySelectorAll(".main-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  bindMainTabDragAndDrop();
  document.getElementById("btnOrderTabs")?.addEventListener("click", () => {
    renderTabOrderModal();
    openModal("tabOrderModal");
  });
  document.getElementById("btnResetTabOrder")?.addEventListener("click", () => {
    saveTabOrder(DEFAULT_TAB_ORDER);
    renderTabOrderModal();
    showToast("Ordem padrão das abas restaurada.");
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
  document.getElementById("medSortSelect")?.addEventListener("change", (e) => {
    state.medSort = e.target.value || "default";
    renderMedicationsView(state, actions);
  });

  // Filtros Histórico
  const reloadHistory = async () => {
    state.historyFilters = {
      type: document.getElementById("histTypeFilter")?.value || "",
      source: document.getElementById("histSourceFilter")?.value || "",
      q: document.getElementById("histSearch")?.value || "",
    };
    if (!navigator.onLine || state.isOffline) {
      state.movements = filterMovementsLocally(state.allCachedMovements, state.historyFilters);
      renderHistoryView(state, actions);
      return;
    }
    try {
      await refreshAfterMutation(["movements"]);
    } catch (err) {
      if (isNetworkError(err)) {
        state.isOffline = true;
        state.movements = filterMovementsLocally(state.allCachedMovements, state.historyFilters);
        renderHistoryView(state, actions);
        updateOfflineUi();
        return;
      }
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
  document.getElementById("btnToggleEmbarque")?.addEventListener("click", () => {
    state.embarqueMode = !state.embarqueMode;
    if (!state.embarqueMode) state.embarqueSelectedIds.clear();
    renderHerdView(state, actions);
  });
  document.getElementById("herdSearch")?.addEventListener("input", (e) => {
    state.herdSearch = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdAgeFilter")?.addEventListener("change", (e) => {
    state.herdAgeFilter = e.target.value;
    const customBox = document.getElementById("herdAgeCustom");
    if (customBox) customBox.style.display = state.herdAgeFilter === "custom" ? "flex" : "none";
    renderHerdView(state, actions);
  });
  document.getElementById("herdAgeMin")?.addEventListener("input", (e) => {
    state.herdAgeMin = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdAgeMax")?.addEventListener("input", (e) => {
    state.herdAgeMax = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdLotFilter")?.addEventListener("change", (e) => {
    state.herdLotFilter = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdPaddockFilter")?.addEventListener("change", (e) => {
    state.herdPaddockFilter = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdSexFilter")?.addEventListener("change", (e) => {
    state.herdSexFilter = e.target.value;
    renderHerdView(state, actions);
  });
  document.getElementById("herdSortSelect")?.addEventListener("change", (e) => {
    state.herdSort = e.target.value || "default";
    renderHerdView(state, actions);
  });

  // Sanitário
  document.getElementById("btnNewSanitary")?.addEventListener("click", () => actions.openSanitaryModal());

  // Financeiro
  document.getElementById("financeMonth")?.addEventListener("change", async (e) => {
    state.financeMonth = e.target.value || todayIso().slice(0, 7);
    await loadFinance({ notifyIfOffline: true });
  });
  document.getElementById("btnExportCsv")?.addEventListener("click", () => {
    if (!navigator.onLine || state.isOffline) {
      showToast("Sem internet: a exportação CSV exige conexão com a nuvem.");
      return;
    }
    window.location.href = api.getFinanceCsvUrl(state.financeMonth);
  });
  document.getElementById("btnPrintReport")?.addEventListener("click", () => window.print());

  // Bulas & Fórmulas (peso e animal sincronizados entre ambas as abas)
  const handleCalcTargetChange = (targetVal) => {
    state.calcTarget = targetVal;
    if (state.calcTarget.startsWith("ani:")) {
      const ani = state.animals.find((a) => a.id === state.calcTarget.slice(4));
      if (ani?.lastWeightKg > 0) {
        state.calcWeightVal = ani.lastWeightKg;
      }
    } else if (state.calcTarget.startsWith("lot:")) {
      const lot = state.lots.find((l) => l.id === state.calcTarget.slice(4));
      if (lot?.avgWeightKg > 0) {
        state.calcWeightVal = lot.avgWeightKg;
      }
    }
    const cw = document.getElementById("calcWeight");
    const fw = document.getElementById("formulaWeight");
    if (cw) cw.value = state.calcWeightVal > 0 ? String(state.calcWeightVal) : "";
    if (fw) fw.value = state.calcWeightVal > 0 ? String(state.calcWeightVal) : "";
    renderBulasView(state);
    renderFormulasView(state, actions);
  };

  const handleCalcWeightInput = (rawVal) => {
    state.calcWeightVal = parseNum(rawVal, 0);
    renderBulasView(state);
    renderFormulasView(state, actions);
  };

  document.getElementById("calcAnimalSelect")?.addEventListener("change", (e) => {
    handleCalcTargetChange(e.target.value);
  });
  document.getElementById("calcWeight")?.addEventListener("input", (e) => {
    handleCalcWeightInput(e.target.value);
  });
  document.getElementById("formulaAnimalSelect")?.addEventListener("change", (e) => {
    handleCalcTargetChange(e.target.value);
  });
  document.getElementById("formulaWeight")?.addEventListener("input", (e) => {
    handleCalcWeightInput(e.target.value);
  });
  document.querySelectorAll("[data-formula-weight]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.calcWeightVal = Number(btn.dataset.formulaWeight) || 0;
      const cw = document.getElementById("calcWeight");
      const fw = document.getElementById("formulaWeight");
      if (cw) cw.value = String(state.calcWeightVal);
      if (fw) fw.value = String(state.calcWeightVal);
      renderBulasView(state);
      renderFormulasView(state, actions);
    });
  });
  document.getElementById("btnClearFormulaWeight")?.addEventListener("click", () => {
    state.calcTarget = "";
    state.calcWeightVal = 0;
    const cw = document.getElementById("calcWeight");
    const fw = document.getElementById("formulaWeight");
    if (cw) cw.value = "";
    if (fw) fw.value = "";
    renderBulasView(state);
    renderFormulasView(state, actions);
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

    const payload = { name, disease, note, items };
    const saveOffline = () => {
      const localId = id || makeLocalId("cf");
      closeModal("customFormulaModal");
      queueOfflineMutation(
        id ? "updateFormula" : "createFormula",
        `Fórmula: ${name}`,
        id ? { id, payload } : { localId, payload },
        () => {
          if (id) {
            const idx = state.customFormulas.findIndex((f) => f.id === id);
            if (idx >= 0) state.customFormulas[idx] = { ...state.customFormulas[idx], ...payload };
          } else {
            state.customFormulas.unshift({ id: localId, ...payload, createdAt: new Date().toISOString() });
          }
        },
        `Fórmula "${name}" salva offline! Será sincronizada depois.`
      );
      if (andApply) {
        actions.openApplyModal(
          items.map((i) => ({ medicationId: i.medicationId, doseMl: i.doseMl })),
          { disease: disease || name, note }
        );
      }
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      setSyncStatus("syncing", "Salvando fórmula...");
      if (id) await api.updateFormula(id, payload);
      else await api.createFormula(payload);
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
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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
    const saveOffline = () => {
      const localId = id || makeLocalId("med");
      const costPerMl =
        payload.bottlePriceBrl > 0 && payload.capacity > 0
          ? Math.round((payload.bottlePriceBrl / payload.capacity) * 10000) / 10000
          : 0;
      closeModal("medModal");
      queueOfflineMutation(
        id ? "updateMed" : "createMed",
        `Medicação: ${payload.name}`,
        id ? { id, payload } : { localId, payload },
        () => {
          if (id) {
            const idx = state.meds.findIndex((m) => m.id === id);
            if (idx >= 0) state.meds[idx] = { ...state.meds[idx], ...payload, costPerMl };
          } else {
            state.meds.push({ id: localId, ...payload, costPerMl, active: true, bulaKey: "" });
          }
        },
        id ? "Medicação atualizada offline!" : "Medicação cadastrada offline!"
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      if (id) await api.updateMed(id, payload);
      else await api.createMed(payload);
      closeModal("medModal");
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      showToast(id ? "Medicação atualizada." : "Medicação cadastrada.");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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

    const saveOffline = () => {
      const animal = payload.animalId ? state.animals.find((a) => a.id === payload.animalId) : null;
      const lot = payload.lotId ? state.lots.find((l) => l.id === payload.lotId) : null;
      const paddock = payload.paddockId ? state.paddocks.find((p) => p.id === payload.paddockId) : null;
      const animalLabel = animal ? `Brinco ${animal.tagCode}${animal.name ? ` (${animal.name})` : ""}` : "";
      closeModal("applyModal");
      queueOfflineMutation(
        "applyMeds",
        `Aplicação: ${payload.disease}`,
        payload,
        () => {
          for (const it of items) {
            const med = state.meds.find((m) => m.id === it.medicationId);
            if (!med) continue;
            med.current = Math.max(0, Math.round((med.current - it.doseMl) * 100) / 100);
            prependLocalMovement({
              id: makeLocalId("mov"),
              occurredAt: new Date().toISOString(),
              type: "OUT",
              medicationId: med.id,
              medicationName: med.name,
              deltaMl: -it.doseMl,
              balanceAfterMl: med.current,
              totalCostBrl: Math.round(it.doseMl * (med.costPerMl || 0) * 100) / 100,
              diseaseReason: payload.disease,
              note: payload.note,
              animalLabel,
              lotName: lot?.name || "",
              paddockName: paddock?.name || "",
              source: "web",
              pendingSync: true,
            });
          }
        },
        "Aplicação salva offline! Será enviada automaticamente quando a internet voltar."
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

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
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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

    const saveOffline = () => {
      const med = state.meds.find((m) => m.id === payload.medicationId);
      closeModal("restockModal");
      queueOfflineMutation(
        "restockMed",
        `Reposição: ${med?.name || "Medicação"} (+${payload.addMl} ml)`,
        payload,
        () => {
          if (!med) return;
          med.current = Math.max(0, Math.round((med.current + payload.addMl) * 100) / 100);
          med.capacity = autoScaleCapacity(med.current, med.capacity);
          if (payload.lotNumber) med.lotNumber = payload.lotNumber;
          if (payload.expiresAt) med.expiresAt = payload.expiresAt;
          if (payload.bottlePriceBrl && payload.bottleVolumeMl) {
            med.bottlePriceBrl = payload.bottlePriceBrl;
            med.costPerMl = Math.round((payload.bottlePriceBrl / payload.bottleVolumeMl) * 10000) / 10000;
          }
          prependLocalMovement({
            id: makeLocalId("mov"),
            occurredAt: new Date().toISOString(),
            type: "IN",
            medicationId: med.id,
            medicationName: med.name,
            deltaMl: payload.addMl,
            balanceAfterMl: med.current,
            totalCostBrl: payload.bottlePriceBrl || 0,
            diseaseReason: "Reposição de estoque",
            note: payload.note,
            source: "web",
            pendingSync: true,
          });
        },
        `Reposição (+${formatMl(payload.addMl)}) salva offline! Será sincronizada depois.`
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      const res = await api.restockMed(payload);
      closeModal("restockModal");
      await refreshAfterMutation(["meds", "movements", "agenda", "finance"]);
      showToast(
        `Reposição registrada (+${formatMl(payload.addMl)}).`,
        res.movement ? { onUndo: () => actions.undoMovement(res.movement.id) } : null
      );
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao repor estoque.");
    }
  });

  // Modal Animal
  document.getElementById("animalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const id = document.getElementById("animalId").value;
    const rawAge = document.getElementById("animalAgeValue").value.trim();
    let birthDate = null;
    if (rawAge !== "") {
      const ageVal = Math.max(0, Math.round(parseNum(rawAge, 0)));
      const unit = document.getElementById("animalAgeUnit").value;
      const ageMonths = unit === "years" ? ageVal * 12 : ageVal;
      if (
        id &&
        form.dataset.initialAgeMonths !== "" &&
        Number(form.dataset.initialAgeMonths) === ageMonths &&
        form.dataset.initialBirthDate
      ) {
        birthDate = form.dataset.initialBirthDate;
      } else {
        birthDate = birthDateFromAgeMonths(ageMonths);
      }
    }
    const payload = {
      tagCode: document.getElementById("animalTag").value.trim(),
      name: document.getElementById("animalName").value.trim(),
      category: document.getElementById("animalCategory").value,
      sex: document.getElementById("animalSex").value,
      lastWeightKg: parseNum(document.getElementById("animalWeight").value, 0),
      birthDate,
      lotId: document.getElementById("animalLot").value || null,
      paddockId: document.getElementById("animalPaddock").value || null,
      isPregnant: document.getElementById("animalPregnant").checked,
      note: document.getElementById("animalNote").value.trim(),
    };

    const saveOffline = () => {
      const localId = id || makeLocalId("ani");
      closeModal("animalModal");
      queueOfflineMutation(
        id ? "updateAnimal" : "createAnimal",
        `Animal brinco ${payload.tagCode}`,
        id ? { id, payload } : { localId, payload },
        () => {
          if (id) {
            const idx = state.animals.findIndex((a) => a.id === id);
            if (idx >= 0) state.animals[idx] = { ...state.animals[idx], ...payload };
          } else {
            state.animals.unshift({ id: localId, ...payload, active: true, createdAt: new Date().toISOString() });
          }
        },
        id ? "Animal atualizado offline!" : "Animal cadastrado offline!"
      );
    };

    if (!navigator.onLine) {
      saveOffline();
      return;
    }

    try {
      if (id) await api.updateAnimal(id, payload);
      else await api.createAnimal(payload);
      closeModal("animalModal");
      await refreshAfterMutation(["herd", "agenda"]);
      showToast(id ? "Animal atualizado." : "Animal cadastrado.");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao salvar animal.");
    }
  });

  // Modal Lote
  document.getElementById("lotForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("lotName").value.trim(),
      category: document.getElementById("lotCategory").value.trim(),
      paddockId: document.getElementById("lotPaddock").value || null,
      headCount: parseNum(document.getElementById("lotHeads").value, 0),
      avgWeightKg: parseNum(document.getElementById("lotAvgWeight").value, 0),
      note: document.getElementById("lotNote").value.trim(),
    };
    const saveOffline = () => {
      const localId = makeLocalId("lot");
      closeModal("lotModal");
      queueOfflineMutation(
        "createLot",
        `Lote: ${payload.name}`,
        { localId, payload },
        () => {
          state.lots.push({ id: localId, ...payload, createdAt: new Date().toISOString() });
        },
        "Lote cadastrado offline!"
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      await api.createLot(payload);
      closeModal("lotModal");
      await refreshAfterMutation(["herd"]);
      showToast("Lote cadastrado.");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao salvar lote.");
    }
  });

  // Modal Piquete
  document.getElementById("paddockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("paddockName").value.trim(),
      areaHa: parseNum(document.getElementById("paddockArea").value, 0),
      capacityHeads: parseNum(document.getElementById("paddockCap").value, 0),
      forageType: document.getElementById("paddockForage").value.trim(),
      note: document.getElementById("paddockNote").value.trim(),
    };
    const saveOffline = () => {
      const localId = makeLocalId("pad");
      closeModal("paddockModal");
      queueOfflineMutation(
        "createPaddock",
        `Piquete: ${payload.name}`,
        { localId, payload },
        () => {
          state.paddocks.push({ id: localId, ...payload, createdAt: new Date().toISOString() });
        },
        "Piquete cadastrado offline!"
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      await api.createPaddock(payload);
      closeModal("paddockModal");
      await refreshAfterMutation(["herd"]);
      showToast("Piquete cadastrado.");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao salvar piquete.");
    }
  });

  // Modal Pesagem
  document.getElementById("weighForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      animalId: document.getElementById("weighAnimal").value || null,
      lotId: document.getElementById("weighLot").value || null,
      weightKg: parseNum(document.getElementById("weighKg").value, 0),
      weighedAt: document.getElementById("weighDate").value || undefined,
      note: document.getElementById("weighNote").value.trim(),
      source: "web",
    };
    const saveOffline = () => {
      closeModal("weighModal");
      queueOfflineMutation(
        "recordWeighing",
        `Pesagem: ${payload.weightKg} kg`,
        payload,
        () => {
          if (payload.animalId) {
            const ani = state.animals.find((a) => a.id === payload.animalId);
            if (ani) ani.lastWeightKg = payload.weightKg;
          } else if (payload.lotId) {
            const lot = state.lots.find((l) => l.id === payload.lotId);
            if (lot) lot.avgWeightKg = payload.weightKg;
          }
          state.weighings.unshift({
            id: makeLocalId("wgh"),
            ...payload,
            weighedAt: payload.weighedAt || todayIso(),
            gmdKgDay: null,
          });
        },
        "Pesagem salva offline! Será sincronizada quando a internet voltar."
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      const res = await api.recordWeighing(payload);
      closeModal("weighModal");
      await refreshAfterMutation(["herd"]);
      const gmd = res.weighing?.gmdKgDay;
      showToast(
        gmd !== null && gmd !== undefined
          ? `Pesagem salva! GMD: ${String(gmd).replace(".", ",")} kg/dia`
          : "Pesagem registrada!"
      );
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao registrar pesagem.");
    }
  });

  // Modal Mover Piquete
  document.getElementById("movePaddockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      lotId: document.getElementById("moveLot").value || null,
      toPaddockId: document.getElementById("moveToPaddock").value || null,
      note: document.getElementById("moveNote").value.trim(),
      source: "web",
    };
    const saveOffline = () => {
      closeModal("movePaddockModal");
      queueOfflineMutation(
        "movePaddock",
        "Troca de piquete",
        payload,
        () => {
          const lot = payload.lotId ? state.lots.find((l) => l.id === payload.lotId) : null;
          const prevPadId = lot?.paddockId || null;
          if (lot) {
            lot.paddockId = payload.toPaddockId;
            for (const a of state.animals) {
              if (a.lotId === lot.id) a.paddockId = payload.toPaddockId;
            }
          }
          state.paddockHistory.unshift({
            id: makeLocalId("pmv"),
            lotId: payload.lotId,
            fromPaddockId: prevPadId,
            toPaddockId: payload.toPaddockId,
            movedAt: new Date().toISOString(),
            note: payload.note,
            source: "web",
          });
        },
        "Troca de piquete salva offline! Será sincronizada depois."
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      await api.movePaddock(payload);
      closeModal("movePaddockModal");
      await refreshAfterMutation(["herd"]);
      showToast("Lote movimentado para novo piquete!");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
      showToast(err.message || "Erro ao mover lote.");
    }
  });

  // Modal Evento Sanitário
  document.getElementById("sanitaryForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("sanitaryTitle").value.trim(),
      eventType: document.getElementById("sanitaryType").value,
      lotId: document.getElementById("sanitaryLot").value || null,
      dueDate: document.getElementById("sanitaryDueDate").value,
      recurrenceDays: parseNum(document.getElementById("sanitaryRecurrence").value, 0),
      costBrl: parseNum(document.getElementById("sanitaryCost").value, 0),
      note: document.getElementById("sanitaryNote").value.trim(),
    };
    const saveOffline = () => {
      const localId = makeLocalId("san");
      const lot = payload.lotId ? state.lots.find((l) => l.id === payload.lotId) : null;
      closeModal("sanitaryModal");
      queueOfflineMutation(
        "createSanitary",
        `Sanitário: ${payload.title}`,
        { localId, payload },
        () => {
          state.sanitaryEvents.unshift({
            id: localId,
            ...payload,
            lotName: lot?.name || "",
            status: payload.dueDate < todayIso() ? "overdue" : "pending",
          });
        },
        "Evento sanitário agendado offline!"
      );
    };
    if (!navigator.onLine) {
      saveOffline();
      return;
    }
    try {
      await api.createSanitary(payload);
      closeModal("sanitaryModal");
      await refreshAfterMutation(["sanitary", "agenda"]);
      showToast("Evento sanitário agendado.");
    } catch (err) {
      if (isNetworkError(err)) {
        saveOffline();
        return;
      }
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
