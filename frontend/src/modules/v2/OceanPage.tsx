import { useCallback, useEffect, useMemo, useState } from "react";
import { SavedZonesBar } from "../../components/SavedZonesBar";
import {
  AlertTriangle,
  Anchor,
  Check,
  CheckCircle2,
  Compass,
  Download,
  Layers,
  MapPin,
  Pentagon,
  RefreshCw,
  Search,
  ShieldAlert,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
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
  buildFisherfolkBriefing,
  buildOceanVectorsGeoJson,
  computeMarineZoneGeometry,
  computeMaritimeSafetyFlag,
  DEFAULT_OCEAN_GIBS_DATE,
  fetchOffshoreWind,
  fetchOpenMeteoMarine,
  getSstStatus,
  MARINE_PRESETS,
  OCEAN_GIBS_LAYERS,
  OceanGibsLayerId,
  OceanLang,
  OffshoreWindResult,
  OpenMeteoMarineResult,
  searchOceanNominatim,
} from "./oceanApi";
import { OceanLiveMap } from "./OceanLiveMap";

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

export function OceanPage() {
  const [basinName, setBasinName] = useState(MARINE_PRESETS[0].name);
  const [coords, setCoords] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: MARINE_PRESETS[0].lat,
    lon: MARINE_PRESETS[0].lon,
    zoom: 6,
  });

  // Nominatim coastal/port search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);

  // NASA GIBS controls
  const [gibsLayer, setGibsLayer] = useState<OceanGibsLayerId>("mur_sst");
  const [gibsDate, setGibsDate] = useState(DEFAULT_OCEAN_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.6);

  // Draw Marine Zone polygon
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [drawnZone, setDrawnZone] = useState<{ areaKm2: number; perimeterKm: number } | null>(null);

  // Multilingual Fisherfolk Briefing
  const [lang, setLang] = useState<OceanLang>("en");
  const [speaking, setSpeaking] = useState(false);

  // Live API feeds
  const [marineState, setMarineState] = useState<FeedBox<OpenMeteoMarineResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [windState, setWindState] = useState<FeedBox<OffshoreWindResult>>({
    data: null,
    loading: true,
    error: null,
  });

  const loadMarine = useCallback(async (lat: number, lon: number) => {
    setMarineState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoMarine(lat, lon);
      setMarineState({ data, loading: false, error: null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Open-Meteo Marine unavailable";
      setMarineState({ data: null, loading: false, error: msg });
    }
  }, []);

  const loadWind = useCallback(async (lat: number, lon: number) => {
    setWindState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOffshoreWind(lat, lon);
      setWindState({ data, loading: false, error: null });
    } catch (err) {
      setWindState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Offshore Wind unavailable",
      });
    }
  }, []);

  const syncAllOcean = useCallback(
    (lat: number, lon: number) => {
      void Promise.allSettled([loadMarine(lat, lon), loadWind(lat, lon)]);
    },
    [loadMarine, loadWind]
  );

  useEffect(() => {
    syncAllOcean(coords.lat, coords.lon);
  }, [coords.lat, coords.lon, syncAllOcean]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const selectPreset = (p: (typeof MARINE_PRESETS)[number]) => {
    setBasinName(p.name);
    setClosedPolygon(null);
    setDrawnZone(null);
    setVertices([]);
    setCoords({ lat: p.lat, lon: p.lon, zoom: 6 });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const res = await searchOceanNominatim(searchText);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const finishMarineZone = () => {
    if (vertices.length < 3) return;
    const geom = computeMarineZoneGeometry(vertices);
    setClosedPolygon(vertices);
    setDrawnZone({ areaKm2: geom.areaKm2, perimeterKm: geom.perimeterKm });
    setDrawingMode(false);
    const [cLon, cLat] = geom.centroid;
    setBasinName(`Marine Zone (${cLat.toFixed(2)}°, ${cLon.toFixed(2)}°)`);
    setCoords({ lat: cLat, lon: cLon, zoom: 8.5 });
  };

  const clearMarineZone = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setDrawnZone(null);
  };

  const cur = marineState.data?.current || null;
  const sstStatus = cur ? getSstStatus(cur.sstC) : null;
  const safety = useMemo(
    () => computeMaritimeSafetyFlag(cur, windState.data),
    [cur, windState.data]
  );

  const vectorsGeoJson = useMemo(() => {
    if (!cur) return null;
    return buildOceanVectorsGeoJson(coords.lat, coords.lon, cur.currentDirectionDeg, cur.waveDirectionDeg);
  }, [coords.lat, coords.lon, cur]);

  const briefingBullets = useMemo(() => {
    if (!cur) return [];
    return buildFisherfolkBriefing(lang, basinName, cur, safety.flag);
  }, [lang, basinName, cur, safety.flag]);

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

  const isInlandError = marineState.error === "NO_OCEAN_GRID";

  return (
    <div className="space-y-6">
      {/* Header & Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Waves className="w-6 h-6 text-[#20A69A]" />
            Ocean &amp; Coastal Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live Open-Meteo Marine • NASA GIBS MUR SST &amp; Chlorophyll-a • Offshore Wind &amp; Maritime Safety
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={() => syncAllOcean(coords.lat, coords.lon)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#20A69A]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#20A69A] ${marineState.loading || windState.loading ? "animate-spin" : ""}`} />
            Sync Live Ocean Feeds
          </button>
          <button
            type="button"
            onClick={() => {
              const activeProviders = [
                marineState.data ? "Open-Meteo Marine" : null,
                windState.data ? "Open-Meteo Offshore Wind" : null,
                gibsLayer !== "none" ? "NASA GIBS Ocean (MUR SST / MODIS)" : null,
              ].filter((x): x is string => Boolean(x));

              generateAstraReport({
                moduleName: "Ocean & Coastal Intelligence",
                reportTitle: `${basinName} Marine Telemetry`,
                statusLabel: safety.flag,
                location: basinName,
                coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
                polygonSummary: drawnZone
                  ? `Marine Zone: ${drawnZone.areaKm2} km² • Perimeter ${drawnZone.perimeterKm} km`
                  : "Offshore Point / Basin Cell",
                providers: activeProviders,
                kpis: [
                  {
                    label: "Sea Surface Temp",
                    value: cur ? `${cur.sstC} °C` : "Unavailable",
                    sub: sstStatus?.label || "",
                  },
                  {
                    label: "Wave & Swell",
                    value: cur ? `${cur.waveHeightM} m (${cur.waveCompass})` : "Unavailable",
                    sub: cur ? `Swell: ${cur.swellHeightM} m @ ${cur.swellPeriodS}s` : "",
                  },
                  {
                    label: "Current Drift",
                    value: cur ? `${cur.currentVelocityKnots} kt (${cur.currentCompass})` : "Unavailable",
                    sub: cur ? `${cur.currentVelocityKmh} km/h | Tide/MSL: ${cur.seaLevelMslM} m` : "",
                  },
                  {
                    label: "Maritime Safety",
                    value: safety.flag,
                    sub: windState.data ? `Wind ${windState.data.windSpeedKnots} kt | Gusts ${windState.data.windGustsKnots} kt` : "",
                  },
                ],
                tables: [
                  {
                    title: "7-Day Maritime & Fishing Operations Forecast",
                    head: ["Day", "Max Wave", "Swell", "Period", "Direction", "Vessel / Fishing Advisory"],
                    body: (marineState.data?.daily || []).map((d) => [
                      d.dayLabel,
                      `${d.waveHeightMaxM} m`,
                      `${d.swellHeightMaxM} m`,
                      `${d.wavePeriodMaxS} s`,
                      d.waveCompass,
                      d.advisory,
                    ]),
                  },
                ],
                recommendations:
                  briefingBullets.length > 0
                    ? briefingBullets
                    : ["Select an offshore marine coordinate to generate operational advisories."],
                advisoryTitle: "Coastal & Fisherfolk Briefing",
                advisoryText: briefingBullets.join("\n"),
                filenamePrefix: `astra-ocean-${basinName}`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#20A69A]" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* Coastal/Port Search & Marine Presets */}
      <div className="glass-panel p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <form onSubmit={handleSearch} className="relative flex gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search any port, coastline, or sea (Nominatim)..."
                className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#20A69A]"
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
                      setBasinName(short);
                      setClosedPolygon(null);
                      setDrawnZone(null);
                      setVertices([]);
                      setCoords({ lat: r.lat, lon: r.lon, zoom: 8 });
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
            {MARINE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  basinName === p.name
                    ? "bg-[#2878C7] text-white border-[#0868C5]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {isInlandError && (
          <div className="p-3 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/50 text-xs font-semibold text-[#7A540C] flex items-center justify-between gap-2">
            <span>No Ocean Grid at This Coordinate — Click Offshore or Pick a Marine Basin.</span>
            <button
              type="button"
              onClick={() => selectPreset(MARINE_PRESETS[0])}
              className="px-3 py-1 rounded-lg bg-[#2878C7] text-white text-[11px]"
            >
              Jump to Arabian Sea
            </button>
          </div>
        )}
      </div>

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-[#D95C63]" />
            Live Sea Surface Temp
          </div>
          {marineState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading SST...</div>
          ) : cur ? (
            <>
              <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">{cur.sstC} °C</div>
              <div className={`text-[10px] font-semibold mt-0.5 ${sstStatus?.colorClass}`}>{sstStatus?.label}</div>
            </>
          ) : (
            <UnavailableRetry label={isInlandError ? "No Ocean Grid" : "Unavailable"} onRetry={() => loadMarine(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Significant Wave &amp; Swell</div>
          {marineState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading waves...</div>
          ) : cur ? (
            <>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                {cur.waveHeightM} m <span className="text-xs font-normal">{cur.waveCompass}</span>
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                Swell: {cur.swellHeightM} m • Period: {cur.swellPeriodS} s
              </div>
            </>
          ) : (
            <UnavailableRetry label={isInlandError ? "No Ocean Grid" : "Unavailable"} onRetry={() => loadMarine(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 text-[#20A69A]" />
            Current Velocity &amp; Drift
          </div>
          {marineState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading current...</div>
          ) : cur ? (
            <>
              <div className="text-xl font-display font-bold text-[#20A69A] mt-1">
                {cur.currentVelocityKnots} kt ({cur.currentCompass})
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">{cur.currentVelocityKmh} km/h drift</div>
            </>
          ) : (
            <UnavailableRetry label={isInlandError ? "No Ocean Grid" : "Unavailable"} onRetry={() => loadMarine(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Sea-Level Height (MSL)</div>
          {marineState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading tide/MSL...</div>
          ) : cur ? (
            <>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                {cur.seaLevelMslM >= 0 ? `+${cur.seaLevelMslM}` : cur.seaLevelMslM} m
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">Tides + storm surge above MSL</div>
            </>
          ) : (
            <UnavailableRetry label={isInlandError ? "No Ocean Grid" : "Unavailable"} onRetry={() => loadMarine(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Wind className="w-3.5 h-3.5 text-[#2878C7]" />
            Offshore Wind &amp; Gusts
          </div>
          {windState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Loading wind...</div>
          ) : windState.data ? (
            <>
              <div className="text-lg font-display font-bold text-[#172B43] mt-1">
                {windState.data.windSpeedKnots} kt / G {windState.data.windGustsKnots} kt
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                {windState.data.windSpeedKmh} km/h {windState.data.windCompass} • {windState.data.pressureHpa} hPa
              </div>
            </>
          ) : (
            <UnavailableRetry label="Unavailable" onRetry={() => loadWind(coords.lat, coords.lon)} />
          )}
        </div>

        <div className="glass-panel-gold p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-[#9E6E12]" />
            Maritime Safety Flag
          </div>
          {marineState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Evaluating...</div>
          ) : cur ? (
            <>
              <div className={`text-sm font-display font-bold mt-1 ${safety.colorClass}`}>{safety.flag}</div>
              <div className="text-[10px] text-[#7A540C] mt-0.5">Live wave, swell &amp; gust index</div>
            </>
          ) : (
            <UnavailableRetry label={isInlandError ? "No Ocean Grid" : "Unavailable"} onRetry={() => loadMarine(coords.lat, coords.lon)} />
          )}
        </div>
      </div>

      {/* Interactive Orbital Ocean Map + 72h Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2878C7]" />
              Orbital Ocean Map ({basinName})
            </h2>
            <div className="flex items-center gap-2 text-[10px] text-[#536579]">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-0.5 bg-[#22d3ee]" />Current</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-0.5 bg-[#f59e0b]" />Swell</span>
              {drawnZone && (
                <span className="px-2 py-0.5 rounded-full bg-[#0ea5e9]/15 text-[#0369a1] font-bold">
                  {drawnZone.areaKm2} km² • {drawnZone.perimeterKm} km
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <select
              value={gibsLayer}
              onChange={(e) => setGibsLayer(e.target.value as OceanGibsLayerId)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            >
              <option value="none">Base Satellite Only (Esri)</option>
              {OCEAN_GIBS_LAYERS.map((l) => (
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
                className="flex-1 accent-[#2878C7]"
              />
              <span className="font-mono">{Math.round(gibsOpacity * 100)}%</span>
            </div>
          </div>

          <OceanLiveMap
            center={[coords.lon, coords.lat]}
            zoom={coords.zoom}
            locationLabel={basinName}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            vectorsGeoJson={vectorsGeoJson}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
            onMapClickPoint={(lat, lon) => {
              setBasinName(`Offshore Point (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`);
              setCoords({ lat, lon, zoom: Math.max(coords.zoom, 6) });
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setClosedPolygon(null);
                setDrawnZone(null);
                setVertices([]);
                setDrawingMode((d) => !d);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                drawingMode
                  ? "bg-[#E5AD43] text-[#172B43] border-[#C99126]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5 text-[#2878C7]" />
              {drawingMode ? `Click Sea (${vertices.length} pts)...` : "Draw Marine Zone"}
            </button>

            {drawingMode && vertices.length >= 3 && (
              <button
                type="button"
                onClick={finishMarineZone}
                className="px-3 py-1.5 rounded-xl bg-[#20A69A] hover:bg-[#17877D] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Finish
              </button>
            )}

            {(vertices.length > 0 || closedPolygon) && (
              <button
                type="button"
                onClick={clearMarineZone}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-[#D95C63] text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
          <SavedZonesBar
            module="ocean"
            closedPolygon={closedPolygon}
            defaultLabel={basinName || "Marine Zone"}
            onLoadPolygon={(poly) => {
              setVertices(poly);
              setClosedPolygon(poly);
              setDrawingMode(false);
            }}
          />
        </div>

        {/* 72-Hour Wave, Tide & SST Chart */}
        <div className="xl:col-span-6 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Live 72-Hour Wave, Swell &amp; Sea-Level Chart
            </h2>
            <span className="text-[11px] font-mono text-[#536579]">
              Open-Meteo Marine • {marineState.data?.hourly.length || 0} hrs
            </span>
          </div>

          {marineState.error ? (
            <div className="p-6 text-center">
              <UnavailableRetry
                label={isInlandError ? "No Ocean Grid at This Coordinate" : `Marine Feed Unavailable (${marineState.error})`}
                onRetry={() => loadMarine(coords.lat, coords.lon)}
              />
            </div>
          ) : (
            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={marineState.data?.hourly || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#536579" }} interval={11} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#536579" }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#20A69A" }} />
                  <Tooltip />
                  <Area yAxisId="left" type="monotone" dataKey="waveHeightM" name="Wave Height (m)" fill="#38bdf8" stroke="#0284c7" fillOpacity={0.28} />
                  <Line yAxisId="left" type="monotone" dataKey="swellHeightM" name="Swell Height (m)" stroke="#f59e0b" strokeWidth={2} dot={false} />
                  <Line yAxisId="right" type="monotone" dataKey="seaLevelMslM" name="Sea Level MSL (m)" stroke="#20A69A" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bordered 7-Day Maritime & Fishing Operations Table */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Anchor className="w-4 h-4 text-[#2878C7]" />
            7-Day Maritime &amp; Fishing Operations Forecast
          </h2>
          <ProvenanceBadge mode="LIVE" />
        </div>

        {marineState.data ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 text-[#536579] border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Day</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Max Wave Height</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Swell Height</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Dominant Direction</th>
                  <th className="px-3 py-2.5 border-r border-slate-200 whitespace-nowrap font-semibold">Wave Period</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Vessel / Fishing Advisory</th>
                </tr>
              </thead>
              <tbody>
                {marineState.data.daily.map((row) => (
                  <tr key={row.date} className="odd:bg-white even:bg-slate-50/40 hover:bg-slate-50/80 transition">
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono font-semibold text-[#0868C5] whitespace-nowrap">
                      {row.dayLabel}
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono whitespace-nowrap">
                      {row.waveHeightMaxM} m
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono whitespace-nowrap">
                      {row.swellHeightMaxM} m
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 whitespace-nowrap">
                      {row.waveCompass} ({row.waveDirectionDeg}°)
                    </td>
                    <td className="px-3 py-2.5 border-b border-r border-slate-200 font-mono whitespace-nowrap">
                      {row.wavePeriodMaxS} s
                    </td>
                    <td className="px-3 py-2.5 border-b border-slate-200 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          row.advisoryTier === "SAFE"
                            ? "bg-[#269B70]/15 text-[#1D7D59]"
                            : row.advisoryTier === "SHELTER"
                            ? "bg-[#D95C63]/15 text-[#B4383F]"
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
          <UnavailableRetry
            label={isInlandError ? "No Ocean Grid at This Coordinate" : "7-Day Marine Forecast Unavailable"}
            onRetry={() => loadMarine(coords.lat, coords.lon)}
          />
        )}
      </div>

      {/* Multilingual Coastal & Fisherfolk Briefing */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Coastal &amp; Fisherfolk Briefing
            </h2>
            <p className="text-[11px] text-[#536579]">
              Generated dynamically from live SST, wave height, current drift &amp; sea-state flag
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["en", "English"],
                ["mr", "मराठी"],
                ["hi", "हिंदी"],
              ] as Array<[OceanLang, string]>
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
                <span className="w-5 h-5 rounded-full bg-[#20A69A]/15 text-[#157B72] font-bold text-[11px] flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        ) : (
          <UnavailableRetry
            label={isInlandError ? "No Ocean Grid at This Coordinate" : "Briefing Unavailable"}
            onRetry={() => loadMarine(coords.lat, coords.lon)}
          />
        )}
      </div>

      {/* Live Provider Status Footer */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "Open-Meteo Marine", state: marineState.loading ? "loading" : marineState.data ? "ok" : "err" },
            {
              name: gibsLayer === "none" ? "NASA GIBS Ocean (Standby)" : "NASA GIBS Ocean (MUR SST / MODIS)",
              state: gibsLayer === "none" ? "standby" : "ok",
            },
            { name: "Open-Meteo Offshore Wind", state: windState.loading ? "loading" : windState.data ? "ok" : "err" },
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
