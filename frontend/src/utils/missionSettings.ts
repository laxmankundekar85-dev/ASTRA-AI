export type BriefingLanguage = "en" | "mr" | "hi";
export type HomePresetId = "mumbai" | "delhi" | "pune" | "bengaluru" | "global" | "custom";
export type MeasurementUnits = "metric" | "maritime";
export type RefreshInterval = "30s" | "60s" | "5m" | "manual";
export type GraphicsQuality = "high" | "balanced" | "eco";

export interface AlertThresholds {
  aqi: number;
  seismicMag: number;
  waveHeightM: number;
  kpIndex: number;
}

export interface MissionSettings {
  language: BriefingLanguage;
  homePreset: HomePresetId;
  homeLat: number;
  homeLon: number;
  units: MeasurementUnits;
  refreshInterval: RefreshInterval;
  graphicsQuality: GraphicsQuality;
  thresholds: AlertThresholds;
  webhookUrl: string;
  nasaApiKeyOverride: string;
  firmsMapKeyOverride: string;
}

export const HOME_PRESETS: Array<{ id: Exclude<HomePresetId, "custom">; label: string; lat: number; lon: number }> = [
  { id: "mumbai", label: "Mumbai", lat: 19.076, lon: 72.8777 },
  { id: "delhi", label: "Delhi", lat: 28.6139, lon: 77.209 },
  { id: "pune", label: "Pune", lat: 18.5204, lon: 73.8567 },
  { id: "bengaluru", label: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { id: "global", label: "Global", lat: 20.0, lon: 76.0 },
];

export const DEFAULT_MISSION_SETTINGS: MissionSettings = {
  language: "en",
  homePreset: "mumbai",
  homeLat: 19.076,
  homeLon: 72.8777,
  units: "metric",
  refreshInterval: "60s",
  graphicsQuality: "high",
  thresholds: {
    aqi: 150,
    seismicMag: 5.0,
    waveHeightM: 2.5,
    kpIndex: 5,
  },
  webhookUrl: "",
  nasaApiKeyOverride: "",
  firmsMapKeyOverride: "",
};

const STORAGE_KEY = "astra_mission_settings_v1";

export function loadMissionSettings(): MissionSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MISSION_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_MISSION_SETTINGS,
      ...parsed,
      thresholds: {
        ...DEFAULT_MISSION_SETTINGS.thresholds,
        ...(parsed?.thresholds || {}),
      },
    };
  } catch {
    return DEFAULT_MISSION_SETTINGS;
  }
}

export function saveMissionSettings(settings: MissionSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent("astra-settings-updated", { detail: settings }));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalStorageUsageKb(): number {
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      const v = localStorage.getItem(k) || "";
      totalBytes += (k.length + v.length) * 2;
    }
    return Math.round((totalBytes / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

export function detectWebGLRenderer(): { supported: boolean; renderer: string } {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGL2RenderingContext | null) ||
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { supported: false, renderer: "WebGL Unavailable" };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (ext) {
      const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (renderer) return { supported: true, renderer: String(renderer) };
    }
    return { supported: true, renderer: String(gl.getParameter(gl.RENDERER) || "WebGL Enabled") };
  } catch {
    return { supported: false, renderer: "WebGL Check Failed" };
  }
}
