export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent("fazenda:unauthorized"));
  }

  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const data = await res.json();
    if (!res.ok) throw new ApiError(data?.error || `HTTP ${res.status}`, res.status);
    return data;
  }

  const text = await res.text();
  if (!res.ok) throw new ApiError(text || `HTTP ${res.status}`, res.status);
  return text;
}

export const api = {
  authMe: () => request("/api/auth/me"),
  login: (pin) => request("/api/auth/login", { method: "POST", body: JSON.stringify({ pin }) }),
  logout: () => request("/api/auth/logout", { method: "POST" }),

  getMeds: () => request("/api/meds"),
  putMedsBulk: (meds) => request("/api/meds", { method: "PUT", body: JSON.stringify({ meds }) }),
  createMed: (data) => request("/api/meds", { method: "POST", body: JSON.stringify(data) }),
  updateMed: (id, data) => request(`/api/meds/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteMed: (id) => request(`/api/meds/${id}`, { method: "DELETE" }),
  applyMeds: (data) => request("/api/meds/apply", { method: "POST", body: JSON.stringify(data) }),
  restockMed: (data) => request("/api/meds/restock", { method: "POST", body: JSON.stringify(data) }),

  getMovements: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/api/movements${qs ? `?${qs}` : ""}`);
  },
  undoMovement: (id) => request(`/api/movements/${id}/undo`, { method: "POST" }),

  getHerd: () => request("/api/animals"),
  createAnimal: (data) => request("/api/animals", { method: "POST", body: JSON.stringify(data) }),
  updateAnimal: (id, data) => request(`/api/animals/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteAnimal: (id) => request(`/api/animals/${id}`, { method: "DELETE" }),

  createLot: (data) => request("/api/lots", { method: "POST", body: JSON.stringify(data) }),
  updateLot: (id, data) => request(`/api/lots/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteLot: (id) => request(`/api/lots/${id}`, { method: "DELETE" }),

  createPaddock: (data) => request("/api/paddocks", { method: "POST", body: JSON.stringify(data) }),
  deletePaddock: (id) => request(`/api/paddocks/${id}`, { method: "DELETE" }),
  movePaddock: (data) => request("/api/paddocks/move", { method: "POST", body: JSON.stringify(data) }),

  recordWeighing: (data) => request("/api/weighings", { method: "POST", body: JSON.stringify(data) }),

  getTreatments: () => request("/api/treatments"),
  updateTreatment: (id, data) => request(`/api/treatments/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  completeDose: (doseId) => request(`/api/treatments/doses/${doseId}/complete`, { method: "POST" }),

  getSanitary: () => request("/api/sanitary"),
  createSanitary: (data) => request("/api/sanitary", { method: "POST", body: JSON.stringify(data) }),
  updateSanitary: (id, data) => request(`/api/sanitary/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteSanitary: (id) => request(`/api/sanitary/${id}`, { method: "DELETE" }),

  getFormulas: () => request("/api/formulas"),
  createFormula: (data) => request("/api/formulas", { method: "POST", body: JSON.stringify(data) }),
  updateFormula: (id, data) => request(`/api/formulas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteFormula: (id) => request(`/api/formulas/${id}`, { method: "DELETE" }),

  getAgenda: (days = 7) => request(`/api/agenda?days=${days}`),
  getFinance: (month = "") => request(`/api/reports/finance${month ? `?month=${month}` : ""}`),
  getFinanceCsvUrl: (month = "") => `/api/reports/finance?format=csv${month ? `&month=${month}` : ""}`,
  calcDose: (med, weight = 0, animalTag = "") => {
    const qs = new URLSearchParams({ med: String(med || "") });
    if (weight > 0) qs.set("weight", String(weight));
    if (animalTag) qs.set("animalTag", String(animalTag));
    return request(`/api/clinical/dose?${qs.toString()}`);
  },

  analyzeImage: (data) => request("/api/ai/analyze-image", { method: "POST", body: JSON.stringify(data) }),
  getVoiceToken: () => request("/api/ai/voice-token", { method: "POST" }),
  voiceTurn: (data) => request("/api/ai/voice-turn", { method: "POST", body: JSON.stringify(data) }),
};
