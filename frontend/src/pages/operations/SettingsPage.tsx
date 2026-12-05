import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  FileJson,
  Globe2,
  KeyRound,
  Lock,
  Navigation,
  RefreshCw,
  Send,
  Settings,
  Trash2,
  Wifi,
} from "lucide-react";
import { generateAstraReport } from "../../utils/generateAstraReport";
import {
  type BriefingLanguage,
  type GraphicsQuality,
  HOME_PRESETS,
  type MeasurementUnits,
  type MissionSettings,
  type RefreshInterval,
  detectWebGLRenderer,
  getLocalStorageUsageKb,
  loadMissionSettings,
  saveMissionSettings,
} from "../../utils/missionSettings";
import { getActiveOperator, openAuthModal, type OperatorSession } from "../../utils/operatorAuth";

interface ProviderDef {
  id: string;
  name: string;
  domain: string;
  url: string;
}

const LIVE_PROVIDERS: ProviderDef[] = [
  {
    id: "nasa_eonet",
    name: "NASA EONET v3",
    domain: "Global Disasters",
    url: "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=1",
  },
  {
    id: "usgs_seismic",
    name: "USGS Seismic Feed",
    domain: "Earthquakes",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson",
  },
  {
    id: "open_meteo_cams",
    name: "Open-Meteo CAMS Air Quality",
    domain: "Atmosphere AI",
    url: "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=19.076&longitude=72.877&current=us_aqi",
  },
  {
    id: "open_meteo_marine",
    name: "Open-Meteo Marine",
    domain: "Ocean Intelligence",
    url: "https://marine-api.open-meteo.com/v1/marine?latitude=18.95&longitude=72.45&current=wave_height",
  },
  {
    id: "open_meteo_solar",
    name: "Open-Meteo Solar & Weather",
    domain: "Solar & 3D Twin",
    url: "https://api.open-meteo.com/v1/forecast?latitude=19.076&longitude=72.877&current=temperature_2m,shortwave_radiation",
  },
  {
    id: "nasa_power",
    name: "NASA POWER Archive",
    domain: "30-Day Baselines",
    url: "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M&community=RE&longitude=72.877&latitude=19.076&start=20250101&end=20250102&format=JSON",
  },
  {
    id: "noaa_swpc",
    name: "NOAA SWPC",
    domain: "Space Weather Kp Index",
    url: "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
  },
  {
    id: "iss_telemetry",
    name: "Live ISS Telemetry",
    domain: "wheretheiss.at",
    url: "https://api.wheretheiss.at/v1/satellites/25544",
  },
];

type HealthStatus = "idle" | "pinging" | "healthy" | "degraded" | "error";

interface PingResult {
  status: HealthStatus;
  latencyMs: number | null;
  httpLabel: string;
  checkedAt: string | null;
}

export function SettingsPage() {
  const [settings, setSettings] = useState<MissionSettings>(() => loadMissionSettings());
  const [pingMap, setPingMap] = useState<Record<string, PingResult>>(() =>
    Object.fromEntries(
      LIVE_PROVIDERS.map((p) => [
        p.id,
        { status: "idle", latencyMs: null, httpLabel: "Pending", checkedAt: null },
      ])
    )
  );
  const [runningFullPing, setRunningFullPing] = useState(false);
  const [showAuthKeys, setShowAuthKeys] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [storageKb, setStorageKb] = useState<number>(() => getLocalStorageUsageKb());
  const [operator, setOperator] = useState<OperatorSession | null>(() => getActiveOperator());
  const [sessionTs] = useState<string>(() => new Date().toLocaleString());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const webglInfo = useMemo(() => detectWebGLRenderer(), []);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const syncAuth = () => setOperator(getActiveOperator());
    window.addEventListener("astra-auth-changed", syncAuth);
    return () => window.removeEventListener("astra-auth-changed", syncAuth);
  }, []);

  // Persist general preferences automatically; custom thresholds/webhooks/API keys require Operator sign-in
  useEffect(() => {
    if (operator) {
      saveMissionSettings(settings);
      setStorageKb(getLocalStorageUsageKb());
    }
  }, [settings, operator]);

  const handleSaveOperatorConfig = () => {
    if (!operator) {
      openAuthModal("Sign in as an Operator to save mission configurations");
      return;
    }
    saveMissionSettings(settings);
    setStorageKb(getLocalStorageUsageKb());
    notify(`Saved mission configuration for ${operator.name}.`);
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const pingSingleProvider = useCallback(async (provider: ProviderDef) => {
    setPingMap((prev) => ({
      ...prev,
      [provider.id]: { ...prev[provider.id], status: "pinging", httpLabel: "Pinging..." },
    }));

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    const t0 = performance.now();

    try {
      const resp = await fetch(provider.url, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });
      const latency = Math.round(performance.now() - t0);
      window.clearTimeout(timeoutId);

      if (resp.ok) {
        setPingMap((prev) => ({
          ...prev,
          [provider.id]: {
            status: latency >= 1500 ? "degraded" : "healthy",
            latencyMs: latency,
            httpLabel: `${resp.status} OK`,
            checkedAt: new Date().toLocaleTimeString(),
          },
        }));
      } else {
        setPingMap((prev) => ({
          ...prev,
          [provider.id]: {
            status: "error",
            latencyMs: latency,
            httpLabel: `HTTP ${resp.status}`,
            checkedAt: new Date().toLocaleTimeString(),
          },
        }));
      }
    } catch (err: any) {
      window.clearTimeout(timeoutId);
      const isTimeout = err?.name === "AbortError";
      setPingMap((prev) => ({
        ...prev,
        [provider.id]: {
          status: "error",
          latencyMs: null,
          httpLabel: isTimeout ? "Timeout (>8s)" : "Network Error",
          checkedAt: new Date().toLocaleTimeString(),
        },
      }));
    }
  }, []);

  const runFullDiagnosticsPing = useCallback(async () => {
    setRunningFullPing(true);
    await Promise.all(LIVE_PROVIDERS.map((p) => pingSingleProvider(p)));
    setRunningFullPing(false);
  }, [pingSingleProvider]);

  useEffect(() => {
    runFullDiagnosticsPing();
  }, [runFullDiagnosticsPing]);

  const diagnosticsSummary = useMemo(() => {
    const results = Object.values(pingMap);
    const healthyCount = results.filter((r) => r.status === "healthy" || r.status === "degraded").length;
    const latencies = results.map((r) => r.latencyMs).filter((l): l is number => l != null);
    const avgLatency = latencies.length
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : null;
    const uptimePct = Math.round((healthyCount / LIVE_PROVIDERS.length) * 100);
    return { healthyCount, total: LIVE_PROVIDERS.length, avgLatency, uptimePct };
  }, [pingMap]);

  const handleUseGpsLocation = () => {
    if (!navigator.geolocation) {
      notify("Geolocation is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSettings((s) => ({
          ...s,
          homePreset: "custom",
          homeLat: Number(pos.coords.latitude.toFixed(4)),
          homeLon: Number(pos.coords.longitude.toFixed(4)),
        }));
        notify(`Home coordinates updated via GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}).`);
      },
      () => {
        notify("Unable to access GPS location. Check browser location permissions.");
      }
    );
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotifPerm("unsupported");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") {
      new Notification("ASTRA AI Mission Control", {
        body: "Live alert notifications enabled for priority thresholds.",
      });
      notify("Browser push notifications enabled.");
    } else {
      notify(`Notification permission: ${perm}`);
    }
  };

  const handleTestWebhook = async () => {
    if (!settings.webhookUrl.trim()) {
      setWebhookStatus("Enter a valid Slack, Discord, or CAP webhook URL first.");
      return;
    }
    setWebhookStatus("Sending test payload...");
    try {
      const resp = await fetch(settings.webhookUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `[ASTRA AI] Diagnostics test alert — AQI>${settings.thresholds.aqi}, M>=${settings.thresholds.seismicMag}, Kp>=${settings.thresholds.kpIndex}`,
        }),
      });
      setWebhookStatus(resp.ok ? `Webhook delivered (${resp.status} OK)` : `Webhook returned HTTP ${resp.status}`);
    } catch {
      setWebhookStatus("Webhook request blocked by browser CORS or unreachable endpoint.");
    }
  };

  const handleClearCacheAndReload = () => {
    try {
      sessionStorage.clear();
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("astra_cache_")) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore
    }
    window.location.reload();
  };

  const handleExportPdf = () => {
    generateAstraReport({
      moduleName: "ASTRA AI Mission Control & Telemetry Configuration",
      reportTitle: "Live Provider Diagnostics & Threshold Configuration Report",
      statusLabel: `${diagnosticsSummary.healthyCount}/${diagnosticsSummary.total} PROVIDERS HEALTHY`,
      location: `${settings.homePreset.toUpperCase()} (${settings.homeLat}, ${settings.homeLon})`,
      providers: LIVE_PROVIDERS.map((p) => p.name),
      kpis: [
        {
          label: "System Uptime Score",
          value: `${diagnosticsSummary.uptimePct}%`,
          sub: `${diagnosticsSummary.healthyCount}/${diagnosticsSummary.total} live feeds healthy`,
        },
        {
          label: "Average Ping Latency",
          value: diagnosticsSummary.avgLatency != null ? `${diagnosticsSummary.avgLatency} ms` : "N/A",
          sub: "Live browser fetch() timing",
        },
        {
          label: "Provenance Guard",
          value: "Strict Fail-Closed",
          sub: "Zero mock fallbacks",
        },
        {
          label: "WebGL 3D Engine",
          value: webglInfo.supported ? "Active" : "Unavailable",
          sub: webglInfo.renderer.slice(0, 36),
        },
      ],
      tables: [
        {
          title: "Live Space & Earth Provider Diagnostics Matrix",
          head: ["Provider", "Domain", "HTTP Status", "Latency (ms)", "Health"],
          body: LIVE_PROVIDERS.map((p) => {
            const r = pingMap[p.id];
            return [
              p.name,
              p.domain,
              r.httpLabel,
              r.latencyMs != null ? `${r.latencyMs} ms` : "—",
              r.status.toUpperCase(),
            ];
          }),
        },
        {
          title: "Active Alert Thresholds & Mission Preferences",
          head: ["Setting", "Configured Value"],
          body: [
            ["Default Language", settings.language.toUpperCase()],
            ["Home Coordinates", `${settings.homeLat}, ${settings.homeLon} (${settings.homePreset})`],
            ["Measurement Units", settings.units],
            ["Telemetry Auto-Refresh", settings.refreshInterval],
            ["3D Graphics Quality", settings.graphicsQuality],
            ["Air Quality Alert (US AQI)", `>= ${settings.thresholds.aqi}`],
            ["Seismic Alert (Magnitude)", `>= M${settings.thresholds.seismicMag.toFixed(1)}`],
            ["Marine Swell Warning", `>= ${settings.thresholds.waveHeightM.toFixed(1)} m`],
            ["Geomagnetic Storm (Kp)", `>= Kp ${settings.thresholds.kpIndex}`],
          ],
        },
      ],
      filenamePrefix: "astra-mission-diagnostics",
    });
  };

  const handleExportJson = () => {
    if (!operator) {
      openAuthModal("Sign in as an Operator to save mission configurations");
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      provenanceMode: "STRICT_FAIL_CLOSED_LIVE",
      settings,
      providerDiagnostics: LIVE_PROVIDERS.map((p) => ({
        id: p.id,
        name: p.name,
        domain: p.domain,
        ...pingMap[p.id],
      })),
      runtime: {
        webglSupported: webglInfo.supported,
        webglRenderer: webglInfo.renderer,
        online: isOnline,
        localStorageKb: storageKb,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `astra-config-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported live configuration & diagnostics JSON snapshot.");
  };

  const connType =
    typeof navigator !== "undefined" && (navigator as any).connection?.effectiveType
      ? String((navigator as any).connection.effectiveType).toUpperCase()
      : "Standard";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#2878C7]" />
            ASTRA AI Mission Control & Telemetry Configuration
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Live public API diagnostics, persistent operational preferences, alert thresholds & runtime telemetry
          </p>
        </div>

        {/* Locked Provenance Guard Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#10243A] text-white text-xs font-semibold shadow-sm border border-[#27496D]">
          <Lock className="w-3.5 h-3.5 text-[#20A69A]" />
          <span>Provenance Guard: Strict Fail-Closed Live Mode</span>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-[#269B70] text-white text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 1. LIVE API PROVIDER HEALTH & LATENCY MATRIX */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#2878C7]" />
              Live Space & Earth Provider Diagnostics Matrix
            </h2>
            <p className="text-[11px] text-[#536579] mt-0.5">
              Real browser-side HTTP latency and availability checks against live public telemetry endpoints
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-semibold text-[#172B43]">
              Uptime:{" "}
              <span className={diagnosticsSummary.uptimePct >= 75 ? "text-[#1D7D59]" : "text-[#D95C63]"}>
                {diagnosticsSummary.healthyCount}/{diagnosticsSummary.total} ({diagnosticsSummary.uptimePct}%)
              </span>
              {diagnosticsSummary.avgLatency != null && (
                <span className="text-[#536579] font-normal"> • Avg {diagnosticsSummary.avgLatency} ms</span>
              )}
            </div>

            <button
              type="button"
              onClick={runFullDiagnosticsPing}
              disabled={runningFullPing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] disabled:opacity-60 text-white text-xs font-semibold transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningFullPing ? "animate-spin" : ""}`} />
              Run Full Diagnostics Ping
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D8E1EB] text-[11px] uppercase tracking-wider text-[#536579]">
                <th className="py-2 pr-3 font-semibold">Provider</th>
                <th className="py-2 px-3 font-semibold">Domain</th>
                <th className="py-2 px-3 font-semibold">HTTP Status</th>
                <th className="py-2 px-3 font-semibold">Latency</th>
                <th className="py-2 px-3 font-semibold">Health</th>
                <th className="py-2 pl-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7EEF5]">
              {LIVE_PROVIDERS.map((p) => {
                const r = pingMap[p.id];
                const badgeClass =
                  r.status === "healthy"
                    ? "bg-[#269B70]/15 text-[#1D7D59] border-[#269B70]/30"
                    : r.status === "degraded"
                      ? "bg-amber-500/15 text-amber-700 border-amber-500/30"
                      : r.status === "error"
                        ? "bg-[#D95C63]/15 text-[#B4232C] border-[#D95C63]/30"
                        : "bg-slate-100 text-slate-600 border-slate-200";
                const dotClass =
                  r.status === "healthy"
                    ? "bg-[#269B70]"
                    : r.status === "degraded"
                      ? "bg-amber-500"
                      : r.status === "error"
                        ? "bg-[#D95C63]"
                        : "bg-slate-400";

                return (
                  <tr key={p.id} className="hover:bg-[#F7F9FC]/70">
                    <td className="py-2.5 pr-3 font-semibold text-[#172B43]">{p.name}</td>
                    <td className="py-2.5 px-3 text-[#536579]">{p.domain}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#172B43]">{r.httpLabel}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#172B43]">
                      {r.latencyMs != null ? `${r.latencyMs} ms` : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                        {r.status === "pinging"
                          ? "Checking"
                          : r.status === "healthy"
                            ? "Healthy"
                            : r.status === "degraded"
                              ? "Slow"
                              : r.status === "error"
                                ? "Unavailable"
                                : "Idle"}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => pingSingleProvider(p)}
                        disabled={r.status === "pinging"}
                        className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] hover:border-[#2878C7] text-[#172B43] text-[11px] font-semibold transition"
                      >
                        Ping
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Collapsible Optional Authenticated API Keys Accordion */}
        <div className="border-t border-[#D8E1EB] pt-3">
          <button
            type="button"
            onClick={() => setShowAuthKeys((v) => !v)}
            className="flex items-center gap-2 text-xs font-semibold text-[#536579] hover:text-[#172B43]"
          >
            {showAuthKeys ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            <KeyRound className="w-3.5 h-3.5 text-[#2878C7]" />
            Optional Authenticated API Keys (.env / Local Override)
          </button>

          {showAuthKeys && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs">
              <label className="block space-y-1">
                <span className="font-mono font-semibold text-[#172B43]">NASA_API_KEY (NeoWs / APOD Override)</span>
                <input
                  type="password"
                  value={settings.nasaApiKeyOverride}
                  onChange={(e) => setSettings((s) => ({ ...s, nasaApiKeyOverride: e.target.value }))}
                  placeholder="Uses backend .env or DEMO_KEY when blank"
                  className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#D8E1EB] text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono font-semibold text-[#172B43]">NASA_FIRMS_MAP_KEY (Thermal Fire Override)</span>
                <input
                  type="password"
                  value={settings.firmsMapKeyOverride}
                  onChange={(e) => setSettings((s) => ({ ...s, firmsMapKeyOverride: e.target.value }))}
                  placeholder="Uses backend .env when blank"
                  className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#D8E1EB] text-xs"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* 2. GLOBAL MISSION CONTROL PREFERENCES (2-COLUMN GRID) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Global Telemetry & Localization */}
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-[#2878C7]" />
            Global Telemetry & Localization
          </h2>

          <div className="space-y-4 text-xs">
            <div>
              <div className="font-semibold text-[#172B43] mb-1.5">Default Briefing & Voice Language</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "en", label: "English" },
                    { id: "mr", label: "मराठी" },
                    { id: "hi", label: "हिंदी" },
                  ] as Array<{ id: BriefingLanguage; label: string }>
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setSettings((s) => ({ ...s, language: lang.id }));
                      notify(`Default briefing language saved: ${lang.label}`);
                    }}
                    className={`py-2 rounded-xl font-semibold border transition ${settings.language === lang.id
                        ? "bg-[#2878C7] border-[#0868C5] text-white"
                        : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                      }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-[#172B43]">Default Home Coordinates</span>
                <button
                  type="button"
                  onClick={handleUseGpsLocation}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2878C7] hover:underline"
                >
                  <Navigation className="w-3 h-3" />
                  Use My GPS Location
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {HOME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        homePreset: preset.id,
                        homeLat: preset.lat,
                        homeLon: preset.lon,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${settings.homePreset === preset.id
                        ? "bg-[#10243A] border-[#10243A] text-white"
                        : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                      }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] text-[#536579]">Latitude</span>
                  <input
                    type="number"
                    step="0.001"
                    value={settings.homeLat}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        homePreset: "custom",
                        homeLat: Number(e.target.value),
                      }))
                    }
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[#536579]">Longitude</span>
                  <input
                    type="number"
                    step="0.001"
                    value={settings.homeLon}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        homePreset: "custom",
                        homeLon: Number(e.target.value),
                      }))
                    }
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] font-mono text-xs"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-[#172B43]">Measurement Units</span>
                <select
                  value={settings.units}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, units: e.target.value as MeasurementUnits }))
                  }
                  className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-medium"
                >
                  <option value="metric">Metric (km/h, °C, m)</option>
                  <option value="maritime">Maritime / Aviation (knots, °C, m)</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-[#172B43]">Telemetry Auto-Refresh</span>
                <select
                  value={settings.refreshInterval}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, refreshInterval: e.target.value as RefreshInterval }))
                  }
                  className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-medium"
                >
                  <option value="30s">30s</option>
                  <option value="60s">60s</option>
                  <option value="5m">5 min</option>
                  <option value="manual">Manual Only</option>
                </select>
              </label>
            </div>

            <div>
              <div className="font-semibold text-[#172B43] mb-1.5">
                3D Graphics Quality (Digital Twin & Space Explorer)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "high", label: "High (60 FPS + Shadows)" },
                    { id: "balanced", label: "Balanced" },
                    { id: "eco", label: "Eco (Low GPU)" },
                  ] as Array<{ id: GraphicsQuality; label: string }>
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, graphicsQuality: g.id }))}
                    className={`px-2 py-2 rounded-xl text-[11px] font-semibold border transition ${settings.graphicsQuality === g.id
                        ? "bg-[#2878C7] border-[#0868C5] text-white"
                        : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                      }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Custom Live Alert Thresholds */}
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#E5AD43]" />
            Custom Live Alert Thresholds
          </h2>

          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex justify-between font-semibold text-[#172B43] mb-1">
                <span>Air Quality Alert Threshold (US AQI)</span>
                <span className="font-mono text-[#2878C7]">{settings.thresholds.aqi} AQI</span>
              </div>
              <input
                type="range"
                min={50}
                max={300}
                step={5}
                value={settings.thresholds.aqi}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    thresholds: { ...s.thresholds, aqi: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#2878C7]"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex justify-between font-semibold text-[#172B43] mb-1">
                <span>Seismic Alert Threshold (Magnitude)</span>
                <span className="font-mono text-[#D95C63]">M{settings.thresholds.seismicMag.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={4.0}
                max={7.0}
                step={0.1}
                value={settings.thresholds.seismicMag}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    thresholds: { ...s.thresholds, seismicMag: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#D95C63]"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex justify-between font-semibold text-[#172B43] mb-1">
                <span>Marine Swell Warning (Wave Height)</span>
                <span className="font-mono text-[#20A69A]">{settings.thresholds.waveHeightM.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={5.0}
                step={0.1}
                value={settings.thresholds.waveHeightM}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    thresholds: { ...s.thresholds, waveHeightM: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#20A69A]"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex justify-between font-semibold text-[#172B43] mb-1">
                <span>Geomagnetic Storm Alert (NOAA Kp Index)</span>
                <span className="font-mono text-[#E5AD43]">Kp {settings.thresholds.kpIndex}</span>
              </div>
              <input
                type="range"
                min={4}
                max={8}
                step={1}
                value={settings.thresholds.kpIndex}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    thresholds: { ...s.thresholds, kpIndex: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#E5AD43]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div>
                <div className="font-semibold text-[#172B43]">Browser Push Notifications</div>
                <div className="text-[11px] text-[#536579]">
                  Status: <span className="font-mono font-semibold uppercase">{notifPerm}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="px-3 py-1.5 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-[11px] font-semibold transition"
              >
                Enable Push Alerts
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-[#172B43]">Alert Webhook Test (Slack / Discord / CAP)</div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={settings.webhookUrl}
                  onChange={(e) => setSettings((s) => ({ ...s, webhookUrl: e.target.value }))}
                  placeholder="https://hooks.slack.com/services/..."
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs"
                />
                <button
                  type="button"
                  onClick={handleTestWebhook}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold transition"
                >
                  <Send className="w-3 h-3" />
                  Test Webhook
                </button>
              </div>
              {webhookStatus && <div className="text-[11px] text-[#536579]">{webhookStatus}</div>}
            </div>
          </div>
        </div>
      </div>

      {/* 3. CLIENT & RUNTIME DIAGNOSTICS PANEL */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#2878C7]" />
            Client & Runtime Diagnostics
          </h2>
          <span className="text-[11px] font-mono text-[#536579]">Session: {sessionTs}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
            <div className="text-[11px] text-[#536579]">WebGL 3D Engine Status</div>
            <div className="font-semibold text-[#172B43] mt-0.5 truncate" title={webglInfo.renderer}>
              {webglInfo.supported ? "Active" : "Unavailable"}
            </div>
            <div className="text-[10px] text-[#536579] truncate mt-0.5">{webglInfo.renderer}</div>
          </div>

          <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
            <div className="text-[11px] text-[#536579] flex items-center gap-1">
              <Wifi className="w-3 h-3" />
              Network Status
            </div>
            <div className={`font-semibold mt-0.5 ${isOnline ? "text-[#1D7D59]" : "text-[#D95C63]"}`}>
              {isOnline ? "Online" : "Offline"}
            </div>
            <div className="text-[10px] text-[#536579] mt-0.5">Connection: {connType}</div>
          </div>

          <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
            <div className="text-[11px] text-[#536579]">Local Storage Usage</div>
            <div className="font-semibold text-[#172B43] mt-0.5">{storageKb} KB</div>
            <div className="text-[10px] text-[#536579] mt-0.5">Persisted mission preferences</div>
          </div>

          <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
            <div className="text-[11px] text-[#536579]">Provenance Guard Mode</div>
            <div className="font-semibold text-[#1D7D59] mt-0.5">Strict Fail-Closed Live</div>
            <div className="text-[10px] text-[#536579] mt-0.5">Zero synthetic fallbacks</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleClearCacheAndReload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] hover:border-[#D95C63] text-[#172B43] text-xs font-semibold transition"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#D95C63]" />
            Clear Cached Telemetry & Reload
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export Live Diagnostics Report (PDF)
          </button>

          <button
            type="button"
            onClick={handleSaveOperatorConfig}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#269B70] hover:bg-[#1D7D59] text-white text-xs font-semibold transition"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Save Mission Configuration
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold transition"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export Config Snapshot (JSON)
          </button>
        </div>
      </div>
    </div>
  );
}
