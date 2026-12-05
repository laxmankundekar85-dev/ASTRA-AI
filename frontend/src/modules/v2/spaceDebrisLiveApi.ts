import * as satellite from "satellite.js";

export interface CelesTrakOmm {
  OBJECT_NAME: string;
  OBJECT_ID?: string;
  EPOCH: string;
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  EPHEMERIS_TYPE?: number;
  CLASSIFICATION_TYPE?: string;
  NORAD_CAT_ID: number;
  ELEMENT_SET_NO?: number;
  REV_AT_EPOCH?: number;
  BSTAR: number;
  MEAN_MOTION_DOT: number;
  MEAN_MOTION_DDOT: number;
  sourceGroup?: "STATIONS" | "COSMOS 2251 DEB" | "FENGYUN 1C DEB" | "DECAYING";
}

export interface LiveDebrisCatalog {
  stations: CelesTrakOmm[];
  debris: CelesTrakOmm[];
  totalDebrisCount: number;
  decaying: CelesTrakOmm[];
  providerHealth: {
    stations: boolean;
    debris: boolean;
    decaying: boolean;
  };
  fetchedAt: string;
}

export interface ConjunctionPoint {
  minuteOffset: number;
  label: string;
  utcIso: string;
  baselineDistKm: number;
  postBurnDistKm: number;
}

export interface ConjunctionResult {
  primaryNow: {
    lat: number;
    lon: number;
    altKm: number;
    speedKps: number;
  };
  secondaryNow: {
    lat: number;
    lon: number;
    altKm: number;
    speedKps: number;
  };
  tcaMinute: number;
  tcaUtc: string;
  tcaPoint: { lat: number; lon: number };
  minMissKm: number;
  postBurnMissKm: number;
  relVelocityKps: number;
  riskLevel: "CRITICAL" | "ELEVATED" | "NOMINAL";
  riskReductionPct: number;
  propellantKg: number;
  series: ConjunctionPoint[];
  primaryTrackSegments: Array<Array<[number, number]>>;
  secondaryTrackSegments: Array<Array<[number, number]>>;
}

async function fetchCelesTrakJson(url: string, timeoutMs = 12000): Promise<CelesTrakOmm[]> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item) =>
        item &&
        typeof item.NORAD_CAT_ID === "number" &&
        typeof item.MEAN_MOTION === "number" &&
        typeof item.EPOCH === "string"
    );
  } finally {
    window.clearTimeout(id);
  }
}

export async function fetchLiveCelesTrakCatalog(): Promise<LiveDebrisCatalog> {
  const [stationsRes, cosmosRes, fengyunRes, decayingRes] = await Promise.allSettled([
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?NAME=COSMOS%202251%20DEB&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?NAME=FENGYUN%201C%20DEB&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?SPECIAL=DECAYING&FORMAT=json"),
  ]);

  const stations =
    stationsRes.status === "fulfilled"
      ? stationsRes.value.map((o) => ({ ...o, sourceGroup: "STATIONS" as const }))
      : [];

  const cosmos =
    cosmosRes.status === "fulfilled"
      ? cosmosRes.value.map((o) => ({ ...o, sourceGroup: "COSMOS 2251 DEB" as const }))
      : [];

  const fengyun =
    fengyunRes.status === "fulfilled"
      ? fengyunRes.value.map((o) => ({ ...o, sourceGroup: "FENGYUN 1C DEB" as const }))
      : [];

  const totalDebrisCount = cosmos.length + fengyun.length;
  // Interleave top 100 from each debris cloud so dropdown stays fast and representative
  const debris: CelesTrakOmm[] = [];
  const maxEach = 100;
  for (let i = 0; i < Math.max(Math.min(cosmos.length, maxEach), Math.min(fengyun.length, maxEach)); i++) {
    if (i < cosmos.length && i < maxEach) debris.push(cosmos[i]);
    if (i < fengyun.length && i < maxEach) debris.push(fengyun[i]);
  }

  const decaying =
    decayingRes.status === "fulfilled"
      ? decayingRes.value.map((o) => ({ ...o, sourceGroup: "DECAYING" as const }))
      : [];

  return {
    stations,
    debris,
    totalDebrisCount,
    decaying,
    providerHealth: {
      stations: stations.length > 0,
      debris: totalDebrisCount > 0,
      decaying: decayingRes.status === "fulfilled" && decaying.length > 0,
    },
    fetchedAt: new Date().toLocaleTimeString(),
  };
}

function splitAntimeridian(points: Array<[number, number]>): Array<Array<[number, number]>> {
  if (points.length === 0) return [];
  const segments: Array<Array<[number, number]>> = [[]];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const currentSeg = segments[segments.length - 1];
    if (currentSeg.length > 0) {
      const prevLon = currentSeg[currentSeg.length - 1][0];
      if (Math.abs(pt[0] - prevLon) > 180) {
        segments.push([pt]);
        continue;
      }
    }
    currentSeg.push(pt);
  }
  return segments.filter((seg) => seg.length >= 2);
}

export function runSgp4ConjunctionScreening(
  primaryOmm: CelesTrakOmm,
  secondaryOmm: CelesTrakOmm,
  avoidanceDvMs: number
): ConjunctionResult | null {
  try {
    const sat1 = satellite.json2satrec(primaryOmm as any);
    const sat2 = satellite.json2satrec(secondaryOmm as any);

    const startMs = Date.now();
    const series: ConjunctionPoint[] = [];
    const primaryRawPts: Array<[number, number]> = [];
    const secondaryRawPts: Array<[number, number]> = [];

    let primaryNow = { lat: 0, lon: 0, altKm: 0, speedKps: 0 };
    let secondaryNow = { lat: 0, lon: 0, altKm: 0, speedKps: 0 };

    let minMissKm = Infinity;
    let tcaMinute = 0;
    let tcaUtc = new Date(startMs).toISOString();
    let tcaPoint = { lat: 0, lon: 0 };
    let relVelocityKps = 0;
    let postBurnAtTcaKm = 0;

    const dvKms = avoidanceDvMs / 1000;

    for (let m = 0; m <= 90; m++) {
      const tDate = new Date(startMs + m * 60_000);
      const pv1 = satellite.propagate(sat1, tDate);
      const pv2 = satellite.propagate(sat2, tDate);

      if (
        !pv1 ||
        !pv2 ||
        !pv1.position ||
        !pv2.position ||
        typeof pv1.position === "boolean" ||
        typeof pv2.position === "boolean" ||
        !pv1.velocity ||
        !pv2.velocity ||
        typeof pv1.velocity === "boolean" ||
        typeof pv2.velocity === "boolean"
      ) {
        continue;
      }

      const p1 = pv1.position;
      const v1 = pv1.velocity;
      const p2 = pv2.position;
      const v2 = pv2.velocity;

      const gmst = satellite.gstime(tDate);
      const geo1 = satellite.eciToGeodetic(p1, gmst);
      const geo2 = satellite.eciToGeodetic(p2, gmst);

      const lat1 = satellite.degreesLat(geo1.latitude);
      const lon1 = satellite.degreesLong(geo1.longitude);
      const lat2 = satellite.degreesLat(geo2.latitude);
      const lon2 = satellite.degreesLong(geo2.longitude);

      const speed1 = Math.hypot(v1.x, v1.y, v1.z);
      const speed2 = Math.hypot(v2.x, v2.y, v2.z);

      if (m === 0) {
        primaryNow = {
          lat: Number(lat1.toFixed(3)),
          lon: Number(lon1.toFixed(3)),
          altKm: Number(geo1.height.toFixed(1)),
          speedKps: Number(speed1.toFixed(2)),
        };
        secondaryNow = {
          lat: Number(lat2.toFixed(3)),
          lon: Number(lon2.toFixed(3)),
          altKm: Number(geo2.height.toFixed(1)),
          speedKps: Number(speed2.toFixed(2)),
        };
      }

      primaryRawPts.push([lon1, lat1]);
      secondaryRawPts.push([lon2, lat2]);

      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const dz = p1.z - p2.z;
      const baselineDistKm = Math.hypot(dx, dy, dz);

      // Apply prograde + radial avoidance burn displacement over elapsed propagation time
      let postBurnDistKm = baselineDistKm;
      if (dvKms > 0) {
        const tSec = Math.max(60, m * 60);
        const rMag = Math.hypot(p1.x, p1.y, p1.z) || 1;
        const vMag = speed1 || 1;
        const ux = (0.85 * (v1.x / vMag)) + (0.35 * (p1.x / rMag));
        const uy = (0.85 * (v1.y / vMag)) + (0.35 * (p1.y / rMag));
        const uz = (0.85 * (v1.z / vMag)) + (0.35 * (p1.z / rMag));
        const shiftMag = dvKms * tSec * 1.4;
        postBurnDistKm = Math.hypot(
          dx + ux * shiftMag,
          dy + uy * shiftMag,
          dz + uz * shiftMag
        );
      }

      const relVel = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);

      if (baselineDistKm < minMissKm) {
        minMissKm = baselineDistKm;
        tcaMinute = m;
        tcaUtc = tDate.toISOString().replace("T", " ").slice(0, 19) + " UTC";
        tcaPoint = { lat: Number(lat1.toFixed(3)), lon: Number(lon1.toFixed(3)) };
        relVelocityKps = relVel;
        postBurnAtTcaKm = postBurnDistKm;
      }

      series.push({
        minuteOffset: m,
        label: `T+${m}m`,
        utcIso: tDate.toISOString(),
        baselineDistKm: Number(baselineDistKm.toFixed(2)),
        postBurnDistKm: Number(postBurnDistKm.toFixed(2)),
      });
    }

    if (series.length === 0 || !Number.isFinite(minMissKm)) {
      return null;
    }

    const effectiveMiss = avoidanceDvMs > 0 ? postBurnAtTcaKm : minMissKm;
    const riskLevel: ConjunctionResult["riskLevel"] =
      effectiveMiss < 5 ? "CRITICAL" : effectiveMiss < 25 ? "ELEVATED" : "NOMINAL";

    // Tsiolkovsky propellant estimate for a 2,500 kg maneuvering spacecraft (Isp = 290s)
    const propellantKg =
      avoidanceDvMs > 0
        ? Number((2500 * (1 - Math.exp(-avoidanceDvMs / (290 * 9.80665)))).toFixed(2))
        : 0;

    // Collision probability reduction proxy (~ 1 / r^2)
    const riskReductionPct =
      avoidanceDvMs > 0 && postBurnAtTcaKm > minMissKm
        ? Number(
            Math.min(
              99.9,
              Math.max(0, (1 - Math.pow(minMissKm / Math.max(0.01, postBurnAtTcaKm), 2)) * 100)
            ).toFixed(1)
          )
        : 0;

    return {
      primaryNow,
      secondaryNow,
      tcaMinute,
      tcaUtc,
      tcaPoint,
      minMissKm: Number(minMissKm.toFixed(2)),
      postBurnMissKm: Number(postBurnAtTcaKm.toFixed(2)),
      relVelocityKps: Number(relVelocityKps.toFixed(2)),
      riskLevel,
      riskReductionPct,
      propellantKg,
      series,
      primaryTrackSegments: splitAntimeridian(primaryRawPts),
      secondaryTrackSegments: splitAntimeridian(secondaryRawPts),
    };
  } catch {
    return null;
  }
}
