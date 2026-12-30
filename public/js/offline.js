import { autoScaleCapacity, daysUntil, getStatus, todayIso } from "./utils.js";

export const SNAPSHOT_KEY = "fazenda_offline_snapshot_v1";
export const QUEUE_KEY = "fazenda_offline_queue_v1";
export const LEGACY_MEDS_KEY = "fazenda_meds_cache_v2";

function getDefaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function makeLocalId(prefix = "item") {
  return `local_${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isLocalId(id) {
  return typeof id === "string" && id.startsWith("local_");
}

export function isNetworkError(err, nav = globalThis.navigator) {
  if (!err) return Boolean(nav && nav.onLine === false);
  if (typeof err.status === "number" && err.status > 0) return false;
  if (nav && nav.onLine === false) return true;
  const name = String(err.name || "");
  const msg = String(err.message || "").toLowerCase();
  return (
    name === "TypeError" ||
    name === "AbortError" ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("network request failed") ||
    msg.includes("the internet connection appears to be offline") ||
    msg.includes("offline")
  );
}

export function saveOfflineSnapshot(state, storage = getDefaultStorage(), { preserveSavedAt = false } = {}) {
  if (!storage) return null;
  const savedAt = preserveSavedAt ? state.lastSyncedAt || null : new Date().toISOString();
  const snapshot = {
    version: 1,
    savedAt,
    storageBackend: state.storageBackend || "blobs",
    financeMonth: state.financeMonth || todayIso().slice(0, 7),
    meds: Array.isArray(state.meds) ? state.meds : [],
    movements: Array.isArray(state.allCachedMovements) && state.allCachedMovements.length
      ? state.allCachedMovements
      : Array.isArray(state.movements)
        ? state.movements
        : [],
    animals: Array.isArray(state.animals) ? state.animals : [],
    lots: Array.isArray(state.lots) ? state.lots : [],
    paddocks: Array.isArray(state.paddocks) ? state.paddocks : [],
    weighings: Array.isArray(state.weighings) ? state.weighings : [],
    paddockHistory: Array.isArray(state.paddockHistory) ? state.paddockHistory : [],
    treatments: Array.isArray(state.treatments) ? state.treatments : [],
    withdrawals: Array.isArray(state.withdrawals) ? state.withdrawals : [],
    sanitaryEvents: Array.isArray(state.sanitaryEvents) ? state.sanitaryEvents : [],
    customFormulas: Array.isArray(state.customFormulas) ? state.customFormulas : [],
    agenda: state.agenda || null,
    finance: state.finance || null,
  };
  try {
    storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    if (snapshot.meds.length > 0) {
      storage.setItem(LEGACY_MEDS_KEY, JSON.stringify(snapshot.meds));
    }
    return savedAt;
  } catch {
    // Fallback em caso de cota cheia: salva apenas medicações
    try {
      storage.setItem(LEGACY_MEDS_KEY, JSON.stringify(snapshot.meds));
    } catch {
      // ignora erro de quota
    }
    return null;
  }
}

export function loadOfflineSnapshot(storage = getDefaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SNAPSHOT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.meds)) {
        return parsed;
      }
    }
  } catch {
    // ignora snapshot corrompido
  }

  // Compatibilidade com cache antigo de medicações
  try {
    const legacyRaw = storage.getItem(LEGACY_MEDS_KEY);
    if (legacyRaw) {
      const meds = JSON.parse(legacyRaw);
      if (Array.isArray(meds) && meds.length > 0) {
        return { version: 0, savedAt: null, meds };
      }
    }
  } catch {
    // ignora
  }
  return null;
}

export function clearOfflineSnapshot(storage = getDefaultStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(SNAPSHOT_KEY);
    storage.removeItem(LEGACY_MEDS_KEY);
  } catch {
    // ignora
  }
}

export function applySnapshotToState(state, snapshot) {
  if (!snapshot || typeof snapshot !== "object") return false;
  if (Array.isArray(snapshot.meds)) state.meds = snapshot.meds;
  if (Array.isArray(snapshot.movements)) state.movements = snapshot.movements;
  if (Array.isArray(snapshot.animals)) state.animals = snapshot.animals;
  if (Array.isArray(snapshot.lots)) state.lots = snapshot.lots;
  if (Array.isArray(snapshot.paddocks)) state.paddocks = snapshot.paddocks;
  if (Array.isArray(snapshot.weighings)) state.weighings = snapshot.weighings;
  if (Array.isArray(snapshot.paddockHistory)) state.paddockHistory = snapshot.paddockHistory;
  if (Array.isArray(snapshot.treatments)) state.treatments = snapshot.treatments;
  if (Array.isArray(snapshot.withdrawals)) state.withdrawals = snapshot.withdrawals;
  if (Array.isArray(snapshot.sanitaryEvents)) state.sanitaryEvents = snapshot.sanitaryEvents;
  if (Array.isArray(snapshot.customFormulas)) state.customFormulas = snapshot.customFormulas;
  if (snapshot.agenda) state.agenda = snapshot.agenda;
  if (snapshot.finance) state.finance = snapshot.finance;
  if (snapshot.storageBackend) state.storageBackend = snapshot.storageBackend;
  if (snapshot.savedAt) state.lastSyncedAt = snapshot.savedAt;
  return true;
}

export function recomputeLocalAgenda(state, now = new Date()) {
  const today = todayIso();
  const nowMs = now.getTime();
  const sevenDaysMs = nowMs + 7 * 86400000;

  let lowStockMeds = 0;
  let expiringSoonMeds = 0;
  for (const m of state.meds || []) {
    if (m.active === false) continue;
    if (getStatus(m.current, m.capacity, m.minStockMl) === "low") lowStockMeds++;
    if (m.expiresAt) {
      const d = daysUntil(m.expiresAt);
      if (d !== null && d <= 30) expiringSoonMeds++;
    }
  }

  let overdueDoses = 0;
  let pendingDosesToday = 0;
  for (const t of state.treatments || []) {
    for (const d of t.doses || []) {
      if (d.status !== "pending" || !d.scheduledFor) continue;
      const ms = new Date(d.scheduledFor).getTime();
      if (Number.isNaN(ms)) continue;
      if (ms < nowMs) overdueDoses++;
      else if (ms <= sevenDaysMs) pendingDosesToday++;
    }
  }

  let overdueSanitary = 0;
  for (const ev of state.sanitaryEvents || []) {
    if (ev.status === "done") continue;
    if (ev.status === "overdue" || (ev.dueDate && String(ev.dueDate).slice(0, 10) < today)) {
      overdueSanitary++;
    }
  }

  const activeWithdrawals = (state.withdrawals || []).filter((w) => {
    const s = w.slaughterWithdrawalUntil && String(w.slaughterWithdrawalUntil).slice(0, 10) >= today;
    const mk = w.milkWithdrawalUntil && String(w.milkWithdrawalUntil).slice(0, 10) >= today;
    return s || mk;
  }).length;

  state.agenda = {
    ...(state.agenda || {}),
    counts: {
      ...(state.agenda?.counts || {}),
      lowStockMeds,
      expiringSoonMeds,
      overdueDoses,
      pendingDosesToday,
      activeWithdrawals,
      overdueSanitary,
    },
  };
  return state.agenda;
}

export function filterMovementsLocally(movements, filters = {}) {
  const list = Array.isArray(movements) ? movements : [];
  const type = String(filters.type || "").trim().toUpperCase();
  const source = String(filters.source || "").trim().toLowerCase();
  const q = String(filters.q || "").trim().toLowerCase();

  return list.filter((m) => {
    if (type) {
      const mType = String(m.type || (m.deltaMl > 0 ? "IN" : "OUT")).toUpperCase();
      if (mType !== type) return false;
    }
    if (source) {
      const mSrc = String(m.source || "web").toLowerCase();
      if (mSrc !== source) return false;
    }
    if (q) {
      const hay = [
        m.medicationName,
        m.diseaseReason,
        m.note,
        m.animalLabel,
        m.lotName,
        m.paddockName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// =========================================================================
// Fila persistente de operações offline
// =========================================================================

export function loadOfflineQueue(storage = getDefaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(QUEUE_KEY, JSON.stringify(Array.isArray(queue) ? queue : []));
    return true;
  } catch {
    return false;
  }
}

export function clearOfflineQueue(storage = getDefaultStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(QUEUE_KEY);
  } catch {
    // ignora
  }
}

export function removeOfflineOpById(opId, storage = getDefaultStorage()) {
  const queue = loadOfflineQueue(storage).filter((item) => item.id !== opId);
  saveOfflineQueue(queue, storage);
  return queue;
}

export function enqueueOfflineOp(op, storage = getDefaultStorage()) {
  const queue = loadOfflineQueue(storage);

  // Agrupa cliques consecutivos de +/- mL no mesmo frasco para economizar requisições
  if (op.kind === "adjustMl" && queue.length > 0) {
    const last = queue[queue.length - 1];
    if (last.kind === "adjustMl" && last.payload?.id === op.payload?.id) {
      const combinedDelta = round2((Number(last.payload.delta) || 0) + (Number(op.payload.delta) || 0));
      if (combinedDelta === 0) {
        queue.pop();
        saveOfflineQueue(queue, storage);
        return queue;
      }
      const medName = op.payload.medName || last.payload.medName || "Medicação";
      last.payload = {
        ...last.payload,
        ...op.payload,
        delta: combinedDelta,
        reason:
          combinedDelta > 0
            ? `Ajuste rápido (+${combinedDelta} ml)`
            : `Aplicação rápida (${combinedDelta} ml)`,
      };
      last.label = `${medName} (${combinedDelta > 0 ? "+" : ""}${combinedDelta} ml)`;
      last.createdAt = new Date().toISOString();
      saveOfflineQueue(queue, storage);
      return queue;
    }
  }

  queue.push({
    id: makeLocalId("op"),
    kind: op.kind,
    label: op.label || op.kind,
    createdAt: new Date().toISOString(),
    payload: op.payload,
  });
  saveOfflineQueue(queue, storage);
  return queue;
}

function resolveMappedId(id, idMap) {
  if (!id || typeof id !== "string") return id;
  return idMap.get(id) || id;
}

function resolvePayloadIds(payload, idMap) {
  if (!payload || typeof payload !== "object") return payload;
  const clone = { ...payload };
  for (const key of ["id", "medicationId", "animalId", "lotId", "paddockId", "toPaddockId"]) {
    if (typeof clone[key] === "string" && idMap.has(clone[key])) {
      clone[key] = idMap.get(clone[key]);
    }
  }
  if (Array.isArray(clone.items)) {
    clone.items = clone.items.map((item) => ({
      ...item,
      medicationId: resolveMappedId(item.medicationId, idMap),
    }));
  }
  return clone;
}

async function replayOneOp(api, op, idMap, liveMedsRef) {
  const raw = op.payload || {};

  switch (op.kind) {
    case "adjustMl": {
      const medId = resolveMappedId(raw.id, idMap);
      if (!liveMedsRef.meds) {
        const res = await api.getMeds();
        liveMedsRef.meds = Array.isArray(res?.meds) ? res.meds : [];
      }
      const serverMed = liveMedsRef.meds.find((m) => m.id === medId);
      const baseCurrent = serverMed ? Number(serverMed.current) || 0 : Number(raw.fallbackCurrent) || 0;
      const baseCapacity = serverMed ? Number(serverMed.capacity) || 100 : Number(raw.fallbackCapacity) || 100;
      const nextCurrent = serverMed
        ? Math.max(0, round2(baseCurrent + (Number(raw.delta) || 0)))
        : Math.max(0, round2(baseCurrent));
      const nextCapacity = autoScaleCapacity(nextCurrent, baseCapacity);

      const updated = await api.updateMed(medId, {
        current: nextCurrent,
        capacity: nextCapacity,
        reason: raw.reason || (raw.delta > 0 ? `Ajuste rápido (+${raw.delta} ml)` : `Aplicação rápida (${raw.delta} ml)`),
      });
      if (serverMed) {
        serverMed.current = updated?.med?.current ?? nextCurrent;
        serverMed.capacity = updated?.med?.capacity ?? nextCapacity;
      }
      return;
    }

    case "applyMeds": {
      const payload = resolvePayloadIds(raw, idMap);
      await api.applyMeds(payload);
      liveMedsRef.meds = null; // força reler saldo real se houver adjustMl depois
      return;
    }

    case "restockMed": {
      const payload = resolvePayloadIds(raw, idMap);
      await api.restockMed(payload);
      liveMedsRef.meds = null;
      return;
    }

    case "recordWeighing": {
      const payload = resolvePayloadIds(raw, idMap);
      await api.recordWeighing(payload);
      return;
    }

    case "movePaddock": {
      const payload = resolvePayloadIds(raw, idMap);
      await api.movePaddock(payload);
      return;
    }

    case "completeDose": {
      await api.completeDose(resolveMappedId(raw.doseId, idMap));
      liveMedsRef.meds = null;
      return;
    }

    case "createMed": {
      const res = await api.createMed(raw.payload);
      if (raw.localId && res?.med?.id) idMap.set(raw.localId, res.med.id);
      liveMedsRef.meds = null;
      return;
    }

    case "updateMed": {
      const medId = resolveMappedId(raw.id, idMap);
      await api.updateMed(medId, raw.payload);
      liveMedsRef.meds = null;
      return;
    }

    case "createAnimal": {
      const payload = resolvePayloadIds(raw.payload, idMap);
      const res = await api.createAnimal(payload);
      if (raw.localId && res?.animal?.id) idMap.set(raw.localId, res.animal.id);
      return;
    }

    case "updateAnimal": {
      const animalId = resolveMappedId(raw.id, idMap);
      const payload = resolvePayloadIds(raw.payload, idMap);
      await api.updateAnimal(animalId, payload);
      return;
    }

    case "createLot": {
      const payload = resolvePayloadIds(raw.payload, idMap);
      const res = await api.createLot(payload);
      if (raw.localId && res?.lot?.id) idMap.set(raw.localId, res.lot.id);
      return;
    }

    case "createPaddock": {
      const res = await api.createPaddock(raw.payload);
      if (raw.localId && res?.paddock?.id) idMap.set(raw.localId, res.paddock.id);
      return;
    }

    case "createSanitary": {
      const payload = resolvePayloadIds(raw.payload, idMap);
      const res = await api.createSanitary(payload);
      if (raw.localId && res?.event?.id) idMap.set(raw.localId, res.event.id);
      return;
    }

    case "completeSanitary": {
      const id = resolveMappedId(raw.id, idMap);
      await api.updateSanitary(id, { status: "done" });
      return;
    }

    case "createFormula": {
      const payload = resolvePayloadIds(raw.payload, idMap);
      const res = await api.createFormula(payload);
      if (raw.localId && res?.formula?.id) idMap.set(raw.localId, res.formula.id);
      return;
    }

    case "updateFormula": {
      const id = resolveMappedId(raw.id, idMap);
      const payload = resolvePayloadIds(raw.payload, idMap);
      await api.updateFormula(id, payload);
      return;
    }

    default:
      throw new Error(`Operação offline desconhecida: ${op.kind}`);
  }
}

function replaceLocalIdsDeep(obj, idMap) {
  if (!obj || typeof obj !== "object" || idMap.size === 0) return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) =>
      typeof item === "string" ? resolveMappedId(item, idMap) : replaceLocalIdsDeep(item, idMap)
    );
  }
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string") out[k] = resolveMappedId(v, idMap);
    else if (v && typeof v === "object") out[k] = replaceLocalIdsDeep(v, idMap);
    else out[k] = v;
  }
  return out;
}

export async function flushOfflineQueue(
  api,
  { storage = getDefaultStorage(), onProgress = null, nav = globalThis.navigator } = {}
) {
  let queue = loadOfflineQueue(storage);
  if (queue.length === 0) {
    return { synced: 0, failed: [], remaining: 0, stoppedOffline: false, unauthorized: false };
  }

  const idMap = new Map();
  const liveMedsRef = { meds: null };
  const failed = [];
  let synced = 0;
  const total = queue.length;

  while (queue.length > 0) {
    const op = queue[0];
    if (typeof onProgress === "function") {
      onProgress({ current: synced + failed.length + 1, total, op });
    }

    try {
      await replayOneOp(api, op, idMap, liveMedsRef);
      queue.shift();
      if (idMap.size > 0 && queue.length > 0) {
        queue = queue.map((pendingOp) => ({
          ...pendingOp,
          payload: replaceLocalIdsDeep(pendingOp.payload, idMap),
        }));
      }
      saveOfflineQueue(queue, storage);
      synced++;
    } catch (err) {
      if (err && err.status === 401) {
        return { synced, failed, remaining: queue.length, stoppedOffline: false, unauthorized: true };
      }
      if (isNetworkError(err, nav)) {
        return { synced, failed, remaining: queue.length, stoppedOffline: true, unauthorized: false };
      }
      if (err && typeof err.status === "number" && err.status >= 500) {
        return { synced, failed, remaining: queue.length, stoppedOffline: true, unauthorized: false };
      }

      // Erro permanente 4xx (ex.: registro removido no servidor): descarta item inválido e segue a fila
      queue.shift();
      saveOfflineQueue(queue, storage);
      failed.push({ op, error: err?.message || "Erro ao sincronizar" });
    }
  }

  return { synced, failed, remaining: 0, stoppedOffline: false, unauthorized: false };
}
