import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Compass,
  Download,
  Globe2,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
} from "lucide-react";
import {
  CameraTarget,
  EARTH_LAYERS,
  EarthGlobe3D,
  EarthLayerId,
  GlobeMarker,
} from "../globe/EarthGlobe3D";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useRegion } from "../context/RegionContext";
import { getTodayLocalISO } from "../utils/dateHelpers";
import { generateAstraReport } from "../utils/generateAstraReport";
import {
  fetchLiveIssPosition,
  fetchLiveOverviewHazards,
  OverviewHazardsResult,
  OverviewIssResult,
} from "./overviewLiveApi";
import {
  Cmip6ProjectionResult,
  fetchCmip6ClimateProjection,
  fetchPointLiveTelemetry,
  PointLiveTelemetry,
  searchEarthNominatim,
} from "./earth3dLiveApi";

const PRESET_LOCATIONS: Array<{ name: string; lat: number; lon: number; alt: number }> = [
  { name: "Mumbai Coastline, India", lat: 19.076, lon: 72.8777, alt: 95000 },
  { name: "Bhadla Solar Park, Rajasthan", lat: 27.5396, lon: 71.9153, alt: 45000 },
  { name: "Himalayan Range (Everest)", lat: 27.9881, lon: 86.925, alt: 120000 },
  { name: "Amazon Rainforest Basin", lat: -3.4653, lon: -62.2159, alt: 450000 },
  { name: "Nile Delta, Egypt", lat: 30.8, lon: 31.0, alt: 280000 },
  { name: "San Francisco Bay, USA", lat: 37.7749, lon: -122.4194, alt: 85000 },
];

function getLocalDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function Earth3DPage() {
  const { region } = useRegion();
  const navigate = useNavigate();

  const [activeLayer, setActiveLayer] = useState<EarthLayerId>("satellite");
  const [imageryDate, setImageryDate] = useState(() => getTodayLocalISO());
  const [enableDayNight, setEnableDayNight] = useState(false);
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);

  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [flyToTarget, setFlyToTarget] = useState<CameraTarget | null>(null);

  const [selectedLoc, setSelectedLoc] = useState<{ lat: number; lon: number; label?: string }>({
    lat: 19.076,
    lon: 72.8777,
    label: "Mumbai Coastline, India",
  });

  // Live ISS + EONET/USGS Hazards
  const [issData, setIssData] = useState<OverviewIssResult | null>(null);
  const [hazards, setHazards] = useState<OverviewHazardsResult | null>(null);

  // Live Selected Location Telemetry
  const [pointTelemetry, setPointTelemetry] = useState<PointLiveTelemetry | null>(null);
  const [pointLoading, setPointLoading] = useState(true);
  const [pointError, setPointError] = useState<string | null>(null);

  // CMIP6 Climate Scenario (2026–2050)
  const [twinYear, setTwinYear] = useState(2035);
  const [cmip6, setCmip6] = useState<Cmip6ProjectionResult | null>(null);
  const [cmip6Loading, setCmip6Loading] = useState(true);
  const [cmip6Error, setCmip6Error] = useState<string | null>(null);

  useEffect(() => {
    setFlyToTarget({ lat: region.lat, lon: region.lon, altitudeMeters: region.alt, name: region.label });
    if (region.id !== "global") {
      setSelectedLoc({ lat: region.lat, lon: region.lon, label: region.label });
    }
  }, [region]);

  // Fetch live ISS every 15s + live EONET/USGS hazards on mount
  useEffect(() => {
    void fetchLiveIssPosition().then(setIssData).catch(() => {});
    void fetchLiveOverviewHazards().then(setHazards).catch(() => {});

    const timer = window.setInterval(() => {
      void fetchLiveIssPosition().then(setIssData).catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const loadPointTelemetry = useCallback(async (lat: number, lon: number) => {
    setPointLoading(true);
    setPointError(null);
    try {
      const res = await fetchPointLiveTelemetry(lat, lon);
      setPointTelemetry(res);
    } catch (err) {
      setPointError(err instanceof Error ? err.message : "Telemetry unavailable");
    } finally {
      setPointLoading(false);
    }
  }, []);

  const loadCmip6 = useCallback(async (lat: number, lon: number, yr: number) => {
    setCmip6Loading(true);
    setCmip6Error(null);
    try {
      const res = await fetchCmip6ClimateProjection(lat, lon, yr);
      setCmip6(res);
    } catch (err) {
      setCmip6Error(err instanceof Error ? err.message : "CMIP6 API unavailable");
    } finally {
      setCmip6Loading(false);
    }
  }, []);

  useEffect(() => {
    void loadPointTelemetry(selectedLoc.lat, selectedLoc.lon);
  }, [selectedLoc.lat, selectedLoc.lon, loadPointTelemetry]);

  useEffect(() => {
    void loadCmip6(selectedLoc.lat, selectedLoc.lon, twinYear);
  }, [selectedLoc.lat, selectedLoc.lon, twinYear, loadCmip6]);

  const markers: GlobeMarker[] = useMemo(() => {
    return (hazards?.items || []).slice(0, 60).map((h) => ({
      id: h.id,
      label: h.title,
      lat: h.lat,
      lon: h.lon,
      color: h.source === "USGS" ? (h.severe ? "#D95C63" : "#E5AD43") : "#ef4444",
      detail: `${h.category} (${h.source.replace("_", " ")})`,
    }));
  }, [hazards]);

  const currentLayerMeta = EARTH_LAYERS.find((l) => l.id === activeLayer) || EARTH_LAYERS[0];

  const handlePresetFly = (loc: { name: string; lat: number; lon: number; alt: number }) => {
    setFlyToTarget({ lat: loc.lat, lon: loc.lon, altitudeMeters: loc.alt, name: loc.name });
    setSelectedLoc({ lat: loc.lat, lon: loc.lon, label: loc.name });
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    const presetMatch = PRESET_LOCATIONS.find((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    if (presetMatch) {
      setSearchResults([]);
      handlePresetFly(presetMatch);
      return;
    }
    const places = await searchEarthNominatim(q).catch(() => []);
    if (places.length === 1) {
      const p = places[0];
      const short = p.display_name.split(",").slice(0, 2).join(",");
      setSearchResults([]);
      setFlyToTarget({ lat: p.lat, lon: p.lon, altitudeMeters: 95000, name: short });
      setSelectedLoc({ lat: p.lat, lon: p.lon, label: short });
    } else {
      setSearchResults(places);
    }
  };

  const todayIso = getTodayLocalISO();
  const quickDates = [
    { label: "Today (Live)", val: todayIso },
    { label: "-7 Days", val: getLocalDateOffset(-7) },
    { label: "-30 Days", val: getLocalDateOffset(-30) },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2.5">
            <Globe2 className="w-6 h-6 text-[#2878C7]" />
            3D Earth Digital Twin &amp; Satellite Imagery
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Live ISS Telemetry • NASA EONET &amp; USGS Hazard Pins • Open-Meteo Weather/AQI • CMIP6 HighResMIP Projections
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={() => {
              const activeProviders = [
                "NASA GIBS 3D Tiles",
                issData ? "Live ISS Telemetry" : null,
                hazards ? "NASA EONET / USGS" : null,
                pointTelemetry ? "Open-Meteo Live Weather/AQI" : null,
                cmip6 ? "CMIP6 Climate API (EC_Earth3P_HR)" : null,
              ].filter((x): x is string => Boolean(x));

              generateAstraReport({
                moduleName: "3D Earth Digital Twin",
                reportTitle: pointTelemetry?.placeName || selectedLoc.label || "Earth Observation",
                statusLabel: "CMIP6 + LIVE",
                location: pointTelemetry?.placeName || selectedLoc.label || "Picked Surface Coordinate",
                coordinates: `${selectedLoc.lat.toFixed(4)}°, ${selectedLoc.lon.toFixed(4)}°`,
                providers: activeProviders,
                kpis: [
                  {
                    label: "Weather & GHI",
                    value: pointTelemetry ? `${pointTelemetry.tempC}°C | ${pointTelemetry.ghiWm2} W/m²` : "Unavailable",
                    sub: pointTelemetry ? `Wind ${pointTelemetry.windSpeedKmh} km/h | Cloud ${pointTelemetry.cloudCoverPct}%` : "",
                  },
                  {
                    label: "Live US AQI",
                    value: pointTelemetry?.usAqi !== null && pointTelemetry?.usAqi !== undefined ? `AQI ${pointTelemetry.usAqi}` : "Unavailable",
                    sub: pointTelemetry?.pm25 !== null && pointTelemetry?.pm25 !== undefined ? `PM2.5: ${pointTelemetry.pm25} µg/m³` : "",
                  },
                  {
                    label: `CMIP6 (${twinYear})`,
                    value: cmip6 ? `${cmip6.tempDeltaC >= 0 ? `+${cmip6.tempDeltaC}` : cmip6.tempDeltaC}°C` : "Unavailable",
                    sub: cmip6 ? `Precip: ${cmip6.precipShiftPct}% | Soil: ${cmip6.soilMoistureShiftPct}%` : "",
                  },
                  {
                    label: "ISS (LIVE)",
                    value: issData ? `${issData.altitudeKm} km` : "Pending",
                    sub: issData ? `${issData.lat.toFixed(2)}°, ${issData.lon.toFixed(2)}° • ${issData.velocityKmh.toLocaleString()} km/h` : "",
                  },
                ],
                tables: [
                  {
                    title: "Active Global Hazards on 3D Globe (Top 10)",
                    head: ["Event", "Category", "Source", "Coordinates"],
                    body: (hazards?.items || []).slice(0, 10).map((h) => [
                      h.title,
                      h.category,
                      h.source.replace("_", " "),
                      `${h.lat.toFixed(2)}, ${h.lon.toFixed(2)}`,
                    ]),
                  },
                ],
                recommendations: [
                  cmip6
                    ? `CMIP6 EC_Earth3P_HR projects ${cmip6.tempDeltaC >= 0 ? `+${cmip6.tempDeltaC}` : cmip6.tempDeltaC}°C temperature delta and ${cmip6.precipShiftPct}% annual precipitation shift by ${twinYear}.`
                    : "Sync CMIP6 Climate API for downscaled regional scenario deltas.",
                  "Use module quick-jumps to inspect local hazards, AQI dispersion, or solar PV yield.",
                ],
                filenamePrefix: "astra-3d-earth-digital-twin",
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#20A69A]" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* Main 3-Column Earth Exploration Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT PANEL: Search, Layers, Display Settings */}
        <div className="xl:col-span-3 space-y-4">
          <div className="glass-panel p-4 space-y-3 relative">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#2878C7]" />
              Geographic Search
            </div>
            <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search any city or preset..."
                className="flex-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-1.5 text-xs text-[#172B43] focus:outline-none focus:border-[#2878C7]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Fly
              </button>
            </form>
            {searchResults.length > 0 && (
              <div className="absolute left-4 right-4 top-20 bg-white border border-[#D8E1EB] rounded-xl shadow-xl z-40 py-1">
                {searchResults.map((p, idx) => (
                  <button
                    key={`${p.lat}-${p.lon}-${idx}`}
                    type="button"
                    onClick={() => {
                      const short = p.display_name.split(",").slice(0, 2).join(",");
                      setSearchResults([]);
                      setFlyToTarget({ lat: p.lat, lon: p.lon, altitudeMeters: 95000, name: short });
                      setSelectedLoc({ lat: p.lat, lon: p.lon, label: short });
                    }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] text-[#172B43] truncate"
                  >
                    {p.display_name}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc.name}
                  onClick={() => handlePresetFly(loc)}
                  className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] hover:bg-[#2878C7]/10 border border-[#D8E1EB] text-[11px] text-[#172B43] transition"
                >
                  {loc.name.split(",")[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel p-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#20A69A]" />
              Satellite Imagery Layers
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {EARTH_LAYERS.map((layer) => (
                <button
                  key={layer.id}
                  onClick={() => setActiveLayer(layer.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition ${
                    activeLayer === layer.id
                      ? "bg-[#2878C7] text-white border-[#0868C5] shadow-sm font-semibold"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]/50"
                  }`}
                >
                  <div>{layer.label}</div>
                  <div className={`text-[10px] mt-0.5 ${activeLayer === layer.id ? "text-white/85" : "text-[#536579]"}`}>
                    {layer.source}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel p-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#2878C7]" />
              Display Settings
            </div>
            {[
              ["Day / Night Terminator", enableDayNight, setEnableDayNight],
              ["Atmospheric Scattering", showAtmosphere, setShowAtmosphere],
              ["Satellite Orbits (LEO)", showOrbits, setShowOrbits],
            ].map(([label, val, setter]: any) => (
              <label key={String(label)} className="flex items-center justify-between text-xs text-[#172B43] cursor-pointer py-1">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => setter(e.target.checked)}
                  className="accent-[#2878C7] w-4 h-4 rounded"
                />
              </label>
            ))}
          </div>
        </div>

        {/* CENTER MAIN AREA: Large Interactive CesiumJS 3D Earth */}
        <div className="xl:col-span-6 space-y-4">
          <ErrorBoundary fallbackTitle="3D Earth Explorer Recovery">
            <EarthGlobe3D
              markers={markers}
              liveIss={issData}
              activeLayer={activeLayer}
              imageryDate={imageryDate}
              enableDayNight={enableDayNight}
              showAtmosphere={showAtmosphere}
              showOrbits={showOrbits}
              flyToTarget={flyToTarget}
              onLocationClick={(loc) => setSelectedLoc({ lat: loc.lat, lon: loc.lon, label: loc.label })}
              heightClass="h-[360px] sm:h-[540px]"
            />
          </ErrorBoundary>

          {/* BOTTOM PANEL: Live Observation Date Picker */}
          <div className="glass-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#172B43]">
              <Calendar className="w-4 h-4 text-[#2878C7]" />
              <span>
                {currentLayerMeta.supportsDate
                  ? "Acquisition Date (NASA GIBS):"
                  : "Fixed Composite / Live Mosaic:"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {quickDates.map((d) => (
                <button
                  key={d.label}
                  disabled={!currentLayerMeta.supportsDate}
                  onClick={() => setImageryDate(d.val)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition ${
                    !currentLayerMeta.supportsDate
                      ? "opacity-45 cursor-not-allowed bg-[#F7F9FC] border-[#D8E1EB] text-[#8291A3]"
                      : imageryDate === d.val
                      ? "bg-[#2878C7] border-[#0868C5] text-white font-semibold"
                      : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
              {currentLayerMeta.supportsDate && (
                <input
                  type="date"
                  value={imageryDate}
                  max={todayIso}
                  onChange={(e) => e.target.value && setImageryDate(e.target.value)}
                  className="px-2 py-1 rounded-lg text-[11px] font-mono bg-[#F7F9FC] border border-[#D8E1EB] text-[#172B43]"
                  title="Select NASA GIBS acquisition date"
                />
              )}
            </div>
          </div>
        </div>

        {/* RIGHT INFORMATION PANEL */}
        <div className="xl:col-span-3 space-y-4">
          <div className="glass-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#20A69A]" />
                Selected Location Telemetry
              </div>
              <ProvenanceBadge mode="LIVE" />
            </div>

            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2">
              <div className="text-sm font-display font-bold text-[#172B43]">
                {pointTelemetry?.placeName || selectedLoc.label || "Picked Surface Coordinate"}
              </div>
              <div className="text-xs font-mono text-[#2878C7]">
                {selectedLoc.lat.toFixed(4)}° N, {selectedLoc.lon.toFixed(4)}° E
              </div>

              {pointLoading ? (
                <div className="text-xs text-[#536579] py-2">Loading live weather &amp; AQI...</div>
              ) : pointError ? (
                <div className="text-xs text-[#D95C63]">{pointError}</div>
              ) : pointTelemetry ? (
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-white border border-[#D8E1EB]">
                    <span className="text-[#536579]">Temp:</span>{" "}
                    <strong className="text-[#172B43]">{pointTelemetry.tempC}°C</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#D8E1EB]">
                    <span className="text-[#536579]">Wind:</span>{" "}
                    <strong className="text-[#172B43]">{pointTelemetry.windSpeedKmh} km/h</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#D8E1EB]">
                    <span className="text-[#536579]">Cloud:</span>{" "}
                    <strong className="text-[#172B43]">{pointTelemetry.cloudCoverPct}%</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#D8E1EB]">
                    <span className="text-[#536579]">Solar GHI:</span>{" "}
                    <strong className="text-[#0868C5]">{pointTelemetry.ghiWm2} W/m²</strong>
                  </div>
                  <div className="col-span-2 p-2 rounded-lg bg-white border border-[#D8E1EB] flex justify-between">
                    <span className="text-[#536579]">Live US AQI:</span>
                    <strong className="text-[#20A69A]">
                      {pointTelemetry.usAqi ?? "—"} (PM2.5: {pointTelemetry.pm25 ?? "—"} µg/m³)
                    </strong>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => navigate(`/disaster?lat=${selectedLoc.lat.toFixed(4)}&lon=${selectedLoc.lon.toFixed(4)}`)}
                className="px-2 py-1.5 rounded-lg bg-[#D95C63]/10 hover:bg-[#D95C63]/20 text-[#B4383F] text-[10px] font-bold text-center"
              >
                Disaster AI
              </button>
              <button
                type="button"
                onClick={() => navigate(`/atmosphere?lat=${selectedLoc.lat.toFixed(4)}&lon=${selectedLoc.lon.toFixed(4)}`)}
                className="px-2 py-1.5 rounded-lg bg-[#20A69A]/10 hover:bg-[#20A69A]/20 text-[#157B72] text-[10px] font-bold text-center"
              >
                Atmosphere AI
              </button>
              <button
                type="button"
                onClick={() => navigate(`/energy?lat=${selectedLoc.lat.toFixed(4)}&lon=${selectedLoc.lon.toFixed(4)}`)}
                className="px-2 py-1.5 rounded-lg bg-[#E5AD43]/15 hover:bg-[#E5AD43]/25 text-[#9E6E12] text-[10px] font-bold text-center"
              >
                Solar AI
              </button>
            </div>
          </div>

          <div className="glass-panel p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#2878C7]" />
              Active Imagery Provider
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#536579]">Layer:</span>
                <span className="font-semibold text-[#172B43]">{currentLayerMeta.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#536579]">Source:</span>
                <span className="font-medium text-[#0868C5] text-right">{currentLayerMeta.source}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#536579]">Acquisition Date:</span>
                <span className="font-mono text-[#172B43]">
                  {currentLayerMeta.supportsDate
                    ? imageryDate === todayIso
                      ? `${imageryDate} (LIVE)`
                      : `${imageryDate} (HISTORICAL)`
                    : "Current Provider Mosaic"}
                </span>
              </div>
            </div>
          </div>

          {/* Real CMIP6 Climate Scenario Engine */}
          <div className="glass-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#20A69A]" />
                Digital Twin Scenario
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#269B70]/15 text-[#1D7D59] text-[10px] font-bold">
                CMIP6 LIVE
              </span>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#536579] mb-1">
                <span>Projection Year (EC_Earth3P_HR)</span>
                <span className="font-mono font-bold text-[#0868C5]">{twinYear}</span>
              </div>
              <input
                type="range"
                min={2026}
                max={2050}
                step={1}
                value={twinYear}
                onChange={(e) => setTwinYear(Number(e.target.value))}
                className="w-full accent-[#20A69A]"
              />
            </div>

            {cmip6Loading ? (
              <div className="text-xs text-[#536579] py-2">Querying CMIP6 HighResMIP...</div>
            ) : cmip6Error ? (
              <div className="text-xs text-[#D95C63]">{cmip6Error}</div>
            ) : cmip6 ? (
              <div className="space-y-1.5 text-[11px] pt-1 border-t border-[#D8E1EB]">
                <div className="flex justify-between">
                  <span className="text-[#536579]">Temp Delta (vs 2025):</span>
                  <span className="font-mono font-bold text-[#D95C63]">
                    {cmip6.tempDeltaC >= 0 ? `+${cmip6.tempDeltaC}` : cmip6.tempDeltaC}°C
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">Annual Precip Shift:</span>
                  <span className="font-mono font-bold text-[#0868C5]">
                    {cmip6.precipShiftPct >= 0 ? `+${cmip6.precipShiftPct}` : cmip6.precipShiftPct}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">Soil Moisture Shift:</span>
                  <span className="font-mono font-bold text-[#9E6E12]">
                    {cmip6.soilMoistureShiftPct >= 0 ? `+${cmip6.soilMoistureShiftPct}` : cmip6.soilMoistureShiftPct}%
                  </span>
                </div>
                <p className="text-[10px] text-[#536579] pt-1">
                  Downscaled CMIP6 HighResMIP (EC_Earth3P_HR) daily climate model at {selectedLoc.lat.toFixed(2)}°, {selectedLoc.lon.toFixed(2)}°.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Live Provider Status Bar */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "NASA GIBS 3D Tiles", ok: true, loading: false },
            { name: "Live ISS Telemetry", ok: Boolean(issData), loading: false },
            { name: "NASA EONET / USGS", ok: Boolean(hazards), loading: false },
            { name: "Open-Meteo Live Weather/AQI", ok: Boolean(pointTelemetry), loading: pointLoading },
            { name: "CMIP6 Climate API", ok: Boolean(cmip6), loading: cmip6Loading },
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
