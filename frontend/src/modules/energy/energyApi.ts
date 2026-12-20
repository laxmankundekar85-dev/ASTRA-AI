import { getTodayLocalISO, resolveGibsTimeSegment } from "../../utils/dateHelpers";

export type SolarGibsLayerId = "none" | "clouds" | "aod" | "true_color";
export type TrackerMode = "fixed" | "single_axis" | "dual_axis";
export type SolarLang = "en" | "mr" | "hi";

export interface SolarPreset {
  id: string;
  name: string;
  lat: number;
  lon: number;
  capacityMw: number;
}

export const SOLAR_PRESETS: SolarPreset[] = [
  { id: "bhadla", name: "Bhadla Solar Park (120 MW)", lat: 27.539, lon: 71.915, capacityMw: 120 },
  { id: "pavagada", name: "Pavagada Solar Park (80 MW)", lat: 14.27, lon: 77.445, capacityMw: 80 },
  { id: "mojave", name: "Mojave Desert PV (150 MW)", lat: 35.011, lon: -115.473, capacityMw: 150 },
  { id: "mumbai_rt", name: "Mumbai Rooftop Commercial (2 MW)", lat: 19.076, lon: 72.877, capacityMw: 2 },
];

export const DEFAULT_SOLAR_GIBS_DATE = getTodayLocalISO();

export const SOLAR_GIBS_LAYERS: Array<{
  id: Exclude<SolarGibsLayerId, "none">;
  label: string;
  maxzoom: number;
  legendTitle: string;
  legendGradient: string;
  legendMin: string;
  legendMax: string;
  buildUrl: (d: string) => string;
}> = [
  {
    id: "clouds",
    label: "Live Cloud Cover / MODIS Cloud Top",
    maxzoom: 6,
    legendTitle: "MODIS Cloud Top Temp (Transparent)",
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #f8fafc 50%, #94a3b8 100%)",
    legendMin: "Low / Warm Cloud",
    legendMax: "High / Deep Cloud",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Cloud_Top_Temp_Day/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
  {
    id: "true_color",
    label: "VIIRS SNPP True Color (Daily Swath)",
    maxzoom: 9,
    legendTitle: "VIIRS SNPP Cloud & Surface",
    legendGradient: "linear-gradient(90deg, #0f172a 0%, #65a30d 50%, #f8fafc 100%)",
    legendMin: "Clear Ground",
    legendMax: "Dense Cloud",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
  {
    id: "aod",
    label: "Dust & Soiling Plumes / MODIS AOD",
    maxzoom: 6,
    legendTitle: "MODIS Aerosol Optical Depth",
    legendGradient: "linear-gradient(90deg, #22c55e 0%, #eab308 50%, #dc2626 100%)",
    legendMin: "0.0 Clean",
    legendMax: "1.0+ Heavy Dust",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Aerosol/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
];

export interface OpenMeteoSolarResult {
  current: {
    ghiWm2: number;
    dniWm2: number;
    diffuseWm2: number;
    gtiWm2: number;
    cloudCoverPct: number;
    tempAmbC: number;
    windSpeedKmh: number;
    windGustsKmh: number;
  };
  minutely15: Array<{
    time: string;
    label: string;
    ghiWm2: number;
    gtiWm2: number;
    cloudCoverPct: number;
    tempC: number;
  }>;
  hourly: Array<{
    time: string;
    label: string;
    ghiWm2: number;
    dniWm2: number;
    gtiWm2: number;
    cloudCoverPct: number;
    tempC: number;
    windSpeedKmh: number;
    windGustsKmh: number;
    precipMm: number;
  }>;
  daily: Array<{
    date: string;
    dayLabel: string;
    insolationKwhM2: number;
    sunshineHours: number;
    tempMaxC: number;
    windGustMaxKmh: number;
    precipMm: number;
  }>;
  fetchedAt: string;
}

export interface OpenMeteoDustResult {
  dustUgM3: number;
  aod: number;
  fetchedAt: string;
}

export interface NasaPowerSolarBaseline {
  allSkyMeanKwhM2: number | null;
  clrSkyMeanKwhM2: number | null;
  clearSkyIndex: number | null;
  meanTemp30dC: number | null;
  meanWind30dMs: number | null;
  startDate: string;
  endDate: string;
  fetchedAt: string;
}

export function formatIsoOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export async function fetchOpenMeteoSolar(
  lat: number,
  lon: number,
  trackerMode: TrackerMode
): Promise<OpenMeteoSolarResult> {
  const optTilt = Math.min(45, Math.max(5, Math.round(Math.abs(lat))));
  const optAzimuth = lat >= 0 ? "0" : "180";
  const tiltParam = trackerMode === "dual_axis" ? "nan" : String(optTilt);
  const azimuthParam = trackerMode === "fixed" ? optAzimuth : "nan";

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=shortwave_radiation,direct_normal_irradiance,diffuse_radiation,global_tilted_irradiance,cloud_cover,temperature_2m,wind_speed_10m,wind_gusts_10m` +
    `&minutely_15=shortwave_radiation,global_tilted_irradiance,cloud_cover,temperature_2m` +
    `&hourly=shortwave_radiation,direct_normal_irradiance,global_tilted_irradiance,cloud_cover,temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation` +
    `&daily=shortwave_radiation_sum,sunshine_duration,temperature_2m_max,wind_gusts_10m_max,precipitation_sum` +
    `&forecast_days=7&tilt=${tiltParam}&azimuth=${azimuthParam}&timezone=auto`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(13000) });
  if (!resp.ok) throw new Error(`Open-Meteo Solar HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};

  // Find closest current 15-minute slot for next 8 blocks
  const m15 = data?.minutely_15 || {};
  const mTimes: string[] = m15.time || [];
  const nowMs = Date.now();
  let startIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < mTimes.length; i++) {
    const diff = Math.abs(new Date(mTimes[i]).getTime() - nowMs);
    if (diff < minDiff) {
      minDiff = diff;
      startIdx = i;
    }
  }
  const minutely15 = mTimes.slice(startIdx, startIdx + 8).map((iso, offset) => {
    const idx = startIdx + offset;
    return {
      time: iso,
      label: iso.slice(11, 16),
      ghiWm2: Number((m15.shortwave_radiation?.[idx] ?? 0).toFixed(0)),
      gtiWm2: Number((m15.global_tilted_irradiance?.[idx] ?? m15.shortwave_radiation?.[idx] ?? 0).toFixed(0)),
      cloudCoverPct: Math.round(m15.cloud_cover?.[idx] ?? 0),
      tempC: Number((m15.temperature_2m?.[idx] ?? 25).toFixed(1)),
    };
  });

  const h = data?.hourly || {};
  const hTimes: string[] = h.time || [];
  const hourly = hTimes.slice(0, 72).map((iso, i) => ({
    time: iso,
    label: iso.slice(5, 16).replace("T", " "),
    ghiWm2: Number((h.shortwave_radiation?.[i] ?? 0).toFixed(0)),
    dniWm2: Number((h.direct_normal_irradiance?.[i] ?? 0).toFixed(0)),
    gtiWm2: Number((h.global_tilted_irradiance?.[i] ?? h.shortwave_radiation?.[i] ?? 0).toFixed(0)),
    cloudCoverPct: Math.round(h.cloud_cover?.[i] ?? 0),
    tempC: Number((h.temperature_2m?.[i] ?? 25).toFixed(1)),
    windSpeedKmh: Number((h.wind_speed_10m?.[i] ?? 0).toFixed(1)),
    windGustsKmh: Number((h.wind_gusts_10m?.[i] ?? 0).toFixed(1)),
    precipMm: Number((h.precipitation?.[i] ?? 0).toFixed(1)),
  }));

  const d = data?.daily || {};
  const dTimes: string[] = d.time || [];
  const daily = dTimes.slice(0, 7).map((iso, i) => {
    const dt = new Date(`${iso}T00:00:00Z`);
    return {
      date: iso,
      dayLabel: dt.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      // shortwave_radiation_sum is MJ/m² -> divide by 3.6 to get kWh/m²
      insolationKwhM2: Number((((d.shortwave_radiation_sum?.[i] ?? 0) as number) / 3.6).toFixed(2)),
      sunshineHours: Number((((d.sunshine_duration?.[i] ?? 0) as number) / 3600).toFixed(1)),
      tempMaxC: Number((d.temperature_2m_max?.[i] ?? 0).toFixed(1)),
      windGustMaxKmh: Number((d.wind_gusts_10m_max?.[i] ?? 0).toFixed(1)),
      precipMm: Number((d.precipitation_sum?.[i] ?? 0).toFixed(1)),
    };
  });

  return {
    current: {
      ghiWm2: Number((c.shortwave_radiation ?? 0).toFixed(0)),
      dniWm2: Number((c.direct_normal_irradiance ?? 0).toFixed(0)),
      diffuseWm2: Number((c.diffuse_radiation ?? 0).toFixed(0)),
      gtiWm2: Number((c.global_tilted_irradiance ?? c.shortwave_radiation ?? 0).toFixed(0)),
      cloudCoverPct: Math.round(c.cloud_cover ?? 0),
      tempAmbC: Number((c.temperature_2m ?? 25).toFixed(1)),
      windSpeedKmh: Number((c.wind_speed_10m ?? 0).toFixed(1)),
      windGustsKmh: Number((c.wind_gusts_10m ?? 0).toFixed(1)),
    },
    minutely15,
    hourly,
    daily,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchOpenMeteoDustSoiling(lat: number, lon: number): Promise<OpenMeteoDustResult> {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=dust,aerosol_optical_depth&timezone=auto`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(11000) });
  if (!resp.ok) throw new Error(`Dust API HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};
  return {
    dustUgM3: Number((c.dust ?? 0).toFixed(1)),
    aod: Number((c.aerosol_optical_depth ?? 0).toFixed(2)),
    fetchedAt: new Date().toISOString(),
  };
}

function cleanPower(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= -990) return null;
  return v;
}

export async function fetchNasaPowerSolarBaseline(lat: number, lon: number): Promise<NasaPowerSolarBaseline> {
  const startIso = formatIsoOffset(-34);
  const endIso = formatIsoOffset(-4);
  const start = startIso.replace(/-/g, "");
  const end = endIso.replace(/-/g, "");

  const url =
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN,T2M,WS10M` +
    `&community=RE&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=${start}&end=${end}&format=JSON`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(14000) });
  if (!resp.ok) throw new Error(`NASA POWER HTTP ${resp.status}`);
  const json = await resp.json();
  const p = json?.properties?.parameter || {};

  const allSky = Object.values(p.ALLSKY_SFC_SW_DWN || {}).map(cleanPower).filter((x): x is number => x !== null);
  const clrSky = Object.values(p.CLRSKY_SFC_SW_DWN || {}).map(cleanPower).filter((x): x is number => x !== null);
  const temps = Object.values(p.T2M || {}).map(cleanPower).filter((x): x is number => x !== null);
  const winds = Object.values(p.WS10M || {}).map(cleanPower).filter((x): x is number => x !== null);

  if (allSky.length === 0) throw new Error("NASA POWER returned only -999 fill values");

  const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null);
  const allMean = avg(allSky);
  const clrMean = avg(clrSky);
  const clearSkyIndex = allMean && clrMean && clrMean > 0 ? Number((allMean / clrMean).toFixed(2)) : null;

  return {
    allSkyMeanKwhM2: allMean,
    clrSkyMeanKwhM2: clrMean,
    clearSkyIndex,
    meanTemp30dC: avg(temps),
    meanWind30dMs: avg(winds),
    startDate: startIso,
    endDate: endIso,
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchSolarNominatim(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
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

export async function reverseGeocodeSolar(lat: number, lon: number): Promise<string> {
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&format=jsonv2`;
  const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Nominatim reverse HTTP ${resp.status}`);
  const data = await resp.json();
  const addr = data?.address || {};
  const parts = [
    addr.city || addr.town || addr.village || addr.county || addr.state_district,
    addr.state,
    addr.country,
  ].filter((p): p is string => Boolean(p && String(p).trim()));
  if (parts.length > 0) return parts.join(", ");
  return String(data?.display_name || `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`);
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function computeSolarPolygon(ringLonLat: Array<[number, number]>): {
  areaM2: number;
  acres: number;
  perimeterKm: number;
  estimatedCapacityMw: number;
  centroid: [number, number];
} {
  if (ringLonLat.length < 3) {
    return { areaM2: 0, acres: 0, perimeterKm: 0, estimatedCapacityMw: 0, centroid: ringLonLat[0] || [0, 0] };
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

  const areaM2 = Math.round(Math.abs((area * R * R) / 2));
  const acres = Number((areaM2 / 4046.8564224).toFixed(2));
  // ~160 W/m² usable PV packing density
  const estimatedCapacityMw = Number(Math.max(0.01, (areaM2 * 160) / 1_000_000).toFixed(2));
  return {
    areaM2,
    acres,
    perimeterKm: Number(perimeterKm.toFixed(2)),
    estimatedCapacityMw,
    centroid: [sumLon / ringLonLat.length, sumLat / ringLonLat.length],
  };
}

export function computePhysicsPvOutput(
  capacityMw: number,
  gtiWm2: number,
  tempAmbC: number,
  windSpeedKmh: number,
  soilingLossFraction: number
): { cellTempC: number; thermalLossPct: number; powerMw: number } {
  const windMs = windSpeedKmh / 3.6;
  const cellTempC = Number((tempAmbC + (gtiWm2 / 800) * 25 - windMs * 0.45).toFixed(1));
  const thermalFactor = Math.max(0.65, 1 - 0.004 * Math.max(0, cellTempC - 25));
  const thermalLossPct = Number(((1 - thermalFactor) * 100).toFixed(1));
  const powerMw = Number(
    Math.max(0, capacityMw * (gtiWm2 / 1000) * thermalFactor * (1 - soilingLossFraction) * 0.86).toFixed(2)
  );
  return { cellTempC, thermalLossPct, powerMw };
}

export function buildSolarBriefing(
  lang: SolarLang,
  siteName: string,
  powerMw: number,
  capacityMw: number,
  soilingLossPct: number,
  bessAction: string,
  dailyRevInr: number
): string[] {
  const capPct = capacityMw > 0 ? Math.round((powerMw / capacityMw) * 100) : 0;

  if (lang === "mr") {
    return [
      `${siteName} येथे सध्याची सौर ऊर्जा निर्मिती ${powerMw} MW (${capPct}% क्षमता) आहे.`,
      `धूळ व एरोसोलमुळे ${soilingLossPct}% नुकसान होत आहे; पुढील १५ मिनिटांसाठी BESS कृती: ${bessAction}.`,
      `आजचा अंदाजित महसूल ₹${dailyRevInr.toLocaleString("en-IN")} आहे.`,
    ];
  }

  if (lang === "hi") {
    return [
      `${siteName} में वर्तमान सौर उत्पादन ${powerMw} MW (रेटेड क्षमता का ${capPct}%) है।`,
      `धूल और एरोसोल से ${soilingLossPct}% सोइलिंग हानि हो रही है; अगले 15 मिनट के लिए BESS कार्रवाई: ${bessAction}।`,
      `आज की अनुमानित दैनिक आय ₹${dailyRevInr.toLocaleString("en-IN")} है।`,
    ];
  }

  return [
    `${siteName} is generating ${powerMw} MW (${capPct}% of ${capacityMw} MW rated capacity) under live GTI & cell-temperature derating.`,
    `Atmospheric dust & AOD indicate ${soilingLossPct}% daily soiling loss; next 15-min BESS directive: ${bessAction}.`,
    `Projected today's grid revenue is ₹${dailyRevInr.toLocaleString("en-IN")} with zero-mock live Open-Meteo & NASA POWER telemetry.`,
  ];
}
