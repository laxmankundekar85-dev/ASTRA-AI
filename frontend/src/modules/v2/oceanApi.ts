import { getTodayLocalISO, resolveGibsTimeSegment } from "../../utils/dateHelpers";

export type OceanGibsLayerId = "none" | "mur_sst" | "sst_anomaly" | "chlorophyll" | "true_color";
export type OceanLang = "en" | "mr" | "hi";

export interface MarinePreset {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export const MARINE_PRESETS: MarinePreset[] = [
  { id: "arabian_sea", name: "Arabian Sea (Mumbai Coast)", lat: 18.95, lon: 72.45 },
  { id: "bay_of_bengal", name: "Bay of Bengal (Chennai Offshore)", lat: 13.08, lon: 80.75 },
  { id: "coral_sea", name: "Coral Sea / Great Barrier", lat: -18.28, lon: 147.7 },
  { id: "gulf_stream", name: "North Atlantic Gulf Stream", lat: 35.5, lon: -74.5 },
  { id: "gulf_mexico", name: "Gulf of Mexico Shelf", lat: 27.5, lon: -90.0 },
];

export const DEFAULT_OCEAN_GIBS_DATE = getTodayLocalISO();

export const OCEAN_GIBS_LAYERS: Array<{
  id: Exclude<OceanGibsLayerId, "none">;
  label: string;
  maxzoom: number;
  legendTitle: string;
  legendGradient: string;
  legendMin: string;
  legendMax: string;
  buildUrl: (d: string) => string;
}> = [
  {
    id: "mur_sst",
    label: "Sea Surface Temp / MUR SST",
    maxzoom: 7,
    legendTitle: "GHRSST MUR Sea Surface Temp",
    legendGradient: "linear-gradient(90deg, #1d4ed8 0%, #06b6d4 40%, #facc15 72%, #dc2626 100%)",
    legendMin: "2°C Polar",
    legendMax: "32°C+ Tropical",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
  },
  {
    id: "sst_anomaly",
    label: "Marine Heatwave / SST Anomaly",
    maxzoom: 7,
    legendTitle: "GHRSST MUR SST Anomaly",
    legendGradient: "linear-gradient(90deg, #2563eb 0%, #f8fafc 50%, #dc2626 100%)",
    legendMin: "-4°C Cool",
    legendMax: "+4°C Heatwave",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
  },
  {
    id: "chlorophyll",
    label: "Chlorophyll-a / Algal Blooms",
    maxzoom: 7,
    legendTitle: "MODIS Aqua Chlorophyll-a",
    legendGradient: "linear-gradient(90deg, #1e3a8a 0%, #10b981 55%, #facc15 100%)",
    legendMin: "0.05 Oligotrophic",
    legendMax: "10+ Bloom mg/m³",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_L2_Chlorophyll_A/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
  },
  {
    id: "true_color",
    label: "VIIRS True Color Ocean",
    maxzoom: 9,
    legendTitle: "VIIRS SNPP True Color",
    legendGradient: "linear-gradient(90deg, #0f172a 0%, #0284c7 55%, #f8fafc 100%)",
    legendMin: "Deep Ocean",
    legendMax: "Shelf / Cloud",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
];

export interface OpenMeteoMarineResult {
  current: {
    waveHeightM: number;
    waveDirectionDeg: number;
    waveCompass: string;
    wavePeriodS: number;
    swellHeightM: number;
    swellDirectionDeg: number;
    swellPeriodS: number;
    sstC: number;
    currentVelocityKmh: number;
    currentVelocityKnots: number;
    currentDirectionDeg: number;
    currentCompass: string;
    seaLevelMslM: number;
  };
  hourly: Array<{
    time: string;
    label: string;
    waveHeightM: number;
    swellHeightM: number;
    sstC: number;
    currentVelocityKmh: number;
    seaLevelMslM: number;
  }>;
  daily: Array<{
    date: string;
    dayLabel: string;
    waveHeightMaxM: number;
    wavePeriodMaxS: number;
    swellHeightMaxM: number;
    waveDirectionDeg: number;
    waveCompass: string;
    advisory: string;
    advisoryTier: "SAFE" | "CAUTION" | "SHELTER";
  }>;
  fetchedAt: string;
}

export interface OffshoreWindResult {
  windSpeedKmh: number;
  windSpeedKnots: number;
  windGustsKmh: number;
  windGustsKnots: number;
  windDirectionDeg: number;
  windCompass: string;
  pressureHpa: number;
  fetchedAt: string;
}

export function degToCompass(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function kmhToKnots(kmh: number): number {
  return Number((kmh * 0.539957).toFixed(1));
}

export async function fetchOpenMeteoMarine(lat: number, lon: number): Promise<OpenMeteoMarineResult> {
  const url =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,ocean_current_velocity,ocean_current_direction,sea_level_height_msl` +
    `&hourly=wave_height,swell_wave_height,sea_surface_temperature,ocean_current_velocity,sea_level_height_msl` +
    `&daily=wave_height_max,wave_period_max,swell_wave_height_max,wave_direction_dominant` +
    `&forecast_days=7&cell_selection=sea&timezone=auto`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(13000) });
  if (!resp.ok) throw new Error(`Open-Meteo Marine HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};

  if (c.wave_height === null && c.sea_surface_temperature === null) {
    throw new Error("NO_OCEAN_GRID");
  }

  const h = data?.hourly || {};
  const hTimes: string[] = h.time || [];
  const hourly = hTimes.slice(0, 72).map((iso, i) => ({
    time: iso,
    label: iso.slice(5, 16).replace("T", " "),
    waveHeightM: Number((h.wave_height?.[i] ?? 0).toFixed(2)),
    swellHeightM: Number((h.swell_wave_height?.[i] ?? 0).toFixed(2)),
    sstC: Number((h.sea_surface_temperature?.[i] ?? 0).toFixed(1)),
    currentVelocityKmh: Number(((h.ocean_current_velocity?.[i] ?? 0) * 3.6).toFixed(2)),
    seaLevelMslM: Number((h.sea_level_height_msl?.[i] ?? 0).toFixed(2)),
  }));

  const d = data?.daily || {};
  const dTimes: string[] = d.time || [];
  const daily = dTimes.slice(0, 7).map((iso, i) => {
    const wMax = Number((d.wave_height_max?.[i] ?? 0).toFixed(2));
    const pMax = Number((d.wave_period_max?.[i] ?? 0).toFixed(1));
    const sMax = Number((d.swell_wave_height_max?.[i] ?? 0).toFixed(2));
    const dirDeg = Number(d.wave_direction_dominant?.[i] ?? 0);

    let advisory = "Safe for Small Craft";
    let advisoryTier: "SAFE" | "CAUTION" | "SHELTER" = "SAFE";
    if (wMax >= 2.8 || sMax >= 2.3) {
      advisory = "Port Shelter Advised";
      advisoryTier = "SHELTER";
    } else if (wMax >= 1.6 || pMax >= 11.5) {
      advisory = pMax >= 11.5 ? "Caution: Long-Period Swell" : "Small Craft Caution";
      advisoryTier = "CAUTION";
    }

    const dt = new Date(`${iso}T00:00:00Z`);
    const dayLabel = dt.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });

    return {
      date: iso,
      dayLabel,
      waveHeightMaxM: wMax,
      wavePeriodMaxS: pMax,
      swellHeightMaxM: sMax,
      waveDirectionDeg: dirDeg,
      waveCompass: degToCompass(dirDeg),
      advisory,
      advisoryTier,
    };
  });

  const curVelKmh = Number(((c.ocean_current_velocity ?? 0) * 3.6).toFixed(2));
  const waveDir = Number(c.wave_direction ?? 0);
  const curDir = Number(c.ocean_current_direction ?? 0);

  return {
    current: {
      waveHeightM: Number((c.wave_height ?? 0).toFixed(2)),
      waveDirectionDeg: waveDir,
      waveCompass: degToCompass(waveDir),
      wavePeriodS: Number((c.wave_period ?? 0).toFixed(1)),
      swellHeightM: Number((c.swell_wave_height ?? 0).toFixed(2)),
      swellDirectionDeg: Number(c.swell_wave_direction ?? 0),
      swellPeriodS: Number((c.swell_wave_period ?? 0).toFixed(1)),
      sstC: Number((c.sea_surface_temperature ?? 0).toFixed(1)),
      currentVelocityKmh: curVelKmh,
      currentVelocityKnots: kmhToKnots(curVelKmh),
      currentDirectionDeg: curDir,
      currentCompass: degToCompass(curDir),
      seaLevelMslM: Number((c.sea_level_height_msl ?? 0).toFixed(2)),
    },
    hourly,
    daily,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchOffshoreWind(lat: number, lon: number): Promise<OffshoreWindResult> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure&timezone=auto`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Offshore Wind HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};
  const spd = Number((c.wind_speed_10m ?? 0).toFixed(1));
  const gst = Number((c.wind_gusts_10m ?? 0).toFixed(1));
  const dir = Number(c.wind_direction_10m ?? 0);

  return {
    windSpeedKmh: spd,
    windSpeedKnots: kmhToKnots(spd),
    windGustsKmh: gst,
    windGustsKnots: kmhToKnots(gst),
    windDirectionDeg: dir,
    windCompass: degToCompass(dir),
    pressureHpa: Math.round(c.surface_pressure ?? 1013),
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchOceanNominatim(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
  if (!query.trim()) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query.trim())}&limit=5`;
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`Nominatim HTTP ${resp.status}`);
  const rows = await resp.json();
  return (rows || []).map((r: any) => ({
    display_name: String(r.display_name || ""),
    lat: Number(r.lat),
    lon: Number(r.lon),
  }));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function computeMarineZoneGeometry(ringLonLat: Array<[number, number]>): {
  areaKm2: number;
  perimeterKm: number;
  centroid: [number, number];
} {
  if (ringLonLat.length < 3) {
    return { areaKm2: 0, perimeterKm: 0, centroid: ringLonLat[0] || [0, 0] };
  }
  const R = 6378137;
  const rad = Math.PI / 180;
  let area = 0;
  let perimeterKm = 0;
  let sumLon = 0;
  let sumLat = 0;

  for (let i = 0; i < ringLonLat.length; i++) {
    const p1 = ringLonLat[i];
    const p2 = ringLonLat[(i + 1) % ringLonLat.length];
    area += (p2[0] * rad - p1[0] * rad) * (2 + Math.sin(p1[1] * rad) + Math.sin(p2[1] * rad));
    perimeterKm += haversineKm(p1[1], p1[0], p2[1], p2[0]);
    sumLon += p1[0];
    sumLat += p1[1];
  }

  const sqMeters = Math.abs((area * R * R) / 2);
  return {
    areaKm2: Number((sqMeters / 1_000_000).toFixed(2)),
    perimeterKm: Number(perimeterKm.toFixed(2)),
    centroid: [sumLon / ringLonLat.length, sumLat / ringLonLat.length],
  };
}

function destinationPoint(latDeg: number, lonDeg: number, bearingDeg: number, distanceKm: number): [number, number] {
  const R = 6371;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (latDeg * Math.PI) / 180;
  const lon1 = (lonDeg * Math.PI) / 180;
  const d = distanceKm / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
  const lon2 =
    lon1 +
    Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [Number(((lon2 * 180) / Math.PI).toFixed(5)), Number(((lat2 * 180) / Math.PI).toFixed(5))];
}

export function buildOceanVectorsGeoJson(
  lat: number,
  lon: number,
  currentDirDeg: number,
  waveDirDeg: number
): GeoJSON.FeatureCollection {
  const origin: [number, number] = [lon, lat];
  const curTip = destinationPoint(lat, lon, currentDirDeg, 48);
  const waveTip = destinationPoint(lat, lon, waveDirDeg, 42);

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: [origin, curTip] },
        properties: { kind: "current" },
      },
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: [origin, waveTip] },
        properties: { kind: "swell" },
      },
    ],
  };
}

export function getSstStatus(sstC: number): { label: string; colorClass: string } {
  if (sstC > 29.5) return { label: "Heatwave / Bleaching Watch", colorClass: "text-[#D95C63]" };
  if (sstC >= 26.5) return { label: "Warm Tropical", colorClass: "text-[#9E6E12]" };
  return { label: "Nominal", colorClass: "text-[#269B70]" };
}

export function computeMaritimeSafetyFlag(
  marine: OpenMeteoMarineResult["current"] | null,
  wind: OffshoreWindResult | null
): { flag: "CALM" | "MODERATE" | "ROUGH — SMALL CRAFT ADVISORY" | "HIGH SWELL WARNING"; colorClass: string } {
  const wave = marine?.waveHeightM ?? 0;
  const swellPeriod = marine?.swellPeriodS ?? 0;
  const gusts = wind?.windGustsKmh ?? 0;

  if (wave >= 3.0 || gusts >= 55) {
    return { flag: "HIGH SWELL WARNING", colorClass: "text-[#B4383F]" };
  }
  if (wave >= 1.8 || gusts >= 38) {
    return { flag: "ROUGH — SMALL CRAFT ADVISORY", colorClass: "text-[#D97706]" };
  }
  if (wave >= 0.9 || swellPeriod >= 10) {
    return { flag: "MODERATE", colorClass: "text-[#0868C5]" };
  }
  return { flag: "CALM", colorClass: "text-[#269B70]" };
}

export function buildFisherfolkBriefing(
  lang: OceanLang,
  basinName: string,
  marine: OpenMeteoMarineResult["current"],
  safetyFlag: string
): string[] {
  const sstStatus = getSstStatus(marine.sstC).label;

  if (lang === "mr") {
    return [
      `${basinName} येथे समुद्राचे तापमान ${marine.sstC}°C (${sstStatus}) आणि सागरी स्थिती "${safetyFlag}" आहे.`,
      `लाटांची उंची ${marine.waveHeightM} मीटर (${marine.waveCompass} दिशा) व स्वेल ${marine.swellHeightM} मीटर (${marine.swellPeriodS} सेकंद) आहे.`,
      `समुद्री प्रवाह ${marine.currentVelocityKnots} नॉट्स (${marine.currentCompass}) वेगाने वाहत आहे; छोट्या बोटींनी यानुसार नियोजन करावे.`,
    ];
  }

  if (lang === "hi") {
    return [
      `${basinName} में समुद्र की सतह का तापमान ${marine.sstC}°C (${sstStatus}) और समुद्री चेतावनी "${safetyFlag}" है।`,
      `लहरों की ऊंचाई ${marine.waveHeightM} मीटर (${marine.waveCompass} दिशा) और स्वेल ${marine.swellHeightM} मीटर (${marine.swellPeriodS} सेकंड) है।`,
      `समुद्री धारा ${marine.currentVelocityKnots} नॉट्स (${marine.currentCompass}) से बह रही है; मछुआरे व नावें सुरक्षा के अनुसार चलें।`,
    ];
  }

  return [
    `${basinName} live Sea Surface Temp is ${marine.sstC}°C (${sstStatus}) with overall sea-state flag: ${safetyFlag}.`,
    `Significant wave height is ${marine.waveHeightM} m from ${marine.waveCompass} with ${marine.swellHeightM} m swell at ${marine.swellPeriodS}s period.`,
    `Ocean current drift is ${marine.currentVelocityKnots} knots (${marine.currentVelocityKmh} km/h) toward ${marine.currentCompass}; plan small-craft and port operations accordingly.`,
  ];
}
