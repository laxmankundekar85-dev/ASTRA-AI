import { getTodayLocalISO, resolveGibsTimeSegment } from "../../utils/dateHelpers";

export type AtmoGibsLayerId = "none" | "aod" | "co" | "no2" | "true_color";
export type PolicyId = "baseline" | "odd_even" | "industrial_cap" | "construction_halt";
export type HealthLang = "en" | "mr" | "hi";

export interface AtmoPreset {
  name: string;
  lat: number;
  lon: number;
}

export const ATMO_PRESETS: AtmoPreset[] = [
  { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Pune", lat: 18.5204, lon: 73.8567 },
  { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { name: "London", lat: 51.5072, lon: -0.1276 },
  { name: "Los Angeles", lat: 34.0522, lon: -118.2437 },
];

export function formatIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export const DEFAULT_ATMO_GIBS_DATE = getTodayLocalISO();

export const ATMO_GIBS_LAYERS: Array<{
  id: Exclude<AtmoGibsLayerId, "none">;
  label: string;
  maxzoom: number;
  legendTitle: string;
  legendGradient: string;
  legendMin: string;
  legendMax: string;
  buildUrl: (d: string) => string;
}> = [
  {
    id: "aod",
    label: "Aerosol Optical Depth / Haze",
    maxzoom: 6,
    legendTitle: "MODIS Aerosol Optical Depth",
    legendGradient: "linear-gradient(90deg, #22c55e 0%, #eab308 50%, #dc2626 100%)",
    legendMin: "0.0 Clear",
    legendMax: "1.0+ Dense Haze",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Aerosol/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
  {
    id: "co",
    label: "Carbon Monoxide Plumes (500hPa)",
    maxzoom: 6,
    legendTitle: "AIRS Carbon Monoxide (500hPa)",
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #f59e0b 55%, #b91c1c 100%)",
    legendMin: "Low CO",
    legendMax: "High Plume",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/AIRS_L2_Carbon_Monoxide_500hPa_Volume_Mixing_Ratio_Day/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
  {
    id: "no2",
    label: "Tropospheric NO2 Column",
    maxzoom: 6,
    legendTitle: "OMI Tropospheric NO2",
    legendGradient: "linear-gradient(90deg, #0ea5e9 0%, #facc15 55%, #dc2626 100%)",
    legendMin: "Background",
    legendMax: "Urban Hotspot",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_Nitrogen_Dioxide_Tropo_Column/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
  {
    id: "true_color",
    label: "VIIRS True Color / Smoke",
    maxzoom: 9,
    legendTitle: "VIIRS SNPP True Color",
    legendGradient: "linear-gradient(90deg, #0f172a 0%, #65a30d 55%, #f8fafc 100%)",
    legendMin: "Surface",
    legendMax: "Cloud / Smoke",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
];

export interface OpenMeteoAirQualityResult {
  current: {
    usAqi: number;
    europeanAqi: number;
    pm25: number;
    pm10: number;
    co: number;
    no2: number;
    so2: number;
    o3: number;
    aod: number;
    dust: number;
    uvIndex: number;
    methane: number;
  };
  hourly: Array<{
    time: string;
    label: string;
    pm25: number;
    pm10: number;
    usAqi: number;
    no2: number;
    o3: number;
  }>;
  fetchedAt: string;
}

export interface OpenMeteoWindResult {
  tempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windCompass: string;
  pressureHpa: number;
  fetchedAt: string;
}

export interface NasaPowerAtmoBaseline {
  meanTemp30dC: number | null;
  meanRh30dPct: number | null;
  meanWind30dMs: number | null;
  meanSolar30dMj: number | null;
  validDays: number;
  startDate: string;
  endDate: string;
  fetchedAt: string;
}

export function degToCompass(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

export async function fetchOpenMeteoAirQuality(lat: number, lon: number): Promise<OpenMeteoAirQualityResult> {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,aerosol_optical_depth,dust,uv_index,methane` +
    `&hourly=pm2_5,pm10,us_aqi,nitrogen_dioxide,ozone,aerosol_optical_depth,dust,uv_index&forecast_days=4&timezone=auto`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Open-Meteo AQ HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};
  const h = data?.hourly || {};
  const times: string[] = h.time || [];

  const hourly = times.slice(0, 72).map((iso, i) => ({
    time: iso,
    label: iso.slice(5, 16).replace("T", " "),
    pm25: Number((h.pm2_5?.[i] ?? 0).toFixed(1)),
    pm10: Number((h.pm10?.[i] ?? 0).toFixed(1)),
    usAqi: Math.round(h.us_aqi?.[i] ?? 0),
    no2: Number((h.nitrogen_dioxide?.[i] ?? 0).toFixed(1)),
    o3: Number((h.ozone?.[i] ?? 0).toFixed(1)),
  }));

  return {
    current: {
      usAqi: Math.round(c.us_aqi ?? 0),
      europeanAqi: Math.round(c.european_aqi ?? 0),
      pm25: Number((c.pm2_5 ?? 0).toFixed(1)),
      pm10: Number((c.pm10 ?? 0).toFixed(1)),
      co: Number((c.carbon_monoxide ?? 0).toFixed(0)),
      no2: Number((c.nitrogen_dioxide ?? 0).toFixed(1)),
      so2: Number((c.sulphur_dioxide ?? 0).toFixed(1)),
      o3: Number((c.ozone ?? 0).toFixed(1)),
      aod: Number((c.aerosol_optical_depth ?? 0).toFixed(2)),
      dust: Number((c.dust ?? 0).toFixed(1)),
      uvIndex: Number((c.uv_index ?? 0).toFixed(1)),
      methane: Number((c.methane ?? 0).toFixed(0)),
    },
    hourly,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchOpenMeteoWind(lat: number, lon: number): Promise<OpenMeteoWindResult> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure&timezone=auto`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Open-Meteo Wind HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};
  const dir = Number(c.wind_direction_10m ?? 0);

  return {
    tempC: Number((c.temperature_2m ?? 0).toFixed(1)),
    humidityPct: Math.round(c.relative_humidity_2m ?? 0),
    windSpeedKmh: Number((c.wind_speed_10m ?? 0).toFixed(1)),
    windDirectionDeg: dir,
    windCompass: degToCompass(dir),
    pressureHpa: Math.round(c.surface_pressure ?? 1013),
    fetchedAt: new Date().toISOString(),
  };
}

function cleanPower(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= -990) return null;
  return v;
}

export async function fetchNasaPowerAtmoBaseline(lat: number, lon: number): Promise<NasaPowerAtmoBaseline> {
  const startIso = formatIsoDateOffset(-34);
  const endIso = formatIsoDateOffset(-4);
  const start = startIso.replace(/-/g, "");
  const end = endIso.replace(/-/g, "");

  const url =
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,RH2M,WS10M,ALLSKY_SFC_SW_DWN` +
    `&community=RE&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=${start}&end=${end}&format=JSON`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(14000) });
  if (!resp.ok) throw new Error(`NASA POWER HTTP ${resp.status}`);
  const json = await resp.json();
  const p = json?.properties?.parameter || {};

  const temps = Object.values(p.T2M || {}).map(cleanPower).filter((x): x is number => x !== null);
  const rhs = Object.values(p.RH2M || {}).map(cleanPower).filter((x): x is number => x !== null);
  const winds = Object.values(p.WS10M || {}).map(cleanPower).filter((x): x is number => x !== null);
  const solars = Object.values(p.ALLSKY_SFC_SW_DWN || {}).map(cleanPower).filter((x): x is number => x !== null);

  if (temps.length === 0 && rhs.length === 0) {
    throw new Error("NASA POWER returned only -999 fill values");
  }

  const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null);

  return {
    meanTemp30dC: avg(temps),
    meanRh30dPct: avg(rhs),
    meanWind30dMs: avg(winds),
    meanSolar30dMj: avg(solars),
    validDays: Math.max(temps.length, rhs.length),
    startDate: startIso,
    endDate: endIso,
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchAtmoNominatim(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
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

export async function reverseGeocodeAtmo(lat: number, lon: number): Promise<string> {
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

export function computeAirshedGeometry(ringLonLat: Array<[number, number]>): {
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

export interface ChemicalAttribution {
  dustPct: number;
  trafficPct: number;
  industrialPct: number;
  photochemicalPct: number;
}

export function computeChemicalAttribution(cur: OpenMeteoAirQualityResult["current"]): ChemicalAttribution {
  const coarse = Math.max(0, cur.pm10 - cur.pm25);
  const rawDust = coarse * 0.8 + cur.dust * 0.6 + 2;
  const rawTraffic = cur.no2 * 1.1 + cur.co * 0.035 + 2;
  const rawIndustrial = cur.so2 * 2.2 + cur.pm25 * 0.35 + 2;
  const rawPhoto = cur.o3 * 0.38 + cur.pm25 * 0.4 + 2;

  const total = rawDust + rawTraffic + rawIndustrial + rawPhoto;
  const dustPct = Math.round((rawDust / total) * 100);
  const trafficPct = Math.round((rawTraffic / total) * 100);
  const industrialPct = Math.round((rawIndustrial / total) * 100);
  const photochemicalPct = Math.max(1, 100 - dustPct - trafficPct - industrialPct);

  return { dustPct, trafficPct, industrialPct, photochemicalPct };
}

export function computePolicyReductionFactor(policy: PolicyId, attr: ChemicalAttribution): number {
  if (policy === "odd_even") return Number(((attr.trafficPct / 100) * 0.38).toFixed(3));
  if (policy === "industrial_cap") return Number(((attr.industrialPct / 100) * 0.42).toFixed(3));
  if (policy === "construction_halt") return Number(((attr.dustPct / 100) * 0.46).toFixed(3));
  return 0;
}

export function computeStackedPolicyReductionFactor(
  activePolicies: PolicyId[],
  attr: ChemicalAttribution
): number {
  const sum = activePolicies.reduce((acc, p) => acc + computePolicyReductionFactor(p, attr), 0);
  return Number(Math.min(0.78, sum).toFixed(3));
}

export function computeDestinationPoint(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  distanceKm: number
): [number, number] {
  const R = 6371;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (latDeg * Math.PI) / 180;
  const lon1 = (lonDeg * Math.PI) / 180;
  const d = distanceKm / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

  return [Number(((lon2 * 180) / Math.PI).toFixed(5)), Number(((lat2 * 180) / Math.PI).toFixed(5))];
}

export function buildUpwindPlumeGeoJson(
  lat: number,
  lon: number,
  windDirectionDeg: number
): { upwindLonLat: [number, number]; fc: GeoJSON.FeatureCollection } {
  const upwindLonLat = computeDestinationPoint(lat, lon, windDirectionDeg, 40);
  const leftEdge = computeDestinationPoint(lat, lon, windDirectionDeg - 18, 42);
  const rightEdge = computeDestinationPoint(lat, lon, windDirectionDeg + 18, 42);
  const origin: [number, number] = [lon, lat];

  return {
    upwindLonLat,
    fc: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[origin, leftEdge, upwindLonLat, rightEdge, origin]],
          },
          properties: {},
        },
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [upwindLonLat, origin],
          },
          properties: {},
        },
      ],
    },
  };
}

export function computeStagnationIntelligence(
  wind: OpenMeteoWindResult | null,
  power: NasaPowerAtmoBaseline | null,
  hourly: OpenMeteoAirQualityResult["hourly"]
): {
  status: "HIGH TRAPPING RISK" | "MODERATE" | "GOOD DISPERSION";
  windAnomalyLabel: string;
  peakSmogLabel: string;
} {
  const speed = wind?.windSpeedKmh ?? 10;
  const rh = wind?.humidityPct ?? 50;
  const status =
    speed < 7 && rh > 65 ? "HIGH TRAPPING RISK" : speed < 13 ? "MODERATE" : "GOOD DISPERSION";

  let windAnomalyLabel = "30d NASA POWER baseline pending";
  if (wind && power?.meanWind30dMs) {
    const baselineKmh = power.meanWind30dMs * 3.6;
    const pct = Math.round(((speed - baselineKmh) / baselineKmh) * 100);
    windAnomalyLabel =
      pct >= 0
        ? `+${pct}% above 30-day NASA POWER average`
        : `${pct}% below 30-day NASA POWER average`;
  }

  let peakSmogLabel = "Unavailable";
  if (hourly.length > 0) {
    let best = hourly[0];
    for (const pt of hourly) {
      if (pt.usAqi > best.usAqi) best = pt;
    }
    peakSmogLabel = `${best.label} (AQI ${best.usAqi})`;
  }

  return { status, windAnomalyLabel, peakSmogLabel };
}

export function getAqiCategory(aqi: number): { label: string; colorClass: string } {
  if (aqi <= 50) return { label: "Good", colorClass: "text-[#269B70]" };
  if (aqi <= 100) return { label: "Moderate", colorClass: "text-[#9E6E12]" };
  if (aqi <= 150) return { label: "Sensitive Groups", colorClass: "text-[#D97706]" };
  if (aqi <= 200) return { label: "Unhealthy", colorClass: "text-[#D95C63]" };
  if (aqi <= 300) return { label: "Very Unhealthy", colorClass: "text-[#B4383F]" };
  return { label: "Hazardous", colorClass: "text-[#7F1D1D]" };
}

export function findSafeExerciseWindow(hourly: OpenMeteoAirQualityResult["hourly"]): string {
  const next24 = hourly.slice(0, 24);
  if (next24.length < 3) return "Unavailable";
  let bestIdx = 0;
  let bestAvg = Infinity;
  for (let i = 0; i <= next24.length - 3; i++) {
    const avg = (next24[i].usAqi + next24[i + 1].usAqi + next24[i + 2].usAqi) / 3;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIdx = i;
    }
  }
  const startT = next24[bestIdx].time.slice(11, 16);
  const endT = next24[bestIdx + 2].time.slice(11, 16);
  return `${startT}–${endT} (avg AQI ${Math.round(bestAvg)})`;
}

export function buildMultilingualHealthAdvisory(
  lang: HealthLang,
  locationName: string,
  aqi: number,
  pm25: number,
  exerciseWindow: string
): { general: string; vulnerable: string; workers: string } {
  const cat = getAqiCategory(aqi).label;

  if (lang === "mr") {
    return {
      general: `${locationName} येथे सध्याचा AQI ${aqi} (${cat}) आणि PM2.5 ${pm25} µg/m³ आहे. बाहेर व्यायामासाठी सुरक्षित वेळ: ${exerciseWindow}.`,
      vulnerable: aqi > 150
        ? "लहान मुले, ज्येष्ठ नागरिक आणि दम्याचे रुग्ण यांनी घरातच राहावे आणि HEPA फिल्टर वापरावा."
        : "संवेदनशील गटांनी जास्त धावपळ टाळून सकाळ-संध्याकाळचा सौम्य कालावधी निवडावा.",
      workers: aqi > 200
        ? "बांधकाम व बाहेरील कामगारांनी N95 मास्क वापरणे अनिवार्य करा आणि दर ४५ मिनिटांनी विश्रांती द्या."
        : "बाहेरील कामगारांनी पुरेसे पाणी प्यावे आणि धुळीच्या ठिकाणी मास्क वापरावा.",
    };
  }

  if (lang === "hi") {
    return {
      general: `${locationName} में वर्तमान US AQI ${aqi} (${cat}) और PM2.5 ${pm25} µg/m³ है। बाहरी व्यायाम के लिए सुरक्षित समय: ${exerciseWindow}।`,
      vulnerable: aqi > 150
        ? "बच्चों, बुजुर्गों और अस्थमा रोगियों को घर के अंदर रहना चाहिए और एयर प्यूरीफायर का उपयोग करना चाहिए।"
        : "संवेदनशील व्यक्ति भारी बाहरी गतिविधियों को कम करें और साफ हवा वाले समय में बाहर निकलें।",
      workers: aqi > 200
        ? "बाहरी और निर्माण श्रमिकों के लिए N95 मास्क अनिवार्य करें और हर 45 मिनट में ब्रेक दें।"
        : "बाहरी श्रमिक धूल भरे क्षेत्रों में मास्क पहनें और पर्याप्त पानी पिएं।",
    };
  }

  return {
    general: `${locationName} live US AQI is ${aqi} (${cat}) with PM2.5 at ${pm25} µg/m³. Best outdoor exercise window: ${exerciseWindow}.`,
    vulnerable: aqi > 150
      ? "Children, elderly, and respiratory patients should remain indoors with windows closed and HEPA filtration active."
      : "Sensitive groups should moderate prolonged outdoor exertion and monitor hourly AQI shifts.",
    workers: aqi > 200
      ? "Mandate N95 respirators for outdoor/construction crews and rotate shifts every 45 minutes."
      : "Provide hydration breaks and dust masks near active roadside or construction corridors.",
  };
}
