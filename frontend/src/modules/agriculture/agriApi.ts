import { getTodayLocalISO, resolveGibsTimeSegment } from "../../utils/dateHelpers";

export type CropSeason = "Rabi" | "Kharif" | "Zaid";

export interface CropProfile {
  id: string;
  name: string;
  kc: number;
  baseYieldTonnesPerAcre: number;
  priceInrPerTonne: number;
  optimalMoisturePct: [number, number];
  optimalTempC: [number, number];
  seasons: CropSeason[];
  waterTier: "Low" | "Medium" | "High";
  seasonalWaterMm: number;
  minSolarMj: number;
}

export const CROP_PROFILES: CropProfile[] = [
  { id: "grapes", name: "Grapes", kc: 0.85, baseYieldTonnesPerAcre: 9.5, priceInrPerTonne: 48000, optimalMoisturePct: [20, 38], optimalTempC: [18, 34], seasons: ["Rabi", "Zaid"], waterTier: "Medium", seasonalWaterMm: 550, minSolarMj: 15 },
  { id: "onion", name: "Onion", kc: 1.05, baseYieldTonnesPerAcre: 11.0, priceInrPerTonne: 22000, optimalMoisturePct: [24, 40], optimalTempC: [15, 30], seasons: ["Rabi", "Kharif"], waterTier: "Medium", seasonalWaterMm: 450, minSolarMj: 14 },
  { id: "cotton", name: "Cotton", kc: 1.15, baseYieldTonnesPerAcre: 1.2, priceInrPerTonne: 68000, optimalMoisturePct: [18, 35], optimalTempC: [22, 36], seasons: ["Kharif"], waterTier: "Medium", seasonalWaterMm: 650, minSolarMj: 16 },
  { id: "sugarcane", name: "Sugarcane", kc: 1.25, baseYieldTonnesPerAcre: 42.0, priceInrPerTonne: 3150, optimalMoisturePct: [28, 48], optimalTempC: [22, 38], seasons: ["Kharif", "Rabi", "Zaid"], waterTier: "High", seasonalWaterMm: 1400, minSolarMj: 16 },
  { id: "wheat", name: "Wheat", kc: 1.15, baseYieldTonnesPerAcre: 2.1, priceInrPerTonne: 23500, optimalMoisturePct: [18, 36], optimalTempC: [12, 26], seasons: ["Rabi"], waterTier: "Medium", seasonalWaterMm: 420, minSolarMj: 12 },
  { id: "soybean", name: "Soybean", kc: 1.1, baseYieldTonnesPerAcre: 1.1, priceInrPerTonne: 46000, optimalMoisturePct: [22, 38], optimalTempC: [20, 32], seasons: ["Kharif"], waterTier: "Medium", seasonalWaterMm: 480, minSolarMj: 14 },
  { id: "rice", name: "Rice / Paddy", kc: 1.2, baseYieldTonnesPerAcre: 2.6, priceInrPerTonne: 23000, optimalMoisturePct: [35, 65], optimalTempC: [22, 35], seasons: ["Kharif", "Zaid"], waterTier: "High", seasonalWaterMm: 1200, minSolarMj: 14 },
  { id: "maize", name: "Maize", kc: 1.15, baseYieldTonnesPerAcre: 2.4, priceInrPerTonne: 22250, optimalMoisturePct: [20, 38], optimalTempC: [18, 32], seasons: ["Kharif", "Rabi"], waterTier: "Medium", seasonalWaterMm: 500, minSolarMj: 14 },
  { id: "groundnut", name: "Groundnut", kc: 1.05, baseYieldTonnesPerAcre: 1.1, priceInrPerTonne: 64000, optimalMoisturePct: [16, 32], optimalTempC: [22, 34], seasons: ["Kharif", "Zaid"], waterTier: "Low", seasonalWaterMm: 400, minSolarMj: 16 },
  { id: "chickpea", name: "Chickpea / Gram", kc: 0.95, baseYieldTonnesPerAcre: 0.9, priceInrPerTonne: 56500, optimalMoisturePct: [14, 28], optimalTempC: [14, 28], seasons: ["Rabi"], waterTier: "Low", seasonalWaterMm: 300, minSolarMj: 13 },
  { id: "pomegranate", name: "Pomegranate", kc: 0.8, baseYieldTonnesPerAcre: 7.5, priceInrPerTonne: 72000, optimalMoisturePct: [15, 32], optimalTempC: [20, 36], seasons: ["Rabi", "Kharif", "Zaid"], waterTier: "Low", seasonalWaterMm: 520, minSolarMj: 16 },
  { id: "sorghum", name: "Sorghum / Jowar", kc: 1.0, baseYieldTonnesPerAcre: 1.2, priceInrPerTonne: 33700, optimalMoisturePct: [14, 30], optimalTempC: [20, 36], seasons: ["Rabi", "Kharif"], waterTier: "Low", seasonalWaterMm: 350, minSolarMj: 15 },
];

export interface PresetLocation {
  id: string;
  name: string;
  lat: number;
  lon: number;
  defaultCrop: string;
}

export const AGRI_PRESETS: PresetLocation[] = [
  { id: "nashik", name: "Nashik", lat: 19.9975, lon: 73.7898, defaultCrop: "grapes" },
  { id: "marathwada", name: "Marathwada", lat: 19.8762, lon: 75.3433, defaultCrop: "cotton" },
  { id: "punjab", name: "Punjab", lat: 30.901, lon: 75.8573, defaultCrop: "wheat" },
  { id: "vidarbha", name: "Vidarbha", lat: 21.1458, lon: 79.0882, defaultCrop: "soybean" },
];

export type GibsLayerId = "none" | "true_color" | "ndvi" | "lst" | "soil_moisture";

export interface GibsLayerDef {
  id: GibsLayerId;
  label: string;
  maxzoom: number;
  legendTitle: string;
  legendGradient: string;
  legendMin: string;
  legendMid: string;
  legendMax: string;
  buildUrl: (dateStr: string) => string;
}

export function formatDateOffsetDays(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function toPowerDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

export const DEFAULT_GIBS_DATE = getTodayLocalISO();
export const MIN_GIBS_DATE = formatDateOffsetDays(-30);
export const MAX_GIBS_DATE = getTodayLocalISO();

export const GIBS_LAYERS: GibsLayerDef[] = [
  {
    id: "true_color",
    label: "True Color (MODIS Terra)",
    maxzoom: 9,
    legendTitle: "MODIS Terra Corrected Reflectance",
    legendGradient: "linear-gradient(90deg, #1e293b 0%, #65a30d 50%, #f8fafc 100%)",
    legendMin: "Water / Shadow",
    legendMid: "Vegetation",
    legendMax: "Cloud / Bare Soil",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
  {
    id: "ndvi",
    label: "NDVI 8-Day (MODIS Terra)",
    maxzoom: 9,
    legendTitle: "MODIS 8-Day NDVI Index",
    legendGradient: "linear-gradient(90deg, #92400e 0%, #eab308 45%, #15803d 100%)",
    legendMin: "< 0.2 Bare",
    legendMid: "0.4 Moderate",
    legendMax: "> 0.7 Dense",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`,
  },
  {
    id: "lst",
    label: "Land Surface Temp (MODIS)",
    maxzoom: 7,
    legendTitle: "MODIS Daytime LST",
    legendGradient: "linear-gradient(90deg, #2563eb 0%, #facc15 50%, #dc2626 100%)",
    legendMin: "15°C Cool",
    legendMid: "30°C Warm",
    legendMax: "45°C+ Heat",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Land_Surface_Temp_Day/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
  },
  {
    id: "soil_moisture",
    label: "SMAP Soil Moisture (L4)",
    maxzoom: 6,
    legendTitle: "SMAP L4 Surface Moisture",
    legendGradient: "linear-gradient(90deg, #d97706 0%, #38bdf8 55%, #1d4ed8 100%)",
    legendMin: "Dry (<10%)",
    legendMid: "Moist (25%)",
    legendMax: "Wet (>45%)",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/SMAP_L4_Analyzed_Surface_Soil_Moisture/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
];

// --- A. NASA ORNL MODIS REST API ---
export interface ModisNdviResult {
  ndvi: number;
  acquisitionDate: string;
  modisDateCode: string;
  status: "Bare / Stressed" | "Moderate" | "Healthy";
  fetchedAt: string;
}

function toModisDateCode(date: Date): string {
  const year = date.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86_400_000) + 1;
  return `A${year}${String(Math.max(1, dayOfYear)).padStart(3, "0")}`;
}

export async function fetchOrnlModisNdvi(lat: number, lon: number): Promise<ModisNdviResult> {
  const now = new Date();
  const start = new Date(now.getTime() - 48 * 86_400_000);
  const startCode = toModisDateCode(start);
  const endCode = toModisDateCode(now);

  for (const product of ["MOD13Q1", "MYD13Q1"] as const) {
    const subsetUrl =
      `https://modis.ornl.gov/rst/api/v1/${product}/subset?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&band=250m_16_days_NDVI&startDate=${startCode}&endDate=${endCode}&kmAboveBelow=0&kmLeftRight=0`;

    try {
      const subResp = await fetch(subsetUrl, { signal: AbortSignal.timeout(25000) });
      if (!subResp.ok) continue;
      const subJson = await subResp.json();
      const subsets: Array<{ modis_date?: string; calendar_date?: string; data?: number[] }> =
        subJson?.subset || [];

      for (let i = subsets.length - 1; i >= 0; i--) {
        const entry = subsets[i];
        const rawArr = entry?.data || [];
        const valid = rawArr.filter((v) => typeof v === "number" && v >= -2000 && v <= 10000);
        if (valid.length > 0) {
          const avgRaw = valid.reduce((a, b) => a + b, 0) / valid.length;
          const ndvi = Number((avgRaw * 0.0001).toFixed(3));
          const status: ModisNdviResult["status"] =
            ndvi < 0.2 ? "Bare / Stressed" : ndvi <= 0.5 ? "Moderate" : "Healthy";
          return {
            ndvi,
            acquisitionDate: entry.calendar_date || endCode,
            modisDateCode: entry.modis_date || endCode,
            status,
            fetchedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Try next MODIS product (Terra -> Aqua)
    }
  }

  throw new Error("ORNL MODIS NDVI feed unavailable or timed out");
}

// --- B. Open-Meteo Live Soil & 7-Day Forecast ---
export interface OpenMeteoDayRow {
  date: string;
  dayLabel: string;
  tempMaxC: number;
  tempMinC: number;
  precipMm: number;
  precipProbPct: number;
  et0Mm: number;
  cropWaterNeedMm: number;
  netDeficitMm: number;
  litersPerAcre: number;
  litersForFarm: number;
  litersSavedForFarm: number;
  skipIrrigation: boolean;
  heatAlert: boolean;
  decisionLabel: string;
  fieldAdvisory: string;
}

export interface OpenMeteoLiveResult {
  elevationM: number | null;
  currentSoilMoisturePct: number; // soil_moisture_9_to_27cm * 100
  surfaceMoisturePct: number; // soil_moisture_0_to_1cm * 100
  soilTemp6cmC: number;
  soilTemp0cmC: number;
  relativeHumidityPct: number;
  vpdKpa: number;
  dailyRaw: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipMm: number;
    precipProbPct: number;
    et0Mm: number;
  }>;
  fetchedAt: string;
}

export async function fetchOpenMeteoLive(lat: number, lon: number): Promise<OpenMeteoLiveResult> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&hourly=soil_moisture_0_to_1cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_temperature_0cm,soil_temperature_6cm,relative_humidity_2m,vapour_pressure_deficit` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration,precipitation_probability_max&timezone=auto`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const data = await resp.json();

  const hourly = data?.hourly || {};
  const hTimes: string[] = hourly.time || [];
  // Pick closest current hour index
  const nowMs = Date.now();
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < hTimes.length; i++) {
    const diff = Math.abs(new Date(hTimes[i]).getTime() - nowMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }

  const sm927 = Number(((hourly.soil_moisture_9_to_27cm?.[bestIdx] ?? 0) * 100).toFixed(1));
  const sm01 = Number(((hourly.soil_moisture_0_to_1cm?.[bestIdx] ?? 0) * 100).toFixed(1));
  const st6 = Number((hourly.soil_temperature_6cm?.[bestIdx] ?? 0).toFixed(1));
  const st0 = Number((hourly.soil_temperature_0cm?.[bestIdx] ?? 0).toFixed(1));
  const rh2m = Number((hourly.relative_humidity_2m?.[bestIdx] ?? 0).toFixed(0));
  const vpd = Number((hourly.vapour_pressure_deficit?.[bestIdx] ?? 0).toFixed(2));

  const daily = data?.daily || {};
  const dTimes: string[] = daily.time || [];
  const dailyRaw = dTimes.slice(0, 7).map((iso, i) => ({
    date: iso,
    tempMaxC: Number((daily.temperature_2m_max?.[i] ?? 0).toFixed(1)),
    tempMinC: Number((daily.temperature_2m_min?.[i] ?? 0).toFixed(1)),
    precipMm: Number((daily.precipitation_sum?.[i] ?? 0).toFixed(1)),
    precipProbPct: Number(daily.precipitation_probability_max?.[i] ?? 0),
    et0Mm: Number((daily.et0_fao_evapotranspiration?.[i] ?? 0).toFixed(1)),
  }));

  if (dailyRaw.length === 0) throw new Error("Open-Meteo returned empty forecast");

  return {
    elevationM: typeof data?.elevation === "number" ? Number(data.elevation.toFixed(0)) : null,
    currentSoilMoisturePct: sm927,
    surfaceMoisturePct: sm01,
    soilTemp6cmC: st6,
    soilTemp0cmC: st0,
    relativeHumidityPct: rh2m,
    vpdKpa: vpd,
    dailyRaw,
    fetchedAt: new Date().toISOString(),
  };
}

const LITERS_PER_MM_PER_ACRE = 4046.8564224;

export function buildDynamic7DaySchedule(
  meteo: OpenMeteoLiveResult,
  crop: CropProfile,
  acres: number
): OpenMeteoDayRow[] {
  return meteo.dailyRaw.map((d) => {
    const cropWaterNeedMm = Number((d.et0Mm * crop.kc).toFixed(1));
    const netDeficitMm = Number(Math.max(0, cropWaterNeedMm - d.precipMm).toFixed(1));
    const skipIrrigation = d.precipMm >= cropWaterNeedMm;
    const heatAlert = d.tempMaxC > 35;

    const litersPerAcre = Math.round(netDeficitMm * LITERS_PER_MM_PER_ACRE);
    const litersForFarm = Math.round(litersPerAcre * acres);
    const litersSavedForFarm = skipIrrigation
      ? Math.round(cropWaterNeedMm * LITERS_PER_MM_PER_ACRE * acres)
      : 0;

    const dt = new Date(`${d.date}T00:00:00Z`);
    const dayLabel = dt.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });

    const decisionLabel = skipIrrigation
      ? `SKIP IRRIGATION (${litersSavedForFarm.toLocaleString()} L saved)`
      : `Irrigate ${netDeficitMm} mm (${litersPerAcre.toLocaleString()} L/ac)`;

    let fieldAdvisory = "";
    if (skipIrrigation) {
      fieldAdvisory = "Rain covers ET0 — Hold foliar sprays (wash-off risk)";
    } else if (heatAlert) {
      fieldAdvisory = "Heat-stress alert: irrigate early morning";
    } else if (d.precipProbPct >= 50) {
      fieldAdvisory = `Monitor ${d.precipProbPct}% rain chance before scheduling pump`;
    } else if (meteo.vpdKpa > 2.2) {
      fieldAdvisory = `High VPD (${meteo.vpdKpa} kPa): split drip cycle for ${crop.name}`;
    } else {
      fieldAdvisory = `Optimal ET0 window for ${crop.name} (Kc ${crop.kc})`;
    }

    return {
      date: d.date,
      dayLabel,
      tempMaxC: d.tempMaxC,
      tempMinC: d.tempMinC,
      precipMm: d.precipMm,
      precipProbPct: d.precipProbPct,
      et0Mm: d.et0Mm,
      cropWaterNeedMm,
      netDeficitMm,
      litersPerAcre,
      litersForFarm,
      litersSavedForFarm,
      skipIrrigation,
      heatAlert,
      decisionLabel,
      fieldAdvisory,
    };
  });
}

// --- C. NASA POWER 30-Day Agro-Climatology ---
export interface NasaPowerPoint {
  date: string;
  label: string;
  tempC: number | null;
  precipMm: number | null;
  solarMj: number | null;
  soilMoistureTopPct: number | null;
  soilMoistureRootPct: number | null;
  humidityPct: number | null;
}

export interface NasaPowerResult {
  series: NasaPowerPoint[];
  totalRainfall30dMm: number;
  meanTemp30dC: number | null;
  meanSolarMj: number | null;
  maxTemp30dC: number | null;
  heatwaveDays: number;
  heavyRainDays: number;
  dryDays: number;
  latestValidDate: string | null;
  startDate: string;
  endDate: string;
  fetchedAt: string;
}

function cleanPowerVal(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= -990) return null;
  return Number(v.toFixed(2));
}

export async function fetchNasaPowerAgri(lat: number, lon: number): Promise<NasaPowerResult> {
  const startIso = formatDateOffsetDays(-34);
  const endIso = formatDateOffsetDays(-4);
  const start = toPowerDate(startIso);
  const end = toPowerDate(endIso);

  const url =
    `https://power.larc.nasa.gov/api/temporal/daily/point?` +
    `parameters=T2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN,GWETROOT,GWETTOP,RH2M` +
    `&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}` +
    `&start=${start}&end=${end}&format=JSON`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) throw new Error(`NASA POWER HTTP ${resp.status}`);
  const json = await resp.json();
  const params = json?.properties?.parameter || {};

  const t2m = params.T2M || {};
  const precip = params.PRECTOTCORR || {};
  const solar = params.ALLSKY_SFC_SW_DWN || {};
  const gwetRoot = params.GWETROOT || {};
  const gwetTop = params.GWETTOP || {};
  const rh = params.RH2M || {};

  const dates = Object.keys(t2m).sort();
  const series: NasaPowerPoint[] = dates
    .map((d) => {
      const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      const top = cleanPowerVal(gwetTop[d]);
      const root = cleanPowerVal(gwetRoot[d]);
      return {
        date: iso,
        label: `${d.slice(4, 6)}/${d.slice(6, 8)}`,
        tempC: cleanPowerVal(t2m[d]),
        precipMm: cleanPowerVal(precip[d]),
        solarMj: cleanPowerVal(solar[d]),
        soilMoistureTopPct: top !== null ? Number((top * 100).toFixed(1)) : null,
        soilMoistureRootPct: root !== null ? Number((root * 100).toFixed(1)) : null,
        humidityPct: cleanPowerVal(rh[d]),
      };
    })
    .filter(
      (pt) =>
        pt.tempC !== null ||
        pt.precipMm !== null ||
        pt.solarMj !== null ||
        pt.soilMoistureTopPct !== null ||
        pt.soilMoistureRootPct !== null
    );

  if (series.length === 0) throw new Error("NASA POWER returned only -999 fill values");

  const validTemps = series.map((s) => s.tempC).filter((v): v is number => v !== null);
  const validPrecips = series.map((s) => s.precipMm).filter((v): v is number => v !== null);
  const validSolar = series.map((s) => s.solarMj).filter((v): v is number => v !== null);
  const totalRainfall30dMm = Number(validPrecips.reduce((a, b) => a + b, 0).toFixed(1));
  const meanTemp30dC = validTemps.length
    ? Number((validTemps.reduce((a, b) => a + b, 0) / validTemps.length).toFixed(1))
    : null;
  const meanSolarMj = validSolar.length
    ? Number((validSolar.reduce((a, b) => a + b, 0) / validSolar.length).toFixed(1))
    : null;
  const maxTemp30dC = validTemps.length ? Math.max(...validTemps) : null;
  const heatwaveDays = validTemps.filter((t) => t > 35).length;
  const heavyRainDays = validPrecips.filter((p) => p > 40).length;
  const dryDays = validPrecips.filter((p) => p < 1).length;

  return {
    series,
    totalRainfall30dMm,
    meanTemp30dC,
    meanSolarMj,
    maxTemp30dC,
    heatwaveDays,
    heavyRainDays,
    dryDays,
    latestValidDate: series[series.length - 1]?.date || null,
    startDate: startIso,
    endDate: endIso,
    fetchedAt: new Date().toISOString(),
  };
}

// --- Nominatim & Geodesic Area ---
export interface NominatimPlace {
  display_name: string;
  lat: number;
  lon: number;
}

export async function searchLocationNominatim(query: string): Promise<NominatimPlace[]> {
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

export async function reverseGeocodeNominatim(lat: number, lon: number): Promise<string> {
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&format=jsonv2`;
  const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Nominatim reverse HTTP ${resp.status}`);
  const data = await resp.json();
  const addr = data?.address || {};
  const locality = addr.village || addr.town || addr.city || addr.suburb || addr.hamlet || addr.municipality;
  const district = addr.state_district || addr.county;
  const state = addr.state;
  const parts = [locality, district, state].filter((p): p is string => Boolean(p && String(p).trim()));
  if (parts.length > 0) return parts.join(", ");
  return String(data?.display_name || `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`).split(",").slice(0, 3).join(",").trim();
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const lat1 = a[1] * rad;
  const lat2 = b[1] * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function computeGeodesicArea(ringLonLat: Array<[number, number]>): {
  sqMeters: number;
  hectares: number;
  acres: number;
  perimeterKm: number;
  centroid: [number, number];
} {
  if (ringLonLat.length < 3) {
    return { sqMeters: 0, hectares: 0, acres: 0, perimeterKm: 0, centroid: ringLonLat[0] || [0, 0] };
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
    perimeterKm += haversineKm(p1, p2);
    sumLon += p1[0];
    sumLat += p1[1];
  }

  const sqMeters = Math.abs((area * R * R) / 2);
  return {
    sqMeters,
    hectares: Number((sqMeters / 10000).toFixed(2)),
    acres: Number((sqMeters / 4046.8564224).toFixed(2)),
    perimeterKm: Number(perimeterKm.toFixed(2)),
    centroid: [sumLon / ringLonLat.length, sumLat / ringLonLat.length],
  };
}

export interface CropSuitabilityItem {
  crop: CropProfile;
  scorePct: number;
  season: CropSeason;
  reason: string;
  seasonalLiters: number;
}

export function getCurrentIndianSeason(): CropSeason {
  const m = new Date().getUTCMonth() + 1;
  if (m >= 6 && m <= 9) return "Kharif";
  if (m === 4 || m === 5) return "Zaid";
  return "Rabi";
}

export function evaluateCropSuitability(
  meteo: OpenMeteoLiveResult | null,
  power: NasaPowerResult | null,
  acres: number
): CropSuitabilityItem[] {
  const season = getCurrentIndianSeason();
  const forecastTemps = meteo?.dailyRaw.map((d) => (d.tempMaxC + d.tempMinC) / 2) || [];
  const forecastMeanTemp = forecastTemps.length
    ? forecastTemps.reduce((a, b) => a + b, 0) / forecastTemps.length
    : null;
  const liveTemp =
    power?.meanTemp30dC !== null && power?.meanTemp30dC !== undefined && forecastMeanTemp !== null
      ? Number(((power.meanTemp30dC + forecastMeanTemp) / 2).toFixed(1))
      : power?.meanTemp30dC ?? (forecastMeanTemp !== null ? Number(forecastMeanTemp.toFixed(1)) : 26);

  const liveMoisture = meteo?.currentSoilMoisturePct ?? 25;
  const liveRain30 = power?.totalRainfall30dMm ?? 15;
  const liveSolar = power?.meanSolarMj ?? 16;

  return CROP_PROFILES.map((crop) => {
    // 1. Temp score (0-35)
    const [tMin, tMax] = crop.optimalTempC;
    let tempScore = 35;
    if (liveTemp < tMin) tempScore = Math.max(5, 35 - (tMin - liveTemp) * 3.2);
    else if (liveTemp > tMax) tempScore = Math.max(5, 35 - (liveTemp - tMax) * 3.2);

    // 2. Moisture & 30d rainfall score (0-30)
    const [mMin, mMax] = crop.optimalMoisturePct;
    let moistScore = 30;
    if (liveMoisture < mMin) moistScore = Math.max(6, 30 - (mMin - liveMoisture) * 1.4);
    else if (liveMoisture > mMax) moistScore = Math.max(8, 30 - (liveMoisture - mMax) * 1.2);
    if (crop.waterTier === "High" && liveRain30 < 25 && liveMoisture < 32) {
      moistScore = Math.max(5, moistScore - 10);
    }

    // 3. Season score (0-25)
    const seasonMatch = crop.seasons.includes(season);
    const seasonScore = seasonMatch ? 25 : 8;

    // 4. Solar irradiance score (0-10)
    const solarScore = liveSolar >= crop.minSolarMj ? 10 : Math.max(3, 10 - (crop.minSolarMj - liveSolar) * 1.5);

    const scorePct = Math.min(99, Math.max(25, Math.round(tempScore + moistScore + seasonScore + solarScore)));
    const seasonalLiters = Math.round(crop.seasonalWaterMm * 4046.8564224 * acres);

    const reason = `Matches ${liveTemp}°C temp, ${liveMoisture}% soil moisture${seasonMatch ? ` & ${season} season` : ` (off-season ${season})`}`;

    return { crop, scorePct, season, reason, seasonalLiters };
  }).sort((a, b) => b.scorePct - a.scorePct);
}

// --- Live Drought & Pest/Fungal Risk ---
export function computeLiveRisks(
  meteo: OpenMeteoLiveResult | null,
  power: NasaPowerResult | null
): { droughtRisk: "LOW" | "MODERATE" | "HIGH" | null; pestRisk: "LOW" | "MODERATE" | "HIGH" | null; pestNote: string } {
  if (!meteo && !power) return { droughtRisk: null, pestRisk: null, pestNote: "" };

  const sm = meteo?.currentSoilMoisturePct ?? null;
  const rain30 = power?.totalRainfall30dMm ?? null;

  let droughtRisk: "LOW" | "MODERATE" | "HIGH" | null = null;
  if (sm !== null || rain30 !== null) {
    if ((sm !== null && sm < 18) || (rain30 !== null && rain30 < 10 && (sm === null || sm < 25))) {
      droughtRisk = "HIGH";
    } else if ((sm !== null && sm < 26) || (rain30 !== null && rain30 < 25)) {
      droughtRisk = "MODERATE";
    } else {
      droughtRisk = "LOW";
    }
  }

  let pestRisk: "LOW" | "MODERATE" | "HIGH" | null = null;
  let pestNote = "";
  if (meteo) {
    const rh = meteo.relativeHumidityPct;
    const tmax = meteo.dailyRaw[0]?.tempMaxC ?? 0;
    const vpd = meteo.vpdKpa;
    if (rh >= 78 && tmax >= 22 && tmax <= 33 && vpd < 1.1) {
      pestRisk = "HIGH";
      pestNote = `Fungal risk (RH ${rh}%, VPD ${vpd} kPa)`;
    } else if (rh >= 65 || tmax > 35) {
      pestRisk = "MODERATE";
      pestNote = tmax > 35 ? `Mite/thrips heat (Max ${tmax}°C)` : `Moderate humidity (${rh}%)`;
    } else {
      pestRisk = "LOW";
      pestNote = `Favorable VPD (${vpd} kPa)`;
    }
  }

  return { droughtRisk, pestRisk, pestNote };
}

// --- Multilingual Plain-Language Farmer Briefing (EN / MR / HI) ---
export type BriefingLang = "en" | "mr" | "hi";

export function buildMultilingualBriefing(
  lang: BriefingLang,
  crop: CropProfile,
  locationName: string,
  farmAreaAcres: number,
  modis: ModisNdviResult | null,
  meteo: OpenMeteoLiveResult | null,
  schedule: OpenMeteoDayRow[]
): string[] {
  const ndviStr = modis ? `${modis.ndvi} (${modis.status})` : "unavailable";
  const smStr = meteo ? `${meteo.currentSoilMoisturePct}%` : "unavailable";
  const vpdStr = meteo ? `${meteo.vpdKpa} kPa` : "—";
  const rain7d = Number(schedule.reduce((s, d) => s + d.precipMm, 0).toFixed(1));
  const today = schedule[0];

  if (lang === "mr") {
    return [
      `${locationName} येथील ${farmAreaAcres} एकर ${crop.name} पिकाचा उपग्रह NDVI ${ndviStr}, जमिनीतील ओलावा ${smStr} आणि VPD ${vpdStr} आहे.`,
      today
        ? today.skipIrrigation
          ? `आज पाणी देणे टाळा — पावसामुळे पिकाची गरज पूर्ण होत आहे (${today.litersSavedForFarm.toLocaleString()} लिटर बचत).`
          : `आज ${crop.name} पिकासाठी ${today.netDeficitMm} मिमी (${today.litersForFarm.toLocaleString()} लिटर एकूण) सिंचन करा.`
        : `आजचा सिंचन अंदाज उपलब्ध नाही.`,
      `पुढील ७ दिवसांत एकूण ${rain7d} मिमी पावसाचा अंदाज आहे; ${today?.heatAlert ? "दुपारचे तापमान ३५°C पेक्षा जास्त असल्याने सकाळी लवकर पाणी द्या." : "हवामानानुसार फवारणीचे नियोजन करा."}`,
    ];
  }

  if (lang === "hi") {
    return [
      `${locationName} में ${farmAreaAcres} एकड़ ${crop.name} फसल का लाइव सैटेलाइट NDVI ${ndviStr}, जड़ नमी ${smStr} और VPD ${vpdStr} है।`,
      today
        ? today.skipIrrigation
          ? `आज सिंचाई रोकें — बारिश से फसल की जरूरत पूरी हो रही है (${today.litersSavedForFarm.toLocaleString()} लीटर बचत)।`
          : `आज ${crop.name} के लिए ${today.netDeficitMm} मिमी (${today.litersForFarm.toLocaleString()} लीटर कुल) सिंचाई करें।`
        : `आज का सिंचाई पूर्वानुमान उपलब्ध नहीं है।`,
      `अगले 7 दिनों में कुल ${rain7d} मिमी बारिश का अनुमान है; ${today?.heatAlert ? "तापमान 35°C से अधिक होने के कारण सुबह जल्दी सिंचाई करें।" : "मौसम के अनुसार स्प्रे और खाद की योजना बनाएं।"}`,
    ];
  }

  return [
    `Your ${farmAreaAcres}-acre ${crop.name} plot in ${locationName} has a live MODIS NDVI of ${ndviStr}, root-zone soil moisture at ${smStr}, and VPD of ${vpdStr}.`,
    today
      ? today.skipIrrigation
        ? `Skip irrigation today — forecast rain covers crop demand, saving ${today.litersSavedForFarm.toLocaleString()} liters across ${farmAreaAcres} acres.`
        : `Apply ${today.netDeficitMm} mm (${today.litersForFarm.toLocaleString()} L total / ${today.litersPerAcre.toLocaleString()} L/ac) today for ${crop.name}.`
      : `Today's irrigation forecast is currently unavailable.`,
    `7-day total forecast rainfall is ${rain7d} mm. ${today?.heatAlert ? "Daytime heat exceeds 35°C — irrigate early morning to reduce evaporation loss." : today?.fieldAdvisory || ""}`,
  ];
}
