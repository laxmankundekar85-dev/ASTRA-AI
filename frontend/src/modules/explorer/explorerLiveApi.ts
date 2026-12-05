import { astraApi } from "../../services/api";

export interface NeoObject {
  id: string;
  name: string;
  hazardous: boolean;
  missDistanceKm: number;
  missDistanceLunar: number;
  velocityKph: number;
  velocityKps: number;
  closeApproachDate: string;
  diameterMinM: number | null;
  diameterMaxM: number | null;
  absoluteMagnitudeH: number | null;
}

export interface NasaApodItem {
  title: string;
  date: string;
  explanation: string;
  url: string;
  media_type: string;
}

export interface NasaLibraryImage {
  title: string;
  nasaId: string;
  dateCreated: string;
  description: string;
  imageUrl: string;
  center?: string;
}

const LUNAR_DISTANCE_KM = 384400;

function normalizeBackendNeo(raw: any): NeoObject {
  const missKm = Number(raw?.miss_distance_km || 0);
  const velKph = Number(raw?.velocity_kph || 0);
  const lunar =
    raw?.miss_distance_lunar != null && !Number.isNaN(Number(raw.miss_distance_lunar))
      ? Number(raw.miss_distance_lunar)
      : missKm > 0
      ? missKm / LUNAR_DISTANCE_KM
      : 0;
  const kps =
    raw?.velocity_kps != null && !Number.isNaN(Number(raw.velocity_kps))
      ? Number(raw.velocity_kps)
      : velKph > 0
      ? velKph / 3600
      : 0;

  return {
    id: String(raw?.id || raw?.name || Math.random()),
    name: String(raw?.name || "Unknown NEO").replace(/[()]/g, "").trim(),
    hazardous: Boolean(raw?.hazardous ?? raw?.is_potentially_hazardous_asteroid),
    missDistanceKm: missKm,
    missDistanceLunar: lunar,
    velocityKph: velKph,
    velocityKps: kps,
    closeApproachDate: String(raw?.close_approach_date || new Date().toISOString().slice(0, 10)),
    diameterMinM:
      raw?.diameter_min_m != null && !Number.isNaN(Number(raw.diameter_min_m))
        ? Number(raw.diameter_min_m)
        : null,
    diameterMaxM:
      raw?.diameter_max_m != null && !Number.isNaN(Number(raw.diameter_max_m))
        ? Number(raw.diameter_max_m)
        : null,
    absoluteMagnitudeH:
      raw?.absolute_magnitude_h != null && !Number.isNaN(Number(raw.absolute_magnitude_h))
        ? Number(raw.absolute_magnitude_h)
        : null,
  };
}

function normalizeDirectNasaNeo(obj: any): NeoObject {
  const approach = (obj?.close_approach_data || [])[0] || {};
  const diamM = obj?.estimated_diameter?.meters || {};
  const missKm = Number(approach?.miss_distance?.kilometers || 0);
  const missLunar = Number(approach?.miss_distance?.lunar || (missKm > 0 ? missKm / LUNAR_DISTANCE_KM : 0));
  const velKph = Number(approach?.relative_velocity?.kilometers_per_hour || 0);
  const velKps = Number(approach?.relative_velocity?.kilometers_per_second || (velKph > 0 ? velKph / 3600 : 0));

  return {
    id: String(obj?.id || obj?.name || Math.random()),
    name: String(obj?.name || "Unknown NEO").replace(/[()]/g, "").trim(),
    hazardous: Boolean(obj?.is_potentially_hazardous_asteroid),
    missDistanceKm: missKm,
    missDistanceLunar: missLunar,
    velocityKph: velKph,
    velocityKps: velKps,
    closeApproachDate: String(
      approach?.close_approach_date_full || approach?.close_approach_date || new Date().toISOString().slice(0, 10)
    ),
    diameterMinM:
      diamM?.estimated_diameter_min != null ? Number(diamM.estimated_diameter_min) : null,
    diameterMaxM:
      diamM?.estimated_diameter_max != null ? Number(diamM.estimated_diameter_max) : null,
    absoluteMagnitudeH:
      obj?.absolute_magnitude_h != null ? Number(obj.absolute_magnitude_h) : null,
  };
}

export async function fetchLiveSpaceFeeds(): Promise<{
  apod: NasaApodItem | null;
  neos: NeoObject[];
  neowsStatus: "live" | "error";
  apodStatus: "live" | "rate_limited";
}> {
  let apod: NasaApodItem | null = null;
  let neos: NeoObject[] = [];

  try {
    const res: any = await astraApi.getLiveSpace();
    if (res?.apod?.url) {
      apod = {
        title: String(res.apod.title || "NASA Astronomy Picture of the Day"),
        date: String(res.apod.date || new Date().toISOString().slice(0, 10)),
        explanation: String(res.apod.explanation || ""),
        url: String(res.apod.url),
        media_type: String(res.apod.media_type || "image"),
      };
    }
    if (Array.isArray(res?.neows?.neos) && res.neows.neos.length > 0) {
      neos = res.neows.neos.map(normalizeBackendNeo);
    }
  } catch {
    // Fallback to direct NASA NeoWs DEMO_KEY below
  }

  // If backend didn't return NEOs or lacked diameter fields, try direct NASA NeoWs feed (DEMO_KEY)
  const needsDirectNeo =
    neos.length === 0 || neos.every((n) => n.diameterMinM == null || n.diameterMaxM == null);

  if (needsDirectNeo) {
    try {
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const resp = await fetch(
        `https://api.nasa.gov/neo/rest/v1/feed?start_date=${dateStr}&end_date=${dateStr}&api_key=DEMO_KEY`
      );
      if (resp.ok) {
        const json = await resp.json();
        const buckets = Object.values(json?.near_earth_objects || {}) as any[][];
        const flat = buckets.flat().slice(0, 10).map(normalizeDirectNasaNeo);
        if (flat.length > 0) {
          neos = flat;
        }
      }
    } catch {
      // Keep whatever backend returned
    }
  }

  // Sort by closest miss distance first
  neos.sort((a, b) => (a.missDistanceKm || Infinity) - (b.missDistanceKm || Infinity));

  return {
    apod,
    neos,
    neowsStatus: neos.length > 0 ? "live" : "error",
    apodStatus: apod ? "live" : "rate_limited",
  };
}

export async function fetchNasaImageLibrary(query: string): Promise<NasaLibraryImage | null> {
  const cleanQuery = query.replace(/[()]/g, " ").trim() || "Solar System";
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanQuery)}&media_type=image`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`NASA Image Library HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const items: any[] = data?.collection?.items || [];

  for (const item of items) {
    const meta = item?.data?.[0];
    const link = (item?.links || []).find((l: any) => l?.href && (l?.render === "image" || !l?.render));
    if (meta && link?.href) {
      return {
        title: String(meta.title || cleanQuery),
        nasaId: String(meta.nasa_id || "NASA-IMG"),
        dateCreated: meta.date_created ? String(meta.date_created).slice(0, 10) : "Archive",
        description: String(
          meta.description || meta.description_508 || "Official NASA Image and Video Library observation."
        ).replace(/<[^>]+>/g, ""),
        imageUrl: String(link.href),
        center: meta.center ? String(meta.center) : undefined,
      };
    }
  }

  // Fallback broader query if specific asteroid name has no archival photo
  if (cleanQuery !== "Near Earth Asteroid") {
    const fallbackResp = await fetch(
      `https://images-api.nasa.gov/search?q=${encodeURIComponent("Near Earth Asteroid")}&media_type=image`
    );
    if (fallbackResp.ok) {
      const fbData = await fallbackResp.json();
      const fbItem = (fbData?.collection?.items || []).find((i: any) => i?.data?.[0] && i?.links?.[0]?.href);
      if (fbItem) {
        const meta = fbItem.data[0];
        return {
          title: `${cleanQuery} — ${String(meta.title || "NASA Asteroid Observation")}`,
          nasaId: String(meta.nasa_id || "NASA-NEO"),
          dateCreated: meta.date_created ? String(meta.date_created).slice(0, 10) : "Archive",
          description: String(meta.description || "NASA Near-Earth Object orbital imagery.").replace(/<[^>]+>/g, ""),
          imageUrl: String(fbItem.links[0].href),
          center: meta.center ? String(meta.center) : undefined,
        };
      }
    }
  }

  return null;
}
