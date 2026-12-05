import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChevronDown,
  ChevronUp,
  Download,
  HeartPulse,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
  Wind,
} from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ModelPredictionResponse } from "../../types/astra";
import { generateAstraReport } from "../../utils/generateAstraReport";

const CITIES = [
  { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Pune", lat: 18.5204, lon: 73.8567 },
  { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { name: "London", lat: 51.5072, lon: -0.1276 },
  { name: "Los Angeles", lat: 34.0522, lon: -118.2437 },
];

type InterventionId = "none" | "odd_even" | "industrial_cap" | "dust_control";

const INTERVENTIONS: Record<InterventionId, { label: string; reduction: number; note: string }> = {
  none: { label: "Baseline (No Policy)", reduction: 0, note: "Current emission trajectory" },
  odd_even: { label: "Odd-Even Traffic (-22%)", reduction: 0.22, note: "Peak-hour vehicular NOx & PM reduction" },
  industrial_cap: { label: "Industrial Cap -30%", reduction: 0.3, note: "Stack scrubbing & thermal plant curtailment" },
  dust_control: { label: "Construction Halt (-18%)", reduction: 0.18, note: "Anti-smog misting & C&D dust halt" },
};

function getHealthGuidance(aqi: number) {
  if (aqi > 200) {
    return {
      level: "SEVERE / VERY UNHEALTHY",
      color: "text-[#D95C63]",
      schoolBadge: "SCHOOL CLOSURE & CONSTRUCTION HALT RECOMMENDED",
      general: "Avoid all outdoor exertion; keep windows sealed and run HEPA filtration.",
      vulnerable: "Children, elderly, and cardiopulmonary patients must stay indoors; keep rescue inhalers accessible.",
      workers: "Suspend non-essential outdoor construction; mandate N95/FFP2 respirators for essential crews.",
    };
  }
  if (aqi > 150) {
    return {
      level: "UNHEALTHY",
      color: "text-[#D95C63]",
      schoolBadge: null,
      general: "Limit prolonged outdoor physical activity; prefer indoor transit.",
      vulnerable: "Children & elderly should avoid outdoor sports and morning/evening peaks.",
      workers: "Rotate outdoor shifts every 90 minutes and provide N95 masks.",
    };
  }
  if (aqi > 100) {
    return {
      level: "MODERATE / SENSITIVE",
      color: "text-[#9E6E12]",
      schoolBadge: null,
      general: "Normal outdoor activity acceptable; watch for mild respiratory irritation.",
      vulnerable: "Asthmatic children & elderly should reduce prolonged heavy exertion.",
      workers: "Standard hydration & dust-mask protocol near roadways.",
    };
  }
  return {
    level: "GOOD / SATISFACTORY",
    color: "text-[#1D7D59]",
    schoolBadge: null,
    general: "Air quality is satisfactory; normal outdoor activities are safe.",
    vulnerable: "No restrictions required for sensitive groups.",
    workers: "Normal outdoor operations permitted.",
  };
}

export function AtmospherePage() {
  const [observations, setObservations] = useState<Array<Record<string, unknown>>>([]);
  const [selectedCity, setSelectedCity] = useState(CITIES[0]);
  const [cityQuery, setCityQuery] = useState("");
  const [liveAq, setLiveAq] = useState<any>(null);
  const [showSimulator, setShowSimulator] = useState(false);
  const [intervention, setIntervention] = useState<InterventionId>("none");
  const [form, setForm] = useState({
    location_name: "Mumbai",
    latitude: 19.076,
    longitude: 72.8777,
    no2_ug_m3: 46,
    so2_ug_m3: 18,
    hcho_ug_m3: 11,
    aod_550: 0.56,
    temperature_c: 29,
    humidity_pct: 60,
    wind_speed_ms: 3.4,
  });
  const [result, setResult] = useState<ModelPredictionResponse<any> | null>(null);
  const [loading, setLoading] = useState(false);

  const syncLiveCity = async (city = selectedCity) => {
    setSelectedCity(city);
    setLoading(true);
    try {
      const live: any = await astraApi.getLiveAtmosphere(city.lat, city.lon, city.name);
      setLiveAq(live);
      const updated = {
        ...form,
        location_name: city.name,
        latitude: city.lat,
        longitude: city.lon,
        no2_ug_m3: Math.round(live.current.no2 || 34),
        so2_ug_m3: Math.round(live.current.so2 || 12),
        aod_550: Number(Math.min(1.8, Math.max(0.15, (live.current.pm2_5 || 40) / 95)).toFixed(2)),
        temperature_c: Math.round(live.current.temperature_c || 28),
        humidity_pct: Math.round(live.current.humidity_pct || 58),
        wind_speed_ms: Number(live.current.wind_speed_ms || 3.5),
      };
      setForm(updated);
      const pred = (await astraApi.predictAtmosphere(updated)) as ModelPredictionResponse<any>;
      setResult(pred);
    } catch {
      await runPrediction();
    } finally {
      setLoading(false);
    }
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityQuery.trim();
    if (!q) return;
    try {
      const resp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`);
      const data = await resp.json();
      if (data?.results?.[0]) {
        const hit = data.results[0];
        await syncLiveCity({ name: hit.name, lat: hit.latitude, lon: hit.longitude });
        setCityQuery("");
        return;
      }
    } catch {
      // Fallback if offline
    }
    const localMatch = CITIES.find((c) => c.name.toLowerCase().includes(q.toLowerCase()));
    if (localMatch) await syncLiveCity(localMatch);
  };

  useEffect(() => {
    astraApi.getAtmosphereObservations().then((res: any) => setObservations(res.observations || []));
    syncLiveCity(CITIES[0]);
  }, []);

  const runPrediction = async () => {
    setLoading(true);
    try {
      const res = (await astraApi.predictAtmosphere(form)) as ModelPredictionResponse<any>;
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  const activeAqi = liveAq?.current?.us_aqi ?? result?.prediction?.estimated_aqi ?? 110;
  const effectiveAqi = Math.round(activeAqi * (1 - INTERVENTIONS[intervention].reduction));
  const guidance = getHealthGuidance(effectiveAqi);

  const forecastCurve = (result?.prediction?.forecast_24h || []).map((pt: any) => {
    const factor = 1 - INTERVENTIONS[intervention].reduction * Math.min(1, pt.hour_offset / 8);
    return {
      ...pt,
      policy_pm25: Number((pt.predicted_pm25 * factor).toFixed(2)),
    };
  });

  // Dynamic source attribution based on city pollutant profile
  const no2Share = Math.min(48, Math.max(24, Math.round((form.no2_ug_m3 / (form.no2_ug_m3 + form.so2_ug_m3 + 25)) * 68)));
  const indShare = Math.min(36, Math.max(16, Math.round((form.so2_ug_m3 / (form.no2_ug_m3 + form.so2_ug_m3 + 20)) * 55)));
  const dustShare = Math.max(12, Math.round((100 - no2Share - indShare) * 0.6));
  const bioShare = Math.max(6, 100 - no2Share - indShare - dustShare);

  const featData = result
    ? Object.entries(result.feature_importance).map(([name, val]) => ({
        feature: name.replace("_ug_m3", "").replace("_pct", "").replace("_ms", ""),
        importance: Math.round(val * 100),
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* Header & City Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Wind className="w-6 h-6 text-[#20A69A]" />
            Atmosphere AI — Real-Time Health & Policy Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Live Open-Meteo AQI sync + satellite dispersion modeling, vulnerable group advisories & policy simulation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleCitySearch} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search any city..."
                className="bg-white border border-[#D8E1EB] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#172B43] w-40 focus:outline-none focus:border-[#2878C7]"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-[#2878C7] text-white text-xs font-semibold hover:bg-[#0868C5]"
            >
              Go
            </button>
          </form>
          <button
            onClick={() =>
              generateAstraReport({
                moduleName: "Atmosphere AI",
                reportTitle: `${selectedCity.name} Air Quality & Policy Briefing`,
                statusLabel: guidance.level,
                location: selectedCity.name,
                coordinates: `${selectedCity.lat.toFixed(4)}°, ${selectedCity.lon.toFixed(4)}°`,
                providers: [liveAq ? "Open-Meteo Air Quality" : "ASTRA Atmosphere ML"],
                kpis: [
                  { label: "Live US AQI", value: `${activeAqi}`, sub: guidance.level },
                  { label: "Post-Policy AQI", value: `${effectiveAqi}`, sub: "Simulated intervention" },
                  {
                    label: "PM2.5 / NO2",
                    value: `${liveAq?.current?.pm2_5 ?? result?.prediction?.estimated_pm25 ?? "--"} / ${form.no2_ug_m3}`,
                    sub: "ug/m3",
                  },
                  {
                    label: "Primary Source",
                    value: `Vehicular ${no2Share}%`,
                    sub: `Industrial ${indShare}% | Dust ${dustShare}%`,
                  },
                ],
                tables: [
                  {
                    title: "24-Hour PM2.5 Dispersion & Policy Forecast",
                    head: ["Hour Offset", "Baseline PM2.5 (ug/m3)", "Post-Intervention PM2.5 (ug/m3)"],
                    body: forecastCurve.slice(0, 12).map((pt: any) => [
                      `+${pt.hour_offset}h`,
                      pt.predicted_pm25,
                      pt.policy_pm25,
                    ]),
                  },
                ],
                recommendations: [guidance.general, guidance.vulnerable, guidance.workers],
                advisoryTitle: "Health & Vulnerable Group Advisory",
                advisoryText: `${selectedCity.name} live US AQI is ${activeAqi} (adjusted to ${effectiveAqi} under active policy). ${guidance.general}`,
                filenamePrefix: `astra-atmosphere-${selectedCity.name}`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
          >
            <Download className="w-3.5 h-3.5 text-[#2878C7]" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* City Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {CITIES.map((c) => (
          <button
            key={c.name}
            onClick={() => syncLiveCity(c)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              selectedCity.name === c.name
                ? "bg-[#2878C7] text-white border-[#0868C5] shadow-xs"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
            }`}
          >
            {c.name}
          </button>
        ))}
        <button
          onClick={() => syncLiveCity(selectedCity)}
          className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#20A69A] ${loading ? "animate-spin" : ""}`} />
          Sync Live Telemetry
        </button>
      </div>

      {/* Top Live Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Live US AQI", val: activeAqi, sub: selectedCity.name, accent: "text-[#0868C5]" },
          { label: "Post-Policy AQI", val: effectiveAqi, sub: INTERVENTIONS[intervention].label, accent: "text-[#20A69A]" },
          { label: "PM₂.₅ (µg/m³)", val: liveAq?.current?.pm2_5 ?? result?.prediction?.estimated_pm25 ?? "--", sub: "Fine Particulate", accent: "text-[#172B43]" },
          { label: "PM₁₀ (µg/m³)", val: liveAq?.current?.pm10 ?? "--", sub: "Coarse Dust", accent: "text-[#172B43]" },
          { label: "NO₂ / O₃", val: `${form.no2_ug_m3} / ${Math.round(liveAq?.current?.ozone ?? 42)}`, sub: "µg/m³", accent: "text-[#172B43]" },
          { label: "Wind Speed", val: `${form.wind_speed_ms} m/s`, sub: `${form.temperature_c}°C • ${form.humidity_pct}% RH`, accent: "text-[#269B70]" },
        ].map((k) => (
          <div key={k.label} className="glass-panel p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#536579]">{k.label}</div>
            <div className={`text-xl font-display font-bold mt-1 ${k.accent}`}>{k.val}</div>
            <div className="text-[10px] text-[#536579] truncate mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Health & Vulnerable Group Advisory + Source Attribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-[#D95C63]" />
              Public Health & Vulnerable Group Advisory
            </h2>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold ${guidance.color}`}>{guidance.level}</span>
              <ProvenanceBadge mode={liveAq?.data_mode || "LIVE"} />
            </div>
          </div>

          {guidance.schoolBadge && (
            <div className="p-3 rounded-xl bg-[#D95C63]/12 border border-[#D95C63]/40 text-xs font-bold text-[#D95C63] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {guidance.schoolBadge}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#172B43] mb-1">General Public</div>
              <p className="text-[#536579] leading-relaxed">{guidance.general}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#0868C5] mb-1">Children & Elderly</div>
              <p className="text-[#536579] leading-relaxed">{guidance.vulnerable}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#9E6E12] mb-1">Outdoor Workers</div>
              <p className="text-[#536579] leading-relaxed">{guidance.workers}</p>
            </div>
          </div>
        </div>

        {/* Source Attribution & Policy Intervention */}
        <div className="glass-panel p-5 space-y-3.5">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Pollution Source Attribution</h2>
          <div className="space-y-2 text-xs">
            {[
              ["Vehicular Exhaust", no2Share, "bg-[#2878C7]"],
              ["Industrial / Thermal", indShare, "bg-[#D95C63]"],
              ["Construction & Road Dust", dustShare, "bg-[#E5AD43]"],
              ["Biomass / Secondary", bioShare, "bg-[#20A69A]"],
            ].map(([name, pct, barCls]) => (
              <div key={String(name)}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#536579]">{name}</span>
                  <span className="font-mono font-semibold text-[#172B43]">{pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#D8E1EB]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#536579] mb-2">
              Simulate Policy Intervention
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(INTERVENTIONS) as InterventionId[]).map((id) => (
                <button
                  key={id}
                  onClick={() => setIntervention(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border text-left transition ${
                    intervention === id
                      ? "bg-[#20A69A] text-white border-[#17877D]"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#20A69A]"
                  }`}
                >
                  {INTERVENTIONS[id].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 24h Policy Forecast + Feature Importance */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-display font-bold text-[#172B43]">
                24h PM₂.₅ Dispersion & Policy Impact Forecast
              </h3>
              <ProvenanceBadge mode="AI_PREDICTION" />
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecastCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="hour_offset" stroke="#536579" fontSize={10} tickFormatter={(v) => `+${v}h`} />
                  <YAxis stroke="#536579" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                  <Area type="monotone" dataKey="predicted_pm25" stroke="#94A3B8" fill="#94A3B8" fillOpacity={0.14} name="Baseline PM2.5" />
                  <Area type="monotone" dataKey="policy_pm25" stroke="#2878C7" fill="#20A69A" fillOpacity={0.25} name="With Intervention" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel p-5">
            <h3 className="text-sm font-display font-bold text-[#172B43] mb-3">
              Model Explainability (Feature Importance %)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={featData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis type="number" stroke="#536579" fontSize={10} />
                  <YAxis dataKey="feature" type="category" stroke="#536579" fontSize={10} width={75} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                  <Bar dataKey="importance" fill="#2878C7" radius={[0, 6, 6, 0]} name="Importance %" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible What-If Policy Simulator */}
      <div className="glass-panel p-4">
        <button
          onClick={() => setShowSimulator((s) => !s)}
          className="w-full flex items-center justify-between text-xs font-bold text-[#172B43]"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2878C7]" />
            What-If Policy & Satellite Column Simulator (Manual Overrides)
          </span>
          {showSimulator ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showSimulator && (
          <div className="mt-4 pt-4 border-t border-[#D8E1EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["NO₂ (µg/m³)", "no2_ug_m3", 1, 150],
              ["SO₂ (µg/m³)", "so2_ug_m3", 1, 100],
              ["HCHO (µg/m³)", "hcho_ug_m3", 1, 60],
              ["AOD (550nm)", "aod_550", 0.05, 2.0],
              ["Wind Speed (m/s)", "wind_speed_ms", 0.5, 20],
            ].map(([label, key, min, max]) => (
              <div key={String(key)}>
                <div className="flex justify-between text-xs text-[#536579] mb-1">
                  <span>{label}</span>
                  <span className="font-mono font-semibold text-[#0868C5]">{(form as any)[String(key)]}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  step={key === "aod_550" ? 0.02 : 1}
                  value={(form as any)[String(key)]}
                  onChange={(e) => setForm({ ...form, [String(key)]: Number(e.target.value) })}
                  className="w-full accent-[#2878C7]"
                />
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button
                onClick={runPrediction}
                className="px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Recalculate What-If Scenario
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Map & Stations */}
      <div className="glass-panel p-5">
        <h2 className="text-sm font-display font-bold text-[#172B43] mb-3">Atmospheric Monitoring Footprint</h2>
        <GeoIntelMap
          heightClass="h-[250px]"
          center={[selectedCity.lon, selectedCity.lat]}
          zoom={3.6}
          markers={[
            {
              id: "selected-city",
              title: `${selectedCity.name} (${liveAq?.data_mode || "LIVE"})`,
              subtitle: `US AQI ${activeAqi} • PM2.5 ${liveAq?.current?.pm2_5 ?? "--"}`,
              latitude: selectedCity.lat,
              longitude: selectedCity.lon,
              color: activeAqi > 150 ? "#D95C63" : "#0868C5",
            },
            ...observations.map((o: any) => ({
              id: o.id,
              title: o.location_name,
              subtitle: `Est. AQI ${o.estimated_aqi} (${o.data_mode})`,
              latitude: o.latitude,
              longitude: o.longitude,
              color: o.estimated_aqi > 150 ? "#D95C63" : "#20A69A",
            })),
          ]}
        />
      </div>
    </div>
  );
}
