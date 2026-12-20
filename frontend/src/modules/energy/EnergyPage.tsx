import { useCallback, useEffect, useMemo, useState } from "react";
import { SavedZonesBar } from "../../components/SavedZonesBar";
import {
  AlertTriangle,
  BatteryCharging,
  Check,
  CheckCircle2,
  CloudSun,
  Download,
  IndianRupee,
  Layers,
  MapPin,
  Pentagon,
  RefreshCw,
  Search,
  Sliders,
  Sun,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { generateAstraReport } from "../../utils/generateAstraReport";
import { getTodayLocalISO } from "../../utils/dateHelpers";
import {
  buildSolarBriefing,
  computePhysicsPvOutput,
  computeSolarPolygon,
  DEFAULT_SOLAR_GIBS_DATE,
  fetchNasaPowerSolarBaseline,
  fetchOpenMeteoDustSoiling,
  fetchOpenMeteoSolar,
  NasaPowerSolarBaseline,
  OpenMeteoDustResult,
  OpenMeteoSolarResult,
  reverseGeocodeSolar,
  searchSolarNominatim,
  SOLAR_GIBS_LAYERS,
  SOLAR_PRESETS,
  SolarGibsLayerId,
  SolarLang,
  TrackerMode,
} from "./energyApi";
import { SolarLiveMap } from "./SolarLiveMap";

type FeedBox<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function UnavailableRetry({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2 mt-1">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D95C63]/15 text-[#B4383F] text-[11px] font-semibold">
        <AlertTriangle className="w-3 h-3" />
        {label}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#D8E1EB] hover:border-[#2878C7] text-[11px] font-semibold text-[#172B43]"
      >
        <RefreshCw className="w-3 h-3" />
        Retry
      </button>
    </div>
  );
}

export function EnergyPage() {
  const [siteName, setSiteName] = useState(SOLAR_PRESETS[0].name);
  const [coords, setCoords] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: SOLAR_PRESETS[0].lat,
    lon: SOLAR_PRESETS[0].lon,
    zoom: 9,
  });
  const [capacityMw, setCapacityMw] = useState<number>(SOLAR_PRESETS[0].capacityMw);
  const [tariffInrPerKwh, setTariffInrPerKwh] = useState<number>(3.85);
  const [trackerMode, setTrackerMode] = useState<TrackerMode>("single_axis");

  // Nominatim search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);

  // NASA GIBS controls (default transparent MODIS Cloud Top PNG so GIBS is green with zero black swath wedges)
  const [gibsLayer, setGibsLayer] = useState<SolarGibsLayerId>("clouds");
  const [gibsDate, setGibsDate] = useState(DEFAULT_SOLAR_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.55);

  // Draw Solar Park / Rooftop polygon
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [drawnPark, setDrawnPark] = useState<{
    areaM2: number;
    acres: number;
    perimeterKm: number;
    estimatedCapacityMw: number;
  } | null>(null);

  // Multilingual Briefing
  const [lang, setLang] = useState<SolarLang>("en");
  const [speaking, setSpeaking] = useState(false);

  // 3 Live Data Feeds
  const [solarState, setSolarState] = useState<FeedBox<OpenMeteoSolarResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [dustState, setDustState] = useState<FeedBox<OpenMeteoDustResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [powerState, setPowerState] = useState<FeedBox<NasaPowerSolarBaseline>>({
    data: null,
    loading: true,
    error: null,
  });

  const loadSolar = useCallback(async (lat: number, lon: number, mode: TrackerMode) => {
    setSolarState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoSolar(lat, lon, mode);
      setSolarState({ data, loading: false, error: null });
    } catch (err) {
      setSolarState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Open-Meteo Solar unavailable",
      });
    }
  }, []);

  const loadDust = useCallback(async (lat: number, lon: number) => {
    setDustState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoDustSoiling(lat, lon);
      setDustState({ data, loading: false, error: null });
    } catch (err) {
      setDustState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Dust API unavailable",
      });
    }
  }, []);

  const loadPower = useCallback(async (lat: number, lon: number) => {
    setPowerState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchNasaPowerSolarBaseline(lat, lon);
      setPowerState({ data, loading: false, error: null });
    } catch (err) {
      setPowerState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "NASA POWER unavailable",
      });
    }
  }, []);

  const syncAllSolar = useCallback(
    (lat: number, lon: number, mode: TrackerMode) => {
      void Promise.allSettled([loadSolar(lat, lon, mode), loadDust(lat, lon), loadPower(lat, lon)]);
    },
    [loadSolar, loadDust, loadPower]
  );

  useEffect(() => {
    syncAllSolar(coords.lat, coords.lon, trackerMode);
  }, [coords.lat, coords.lon, trackerMode, syncAllSolar]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const selectPreset = (p: (typeof SOLAR_PRESETS)[number]) => {
    setSiteName(p.name);
    setCapacityMw(p.capacityMw);
    setClosedPolygon(null);
    setDrawnPark(null);
    setVertices([]);
    setCoords({ lat: p.lat, lon: p.lon, zoom: p.id === "mumbai_rt" ? 15 : 13 });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const res = await searchSolarNominatim(searchText);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const finishSolarPolygon = async () => {
    if (vertices.length < 3) return;
    const geom = computeSolarPolygon(vertices);
    setClosedPolygon(vertices);
    setDrawnPark({
      areaM2: geom.areaM2,
      acres: geom.acres,
      perimeterKm: geom.perimeterKm,
      estimatedCapacityMw: geom.estimatedCapacityMw,
    });
    setCapacityMw(geom.estimatedCapacityMw);
    setDrawingMode(false);
    const [cLon, cLat] = geom.centroid;
    setSiteName(`Resolving PV Site (${cLat.toFixed(3)}°, ${cLon.toFixed(3)}°)...`);
    setCoords({ lat: cLat, lon: cLon, zoom: 14 });
    try {
      const resolved = await reverseGeocodeSolar(cLat, cLon);
      setSiteName(`${resolved} (${geom.estimatedCapacityMw} MWp)`);
    } catch {
      setSiteName(`PV Site ${cLat.toFixed(3)}°, ${cLon.toFixed(3)}° (${geom.estimatedCapacityMw} MWp)`);
    }
  };

  const clearSolarPolygon = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setDrawnPark(null);
  };

  // Soiling loss from live dust & AOD
  const soiling = useMemo(() => {
    if (!dustState.data) return { fraction: 0.02, pct: 2.0 };
    const frac = Math.min(0.14, dustState.data.dustUgM3 * 0.00055 + dustState.data.aod * 0.032 + 0.008);
    return { fraction: frac, pct: Number((frac * 100).toFixed(1)) };
  }, [dustState.data]);

  // Live physics-based PV output
  const livePv = useMemo(() => {
    if (!solarState.data) return null;
    const c = solarState.data.current;
    return computePhysicsPvOutput(capacityMw, c.gtiWm2, c.tempAmbC, c.windSpeedKmh, soiling.fraction);
  }, [solarState.data, capacityMw, soiling.fraction]);

  // Real 15-minute BESS Grid Dispatch (next 8 x 15-min blocks)
  const bessBlocks = useMemo(() => {
    if (!solarState.data) return [];
    const list = solarState.data.minutely15;
    return list.map((blk, i) => {
      const prevCloud = i > 0 ? list[i - 1].cloudCoverPct : solarState.data!.current.cloudCoverPct;
      const cloudJump = blk.cloudCoverPct - prevCloud;
      const phys = computePhysicsPvOutput(capacityMw, blk.gtiWm2, blk.tempC, solarState.data!.current.windSpeedKmh, soiling.fraction);
      const isEveningRamp = i >= 1 && list[i - 1].gtiWm2 > 180 && blk.gtiWm2 < list[i - 1].gtiWm2 * 0.65;

      let action: "CHARGE BESS" | "DISCHARGE BESS" | "HOLD / GRID EXPORT" = "HOLD / GRID EXPORT";
      if (cloudJump > 15 || isEveningRamp || (blk.cloudCoverPct > 65 && blk.gtiWm2 > 40)) {
        action = "DISCHARGE BESS";
      } else if (blk.cloudCoverPct < 25 && blk.gtiWm2 >= 450) {
        action = "CHARGE BESS";
      }

      return {
        ...blk,
        powerMw: phys.powerMw,
        action,
      };
    });
  }, [solarState.data, capacityMw, soiling.fraction]);

  // 72-Hour Chart Series
  const hourlySeries = useMemo(() => {
    if (!solarState.data) return [];
    return solarState.data.hourly.map((h) => {
      const phys = computePhysicsPvOutput(capacityMw, h.gtiWm2, h.tempC, h.windSpeedKmh, soiling.fraction);
      return {
        label: h.label,
        powerMw: phys.powerMw,
        cloudCoverPct: h.cloudCoverPct,
        gtiWm2: h.gtiWm2,
      };
    });
  }, [solarState.data, capacityMw, soiling.fraction]);

  // 7-Day Yield & Revenue Table
  const dailyTable = useMemo(() => {
    if (!solarState.data) return [];
    return solarState.data.daily.map((d) => {
      const pr = Math.max(0.7, 0.86 * (1 - soiling.fraction) * (1 - 0.004 * Math.max(0, d.tempMaxC - 25)));
      const yieldMwh = Number((capacityMw * d.insolationKwhM2 * pr).toFixed(1));
      const revenueInr = Math.round(yieldMwh * 1000 * tariffInrPerKwh);
      const co2Tonnes = Number((yieldMwh * 0.82).toFixed(1));

      let advisory = "Peak Generation";
      let tier: "PEAK" | "RAMP" | "STOW" | "WASH" = "PEAK";
      if (d.windGustMaxKmh > 55) {
        advisory = "High Wind Stow Watch";
        tier = "STOW";
      } else if (d.precipMm >= 4.0) {
        advisory = "Natural Rain Wash";
        tier = "WASH";
      } else if (d.sunshineHours < 5.5) {
        advisory = "Cloud Ramp — BESS Active";
        tier = "RAMP";
      }

      return { ...d, yieldMwh, revenueInr, co2Tonnes, advisory, tier };
    });
  }, [solarState.data, capacityMw, tariffInrPerKwh, soiling.fraction]);

  const todayStats = dailyTable[0] || null;

  const briefingBullets = useMemo(() => {
    if (!livePv) return [];
    return buildSolarBriefing(
      lang,
      siteName,
      livePv.powerMw,
      capacityMw,
      soiling.pct,
      bessBlocks[0]?.action || "HOLD / GRID EXPORT",
      todayStats?.revenueInr || 0
    );
  }, [lang, siteName, livePv, capacityMw, soiling.pct, bessBlocks, todayStats]);

  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [briefingBullets]);

  const toggleSpeak = () => {
    if (briefingBullets.length === 0 || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(briefingBullets.join(" "));
    u.lang = lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-IN";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const c = solarState.data?.current;
  const windStow = (c?.windGustsKmh ?? 0) > 55;

  return (
    <div className="space-y-6">
      {/* Header & Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <CloudSun className="w-6 h-6 text-[#E5AD43]" />
            Solar &amp; Energy AI — Live Irradiance, BESS &amp; Sizing Center
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live Open-Meteo Solar (15-min &amp; 72h) • NASA POWER 30d Clear-Sky • NASA GIBS Cloud/AOD • Dust Soiling
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={() => syncAllSolar(coords.lat, coords.lon, trackerMode)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#E5AD43]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E5AD43] ${solarState.loading || dustState.loading || powerState.loading ? "animate-spin" : ""}`} />
            Sync Live Solar Feeds
          </button>
          <button
            type="button"
            onClick={() => {
              const activeProviders = [
                solarState.data ? "Open-Meteo Solar (15-min & Hourly)" : null,
                powerState.data ? "NASA POWER 30d Baseline" : null,
                gibsLayer !== "none" ? "NASA GIBS Cloud/AOD" : null,
                dustState.data ? "Open-Meteo Dust Soiling" : null,
              ].filter((x): x is string => Boolean(x));

              generateAstraReport({
                moduleName: "Solar & Energy AI",
                reportTitle: `${siteName} (${capacityMw} MW)`,
                statusLabel: windStow ? "WIND STOW WATCH" : "LIVE DISPATCH",
                location: siteName,
                coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
                polygonSummary: drawnPark
                  ? `${drawnPark.areaM2.toLocaleString()} m² (${drawnPark.acres} ac) • Est. ${drawnPark.estimatedCapacityMw} MWp`
                  : `${capacityMw} MW Rated Capacity (${trackerMode.replace("_", " ")})`,
                providers: activeProviders,
                kpis: [
                  {
                    label: "Live Irradiance",
                    value: c ? `${c.gtiWm2} W/m² GTI` : "Unavailable",
                    sub: c ? `GHI ${c.ghiWm2} | DNI ${c.dniWm2} | Cloud ${c.cloudCoverPct}%` : "",
                  },
                  {
                    label: "Live PV Output",
                    value: livePv ? `${livePv.powerMw} MW` : "Unavailable",
                    sub: livePv ? `${Math.round((livePv.powerMw / Math.max(0.01, capacityMw)) * 100)}% capacity factor` : "",
                  },
                  {
                    label: "Cell Temp & Soiling",
                    value: livePv ? `${livePv.cellTempC}°C / -${soiling.pct}%` : "Unavailable",
                    sub: livePv ? `Thermal loss: ${livePv.thermalLossPct}%` : "",
                  },
                  {
                    label: "Today Revenue & CO2",
                    value: todayStats ? `INR ${todayStats.revenueInr.toLocaleString("en-IN")}` : "Unavailable",
                    sub: todayStats ? `${todayStats.yieldMwh} MWh | ${todayStats.co2Tonnes} tCO2` : "",
                  },
                ],
                tables: [
                  {
                    title: "Table 1: 15-Minute BESS Grid Dispatch Timeline (Next 2 Hours)",
                    head: ["Slot", "GTI (W/m²)", "Cloud (%)", "PV Output (MW)", "BESS Directive"],
                    body: bessBlocks.map((b) => [b.label, b.gtiWm2, `${b.cloudCoverPct}%`, b.powerMw, b.action]),
                  },
                  {
                    title: "Table 2: 7-Day Solar Yield & Operations Forecast",
                    head: ["Day", "Insolation", "Sunshine", "Yield (MWh)", "Revenue (INR)", "Plant Advisory"],
                    body: dailyTable.map((d) => [
                      d.dayLabel,
                      `${d.insolationKwhM2} kWh/m²`,
                      `${d.sunshineHours} h`,
                      d.yieldMwh,
                      d.revenueInr.toLocaleString("en-IN"),
                      d.advisory,
                    ]),
                  },
                ],
                recommendations:
                  briefingBullets.length > 0
                    ? briefingBullets
                    : ["Sync live Open-Meteo Solar feed for dispatch directives."],
                advisoryTitle: "Plant & Operator Briefing",
                advisoryText: briefingBullets.join("\n"),
                filenamePrefix: `astra-solar-${siteName}`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#20A69A]" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* Location Search & Quick Presets */}
      <div className="glass-panel p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <form onSubmit={handleSearch} className="relative flex gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search any city, industrial zone, or rooftop (Nominatim)..."
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#E5AD43]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
          >
            {searching ? "..." : "Locate"}
          </button>
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-16 top-11 bg-white border border-[#D8E1EB] rounded-xl shadow-xl z-40 py-1">
              {searchResults.map((r, i) => (
                <button
                  key={`${r.lat}-${r.lon}-${i}`}
                  type="button"
                  onClick={() => {
                    const short = r.display_name.split(",").slice(0, 2).join(",").trim();
                    setSearchResults([]);
                    setSearchText(short);
                    setSiteName(short);
                    setClosedPolygon(null);
                    setDrawnPark(null);
                    setVertices([]);
                    setCoords({ lat: r.lat, lon: r.lon, zoom: 16 });
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#E5AD43] mt-0.5 shrink-0" />
                  <span className="text-[#172B43] line-clamp-2">{r.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </form>

        <div className="flex flex-wrap gap-1.5">
          {SOLAR_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                siteName === p.name
                  ? "bg-[#E5AD43] text-[#172B43] border-[#C99126]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#E5AD43]"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Top 2-Column Hero: Orbital Solar Map + Live Plant & Tariff Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E5AD43]" />
              Interactive Orbital Solar Map ({siteName})
            </h2>
            {drawnPark && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E5AD43]/20 text-[#9E6E12] text-[11px] font-bold">
                {drawnPark.areaM2.toLocaleString()} m² ({drawnPark.acres} ac) → {drawnPark.estimatedCapacityMw} MWp
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <select
              value={gibsLayer}
              onChange={(e) => setGibsLayer(e.target.value as SolarGibsLayerId)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            >
              {SOLAR_GIBS_LAYERS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
              <option value="none">Base Satellite Only (Esri)</option>
            </select>
            <input
              type="date"
              value={gibsDate}
              max={getTodayLocalISO()}
              onChange={(e) => setGibsDate(e.target.value)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            />
            <div className="flex items-center gap-2 px-2 text-[11px] text-[#536579]">
              <span>Opacity</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={gibsOpacity}
                onChange={(e) => setGibsOpacity(Number(e.target.value))}
                className="flex-1 accent-[#E5AD43]"
              />
              <span className="font-mono">{Math.round(gibsOpacity * 100)}%</span>
            </div>
          </div>

          <SolarLiveMap
            center={[coords.lon, coords.lat]}
            zoom={coords.zoom}
            locationLabel={siteName}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setClosedPolygon(null);
                setDrawnPark(null);
                setVertices([]);
                setDrawingMode((d) => !d);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                drawingMode
                  ? "bg-[#E5AD43] text-[#172B43] border-[#C99126]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#E5AD43]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5 text-[#E5AD43]" />
              {drawingMode ? `Click Site (${vertices.length} pts)...` : "Draw Solar Park / Rooftop"}
            </button>

            {drawingMode && vertices.length >= 3 && (
              <button
                type="button"
                onClick={finishSolarPolygon}
                className="px-3 py-1.5 rounded-xl bg-[#269B70] hover:bg-[#1D7D59] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Finish &amp; Size PV
              </button>
            )}

            {(vertices.length > 0 || closedPolygon) && (
              <button
                type="button"
                onClick={clearSolarPolygon}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-[#D95C63] text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
          <SavedZonesBar
            module="energy"
            closedPolygon={closedPolygon}
            defaultLabel={siteName || "Solar Site"}
            onLoadPolygon={(poly) => {
              setVertices(poly);
              setClosedPolygon(poly);
              setDrawingMode(false);
            }}
          />
        </div>

        {/* Right: Array, Tracker & Tariff Controls */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2878C7]" />
            Live Array, Tracker &amp; Tariff Controls
          </h2>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-[#536579]">Tracking Geometry</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ["fixed", "Fixed Tilt (Opt Lat)"],
                  ["single_axis", "Single-Axis Tracker"],
                  ["dual_axis", "Dual-Axis Tracker"],
                ] as Array<[TrackerMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrackerMode(m)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                    trackerMode === m
                      ? "bg-[#10243A] text-white border-[#10243A]"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <label className="block text-[11px] font-semibold text-[#536579] mb-1">
                Plant Capacity (MWp)
              </label>
              <input
                type="number"
                min={0.01}
                step={0.5}
                value={capacityMw}
                onChange={(e) => setCapacityMw(Math.max(0.01, Number(e.target.value) || 0.01))}
                className="w-full bg-white border border-[#D8E1EB] rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-[#172B43]"
              />
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <label className="block text-[11px] font-semibold text-[#536579] mb-1">
                Grid Tariff (₹/kWh)
              </label>
              <input
                type="number"
                min={0.5}
                step={0.1}
                value={tariffInrPerKwh}
                onChange={(e) => setTariffInrPerKwh(Math.max(0.5, Number(e.target.value) || 0.5))}
                className="w-full bg-white border border-[#D8E1EB] rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-[#172B43]"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1.5">
            <div className="font-bold text-[#172B43]">Physics PV Derating Model</div>
            <div className="text-[11px] text-[#536579] leading-relaxed">
              Live output uses Open-Meteo <strong>GTI</strong>, NOCT + wind cooling{" "}
              <strong>T_cell</strong>, thermal derating (<code>-0.4%/°C &gt; 25°C</code>),{" "}
              live CAMS dust/AOD soiling (<strong>-{soiling.pct}%</strong>), and <code>0.86</code> inverter/wiring efficiency.
            </div>
          </div>

          {powerState.data && (
            <div className="p-3.5 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/40 text-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[#7A540C] font-semibold">30-Day NASA POWER Mean Insolation</div>
                <div className="font-bold text-[#172B43] mt-0.5">
                  {powerState.data.allSkyMeanKwhM2 ?? "—"} kWh/m²/day (Clear-Sky: {powerState.data.clrSkyMeanKwhM2 ?? "—"})
                </div>
              </div>
              <div className="font-display font-bold text-lg text-[#9E6E12]">
                CSI {powerState.data.clearSkyIndex ?? "—"}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Sun className="w-3.5 h-3.5 text-[#E5AD43]" />
            Live Solar Irradiance
          </div>
          {solarState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading GTI...</div>
          ) : c ? (
            <>
              <div className="text-xl font-display font-bold text-[#172B43] mt-1">{c.gtiWm2} W/m² GTI</div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                GHI {c.ghiWm2} • DNI {c.dniWm2} • Cloud {c.cloudCoverPct}%
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
          )}
        </div>

        <div className="glass-panel-emerald p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-[#269B70]" />
            Live PV Output &amp; CF
          </div>
          {solarState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Computing MW...</div>
          ) : livePv ? (
            <>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">{livePv.powerMw} MW</div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {Math.round((livePv.powerMw / Math.max(0.01, capacityMw)) * 100)}% of {capacityMw} MW rated
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-[#D95C63]" />
            Cell Temp &amp; Wind
          </div>
          {solarState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading thermal...</div>
          ) : livePv && c ? (
            <>
              <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                {livePv.cellTempC} °C
              </div>
              <div className={`text-[10px] mt-0.5 ${windStow ? "text-[#D95C63] font-bold" : "text-[#536579]"}`}>
                {windStow
                  ? `WIND STOW ALERT (${c.windGustsKmh} km/h)`
                  : `Thermal loss -${livePv.thermalLossPct}% • Wind ${c.windSpeedKmh} km/h`}
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Dust Soiling Index</div>
          {dustState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading AOD...</div>
          ) : dustState.data ? (
            <>
              <div className="text-xl font-display font-bold text-[#9E6E12] mt-1">-{soiling.pct}% Loss</div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                Dust {dustState.data.dustUgM3} µg/m³ • AOD {dustState.data.aod}
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadDust(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">30d Clear-Sky Index</div>
          {powerState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading POWER...</div>
          ) : powerState.data ? (
            <>
              <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
                {powerState.data.clearSkyIndex ?? "—"}
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {powerState.data.allSkyMeanKwhM2 ?? "—"} kWh/m²/day avg
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadPower(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel-gold p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <IndianRupee className="w-3.5 h-3.5 text-[#9E6E12]" />
            Daily Revenue &amp; CO₂
          </div>
          {solarState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Calculating...</div>
          ) : todayStats ? (
            <>
              <div className="text-lg font-display font-bold text-[#172B43] mt-1">
                ₹{todayStats.revenueInr.toLocaleString("en-IN")}
              </div>
              <div className="text-[10px] text-[#7A540C] mt-0.5">
                {todayStats.yieldMwh} MWh • {todayStats.co2Tonnes} tCO₂ avoided
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
          )}
        </div>
      </div>

      {/* Real 15-Minute BESS Grid Dispatch Timeline */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-[#269B70]" />
            Real 15-Minute BESS Grid Dispatch Timeline (Next 8 Blocks)
          </h2>
          <ProvenanceBadge mode="LIVE" />
        </div>

        {bessBlocks.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {bessBlocks.map((b) => (
              <div key={b.time} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1.5">
                <div className="font-mono font-bold text-[#0868C5]">{b.label}</div>
                <div className="font-display font-bold text-[#172B43] text-sm">{b.powerMw} MW</div>
                <div className="text-[10px] text-[#536579]">
                  {b.gtiWm2} W/m² • {b.cloudCoverPct}% cld
                </div>
                <div
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-center whitespace-nowrap ${
                    b.action === "CHARGE BESS"
                      ? "bg-[#269B70]/15 text-[#1D7D59]"
                      : b.action === "DISCHARGE BESS"
                      ? "bg-[#D95C63]/15 text-[#B4383F]"
                      : "bg-[#2878C7]/15 text-[#0868C5]"
                  }`}
                >
                  {b.action}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <UnavailableRetry label="15-min Nowcast Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
        )}
      </div>

      {/* Live 72-Hour Solar Generation & Cloud Attenuation Chart */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43]">
            Live 72-Hour Solar Generation (MW) vs. Cloud Attenuation (%)
          </h2>
          <span className="text-[11px] font-mono text-[#536579]">
            Open-Meteo Hourly • {hourlySeries.length} hrs
          </span>
        </div>

        {solarState.error ? (
          <UnavailableRetry label={`72h Solar Chart Unavailable (${solarState.error})`} onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={hourlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#536579" }} interval={11} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#536579" }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} domain={[0, 100]} />
                <Tooltip />
                <Area yAxisId="left" type="monotone" dataKey="powerMw" name="PV Output (MW)" fill="#fde047" stroke="#eab308" fillOpacity={0.35} />
                <Line yAxisId="right" type="monotone" dataKey="cloudCoverPct" name="Cloud Cover (%)" stroke="#64748b" strokeWidth={1.8} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Bordered 7-Day Solar Yield & Operations Table */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43]">
            7-Day Solar Yield &amp; Plant Operations Forecast
          </h2>
          <ProvenanceBadge mode="LIVE" />
        </div>

        {dailyTable.length > 0 ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 text-[#536579] border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Day</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Solar Insolation</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Sunshine Hours</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Projected Yield</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Projected Revenue</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Plant Advisory</th>
                </tr>
              </thead>
              <tbody>
                {dailyTable.map((row) => (
                  <tr key={row.date} className="odd:bg-white even:bg-slate-50/40 hover:bg-slate-50/80 transition">
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono font-semibold text-[#0868C5] whitespace-nowrap">
                      {row.dayLabel}
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono whitespace-nowrap">
                      {row.insolationKwhM2} kWh/m²
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono whitespace-nowrap">
                      {row.sunshineHours} hrs
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono font-semibold text-[#172B43] whitespace-nowrap">
                      {row.yieldMwh} MWh
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono font-semibold text-[#269B70] whitespace-nowrap">
                      ₹{row.revenueInr.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 border-b border-slate-200 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          row.tier === "PEAK"
                            ? "bg-[#269B70]/15 text-[#1D7D59]"
                            : row.tier === "STOW"
                            ? "bg-[#D95C63]/15 text-[#B4383F]"
                            : row.tier === "WASH"
                            ? "bg-[#2878C7]/15 text-[#0868C5]"
                            : "bg-[#E5AD43]/20 text-[#9E6E12]"
                        }`}
                      >
                        {row.advisory}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <UnavailableRetry label="7-Day Solar Yield Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
        )}
      </div>

      {/* Multilingual Plant & Operator Briefing */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Plant &amp; Operator Briefing
            </h2>
            <p className="text-[11px] text-[#536579]">
              Generated dynamically from live irradiance, dust soiling, BESS dispatch &amp; daily revenue
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["en", "English"],
                ["mr", "मराठी"],
                ["hi", "हिंदी"],
              ] as Array<[SolarLang, string]>
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                  lang === code
                    ? "bg-[#10243A] text-white border-[#10243A]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleSpeak}
              className="px-3 py-1 rounded-xl bg-[#2878C7] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {speaking ? "Stop" : "Listen"}
            </button>
          </div>
        </div>

        {briefingBullets.length > 0 ? (
          <ul className="space-y-2 text-xs text-[#172B43] bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl p-4">
            {briefingBullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#E5AD43]/20 text-[#9E6E12] font-bold text-[11px] flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        ) : (
          <UnavailableRetry label="Operator Briefing Unavailable" onRetry={() => loadSolar(coords.lat, coords.lon, trackerMode)} />
        )}
      </div>

      {/* Live Provider Status Footer */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "Open-Meteo Solar (15-min & Hourly)", state: solarState.loading ? "loading" : solarState.data ? "ok" : "err" },
            { name: "NASA POWER 30d Baseline", state: powerState.loading ? "loading" : powerState.data ? "ok" : "err" },
            {
              name: gibsLayer === "none" ? "NASA GIBS Cloud/AOD (Standby)" : "NASA GIBS Cloud/AOD",
              state: gibsLayer === "none" ? "standby" : "ok",
            },
            { name: "Open-Meteo Dust Soiling", state: dustState.loading ? "loading" : dustState.data ? "ok" : "err" },
          ].map((p) => (
            <div
              key={p.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F9FC] border border-[#D8E1EB]"
            >
              {p.state === "loading" ? (
                <RefreshCw className="w-3 h-3 animate-spin text-[#2878C7]" />
              ) : p.state === "ok" ? (
                <CheckCircle2 className="w-3 h-3 text-[#269B70]" />
              ) : p.state === "standby" ? (
                <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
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
