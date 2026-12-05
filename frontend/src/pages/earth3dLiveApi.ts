export interface PointLiveTelemetry {
  placeName: string;
  tempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  cloudCoverPct: number;
  ghiWm2: number;
  usAqi: number | null;
  pm25: number | null;
  aod: number | null;
  fetchedAt: string;
}

export interface Cmip6ProjectionResult {
  targetYear: number;
  tempDeltaC: number;
  precipShiftPct: number;
  soilMoistureShiftPct: number;
  baselineTempC: number;
  projectedTempC: number;
  fetchedAt: string;
}

export async function searchEarthNominatim(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
  if (!query.trim()) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query.trim())}&limit=4`;
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`Nominatim HTTP ${resp.status}`);
  const rows = await resp.json();
  return (rows || []).map((r: any) => ({
    display_name: String(r.display_name || ""),
    lat: Number(r.lat),
    lon: Number(r.lon),
  }));
}

export async function reverseGeocodeEarth(lat: number, lon: number): Promise<string> {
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

export async function fetchPointLiveTelemetry(lat: number, lon: number): Promise<PointLiveTelemetry> {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover,shortwave_radiation&timezone=auto`;
  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=us_aqi,pm2_5,aerosol_optical_depth&timezone=auto`;

  const [placeRes, wRes, aqRes] = await Promise.allSettled([
    reverseGeocodeEarth(lat, lon),
    fetch(weatherUrl, { signal: AbortSignal.timeout(11000) }),
    fetch(aqUrl, { signal: AbortSignal.timeout(11000) }),
  ]);

  if (wRes.status !== "fulfilled" || !wRes.value.ok) {
    throw new Error("Open-Meteo Weather unavailable");
  }
  const wJson = await wRes.value.json();
  const wc = wJson?.current || {};

  let usAqi: number | null = null;
  let pm25: number | null = null;
  let aod: number | null = null;
  if (aqRes.status === "fulfilled" && aqRes.value.ok) {
    const aqJson = await aqRes.value.json();
    const ac = aqJson?.current || {};
    if (typeof ac.us_aqi === "number") usAqi = Math.round(ac.us_aqi);
    if (typeof ac.pm2_5 === "number") pm25 = Number(ac.pm2_5.toFixed(1));
    if (typeof ac.aerosol_optical_depth === "number") aod = Number(ac.aerosol_optical_depth.toFixed(2));
  }

  const placeName =
    placeRes.status === "fulfilled"
      ? placeRes.value
      : `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`;

  return {
    placeName,
    tempC: Number((wc.temperature_2m ?? 0).toFixed(1)),
    humidityPct: Math.round(wc.relative_humidity_2m ?? 0),
    windSpeedKmh: Number((wc.wind_speed_10m ?? 0).toFixed(1)),
    cloudCoverPct: Math.round(wc.cloud_cover ?? 0),
    ghiWm2: Math.round(wc.shortwave_radiation ?? 0),
    usAqi,
    pm25,
    aod,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchCmip6ClimateProjection(
  lat: number,
  lon: number,
  targetYear: number
): Promise<Cmip6ProjectionResult> {
  const clampedYear = Math.min(2050, Math.max(2026, targetYear));
  const url =
    `https://climate-api.open-meteo.com/v1/climate?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&start_date=2025-01-01&end_date=${clampedYear}-12-31&models=EC_Earth3P_HR` +
    `&daily=temperature_2m_mean,precipitation_sum,soil_moisture_0_to_10cm_mean`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) throw new Error(`CMIP6 Climate API HTTP ${resp.status}`);
  const data = await resp.json();
  const d = data?.daily || {};
  const times: string[] = d.time || [];

  // Auto-detect exact model key suffix if Open-Meteo appends _EC_Earth3P_HR
  const findArr = (prefix: string): number[] => {
    if (Array.isArray(d[prefix])) return d[prefix];
    const matchKey = Object.keys(d).find((k) => k.startsWith(prefix));
    return matchKey && Array.isArray(d[matchKey]) ? d[matchKey] : [];
  };

  const temps = findArr("temperature_2m_mean");
  const precips = findArr("precipitation_sum");
  const soils = findArr("soil_moisture_0_to_10cm_mean");

  const baseT: number[] = [];
  const projT: number[] = [];
  const baseP: number[] = [];
  const projP: number[] = [];
  const baseS: number[] = [];
  const projS: number[] = [];

  const targetPrefix = `${clampedYear}-`;
  for (let i = 0; i < times.length; i++) {
    const dt = times[i];
    const tVal = temps[i];
    const pVal = precips[i];
    const sVal = soils[i];

    if (dt.startsWith("2025-")) {
      if (typeof tVal === "number") baseT.push(tVal);
      if (typeof pVal === "number") baseP.push(pVal);
      if (typeof sVal === "number") baseS.push(sVal);
    } else if (dt.startsWith(targetPrefix)) {
      if (typeof tVal === "number") projT.push(tVal);
      if (typeof pVal === "number") projP.push(pVal);
      if (typeof sVal === "number") projS.push(sVal);
    }
  }

  if (baseT.length === 0 || projT.length === 0) {
    throw new Error("Insufficient CMIP6 daily series");
  }

  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

  const baselineTempC = Number(avg(baseT).toFixed(2));
  const projectedTempC = Number(avg(projT).toFixed(2));
  const tempDeltaC = Number((projectedTempC - baselineTempC).toFixed(2));

  const basePrecipSum = sum(baseP);
  const projPrecipSum = sum(projP);
  const precipShiftPct =
    basePrecipSum > 0
      ? Number((((projPrecipSum - basePrecipSum) / basePrecipSum) * 100).toFixed(1))
      : 0;

  const baseSoilAvg = baseS.length ? avg(baseS) : 0;
  const projSoilAvg = projS.length ? avg(projS) : 0;
  const soilMoistureShiftPct =
    baseSoilAvg > 0
      ? Number((((projSoilAvg - baseSoilAvg) / baseSoilAvg) * 100).toFixed(1))
      : 0;

  return {
    targetYear: clampedYear,
    tempDeltaC,
    precipShiftPct,
    soilMoistureShiftPct,
    baselineTempC,
    projectedTempC,
    fetchedAt: new Date().toISOString(),
  };
}
