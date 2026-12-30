const baseUrl = (process.env.FARM_API_URL || "").replace(/\/+$/, "");
const token = process.env.API_BOT_TOKEN || "";

async function apiRequest(path, options = {}) {
  if (!baseUrl) {
    throw new Error("FARM_API_URL não configurada no .env do bot.");
  }
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = typeof data === "object" && data?.error ? data.error : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export const farmApi = {
  getMeds: () => apiRequest("/api/meds"),
  getHerd: () => apiRequest("/api/animals"),
  getTreatments: () => apiRequest("/api/treatments"),
  updateTreatment: (id, payload) =>
    apiRequest(`/api/treatments/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) }),
  getAgenda: (days = 7) => apiRequest(`/api/agenda?days=${days}`),
  getWithdrawals: () => apiRequest("/api/withdrawals"),
  getFinance: (month = "") => apiRequest(`/api/reports/finance${month ? `?month=${encodeURIComponent(month)}` : ""}`),
  calcDose: (med, weight, animalTag = "") => {
    const qs = new URLSearchParams({ med: String(med || "") });
    if (weight > 0) qs.set("weight", String(weight));
    if (animalTag) qs.set("animalTag", String(animalTag));
    return apiRequest(`/api/clinical/dose?${qs.toString()}`);
  },
  applyMeds: (payload) =>
    apiRequest("/api/meds/apply", { method: "POST", body: JSON.stringify(payload) }),
  createMed: (payload) =>
    apiRequest("/api/meds", { method: "POST", body: JSON.stringify(payload) }),
  restockMed: (payload) =>
    apiRequest("/api/meds/restock", { method: "POST", body: JSON.stringify(payload) }),
  createAnimal: (payload) =>
    apiRequest("/api/animals", { method: "POST", body: JSON.stringify(payload) }),
  recordWeighing: (payload) =>
    apiRequest("/api/weighings", { method: "POST", body: JSON.stringify(payload) }),
  movePaddock: (payload) =>
    apiRequest("/api/paddocks/move", { method: "POST", body: JSON.stringify(payload) }),
  undoMovement: (movementId) =>
    apiRequest(`/api/movements/${encodeURIComponent(movementId)}/undo`, { method: "POST" }),
};

export async function getCatalogSnapshot() {
  const [medsData, herdData] = await Promise.all([
    farmApi.getMeds().catch(() => ({ meds: [] })),
    farmApi.getHerd().catch(() => ({ animals: [], lots: [], paddocks: [] })),
  ]);

  return {
    meds: (medsData.meds || []).map((m) => ({
      id: m.id,
      name: m.name,
      currentMl: m.current,
      capacityMl: m.capacity,
    })),
    animals: (herdData.animals || []).map((a) => ({
      id: a.id,
      tagCode: a.tagCode,
      name: a.name,
      lastWeightKg: a.lastWeightKg,
      isPregnant: a.isPregnant,
    })),
    lots: (herdData.lots || []).map((l) => ({
      id: l.id,
      name: l.name,
      headCount: l.headCount,
      avgWeightKg: l.avgWeightKg,
    })),
    paddocks: (herdData.paddocks || []).map((p) => ({
      id: p.id,
      name: p.name,
    })),
  };
}
