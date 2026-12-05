import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Download,
  Flame,
  Orbit,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { generateAstraReport } from "../../utils/generateAstraReport";
import { GroundTrackMap } from "./GroundTrackMap";
import {
  type CelesTrakOmm,
  type ConjunctionResult,
  fetchLiveCelesTrakCatalog,
  type LiveDebrisCatalog,
  runSgp4ConjunctionScreening,
} from "./spaceDebrisLiveApi";

export function SpaceDebrisPage() {
  const [catalog, setCatalog] = useState<LiveDebrisCatalog | null>(null);
  const [loading, setLoading] = useState(true);

  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [secondaryId, setSecondaryId] = useState<number | null>(null);
  const [debrisFilter, setDebrisFilter] = useState("");
  const [dv, setDv] = useState<number>(0);

  const [result, setResult] = useState<ConjunctionResult | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const cat = await fetchLiveCelesTrakCatalog();
      setCatalog(cat);

      const defaultPrimary =
        cat.stations.find((s) => s.OBJECT_NAME.includes("ISS")) || cat.stations[0] || null;
      const defaultSecondary = cat.debris[0] || null;

      if (defaultPrimary && defaultSecondary) {
        setPrimaryId(defaultPrimary.NORAD_CAT_ID);
        setSecondaryId(defaultSecondary.NORAD_CAT_ID);
        const initialRes = runSgp4ConjunctionScreening(defaultPrimary, defaultSecondary, 0);
        setResult(initialRes);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const primaryObj: CelesTrakOmm | null = useMemo(() => {
    if (!catalog || primaryId == null) return null;
    return catalog.stations.find((s) => s.NORAD_CAT_ID === primaryId) || catalog.stations[0] || null;
  }, [catalog, primaryId]);

  const filteredDebris = useMemo(() => {
    if (!catalog) return [];
    const q = debrisFilter.trim().toLowerCase();
    if (!q) return catalog.debris;
    return catalog.debris.filter(
      (d) =>
        d.OBJECT_NAME.toLowerCase().includes(q) || String(d.NORAD_CAT_ID).includes(q)
    );
  }, [catalog, debrisFilter]);

  const secondaryObj: CelesTrakOmm | null = useMemo(() => {
    if (!catalog || secondaryId == null) return null;
    return catalog.debris.find((d) => d.NORAD_CAT_ID === secondaryId) || catalog.debris[0] || null;
  }, [catalog, secondaryId]);

  // Recalculate live SGP4 propagation whenever primary, secondary, or Δv changes
  const runScreening = useCallback(
    (pObj = primaryObj, sObj = secondaryObj, burnDv = dv) => {
      if (!pObj || !sObj) return;
      const res = runSgp4ConjunctionScreening(pObj, sObj, burnDv);
      setResult(res);
    },
    [primaryObj, secondaryObj, dv]
  );

  useEffect(() => {
    if (primaryObj && secondaryObj) {
      runScreening(primaryObj, secondaryObj, dv);
    }
  }, [primaryObj, secondaryObj, dv, runScreening]);

  const handleExportPdf = () => {
    if (!catalog || !primaryObj || !secondaryObj || !result) return;
    generateAstraReport({
      moduleName: "Space Debris Intelligence & SGP4 Conjunction Screening",
      reportTitle: `Live CelesTrak OMM Conjunction Briefing: ${primaryObj.OBJECT_NAME} vs ${secondaryObj.OBJECT_NAME}`,
      statusLabel: result.riskLevel,
      location: `TCA Sub-Satellite (${result.tcaPoint.lat}°, ${result.tcaPoint.lon}°)`,
      providers: [
        "CelesTrak GP Stations",
        "CelesTrak Debris Catalog (Cosmos 2251 & Fengyun-1C)",
        "CelesTrak Decay Watch",
        "SGP4 Browser Propagator (satellite.js)",
      ],
      kpis: [
        {
          label: "Minimum Miss Distance",
          value: `${result.minMissKm} km`,
          sub: dv > 0 ? `Post-Burn: ${result.postBurnMissKm} km` : "Baseline SGP4",
        },
        {
          label: "Time of Closest Approach",
          value: `T+${result.tcaMinute} min`,
          sub: result.tcaUtc,
        },
        {
          label: "Relative Closing Velocity",
          value: `${result.relVelocityKps} km/s`,
          sub: `Risk: ${result.riskLevel}`,
        },
        {
          label: "Tracked Debris Loaded",
          value: `${catalog.totalDebrisCount.toLocaleString()}`,
          sub: `${catalog.decaying.length} Decaying LEO objects`,
        },
      ],
      tables: [
        {
          title: "Keplerian Elements Comparison (Live CelesTrak OMM)",
          head: ["Parameter", primaryObj.OBJECT_NAME, secondaryObj.OBJECT_NAME],
          body: [
            ["NORAD CAT ID", primaryObj.NORAD_CAT_ID, secondaryObj.NORAD_CAT_ID],
            ["Inclination (°)", primaryObj.INCLINATION.toFixed(4), secondaryObj.INCLINATION.toFixed(4)],
            ["Eccentricity", primaryObj.ECCENTRICITY.toFixed(6), secondaryObj.ECCENTRICITY.toFixed(6)],
            ["Mean Motion (rev/day)", primaryObj.MEAN_MOTION.toFixed(5), secondaryObj.MEAN_MOTION.toFixed(5)],
            ["BSTAR Drag Term", primaryObj.BSTAR.toExponential(2), secondaryObj.BSTAR.toExponential(2)],
            ["Epoch", primaryObj.EPOCH.slice(0, 19), secondaryObj.EPOCH.slice(0, 19)],
          ],
        },
        {
          title: "Live Atmospheric Re-Entry / Decaying Objects (Top 8)",
          head: ["Object Name", "NORAD ID", "Inclination", "Mean Motion", "BSTAR Drag"],
          body: catalog.decaying.slice(0, 8).map((d) => [
            d.OBJECT_NAME,
            d.NORAD_CAT_ID,
            `${d.INCLINATION.toFixed(2)}°`,
            `${d.MEAN_MOTION.toFixed(4)} rev/d`,
            d.BSTAR.toExponential(2),
          ]),
        },
      ],
      filenamePrefix: "astra-sgp4-conjunction",
    });
  };

  const anyLive = Boolean(
    catalog && (catalog.providerHealth.stations || catalog.providerHealth.debris)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Orbit className="w-6 h-6 text-[#2878C7]" />
            Space Debris Intelligence & SGP4 Conjunction Screening
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live CelesTrak GP OMM ingestion, browser SGP4 propagation (satellite.js) & Δv collision-avoidance simulator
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
            onClick={loadCatalog}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] disabled:opacity-60 text-white text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync CelesTrak GP
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={!result}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] disabled:opacity-50 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* 6 Dynamic Orbital Debris KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Tracked Debris Loaded</div>
          {catalog && catalog.totalDebrisCount > 0 ? (
            <>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                {catalog.totalDebrisCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">
                +{catalog.decaying.length} Decaying LEO
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={loadCatalog}
              className="mt-2 text-xs font-semibold text-[#D95C63] hover:underline"
            >
              {loading ? "Loading CelesTrak..." : "Live Feed Unavailable — Retry"}
            </button>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Time of Closest Approach</div>
          {result ? (
            <>
              <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                T+{result.tcaMinute} min
              </div>
              <div className="text-[10px] font-mono text-[#536579] mt-0.5">{result.tcaUtc}</div>
            </>
          ) : (
            <div className="text-xs text-[#536579] mt-2">
              {loading ? "Propagating SGP4..." : "Live Feed Unavailable — Retry"}
            </div>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Minimum Miss Distance</div>
          {result ? (
            <>
              <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
                {result.minMissKm.toLocaleString()}{" "}
                <span className="text-xs font-normal">km</span>
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">3D ECI Euclidean Separation</div>
            </>
          ) : (
            <div className="text-xs text-[#536579] mt-2">—</div>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Relative Closing Velocity</div>
          {result ? (
            <>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                {result.relVelocityKps} <span className="text-xs font-normal">km/s</span>
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">|v₁ − v₂| at TCA</div>
            </>
          ) : (
            <div className="text-xs text-[#536579] mt-2">—</div>
          )}
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            result?.riskLevel === "CRITICAL"
              ? "bg-[#D95C63]/12 border-[#D95C63]/40"
              : result?.riskLevel === "ELEVATED"
              ? "glass-panel-gold"
              : "glass-panel"
          }`}
        >
          <div className="text-[11px] text-[#536579]">Collision Risk Level (Pc)</div>
          {result ? (
            <>
              <div
                className={`text-lg font-display font-bold mt-1 ${
                  result.riskLevel === "CRITICAL"
                    ? "text-[#B4232C]"
                    : result.riskLevel === "ELEVATED"
                    ? "text-[#9E6E12]"
                    : "text-[#1D7D59]"
                }`}
              >
                {result.riskLevel}
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {dv > 0
                  ? `Post-Burn: ${result.postBurnMissKm} km`
                  : result.riskLevel === "CRITICAL"
                  ? "< 5 km threshold"
                  : result.riskLevel === "ELEVATED"
                  ? "< 25 km threshold"
                  : "> 25 km safe corridor"}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#536579] mt-2">—</div>
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579]">Primary Asset Live State</div>
          {result ? (
            <>
              <div className="text-xl font-display font-bold text-[#20A69A] mt-1">
                {result.primaryNow.altKm} <span className="text-xs font-normal">km</span>
              </div>
              <div className="text-[11px] text-[#536579] mt-0.5">
                Orbital Speed: {result.primaryNow.speedKps} km/s
              </div>
            </>
          ) : (
            <div className="text-xs text-[#536579] mt-2">—</div>
          )}
        </div>
      </div>

      {/* Conjunction Screening & Avoidance Burn (Δv) Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#2878C7]" />
            Conjunction & Avoidance Parameters
          </h2>

          <div>
            <label className="block text-xs font-medium text-[#536579] mb-1">
              Primary Asset (Active Stations)
            </label>
            <select
              value={primaryId ?? ""}
              onChange={(e) => setPrimaryId(Number(e.target.value))}
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
            >
              {(catalog?.stations || []).map((o) => (
                <option key={o.NORAD_CAT_ID} value={o.NORAD_CAT_ID}>
                  {o.OBJECT_NAME} (NORAD {o.NORAD_CAT_ID})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#536579]">
              Secondary / Debris Object (Cosmos 2251 & Fengyun-1C)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7E95AE] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={debrisFilter}
                onChange={(e) => setDebrisFilter(e.target.value)}
                placeholder="Filter debris by name or NORAD ID..."
                className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#172B43]"
              />
            </div>
            <select
              value={secondaryId ?? ""}
              onChange={(e) => setSecondaryId(Number(e.target.value))}
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
            >
              {filteredDebris.map((o) => (
                <option key={o.NORAD_CAT_ID} value={o.NORAD_CAT_ID}>
                  {o.OBJECT_NAME} (NORAD {o.NORAD_CAT_ID})
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#172B43]">Avoidance Burn Δv</span>
              <span className="font-mono font-bold text-[#0868C5]">{dv.toFixed(1)} m/s</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={dv}
              onChange={(e) => setDv(Number(e.target.value))}
              className="w-full accent-[#2878C7]"
            />
            {result && (
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] border-t border-[#D8E1EB]">
                <div>
                  <div className="text-[#536579]">Post-Burn Miss</div>
                  <div className="font-bold text-[#1D7D59]">{result.postBurnMissKm} km</div>
                </div>
                <div>
                  <div className="text-[#536579]">Propellant</div>
                  <div className="font-bold text-[#172B43]">{result.propellantKg} kg</div>
                </div>
                <div>
                  <div className="text-[#536579]">Risk Reduction</div>
                  <div className="font-bold text-[#2878C7]">{result.riskReductionPct}%</div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => runScreening(primaryObj, secondaryObj, dv)}
            disabled={!primaryObj || !secondaryObj}
            className="w-full py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] disabled:opacity-50 text-white text-xs font-semibold transition"
          >
            Run SGP4 Conjunction Screening
          </button>
        </div>

        {/* Right: 90-Min Separation Chart + Keplerian Comparison */}
        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              90-Minute ECI Separation Curve (km) — SGP4 Propagated
            </h2>
            {result && (
              <span className="text-[11px] font-mono text-[#536579]">
                TCA @ T+{result.tcaMinute}m ({result.minMissKm} km)
              </span>
            )}
          </div>

          {result ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="label" stroke="#536579" fontSize={10} interval={9} />
                  <YAxis stroke="#536579" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#D8E1EB",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <ReferenceLine
                    x={`T+${result.tcaMinute}m`}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: "TCA", position: "top", fill: "#d97706", fontSize: 10 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="baselineDistKm"
                    stroke="#2878C7"
                    strokeWidth={2}
                    dot={false}
                    name="Baseline Separation (km)"
                  />
                  {dv > 0 && (
                    <Line
                      type="monotone"
                      dataKey="postBurnDistKm"
                      stroke="#269B70"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      name="Post-Avoidance Burn (km)"
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-center text-xs text-[#536579]">
              {loading
                ? "Ingesting live CelesTrak OMM & propagating SGP4..."
                : "Live Feed Unavailable — Retry"}
            </div>
          )}

          {/* Side-by-side Keplerian Elements Comparison */}
          {primaryObj && secondaryObj && (
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8E1EB] text-[10px] uppercase tracking-wider text-[#536579]">
                    <th className="py-1.5 pr-3">Keplerian Element</th>
                    <th className="py-1.5 px-3 text-[#0868C5]">{primaryObj.OBJECT_NAME}</th>
                    <th className="py-1.5 pl-3 text-[#D95C63]">{secondaryObj.OBJECT_NAME}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EEF5] text-[11px]">
                  <tr>
                    <td className="py-1.5 pr-3 text-[#536579]">NORAD ID</td>
                    <td className="py-1.5 px-3 font-mono font-semibold">{primaryObj.NORAD_CAT_ID}</td>
                    <td className="py-1.5 pl-3 font-mono font-semibold">{secondaryObj.NORAD_CAT_ID}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 text-[#536579]">Inclination (°)</td>
                    <td className="py-1.5 px-3 font-mono">{primaryObj.INCLINATION.toFixed(4)}°</td>
                    <td className="py-1.5 pl-3 font-mono">{secondaryObj.INCLINATION.toFixed(4)}°</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 text-[#536579]">Eccentricity</td>
                    <td className="py-1.5 px-3 font-mono">{primaryObj.ECCENTRICITY.toFixed(6)}</td>
                    <td className="py-1.5 pl-3 font-mono">{secondaryObj.ECCENTRICITY.toFixed(6)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 text-[#536579]">Mean Motion (rev/day)</td>
                    <td className="py-1.5 px-3 font-mono">{primaryObj.MEAN_MOTION.toFixed(5)}</td>
                    <td className="py-1.5 pl-3 font-mono">{secondaryObj.MEAN_MOTION.toFixed(5)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 text-[#536579]">OMM Epoch</td>
                    <td className="py-1.5 px-3 font-mono">{primaryObj.EPOCH.slice(0, 19)}</td>
                    <td className="py-1.5 pl-3 font-mono">{secondaryObj.EPOCH.slice(0, 19)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Live SGP4 90-Minute Ground Tracks Map (MapLibre GL) */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43]">
            Live SGP4 90-Minute Orbital Ground Tracks & TCA Conjunction Point
          </h2>
          {result && (
            <span className="text-[11px] font-mono text-[#536579]">
              Primary Now: {result.primaryNow.lat}°, {result.primaryNow.lon}° ({result.primaryNow.altKm} km)
            </span>
          )}
        </div>
        <GroundTrackMap
          primaryName={primaryObj?.OBJECT_NAME || "Primary Asset"}
          secondaryName={secondaryObj?.OBJECT_NAME || "Debris Object"}
          result={result}
        />
      </div>

      {/* Live Atmospheric Re-Entry / Decaying Objects Watch Table */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#D95C63]" />
            Live Atmospheric Re-Entry / Decaying Objects Watch (CelesTrak SPECIAL=DECAYING)
          </h2>
          {catalog?.fetchedAt && (
            <span className="text-[10px] font-mono text-[#536579]">
              Synced {catalog.fetchedAt}
            </span>
          )}
        </div>

        {catalog?.decaying?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D8E1EB] text-[10px] uppercase tracking-wider text-[#536579]">
                  <th className="py-2 pr-3">Object Name</th>
                  <th className="py-2 px-3">NORAD ID</th>
                  <th className="py-2 px-3">Inclination</th>
                  <th className="py-2 px-3">Mean Motion (rev/day)</th>
                  <th className="py-2 px-3">BSTAR Drag Term</th>
                  <th className="py-2 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EEF5]">
                {catalog.decaying.slice(0, 8).map((d) => (
                  <tr key={d.NORAD_CAT_ID} className="hover:bg-[#F7F9FC]">
                    <td className="py-2 pr-3 font-semibold text-[#172B43]">{d.OBJECT_NAME}</td>
                    <td className="py-2 px-3 font-mono text-[#536579]">{d.NORAD_CAT_ID}</td>
                    <td className="py-2 px-3 font-mono">{d.INCLINATION.toFixed(2)}°</td>
                    <td className="py-2 px-3 font-mono">{d.MEAN_MOTION.toFixed(5)}</td>
                    <td className="py-2 px-3 font-mono">{d.BSTAR.toExponential(2)}</td>
                    <td className="py-2 pl-3 text-right">
                      <span className="px-2 py-0.5 rounded-full bg-[#D95C63]/15 text-[#B4232C] text-[10px] font-bold">
                        DECAY WATCH
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs text-[#536579] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              {loading ? "Loading CelesTrak decay watch..." : "Live Feed Unavailable — Retry"}
            </span>
            {!loading && (
              <button
                type="button"
                onClick={loadCatalog}
                className="px-2.5 py-1 rounded-lg bg-[#2878C7] text-white font-semibold"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Live Provider Status Bar */}
      <div className="glass-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#536579] uppercase tracking-wider text-[10px]">
          Live Orbital Telemetry Providers
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "CelesTrak GP Stations", ok: Boolean(catalog?.providerHealth.stations) },
            { label: "CelesTrak Debris Catalog", ok: Boolean(catalog?.providerHealth.debris) },
            { label: "CelesTrak Decay Watch", ok: Boolean(catalog?.providerHealth.decaying) },
            { label: "SGP4 Browser Propagator", ok: Boolean(result) },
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
