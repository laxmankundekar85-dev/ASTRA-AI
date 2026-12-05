export interface OverviewHazardItem {
  id: string;
  source: "NASA_EONET" | "USGS";
  title: string;
  category: string;
  lat: number;
  lon: number;
  severe: boolean;
  magnitude?: number;
  timestamp: string;
}

export interface OverviewHazardsResult {
  eonetOk: boolean;
  usgsOk: boolean;
  totalCount: number;
  severeCount: number;
  items: OverviewHazardItem[];
  topHazard: OverviewHazardItem | null;
}

export interface OverviewAtmoResult {
  usAqi: number;
  pm25: number;
  aod: number;
  fetchedAt: string;
}

export interface OverviewSolarOceanResult {
  ghiWm2: number;
  cloudCoverPct: number;
  sstC: number | null;
  fetchedAt: string;
}

export interface OverviewSpaceWeatherResult {
  kpIndex: number;
  status: "Quiet" | "Unsettled" | "Geomagnetic Storm";
  observedAt: string;
}

export interface OverviewIssResult {
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmh: number;
  fetchedAt: string;
}

export async function fetchLiveOverviewHazards(): Promise<OverviewHazardsResult> {
  const [eonetRes, usgsRes] = await Promise.allSettled([
    fetch("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50", {
      signal: AbortSignal.timeout(12000),
    }),
    fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson", {
      signal: AbortSignal.timeout(12000),
    }),
  ]);

  let eonetOk = false;
  let usgsOk = false;
  const items: OverviewHazardItem[] = [];

  if (eonetRes.status === "fulfilled" && eonetRes.value.ok) {
    eonetOk = true;
    const json = await eonetRes.value.json();
    for (const ev of json?.events || []) {
      const geom = ev?.geometry?.[ev.geometry.length - 1];
      const coords = geom?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const cat = String(ev?.categories?.[0]?.title || "Hazard");
      const severe = cat.toLowerCase().includes("storm") || cat.toLowerCase().includes("volcano");
      items.push({
        id: `eonet-${ev.id}`,
        source: "NASA_EONET",
        title: String(ev.title || "EONET Event"),
        category: cat,
        lat,
        lon,
        severe,
        timestamp: String(geom?.date || new Date().toISOString()),
      });
    }
  }

  if (usgsRes.status === "fulfilled" && usgsRes.value.ok) {
    usgsOk = true;
    const json = await usgsRes.value.json();
    for (const f of json?.features || []) {
      const coords = f?.geometry?.coordinates || [];
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const mag = Number((f?.properties?.mag ?? 4.5).toFixed(1));
      items.push({
        id: `usgs-${f.id}`,
        source: "USGS",
        title: String(f?.properties?.title || `M${mag} Earthquake`),
        category: `Earthquake M${mag}`,
        lat,
        lon,
        severe: mag >= 5.0,
        magnitude: mag,
        timestamp: new Date(f?.properties?.time || Date.now()).toISOString(),
      });
    }
  }

  if (!eonetOk && !usgsOk) {
    throw new Error("Both NASA EONET and USGS feeds unavailable");
  }

  const severeCount = items.filter((i) => i.severe).length;
  const sorted = [...items].sort((a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0));

  return {
    eonetOk,
    usgsOk,
    totalCount: items.length,
    severeCount,
    items,
    topHazard: sorted[0] || items[0] || null,
  };
}

export async function fetchLiveOverviewAtmo(lat: number, lon: number): Promise<OverviewAtmoResult> {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=us_aqi,pm2_5,aerosol_optical_depth&timezone=auto`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(11000) });
  if (!resp.ok) throw new Error(`Open-Meteo AQ HTTP ${resp.status}`);
  const data = await resp.json();
  const c = data?.current || {};
  return {
    usAqi: Math.round(c.us_aqi ?? 0),
    pm25: Number((c.pm2_5 ?? 0).toFixed(1)),
    aod: Number((c.aerosol_optical_depth ?? 0).toFixed(2)),
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchLiveOverviewSolarOcean(lat: number, lon: number): Promise<OverviewSolarOceanResult> {
  const solarUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=shortwave_radiation,cloud_cover&timezone=auto`;
  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=sea_surface_temperature&cell_selection=sea&timezone=auto`;

  const [solarResp, marineResp] = await Promise.all([
    fetch(solarUrl, { signal: AbortSignal.timeout(11000) }),
    fetch(marineUrl, { signal: AbortSignal.timeout(11000) }).catch(() => null),
  ]);

  if (!solarResp.ok) throw new Error(`Open-Meteo Solar HTTP ${solarResp.status}`);
  const solarJson = await solarResp.json();
  const sc = solarJson?.current || {};

  let sstC: number | null = null;
  if (marineResp && marineResp.ok) {
    const mJson = await marineResp.json();
    const rawSst = mJson?.current?.sea_surface_temperature;
    if (typeof rawSst === "number" && Number.isFinite(rawSst)) {
      sstC = Number(rawSst.toFixed(1));
    }
  }

  return {
    ghiWm2: Math.round(sc.shortwave_radiation ?? 0),
    cloudCoverPct: Math.round(sc.cloud_cover ?? 0),
    sstC,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchLiveSpaceWeatherKp(): Promise<OverviewSpaceWeatherResult> {
  const resp = await fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json", {
    signal: AbortSignal.timeout(11000),
  });
  if (!resp.ok) throw new Error(`NOAA SWPC HTTP ${resp.status}`);
  const rows: any[] = await resp.json();
  if (!Array.isArray(rows) || rows.length < 2) throw new Error("Empty NOAA Kp table");
  const latest = rows[rows.length - 1];
  const kpIndex = Number(Number(latest[1] ?? 0).toFixed(1));
  const status: OverviewSpaceWeatherResult["status"] =
    kpIndex >= 5 ? "Geomagnetic Storm" : kpIndex >= 4 ? "Unsettled" : "Quiet";

  return {
    kpIndex,
    status,
    observedAt: String(latest[0] || new Date().toISOString()),
  };
}

export async function fetchLiveIssPosition(): Promise<OverviewIssResult> {
  const resp = await fetch("https://api.wheretheiss.at/v1/satellites/25544", {
    signal: AbortSignal.timeout(9000),
  });
  if (!resp.ok) throw new Error(`ISS API HTTP ${resp.status}`);
  const data = await resp.json();
  return {
    lat: Number(data.latitude),
    lon: Number(data.longitude),
    altitudeKm: Number((data.altitude ?? 418).toFixed(1)),
    velocityKmh: Number((data.velocity ?? 27600).toFixed(0)),
    fetchedAt: new Date().toISOString(),
  };
}
