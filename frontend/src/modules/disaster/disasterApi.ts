import { getTodayLocalISO, resolveGibsTimeSegment } from "../../utils/dateHelpers";

export type HazardCategory = "wildfire" | "earthquake" | "storm" | "flood" | "volcano";
export type HazardFilter = "all" | "wildfire" | "earthquake" | "storm" | "flood";
export type RegionScope = "south_asia" | "global";
export type DisasterGibsLayerId = "none" | "true_color" | "fires" | "precipitation";

export interface LiveHazardEvent {
  id: string;
  source: "NASA_EONET" | "USGS_SEISMIC" | "CUSTOM_POINT";
  title: string;
  category: HazardCategory;
  categoryLabel: string;
  latitude: number;
  longitude: number;
  timestamp: string;
  magnitude?: number;
  depthKm?: number;
  externalUrl?: string;
}

export interface OpenMeteoWeatherWind {
  tempC: number;
  humidityPct: number;
  precipMm: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windCompass: string;
  soilMoisturePct: number;
  fetchedAt: string;
}

export interface OpenMeteoFloodData {
  dischargeCurrent: number | null;
  dischargeMean: number | null;
  dischargeMax7d: number | null;
  ratioToMean: number | null;
  fetchedAt: string;
}

export interface OverpassFacility {
  id: number;
  name: string;
  amenity: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
}

export function formatIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export const DEFAULT_DISASTER_GIBS_DATE = getTodayLocalISO();
export const DEFAULT_PRE_EVENT_DATE = formatIsoDateOffset(-30);

export const DISASTER_GIBS_LAYERS: Array<{
  id: Exclude<DisasterGibsLayerId, "none">;
  label: string;
  maxzoom: number;
  legendTitle: string;
  legendGradient: string;
  legendMin: string;
  legendMax: string;
  buildUrl: (d: string) => string;
}> = [
  {
    id: "true_color",
    label: "NASA VIIRS SNPP True Color",
    maxzoom: 9,
    legendTitle: "VIIRS SNPP True Color",
    legendGradient: "linear-gradient(90deg, #0f172a 0%, #3f6212 55%, #f8fafc 100%)",
    legendMin: "Ocean / Shadow",
    legendMax: "Land / Cloud",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
  },
  {
    id: "fires",
    label: "Active Fires / Thermal Anomalies",
    maxzoom: 9,
    legendTitle: "MODIS Thermal Anomalies",
    legendGradient: "linear-gradient(90deg, #f59e0b 0%, #ef4444 60%, #991b1b 100%)",
    legendMin: "Warm Hotspot",
    legendMax: "High FRP Fire",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Thermal_Anomalies_Day/default/${resolveGibsTimeSegment(d)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`,
  },
  {
    id: "precipitation",
    label: "IMERG Precipitation / Storm Rate",
    maxzoom: 6,
    legendTitle: "IMERG Rain Rate (mm/hr)",
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #2563eb 50%, #a855f7 100%)",
    legendMin: "Light Rain",
    legendMax: "Heavy Storm",
    buildUrl: (d) =>
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${resolveGibsTimeSegment(d, true)}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
  },
];

function mapEonetCategory(catId: string): { category: HazardCategory; label: string } {
  const c = catId.toLowerCase();
  if (c.includes("wildfire")) return { category: "wildfire", label: "Wildfire" };
  if (c.includes("storm")) return { category: "storm", label: "Severe Storm" };
  if (c.includes("flood")) return { category: "flood", label: "Flood" };
  if (c.includes("volcan")) return { category: "volcano", label: "Volcano" };
  return { category: "wildfire", label: catId };
}

export async function fetchNasaEonetEvents(): Promise<LiveHazardEvent[]> {
  const resp = await fetch("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=40", {
    signal: AbortSignal.timeout(14000),
  });
  if (!resp.ok) throw new Error(`NASA EONET HTTP ${resp.status}`);
  const data = await resp.json();
  const events: LiveHazardEvent[] = [];

  for (const ev of data?.events || []) {
    const geom = ev?.geometry?.[ev.geometry.length - 1];
    const coords = geom?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const catRaw = ev?.categories?.[0]?.id || "wildfires";
    const mapped = mapEonetCategory(catRaw);

    events.push({
      id: `eonet-${ev.id}`,
      source: "NASA_EONET",
      title: String(ev.title || "EONET Hazard"),
      category: mapped.category,
      categoryLabel: mapped.label,
      latitude: lat,
      longitude: lon,
      timestamp: String(geom?.date || new Date().toISOString()),
      externalUrl: ev.link,
    });
  }
  return events;
}

export async function fetchUsgsEarthquakes(): Promise<LiveHazardEvent[]> {
  const start = formatIsoDateOffset(-7);
  const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minmagnitude=4.0&orderby=time&limit=30`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(14000) });
  if (!resp.ok) throw new Error(`USGS HTTP ${resp.status}`);
  const data = await resp.json();
  const features = data?.features || [];
  return features
    .map((f: any) => {
      const coords = f?.geometry?.coordinates || [];
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      const depthKm = Number((coords[2] ?? 10).toFixed(1));
      const mag = Number((f?.properties?.mag ?? 4.0).toFixed(1));
      return {
        id: `usgs-${f.id}`,
        source: "USGS_SEISMIC" as const,
        title: String(f?.properties?.title || `M${mag} Earthquake`),
        category: "earthquake" as const,
        categoryLabel: `Earthquake M${mag}`,
        latitude: lat,
        longitude: lon,
        timestamp: new Date(f?.properties?.time || Date.now()).toISOString(),
        magnitude: mag,
        depthKm,
        externalUrl: f?.properties?.url,
      };
    })
    .filter((e: LiveHazardEvent) => Number.isFinite(e.latitude) && Number.isFinite(e.longitude));
}

export function isInSouthAsia(lat: number, lon: number): boolean {
  return lat >= 4 && lat <= 39 && lon >= 65 && lon <= 99;
}

export function degToCompass(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.asin(Math.sqrt(h))).toFixed(1));
}

export async function searchDisasterNominatim(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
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

export async function reverseGeocodeDisaster(lat: number, lon: number): Promise<string> {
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

export async function fetchIncidentWeatherWind(lat: number, lon: number): Promise<OpenMeteoWeatherWind> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m` +
    `&hourly=soil_moisture_0_to_1cm,precipitation&timezone=auto`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Open-Meteo Weather HTTP ${resp.status}`);
  const data = await resp.json();
  const cur = data?.current || {};
  const smArr: number[] = data?.hourly?.soil_moisture_0_to_1cm || [];
  const validSm = smArr.find((v) => typeof v === "number");
  const windDir = Number(cur.wind_direction_10m ?? 0);

  return {
    tempC: Number((cur.temperature_2m ?? 0).toFixed(1)),
    humidityPct: Number((cur.relative_humidity_2m ?? 0).toFixed(0)),
    precipMm: Number((cur.precipitation ?? 0).toFixed(1)),
    windSpeedKmh: Number((cur.wind_speed_10m ?? 0).toFixed(1)),
    windDirectionDeg: windDir,
    windCompass: degToCompass(windDir),
    soilMoisturePct: validSm !== undefined ? Number((validSm * 100).toFixed(1)) : 0,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchIncidentFloodDischarge(lat: number, lon: number): Promise<OpenMeteoFloodData> {
  const url =
    `https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&daily=river_discharge,river_discharge_mean,river_discharge_max&forecast_days=7`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error(`Open-Meteo Flood HTTP ${resp.status}`);
  const data = await resp.json();
  const d = data?.daily || {};
  const cur = typeof d.river_discharge?.[0] === "number" ? Number(d.river_discharge[0].toFixed(1)) : null;
  const mean = typeof d.river_discharge_mean?.[0] === "number" ? Number(d.river_discharge_mean[0].toFixed(1)) : null;
  const maxArr: number[] = (d.river_discharge_max || []).filter((v: unknown) => typeof v === "number");
  const max7 = maxArr.length ? Number(Math.max(...maxArr).toFixed(1)) : null;
  const ratioToMean = cur !== null && mean && mean > 0 ? Number((cur / mean).toFixed(2)) : null;

  return {
    dischargeCurrent: cur,
    dischargeMean: mean,
    dischargeMax7d: max7,
    ratioToMean,
    fetchedAt: new Date().toISOString(),
  };
}

export function computeImpactZoneGeometry(ringLonLat: Array<[number, number]>): {
  areaKm2: number;
  hectares: number;
  perimeterKm: number;
  equivRadiusKm: number;
  centroid: [number, number];
} {
  if (ringLonLat.length < 3) {
    return { areaKm2: 0, hectares: 0, perimeterKm: 0, equivRadiusKm: 0, centroid: ringLonLat[0] || [0, 0] };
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
  const areaKm2 = Number((sqMeters / 1_000_000).toFixed(2));
  const hectares = Number((sqMeters / 10_000).toFixed(1));
  const equivRadiusKm = Number(Math.sqrt(areaKm2 / Math.PI).toFixed(2));

  return {
    areaKm2,
    hectares,
    perimeterKm: Number(perimeterKm.toFixed(2)),
    equivRadiusKm,
    centroid: [sumLon / ringLonLat.length, sumLat / ringLonLat.length],
  };
}

async function fetchFacilitiesViaOverpass(lat: number, lon: number): Promise<OverpassFacility[]> {
  const query = `[out:json][timeout:8];(node["amenity"~"hospital|clinic|fire_station"](around:60000,${lat.toFixed(4)},${lon.toFixed(4)});way["amenity"~"hospital|clinic|fire_station"](around:60000,${lat.toFixed(4)},${lon.toFixed(4)}););out center 10;`;
  const resp = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: `data=${encodeURIComponent(query)}`,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10000),
  });
  if (!resp.ok) throw new Error(`Overpass HTTP ${resp.status}`);
  const json = await resp.json();
  const elements: any[] = json?.elements || [];
  return elements
    .map((el): OverpassFacility | null => {
      const fLat = Number(el?.lat ?? el?.center?.lat);
      const fLon = Number(el?.lon ?? el?.center?.lon);
      if (!Number.isFinite(fLat) || !Number.isFinite(fLon)) return null;
      const tags = el?.tags || {};
      const amenity = String(tags.amenity || "hospital");
      return {
        id: Number(el?.id || Math.round(Math.abs(fLat * 1e5 + fLon * 1e3))),
        name: String(tags.name || `${amenity.replace("_", " ")}`),
        amenity,
        latitude: fLat,
        longitude: fLon,
        distanceKm: haversineKm(lat, lon, fLat, fLon),
      };
    })
    .filter((x): x is OverpassFacility => x !== null)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);
}

async function fetchFacilitiesViaNominatim(lat: number, lon: number): Promise<OverpassFacility[]> {
  const viewbox = `${(lon - 0.8).toFixed(4)},${(lat + 0.8).toFixed(4)},${(lon + 0.8).toFixed(4)},${(lat - 0.8).toFixed(4)}`;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=hospital&viewbox=${viewbox}&bounded=1&limit=5`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Nominatim HTTP ${resp.status}`);
  const list: any[] = await resp.json();
  return list
    .map((item): OverpassFacility | null => {
      const fLat = Number(item?.lat);
      const fLon = Number(item?.lon);
      if (!Number.isFinite(fLat) || !Number.isFinite(fLon)) return null;
      const distanceKm = haversineKm(lat, lon, fLat, fLon);
      if (distanceKm > 120) return null;
      return {
        id: Number(item?.place_id || Math.round(Math.abs(fLat * 1e5 + fLon * 1e3))),
        name: String(item?.name || item?.display_name?.split(",")[0] || "Hospital"),
        amenity: String(item?.type || "hospital"),
        latitude: fLat,
        longitude: fLon,
        distanceKm,
      };
    })
    .filter((x): x is OverpassFacility => x !== null)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);
}

export async function fetchOverpassFacilities(lat: number, lon: number): Promise<OverpassFacility[]> {
  // 1. Try Photon Komoot
  try {
    const bbox = `${(lon - 0.5).toFixed(4)},${(lat - 0.5).toFixed(4)},${(lon + 0.5).toFixed(4)},${(lat + 0.5).toFixed(4)}`;
    const [hospResp, fireResp] = await Promise.all([
      fetch(`https://photon.komoot.io/api/?q=hospital&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&bbox=${bbox}&limit=6`, {
        signal: AbortSignal.timeout(7000),
      }),
      fetch(`https://photon.komoot.io/api/?q=fire+station&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&bbox=${bbox}&limit=4`, {
        signal: AbortSignal.timeout(7000),
      }),
    ]);

    if (hospResp.ok || fireResp.ok) {
      const hospJson = hospResp.ok ? await hospResp.json() : { features: [] };
      const fireJson = fireResp.ok ? await fireResp.json() : { features: [] };

      const mapFeature = (f: any, fallbackType: string): OverpassFacility | null => {
        const coords = f?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const fLon = Number(coords[0]);
        const fLat = Number(coords[1]);
        if (!Number.isFinite(fLat) || !Number.isFinite(fLon)) return null;
        const props = f?.properties || {};
        const osmKey = String(props.osm_key || "").toLowerCase();
        const osmVal = String(props.osm_value || "").toLowerCase();
        const isEmergencyAmenity =
          osmKey === "amenity" && ["hospital", "clinic", "fire_station"].includes(osmVal);
        if (!isEmergencyAmenity) return null;

        const distanceKm = haversineKm(lat, lon, fLat, fLon);
        if (distanceKm > 100) return null;

        return {
          id: Number(props.osm_id || Math.round(Math.abs(fLat * 1e5 + fLon * 1e3))),
          name: String(props.name || fallbackType),
          amenity: osmVal,
          latitude: fLat,
          longitude: fLon,
          distanceKm,
        };
      };

      const combined = [
        ...(hospJson?.features || []).map((f: any) => mapFeature(f, "hospital")),
        ...(fireJson?.features || []).map((f: any) => mapFeature(f, "fire_station")),
      ].filter((x): x is OverpassFacility => x !== null);

      if (combined.length > 0) {
        return combined.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 5);
      }
    }
  } catch {
    // Fall through to Overpass / Nominatim
  }

  // 2. Fallback to Overpass API
  try {
    const overpassResults = await fetchFacilitiesViaOverpass(lat, lon);
    if (overpassResults.length > 0) return overpassResults;
  } catch {
    // Fall through to Nominatim
  }

  // 3. Fallback to OSM Nominatim
  return await fetchFacilitiesViaNominatim(lat, lon);
}

export function computeTacticalAssessment(
  event: LiveHazardEvent,
  weather: OpenMeteoWeatherWind | null,
  flood: OpenMeteoFloodData | null
): {
  severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
  evacRadiusKm: number;
} {
  let severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW" = "MODERATE";
  let evacRadiusKm = 10;

  if (event.category === "earthquake") {
    const mag = event.magnitude ?? 4.5;
    if (mag >= 6.5) {
      severity = "CRITICAL";
      evacRadiusKm = 30;
    } else if (mag >= 5.5) {
      severity = "HIGH";
      evacRadiusKm = 20;
    } else {
      severity = "MODERATE";
      evacRadiusKm = 10;
    }
  } else if (event.category === "wildfire") {
    const wind = weather?.windSpeedKmh ?? 15;
    if (wind >= 30 || (weather?.humidityPct ?? 40) < 25) {
      severity = "CRITICAL";
      evacRadiusKm = 20;
    } else if (wind >= 18) {
      severity = "HIGH";
      evacRadiusKm = 15;
    } else {
      severity = "MODERATE";
      evacRadiusKm = 10;
    }
  } else if (event.category === "storm") {
    const wind = weather?.windSpeedKmh ?? 25;
    severity = wind >= 55 ? "CRITICAL" : wind >= 35 ? "HIGH" : "MODERATE";
    evacRadiusKm = wind >= 55 ? 25 : 15;
  } else if (event.category === "flood") {
    const ratio = flood?.ratioToMean ?? 1.0;
    severity = ratio >= 2.5 ? "CRITICAL" : ratio >= 1.5 ? "HIGH" : "MODERATE";
    evacRadiusKm = ratio >= 2.5 ? 20 : 12;
  } else {
    severity = "HIGH";
    evacRadiusKm = 20;
  }

  return { severity, evacRadiusKm };
}

export type CapLang = "en" | "mr" | "hi";

export function buildCapBroadcast(
  lang: CapLang,
  event: LiveHazardEvent,
  resolvedPlace: string,
  severity: string,
  evacRadiusKm: number,
  weather: OpenMeteoWeatherWind | null,
  nearestFacility: OverpassFacility | null
): { capId: string; headline: string; instruction: string } {
  const capId = `CAP-IN-${event.id.slice(0, 10).toUpperCase()}`;
  const windInfo = weather ? `${weather.windSpeedKmh} km/h ${weather.windCompass}` : "variable winds";
  const hospInfo = nearestFacility
    ? `${nearestFacility.name} (${nearestFacility.distanceKm} km)`
    : "nearest district emergency center";

  if (lang === "mr") {
    return {
      capId,
      headline: `[${severity}] ${resolvedPlace}: ${event.title}`,
      instruction: `${resolvedPlace} परिसरात ${event.categoryLabel} धोका (${severity}) नोंदवला आहे. ${evacRadiusKm} किमी परिघात सतर्कता बाळगा; वारा ${windInfo} दिशेने वाहत आहे. आपत्कालीन मदतीसाठी ${hospInfo} येथे संपर्क साधा.`,
    };
  }
  if (lang === "hi") {
    return {
      capId,
      headline: `[${severity}] ${resolvedPlace}: ${event.title}`,
      instruction: `${resolvedPlace} में ${event.categoryLabel} चेतावनी (${severity}) जारी की गई है। ${evacRadiusKm} किमी के दायरे में सावधानी बरतें; हवा ${windInfo} की ओर बह रही है। नजदीकी सहायता: ${hospInfo}।`,
    };
  }
  return {
    capId,
    headline: `[${severity}] ${resolvedPlace}: ${event.title}`,
    instruction: `${severity} ${event.categoryLabel} alert active near ${resolvedPlace} (${event.latitude.toFixed(3)}°, ${event.longitude.toFixed(3)}°). Maintain a ${evacRadiusKm} km safety perimeter; downwind priority ${windInfo}. Nearest emergency facility: ${hospInfo}.`,
  };
}
