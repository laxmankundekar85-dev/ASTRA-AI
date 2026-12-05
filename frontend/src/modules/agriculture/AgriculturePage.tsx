import { useCallback, useEffect, useState } from "react";
import {
  Bug,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  Layers,
  MapPin,
  Pentagon,
  Search,
  Sliders,
  Sprout,
  Trash2,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ModelPredictionResponse } from "../../types/astra";
import {
  computeGeodesicArea,
  DEFAULT_GIBS_DATE,
  fetchNasaPowerAgri,
  fetchOpenMeteo7DayForecast,
  GIBS_LAYERS,
  GibsLayerId,
  NasaPowerResult,
  NominatimPlace,
  OpenMeteoDay,
  searchLocationNominatim,
} from "./agriApi";
import { AgriSatelliteMap } from "./AgriSatelliteMap";

function computeRiskSummary(moisture: number, lst: number, status: string) {
  const yieldPreventedPct =
    status === "SEVERE_STRESS" ? 24 : status === "MODERATE_STRESS" ? 14 : status === "WATERLOGGED" ? 18 : 6;
  const droughtRisk = moisture < 22 || lst > 35 ? "HIGH" : moisture < 30 ? "MODERATE" : "LOW";
  const pestRisk =
    lst > 30 && moisture > 45 ? "ELEVATED (Fungal / Aphid)" : lst > 34 ? "MODERATE (Mite / Thrips)" : "LOW";
  return { yieldPreventedPct, droughtRisk, pestRisk };
}

export function AgriculturePage() {
  const [zones, setZones] = useState<Array<any>>([]);
  const [selectedZone, setSelectedZone] = useState<any>(null);
  const [activeCoords, setActiveCoords] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: 19.9975,
    lon: 73.7898,
    zoom: 7,
  });
  const [showCalib, setShowCalib] = useState(false);

  const [form, setForm] = useState({
    zone_name: "Nashik Cropland Belt",
    ndvi: 0.68,
    evi: 0.51,
    ndwi: 0.16,
    soil_moisture_pct: 36,
    lst_c: 29.5,
  });
  const [result, setResult] = useState<ModelPredictionResponse<any> | null>(null);

  // Live NASA POWER + Open-Meteo state
  const [powerData, setPowerData] = useState<NasaPowerResult | null>(null);
  const [forecastDays, setForecastDays] = useState<OpenMeteoDay[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");

  // Nominatim location search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);

  // NASA GIBS layer controls
  const [gibsLayer, setGibsLayer] = useState<GibsLayerId>("ndvi");
  const [gibsDate, setGibsDate] = useState(DEFAULT_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.55);

  // Native MapLibre farm polygon drawing
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [farmArea, setFarmArea] = useState<{ hectares: number; acres: number } | null>(null);

  const loadLiveAgriTelemetry = useCallback(
    async (lat: number, lon: number, baseForm: typeof form) => {
      setLiveLoading(true);
      setLiveError("");
      try {
        const power = await fetchNasaPowerAgri(lat, lon);
        setPowerData(power);

        const nextMoisture = power.latest.soilMoisturePct ?? baseForm.soil_moisture_pct;
        const nextTemp = power.latest.tempC ?? baseForm.lst_c;
        const syncedForm = {
          ...baseForm,
          soil_moisture_pct: Math.round(nextMoisture),
          lst_c: Number(nextTemp.toFixed(1)),
        };
        setForm(syncedForm);

        const [mlRes, forecast] = await Promise.all([
          astraApi.analyzeAgriculture(syncedForm) as Promise<ModelPredictionResponse<any>>,
          fetchOpenMeteo7DayForecast(lat, lon, nextMoisture, "HEALTHY"),
        ]);
        setResult(mlRes);
        const updatedForecast = await fetchOpenMeteo7DayForecast(
          lat,
          lon,
          nextMoisture,
          mlRes?.prediction?.health_status || "HEALTHY"
        );
        setForecastDays(updatedForecast.length ? updatedForecast : forecast);
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : "Live telemetry unavailable");
        const fallback = (await astraApi.analyzeAgriculture(baseForm)) as ModelPredictionResponse<any>;
        setResult(fallback);
      } finally {
        setLiveLoading(false);
      }
    },
    []
  );

  const selectZone = async (z: any) => {
    setSelectedZone(z);
    setActiveCoords({ lat: z.latitude, lon: z.longitude, zoom: 7 });
    const next = {
      zone_name: z.zone_name,
      ndvi: z.ndvi,
      evi: z.evi,
      ndwi: z.ndwi,
      soil_moisture_pct: z.soil_moisture_pct,
      lst_c: z.health_status === "MODERATE_STRESS" ? 35.5 : 29.5,
    };
    setForm(next);
    await loadLiveAgriTelemetry(z.latitude, z.longitude, next);
  };

  useEffect(() => {
    astraApi.getAgricultureZones().then((res: any) => {
      const list = res.zones || [];
      setZones(list);
      if (list.length > 0) {
        selectZone(list[0]);
      } else {
        loadLiveAgriTelemetry(19.9975, 73.7898, form);
      }
    });
  }, []);

  const runAnalysis = async () => {
    const res = (await astraApi.analyzeAgriculture(form)) as ModelPredictionResponse<any>;
    setResult(res);
    const forecast = await fetchOpenMeteo7DayForecast(
      activeCoords.lat,
      activeCoords.lon,
      form.soil_moisture_pct,
      res?.prediction?.health_status || "HEALTHY"
    ).catch(() => forecastDays);
    setForecastDays(forecast);
  };

  const handleNominatimSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const places = await searchLocationNominatim(searchText);
      setSearchResults(places);
    } finally {
      setSearching(false);
    }
  };

  const choosePlace = async (p: NominatimPlace) => {
    setSearchResults([]);
    const shortName = p.display_name.split(",").slice(0, 2).join(",").trim();
    setSearchText(shortName);
    setSelectedZone(null);
    setActiveCoords({ lat: p.lat, lon: p.lon, zoom: 10 });
    const next = { ...form, zone_name: shortName };
    setForm(next);
    await loadLiveAgriTelemetry(p.lat, p.lon, next);
  };

  const finishPolygon = async () => {
    if (vertices.length < 3) return;
    const area = computeGeodesicArea(vertices);
    setClosedPolygon(vertices);
    setFarmArea({ hectares: area.hectares, acres: area.acres });
    setDrawingMode(false);
    const [cLon, cLat] = area.centroid;
    setActiveCoords({ lat: cLat, lon: cLon, zoom: 13 });
    const next = { ...form, zone_name: `Custom Farm (${area.acres} ac)` };
    setForm(next);
    await loadLiveAgriTelemetry(cLat, cLon, next);
  };

  const clearPolygon = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setFarmArea(null);
  };

  const healthStatus = result?.prediction?.health_status || "HEALTHY";
  const adv = computeRiskSummary(form.soil_moisture_pct, form.lst_c, healthStatus);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sprout className="w-6 h-6 text-[#269B70]" />
            Agriculture AI — Precision Farm Action Center
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            NASA POWER AG telemetry + NASA GIBS satellite layers + Open-Meteo 7-day irrigation optimizer & polygon boundary tool
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceBadge mode={powerData ? "LIVE" : "AI_PREDICTION"} />
          {result && (
            <button
              onClick={() =>
                astraApi.exportReportPdf({
                  location: form.zone_name,
                  module: "Agriculture AI",
                  risk_level: healthStatus,
                  confidence: result.confidence,
                  summary_text: `Location: ${form.zone_name}. NDVI: ${form.ndvi}, Soil Moisture: ${form.soil_moisture_pct}%, Temp: ${form.lst_c}°C.${
                    farmArea ? ` Farm Boundary: ${farmArea.acres} acres (${farmArea.hectares} ha).` : ""
                  } Estimated Yield Loss Prevented: ${adv.yieldPreventedPct}%.`,
                  recommendations: [
                    result.prediction.irrigation_recommendation,
                    `Drought Risk: ${adv.droughtRisk} | Pest Risk: ${adv.pestRisk}`,
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
            >
              <Download className="w-3.5 h-3.5 text-[#2878C7]" />
              Export Briefing PDF
            </button>
          )}
        </div>
      </div>

      {/* Location Search + Zone Quick-Select */}
      <div className="glass-panel p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <form onSubmit={handleNominatimSearch} className="relative flex-1 max-w-md flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search any city, village, or farm region (OpenStreetMap)..."
                className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#269B70]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-2 rounded-xl bg-[#269B70] hover:bg-[#1D7D59] text-white text-xs font-semibold disabled:opacity-60"
            >
              {searching ? "..." : "Locate"}
            </button>

            {searchResults.length > 0 && (
              <div className="absolute left-0 right-16 top-11 bg-white border border-[#D8E1EB] rounded-xl shadow-xl z-40 py-1">
                {searchResults.map((p, idx) => (
                  <button
                    key={`${p.lat}-${p.lon}-${idx}`}
                    type="button"
                    onClick={() => choosePlace(p)}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] flex items-start gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#269B70] mt-0.5 shrink-0" />
                    <span className="text-[#172B43] line-clamp-2">{p.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="text-[11px] text-[#536579] font-mono">
            {liveLoading
              ? "Syncing NASA POWER & Open-Meteo..."
              : powerData?.latest.lastValidDate
              ? `NASA POWER valid through ${powerData.latest.lastValidDate} (-999 filtered)`
              : "Regional baseline active"}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {zones.map((z: any) => (
            <button
              key={z.id}
              onClick={() => selectZone(z)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
                selectedZone?.id === z.id
                  ? "bg-[#269B70] text-white border-[#1D7D59] shadow-xs"
                  : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#269B70]"
              }`}
            >
              <span>{z.zone_name}</span>
              <span className="text-[10px] opacity-85">({z.crop_type})</span>
            </button>
          ))}
        </div>

        {liveError && (
          <div className="text-[11px] text-[#9E6E12] bg-[#E5AD43]/15 border border-[#E5AD43]/40 rounded-lg px-3 py-1.5">
            Live feed fallback ({liveError}) — displaying ML baseline.
          </div>
        )}
      </div>

      {/* Top KPI Cards */}
      {result && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel-emerald p-4">
            <div className="text-[11px] text-[#536579] font-medium">Canopy Health</div>
            <div className="text-lg font-display font-bold text-[#269B70] mt-1">{healthStatus}</div>
            <div className="text-[10px] text-[#536579]">
              {farmArea
                ? `Boundary: ${farmArea.acres} acres (${farmArea.hectares} ha)`
                : `Crop: ${selectedZone?.crop_type || "Regional"}`}
            </div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">Yield Loss Prevented</div>
            <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">+{adv.yieldPreventedPct}%</div>
            <div className="text-[10px] text-[#536579]">With ET0-driven irrigation</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">NDVI / Soil Moisture</div>
            <div className="text-xl font-display font-bold text-[#172B43] mt-1">
              {result.prediction.ndvi} / {form.soil_moisture_pct}%
            </div>
            <div className="text-[10px] text-[#536579]">
              Temp: {form.lst_c}°C • Solar: {powerData?.latest.solarMj ?? "--"} MJ/m²
            </div>
          </div>
          <div className="glass-panel-gold p-4">
            <div className="text-[11px] text-[#536579] font-medium">Drought & Pest Early Warning</div>
            <div className="text-sm font-display font-bold text-[#9E6E12] mt-1 flex items-center gap-1.5">
              <Bug className="w-4 h-4" />
              Drought: {adv.droughtRisk}
            </div>
            <div className="text-[10px] text-[#7A540C]">Pest: {adv.pestRisk}</div>
          </div>
        </div>
      )}

      {/* 7-Day Dynamic Irrigation Schedule + NASA GIBS / Polygon Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#269B70]" />
              Dynamic 7-Day Irrigation & &ldquo;Skip Irrigation&rdquo; Schedule
            </h2>
            <ProvenanceBadge mode={forecastDays.length > 0 ? "LIVE" : "AI_PREDICTION"} />
          </div>

          {result && (
            <div className="p-3.5 rounded-xl bg-[#269B70]/10 border border-[#269B70]/30 text-xs text-[#172B43]">
              <strong className="text-[#1D7D59]">Immediate Action:</strong> {result.prediction.irrigation_recommendation}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#536579] border-b border-[#D8E1EB]">
                <tr>
                  <th className="py-2 pr-2">Day</th>
                  <th className="py-2 pr-2">Forecast (Rain / ET0 / Max)</th>
                  <th className="py-2 pr-2">Irrigation Decision</th>
                  <th className="py-2">Bio-Care / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E1EB]/70">
                {forecastDays.map((row) => (
                  <tr key={row.date}>
                    <td className="py-2 pr-2 font-mono font-semibold text-[#0868C5] whitespace-nowrap">
                      {row.dayLabel}
                    </td>
                    <td className="py-2 pr-2 font-mono text-[11px] text-[#536579] whitespace-nowrap">
                      {row.precipMm}mm / {row.et0Mm}mm / {row.tempMaxC}°C
                    </td>
                    <td className="py-2 pr-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          row.decision === "SKIP_IRRIGATION"
                            ? "bg-[#269B70]/15 text-[#1D7D59]"
                            : row.decision === "IRRIGATE"
                            ? "bg-[#D95C63]/15 text-[#B4383F]"
                            : "bg-[#2878C7]/15 text-[#0868C5]"
                        }`}
                      >
                        {row.action}
                      </span>
                    </td>
                    <td className="py-2 text-[#536579]">{row.fertilizer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Map + GIBS + Polygon Controls */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#2878C7]" />
              NASA GIBS & Farm Boundary Map
            </h2>
            {farmArea && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#269B70]/15 text-[#1D7D59] text-[11px] font-bold">
                {farmArea.acres} ac ({farmArea.hectares} ha)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <select
              value={gibsLayer}
              onChange={(e) => setGibsLayer(e.target.value as GibsLayerId)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            >
              <option value="none">Base Satellite Only (Esri)</option>
              {GIBS_LAYERS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={gibsDate}
              max={DEFAULT_GIBS_DATE}
              onChange={(e) => setGibsDate(e.target.value)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            />
          </div>

          {gibsLayer !== "none" && (
            <div className="flex items-center gap-2 text-[11px] text-[#536579]">
              <span>Layer Opacity</span>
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
          )}

          <AgriSatelliteMap
            center={[activeCoords.lon, activeCoords.lat]}
            zoom={activeCoords.zoom}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
            onMarkerClick={(mk) => {
              const found = zones.find((z) => z.id === mk.id);
              if (found) selectZone(found);
            }}
            markers={zones.map((z: any) => ({
              id: z.id,
              title: z.zone_name,
              subtitle: `${z.crop_type} • NDVI ${z.ndvi} (${z.health_status})`,
              latitude: z.latitude,
              longitude: z.longitude,
              color: z.health_status === "HEALTHY" ? "#269B70" : "#E5AD43",
            }))}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setClosedPolygon(null);
                setFarmArea(null);
                setVertices([]);
                setDrawingMode((d) => !d);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                drawingMode
                  ? "bg-[#E5AD43] text-[#172B43] border-[#C99126]"
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5" />
              {drawingMode ? `Click Map (${vertices.length} pts)...` : "Draw Farm Boundary"}
            </button>

            {drawingMode && vertices.length >= 3 && (
              <button
                type="button"
                onClick={finishPolygon}
                className="px-3 py-1.5 rounded-xl bg-[#269B70] hover:bg-[#1D7D59] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Finish Farm Boundary
              </button>
            )}

            {(vertices.length > 0 || closedPolygon) && (
              <button
                type="button"
                onClick={clearPolygon}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-[#D95C63] text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* NASA POWER 30-Day Historical Climate & Soil Moisture Chart */}
      {powerData && powerData.series.length > 0 && (
        <div className="glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Droplets className="w-4 h-4 text-[#2878C7]" />
              NASA POWER 30-Day Agro-Climate & Soil Moisture ({powerData.startDate} → {powerData.endDate})
            </h2>
            <span className="text-[11px] font-mono text-[#536579]">
              Filtered valid observations: {powerData.series.length} days
            </span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={powerData.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#536579" }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#536579" }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#2878C7" }} />
                <Tooltip />
                <Bar yAxisId="right" dataKey="precipMm" name="Rainfall (mm)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Line yAxisId="left" type="monotone" dataKey="soilMoisturePct" name="Soil Moisture (%)" stroke="#269B70" strokeWidth={2.2} dot={false} />
                <Line yAxisId="left" type="monotone" dataKey="tempC" name="Temp (°C)" stroke="#E5AD43" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Collapsible Custom Field Calibration */}
      <div className="glass-panel p-4">
        <button
          onClick={() => setShowCalib((s) => !s)}
          className="w-full flex items-center justify-between text-xs font-bold text-[#172B43]"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#269B70]" />
            Custom Field Calibration (Manual NDVI / Moisture Override)
          </span>
          {showCalib ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showCalib && (
          <div className="mt-4 pt-4 border-t border-[#D8E1EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["NDVI", "ndvi", -0.1, 0.9, 0.02],
              ["EVI", "evi", -0.1, 0.8, 0.02],
              ["NDWI", "ndwi", -0.4, 0.6, 0.02],
              ["Soil Moisture (%)", "soil_moisture_pct", 5, 90, 1],
              ["Land Surface Temp (°C)", "lst_c", 15, 48, 1],
            ].map(([label, key, min, max, step]) => (
              <div key={String(key)}>
                <div className="flex justify-between text-xs text-[#536579]">
                  <span>{label}</span>
                  <span className="font-mono font-semibold text-[#269B70]">{(form as any)[String(key)]}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  step={Number(step)}
                  value={(form as any)[String(key)]}
                  onChange={(e) => setForm({ ...form, [String(key)]: Number(e.target.value) })}
                  className="w-full accent-[#20A69A]"
                />
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button
                onClick={runAnalysis}
                className="px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Recalculate Field Stress
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
