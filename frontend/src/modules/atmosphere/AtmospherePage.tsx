import { useCallback, useEffect, useMemo, useState } from "react";
import { SavedZonesBar } from "../../components/SavedZonesBar";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Flame,
  HeartPulse,
  Layers,
  MapPin,
  Pentagon,
  RefreshCw,
  Search,
  ShieldAlert,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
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
  ATMO_GIBS_LAYERS,
  ATMO_PRESETS,
  AtmoGibsLayerId,
  buildMultilingualHealthAdvisory,
  buildUpwindPlumeGeoJson,
  computeAirshedGeometry,
  computeChemicalAttribution,
  computeStackedPolicyReductionFactor,
  computeStagnationIntelligence,
  DEFAULT_ATMO_GIBS_DATE,
  fetchNasaPowerAtmoBaseline,
  fetchOpenMeteoAirQuality,
  fetchOpenMeteoWind,
  findSafeExerciseWindow,
  getAqiCategory,
  HealthLang,
  NasaPowerAtmoBaseline,
  OpenMeteoAirQualityResult,
  OpenMeteoWindResult,
  PolicyId,
  reverseGeocodeAtmo,
  searchAtmoNominatim,
} from "./atmosphereApi";
import { AtmoLiveMap } from "./AtmoLiveMap";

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

const POLICIES: Array<{ id: Exclude<PolicyId, "baseline">; label: string; desc: string }> = [
  { id: "odd_even", label: "Odd-Even Traffic", desc: "Targets Traffic / NO2 & CO share (-38%)" },
  { id: "industrial_cap", label: "Industrial Cap", desc: "Targets Industrial / SO2 share (-42%)" },
  { id: "construction_halt", label: "Construction Halt", desc: "Targets Coarse Dust / PM10 share (-46%)" },
];

export function AtmospherePage() {
  const [locationName, setLocationName] = useState(ATMO_PRESETS[0].name);
  const [coords, setCoords] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: ATMO_PRESETS[0].lat,
    lon: ATMO_PRESETS[0].lon,
    zoom: 9,
  });

  // Nominatim search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);

  // NASA GIBS controls
  const [gibsLayer, setGibsLayer] = useState<AtmoGibsLayerId>("aod");
  const [gibsDate, setGibsDate] = useState(DEFAULT_ATMO_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.6);

  // Draw Air-Shed Boundary polygon
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [drawnAirshed, setDrawnAirshed] = useState<{ areaKm2: number; perimeterKm: number } | null>(null);

  // Multi-Policy & Health Language & Upwind Plume
  const [activePolicies, setActivePolicies] = useState<PolicyId[]>([]);
  const [showPlume, setShowPlume] = useState(true);
  const [upwindOrigin, setUpwindOrigin] = useState<string>("");
  const [healthLang, setHealthLang] = useState<HealthLang>("en");
  const [speaking, setSpeaking] = useState(false);

  // 3 Live API feeds
  const [aqState, setAqState] = useState<FeedBox<OpenMeteoAirQualityResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [windState, setWindState] = useState<FeedBox<OpenMeteoWindResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [powerState, setPowerState] = useState<FeedBox<NasaPowerAtmoBaseline>>({
    data: null,
    loading: true,
    error: null,
  });

  const loadAq = useCallback(async (lat: number, lon: number) => {
    setAqState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoAirQuality(lat, lon);
      setAqState({ data, loading: false, error: null });
    } catch (err) {
      setAqState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Open-Meteo AQ unavailable",
      });
    }
  }, []);

  const loadWind = useCallback(async (lat: number, lon: number) => {
    setWindState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoWind(lat, lon);
      setWindState({ data, loading: false, error: null });
    } catch (err) {
      setWindState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Open-Meteo Wind unavailable",
      });
    }
  }, []);

  const loadPower = useCallback(async (lat: number, lon: number) => {
    setPowerState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchNasaPowerAtmoBaseline(lat, lon);
      setPowerState({ data, loading: false, error: null });
    } catch (err) {
      setPowerState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "NASA POWER unavailable",
      });
    }
  }, []);

  const syncAllTelemetry = useCallback(
    (lat: number, lon: number) => {
      void Promise.allSettled([loadAq(lat, lon), loadWind(lat, lon), loadPower(lat, lon)]);
    },
    [loadAq, loadWind, loadPower]
  );

  useEffect(() => {
    syncAllTelemetry(coords.lat, coords.lon);
  }, [coords.lat, coords.lon, syncAllTelemetry]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const selectPreset = (p: (typeof ATMO_PRESETS)[number]) => {
    setLocationName(p.name);
    setClosedPolygon(null);
    setDrawnAirshed(null);
    setVertices([]);
    setCoords({ lat: p.lat, lon: p.lon, zoom: 9 });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const res = await searchAtmoNominatim(searchText);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const finishAirshed = async () => {
    if (vertices.length < 3) return;
    const geom = computeAirshedGeometry(vertices);
    setClosedPolygon(vertices);
    setDrawnAirshed({ areaKm2: geom.areaKm2, perimeterKm: geom.perimeterKm });
    setDrawingMode(false);
    const [cLon, cLat] = geom.centroid;
    setLocationName(`Resolving air-shed (${cLat.toFixed(3)}°, ${cLon.toFixed(3)}°)...`);
    setCoords({ lat: cLat, lon: cLon, zoom: 11 });
    try {
      const resolved = await reverseGeocodeAtmo(cLat, cLon);
      setLocationName(resolved);
    } catch {
      setLocationName(`${cLat.toFixed(4)}°, ${cLon.toFixed(4)}°`);
    }
  };

  const clearAirshed = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setDrawnAirshed(null);
  };

  const attribution = useMemo(() => {
    if (!aqState.data) return null;
    return computeChemicalAttribution(aqState.data.current);
  }, [aqState.data]);

  const policyReduction = useMemo(() => {
    if (!attribution || activePolicies.length === 0) return 0;
    return computeStackedPolicyReductionFactor(activePolicies, attribution);
  }, [activePolicies, attribution]);

  const effectiveAqi = useMemo(() => {
    if (!aqState.data) return null;
    return Math.round(aqState.data.current.usAqi * (1 - policyReduction));
  }, [aqState.data, policyReduction]);

  const chartSeries = useMemo(() => {
    if (!aqState.data) return [];
    return aqState.data.hourly.map((pt, idx) => ({
      ...pt,
      policyPm25:
        activePolicies.length > 0
          ? Number((pt.pm25 * (1 - policyReduction * Math.min(1, idx / 8))).toFixed(1))
          : undefined,
    }));
  }, [aqState.data, activePolicies, policyReduction]);

  const whoCompliance = useMemo(() => {
    const baselineHours = chartSeries.filter((pt) => pt.pm25 > 15).length;
    const postHours =
      activePolicies.length > 0
        ? chartSeries.filter((pt) => (pt.policyPm25 ?? pt.pm25) > 15).length
        : baselineHours;
    return { baselineHours, postHours };
  }, [chartSeries, activePolicies]);

  const stagnation = useMemo(
    () => computeStagnationIntelligence(windState.data, powerState.data, aqState.data?.hourly || []),
    [windState.data, powerState.data, aqState.data]
  );

  const upwindPlume = useMemo(() => {
    if (!windState.data) return null;
    return buildUpwindPlumeGeoJson(coords.lat, coords.lon, windState.data.windDirectionDeg);
  }, [coords.lat, coords.lon, windState.data]);

  useEffect(() => {
    if (!upwindPlume) {
      setUpwindOrigin("");
      return;
    }
    const [uLon, uLat] = upwindPlume.upwindLonLat;
    reverseGeocodeAtmo(uLat, uLon)
      .then((place) => setUpwindOrigin(place))
      .catch(() => setUpwindOrigin(`${uLat.toFixed(2)}°, ${uLon.toFixed(2)}°`));
  }, [upwindPlume?.upwindLonLat[0], upwindPlume?.upwindLonLat[1]]);

  const exerciseWindow = useMemo(() => {
    if (!aqState.data) return "Unavailable";
    return findSafeExerciseWindow(aqState.data.hourly);
  }, [aqState.data]);

  const advisory = useMemo(() => {
    if (!aqState.data || effectiveAqi === null) return null;
    return buildMultilingualHealthAdvisory(
      healthLang,
      locationName,
      effectiveAqi,
      aqState.data.current.pm25,
      exerciseWindow
    );
  }, [healthLang, locationName, effectiveAqi, aqState.data, exerciseWindow]);

  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [advisory]);

  const toggleSpeak = () => {
    if (!advisory || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${advisory.general} ${advisory.vulnerable} ${advisory.workers}`);
    u.lang = healthLang === "mr" ? "mr-IN" : healthLang === "hi" ? "hi-IN" : "en-IN";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const cur = aqState.data?.current;
  const aqiCat = cur ? getAqiCategory(effectiveAqi ?? cur.usAqi) : null;

  return (
    <div className="space-y-6">
      {/* Header & Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Wind className="w-6 h-6 text-[#20A69A]" />
            Atmosphere AI — Real-Time Health &amp; Policy Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live Open-Meteo CAMS Air Quality • NASA GIBS Atmospheric Plumes • NASA POWER 30d Baseline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={() => syncAllTelemetry(coords.lat, coords.lon)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#20A69A]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#20A69A] ${aqState.loading || windState.loading || powerState.loading ? "animate-spin" : ""}`} />
            Sync Live Telemetry
          </button>
          <button
            type="button"
            onClick={() => {
              const activeProviders = [
                aqState.data ? "Open-Meteo CAMS Air Quality" : null,
                windState.data ? "Open-Meteo Wind & Boundary" : null,
                powerState.data ? "NASA POWER Atmospheric (30d)" : null,
                gibsLayer !== "none" ? "NASA GIBS Atmosphere WMTS" : null,
              ].filter((x): x is string => Boolean(x));

              generateAstraReport({
                moduleName: "Atmosphere AI",
                reportTitle: `${locationName} Air Quality & Dispersion`,
                statusLabel: aqiCat ? aqiCat.label.toUpperCase() : "LIVE TELEMETRY",
                location: locationName,
                coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
                polygonSummary: drawnAirshed
                  ? `Air-Shed: ${drawnAirshed.areaKm2} km² • Perimeter ${drawnAirshed.perimeterKm} km`
                  : "Point / City Air-Shed",
                providers: activeProviders,
                kpis: [
                  {
                    label: "Live US AQI",
                    value: cur ? `${cur.usAqi}` : "Unavailable",
                    sub: activePolicies.length > 0 && effectiveAqi !== null ? `Post-Policy: ${effectiveAqi}` : aqiCat?.label || "",
                  },
                  {
                    label: "PM2.5 / PM10",
                    value: cur ? `${cur.pm25} / ${cur.pm10} µg/m³` : "Unavailable",
                    sub: cur ? `${(cur.pm25 / 15).toFixed(1)}x WHO 24h limit` : "",
                  },
                  {
                    label: "AOD & Dust",
                    value: cur ? `AOD ${cur.aod} | ${cur.dust} µg/m³` : "Unavailable",
                    sub: cur ? `CH4: ${cur.methane} ppb | UV: ${cur.uvIndex}` : "",
                  },
                  {
                    label: "Dispersion Wind",
                    value: windState.data ? `${windState.data.windSpeedKmh} km/h ${windState.data.windCompass}` : "Unavailable",
                    sub: windState.data ? `${windState.data.tempC}°C | RH ${windState.data.humidityPct}%` : "",
                  },
                ],
                tables: [
                  {
                    title: "Live 72-Hour CAMS Hourly Dispersion Forecast (Sampled 6h)",
                    head: ["Time", "US AQI", "PM2.5 (µg/m³)", "PM10 (µg/m³)", "NO2 (µg/m³)", "O3 (µg/m³)"],
                    body: chartSeries
                      .filter((_, i) => i % 6 === 0)
                      .slice(0, 12)
                      .map((r) => [r.label, r.usAqi, r.pm25, r.pm10, r.no2, r.o3]),
                  },
                ],
                recommendations: advisory
                  ? [advisory.general, advisory.vulnerable, advisory.workers]
                  : ["Sync live Open-Meteo CAMS feed for health advisories."],
                advisoryTitle: "Plain-Language Health Advisory",
                advisoryText: advisory ? `${advisory.general}\n${advisory.vulnerable}` : "",
                filenamePrefix: `astra-atmosphere-${locationName}`,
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
              placeholder="Search any city or air-shed (Nominatim)..."
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#20A69A]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-3.5 py-2 rounded-xl bg-[#20A69A] hover:bg-[#17877D] text-white text-xs font-semibold"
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
                    setLocationName(short);
                    setClosedPolygon(null);
                    setDrawnAirshed(null);
                    setVertices([]);
                    setCoords({ lat: r.lat, lon: r.lon, zoom: 10 });
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#20A69A] mt-0.5 shrink-0" />
                  <span className="text-[#172B43] line-clamp-2">{r.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </form>

        <div className="flex flex-wrap gap-1.5">
          {ATMO_PRESETS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => selectPreset(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                locationName === c.name
                  ? "bg-[#20A69A] text-white border-[#17877D]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#20A69A]"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Live US AQI &amp; Category</div>
          {aqState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading CAMS...</div>
          ) : cur ? (
            <>
              <div className={`text-2xl font-display font-bold mt-1 ${aqiCat?.colorClass}`}>
                {cur.usAqi} <span className="text-xs">({aqiCat?.label})</span>
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {activePolicies.length > 0 && effectiveAqi !== null
                  ? `Post-Policy AQI: ${effectiveAqi}`
                  : `European AQI: ${cur.europeanAqi}`}
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">PM2.5 &amp; PM10 (µg/m³)</div>
          {aqState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading PM...</div>
          ) : cur ? (
            <>
              <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                {cur.pm25} / {cur.pm10} <span className="text-xs font-normal">µg/m³</span>
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {(cur.pm25 / 15).toFixed(1)}x WHO 24h limit (15 µg/m³)
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Orbital AOD &amp; Dust</div>
          {aqState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading AOD...</div>
          ) : cur ? (
            <>
              <div className="text-xl font-display font-bold text-[#0868C5] mt-1">
                {cur.aod} AOD
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                Mineral Dust: {cur.dust} µg/m³
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Trace Gases (µg/m³)</div>
          {aqState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading gases...</div>
          ) : cur ? (
            <>
              <div className="text-sm font-display font-bold text-[#172B43] mt-1">
                NO₂ {cur.no2} • O₃ {cur.o3}
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                SO₂ {cur.so2} • CO {cur.co} µg/m³
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Sun className="w-3.5 h-3.5 text-[#E5AD43]" />
            Methane (CH₄) &amp; UV
          </div>
          {aqState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading CH4/UV...</div>
          ) : cur ? (
            <>
              <div className="text-xl font-display font-bold text-[#9E6E12] mt-1">
                {cur.methane} ppb
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                UV Index: {cur.uvIndex} ({cur.uvIndex >= 8 ? "Very High" : cur.uvIndex >= 6 ? "High" : cur.uvIndex >= 3 ? "Moderate" : "Low"})
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Dispersion Wind Vector</div>
          {windState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading wind...</div>
          ) : windState.data ? (
            <>
              <div className="text-xl font-display font-bold text-[#20A69A] mt-1">
                {windState.data.windSpeedKmh} km/h {windState.data.windCompass}
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {windState.data.tempC}°C • RH {windState.data.humidityPct}% • {windState.data.pressureHpa} hPa
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadWind(coords.lat, coords.lon)} />
          )}
        </div>
      </div>

      {/* Top 2-Column Hero: Live Orbital Atmosphere Map + Live Telemetry & Chemical Attribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#20A69A]" />
              Live Orbital Atmosphere Map ({locationName})
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {windState.data && upwindOrigin && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#E5AD43]/20 text-[#9E6E12] text-[10px] font-bold">
                  Incoming {windState.data.windCompass} Plume from: {upwindOrigin} (40 km upwind)
                </span>
              )}
              {drawnAirshed && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#20A69A]/15 text-[#157B72] text-[11px] font-bold">
                  {drawnAirshed.areaKm2} km² • {drawnAirshed.perimeterKm} km
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <select
              value={gibsLayer}
              onChange={(e) => setGibsLayer(e.target.value as AtmoGibsLayerId)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            >
              <option value="none">Base Satellite Only (Esri)</option>
              {ATMO_GIBS_LAYERS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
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
                className="flex-1 accent-[#20A69A]"
              />
              <span className="font-mono">{Math.round(gibsOpacity * 100)}%</span>
            </div>
          </div>

          <AtmoLiveMap
            center={[coords.lon, coords.lat]}
            zoom={coords.zoom}
            locationLabel={locationName}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            plumeGeoJson={upwindPlume?.fc || null}
            showPlume={showPlume}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlume((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                showPlume
                  ? "bg-[#E5AD43]/20 text-[#9E6E12] border-[#E5AD43]"
                  : "bg-[#F7F9FC] text-[#536579] border-[#D8E1EB]"
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              {showPlume ? "Show Wind Plume: ON" : "Show Wind Plume: OFF"}
            </button>
            <button
              type="button"
              onClick={() => {
                setClosedPolygon(null);
                setDrawnAirshed(null);
                setVertices([]);
                setDrawingMode((d) => !d);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                drawingMode
                  ? "bg-[#E5AD43] text-[#172B43] border-[#C99126]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#20A69A]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5 text-[#20A69A]" />
              {drawingMode ? `Click Map (${vertices.length} pts)...` : "Draw Air-Shed Boundary"}
            </button>

            {drawingMode && vertices.length >= 3 && (
              <button
                type="button"
                onClick={finishAirshed}
                className="px-3 py-1.5 rounded-xl bg-[#20A69A] hover:bg-[#17877D] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Finish
              </button>
            )}

            {(vertices.length > 0 || closedPolygon) && (
              <button
                type="button"
                onClick={clearAirshed}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-[#D95C63] text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
          <SavedZonesBar
            module="atmosphere"
            closedPolygon={closedPolygon}
            defaultLabel={locationName || "Air-Shed Zone"}
            onLoadPolygon={(poly) => {
              setVertices(poly);
              setClosedPolygon(poly);
              setDrawingMode(false);
            }}
          />
        </div>

        {/* Right: Chemical Ratio Attribution + Policy Simulator + NASA POWER 30d Baseline */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#E5AD43]" />
              Live Pollutant Chemistry Attribution
            </h2>
            <ProvenanceBadge mode="LIVE" />
          </div>

          {attribution ? (
            <div className="space-y-2.5 text-xs">
              {[
                { label: "Traffic / Combustion (NO₂ + CO)", pct: attribution.trafficPct, color: "bg-[#2878C7]" },
                { label: "Dust / Coarse Construction (PM10 - PM2.5 + Dust)", pct: attribution.dustPct, color: "bg-[#E5AD43]" },
                { label: "Industrial / Thermal (SO₂ + Fine Aerosol)", pct: attribution.industrialPct, color: "bg-[#D95C63]" },
                { label: "Secondary Photochemical / Smog (O₃ + PM2.5)", pct: attribution.photochemicalPct, color: "bg-[#20A69A]" },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#172B43] font-medium">{item.label}</span>
                    <span className="font-mono font-bold text-[#172B43]">{item.pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div className={`h-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : aqState.loading ? (
            <div className="text-xs text-[#536579]">Calculating live chemical ratios...</div>
          ) : (
            <UnavailableRetry label="Chemistry Feed Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
          )}

          <div className="pt-3 border-t border-[#D8E1EB] space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#172B43]">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#2878C7]" />
                Simulate Policy Intervention (Multi-Select)
              </span>
              {activePolicies.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActivePolicies([])}
                  className="text-[11px] font-semibold text-[#D95C63] hover:underline"
                >
                  Reset to Baseline (-{Math.round(policyReduction * 100)}%)
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {POLICIES.map((p) => {
                const isSelected = activePolicies.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setActivePolicies((prev) =>
                        prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                      )
                    }
                    className={`p-2.5 rounded-xl text-left text-xs border transition ${
                      isSelected
                        ? "bg-[#10243A] text-white border-[#10243A]"
                        : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
                    }`}
                  >
                    <div className="font-semibold flex items-center justify-between gap-1">
                      <span>{p.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#20A69A]" />}
                    </div>
                    <div className={`text-[10px] mt-0.5 ${isSelected ? "text-white/75" : "text-[#536579]"}`}>
                      {p.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#D8E1EB] text-xs">
            <div className="font-bold text-[#172B43] mb-1.5">NASA POWER 30-Day Atmospheric Baseline</div>
            {powerState.loading ? (
              <div className="text-[#536579]">Loading 30-day climatology...</div>
            ) : powerState.data ? (
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  30d Mean Temp / RH: <strong>{powerState.data.meanTemp30dC ?? "—"}°C / {powerState.data.meanRh30dPct ?? "—"}%</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  30d Mean Wind / Solar: <strong>{powerState.data.meanWind30dMs ?? "—"} m/s / {powerState.data.meanSolar30dMj ?? "—"} MJ</strong>
                </div>
              </div>
            ) : (
              <UnavailableRetry label="NASA POWER Unavailable" onRetry={() => loadPower(coords.lat, coords.lon)} />
            )}
          </div>
        </div>
      </div>

      {/* Dispersion & Inversion Intelligence Strip */}
      <div className="glass-panel p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
          <div className="text-[11px] text-[#536579]">Ventilation / Stagnation Status</div>
          <div
            className={`font-display font-bold text-sm mt-0.5 ${
              stagnation.status === "HIGH TRAPPING RISK"
                ? "text-[#D95C63]"
                : stagnation.status === "MODERATE"
                ? "text-[#9E6E12]"
                : "text-[#269B70]"
            }`}
          >
            {stagnation.status}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
          <div className="text-[11px] text-[#536579]">30-Day Wind Anomaly (NASA POWER)</div>
          <div className="font-bold text-[#172B43] mt-0.5">{stagnation.windAnomalyLabel}</div>
        </div>
        <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
          <div className="text-[11px] text-[#536579]">Peak Smog Window (Next 72h)</div>
          <div className="font-bold text-[#0868C5] mt-0.5">{stagnation.peakSmogLabel}</div>
        </div>
      </div>

      {/* Real 72-Hour Dispersion Chart */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43]">
            Live 72-Hour CAMS Hourly Dispersion Forecast (µg/m³ &amp; US AQI)
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {activePolicies.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#269B70]/15 text-[#1D7D59] text-[11px] font-bold">
                WHO Exceedance Hours Reduced: {whoCompliance.baselineHours} → {whoCompliance.postHours} hrs (next 72h)
              </span>
            )}
            <span className="text-[11px] font-mono text-[#536579]">
              Source: Open-Meteo CAMS Hourly • {chartSeries.length} live hours
            </span>
          </div>
        </div>

        {aqState.error ? (
          <UnavailableRetry label={`72h Forecast Unavailable (${aqState.error})`} onRetry={() => loadAq(coords.lat, coords.lon)} />
        ) : (
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#536579" }} interval={11} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#536579" }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#2878C7" }} />
                <Tooltip />
                <Area yAxisId="left" type="monotone" dataKey="pm10" name="PM10 (µg/m³)" fill="#cbd5e1" stroke="#64748b" fillOpacity={0.35} />
                <Line yAxisId="left" type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#D95C63" strokeWidth={2.2} dot={false} />
                {activePolicies.length > 0 && (
                  <Line yAxisId="left" type="monotone" dataKey="policyPm25" name="Post-Policy Projected PM2.5 (µg/m³)" stroke="#269B70" strokeWidth={2.4} strokeDasharray="5 4" dot={false} />
                )}
                <Line yAxisId="right" type="monotone" dataKey="usAqi" name="US AQI" stroke="#2878C7" strokeWidth={1.8} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Multilingual Plain-Language Health Advisory + Safe Exercise Window */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-[#D95C63]" />
              Plain-Language Health Advisory &amp; Safe Exercise Window
            </h2>
            <p className="text-[11px] text-[#536579]">
              Lowest-AQI 3h window in next 24h: <strong className="text-[#269B70]">{exerciseWindow}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["en", "English"],
                ["mr", "मराठी"],
                ["hi", "हिंदी"],
              ] as Array<[HealthLang, string]>
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setHealthLang(code)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                  healthLang === code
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

        {advisory ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#172B43] mb-1">General Public</div>
              <p className="text-[#536579] leading-relaxed">{advisory.general}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#9E6E12] mb-1">Children &amp; Elderly</div>
              <p className="text-[#536579] leading-relaxed">{advisory.vulnerable}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="font-bold text-[#0868C5] mb-1">Outdoor Workers</div>
              <p className="text-[#536579] leading-relaxed">{advisory.workers}</p>
            </div>
          </div>
        ) : (
          <UnavailableRetry label="Advisory Unavailable" onRetry={() => loadAq(coords.lat, coords.lon)} />
        )}
      </div>

      {/* Live Provider Status Footer */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "Open-Meteo CAMS Air Quality", ok: Boolean(aqState.data), loading: aqState.loading },
            { name: "NASA GIBS Atmosphere", ok: gibsLayer !== "none", loading: false },
            { name: "NASA POWER Baseline", ok: Boolean(powerState.data), loading: powerState.loading },
            { name: "Open-Meteo Wind", ok: Boolean(windState.data), loading: windState.loading },
          ].map((p) => (
            <div
              key={p.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F9FC] border border-[#D8E1EB]"
            >
              {p.loading ? (
                <RefreshCw className="w-3 h-3 animate-spin text-[#2878C7]" />
              ) : p.ok ? (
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
