import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  Compass,
  Download,
  Radio,
  RefreshCw,
  Satellite,
  ShieldAlert,
  Sun,
  Zap,
} from "lucide-react";
import { generateAstraReport } from "../../utils/generateAstraReport";
import {
  fetchLiveSpaceWeather,
  type LiveSpaceWeatherData,
} from "./spaceWeatherLiveApi";

const SDO_WAVELENGTHS = [
  {
    id: "0193",
    label: "AIA 193 Å (Coronal Holes / Wind)",
    url: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0193.jpg",
  },
  {
    id: "0131",
    label: "AIA 131 Å (Solar Flares)",
    url: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0131.jpg",
  },
  {
    id: "HMIB",
    label: "HMI Magnetogram (Sunspots)",
    url: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_HMIB.jpg",
  },
] as const;

const AURORA_HEMISPHERES = [
  {
    id: "north",
    label: "Northern Hemisphere",
    url: "https://services.swpc.noaa.gov/images/aurora-forecast-northern-hemisphere.jpg",
  },
  {
    id: "south",
    label: "Southern Hemisphere",
    url: "https://services.swpc.noaa.gov/images/aurora-forecast-southern-hemisphere.jpg",
  },
] as const;

function scaleBadgeStyle(scale: number): string {
  if (scale >= 4) return "bg-[#D95C63]/15 border-[#D95C63]/40 text-[#B4232C]";
  if (scale >= 2) return "bg-amber-500/15 border-amber-500/40 text-amber-800";
  if (scale === 1) return "bg-yellow-500/15 border-yellow-500/40 text-yellow-800";
  return "bg-[#269B70]/12 border-[#269B70]/35 text-[#1D7D59]";
}

function kpBarColor(kp: number): string {
  if (kp >= 5) return "#D95C63";
  if (kp >= 4) return "#E5AD43";
  return "#269B70";
}

export function SpaceWeatherPage() {
  const [data, setData] = useState<LiveSpaceWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncNonce, setSyncNonce] = useState(() => Date.now());
  const [sdoId, setSdoId] = useState<(typeof SDO_WAVELENGTHS)[number]["id"]>("0193");
  const [auroraHemi, setAuroraHemi] = useState<(typeof AURORA_HEMISPHERES)[number]["id"]>("north");
  const [sdoHealthy, setSdoHealthy] = useState(true);
  const [auroraHealthy, setAuroraHealthy] = useState(true);

  const loadFeeds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLiveSpaceWeather();
      setData(res);
      setSyncNonce(Date.now());
      setSdoHealthy(true);
      setAuroraHealthy(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeeds();
  }, [loadFeeds]);

  const activeSdo = SDO_WAVELENGTHS.find((w) => w.id === sdoId) || SDO_WAVELENGTHS[0];
  const activeAurora =
    AURORA_HEMISPHERES.find((h) => h.id === auroraHemi) || AURORA_HEMISPHERES[0];

  const kp = data?.latestKp ?? null;
  const bz = data?.imfBz ?? null;
  const speed = data?.solarWindSpeed ?? null;
  const flareLetter = data?.flareLetter ?? null;

  const leoStatus =
    kp == null
      ? "Unavailable"
      : kp >= 5 || (speed ?? 0) >= 600
      ? "Elevated Drag"
      : kp >= 4
      ? "Watch"
      : "Nominal";

  const gnssStatus =
    flareLetter == null && kp == null
      ? "Unavailable"
      : flareLetter === "X" || flareLetter === "M" || (kp ?? 0) >= 5
      ? "HF / GNSS Disruption Risk"
      : (kp ?? 0) >= 4 || (bz ?? 0) < -5
      ? "Scintillation Watch"
      : "Nominal";

  const gicStatus =
    kp == null
      ? "Unavailable"
      : kp >= 6 || ((kp ?? 0) >= 5 && (bz ?? 0) < -8)
      ? "High-Lat GIC Alert"
      : kp >= 4
      ? "Minor GIC Activity"
      : "Quiet";

  const handleExportPdf = () => {
    if (!data) return;
    generateAstraReport({
      moduleName: "Space Weather & Geomagnetic Intelligence",
      reportTitle: "Live NOAA SWPC & NASA SDO Heliophysics Briefing",
      statusLabel: data.leoRiskLevel || "LIVE MONITORING",
      location: "Sun–Earth L1 / Magnetosphere",
      providers: [
        "NOAA SWPC Kp & Scales",
        "DSCOVR Solar Wind & IMF",
        "GOES X-Ray Flux",
        "NASA SDO Live Imagery",
      ],
      kpis: [
        {
          label: "Planetary Kp Index",
          value: data.latestKp != null ? `${data.latestKp}` : "Unavailable",
          sub: data.kpCategory,
        },
        {
          label: "Solar Wind Plasma",
          value: data.solarWindSpeed != null ? `${data.solarWindSpeed} km/s` : "Unavailable",
          sub: data.solarWindDensity != null ? `Density: ${data.solarWindDensity} p/cm³` : undefined,
        },
        {
          label: "IMF Bz / Bt",
          value: data.imfBz != null ? `${data.imfBz} nT` : "Unavailable",
          sub: data.imfBt != null ? `Total Bt: ${data.imfBt} nT` : undefined,
        },
        {
          label: "GOES X-Ray Flare",
          value: data.flareClass || "Unavailable",
          sub: data.auroraLatDeg != null ? `Aurora Limit: ${data.auroraLatDeg}°` : undefined,
        },
      ],
      tables: [
        {
          title: "Operational Impact Matrix",
          head: ["Infrastructure Domain", "Live Status", "Key Driver"],
          body: [
            [
              "LEO Satellites & ISS (Drag & Charging)",
              leoStatus,
              `Kp ${kp ?? "—"} • Wind ${speed ?? "—"} km/s`,
            ],
            [
              "GNSS / GPS & Aviation HF Radio",
              gnssStatus,
              `Flare ${data.flareClass ?? "—"} • R${data.scales?.r.scale ?? 0}`,
            ],
            [
              "High-Latitude Power Grids (GIC Risk)",
              gicStatus,
              `G${data.scales?.g.scale ?? 0} • Bz ${bz ?? "—"} nT`,
            ],
          ],
        },
        {
          title: "Latest NOAA SWPC Official Alerts",
          head: ["Issue Time (UTC)", "Code", "Summary"],
          body:
            data.alerts.length > 0
              ? data.alerts.map((a) => [a.issueTime, a.productId, a.summary.slice(0, 120)])
              : [["—", "NONE", "No active SWPC alert bulletins returned"]],
        },
      ],
      filenamePrefix: "astra-space-weather-live",
    });
  };

  const anyLive =
    data &&
    (data.providerHealth.kpAndScales ||
      data.providerHealth.solarWindAndImf ||
      data.providerHealth.goesXray);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sun className="w-6 h-6 text-[#E5AD43]" />
            Space Weather & Geomagnetic Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live NOAA SWPC Kp, DSCOVR L1 Solar Wind / IMF, GOES X-Ray Flux, NOAA Scales & NASA SDO Observatory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              anyLive
                ? "bg-[#269B70]/12 border-[#269B70]/40 text-[#1D7D59]"
                : "bg-amber-500/12 border-amber-500/40 text-amber-800"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                anyLive ? "bg-[#269B70] animate-pulse" : "bg-amber-500"
              }`}
            />
            {anyLive ? "LIVE" : loading ? "SYNCING" : "UNAVAILABLE"}
          </span>

          <button
            type="button"
            onClick={loadFeeds}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] disabled:opacity-60 text-white text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync SWPC
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] disabled:opacity-50 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* NOAA Space Weather Scales Strip (Live) */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#536579]">
          Live NOAA Space Weather Scales
        </span>
        {data?.scales ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-3 py-1 rounded-full font-semibold border ${scaleBadgeStyle(
                data.scales.r.scale
              )}`}
            >
              R-Scale (Radio Blackouts): R{data.scales.r.scale} ({data.scales.r.text})
            </span>
            <span
              className={`px-3 py-1 rounded-full font-semibold border ${scaleBadgeStyle(
                data.scales.s.scale
              )}`}
            >
              S-Scale (Solar Radiation): S{data.scales.s.scale} ({data.scales.s.text})
            </span>
            <span
              className={`px-3 py-1 rounded-full font-semibold border ${scaleBadgeStyle(
                data.scales.g.scale
              )}`}
            >
              G-Scale (Geomagnetic): G{data.scales.g.scale} ({data.scales.g.text})
            </span>
          </div>
        ) : (
          <span className="text-xs text-[#536579]">
            {loading ? "Loading NOAA R/S/G scales..." : "Live Feed Unavailable — Retry"}
          </span>
        )}
      </div>

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Live Planetary Kp Index</div>
          {data?.latestKp != null ? (
            <>
              <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
                {data.latestKp}
              </div>
              <div className="text-[11px] font-medium text-[#536579] mt-0.5">
                {data.kpCategory}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Solar Wind Speed & Density</div>
          {data?.solarWindSpeed != null ? (
            <>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                {data.solarWindSpeed} <span className="text-xs font-normal">km/s</span>
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">
                Density: {data.solarWindDensity ?? "—"} p/cm³
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            bz != null && bz < -5
              ? "bg-[#D95C63]/10 border-[#D95C63]/40"
              : "glass-panel"
          }`}
        >
          <div className="text-[11px] text-[#536579]">IMF Magnetic Field (Bz / Bt)</div>
          {data?.imfBz != null ? (
            <>
              <div
                className={`text-2xl font-display font-bold mt-1 ${
                  data.imfBz < -5 ? "text-[#B4232C]" : "text-[#172B43]"
                }`}
              >
                {data.imfBz > 0 ? `+${data.imfBz}` : data.imfBz}{" "}
                <span className="text-xs font-normal">nT</span>
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">
                Total Bt: {data.imfBt ?? "—"} nT {data.imfBz < -5 ? "• Southward Coupling" : ""}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">GOES X-Ray Flare Class</div>
          {data?.flareClass ? (
            <>
              <div
                className={`text-2xl font-display font-bold mt-1 ${
                  data.flareLetter === "X" || data.flareLetter === "M"
                    ? "text-[#D95C63]"
                    : "text-[#E5AD43]"
                }`}
              >
                {data.flareClass}
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">
                0.1–0.8 nm: {data.flareFlux?.toExponential(1)} W/m²
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Aurora Equatorward Limit</div>
          {data?.auroraLatDeg != null ? (
            <>
              <div className="text-2xl font-display font-bold text-[#20A69A] mt-1">
                {data.auroraLatDeg}°
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">Geomagnetic Latitude</div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            data?.leoRiskLevel === "SEVERE GNSS/HF DISRUPTION"
              ? "bg-[#D95C63]/12 border-[#D95C63]/40"
              : data?.leoRiskLevel === "ELEVATED DRAG"
              ? "glass-panel-gold"
              : "glass-panel"
          }`}
        >
          <div className="text-[11px] text-[#536579]">LEO Drag, GNSS & HF Risk</div>
          {data?.leoRiskLevel ? (
            <>
              <div
                className={`text-sm font-display font-bold mt-1.5 leading-snug ${
                  data.leoRiskLevel === "SEVERE GNSS/HF DISRUPTION"
                    ? "text-[#B4232C]"
                    : data.leoRiskLevel === "ELEVATED DRAG"
                    ? "text-[#9E6E12]"
                    : "text-[#1D7D59]"
                }`}
              >
                {data.leoRiskLevel}
              </div>
              <div className="text-[10px] text-[#536579] mt-1">
                Computed from live Kp, Bz & X-Ray
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadFeeds}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>
      </div>

      {/* Live NASA SDO Solar Observatory & NOAA OVATION Aurora Oval Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Sun className="w-4 h-4 text-[#E5AD43]" />
              Live NASA SDO Sun Monitor
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {SDO_WAVELENGTHS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setSdoHealthy(true);
                    setSdoId(w.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition ${
                    sdoId === w.id
                      ? "bg-[#10243A] border-[#10243A] text-white"
                      : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl overflow-hidden bg-[#04070E] border border-[#D8E1EB] flex items-center justify-center min-h-[280px]">
            {sdoHealthy ? (
              <img
                src={`${activeSdo.url}?t=${syncNonce}`}
                alt={activeSdo.label}
                onLoad={() => setSdoHealthy(true)}
                onError={() => setSdoHealthy(false)}
                className="w-full max-h-[320px] object-contain"
              />
            ) : (
              <div className="p-6 text-center text-xs text-slate-300 space-y-2">
                <div>NASA SDO live feed unavailable right now.</div>
                <button
                  type="button"
                  onClick={() => {
                    setSdoHealthy(true);
                    setSyncNonce(Date.now());
                  }}
                  className="px-3 py-1 rounded-lg bg-[#2878C7] text-white font-semibold"
                >
                  Retry SDO Image
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#20A69A]" />
              Live NOAA OVATION Aurora Oval Forecast
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {AURORA_HEMISPHERES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setAuroraHealthy(true);
                    setAuroraHemi(h.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition ${
                    auroraHemi === h.id
                      ? "bg-[#20A69A] border-[#17877D] text-white"
                      : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#20A69A]"
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl overflow-hidden bg-[#04070E] border border-[#D8E1EB] flex items-center justify-center min-h-[280px]">
            {auroraHealthy ? (
              <img
                src={`${activeAurora.url}?t=${syncNonce}`}
                alt={activeAurora.label}
                onLoad={() => setAuroraHealthy(true)}
                onError={() => setAuroraHealthy(false)}
                className="w-full max-h-[320px] object-contain"
              />
            ) : (
              <div className="p-6 text-center text-xs text-slate-300 space-y-2">
                <div>NOAA OVATION Aurora imagery unavailable right now.</div>
                <button
                  type="button"
                  onClick={() => {
                    setAuroraHealthy(true);
                    setSyncNonce(Date.now());
                  }}
                  className="px-3 py-1 rounded-lg bg-[#20A69A] text-white font-semibold"
                >
                  Retry Aurora Image
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Dual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Live Planetary K-Index (Last 48h, 3-Hour NOAA Bins)
            </h2>
            <span className="text-[10px] font-mono text-[#536579]">
              Green &lt;4 • Amber 4 • Red ≥5
            </span>
          </div>
          {data?.kpSeries?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.kpSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="time" stroke="#536579" fontSize={10} />
                  <YAxis domain={[0, 9]} stroke="#536579" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#D8E1EB",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine y={5} stroke="#D95C63" strokeDasharray="4 4" />
                  <Bar dataKey="kp" name="Planetary Kp" radius={[4, 4, 0, 0]}>
                    {data.kpSeries.map((entry, idx) => (
                      <Cell key={`kp-${idx}`} fill={kpBarColor(entry.kp)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-center text-xs text-[#536579]">
              {loading ? "Loading live NOAA Kp telemetry..." : "Live Feed Unavailable — Retry"}
            </div>
          )}
        </div>

        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Live Solar Wind Speed (km/s) & IMF Bz (nT) — Last 24h
            </h2>
            <span className="text-[10px] font-mono text-[#536579]">DSCOVR L1</span>
          </div>
          {data?.windChartSeries?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.windChartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="time" stroke="#536579" fontSize={10} />
                  <YAxis
                    yAxisId="left"
                    stroke="#2878C7"
                    fontSize={10}
                    domain={["auto", "auto"]}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#D95C63"
                    fontSize={10}
                    domain={[-20, 20]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#D8E1EB",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine yAxisId="right" y={-5} stroke="#D95C63" strokeDasharray="3 3" />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="speed"
                    stroke="#2878C7"
                    strokeWidth={2}
                    dot={false}
                    name="Solar Wind (km/s)"
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="bz"
                    stroke="#D95C63"
                    strokeWidth={1.8}
                    dot={false}
                    connectNulls
                    name="IMF Bz (nT)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-center text-xs text-[#536579]">
              {loading ? "Loading live DSCOVR plasma & IMF..." : "Live Feed Unavailable — Retry"}
            </div>
          )}
        </div>
      </div>

      {/* Operational Impact Matrix + Official SWPC Alert Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#2878C7]" />
            Operational Impact Matrix (Live Telemetry Derived)
          </h2>

          <div className="glass-panel p-4 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#2878C7]/12 text-[#2878C7]">
              <Satellite className="w-4 h-4" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#172B43]">
                  LEO Satellites & ISS (Thermospheric Drag & Charging)
                </span>
                <span className="font-semibold text-[#0868C5]">{leoStatus}</span>
              </div>
              <p className="text-[#536579] mt-1">
                Kp {kp ?? "—"} & solar wind {speed ?? "—"} km/s{" "}
                {kp != null && kp >= 5
                  ? "increase thermospheric heating and orbital decay on 350–550 km LEO shells."
                  : "keep upper-atmosphere density within baseline drag tolerances."}
              </p>
            </div>
          </div>

          <div className="glass-panel p-4 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#E5AD43]/15 text-[#9E6E12]">
              <Radio className="w-4 h-4" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#172B43]">
                  GNSS / GPS Navigation & Aviation HF Radio
                </span>
                <span className="font-semibold text-[#9E6E12]">{gnssStatus}</span>
              </div>
              <p className="text-[#536579] mt-1">
                GOES X-Ray Class {data?.flareClass ?? "—"} (R{data?.scales?.r.scale ?? 0}){" "}
                {flareLetter === "X" || flareLetter === "M"
                  ? "elevates dayside D-layer absorption and polar-route HF attenuation."
                  : "indicates stable ionospheric TEC and clear trans-polar HF propagation."}
              </p>
            </div>
          </div>

          <div className="glass-panel p-4 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#D95C63]/12 text-[#D95C63]">
              <Zap className="w-4 h-4" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#172B43]">
                  High-Latitude Power Grids (GIC Risk)
                </span>
                <span className="font-semibold text-[#1D7D59]">{gicStatus}</span>
              </div>
              <p className="text-[#536579] mt-1">
                Geomagnetic G{data?.scales?.g.scale ?? 0} & IMF Bz {bz ?? "—"} nT{" "}
                {kp != null && kp >= 5
                  ? "may induce geomagnetically induced currents (GIC) in transformers above 55° geomagnetic lat."
                  : "indicate minimal transformer GIC stress across high-latitude transmission corridors."}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D95C63]" />
              Live NOAA SWPC Official Bulletins (Latest 5)
            </h2>
            {data?.fetchedAt && (
              <span className="text-[10px] font-mono text-[#536579]">
                Synced {data.fetchedAt}
              </span>
            )}
          </div>

          {data?.alerts?.length ? (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {data.alerts.map((al) => (
                <div
                  key={al.id}
                  className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#10243A] text-white font-mono text-[10px] font-bold">
                      {al.productId}
                    </span>
                    <span className="text-[10px] font-mono text-[#536579]">
                      {al.issueTime} UTC
                    </span>
                  </div>
                  <p className="text-[#172B43] leading-relaxed">{al.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs text-[#536579] flex items-center justify-between">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                {loading
                  ? "Fetching official NOAA SWPC bulletins..."
                  : "Live Feed Unavailable — Retry"}
              </span>
              {!loading && (
                <button
                  type="button"
                  onClick={loadFeeds}
                  className="px-2.5 py-1 rounded-lg bg-[#2878C7] text-white font-semibold"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Live Provider Status Bar */}
      <div className="glass-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#536579] uppercase tracking-wider text-[10px]">
          Live Heliophysics Providers
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              label: "NOAA SWPC Kp & Scales",
              ok: Boolean(data?.providerHealth.kpAndScales),
            },
            {
              label: "DSCOVR Solar Wind & IMF",
              ok: Boolean(data?.providerHealth.solarWindAndImf),
            },
            {
              label: "GOES X-Ray Flux",
              ok: Boolean(data?.providerHealth.goesXray),
            },
            {
              label: "NASA SDO Live Imagery",
              ok: sdoHealthy,
            },
          ].map((prov) => (
            <span
              key={prov.label}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border ${
                prov.ok
                  ? "bg-[#269B70]/10 border-[#269B70]/30 text-[#1D7D59]"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-800"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  prov.ok ? "bg-[#269B70]" : "bg-amber-500"
                }`}
              />
              {prov.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
