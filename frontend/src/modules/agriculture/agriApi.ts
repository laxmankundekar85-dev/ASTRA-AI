export interface NasaPowerPoint {
  date: string;
  label: string;
  tempC: number | null;
  precipMm: number | null;
  solarMj: number | null;
  soilMoisturePct: number | null;
  humidityPct: number | null;
}

export interface NasaPowerResult {
  series: NasaPowerPoint[];
  latest: {
    tempC: number | null;
    precipMm: number | null;
    solarMj: number | null;
    soilMoisturePct: number | null;
    humidityPct: number | null;
    lastValidDate: string | null;
  };
  startDate: string;
  endDate: string;
}

export interface OpenMeteoDay {
  date: string;
  dayLabel: string;
  tempMaxC: number;
  precipMm: number;
  et0Mm: number;
  netWaterMm: number;
  decision: "SKIP_IRRIGATION" | "LIGHT_IRRIGATE" | "IRRIGATE";
  action: string;
  fertilizer: string;
}

export type GibsLayerId = "none" | "true_color" | "ndvi" | "lst" | "soil_moisture";

export interface GibsLayerDef {
  id: GibsLayerId;
  label: string;
  maxzoom: number;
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

export const DEFAULT_GIBS_DATE = formatDateOffsetDays(-8);

export const GIBS_LAYERS: GibsLayerDef[] = [
  {
    id: "true_color",
    label: "NASA MODIS True Color",
    maxzoom: 9,
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
  {
    id: "ndvi",
    label: "MODIS NDVI (8-Day)",
    maxzoom: 9,
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`,
  },
  {
    id: "lst",
    label: "MODIS Land Surface Temp",
    maxzoom: 7,
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Land_Surface_Temp_Day/default/${d}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
  },
  {
    id: "soil_moisture",
    label: "SMAP Soil Moisture (L4)",
    maxzoom: 6,
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/SMAP_L4_Analyzed_Surface_Soil_Moisture/default/${d}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
];

function cleanPowerVal(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= -990) return null;
  return Number(v.toFixed(2));
}

function latestValid(series: NasaPowerPoint[], key: keyof Omit<NasaPowerPoint, "date" | "label">): { val: number | null; date: string | null } {
  for (let i = series.length - 1; i >= 0; i--) {
    const v = series[i][key];
    if (v !== null) return { val: v, date: series[i].date };
  }
  return { val: null, date: null };
}

export async function fetchNasaPowerAgri(lat: number, lon: number): Promise<NasaPowerResult> {
  const startIso = formatDateOffsetDays(-34);
  const endIso = formatDateOffsetDays(-4);
  const start = toPowerDate(startIso);
  const end = toPowerDate(endIso);

  const url =
    `https://power.larc.nasa.gov/api/temporal/daily/point?` +
    `parameters=T2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN,GWETTOP,RH2M` +
    `&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}` +
    `&start=${start}&end=${end}&format=JSON`;

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`NASA POWER HTTP ${resp.status}`);
  const json = await resp.json();
  const params = json?.properties?.parameter || {};

  const t2m = params.T2M || {};
  const precip = params.PRECTOTCORR || {};
  const solar = params.ALLSKY_SFC_SW_DWN || {};
  const gwet = params.GWETTOP || {};
  const rh = params.RH2M || {};

  const dates = Object.keys(t2m).sort();
  const series: NasaPowerPoint[] = dates
    .map((d) => {
      const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      const gwetRaw = cleanPowerVal(gwet[d]);
      return {
        date: iso,
        label: `${d.slice(4, 6)}/${d.slice(6, 8)}`,
        tempC: cleanPowerVal(t2m[d]),
        precipMm: cleanPowerVal(precip[d]),
        solarMj: cleanPowerVal(solar[d]),
        soilMoisturePct: gwetRaw !== null ? Number((gwetRaw * 100).toFixed(1)) : null,
        humidityPct: cleanPowerVal(rh[d]),
      };
    })
    .filter(
      (pt) =>
        pt.tempC !== null ||
        pt.precipMm !== null ||
        pt.solarMj !== null ||
        pt.soilMoisturePct !== null
    );

  const tLatest = latestValid(series, "tempC");
  const pLatest = latestValid(series, "precipMm");
  const sLatest = latestValid(series, "solarMj");
  const mLatest = latestValid(series, "soilMoisturePct");
  const hLatest = latestValid(series, "humidityPct");

  return {
    series,
    latest: {
      tempC: tLatest.val,
      precipMm: pLatest.val,
      solarMj: sLatest.val,
      soilMoisturePct: mLatest.val,
      humidityPct: hLatest.val,
      lastValidDate: mLatest.date || tLatest.date,
    },
    startDate: startIso,
    endDate: endIso,
  };
}

export async function fetchOpenMeteo7DayForecast(
  lat: number,
  lon: number,
  soilMoisturePct: number,
  healthStatus: string
): Promise<OpenMeteoDay[]> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&daily=temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration&timezone=auto`;

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const data = await resp.json();
  const daily = data?.daily || {};
  const times: string[] = daily.time || [];
  const tmax: number[] = daily.temperature_2m_max || [];
  const rain: number[] = daily.precipitation_sum || [];
  const et0: number[] = daily.et0_fao_evapotranspiration || [];

  return times.slice(0, 7).map((iso, idx) => {
    const p = Number((rain[idx] ?? 0).toFixed(1));
    const e = Number((et0[idx] ?? 4.2).toFixed(1));
    const t = Number((tmax[idx] ?? 30).toFixed(1));
    const deficit = Number(Math.max(0, e - p).toFixed(1));

    let decision: OpenMeteoDay["decision"] = "LIGHT_IRRIGATE";
    let action = `Light Drip (${Math.max(8, Math.round(deficit * 3.5))} mm)`;
    let fertilizer = idx === 0 ? "Foliar K2O (1.5%)" : idx === 4 ? "NPK 19:19:19 fertigation" : "Hold Nitrogen";

    if (healthStatus === "WATERLOGGED" || p >= 6.0 || (soilMoisturePct >= 55 && p >= 2.0)) {
      decision = "SKIP_IRRIGATION";
      action =
        p >= 6.0
          ? `Skip Irrigation (Forecast Rain ${p} mm)`
          : "Skip Irrigation (Adequate Soil Moisture)";
      fertilizer = p >= 10 ? "Delay spray (leaching risk)" : "Drainage & root aeration check";
    } else if (soilMoisturePct < 28 || deficit >= 4.0) {
      decision = "IRRIGATE";
      const recMm = Math.min(32, Math.max(14, Math.round(deficit * 4.5)));
      action = `Irrigate ${recMm} mm (ET0 ${e} mm)`;
      fertilizer = idx === 2 ? "Micronutrient Zn+B" : fertilizer;
    } else if (deficit < 2.2 && soilMoisturePct >= 34) {
      decision = "SKIP_IRRIGATION";
      action = "Skip Irrigation (Low ET0 Demand)";
      fertilizer = "Canopy & pest trap inspection";
    }

    const dt = new Date(`${iso}T00:00:00Z`);
    const dayLabel = dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

    return {
      date: iso,
      dayLabel,
      tempMaxC: t,
      precipMm: p,
      et0Mm: e,
      netWaterMm: deficit,
      decision,
      action,
      fertilizer,
    };
  });
}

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

/**
 * Compute geodesic polygon area in square meters, hectares, and acres
 * using the spherical excess formula on WGS84 mean Earth radius (6378137 m).
 */
export function computeGeodesicArea(ringLonLat: Array<[number, number]>): {
  sqMeters: number;
  hectares: number;
  acres: number;
  centroid: [number, number];
} {
  if (ringLonLat.length < 3) {
    return { sqMeters: 0, hectares: 0, acres: 0, centroid: ringLonLat[0] || [0, 0] };
  }
  const R = 6378137;
  const rad = Math.PI / 180;
  let area = 0;
  let sumLon = 0;
  let sumLat = 0;

  for (let i = 0; i < ringLonLat.length; i++) {
    const [lon1, lat1] = ringLonLat[i];
    const [lon2, lat2] = ringLonLat[(i + 1) % ringLonLat.length];
    area += (lon2 * rad - lon1 * rad) * (2 + Math.sin(lat1 * rad) + Math.sin(lat2 * rad));
    sumLon += lon1;
    sumLat += lat1;
  }

  const sqMeters = Math.abs((area * R * R) / 2);
  const hectares = sqMeters / 10000;
  const acres = sqMeters / 4046.8564224;
  return {
    sqMeters,
    hectares: Number(hectares.toFixed(2)),
    acres: Number(acres.toFixed(2)),
    centroid: [sumLon / ringLonLat.length, sumLat / ringLonLat.length],
  };
}
