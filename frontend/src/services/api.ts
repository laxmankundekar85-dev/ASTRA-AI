function resolveApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "/api/v1";
  return raw.endsWith("/api/v1") ? raw : `${raw}/api/v1`;
}

const API_BASE = resolveApiBase();

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("astra_token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const resp = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(err.detail || "API request failed");
  }
  return resp.json() as Promise<T>;
}

export const astraApi = {
  getDashboard: () => request("/overview/dashboard"),
  getCrossModule: () => request<{ correlations: Array<Record<string, unknown>> }>("/overview/cross-module"),
  getAiAnalytics: () => request<{ models: Array<Record<string, unknown>> }>("/overview/ai-analytics"),
  getDataSources: () => request<{ providers: Array<Record<string, unknown>> }>("/overview/data-sources"),

  login: (email: string, password: string) =>
    request<{ access_token: string; user: { email: string; full_name: string; role: string } }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  // Module 1: Atmosphere
  getAtmosphereObservations: () => request("/modules/atmosphere/observations"),
  getLiveAtmosphere: (latitude: number, longitude: number, city: string) =>
    request(`/modules/atmosphere/live?latitude=${latitude}&longitude=${longitude}&city=${encodeURIComponent(city)}`),
  predictAtmosphere: (payload: Record<string, unknown>) =>
    request("/modules/atmosphere/predict", { method: "POST", body: JSON.stringify(payload) }),

  // Module 2: Disaster
  getDisasterEvents: (live = false) => request(`/modules/disaster/events?live=${live}`),
  analyzeDisaster: (payload: Record<string, unknown>) =>
    request("/modules/disaster/analyze", { method: "POST", body: JSON.stringify(payload) }),

  // Module 3: Agriculture
  getAgricultureZones: () => request("/modules/agriculture/zones"),
  analyzeAgriculture: (payload: Record<string, unknown>) =>
    request("/modules/agriculture/analyze", { method: "POST", body: JSON.stringify(payload) }),

  // Module 4: Solar & Energy
  getSolarPlants: () => request("/modules/energy/plants"),
  forecastSolar: (payload: Record<string, unknown>) =>
    request("/modules/energy/forecast-optimize", { method: "POST", body: JSON.stringify(payload) }),

  // Module 5: Space
  getSpaceCatalog: () => request("/modules/space/catalog"),
  getLiveSpace: () => request("/modules/space/live"),
  analyzeSpace: (payload: Record<string, unknown>) =>
    request("/modules/space/analyze", { method: "POST", body: JSON.stringify(payload) }),

  // Operations, History, Alerts & Settings
  pingProvider: (code: string) => request(`/overview/providers/${code}/ping`, { method: "POST" }),
  getAllAlerts: () => request<{ alerts: Array<Record<string, unknown>> }>("/overview/alerts"),
  getSystemSnapshot: () => request("/overview/snapshot"),
  getHistory: (module = "all") => request<{ predictions: Array<Record<string, unknown>> }>(`/overview/history?module=${module}`),
  acknowledgeAlert: (id: number) => request(`/overview/alerts/${id}/acknowledge`, { method: "POST" }),
  createAlert: (payload: Record<string, unknown>) =>
    request("/overview/alerts/create", { method: "POST", body: JSON.stringify(payload) }),
  getSettingsStatus: () => request("/overview/settings-status"),

  // V2 Orbital, Digital Twin, Lunar, Ocean, Space Weather, Sat Health & Autonomous Commander
  getOrbitalCatalog: () => request("/v2/orbital/catalog"),
  screenConjunction: (payload: Record<string, unknown>) =>
    request("/v2/orbital/conjunction-screen", { method: "POST", body: JSON.stringify(payload) }),
  createMissionPlan: (payload: Record<string, unknown>) =>
    request("/v2/orbital/mission-plan", { method: "POST", body: JSON.stringify(payload) }),
  simulateDigitalTwin: (payload: Record<string, unknown>) =>
    request("/v2/digital-twin/simulate", { method: "POST", body: JSON.stringify(payload) }),
  getLunarRegions: () => request("/v2/lunar/regions"),
  analyzeLunarRegion: (regionId: string) =>
    request(`/v2/lunar/analyze?region_id=${encodeURIComponent(regionId)}`, { method: "POST" }),
  getOceanIntelligence: (basinId?: string) =>
    request(`/v2/ocean/intelligence${basinId ? `?basin_id=${encodeURIComponent(basinId)}` : ""}`),
  getSpaceWeatherLive: () => request("/v2/space-weather/live"),
  analyzeSatelliteHealth: (payload: Record<string, unknown>) =>
    request("/v2/satellite-health/analyze", { method: "POST", body: JSON.stringify(payload) }),
  getCascadeGraph: (trigger: string) =>
    request(`/v2/cascade/graph?trigger=${encodeURIComponent(trigger)}`),
  executeCommander: (command: string) =>
    request("/v2/commander/execute", { method: "POST", body: JSON.stringify({ command }) }),

  exportReportPdf: async (payload: Record<string, unknown>) => {
    const resp = await fetch(`${API_BASE}/reports/export-pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) throw new Error("Failed to export PDF");
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "astra_ai_report.pdf";
    a.click();
    URL.revokeObjectURL(url);
  },
};
