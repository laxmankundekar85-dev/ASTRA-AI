import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudSun,
  Download,
  Flame,
  Link2,
  Orbit,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wind,
} from "lucide-react";
import { EarthGlobe3D, GlobeMarker } from "../globe/EarthGlobe3D";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useRegion } from "../context/RegionContext";
import { useToast } from "../components/ToastProvider";
import { generateAstraReport } from "../utils/generateAstraReport";
import {
  fetchLiveIssPosition,
  fetchLiveOverviewAtmo,
  fetchLiveOverviewHazards,
  fetchLiveOverviewSolarOcean,
  fetchLiveSpaceWeatherKp,
  OverviewAtmoResult,
  OverviewHazardsResult,
  OverviewIssResult,
  OverviewSolarOceanResult,
  OverviewSpaceWeatherResult,
} from "./overviewLiveApi";

type FeedBox<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

export function OverviewPage() {
  const { region } = useRegion();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const scrollToAlerts = () => {
      const el = document.getElementById("active-intelligence-alerts");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    if (location.hash === "#active-intelligence-alerts") {
      window.setTimeout(scrollToAlerts, 120);
    }
    window.addEventListener("astra-scroll-alerts", scrollToAlerts);
    return () => window.removeEventListener("astra-scroll-alerts", scrollToAlerts);
  }, [location.hash]);

  // Default to Mumbai (19.076, 72.877) when Global Overview is selected, else active region coordinates
  const activeLat = region.id === "global" ? 19.076 : region.lat;
  const activeLon = region.id === "global" ? 72.877 : region.lon;
  const activeLocationLabel = region.id === "global" ? "Mumbai (Global Reference)" : region.label;

  const [hazardsState, setHazardsState] = useState<FeedBox<OverviewHazardsResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [atmoState, setAtmoState] = useState<FeedBox<OverviewAtmoResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [solarOceanState, setSolarOceanState] = useState<FeedBox<OverviewSolarOceanResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [spaceState, setSpaceState] = useState<FeedBox<OverviewSpaceWeatherResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [issState, setIssState] = useState<FeedBox<OverviewIssResult>>({
    data: null,
    loading: true,
    error: null,
  });

  const loadAllOverview = useCallback(async (lat: number, lon: number) => {
    setHazardsState((s) => ({ ...s, loading: true, error: null }));
    setAtmoState((s) => ({ ...s, loading: true, error: null }));
    setSolarOceanState((s) => ({ ...s, loading: true, error: null }));
    setSpaceState((s) => ({ ...s, loading: true, error: null }));
    setIssState((s) => ({ ...s, loading: true, error: null }));

    void fetchLiveOverviewHazards()
      .then((data) => setHazardsState({ data, loading: false, error: null }))
      .catch((err) => setHazardsState({ data: null, loading: false, error: err?.message || "Unavailable" }));

    void fetchLiveOverviewAtmo(lat, lon)
      .then((data) => setAtmoState({ data, loading: false, error: null }))
      .catch((err) => setAtmoState({ data: null, loading: false, error: err?.message || "Unavailable" }));

    void fetchLiveOverviewSolarOcean(lat, lon)
      .then((data) => setSolarOceanState({ data, loading: false, error: null }))
      .catch((err) => setSolarOceanState({ data: null, loading: false, error: err?.message || "Unavailable" }));

    void fetchLiveSpaceWeatherKp()
      .then((data) => setSpaceState({ data, loading: false, error: null }))
      .catch((err) => setSpaceState({ data: null, loading: false, error: err?.message || "Unavailable" }));

    void fetchLiveIssPosition()
      .then((data) => setIssState({ data, loading: false, error: null }))
      .catch((err) => setIssState({ data: null, loading: false, error: err?.message || "Unavailable" }));
  }, []);

  useEffect(() => {
    void loadAllOverview(activeLat, activeLon);
  }, [activeLat, activeLon, loadAllOverview]);

  // Auto-refresh live ISS position every 15s
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchLiveIssPosition()
        .then((data) => setIssState({ data, loading: false, error: null }))
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Plot actual live NASA EONET + USGS hazard coordinates on the 3D Earth globe
  const markers: GlobeMarker[] = useMemo(() => {
    const list: GlobeMarker[] = (hazardsState.data?.items || []).slice(0, 65).map((h) => ({
      id: h.id,
      label: h.title,
      lat: h.lat,
      lon: h.lon,
      color: h.source === "USGS" ? (h.severe ? "#D95C63" : "#E5AD43") : "#ef4444",
      detail: `${h.category} (${h.source.replace("_", " ")})`,
    }));

    if (atmoState.data) {
      list.push({
        id: "live-atmo-ref",
        label: `${activeLocationLabel} Air Quality`,
        lat: activeLat,
        lon: activeLon,
        color: "#20A69A",
        detail: `Live US AQI ${atmoState.data.usAqi} • PM2.5 ${atmoState.data.pm25} µg/m³`,
      });
    }
    return list;
  }, [hazardsState.data, atmoState.data, activeLocationLabel, activeLat, activeLon]);

  // Dynamic clickable priority alerts built strictly from live feeds
  const liveAlerts = useMemo(() => {
    const list: Array<{
      id: string;
      module: string;
      route: string;
      severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
      title: string;
      message: string;
    }> = [];

    const topH = hazardsState.data?.topHazard;
    if (topH) {
      list.push({
        id: `al-haz-${topH.id}`,
        module: "Disaster AI",
        route: "/disaster",
        severity: topH.severe ? "HIGH" : "MODERATE",
        title: topH.title,
        message: `${topH.category} at ${topH.lat.toFixed(2)}°, ${topH.lon.toFixed(2)}° • ${hazardsState.data?.totalCount} global events active (${hazardsState.data?.severeCount} severe/M5.0+).`,
      });
    }

    if (atmoState.data) {
      const aqi = atmoState.data.usAqi;
      list.push({
        id: "al-atmo-live",
        module: "Atmosphere AI",
        route: "/atmosphere",
        severity: aqi > 200 ? "CRITICAL" : aqi > 150 ? "HIGH" : aqi > 100 ? "MODERATE" : "LOW",
        title: `${activeLocationLabel}: US AQI ${aqi} • AOD ${atmoState.data.aod}`,
        message: `Live Open-Meteo CAMS PM2.5 is ${atmoState.data.pm25} µg/m³ with Aerosol Optical Depth ${atmoState.data.aod}.`,
      });
    }

    if (spaceState.data && spaceState.data.kpIndex >= 4) {
      list.push({
        id: "al-space-kp",
        module: "Space Weather",
        route: "/space-weather",
        severity: spaceState.data.kpIndex >= 5 ? "HIGH" : "MODERATE",
        title: `NOAA Geomagnetic Kp ${spaceState.data.kpIndex} (${spaceState.data.status})`,
        message: `Observed at ${spaceState.data.observedAt} UTC — monitor LEO drag & GNSS scintillation.`,
      });
    } else if (solarOceanState.data) {
      list.push({
        id: "al-solar-ocean",
        module: solarOceanState.data.sstC && solarOceanState.data.sstC > 29.5 ? "Ocean Intelligence" : "Solar & Energy AI",
        route: solarOceanState.data.sstC && solarOceanState.data.sstC > 29.5 ? "/ocean" : "/energy",
        severity:
          (solarOceanState.data.sstC && solarOceanState.data.sstC > 29.5) || solarOceanState.data.cloudCoverPct > 65
            ? "MODERATE"
            : "LOW",
        title: `Live Solar ${solarOceanState.data.ghiWm2} W/m² • Cloud ${solarOceanState.data.cloudCoverPct}%`,
        message:
          solarOceanState.data.sstC !== null
            ? `Nearest SST is ${solarOceanState.data.sstC}°C; live cloud attenuation ${solarOceanState.data.cloudCoverPct}% affecting PV ramp.`
            : `Live GHI irradiance ${solarOceanState.data.ghiWm2} W/m² under ${solarOceanState.data.cloudCoverPct}% cloud cover.`,
      });
    }

    return list;
  }, [hazardsState.data, atmoState.data, solarOceanState.data, spaceState.data, activeLocationLabel]);

  // Dynamic Cross-Domain Cascade Evidence cards
  const cascadeSummary = useMemo(() => {
    const hazCount = hazardsState.data?.totalCount ?? null;
    const sevCount = hazardsState.data?.severeCount ?? null;
    const aod = atmoState.data?.aod ?? null;
    const pm25 = atmoState.data?.pm25 ?? null;
    const ghi = solarOceanState.data?.ghiWm2 ?? null;
    const cloud = solarOceanState.data?.cloudCoverPct ?? null;
    const sst = solarOceanState.data?.sstC ?? null;
    const kp = spaceState.data?.kpIndex ?? null;

    return [
      {
        id: "cas-1",
        modules: "DISASTER × ATMOSPHERE",
        tag: aod !== null ? `Live AOD ${aod}` : "Syncing",
        title: "Hazard Aerosol & Smoke Advection",
        evidence:
          hazCount !== null && pm25 !== null
            ? `${hazCount} active EONET/USGS events (${sevCount} severe/M5.0+) tracked globally alongside live ${activeLocationLabel} PM2.5 at ${pm25} µg/m³.`
            : "Fetching live EONET hazards and Open-Meteo CAMS particulate readings...",
      },
      {
        id: "cas-2",
        modules: "ATMOSPHERE × SOLAR",
        tag: ghi !== null ? `GHI ${ghi} W/m²` : "Syncing",
        title: "Cloud & Aerosol Irradiance Attenuation",
        evidence:
          ghi !== null && cloud !== null && aod !== null
            ? `Live cloud cover (${cloud}%) and orbital AOD (${aod}) yield ${ghi} W/m² surface GHI for ${activeLocationLabel} PV dispatch.`
            : "Fetching live Open-Meteo shortwave radiation and cloud attenuation...",
      },
      {
        id: "cas-3",
        modules: "OCEAN × SPACE WEATHER",
        tag: kp !== null ? `Kp ${kp}` : "Syncing",
        title: "Marine Thermal & Geomagnetic Telemetry",
        evidence:
          kp !== null
            ? `NOAA planetary Kp is ${kp} (${spaceState.data?.status})${sst !== null ? ` with coastal SST at ${sst}°C` : ""}.`
            : "Fetching live NOAA SWPC Kp index and marine SST...",
      },
    ];
  }, [hazardsState.data, atmoState.data, solarOceanState.data, spaceState.data, activeLocationLabel]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] tracking-tight">
            Global Intelligence Overview
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live NASA EONET • USGS Seismic • Open-Meteo CAMS/Solar/Marine • NOAA Space Weather • Live ISS
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAllOverview(activeLat, activeLon)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8E1EB] text-[#172B43] text-xs font-semibold hover:border-[#2878C7] transition shadow-xs"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#2878C7] ${
                hazardsState.loading || atmoState.loading || solarOceanState.loading || spaceState.loading
                  ? "animate-spin"
                  : ""
              }`}
            />
            Sync All Feeds
          </button>
          <button
            type="button"
            onClick={() => navigate("/earth-3d")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-[#172B43] text-xs font-semibold hover:border-[#2878C7] transition shadow-xs"
          >
            Full 3D Earth Explorer
            <ArrowRight className="w-3.5 h-3.5 text-[#2878C7]" />
          </button>
          <button
            type="button"
            onClick={() => {
              const activeProviders = [
                hazardsState.data?.eonetOk ? "NASA EONET v3" : null,
                hazardsState.data?.usgsOk ? "USGS Seismic" : null,
                atmoState.data || solarOceanState.data ? "Open-Meteo CAMS/Solar/Marine" : null,
                spaceState.data ? "NOAA Space Weather" : null,
                issState.data ? "Live ISS Telemetry" : null,
              ].filter((x): x is string => Boolean(x));

              generateAstraReport({
                moduleName: "Global Intelligence Overview",
                reportTitle: `${activeLocationLabel} Multi-Domain Briefing`,
                statusLabel: (hazardsState.data?.severeCount ?? 0) > 0 ? "ACTIVE HAZARDS" : "LIVE NOMINAL",
                location: activeLocationLabel,
                coordinates: `${activeLat.toFixed(4)}°, ${activeLon.toFixed(4)}°`,
                providers: activeProviders,
                kpis: [
                  {
                    label: "Live Global Hazards",
                    value: hazardsState.data ? `${hazardsState.data.totalCount} Events` : "Unavailable",
                    sub: hazardsState.data ? `${hazardsState.data.severeCount} severe / M5.0+` : "",
                  },
                  {
                    label: "Live Atmospheric AQI",
                    value: atmoState.data ? `AQI ${atmoState.data.usAqi}` : "Unavailable",
                    sub: atmoState.data ? `PM2.5: ${atmoState.data.pm25} µg/m³ | AOD ${atmoState.data.aod}` : "",
                  },
                  {
                    label: "Solar & Ocean",
                    value: solarOceanState.data ? `${solarOceanState.data.ghiWm2} W/m²` : "Unavailable",
                    sub: solarOceanState.data ? `SST: ${solarOceanState.data.sstC ?? "—"}°C | Cloud ${solarOceanState.data.cloudCoverPct}%` : "",
                  },
                  {
                    label: "Space Weather (Kp)",
                    value: spaceState.data ? `Kp ${spaceState.data.kpIndex}` : "Unavailable",
                    sub: spaceState.data ? spaceState.data.status : "",
                  },
                ],
                tables: [
                  {
                    title: "Active Intelligence Alerts",
                    head: ["Module", "Severity", "Headline", "Live Details"],
                    body: liveAlerts.map((a) => [a.module, a.severity, a.title, a.message]),
                  },
                ],
                recommendations: cascadeSummary.map((c) => `${c.title}: ${c.evidence}`),
                advisoryTitle: "Live ISS Orbital Position",
                advisoryText: issState.data
                  ? `ISS (LIVE) at ${issState.data.lat.toFixed(2)}°, ${issState.data.lon.toFixed(2)}° • Altitude ${issState.data.altitudeKm} km • Velocity ${issState.data.velocityKmh.toLocaleString()} km/h.`
                  : "Live ISS telemetry pending.",
                filenamePrefix: "astra-global-overview",
              });
              showToast("Executive Intelligence PDF exported");
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            Export Intelligence PDF
          </button>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button onClick={() => navigate("/disaster")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Live Global Hazards
            </span>
            <div className="p-1.5 rounded-lg bg-[#D95C63]/12 text-[#D95C63]">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {hazardsState.loading ? "Syncing..." : hazardsState.data ? `${hazardsState.data.totalCount} Active Events` : "Unavailable"}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#D95C63] font-medium">
              {hazardsState.data ? `${hazardsState.data.severeCount} Severe / M5.0+` : hazardsState.error || "NASA EONET + USGS"}
            </span>
            <ProvenanceBadge mode="LIVE" />
          </div>
        </button>

        <button onClick={() => navigate("/atmosphere")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Live Atmospheric AQI
            </span>
            <div className="p-1.5 rounded-lg bg-[#20A69A]/12 text-[#20A69A]">
              <Wind className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {atmoState.loading ? "Syncing..." : atmoState.data ? `US AQI ${atmoState.data.usAqi}` : "Unavailable"}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579]">
              {atmoState.data ? `PM2.5: ${atmoState.data.pm25} µg/m³` : atmoState.error || "Open-Meteo CAMS"}
            </span>
            <ProvenanceBadge mode="LIVE" />
          </div>
        </button>

        <button onClick={() => navigate("/energy")} className="glass-panel-gold p-4 text-left hover:border-[#E5AD43] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Live Solar &amp; Ocean
            </span>
            <div className="p-1.5 rounded-lg bg-[#E5AD43]/20 text-[#9E6E12]">
              <CloudSun className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0868C5]">
            {solarOceanState.loading ? "Syncing..." : solarOceanState.data ? `${solarOceanState.data.ghiWm2} W/m²` : "Unavailable"}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579]">
              {solarOceanState.data
                ? `SST: ${solarOceanState.data.sstC !== null ? `${solarOceanState.data.sstC}°C` : "—"} • Cloud ${solarOceanState.data.cloudCoverPct}%`
                : solarOceanState.error || "Open-Meteo"}
            </span>
            <ProvenanceBadge mode="LIVE" />
          </div>
        </button>

        <button onClick={() => navigate("/space-weather")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Live Space Weather
            </span>
            <div className="p-1.5 rounded-lg bg-[#2878C7]/12 text-[#2878C7]">
              <Orbit className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {spaceState.loading ? "Syncing..." : spaceState.data ? `Kp ${spaceState.data.kpIndex}` : "Unavailable"}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579] truncate">
              {spaceState.data ? spaceState.data.status : spaceState.error || "NOAA SWPC"}
            </span>
            <ProvenanceBadge mode="LIVE" />
          </div>
        </button>
      </div>

      {/* High-Res CesiumJS 3D Earth Preview + Active Intelligence Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#172B43]">
                High-Resolution 3D Earth Observation Preview
              </h2>
              <p className="text-[11px] text-[#536579]">
                {issState.data
                  ? `ISS (LIVE): ${issState.data.lat.toFixed(2)}°, ${issState.data.lon.toFixed(2)}° • ${issState.data.altitudeKm} km • ${issState.data.velocityKmh.toLocaleString()} km/h`
                  : "Esri World Imagery + Live EONET/USGS Hazards + Live ISS Telemetry"}
              </p>
            </div>
            <ProvenanceBadge mode="LIVE" />
          </div>
          <ErrorBoundary fallbackTitle="3D Earth Preview Recovery">
            <EarthGlobe3D
              markers={markers}
              liveIss={issState.data}
              flyToTarget={{ lat: region.lat, lon: region.lon, altitudeMeters: region.alt, name: region.label }}
              heightClass="h-[410px]"
            />
          </ErrorBoundary>
        </div>

        <div id="active-intelligence-alerts" className="glass-panel p-5 flex flex-col scroll-mt-20">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#E5AD43]" />
              Active Intelligence Alerts
            </h2>
            <span className="text-[11px] font-mono text-[#536579]">{liveAlerts.length} Live</span>
          </div>
          <div className="space-y-3 overflow-y-auto flex-1 pr-1">
            {liveAlerts.map((al) => (
              <button
                key={al.id}
                type="button"
                onClick={() => navigate(al.route)}
                className="w-full text-left p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] hover:border-[#2878C7] transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#2878C7]">
                    {al.module}
                  </span>
                  <ProvenanceBadge mode="LIVE" />
                </div>
                <div className="text-xs font-semibold text-[#172B43] mt-1">{al.title}</div>
                <p className="text-[11px] text-[#536579] mt-1 leading-relaxed">{al.message}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cross-Domain Cascade Intelligence (Impact Chain) */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#20A69A]" />
            Cross-Domain Cascade Intelligence (Live Impact Chain)
          </h2>
          <ProvenanceBadge mode="LIVE" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          <button
            onClick={() => navigate("/disaster")}
            className="p-4 rounded-xl bg-[#D95C63]/8 border border-[#D95C63]/30 text-left hover:border-[#D95C63] transition"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#D95C63]">
              1. Trigger • Disaster AI
            </div>
            <div className="text-xs font-bold text-[#172B43] mt-1">
              {hazardsState.data ? `${hazardsState.data.totalCount} Live Global Hazards` : "Syncing Global Hazards..."}
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              {hazardsState.data?.topHazard
                ? `Top active event: ${hazardsState.data.topHazard.title} (${hazardsState.data.severeCount} severe/M5.0+).`
                : "Monitoring NASA EONET v3 and USGS M4.5+ seismic feeds."}
            </p>
          </button>

          <button
            onClick={() => navigate("/atmosphere")}
            className="p-4 rounded-xl bg-[#E5AD43]/10 border border-[#E5AD43]/40 text-left hover:border-[#E5AD43] transition"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9E6E12]">
              2. Atmospheric Cascade • Atmosphere AI
            </div>
            <div className="text-xs font-bold text-[#172B43] mt-1">
              {atmoState.data ? `US AQI ${atmoState.data.usAqi} • AOD ${atmoState.data.aod}` : "Syncing CAMS Air Quality..."}
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              {atmoState.data
                ? `${activeLocationLabel} live PM2.5 at ${atmoState.data.pm25} µg/m³ with Aerosol Optical Depth ${atmoState.data.aod}.`
                : "Evaluating live Open-Meteo CAMS particulate & aerosol columns."}
            </p>
          </button>

          <button
            onClick={() => navigate("/energy")}
            className="p-4 rounded-xl bg-[#2878C7]/8 border border-[#2878C7]/30 text-left hover:border-[#2878C7] transition"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0868C5]">
              3. Grid / Marine Impact • Solar &amp; Ocean
            </div>
            <div className="text-xs font-bold text-[#172B43] mt-1">
              {solarOceanState.data
                ? `${solarOceanState.data.ghiWm2} W/m² GHI • ${solarOceanState.data.cloudCoverPct}% Cloud`
                : "Syncing Solar & Marine..."}
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              {solarOceanState.data
                ? `Live surface irradiance ${solarOceanState.data.ghiWm2} W/m²${
                    solarOceanState.data.sstC !== null ? ` and coastal SST ${solarOceanState.data.sstC}°C` : ""
                  }.`
                : "Computing live cloud attenuation and sea surface temperature."}
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {cascadeSummary.map((c) => (
            <div key={c.id} className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#2878C7]">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#20A69A]" />
                  {c.modules}
                </span>
                <span className="text-[#1D7D59]">{c.tag}</span>
              </div>
              <div className="text-xs font-bold text-[#172B43] mt-2">{c.title}</div>
              <p className="text-[11px] text-[#536579] mt-1.5 leading-relaxed">{c.evidence}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Unified Live Provider Status Bar */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "NASA EONET", state: hazardsState.loading ? "loading" : hazardsState.data?.eonetOk ? "ok" : "err" },
            { name: "USGS Seismic", state: hazardsState.loading ? "loading" : hazardsState.data?.usgsOk ? "ok" : "err" },
            {
              name: "Open-Meteo CAMS/Solar/Marine",
              state: atmoState.loading || solarOceanState.loading ? "loading" : atmoState.data || solarOceanState.data ? "ok" : "err",
            },
            { name: "NOAA Space Weather", state: spaceState.loading ? "loading" : spaceState.data ? "ok" : "err" },
            { name: "Live ISS Telemetry", state: issState.loading ? "loading" : issState.data ? "ok" : "err" },
          ].map((p) => (
            <div
              key={p.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F9FC] border border-[#D8E1EB]"
            >
              {p.state === "loading" ? (
                <RefreshCw className="w-3 h-3 animate-spin text-[#2878C7]" />
              ) : p.state === "ok" ? (
                <CheckCircle2 className="w-3 h-3 text-[#269B70]" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-[#D95C63]" />
              )}
              <span className="font-semibold text-[#172B43]">{p.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
