import { useCallback, useEffect, useMemo, useState } from "react";
import { SavedZonesBar } from "../../components/SavedZonesBar";
import {
  AlertTriangle,
  Bug,
  CalendarDays,
  Check,
  CheckCircle2,
  Download,
  Droplets,
  IndianRupee,
  Layers,
  MapPin,
  Pentagon,
  RefreshCw,
  Search,
  ShieldAlert,
  Sprout,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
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
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { generateAstraReport } from "../../utils/generateAstraReport";
import {
  AGRI_PRESETS,
  BriefingLang,
  buildDynamic7DaySchedule,
  buildMultilingualBriefing,
  computeGeodesicArea,
  computeLiveRisks,
  CROP_PROFILES,
  DEFAULT_GIBS_DATE,
  evaluateCropSuitability,
  fetchNasaPowerAgri,
  fetchOpenMeteoLive,
  fetchOrnlModisNdvi,
  GIBS_LAYERS,
  GibsLayerId,
  MAX_GIBS_DATE,
  MIN_GIBS_DATE,
  ModisNdviResult,
  NasaPowerResult,
  NominatimPlace,
  OpenMeteoLiveResult,
  reverseGeocodeNominatim,
  searchLocationNominatim,
} from "./agriApi";
import { AgriSatelliteMap } from "./AgriSatelliteMap";

type FeedState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function UnavailableRetry({
  label,
  onRetry,
}: {
  label?: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 mt-1">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D95C63]/15 text-[#B4383F] text-[11px] font-semibold">
        <AlertTriangle className="w-3 h-3" />
        {label || "Live Feed Unavailable"}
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

export function AgriculturePage() {
  const [locationName, setLocationName] = useState(AGRI_PRESETS[0].name);
  const [coords, setCoords] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: AGRI_PRESETS[0].lat,
    lon: AGRI_PRESETS[0].lon,
    zoom: 8,
  });
  const [selectedCropId, setSelectedCropId] = useState(AGRI_PRESETS[0].defaultCrop);

  // Nominatim search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);

  // Polygon drawing (defaults to 5 acres if no polygon drawn)
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [drawnArea, setDrawnArea] = useState<{
    acres: number;
    hectares: number;
    perimeterKm: number;
    centroid: [number, number];
  } | null>(null);
  const [pendingAutoCrop, setPendingAutoCrop] = useState(false);

  // Simulator sliders
  const [simAcres, setSimAcres] = useState(5);
  const [dripEfficiencyPct, setDripEfficiencyPct] = useState(85);

  // NASA GIBS controls (default Base Satellite Only so natural imagery isn't tinted green by NDVI)
  const [gibsLayer, setGibsLayer] = useState<GibsLayerId>("none");
  const [gibsDate, setGibsDate] = useState(DEFAULT_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.55);

  // Multilingual Voice Briefing
  const [briefLang, setBriefLang] = useState<BriefingLang>("en");
  const [speaking, setSpeaking] = useState(false);

  // Bottom 3-tab analytics
  const [activeTab, setActiveTab] = useState<"telemetry" | "simulator" | "verifier">("telemetry");

  // 3 Live API feed states (+ GIBS layer status)
  const [modisState, setModisState] = useState<FeedState<ModisNdviResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [meteoState, setMeteoState] = useState<FeedState<OpenMeteoLiveResult>>({
    data: null,
    loading: true,
    error: null,
  });
  const [powerState, setPowerState] = useState<FeedState<NasaPowerResult>>({
    data: null,
    loading: true,
    error: null,
  });

  const selectedCrop = useMemo(
    () => CROP_PROFILES.find((c) => c.id === selectedCropId) || CROP_PROFILES[0],
    [selectedCropId]
  );

  const effectiveAcres = drawnArea ? drawnArea.acres : simAcres;

  const loadModis = useCallback(async (lat: number, lon: number) => {
    setModisState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOrnlModisNdvi(lat, lon);
      setModisState({ data, loading: false, error: null });
    } catch (err) {
      setModisState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "ORNL MODIS timeout",
      });
    }
  }, []);

  const loadMeteo = useCallback(async (lat: number, lon: number) => {
    setMeteoState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchOpenMeteoLive(lat, lon);
      setMeteoState({ data, loading: false, error: null });
    } catch (err) {
      setMeteoState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "Open-Meteo unavailable",
      });
    }
  }, []);

  const loadPower = useCallback(async (lat: number, lon: number) => {
    setPowerState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchNasaPowerAgri(lat, lon);
      setPowerState({ data, loading: false, error: null });
    } catch (err) {
      setPowerState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "NASA POWER unavailable",
      });
    }
  }, []);

  const fetchAllFeeds = useCallback(
    (lat: number, lon: number) => {
      void Promise.allSettled([loadModis(lat, lon), loadMeteo(lat, lon), loadPower(lat, lon)]);
    },
    [loadModis, loadMeteo, loadPower]
  );

  // Fetch all feeds whenever coordinates change
  useEffect(() => {
    fetchAllFeeds(coords.lat, coords.lon);
  }, [coords.lat, coords.lon, fetchAllFeeds]);

  // Stop speech synthesis on unmount
  useEffect(() => {
    const exportAgriPdf = () => {
    const activeProviders = [
      modisState.data ? "NASA ORNL MODIS (MOD13Q1)" : null,
      meteoState.data ? "Open-Meteo Soil & ET0" : null,
      powerState.data ? "NASA POWER AG (30d)" : null,
      gibsLayer !== "none" ? "NASA GIBS WMTS" : null,
    ].filter((x): x is string => Boolean(x));

    generateAstraReport({
      moduleName: "Agriculture AI",
      reportTitle: `${selectedCrop.name} (Kc ${selectedCrop.kc})`,
      statusLabel: risks.droughtRisk ? `DROUGHT ${risks.droughtRisk}` : "LIVE TELEMETRY",
      location: locationName,
      coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
      polygonSummary: drawnArea
        ? `${drawnArea.acres} acres (${drawnArea.hectares} ha) • Perimeter ${drawnArea.perimeterKm} km`
        : `${effectiveAcres} acres (default plot)`,
      providers: activeProviders,
      kpis: [
        {
          label: "MODIS NDVI (250m)",
          value: modisState.data ? `${modisState.data.ndvi}` : "Unavailable",
          sub: modisState.data ? `${modisState.data.status} • ${modisState.data.acquisitionDate}` : "ORNL MODIS",
        },
        {
          label: "Root-Zone Soil",
          value: meteoState.data ? `${meteoState.data.currentSoilMoisturePct}%` : "Unavailable",
          sub: meteoState.data ? `Soil Temp: ${meteoState.data.soilTemp6cmC}°C` : "Open-Meteo",
        },
        {
          label: "7-Day Water Deficit",
          value: waterStats ? `${waterStats.totalDeficitMm} mm` : "Unavailable",
          sub: waterStats ? `${waterStats.totalDeficitLiters.toLocaleString()} L (${waterStats.totalSavedLiters.toLocaleString()} L saved)` : "",
        },
        {
          label: "Drought & Pest Risk",
          value: `${risks.droughtRisk ?? "N/A"} / ${risks.pestRisk ?? "N/A"}`,
          sub: risks.pestNote || (powerState.data ? `30d Rain: ${powerState.data.totalRainfall30dMm} mm` : ""),
        },
      ],
      tables: [
        {
          title: "Table 1: 7-Day Dynamic Irrigation & ET0 Schedule",
          head: ["Day", "Rain / Prob", "ET0 / Max", "Irrigation Decision", "Field Advisory"],
          body: schedule.map((r) => [
            r.dayLabel,
            `${r.precipMm} mm (${r.precipProbPct}%)`,
            `${r.et0Mm} mm / ${r.tempMaxC}°C`,
            r.decisionLabel,
            r.fieldAdvisory,
          ]),
        },
        {
          title: "Table 2: Top 4 Recommended Crops for This Plot",
          head: ["Rank", "Crop", "Suitability", "Water Tier", "Seasonal Need", "Live Basis"],
          body: cropSuitability.slice(0, 4).map((c, idx) => [
            `#${idx + 1}`,
            `${c.crop.name} (Kc ${c.crop.kc})`,
            `${c.scorePct}% Match`,
            c.crop.waterTier,
            `${(c.seasonalLiters / 1_000_000).toFixed(2)} ML`,
            c.reason,
          ]),
        },
      ],
      recommendations: [
        immediateAction || "Sync live Open-Meteo feed for today's irrigation guidance.",
        ...(lossScan.anomalies.length > 0
          ? lossScan.anomalies
          : ["No severe drought, flood (>40 mm/day), or heatwave (>35°C) anomalies in 30-day NASA POWER scan."]),
      ],
      advisoryTitle: "Plain-Language Field Briefing",
      advisoryText: briefingBullets.join("\n"),
      filenamePrefix: `astra-agriculture-${locationName}`,
    });
  };

  return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const selectPreset = (preset: (typeof AGRI_PRESETS)[number]) => {
    setLocationName(preset.name);
    setSelectedCropId(preset.defaultCrop);
    setClosedPolygon(null);
    setDrawnArea(null);
    setVertices([]);
    setCoords({ lat: preset.lat, lon: preset.lon, zoom: 8 });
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

  const choosePlace = (p: NominatimPlace) => {
    const shortName = p.display_name.split(",").slice(0, 2).join(",").trim();
    setSearchResults([]);
    setSearchText(shortName);
    setLocationName(shortName);
    setClosedPolygon(null);
    setDrawnArea(null);
    setVertices([]);
    setCoords({ lat: p.lat, lon: p.lon, zoom: 10 });
  };

  const finishPolygon = async () => {
    if (vertices.length < 3) return;
    const area = computeGeodesicArea(vertices);
    setClosedPolygon(vertices);
    setDrawnArea({
      acres: area.acres,
      hectares: area.hectares,
      perimeterKm: area.perimeterKm,
      centroid: area.centroid,
    });
    setSimAcres(Math.max(1, Math.round(area.acres)));
    setDrawingMode(false);
    setPendingAutoCrop(true);
    const [cLon, cLat] = area.centroid;
    setLocationName(`Resolving plot (${cLat.toFixed(3)}°, ${cLon.toFixed(3)}°)...`);
    setCoords({ lat: cLat, lon: cLon, zoom: 13 });
    try {
      const resolved = await reverseGeocodeNominatim(cLat, cLon);
      setLocationName(resolved);
    } catch {
      setLocationName(`${cLat.toFixed(4)}°, ${cLon.toFixed(4)}°`);
    }
  };

  const clearPolygon = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setDrawnArea(null);
    setPendingAutoCrop(false);
    setSimAcres(5);
  };

  // Live 12-crop suitability evaluation for the active location / drawn plot
  const cropSuitability = useMemo(
    () => evaluateCropSuitability(meteoState.data, powerState.data, effectiveAcres),
    [meteoState.data, powerState.data, effectiveAcres]
  );

  // Auto-select #1 highest-scoring suitable crop when a new polygon is drawn
  useEffect(() => {
    if (pendingAutoCrop && !meteoState.loading && !powerState.loading && cropSuitability.length > 0) {
      setSelectedCropId(cropSuitability[0].crop.id);
      setPendingAutoCrop(false);
    }
  }, [pendingAutoCrop, meteoState.loading, powerState.loading, cropSuitability]);

  // Dynamic 7-day schedule
  const schedule = useMemo(() => {
    if (!meteoState.data) return [];
    return buildDynamic7DaySchedule(meteoState.data, selectedCrop, effectiveAcres);
  }, [meteoState.data, selectedCrop, effectiveAcres]);

  // 7-day water totals
  const waterStats = useMemo(() => {
    if (schedule.length === 0) return null;
    const totalNeedMm = Number(schedule.reduce((s, d) => s + d.cropWaterNeedMm, 0).toFixed(1));
    const totalRainMm = Number(schedule.reduce((s, d) => s + d.precipMm, 0).toFixed(1));
    const totalDeficitMm = Number(schedule.reduce((s, d) => s + d.netDeficitMm, 0).toFixed(1));
    const totalDeficitLiters = schedule.reduce((s, d) => s + d.litersForFarm, 0);
    const totalSavedLiters = schedule.reduce((s, d) => s + d.litersSavedForFarm, 0);
    return { totalNeedMm, totalRainMm, totalDeficitMm, totalDeficitLiters, totalSavedLiters };
  }, [schedule]);

  // Live Drought & Pest risks
  const risks = useMemo(
    () => computeLiveRisks(meteoState.data, powerState.data),
    [meteoState.data, powerState.data]
  );

  // Dynamic Immediate Action banner
  const immediateAction = useMemo(() => {
    if (!meteoState.data && !modisState.data) return null;
    const today = schedule[0];
    if (!today) return null;
    if (today.skipIrrigation) {
      return `Skip irrigation today — forecast rain (${today.precipMm} mm) covers ${selectedCrop.name} ET0 demand (${today.cropWaterNeedMm} mm), saving ${today.litersSavedForFarm.toLocaleString()} L across ${effectiveAcres} acres.`;
    }
    if (today.heatAlert) {
      return `Heat-stress alert (${today.tempMaxC}°C max) — apply ${today.netDeficitMm} mm (${today.litersForFarm.toLocaleString()} L total) early morning for ${selectedCrop.name}.`;
    }
    return `Apply ${today.netDeficitMm} mm (${today.litersForFarm.toLocaleString()} L across ${effectiveAcres} ac) today to satisfy ${selectedCrop.name} Kc=${selectedCrop.kc} water demand.`;
  }, [schedule, meteoState.data, modisState.data, selectedCrop, effectiveAcres]);

  // Multilingual Briefing (purely derived from all live state)
  const briefingBullets = useMemo(
    () =>
      buildMultilingualBriefing(
        briefLang,
        selectedCrop,
        locationName,
        effectiveAcres,
        modisState.data,
        meteoState.data,
        schedule
      ),
    [
      briefLang,
      selectedCrop,
      locationName,
      effectiveAcres,
      modisState.data?.ndvi,
      meteoState.data?.currentSoilMoisturePct,
      meteoState.data?.vpdKpa,
      schedule,
    ]
  );

  // Stop speech if briefing content changes
  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [briefingBullets]);

  const toggleSpeak = () => {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(briefingBullets.join(" "));
    utter.lang = briefLang === "mr" ? "mr-IN" : briefLang === "hi" ? "hi-IN" : "en-IN";
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  // Simulator calculation driven by live water deficit + NDVI + crop benchmark
  const simulatorMetrics = useMemo(() => {
    const ndviFactor = modisState.data ? Math.min(1.15, Math.max(0.55, 0.55 + modisState.data.ndvi * 0.75)) : 1.0;
    const dripBoost = 1 + ((dripEfficiencyPct - 65) / 100) * 0.35;
    const harvestTonnes = Number(
      (simAcres * selectedCrop.baseYieldTonnesPerAcre * ndviFactor * dripBoost).toFixed(1)
    );
    const waterAppliedLiters = waterStats
      ? Math.round((waterStats.totalDeficitLiters / effectiveAcres) * simAcres * (100 / Math.max(40, dripEfficiencyPct)))
      : 0;
    const floodBaselineLiters = waterStats
      ? Math.round((waterStats.totalDeficitLiters / effectiveAcres) * simAcres * (100 / 50))
      : 0;
    const waterSavedLiters = Math.max(0, floodBaselineLiters - waterAppliedLiters);
    const projectedRevenueInr = Math.round(harvestTonnes * selectedCrop.priceInrPerTonne);
    return { harvestTonnes, waterSavedLiters, projectedRevenueInr };
  }, [simAcres, dripEfficiencyPct, selectedCrop, modisState.data, waterStats, effectiveAcres]);

  // Satellite Crop-Loss Verifier scan
  const lossScan = useMemo(() => {
    const p = powerState.data;
    const m = modisState.data;
    const anomalies: string[] = [];
    if (p) {
      if (p.heatwaveDays >= 3) anomalies.push(`Heatwave stress: ${p.heatwaveDays} days > 35°C in 30d window`);
      if (p.heavyRainDays >= 1) anomalies.push(`Flood/excess rain risk: ${p.heavyRainDays} day(s) > 40 mm/day`);
      if (p.dryDays >= 24 && p.totalRainfall30dMm < 15) {
        anomalies.push(`Prolonged dry spell: ${p.dryDays} dry days (${p.totalRainfall30dMm} mm total in 30d)`);
      }
    }
    if (m && m.ndvi < 0.25) {
      anomalies.push(`Low canopy reflectance: MODIS NDVI ${m.ndvi} (${m.status}) on ${m.acquisitionDate}`);
    }
    const verdict =
      anomalies.length >= 2
        ? "HIGH CROP-LOSS ANOMALY DETECTED"
        : anomalies.length === 1
        ? "MODERATE WEATHER / CANOPY ANOMALY"
        : "NO SEVERE ORBITAL ANOMALY DETECTED";
    return { anomalies, verdict };
  }, [powerState.data, modisState.data]);

  const exportAgriPdf = () => {
    const activeProviders = [
      modisState.data ? "NASA ORNL MODIS (MOD13Q1)" : null,
      meteoState.data ? "Open-Meteo Soil & ET0" : null,
      powerState.data ? "NASA POWER AG (30d)" : null,
      gibsLayer !== "none" ? "NASA GIBS WMTS" : null,
    ].filter((x): x is string => Boolean(x));

    generateAstraReport({
      moduleName: "Agriculture AI",
      reportTitle: `${selectedCrop.name} (Kc ${selectedCrop.kc})`,
      statusLabel: risks.droughtRisk ? `DROUGHT ${risks.droughtRisk}` : "LIVE TELEMETRY",
      location: locationName,
      coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
      polygonSummary: drawnArea
        ? `${drawnArea.acres} acres (${drawnArea.hectares} ha) • Perimeter ${drawnArea.perimeterKm} km`
        : `${effectiveAcres} acres (default plot)`,
      providers: activeProviders,
      kpis: [
        {
          label: "MODIS NDVI (250m)",
          value: modisState.data ? `${modisState.data.ndvi}` : "Unavailable",
          sub: modisState.data ? `${modisState.data.status} • ${modisState.data.acquisitionDate}` : "ORNL MODIS",
        },
        {
          label: "Root-Zone Soil",
          value: meteoState.data ? `${meteoState.data.currentSoilMoisturePct}%` : "Unavailable",
          sub: meteoState.data ? `Soil Temp: ${meteoState.data.soilTemp6cmC}°C` : "Open-Meteo",
        },
        {
          label: "7-Day Water Deficit",
          value: waterStats ? `${waterStats.totalDeficitMm} mm` : "Unavailable",
          sub: waterStats ? `${waterStats.totalDeficitLiters.toLocaleString()} L (${waterStats.totalSavedLiters.toLocaleString()} L saved)` : "",
        },
        {
          label: "Drought & Pest Risk",
          value: `${risks.droughtRisk ?? "N/A"} / ${risks.pestRisk ?? "N/A"}`,
          sub: risks.pestNote || (powerState.data ? `30d Rain: ${powerState.data.totalRainfall30dMm} mm` : ""),
        },
      ],
      tables: [
        {
          title: "Table 1: 7-Day Dynamic Irrigation & ET0 Schedule",
          head: ["Day", "Rain / Prob", "ET0 / Max", "Irrigation Decision", "Field Advisory"],
          body: schedule.map((r) => [
            r.dayLabel,
            `${r.precipMm} mm (${r.precipProbPct}%)`,
            `${r.et0Mm} mm / ${r.tempMaxC}°C`,
            r.decisionLabel,
            r.fieldAdvisory,
          ]),
        },
        {
          title: "Table 2: Top 4 Recommended Crops for This Plot",
          head: ["Rank", "Crop", "Suitability", "Water Tier", "Seasonal Need", "Live Basis"],
          body: cropSuitability.slice(0, 4).map((c, idx) => [
            `#${idx + 1}`,
            `${c.crop.name} (Kc ${c.crop.kc})`,
            `${c.scorePct}% Match`,
            c.crop.waterTier,
            `${(c.seasonalLiters / 1_000_000).toFixed(2)} ML`,
            c.reason,
          ]),
        },
      ],
      recommendations: [
        immediateAction || "Sync live Open-Meteo feed for today's irrigation guidance.",
        ...(lossScan.anomalies.length > 0
          ? lossScan.anomalies
          : ["No severe drought, flood (>40 mm/day), or heatwave (>35°C) anomalies in 30-day NASA POWER scan."]),
      ],
      advisoryTitle: "Plain-Language Field Briefing",
      advisoryText: briefingBullets.join("\n"),
      filenamePrefix: `astra-agriculture-${locationName}`,
    });
  };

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
            100% Live NASA ORNL MODIS NDVI • NASA POWER 30d • NASA GIBS WMTS • Open-Meteo Soil &amp; ET0 Forecast
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={() => fetchAllFeeds(coords.lat, coords.lon)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#269B70]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#269B70] ${modisState.loading || meteoState.loading || powerState.loading ? "animate-spin" : ""}`} />
            Sync Live Feeds
          </button>
          <button
            type="button"
            onClick={exportAgriPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#20A69A]" />
            Export Briefing PDF
          </button>
        </div>
      </div>

      {/* 1. Top Control Bar: Nominatim Search, Presets, Crop Selector */}
      <div className="glass-panel p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <form onSubmit={handleNominatimSearch} className="lg:col-span-6 relative flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search any village, city, or farm (OpenStreetMap Nominatim)..."
                className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#269B70]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-2 rounded-xl bg-[#269B70] hover:bg-[#1D7D59] text-white text-xs font-semibold disabled:opacity-60"
            >
              {searching ? "..." : "Search"}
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

          <div className="lg:col-span-4 flex flex-wrap gap-1.5">
            {AGRI_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  locationName === p.name
                    ? "bg-[#269B70] text-white border-[#1D7D59]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#269B70]"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            <select
              value={selectedCropId}
              onChange={(e) => setSelectedCropId(e.target.value)}
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs font-semibold text-[#172B43] focus:outline-none focus:border-[#269B70]"
              aria-label="Crop Selector"
            >
              {CROP_PROFILES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Kc {c.kc})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#536579]">
          <span>
            Active Region: <strong className="text-[#172B43]">{locationName}</strong> ({coords.lat.toFixed(4)}°, {coords.lon.toFixed(4)}°)
          </span>
          <span>
            Farm Area: <strong className="text-[#172B43]">{effectiveAcres} acres</strong> ({(effectiveAcres * 0.404686).toFixed(2)} ha)
            {!drawnArea && " • default 5 ac (draw boundary to customize)"}
          </span>
        </div>
      </div>

      {/* 2. Four Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Canopy Health & Live MODIS NDVI */}
        <div className="glass-panel-emerald p-4">
          <div className="text-[11px] text-[#536579] font-medium">Canopy Health &amp; Live NDVI</div>
          {modisState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Fetching NASA ORNL MODIS...</div>
          ) : modisState.data ? (
            <>
              <div className="text-xl font-display font-bold text-[#269B70] mt-1">
                {modisState.data.ndvi} • {modisState.data.status}
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                MOD13Q1 250m • Acquired {modisState.data.acquisitionDate}
              </div>
            </>
          ) : (
            <UnavailableRetry onRetry={() => loadModis(coords.lat, coords.lon)} />
          )}
        </div>

        {/* KPI 2: Live 7-Day Water Deficit / Savings */}
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium">Live 7-Day Water Deficit / Savings</div>
          {meteoState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Fetching Open-Meteo ET0...</div>
          ) : waterStats ? (
            <>
              <div className="text-xl font-display font-bold text-[#0868C5] mt-1">
                {waterStats.totalDeficitMm} mm ({waterStats.totalDeficitLiters.toLocaleString()} L)
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                Rain-saved: {waterStats.totalSavedLiters.toLocaleString()} L • {selectedCrop.name} Kc {selectedCrop.kc}
              </div>
            </>
          ) : (
            <UnavailableRetry onRetry={() => loadMeteo(coords.lat, coords.lon)} />
          )}
        </div>

        {/* KPI 3: Live Root-Zone Soil Moisture & Temp */}
        <div className="glass-panel p-4">
          <div className="text-[11px] text-[#536579] font-medium flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-[#2878C7]" />
            Live Root-Zone Moisture &amp; Temp
          </div>
          {meteoState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Fetching Open-Meteo soil...</div>
          ) : meteoState.data ? (
            <>
              <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                {meteoState.data.currentSoilMoisturePct}% / {meteoState.data.soilTemp6cmC}°C
              </div>
              <div className="text-[10px] text-[#536579] mt-0.5">
                9–27cm root zone • 0–1cm surface: {meteoState.data.surfaceMoisturePct}%
              </div>
            </>
          ) : (
            <UnavailableRetry onRetry={() => loadMeteo(coords.lat, coords.lon)} />
          )}
        </div>

        {/* KPI 4: Live Drought & Pest/Fungal Risk */}
        <div className="glass-panel-gold p-4">
          <div className="text-[11px] text-[#536579] font-medium">Live Drought &amp; Pest/Fungal Risk</div>
          {meteoState.loading && powerState.loading ? (
            <div className="text-xs text-[#536579] mt-2">Evaluating live climate signals...</div>
          ) : risks.droughtRisk || risks.pestRisk ? (
            <>
              <div className="text-sm font-display font-bold text-[#9E6E12] mt-1 flex items-center gap-1.5">
                <Bug className="w-4 h-4" />
                Drought: {risks.droughtRisk ?? "N/A"} | Pest: {risks.pestRisk ?? "N/A"}
              </div>
              <div className="text-[10px] text-[#7A540C] mt-0.5">
                {risks.pestNote} {powerState.data ? `• 30d Rain: ${powerState.data.totalRainfall30dMm} mm` : ""}
              </div>
            </>
          ) : (
            <UnavailableRetry onRetry={() => fetchAllFeeds(coords.lat, coords.lon)} />
          )}
        </div>
      </div>

      {/* 3. 100% Dynamic 7-Day Schedule + NASA GIBS / Polygon Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#269B70]" />
              100% Dynamic 7-Day Irrigation &amp; Field Schedule
            </h2>
            <ProvenanceBadge mode="LIVE" />
          </div>

          {meteoState.error ? (
            <div className="p-4 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/30">
              <UnavailableRetry
                label={`Open-Meteo Live Feed Unavailable (${meteoState.error})`}
                onRetry={() => loadMeteo(coords.lat, coords.lon)}
              />
            </div>
          ) : (
            <>
              {immediateAction && (
                <div className="p-3.5 rounded-xl bg-[#269B70]/10 border border-[#269B70]/30 text-xs text-[#172B43]">
                  <strong className="text-[#1D7D59]">Immediate Action:</strong> {immediateAction}
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 text-[#536579] border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2 border-r border-slate-200 whitespace-nowrap font-semibold">
                        Day
                      </th>
                      <th className="px-2.5 py-2 border-r border-slate-200 whitespace-nowrap font-semibold">
                        Rain / Prob / ET0 / Max
                      </th>
                      <th className="px-2.5 py-2 border-r border-slate-200 whitespace-nowrap font-semibold">
                        Irrigation Decision
                      </th>
                      <th className="px-2.5 py-2 min-w-[180px] font-semibold">
                        Field Advisory
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {schedule.map((row) => (
                      <tr key={row.date} className="odd:bg-white even:bg-slate-50/40 hover:bg-slate-50/80 transition">
                        <td className="px-2.5 py-2 border-b border-r border-slate-200 font-mono font-semibold text-[#0868C5] whitespace-nowrap">
                          {row.dayLabel}
                        </td>
                        <td className="px-2.5 py-2 border-b border-r border-slate-200 font-mono text-[11px] text-[#536579] whitespace-nowrap">
                          {row.precipMm}mm ({row.precipProbPct}%) / {row.et0Mm}mm / {row.tempMaxC}°C
                        </td>
                        <td className="px-2.5 py-2 border-b border-r border-slate-200 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              row.skipIrrigation
                                ? "bg-[#269B70]/15 text-[#1D7D59]"
                                : row.heatAlert
                                ? "bg-[#D95C63]/15 text-[#B4383F]"
                                : "bg-[#2878C7]/15 text-[#0868C5]"
                            }`}
                          >
                            {row.decisionLabel}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 border-b border-slate-200 min-w-[180px] text-[#536579] leading-snug">
                          {row.fieldAdvisory}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Map + GIBS + Polygon */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#2878C7]" />
              NASA GIBS &amp; Farm Boundary Map
            </h2>
            {drawnArea && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#269B70]/15 text-[#1D7D59] text-[11px] font-bold">
                {drawnArea.acres} ac ({drawnArea.hectares} ha)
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
              min={MIN_GIBS_DATE}
              max={MAX_GIBS_DATE}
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
            center={[coords.lon, coords.lat]}
            zoom={coords.zoom}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
            onMarkerClick={(mk) => {
              const p = AGRI_PRESETS.find((x) => x.id === mk.id);
              if (p) selectPreset(p);
            }}
            markers={AGRI_PRESETS.map((p) => ({
              id: p.id,
              title: p.name,
              subtitle: `Preset Region (${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°)`,
              latitude: p.lat,
              longitude: p.lon,
              color: locationName === p.name ? "#269B70" : "#2878C7",
            }))}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setClosedPolygon(null);
                setDrawnArea(null);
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
                Finish Boundary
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
          <SavedZonesBar
            module="agriculture"
            closedPolygon={closedPolygon}
            defaultLabel={locationName || "Farm Plot"}
            onLoadPolygon={(poly) => {
              setVertices(poly);
              setClosedPolygon(poly);
              setDrawingMode(false);
            }}
          />
        </div>
      </div>

      {/* Drawn Plot Profile & Live Crop Suitability Engine (auto-appears when polygon drawn) */}
      {drawnArea && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 glass-panel-emerald p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#269B70]" />
                Drawn Plot Profile
              </h2>
              <ProvenanceBadge mode="LIVE" />
            </div>

            <div className="p-3 rounded-xl bg-white/80 border border-[#D8E1EB] text-xs space-y-1">
              <div className="text-[11px] text-[#536579]">Resolved Location</div>
              <div className="font-bold text-[#172B43]">{locationName}</div>
              <div className="font-mono text-[11px] text-[#536579]">
                Centroid: {drawnArea.centroid[1].toFixed(5)}°, {drawnArea.centroid[0].toFixed(5)}°
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-white/80 border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Area</div>
                <div className="font-display font-bold text-[#269B70] text-base">
                  {drawnArea.acres} ac
                </div>
                <div className="text-[10px] text-[#536579]">{drawnArea.hectares} hectares</div>
              </div>
              <div className="p-3 rounded-xl bg-white/80 border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Perimeter &amp; Elevation</div>
                <div className="font-display font-bold text-[#0868C5] text-base">
                  {drawnArea.perimeterKm} km
                </div>
                <div className="text-[10px] text-[#536579]">
                  Elev: {meteoState.data?.elevationM !== null && meteoState.data?.elevationM !== undefined ? `${meteoState.data.elevationM} m` : "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/80 border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Live MODIS NDVI</div>
                <div className="font-bold text-[#172B43] mt-0.5">
                  {modisState.data ? `${modisState.data.ndvi} (${modisState.data.status})` : modisState.loading ? "Loading..." : "Unavailable"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/80 border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Soil &amp; 30d Rain</div>
                <div className="font-bold text-[#172B43] mt-0.5">
                  {meteoState.data ? `${meteoState.data.currentSoilMoisturePct}% / ${meteoState.data.soilTemp6cmC}°C` : "—"}
                </div>
                <div className="text-[10px] text-[#536579]">
                  30d Rain: {powerState.data ? `${powerState.data.totalRainfall30dMm} mm` : "—"}
                </div>
              </div>
            </div>
          </div>

          <div className="xl:col-span-7 glass-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-[#269B70]" />
                  Recommended Crops for This Plot (Top 4 of 12)
                </h2>
                <p className="text-[11px] text-[#536579]">
                  Scored against live Open-Meteo + NASA POWER temp, root-zone moisture, solar irradiance &amp; {cropSuitability[0]?.season} season
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cropSuitability.slice(0, 4).map((item, idx) => {
                const isApplied = selectedCropId === item.crop.id;
                const exportAgriPdf = () => {
    const activeProviders = [
      modisState.data ? "NASA ORNL MODIS (MOD13Q1)" : null,
      meteoState.data ? "Open-Meteo Soil & ET0" : null,
      powerState.data ? "NASA POWER AG (30d)" : null,
      gibsLayer !== "none" ? "NASA GIBS WMTS" : null,
    ].filter((x): x is string => Boolean(x));

    generateAstraReport({
      moduleName: "Agriculture AI",
      reportTitle: `${selectedCrop.name} (Kc ${selectedCrop.kc})`,
      statusLabel: risks.droughtRisk ? `DROUGHT ${risks.droughtRisk}` : "LIVE TELEMETRY",
      location: locationName,
      coordinates: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°`,
      polygonSummary: drawnArea
        ? `${drawnArea.acres} acres (${drawnArea.hectares} ha) • Perimeter ${drawnArea.perimeterKm} km`
        : `${effectiveAcres} acres (default plot)`,
      providers: activeProviders,
      kpis: [
        {
          label: "MODIS NDVI (250m)",
          value: modisState.data ? `${modisState.data.ndvi}` : "Unavailable",
          sub: modisState.data ? `${modisState.data.status} • ${modisState.data.acquisitionDate}` : "ORNL MODIS",
        },
        {
          label: "Root-Zone Soil",
          value: meteoState.data ? `${meteoState.data.currentSoilMoisturePct}%` : "Unavailable",
          sub: meteoState.data ? `Soil Temp: ${meteoState.data.soilTemp6cmC}°C` : "Open-Meteo",
        },
        {
          label: "7-Day Water Deficit",
          value: waterStats ? `${waterStats.totalDeficitMm} mm` : "Unavailable",
          sub: waterStats ? `${waterStats.totalDeficitLiters.toLocaleString()} L (${waterStats.totalSavedLiters.toLocaleString()} L saved)` : "",
        },
        {
          label: "Drought & Pest Risk",
          value: `${risks.droughtRisk ?? "N/A"} / ${risks.pestRisk ?? "N/A"}`,
          sub: risks.pestNote || (powerState.data ? `30d Rain: ${powerState.data.totalRainfall30dMm} mm` : ""),
        },
      ],
      tables: [
        {
          title: "Table 1: 7-Day Dynamic Irrigation & ET0 Schedule",
          head: ["Day", "Rain / Prob", "ET0 / Max", "Irrigation Decision", "Field Advisory"],
          body: schedule.map((r) => [
            r.dayLabel,
            `${r.precipMm} mm (${r.precipProbPct}%)`,
            `${r.et0Mm} mm / ${r.tempMaxC}°C`,
            r.decisionLabel,
            r.fieldAdvisory,
          ]),
        },
        {
          title: "Table 2: Top 4 Recommended Crops for This Plot",
          head: ["Rank", "Crop", "Suitability", "Water Tier", "Seasonal Need", "Live Basis"],
          body: cropSuitability.slice(0, 4).map((c, idx) => [
            `#${idx + 1}`,
            `${c.crop.name} (Kc ${c.crop.kc})`,
            `${c.scorePct}% Match`,
            c.crop.waterTier,
            `${(c.seasonalLiters / 1_000_000).toFixed(2)} ML`,
            c.reason,
          ]),
        },
      ],
      recommendations: [
        immediateAction || "Sync live Open-Meteo feed for today's irrigation guidance.",
        ...(lossScan.anomalies.length > 0
          ? lossScan.anomalies
          : ["No severe drought, flood (>40 mm/day), or heatwave (>35°C) anomalies in 30-day NASA POWER scan."]),
      ],
      advisoryTitle: "Plain-Language Field Briefing",
      advisoryText: briefingBullets.join("\n"),
      filenamePrefix: `astra-agriculture-${locationName}`,
    });
  };

  return (
                  <div
                    key={item.crop.id}
                    className={`p-3.5 rounded-xl border transition space-y-2 ${
                      isApplied
                        ? "bg-[#269B70]/10 border-[#269B70]"
                        : "bg-[#F7F9FC] border-[#D8E1EB] hover:border-[#2878C7]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display font-bold text-sm text-[#172B43]">
                        #{idx + 1} {item.crop.name}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#269B70]/15 text-[#1D7D59] text-[11px] font-bold">
                        {item.scorePct}% Match
                      </span>
                    </div>

                    <p className="text-[11px] text-[#536579] leading-relaxed">{item.reason}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          item.crop.waterTier === "Low"
                            ? "bg-[#269B70]/15 text-[#1D7D59]"
                            : item.crop.waterTier === "Medium"
                            ? "bg-[#2878C7]/15 text-[#0868C5]"
                            : "bg-[#E5AD43]/20 text-[#9E6E12]"
                        }`}
                      >
                        Water: {item.crop.waterTier} • {(item.seasonalLiters / 1_000_000).toFixed(2)} ML/season
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedCropId(item.crop.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                          isApplied
                            ? "bg-[#269B70] text-white"
                            : "bg-white border border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                        }`}
                      >
                        {isApplied ? "Applied to Schedule" : "Apply to Schedule"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 4. Multilingual Plain-Language Farmer Briefing + Voice */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Plain-Language Field Briefing
            </h2>
            <p className="text-[11px] text-[#536579]">
              Generated dynamically from live MODIS NDVI, root-zone soil moisture, and 7-day Open-Meteo rain forecast
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["en", "English"],
                ["mr", "मराठी"],
                ["hi", "हिंदी"],
              ] as Array<[BriefingLang, string]>
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setBriefLang(code)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border transition ${
                  briefLang === code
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
              className="px-3 py-1 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {speaking ? "Stop" : "Listen"}
            </button>
          </div>
        </div>

        <ul className="space-y-2 text-xs text-[#172B43] bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl p-4">
          {briefingBullets.map((line, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#269B70]/15 text-[#1D7D59] font-bold text-[11px] flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 5. Tabbed Bottom Analytics */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-[#D8E1EB] pb-3">
          {[
            { id: "telemetry", label: "30-Day Orbital Telemetry Chart", icon: Droplets },
            { id: "simulator", label: "Yield & ₹ Revenue Simulator", icon: IndianRupee },
            { id: "verifier", label: "Satellite Crop-Loss Verifier", icon: ShieldAlert },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === id
                  ? "bg-[#2878C7] text-white shadow-xs"
                  : "bg-[#F7F9FC] text-[#536579] hover:text-[#172B43]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === "telemetry" && (
          <div className="space-y-3">
            {powerState.loading ? (
              <div className="text-xs text-[#536579] py-8 text-center">
                Fetching 30-day NASA POWER AG climatology...
              </div>
            ) : powerState.data ? (
              <>
                <div className="flex flex-wrap items-center justify-between text-xs text-[#536579]">
                  <span>
                    Window: {powerState.data.startDate} → {powerState.data.endDate} (all -999 fill values filtered)
                  </span>
                  <span className="font-mono">
                    30d Rain: {powerState.data.totalRainfall30dMm} mm • Mean Temp: {powerState.data.meanTemp30dC ?? "--"}°C
                  </span>
                </div>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={powerState.data.series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#536579" }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#536579" }} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#2878C7" }} />
                      <Tooltip />
                      <Bar yAxisId="right" dataKey="precipMm" name="Rainfall (mm)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      <Line yAxisId="left" type="monotone" dataKey="soilMoistureRootPct" name="Root Soil Moisture (%)" stroke="#269B70" strokeWidth={2.2} dot={false} />
                      <Line yAxisId="left" type="monotone" dataKey="tempC" name="Air Temp (°C)" stroke="#E5AD43" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <UnavailableRetry
                label={`NASA POWER Unavailable (${powerState.error})`}
                onRetry={() => loadPower(coords.lat, coords.lon)}
              />
            )}
          </div>
        )}

        {activeTab === "simulator" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="flex justify-between text-xs font-semibold text-[#172B43] mb-1">
                  <span>Farm Size (Acres)</span>
                  <span className="font-mono text-[#2878C7]">{simAcres} ac</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={1}
                  value={simAcres}
                  onChange={(e) => setSimAcres(Number(e.target.value))}
                  className="w-full accent-[#2878C7]"
                />
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="flex justify-between text-xs font-semibold text-[#172B43] mb-1">
                  <span>Drip Irrigation Efficiency (%)</span>
                  <span className="font-mono text-[#269B70]">{dripEfficiencyPct}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={1}
                  value={dripEfficiencyPct}
                  onChange={(e) => setDripEfficiencyPct(Number(e.target.value))}
                  className="w-full accent-[#269B70]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Estimated {selectedCrop.name} Harvest</div>
                <div className="text-2xl font-display font-bold text-[#172B43] mt-1">
                  {simulatorMetrics.harvestTonnes} tonnes
                </div>
                <div className="text-[10px] text-[#536579]">Weighted by live MODIS NDVI</div>
              </div>
              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">7-Day Water Saved vs Flood</div>
                <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                  {simulatorMetrics.waterSavedLiters.toLocaleString()} L
                </div>
                <div className="text-[10px] text-[#536579]">Driven by live Open-Meteo ET0 deficit</div>
              </div>
              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[11px] text-[#536579]">Projected Gross Revenue</div>
                <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
                  ₹{simulatorMetrics.projectedRevenueInr.toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] text-[#536579]">
                  Benchmark: ₹{selectedCrop.priceInrPerTonne.toLocaleString("en-IN")}/t
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "verifier" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#172B43]">
                  Orbital Scan Verdict:{" "}
                  <span className={lossScan.anomalies.length > 0 ? "text-[#D95C63]" : "text-[#269B70]"}>
                    {lossScan.verdict}
                  </span>
                </div>
                <div className="text-[11px] text-[#536579] mt-0.5">
                  Coords: {coords.lat.toFixed(4)}°, {coords.lon.toFixed(4)}° • Crop: {selectedCrop.name} • Area: {effectiveAcres} ac
                </div>
              </div>

              <button
                type="button"
                onClick={exportAgriPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#20A69A]" />
                Export Formal PDF Briefing
              </button>
            </div>

            {lossScan.anomalies.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[#269B70]/10 border border-[#269B70]/30 text-xs text-[#1D7D59]">
                No drought, flood (&gt;40 mm/day), or heatwave (&gt;35°C) anomalies detected in the 30-day NASA POWER window or latest MODIS NDVI.
              </div>
            ) : (
              <ul className="space-y-2 text-xs">
                {lossScan.anomalies.map((a, idx) => (
                  <li key={idx} className="p-3 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/30 text-[#B4383F] font-medium">
                    {a}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Live Telemetry Status Footer */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-3">
          {[
            {
              name: "NASA POWER",
              ok: Boolean(powerState.data),
              loading: powerState.loading,
              ts: powerState.data?.latestValidDate || "—",
            },
            {
              name: "NASA ORNL MODIS",
              ok: Boolean(modisState.data),
              loading: modisState.loading,
              ts: modisState.data?.acquisitionDate || "—",
            },
            {
              name: "NASA GIBS",
              ok: true,
              loading: false,
              ts: gibsLayer === "none" ? "Esri HD" : gibsDate,
            },
            {
              name: "Open-Meteo",
              ok: Boolean(meteoState.data),
              loading: meteoState.loading,
              ts: meteoState.data ? new Date(meteoState.data.fetchedAt).toLocaleTimeString() : "—",
            },
          ].map((p) => (
            <div key={p.name} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F9FC] border border-[#D8E1EB]">
              {p.loading ? (
                <RefreshCw className="w-3 h-3 animate-spin text-[#2878C7]" />
              ) : p.ok ? (
                <CheckCircle2 className="w-3 h-3 text-[#269B70]" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-[#D95C63]" />
              )}
              <span className="font-semibold text-[#172B43]">{p.name}</span>
              <span className="font-mono text-[#536579]">({p.ts})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
