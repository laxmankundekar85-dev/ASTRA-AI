import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CloudSun,
  Download,
  Flame,
  Link2,
  Orbit,
  ShieldAlert,
  Sparkles,
  Wind,
} from "lucide-react";
import { astraApi } from "../services/api";
import { DashboardOverview } from "../types/astra";
import { EarthGlobe3D, GlobeMarker } from "../globe/EarthGlobe3D";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useRegion } from "../context/RegionContext";
import { useToast } from "../components/ToastProvider";

export function OverviewPage() {
  const { region } = useRegion();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [correlations, setCorrelations] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    astraApi
      .getDashboard()
      .then((res) => setData(res as DashboardOverview))
      .catch((err) => setError(err.message));
    astraApi
      .getCrossModule()
      .then((res) => setCorrelations(res.correlations || []))
      .catch(() => {});
  }, []);

  if (error) {
    return (
      <div className="glass-panel p-6 text-[#D95C63] text-sm">
        Failed to load dashboard telemetry: {error}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="glass-panel p-6 text-[#2878C7] text-sm font-medium animate-pulse">
        Initializing ASTRA AI Mission Control Telemetry...
      </div>
    );
  }

  const markers: GlobeMarker[] = [
    ...data.summary.active_disasters.map((d) => ({
      id: `dis-${d.id}`,
      label: d.title,
      lat: d.latitude,
      lon: d.longitude,
      color: d.severity === "CRITICAL" ? "#D95C63" : "#E5AD43",
      detail: `${d.type.toUpperCase()} • ${d.severity} (${d.data_mode})`,
    })),
    ...data.summary.solar_plants.map((p) => ({
      id: `sol-${p.id}`,
      label: p.name,
      lat: p.latitude,
      lon: p.longitude,
      color: "#E5AD43",
      detail: `${p.capacity_mw} MW Solar Facility`,
    })),
    ...data.summary.air_quality_records.map((a, idx) => ({
      id: `aq-${idx}`,
      label: a.location,
      lat: a.latitude,
      lon: a.longitude,
      color: "#20A69A",
      detail: `Est. AQI ${a.estimated_aqi} (${a.data_mode})`,
    })),
  ];

  const totalSolarMw = data.summary.solar_plants.reduce((acc, p) => acc + p.capacity_mw, 0);
  const peakAqi = Math.max(...data.summary.air_quality_records.map((r) => r.estimated_aqi), 0);
  const criticalDisasters = data.summary.active_disasters.filter(
    (d) => d.severity === "CRITICAL" || d.severity === "HIGH"
  ).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] tracking-tight">
            Global Intelligence Overview
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Intelligence Beyond Earth. Insights for Our Planet. • Unified multi-domain Earth observation
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate("/earth-3d")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-[#172B43] text-xs font-semibold hover:border-[#2878C7] transition shadow-xs"
          >
            Full 3D Earth Explorer
            <ArrowRight className="w-3.5 h-3.5 text-[#2878C7]" />
          </button>
          <button
            onClick={async () => {
              await astraApi.exportReportPdf({
                location: region.label,
                module: "Unified Overview",
                risk_level: criticalDisasters > 0 ? "HIGH" : "MODERATE",
                summary_text: `Region: ${region.label}. Active Disasters: ${data.summary.active_disasters.length}, Solar Fleet: ${totalSolarMw} MW, Peak Est. AQI: ${peakAqi}, Alerts: ${data.alerts.length}.`,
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

      {/* 4 Clickable Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button onClick={() => navigate("/disaster")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Monitored Disasters
            </span>
            <div className="p-1.5 rounded-lg bg-[#D95C63]/12 text-[#D95C63]">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {data.summary.active_disasters.length} Events
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#D95C63] font-medium">{criticalDisasters} High/Critical</span>
            <ProvenanceBadge mode={data.summary.active_disasters[0]?.data_mode || "DEMO"} />
          </div>
        </button>

        <button onClick={() => navigate("/atmosphere")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Atmospheric Summary
            </span>
            <div className="p-1.5 rounded-lg bg-[#20A69A]/12 text-[#20A69A]">
              <Wind className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {data.summary.air_quality_records.length} Stations
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579]">Peak Est. AQI: {peakAqi}</span>
            <ProvenanceBadge mode={data.summary.air_quality_records[0]?.data_mode || "DEMO"} />
          </div>
        </button>

        <button onClick={() => navigate("/energy")} className="glass-panel-gold p-4 text-left hover:border-[#E5AD43] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Solar Fleet Capacity
            </span>
            <div className="p-1.5 rounded-lg bg-[#E5AD43]/20 text-[#9E6E12]">
              <CloudSun className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0868C5]">{totalSolarMw} MW</div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579]">{data.summary.solar_plants.length} Grid Plants</span>
            <ProvenanceBadge mode="AI_PREDICTION" />
          </div>
        </button>

        <button onClick={() => navigate("/space")} className="glass-panel p-4 text-left hover:border-[#2878C7] transition cursor-pointer">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">
              Space Weather Summary
            </span>
            <div className="p-1.5 rounded-lg bg-[#2878C7]/12 text-[#2878C7]">
              <Orbit className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#172B43]">
            {data.summary.space_weather.length} Events
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#536579] truncate">
              {data.summary.space_weather[0]?.title || "Nominal solar flux"}
            </span>
            <ProvenanceBadge mode={data.summary.space_weather[0]?.data_mode || "DEMO"} />
          </div>
        </button>
      </div>

      {/* High-Res CesiumJS 3D Earth Preview + Active Intelligence Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#172B43]">
                High-Resolution 3D Earth Observation Preview
              </h2>
              <p className="text-[11px] text-[#536579]">
                Progressive Esri World Imagery + LEO Satellite Orbits + Active Telemetry Markers
              </p>
            </div>
            <ProvenanceBadge mode="LIVE" />
          </div>
          <ErrorBoundary fallbackTitle="3D Earth Preview Recovery">
            <EarthGlobe3D
              markers={markers}
              flyToTarget={{ lat: region.lat, lon: region.lon, altitudeMeters: region.alt, name: region.label }}
              heightClass="h-[410px]"
            />
          </ErrorBoundary>
        </div>

        <div className="glass-panel p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#E5AD43]" />
              Active Intelligence Alerts
            </h2>
            <span className="text-[11px] font-mono text-[#536579]">{data.alerts.length} Active</span>
          </div>
          <div className="space-y-3 overflow-y-auto flex-1 pr-1">
            {data.alerts.map((al) => (
              <div key={al.id} className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#2878C7]">
                    {al.module}
                  </span>
                  <ProvenanceBadge mode={al.data_mode} />
                </div>
                <div className="text-xs font-semibold text-[#172B43] mt-1">{al.title}</div>
                <p className="text-[11px] text-[#536579] mt-1 leading-relaxed">{al.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cross-Domain Cascade Intelligence (Impact Chain) */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#20A69A]" />
            Cross-Domain Cascade Intelligence (Impact Chain)
          </h2>
          <ProvenanceBadge mode="AI_PREDICTION" />
        </div>

        {/* Visual Impact Chain */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          <button
            onClick={() => navigate("/disaster")}
            className="p-4 rounded-xl bg-[#D95C63]/8 border border-[#D95C63]/30 text-left hover:border-[#D95C63] transition"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#D95C63]">
              1. Trigger • Disaster AI
            </div>
            <div className="text-xs font-bold text-[#172B43] mt-1">
              Wildfire / Dust Plume Detected
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              Thermal anomaly & aerosol plume advection tracked across Central/Western India.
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
              +42% Downwind PM₂.₅ Spike
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              AOD exceeds 0.58; vulnerable group health advisory & traffic curtailment triggered.
            </p>
          </button>

          <button
            onClick={() => navigate("/energy")}
            className="p-4 rounded-xl bg-[#2878C7]/8 border border-[#2878C7]/30 text-left hover:border-[#2878C7] transition"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0868C5]">
              3. Grid Impact • Solar & Energy AI
            </div>
            <div className="text-xs font-bold text-[#172B43] mt-1">
              -18% Solar Irradiance Drop
            </div>
            <p className="text-[11px] text-[#536579] mt-1">
              DSM commitment shifted below P50; BESS pre-charge prevents grid imbalance penalties.
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {correlations.map((c) => (
            <div key={String(c.id)} className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#2878C7]">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#20A69A]" />
                  {(c.modules as string[])?.join(" × ").toUpperCase()}
                </span>
                <span className="text-[#1D7D59]">Conf: {Math.round(Number(c.confidence) * 100)}%</span>
              </div>
              <div className="text-xs font-bold text-[#172B43] mt-2">{String(c.title)}</div>
              <p className="text-[11px] text-[#536579] mt-1.5 leading-relaxed">{String(c.evidence)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
