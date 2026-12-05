import { useEffect, useState } from "react";
import { Calendar, Compass, Globe2, Layers, MapPin, Search, Sliders, Sparkles } from "lucide-react";
import {
  CameraTarget,
  EARTH_LAYERS,
  EarthGlobe3D,
  EarthLayerId,
  GlobeMarker,
} from "../globe/EarthGlobe3D";
import { astraApi } from "../services/api";
import { DashboardOverview } from "../types/astra";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useRegion } from "../context/RegionContext";
import { getTodayLocalISO } from "../utils/dateHelpers";

const PRESET_LOCATIONS: Array<{ name: string; lat: number; lon: number; alt: number }> = [
  { name: "Mumbai Coastline, India", lat: 19.076, lon: 72.8777, alt: 95000 },
  { name: "Bhadla Solar Park, Rajasthan", lat: 27.5396, lon: 71.9153, alt: 45000 },
  { name: "Himalayan Range (Everest)", lat: 27.9881, lon: 86.925, alt: 120000 },
  { name: "Amazon Rainforest Basin", lat: -3.4653, lon: -62.2159, alt: 450000 },
  { name: "Nile Delta, Egypt", lat: 30.8, lon: 31.0, alt: 280000 },
  { name: "San Francisco Bay, USA", lat: 37.7749, lon: -122.4194, alt: 85000 },
];

const TIMELINE_DATES = [
  "2025-06-21",
  "2025-09-22",
  "2025-10-15",
  "2025-11-15",
];

export function Earth3DPage() {
  const { region } = useRegion();
  const [markers, setMarkers] = useState<GlobeMarker[]>([]);
  const [activeLayer, setActiveLayer] = useState<EarthLayerId>("satellite");
  const [imageryDate, setImageryDate] = useState(() => getTodayLocalISO());
  const [enableDayNight, setEnableDayNight] = useState(false);
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [flyToTarget, setFlyToTarget] = useState<CameraTarget | null>(null);
  const [twinYear, setTwinYear] = useState(2035);
  const [twinScenario, setTwinScenario] = useState("SSP2-4.5");
  const [twinData, setTwinData] = useState<any>(null);

  useEffect(() => {
    setFlyToTarget({ lat: region.lat, lon: region.lon, altitudeMeters: region.alt, name: region.label });
  }, [region]);

  useEffect(() => {
    astraApi
      .simulateDigitalTwin({ region_name: region.label, target_year: twinYear, emissions_scenario: twinScenario })
      .then((res) => setTwinData(res))
      .catch(() => {});
  }, [region.label, twinYear, twinScenario]);
  const [selectedLoc, setSelectedLoc] = useState<{
    lat: number;
    lon: number;
    label?: string;
    detail?: string;
  }>({
    lat: 19.076,
    lon: 72.8777,
    label: "Mumbai Coastline, India",
    detail: "Click any point or marker on Earth to inspect coordinates and imagery.",
  });

  useEffect(() => {
    astraApi.getDashboard().then((raw) => {
      const data = raw as DashboardOverview;
      setMarkers([
        ...data.summary.active_disasters.map((d) => ({
          id: `d-${d.id}`,
          label: d.title,
          lat: d.latitude,
          lon: d.longitude,
          color: "#D95C63",
          detail: `${d.type.toUpperCase()} • ${d.severity} (${d.data_mode})`,
        })),
        ...data.summary.solar_plants.map((p) => ({
          id: `s-${p.id}`,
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
      ]);
    });
  }, []);

  const currentLayerMeta = EARTH_LAYERS.find((l) => l.id === activeLayer) || EARTH_LAYERS[0];

  const handlePresetFly = (loc: { name: string; lat: number; lon: number; alt: number }) => {
    setFlyToTarget({ lat: loc.lat, lon: loc.lon, altitudeMeters: loc.alt, name: loc.name });
    setSelectedLoc({ lat: loc.lat, lon: loc.lon, label: loc.name });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim().toLowerCase();
    if (!q) return;
    const match = PRESET_LOCATIONS.find((p) => p.name.toLowerCase().includes(q));
    if (match) {
      handlePresetFly(match);
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2.5">
            <Globe2 className="w-6 h-6 text-[#2878C7]" />
            3D Earth Exploration & Satellite Imagery
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Progressive multi-LOD satellite imagery tiles • Zoom from global orbital view down to regional terrain
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceBadge mode={currentLayerMeta.provenance} />
        </div>
      </div>

      {/* Main 3-Column Earth Exploration Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT PANEL: Search, Layers, Display Settings */}
        <div className="xl:col-span-3 space-y-4">
          <div className="glass-panel p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#2878C7]" />
              Geographic Search
            </div>
            <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Mumbai, Himalayas, Nile..."
                className="flex-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-1.5 text-xs text-[#172B43] focus:outline-none focus:border-[#2878C7]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Fly
              </button>
            </form>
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
              activeLayer={activeLayer}
              imageryDate={imageryDate}
              enableDayNight={enableDayNight}
              showAtmosphere={showAtmosphere}
              showOrbits={showOrbits}
              flyToTarget={flyToTarget}
              onLocationClick={(loc) => setSelectedLoc(loc)}
              heightClass="h-[360px] sm:h-[540px]"
            />
          </ErrorBoundary>

          {/* BOTTOM PANEL: Observation Timeline */}
          <div className="glass-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#172B43]">
              <Calendar className="w-4 h-4 text-[#2878C7]" />
              <span>
                {currentLayerMeta.supportsDate
                  ? "Historical Acquisition Date (NASA GIBS):"
                  : "Fixed Composite / Live Mosaic:"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TIMELINE_DATES.map((d) => (
                <button
                  key={d}
                  disabled={!currentLayerMeta.supportsDate}
                  onClick={() => setImageryDate(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition ${
                    !currentLayerMeta.supportsDate
                      ? "opacity-45 cursor-not-allowed bg-[#F7F9FC] border-[#D8E1EB] text-[#8291A3]"
                      : imageryDate === d
                      ? "bg-[#2878C7] border-[#0868C5] text-white font-semibold"
                      : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                  }`}
                >
                  {d}
                </button>
              ))}
              {currentLayerMeta.supportsDate && (
                <input
                  type="date"
                  value={imageryDate}
                  max={getTodayLocalISO()}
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
            <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#20A69A]" />
              Selected Location Telemetry
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-1.5">
              <div className="text-sm font-display font-bold text-[#172B43]">
                {selectedLoc.label || "Picked Surface Coordinate"}
              </div>
              <div className="text-xs font-mono text-[#2878C7]">
                {selectedLoc.lat.toFixed(4)}° N, {selectedLoc.lon.toFixed(4)}° E
              </div>
              {selectedLoc.detail && (
                <p className="text-[11px] text-[#536579] pt-1">{selectedLoc.detail}</p>
              )}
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
                <span className="text-[#536579]">Max Tile LOD:</span>
                <span className="font-mono text-[#172B43]">Level {currentLayerMeta.maxZoomLevel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#536579]">Acquisition Date:</span>
                <span className="font-mono text-[#172B43]">
                  {currentLayerMeta.supportsDate
                    ? `${imageryDate} (HISTORICAL)`
                    : activeLayer === "blue_marble"
                    ? "2004 Composite (HISTORICAL)"
                    : activeLayer === "night_lights"
                    ? "2016 Composite (HISTORICAL)"
                    : activeLayer === "vegetation"
                    ? "2025-11-01 8-Day (HISTORICAL)"
                    : "Current Provider Mosaic (LIVE)"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#E5AD43]/12 border border-[#E5AD43]/35 text-[11px] text-[#7A540C]">
                <strong>Resolution Scope:</strong> {currentLayerMeta.resolutionNote}
              </div>
            </div>
          </div>

          {/* Earth Digital Twin & Future Scenario Engine */}
          <div className="glass-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#536579] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#20A69A]" />
                Digital Twin Scenario
              </div>
              <ProvenanceBadge mode={twinYear > 2026 ? "SIMULATED" : "HISTORICAL"} />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#536579] mb-1">
                <span>Projection Year</span>
                <span className="font-mono font-bold text-[#0868C5]">{twinYear}</span>
              </div>
              <input
                type="range"
                min={2020}
                max={2050}
                step={5}
                value={twinYear}
                onChange={(e) => setTwinYear(Number(e.target.value))}
                className="w-full accent-[#20A69A]"
              />
            </div>

            <div className="flex gap-1">
              {["SSP1-2.6", "SSP2-4.5", "SSP5-8.5"].map((sc) => (
                <button
                  key={sc}
                  onClick={() => setTwinScenario(sc)}
                  className={`flex-1 py-1 rounded-lg text-[10px] font-semibold border ${
                    twinScenario === sc ? "bg-[#2878C7] text-white border-[#0868C5]" : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                  }`}
                >
                  {sc}
                </button>
              ))}
            </div>

            {twinData && (
              <div className="space-y-1.5 text-[11px] pt-1 border-t border-[#D8E1EB]">
                <div className="flex justify-between">
                  <span className="text-[#536579]">Temp Delta:</span>
                  <span className="font-mono font-bold text-[#D95C63]">+{twinData.projections.temperature_delta_c}°C</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">Extreme Precip:</span>
                  <span className="font-mono font-bold text-[#0868C5]">+{twinData.projections.extreme_precip_change_pct}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">NDVI Shift:</span>
                  <span className="font-mono font-bold text-[#9E6E12]">{twinData.projections.ndvi_vegetation_shift}</span>
                </div>
                <p className="text-[10px] text-[#7A540C] pt-1">{twinData.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
