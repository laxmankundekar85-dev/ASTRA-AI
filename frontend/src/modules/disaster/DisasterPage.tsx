import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Download,
  Flame,
  Globe,
  Hospital,
  Layers,
  MapPin,
  Megaphone,
  Pentagon,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from "lucide-react";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { generateAstraReport } from "../../utils/generateAstraReport";
import { getTodayLocalISO } from "../../utils/dateHelpers";
import {
  buildCapBroadcast,
  CapLang,
  computeImpactZoneGeometry,
  computeTacticalAssessment,
  DEFAULT_DISASTER_GIBS_DATE,
  DISASTER_GIBS_LAYERS,
  DisasterGibsLayerId,
  fetchIncidentFloodDischarge,
  fetchIncidentWeatherWind,
  fetchNasaEonetEvents,
  fetchOverpassFacilities,
  fetchUsgsEarthquakes,
  HazardFilter,
  isInSouthAsia,
  LiveHazardEvent,
  OpenMeteoFloodData,
  OpenMeteoWeatherWind,
  OverpassFacility,
  RegionScope,
  reverseGeocodeDisaster,
  searchDisasterNominatim,
} from "./disasterApi";
import { DisasterLiveMap } from "./DisasterLiveMap";
import { GibsChangeComparator } from "./GibsChangeComparator";
import { DamagePixelEstimator, PixelBreakdown } from "./DamagePixelEstimator";

type FeedBox<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function UnavailableRetry({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D95C63]/15 text-[#B4383F] text-[11px] font-semibold">
        <AlertTriangle className="w-3 h-3" />
        {label}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#D8E1EB] hover:border-[#2878C7] text-[11px] font-semibold text-[#172B43]"
      >
        <RefreshCw className="w-3 h-3" />
        Retry
      </button>
    </div>
  );
}

export function DisasterPage() {
  // Primary hazard feeds
  const [eonetState, setEonetState] = useState<FeedBox<LiveHazardEvent[]>>({
    data: null,
    loading: true,
    error: null,
  });
  const [usgsState, setUsgsState] = useState<FeedBox<LiveHazardEvent[]>>({
    data: null,
    loading: true,
    error: null,
  });

  // Filters & Map controls
  const [hazardFilter, setHazardFilter] = useState<HazardFilter>("all");
  const [regionScope, setRegionScope] = useState<RegionScope>("global");
  const [regionSwitchNote, setRegionSwitchNote] = useState<string>("");
  const [gibsLayer, setGibsLayer] = useState<DisasterGibsLayerId>("fires");
  const [gibsDate, setGibsDate] = useState(DEFAULT_DISASTER_GIBS_DATE);
  const [gibsOpacity, setGibsOpacity] = useState(0.6);

  // Nominatim search
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);

  // Active selected incident or clicked coordinate
  const [selectedEvent, setSelectedEvent] = useState<LiveHazardEvent | null>(null);
  const [mapView, setMapView] = useState<{ center: [number, number]; zoom: number }>({
    center: [25, 18],
    zoom: 1.8,
  });

  // Incident telemetry feeds
  const [resolvedPlace, setResolvedPlace] = useState<string>("");
  const [weatherState, setWeatherState] = useState<FeedBox<OpenMeteoWeatherWind>>({
    data: null,
    loading: false,
    error: null,
  });
  const [floodState, setFloodState] = useState<FeedBox<OpenMeteoFloodData>>({
    data: null,
    loading: false,
    error: null,
  });
  const [overpassState, setOverpassState] = useState<FeedBox<OverpassFacility[]>>({
    data: null,
    loading: false,
    error: null,
  });

  // Impact Zone polygon drawing
  const [drawingMode, setDrawingMode] = useState(false);
  const [vertices, setVertices] = useState<Array<[number, number]>>([]);
  const [closedPolygon, setClosedPolygon] = useState<Array<[number, number]> | null>(null);
  const [drawnZone, setDrawnZone] = useState<{
    areaKm2: number;
    hectares: number;
    perimeterKm: number;
    equivRadiusKm: number;
  } | null>(null);

  // CAP Multilingual Broadcast & Drone stats
  const [showCap, setShowCap] = useState(false);
  const [capLang, setCapLang] = useState<CapLang>("en");
  const [speaking, setSpeaking] = useState(false);
  const [droneStats, setDroneStats] = useState<PixelBreakdown | null>(null);

  const loadEonet = useCallback(async () => {
    setEonetState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchNasaEonetEvents();
      setEonetState({ data, loading: false, error: null });
    } catch (err) {
      setEonetState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "NASA EONET unavailable",
      });
    }
  }, []);

  const loadUsgs = useCallback(async () => {
    setUsgsState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchUsgsEarthquakes();
      setUsgsState({ data, loading: false, error: null });
    } catch (err) {
      setUsgsState({
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : "USGS Seismic unavailable",
      });
    }
  }, []);

  const syncAllHazards = useCallback(() => {
    void Promise.allSettled([loadEonet(), loadUsgs()]);
  }, [loadEonet, loadUsgs]);

  useEffect(() => {
    syncAllHazards();
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [syncAllHazards]);

  const allEvents = useMemo(
    () => [...(eonetState.data || []), ...(usgsState.data || [])],
    [eonetState.data, usgsState.data]
  );

  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (hazardFilter !== "all" && ev.category !== hazardFilter) return false;
      if (regionScope === "south_asia" && !isInSouthAsia(ev.latitude, ev.longitude)) return false;
      return true;
    });
  }, [allEvents, hazardFilter, regionScope]);

  const loadIncidentTelemetry = useCallback(async (ev: LiveHazardEvent) => {
    setResolvedPlace(`${ev.latitude.toFixed(3)}°, ${ev.longitude.toFixed(3)}°`);
    setWeatherState({ data: null, loading: true, error: null });
    setFloodState({ data: null, loading: true, error: null });
    setOverpassState({ data: null, loading: true, error: null });

    void reverseGeocodeDisaster(ev.latitude, ev.longitude)
      .then((place) => setResolvedPlace(place))
      .catch(() => {});

    void fetchIncidentWeatherWind(ev.latitude, ev.longitude)
      .then((data) => setWeatherState({ data, loading: false, error: null }))
      .catch((err) =>
        setWeatherState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : "Weather unavailable",
        })
      );

    void fetchIncidentFloodDischarge(ev.latitude, ev.longitude)
      .then((data) => setFloodState({ data, loading: false, error: null }))
      .catch((err) =>
        setFloodState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : "Flood API unavailable",
        })
      );

    void fetchOverpassFacilities(ev.latitude, ev.longitude)
      .then((data) => setOverpassState({ data, loading: false, error: null }))
      .catch((err) =>
        setOverpassState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : "Overpass unavailable",
        })
      );
  }, []);

  const selectIncident = useCallback(
    (ev: LiveHazardEvent, zoom?: number) => {
      const targetZoom = zoom ?? (ev.category === "earthquake" ? 6.0 : 7.5);
      setSelectedEvent(ev);
      setMapView({ center: [ev.longitude, ev.latitude], zoom: targetZoom });
      void loadIncidentTelemetry(ev);
    },
    [loadIncidentTelemetry]
  );

  // Auto-select first live hazard when feeds load
  useEffect(() => {
    if (!selectedEvent && filteredEvents.length > 0) {
      selectIncident(filteredEvents[0], 5.5);
    }
  }, [filteredEvents, selectedEvent, selectIncident]);

  const hazardCounts = useMemo(() => {
    const scopeEvents =
      regionScope === "south_asia"
        ? allEvents.filter((ev) => isInSouthAsia(ev.latitude, ev.longitude))
        : allEvents;
    return {
      all: scopeEvents.length,
      wildfire: scopeEvents.filter((e) => e.category === "wildfire").length,
      earthquake: scopeEvents.filter((e) => e.category === "earthquake").length,
      storm: scopeEvents.filter((e) => e.category === "storm").length,
      flood: scopeEvents.filter((e) => e.category === "flood").length,
    };
  }, [allEvents, regionScope]);

  const handleHazardFilterClick = (filterId: HazardFilter) => {
    setHazardFilter(filterId);
    setRegionSwitchNote("");

    let nextScope = regionScope;
    let matches = allEvents.filter((ev) => {
      if (filterId !== "all" && ev.category !== filterId) return false;
      if (nextScope === "south_asia" && !isInSouthAsia(ev.latitude, ev.longitude)) return false;
      return true;
    });

    if (matches.length === 0 && regionScope === "south_asia") {
      nextScope = "global";
      setRegionScope("global");
      setRegionSwitchNote("0 in India — switched to Global view");
      matches = allEvents.filter((ev) => filterId === "all" || ev.category === filterId);
    }

    if (matches.length > 0) {
      selectIncident(matches[0], 5.5);
    }
  };

  const handleRegionChange = (scope: RegionScope) => {
    setRegionScope(scope);
    setRegionSwitchNote("");
    if (scope === "south_asia") {
      setMapView({ center: [78.96, 21.5], zoom: 4.5 });
    } else {
      setMapView({ center: [30, 18], zoom: 2.0 });
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const res = await searchDisasterNominatim(searchText);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const inspectCoordinate = (lat: number, lon: number, label?: string) => {
    const customEv: LiveHazardEvent = {
      id: `point-${lat.toFixed(3)}-${lon.toFixed(3)}`,
      source: "CUSTOM_POINT",
      title: label || `Coordinate Inspection (${lat.toFixed(3)}°, ${lon.toFixed(3)}°)`,
      category: "flood",
      categoryLabel: "Coordinate Risk Scan",
      latitude: lat,
      longitude: lon,
      timestamp: new Date().toISOString(),
    };
    selectIncident(customEv, 9.5);
  };

  const finishImpactZone = () => {
    if (vertices.length < 3) return;
    const geom = computeImpactZoneGeometry(vertices);
    setClosedPolygon(vertices);
    setDrawnZone({
      areaKm2: geom.areaKm2,
      hectares: geom.hectares,
      perimeterKm: geom.perimeterKm,
      equivRadiusKm: geom.equivRadiusKm,
    });
    setDrawingMode(false);
    const [cLon, cLat] = geom.centroid;
    const zoneEv: LiveHazardEvent = {
      id: `zone-${cLat.toFixed(3)}-${cLon.toFixed(3)}`,
      source: "CUSTOM_POINT",
      title: `Drawn Impact Zone (${geom.areaKm2} km²)`,
      category: "wildfire",
      categoryLabel: "Custom Impact Zone",
      latitude: cLat,
      longitude: cLon,
      timestamp: new Date().toISOString(),
    };
    selectIncident(zoneEv, 11.5);
  };

  const clearImpactZone = () => {
    setDrawingMode(false);
    setVertices([]);
    setClosedPolygon(null);
    setDrawnZone(null);
  };

  const tactical = useMemo(() => {
    if (!selectedEvent) return null;
    const base = computeTacticalAssessment(selectedEvent, weatherState.data, floodState.data);
    if (drawnZone) {
      return {
        ...base,
        evacRadiusKm: Math.max(12, Math.ceil(drawnZone.equivRadiusKm + 5)),
      };
    }
    return base;
  }, [selectedEvent, weatherState.data, floodState.data, drawnZone]);

  const capAlert = useMemo(() => {
    if (!selectedEvent || !tactical) return null;
    return buildCapBroadcast(
      capLang,
      selectedEvent,
      resolvedPlace || selectedEvent.title,
      tactical.severity,
      tactical.evacRadiusKm,
      weatherState.data,
      overpassState.data?.[0] || null
    );
  }, [capLang, selectedEvent, tactical, resolvedPlace, weatherState.data, overpassState.data]);

  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [capAlert?.instruction]);

  const toggleSpeakCap = () => {
    if (!capAlert || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${capAlert.headline}. ${capAlert.instruction}`);
    u.lang = capLang === "mr" ? "mr-IN" : capLang === "hi" ? "hi-IN" : "en-IN";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Flame className="w-6 h-6 text-[#D95C63]" />
            Disaster AI — Automated Incident Command &amp; Change Detection
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            100% Live NASA EONET v3 • USGS Seismic M4.0+ • NASA GIBS • Open-Meteo Flood &amp; Wind • OSM Overpass Infrastructure
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge mode="LIVE" />
          <button
            type="button"
            onClick={syncAllHazards}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${eonetState.loading || usgsState.loading ? "animate-spin" : ""}`} />
            Sync Live Feeds
          </button>
          {selectedEvent && tactical && (
            <button
              type="button"
              onClick={() => {
                const activeProviders = [
                  eonetState.data ? "NASA EONET v3" : null,
                  usgsState.data ? "USGS Seismic" : null,
                  gibsLayer !== "none" ? "NASA GIBS WMTS" : null,
                  weatherState.data ? "Open-Meteo Weather" : null,
                  floodState.data ? "Open-Meteo Flood" : null,
                  overpassState.data ? "OSM Photon" : null,
                ].filter((x): x is string => Boolean(x));

                generateAstraReport({
                  moduleName: "Disaster AI",
                  reportTitle: selectedEvent.title,
                  statusLabel: tactical.severity,
                  location: resolvedPlace || selectedEvent.title,
                  coordinates: `${selectedEvent.latitude.toFixed(4)}°, ${selectedEvent.longitude.toFixed(4)}°`,
                  polygonSummary: drawnZone
                    ? `Impact Zone: ${drawnZone.areaKm2} km² (${drawnZone.hectares} ha) • Perimeter ${drawnZone.perimeterKm} km`
                    : `Evacuation Radius: ${tactical.evacRadiusKm} km`,
                  providers: activeProviders,
                  kpis: [
                    {
                      label: "Incident Severity",
                      value: tactical.severity,
                      sub: selectedEvent.categoryLabel,
                    },
                    {
                      label: "Wind & Spread",
                      value: weatherState.data ? `${weatherState.data.windSpeedKmh} km/h ${weatherState.data.windCompass}` : "Unavailable",
                      sub: weatherState.data ? `Humidity: ${weatherState.data.humidityPct}%` : "",
                    },
                    {
                      label: "Flood & Soil",
                      value: floodState.data?.dischargeCurrent !== null && floodState.data?.dischargeCurrent !== undefined ? `${floodState.data.dischargeCurrent} m³/s` : "N/A",
                      sub: `Soil Moisture: ${weatherState.data ? `${weatherState.data.soilMoisturePct}%` : "—"}`,
                    },
                    {
                      label: droneStats ? "Drone Damage Scan" : "Evac Perimeter",
                      value: droneStats ? `${droneStats.severity} (${droneStats.burnedPct}% burn)` : `${tactical.evacRadiusKm} km`,
                      sub: droneStats ? `Water: ${droneStats.waterPct}% | Veg: ${droneStats.vegetationPct}%` : "Recommended buffer",
                    },
                  ],
                  tables: [
                    {
                      title: "Table 1: Verified Nearby Emergency Facilities (OSM Photon)",
                      head: ["Facility Name", "Type", "Distance (km)", "Coordinates"],
                      body: (overpassState.data || []).map((f) => [
                        f.name,
                        f.amenity.replace("_", " ").toUpperCase(),
                        `${f.distanceKm} km`,
                        `${f.latitude.toFixed(4)}, ${f.longitude.toFixed(4)}`,
                      ]),
                    },
                    {
                      title: "Table 2: Active Live Hazards Summary",
                      head: ["Event Title", "Category", "Source", "Coordinates", "Timestamp"],
                      body: filteredEvents.slice(0, 12).map((ev) => [
                        ev.title,
                        ev.categoryLabel,
                        ev.source.replace("_", " "),
                        `${ev.latitude.toFixed(2)}, ${ev.longitude.toFixed(2)}`,
                        new Date(ev.timestamp).toISOString().slice(0, 16).replace("T", " "),
                      ]),
                    },
                  ],
                  recommendations: [
                    `Maintain a ${tactical.evacRadiusKm} km safety & evacuation perimeter around ${resolvedPlace || selectedEvent.title}.`,
                    weatherState.data
                      ? `Prioritize downwind evacuation vector: ${weatherState.data.windSpeedKmh} km/h ${weatherState.data.windCompass}.`
                      : "Monitor local meteorological wind vector updates.",
                    overpassState.data?.[0]
                      ? `Nearest emergency response center: ${overpassState.data[0].name} (${overpassState.data[0].distanceKm} km).`
                      : "Alert nearest District Emergency Operations Center.",
                    ...(droneStats
                      ? [
                          `Drone Pixel Scan: Vegetation ${droneStats.vegetationPct}%, Water/Flooded ${droneStats.waterPct}%, Burned/Thermal ${droneStats.burnedPct}%, Bare/Debris ${droneStats.barePct}%.`,
                        ]
                      : []),
                  ],
                  advisoryTitle: capAlert ? `CAP Broadcast (${capAlert.capId})` : "Emergency Advisory",
                  advisoryText: capAlert ? `${capAlert.headline}\n${capAlert.instruction}` : "",
                  filenamePrefix: `astra-disaster-${selectedEvent.category}`,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
            >
              <Download className="w-3.5 h-3.5 text-[#2878C7]" />
              Export Briefing PDF
            </button>
          )}
        </div>
      </div>

      {/* 1. Region & Hazard Filter Bar + Nominatim Search */}
      <div className="glass-panel p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All Hazards (${hazardCounts.all})`],
                ["wildfire", `Wildfires (${hazardCounts.wildfire})`],
                ["earthquake", `Earthquakes (${hazardCounts.earthquake})`],
                ["storm", `Storms (${hazardCounts.storm})`],
                ["flood", `Floods (${hazardCounts.flood})`],
              ] as Array<[HazardFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleHazardFilterClick(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  hazardFilter === id
                    ? "bg-[#10243A] text-white border-[#10243A]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#D8E1EB] bg-[#F7F9FC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleRegionChange("south_asia")}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  regionScope === "south_asia" ? "bg-[#2878C7] text-white" : "text-[#536579]"
                }`}
              >
                India / South Asia
              </button>
              <button
                type="button"
                onClick={() => handleRegionChange("global")}
                className={`px-3 py-1 rounded-lg font-semibold transition flex items-center gap-1 ${
                  regionScope === "global" ? "bg-[#2878C7] text-white" : "text-[#536579]"
                }`}
              >
                <Globe className="w-3 h-3" />
                Global
              </button>
            </div>

            <form onSubmit={handleSearch} className="relative flex gap-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Inspect any city/coord..."
                  className="w-48 sm:w-60 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#172B43] focus:outline-none focus:border-[#2878C7]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-3 py-1.5 rounded-xl bg-[#269B70] text-white text-xs font-semibold"
              >
                {searching ? "..." : "Scan"}
              </button>
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 bg-white border border-[#D8E1EB] rounded-xl shadow-xl z-40 py-1">
                  {searchResults.map((r, i) => (
                    <button
                      key={`${r.lat}-${r.lon}-${i}`}
                      type="button"
                      onClick={() => {
                        setSearchResults([]);
                        const short = r.display_name.split(",").slice(0, 2).join(",");
                        setSearchText(short);
                        inspectCoordinate(r.lat, r.lon, short);
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#D95C63] mt-0.5 shrink-0" />
                      <span className="text-[#172B43] line-clamp-2">{r.display_name}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>

        {regionSwitchNote && (
          <div className="text-[11px] font-semibold text-[#0868C5] bg-[#2878C7]/10 border border-[#2878C7]/30 rounded-lg px-3 py-1.5 inline-block">
            {regionSwitchNote}
          </div>
        )}

        {(eonetState.error || usgsState.error) && (
          <div className="flex flex-wrap gap-3">
            {eonetState.error && (
              <UnavailableRetry label={`NASA EONET Unavailable (${eonetState.error})`} onRetry={loadEonet} />
            )}
            {usgsState.error && (
              <UnavailableRetry label={`USGS Seismic Unavailable (${usgsState.error})`} onRetry={loadUsgs} />
            )}
          </div>
        )}
      </div>

      {/* 2. Live Map + Incident Command Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2878C7]" />
              Live Multi-Hazard Map &amp; NASA GIBS Layers ({filteredEvents.length} active)
            </h2>
            <span className="text-[11px] text-[#536579]">Click any marker or anywhere on Earth</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <select
              value={gibsLayer}
              onChange={(e) => setGibsLayer(e.target.value as DisasterGibsLayerId)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
            >
              <option value="none">Base Satellite Only</option>
              {DISASTER_GIBS_LAYERS.map((l) => (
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
                className="flex-1 accent-[#D95C63]"
              />
              <span className="font-mono">{Math.round(gibsOpacity * 100)}%</span>
            </div>
          </div>

          <DisasterLiveMap
            center={mapView.center}
            zoom={mapView.zoom}
            events={filteredEvents}
            selectedId={selectedEvent?.id || null}
            gibsLayer={gibsLayer}
            gibsDate={gibsDate}
            gibsOpacity={gibsOpacity}
            drawingMode={drawingMode}
            vertices={vertices}
            closedPolygon={closedPolygon}
            onAddVertex={(pt) => setVertices((prev) => [...prev, pt])}
            onSelectEvent={(ev) => selectIncident(ev)}
            onMapClickPoint={(lat, lon) => inspectCoordinate(lat, lon)}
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
                  : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#D95C63]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5 text-[#D95C63]" />
              {drawingMode ? `Click Map (${vertices.length} pts)...` : "Draw Impact Zone"}
            </button>

            {drawingMode && vertices.length >= 3 && (
              <button
                type="button"
                onClick={finishImpactZone}
                className="px-3 py-1.5 rounded-xl bg-[#D95C63] hover:bg-[#B4383F] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Finish Zone
              </button>
            )}

            {(vertices.length > 0 || closedPolygon) && (
              <button
                type="button"
                onClick={clearImpactZone}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] text-[#D95C63] text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Zone
              </button>
            )}
          </div>

          {/* Quick-pick live events strip */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {filteredEvents.slice(0, 8).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => selectIncident(ev)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap transition ${
                  selectedEvent?.id === ev.id
                    ? "bg-[#D95C63] text-white border-[#B4383F]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
                }`}
              >
                {ev.categoryLabel}: {ev.title.slice(0, 28)}
              </button>
            ))}
          </div>
        </div>

        {/* Live Incident Command Card */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D95C63]" />
              Live Incident Command
            </h2>
            {tactical && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  tactical.severity === "CRITICAL"
                    ? "bg-[#D95C63]/15 text-[#B4383F]"
                    : tactical.severity === "HIGH"
                    ? "bg-[#E5AD43]/20 text-[#9E6E12]"
                    : "bg-[#2878C7]/15 text-[#0868C5]"
                }`}
              >
                {tactical.severity}
              </span>
            )}
          </div>

          {!selectedEvent ? (
            <div className="p-6 text-center text-xs text-[#536579]">
              Loading live NASA EONET &amp; USGS hazards... or click any point on the map.
            </div>
          ) : (
            <>
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-1">
                <div className="text-xs font-bold text-[#172B43]">{selectedEvent.title}</div>
                <div className="text-[11px] text-[#536579]">
                  {selectedEvent.categoryLabel} • {resolvedPlace}
                </div>
                <div className="font-mono text-[10px] text-[#536579]">
                  {selectedEvent.latitude.toFixed(4)}°, {selectedEvent.longitude.toFixed(4)}° •{" "}
                  {new Date(selectedEvent.timestamp).toLocaleString()}
                </div>
              </div>

              {/* Tactical Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579] flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-[#2878C7]" />
                    Wind &amp; Spread Vector
                  </div>
                  {weatherState.loading ? (
                    <div className="text-xs text-[#536579] mt-1">Loading wind...</div>
                  ) : weatherState.data ? (
                    <div className="font-bold text-[#172B43] mt-1">
                      {weatherState.data.windSpeedKmh} km/h {weatherState.data.windCompass} — Downwind Evacuation Priority
                    </div>
                  ) : (
                    <UnavailableRetry
                      label="Wind Unavailable"
                      onRetry={() => void loadIncidentTelemetry(selectedEvent)}
                    />
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579] flex items-center gap-1">
                    <Waves className="w-3.5 h-3.5 text-[#20A69A]" />
                    Flood / Slope Risk
                  </div>
                  {floodState.loading ? (
                    <div className="text-xs text-[#536579] mt-1">Loading discharge...</div>
                  ) : floodState.data ? (
                    <div className="font-bold text-[#172B43] mt-1">
                      {floodState.data.dischargeCurrent ?? "—"} m³/s (Mean:{" "}
                      {floodState.data.dischargeMean ?? "—"}) • Soil:{" "}
                      {weatherState.data ? `${weatherState.data.soilMoisturePct}%` : "—"}
                    </div>
                  ) : (
                    <UnavailableRetry
                      label="Flood Feed Unavailable"
                      onRetry={() => void loadIncidentTelemetry(selectedEvent)}
                    />
                  )}
                </div>

                <div className="sm:col-span-2 p-3 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/40 flex items-center justify-between">
                  <span className="font-semibold text-[#7A540C] flex items-center gap-1.5">
                    <Compass className="w-4 h-4" />
                    Recommended Evacuation Radius
                  </span>
                  <span className="font-display font-bold text-base text-[#9E6E12]">
                    {tactical?.evacRadiusKm} km
                  </span>
                </div>

                {drawnZone && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/30 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#B4383F] text-xs">
                      Affected Zone Summary
                    </span>
                    <span className="font-mono font-bold text-xs text-[#172B43]">
                      {drawnZone.areaKm2} km² ({drawnZone.hectares} ha) • Perimeter {drawnZone.perimeterKm} km
                    </span>
                  </div>
                )}
              </div>

              {/* Real Nearby Emergency Facilities (OSM Overpass) */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#172B43] flex items-center gap-1.5">
                  <Hospital className="w-3.5 h-3.5 text-[#D95C63]" />
                  Real Nearby Emergency Facilities (OSM Photon Scan)
                </div>
                {overpassState.loading ? (
                  <div className="text-xs text-[#536579]">Scanning hospitals, fire stations &amp; shelters...</div>
                ) : overpassState.error ? (
                  <UnavailableRetry
                    label="OSM Infrastructure Unavailable"
                    onRetry={() => void loadIncidentTelemetry(selectedEvent)}
                  />
                ) : overpassState.data && overpassState.data.length > 0 ? (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {overpassState.data.map((f) => (
                      <div
                        key={f.id}
                        className="px-3 py-2 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Building2 className="w-3.5 h-3.5 text-[#2878C7] shrink-0" />
                          <span className="font-semibold text-[#172B43] truncate">{f.name}</span>
                          <span className="text-[10px] text-[#536579] uppercase">{f.amenity.replace("_", " ")}</span>
                        </div>
                        <span className="font-mono font-bold text-[#0868C5] shrink-0 ml-2">
                          {f.distanceKm} km
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-[#536579] p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                    No major hospitals/fire stations mapped within 100 km — alert nearest District HQ.
                  </div>
                )}
              </div>

              {/* CAP Broadcast Trigger */}
              <button
                type="button"
                onClick={() => setShowCap((s) => !s)}
                className="w-full py-2.5 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Megaphone className="w-4 h-4 text-[#20A69A]" />
                {showCap ? "Hide CAP Emergency Broadcast" : "Generate Emergency Broadcast (CAP / SMS)"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 5. Multilingual CAP Emergency Broadcast Drawer/Card */}
      {showCap && capAlert && (
        <div className="glass-panel p-5 space-y-3 border-l-4 border-l-[#D95C63]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-[#D95C63] font-bold">{capAlert.capId}</div>
              <h2 className="text-sm font-display font-bold text-[#172B43]">{capAlert.headline}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["en", "English"],
                  ["mr", "मराठी"],
                  ["hi", "हिंदी"],
                ] as Array<[CapLang, string]>
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCapLang(code)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                    capLang === code
                      ? "bg-[#10243A] text-white border-[#10243A]"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={toggleSpeakCap}
                className="px-3 py-1 rounded-xl bg-[#2878C7] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {speaking ? "Stop" : "Listen"}
              </button>
            </div>
          </div>

          <p className="text-xs text-[#172B43] bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl p-3.5 leading-relaxed">
            {capAlert.instruction}
          </p>
        </div>
      )}

      {/* 3. Real Dual-Date NASA GIBS Satellite Comparator */}
      {selectedEvent && (
        <GibsChangeComparator
          lat={selectedEvent.latitude}
          lon={selectedEvent.longitude}
          title={resolvedPlace || selectedEvent.title}
        />
      )}

      {/* 4. Working Client-Side Drone / Satellite Damage Estimator */}
      <DamagePixelEstimator onAnalysisComplete={setDroneStats} />

      {/* Live Provider Status Footer */}
      <div className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-[#172B43]">Live Provider Status</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { name: "NASA EONET", ok: Boolean(eonetState.data), loading: eonetState.loading },
            { name: "USGS Seismic", ok: Boolean(usgsState.data), loading: usgsState.loading },
            { name: "NASA GIBS", ok: gibsLayer !== "none", loading: false },
            { name: "Open-Meteo Flood", ok: Boolean(floodState.data), loading: floodState.loading },
            { name: "OSM Infrastructure", ok: Boolean(overpassState.data), loading: overpassState.loading },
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
