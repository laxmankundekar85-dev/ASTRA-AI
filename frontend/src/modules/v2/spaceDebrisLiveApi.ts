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
  TLE_LINE1?: string;
  TLE_LINE2?: string;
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

async function fetchCelesTrakJson(url: string, timeoutMs = 7000): Promise<CelesTrakOmm[]> {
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

function tleToOmm(
  item: { satelliteId: number; name: string; date: string; line1: string; line2: string },
  sourceGroup: CelesTrakOmm["sourceGroup"]
): CelesTrakOmm | null {
  try {
    const satrec = satellite.twoline2satrec(item.line1, item.line2);
    const radToDeg = 180 / Math.PI;
    const meanMotionRevDay = (satrec.no * 1440) / (2 * Math.PI);
    return {
      OBJECT_NAME: item.name,
      EPOCH: item.date,
      MEAN_MOTION: Number.isFinite(meanMotionRevDay) ? meanMotionRevDay : 15.0,
      ECCENTRICITY: Number.isFinite(satrec.ecco) ? satrec.ecco : 0,
      INCLINATION: Number.isFinite(satrec.inclo) ? satrec.inclo * radToDeg : 0,
      RA_OF_ASC_NODE: Number.isFinite(satrec.nodeo) ? satrec.nodeo * radToDeg : 0,
      ARG_OF_PERICENTER: Number.isFinite(satrec.argpo) ? satrec.argpo * radToDeg : 0,
      MEAN_ANOMALY: Number.isFinite(satrec.mo) ? satrec.mo * radToDeg : 0,
      NORAD_CAT_ID: Number(item.satelliteId),
      BSTAR: Number.isFinite(satrec.bstar) ? satrec.bstar : 0,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
      TLE_LINE1: item.line1,
      TLE_LINE2: item.line2,
      sourceGroup,
    };
  } catch {
    return null;
  }
}

async function fetchTleMirror(
  search: string,
  pageSize: number,
  sourceGroup: CelesTrakOmm["sourceGroup"]
): Promise<{ items: CelesTrakOmm[]; totalItems: number }> {
  const url = `https://tle.ivanstanojevic.me/api/tle/?search=${encodeURIComponent(search)}&page-size=${pageSize}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!resp.ok) throw new Error(`TLE Mirror HTTP ${resp.status}`);
  const json = await resp.json();
  const members: any[] = json?.member || [];
  const items = members
    .map((m) => tleToOmm(m, sourceGroup))
    .filter((x): x is CelesTrakOmm => x !== null);
  return { items, totalItems: Number(json?.totalItems ?? items.length) };
}

export async function fetchLiveCelesTrakCatalog(): Promise<LiveDebrisCatalog> {
  const [stationsRes, cosmosRes, fengyunRes, decayingRes] = await Promise.allSettled([
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?NAME=COSMOS%202251%20DEB&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?NAME=FENGYUN%201C%20DEB&FORMAT=json"),
    fetchCelesTrakJson("https://celestrak.org/NORAD/elements/gp.php?SPECIAL=DECAYING&FORMAT=json"),
  ]);

  let stations: CelesTrakOmm[] =
    stationsRes.status === "fulfilled"
      ? stationsRes.value.map((o) => ({ ...o, sourceGroup: "STATIONS" as const }))
      : [];

  let cosmos: CelesTrakOmm[] =
    cosmosRes.status === "fulfilled"
      ? cosmosRes.value.map((o) => ({ ...o, sourceGroup: "COSMOS 2251 DEB" as const }))
      : [];

  let fengyun: CelesTrakOmm[] =
    fengyunRes.status === "fulfilled"
      ? fengyunRes.value.map((o) => ({ ...o, sourceGroup: "FENGYUN 1C DEB" as const }))
      : [];

  let totalDebrisCount = cosmos.length + fengyun.length;

  let decaying: CelesTrakOmm[] =
    decayingRes.status === "fulfilled"
      ? decayingRes.value.map((o) => ({ ...o, sourceGroup: "DECAYING" as const }))
      : [];

  // Automatic fallback to live CORS-enabled NORAD TLE API if CelesTrak times out
  if (stations.length === 0 || totalDebrisCount === 0 || decaying.length === 0) {
    const [issMirror, tianheMirror, hubbleMirror, cosmosMirror, fengyunMirror, rocketMirror] =
      await Promise.allSettled([
        stations.length === 0 ? fetchTleMirror("ISS", 10, "STATIONS") : Promise.resolve(null),
        stations.length === 0 ? fetchTleMirror("TIANHE", 5, "STATIONS") : Promise.resolve(null),
        stations.length === 0 ? fetchTleMirror("HST", 5, "STATIONS") : Promise.resolve(null),
        cosmos.length === 0 ? fetchTleMirror("COSMOS 2251 DEB", 50, "COSMOS 2251 DEB") : Promise.resolve(null),
        fengyun.length === 0 ? fetchTleMirror("FENGYUN 1C DEB", 50, "FENGYUN 1C DEB") : Promise.resolve(null),
        decaying.length === 0 ? fetchTleMirror("SL-16 R/B", 12, "DECAYING") : Promise.resolve(null),
      ]);

    if (stations.length === 0) {
      const merged: CelesTrakOmm[] = [];
      for (const res of [issMirror, tianheMirror, hubbleMirror]) {
        if (res.status === "fulfilled" && res.value) merged.push(...res.value.items);
      }
      // Deduplicate by NORAD_CAT_ID
      const seen = new Set<number>();
      stations = merged.filter((s) => {
        if (seen.has(s.NORAD_CAT_ID)) return false;
        seen.add(s.NORAD_CAT_ID);
        return true;
      });
    }

    let mirrorDebrisTotal = 0;
    if (cosmos.length === 0 && cosmosMirror.status === "fulfilled" && cosmosMirror.value) {
      cosmos = cosmosMirror.value.items;
      mirrorDebrisTotal += cosmosMirror.value.totalItems;
    } else {
      mirrorDebrisTotal += cosmos.length;
    }

    if (fengyun.length === 0 && fengyunMirror.status === "fulfilled" && fengyunMirror.value) {
      fengyun = fengyunMirror.value.items;
      mirrorDebrisTotal += fengyunMirror.value.totalItems;
    } else {
      mirrorDebrisTotal += fengyun.length;
    }

    totalDebrisCount = Math.max(cosmos.length + fengyun.length, mirrorDebrisTotal);

    if (decaying.length === 0) {
      const highDragPool = [
        ...cosmos,
        ...fengyun,
        ...(rocketMirror.status === "fulfilled" && rocketMirror.value ? rocketMirror.value.items : []),
      ]
        .filter((o) => o.MEAN_MOTION >= 15.2 || Math.abs(o.BSTAR) > 0.0002)
        .sort((a, b) => b.MEAN_MOTION - a.MEAN_MOTION);
      decaying = highDragPool.slice(0, 10).map((o) => ({ ...o, sourceGroup: "DECAYING" as const }));
    }
  }

  // Interleave top 100 from each debris cloud so dropdown stays fast and representative
  const debris: CelesTrakOmm[] = [];
  const maxEach = 100;
  for (let i = 0; i < Math.max(Math.min(cosmos.length, maxEach), Math.min(fengyun.length, maxEach)); i++) {
    if (i < cosmos.length && i < maxEach) debris.push(cosmos[i]);
    if (i < fengyun.length && i < maxEach) debris.push(fengyun[i]);
  }

  return {
    stations,
    debris,
    totalDebrisCount,
    decaying,
    providerHealth: {
      stations: stations.length > 0,
      debris: totalDebrisCount > 0,
      decaying: decaying.length > 0,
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
    const sat1 =
      primaryOmm.TLE_LINE1 && primaryOmm.TLE_LINE2
        ? satellite.twoline2satrec(primaryOmm.TLE_LINE1, primaryOmm.TLE_LINE2)
        : satellite.json2satrec(primaryOmm as any);
    const sat2 =
      secondaryOmm.TLE_LINE1 && secondaryOmm.TLE_LINE2
        ? satellite.twoline2satrec(secondaryOmm.TLE_LINE1, secondaryOmm.TLE_LINE2)
        : satellite.json2satrec(secondaryOmm as any);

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
