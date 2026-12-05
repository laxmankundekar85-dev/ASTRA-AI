export interface KpPoint {
  time: string;
  fullTime: string;
  kp: number;
}

export interface SolarWindChartPoint {
  time: string;
  speed: number | null;
  bz: number | null;
}

export interface NoaaScaleEntry {
  scale: number;
  text: string;
}

export interface NoaaScales {
  r: NoaaScaleEntry;
  s: NoaaScaleEntry;
  g: NoaaScaleEntry;
}

export interface SwpcAlertItem {
  id: string;
  issueTime: string;
  productId: string;
  summary: string;
}

export interface LiveSpaceWeatherData {
  kpSeries: KpPoint[];
  latestKp: number | null;
  kpCategory: string;
  auroraLatDeg: number | null;
  solarWindSpeed: number | null;
  solarWindDensity: number | null;
  solarWindTemp: number | null;
  imfBz: number | null;
  imfBt: number | null;
  windChartSeries: SolarWindChartPoint[];
  scales: NoaaScales | null;
  flareClass: string | null;
  flareFlux: number | null;
  flareLetter: string | null;
  leoRiskLevel: "NOMINAL" | "ELEVATED DRAG" | "SEVERE GNSS/HF DISRUPTION" | null;
  alerts: SwpcAlertItem[];
  providerHealth: {
    kpAndScales: boolean;
    solarWindAndImf: boolean;
    goesXray: boolean;
    alertsFeed: boolean;
  };
  fetchedAt: string;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 9000): Promise<any> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    window.clearTimeout(id);
  }
}

export function classifyKp(kp: number): string {
  if (kp >= 9) return "G5 Extreme";
  if (kp >= 8) return "G4 Severe";
  if (kp >= 7) return "G3 Strong";
  if (kp >= 6) return "G2 Moderate";
  if (kp >= 5) return "G1 Minor";
  if (kp >= 4) return "Active";
  return "G0 Quiet";
}

export function formatFlareClass(flux: number): { label: string; letter: string; value: number } {
  if (flux < 1e-7) {
    const v = flux / 1e-8;
    return { label: `A${v.toFixed(1)}`, letter: "A", value: v };
  }
  if (flux < 1e-6) {
    const v = flux / 1e-7;
    return { label: `B${v.toFixed(1)}`, letter: "B", value: v };
  }
  if (flux < 1e-5) {
    const v = flux / 1e-6;
    return { label: `C${v.toFixed(1)}`, letter: "C", value: v };
  }
  if (flux < 1e-4) {
    const v = flux / 1e-5;
    return { label: `M${v.toFixed(1)}`, letter: "M", value: v };
  }
  const v = flux / 1e-4;
  return { label: `X${v.toFixed(1)}`, letter: "X", value: v };
}

function parseKpSeries(raw: any): KpPoint[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const rows = Array.isArray(raw[0]) ? raw.slice(1) : raw;
  const parsed: KpPoint[] = [];
  for (const row of rows) {
    const timeTag = Array.isArray(row) ? String(row[0] || "") : String(row?.time_tag || "");
    const kpVal = Number(Array.isArray(row) ? row[1] : row?.Kp ?? row?.kp_index);
    if (!timeTag || Number.isNaN(kpVal)) continue;
    const shortTime = timeTag.length >= 16 ? `${timeTag.slice(5, 10)} ${timeTag.slice(11, 16)}` : timeTag;
    parsed.push({
      time: shortTime,
      fullTime: timeTag,
      kp: Number(kpVal.toFixed(2)),
    });
  }
  return parsed.slice(-16); // Last 48 hours (3h intervals)
}

function safeFloat(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = parseFloat(String(val));
  return Number.isNaN(n) || !Number.isFinite(n) ? null : n;
}

function parsePlasma(raw: any): Array<{ timeTag: string; density: number; speed: number; temp: number }> {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  // Supports both new RTSW object arrays (rtsw_wind_1m.json) and legacy 2D arrays
  const isObjectArray = !Array.isArray(raw[0]) && typeof raw[0] === "object";
  const rows = isObjectArray ? raw : raw.slice(1);
  const out: Array<{ timeTag: string; density: number; speed: number; temp: number }> = [];

  for (const r of rows) {
    if (isObjectArray) {
      if (r?.active === false) continue;
      const timeTag = String(r?.time_tag || "");
      const speed = safeFloat(r?.proton_speed);
      const density = safeFloat(r?.proton_density);
      const temp = safeFloat(r?.proton_temperature);
      if (!timeTag || speed === null || speed <= 0 || density === null) continue;
      out.push({ timeTag, density, speed, temp: temp ?? 0 });
    } else {
      const timeTag = String(r?.[0] || "");
      const density = safeFloat(r?.[1]);
      const speed = safeFloat(r?.[2]);
      const temp = safeFloat(r?.[3]);
      if (!timeTag || speed === null || speed <= 0 || density === null) continue;
      out.push({ timeTag, density, speed, temp: temp ?? 0 });
    }
  }

  out.sort((a, b) => a.timeTag.localeCompare(b.timeTag));
  return out;
}

function parseMag(raw: any): Array<{ timeTag: string; bz: number; bt: number }> {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  // Supports both new RTSW object arrays (rtsw_mag_1m.json) and legacy 2D arrays
  const isObjectArray = !Array.isArray(raw[0]) && typeof raw[0] === "object";
  const rows = isObjectArray ? raw : raw.slice(1);
  const out: Array<{ timeTag: string; bz: number; bt: number }> = [];

  for (const r of rows) {
    if (isObjectArray) {
      if (r?.active === false) continue;
      const timeTag = String(r?.time_tag || "");
      const bz = safeFloat(r?.bz_gsm);
      const bt = safeFloat(r?.bt);
      if (!timeTag || bz === null || bt === null) continue;
      out.push({ timeTag, bz, bt });
    } else {
      const timeTag = String(r?.[0] || "");
      const bz = safeFloat(r?.[3]);
      const bt = safeFloat(r?.[6]);
      if (!timeTag || bz === null || bt === null) continue;
      out.push({ timeTag, bz, bt });
    }
  }

  out.sort((a, b) => a.timeTag.localeCompare(b.timeTag));
  return out;
}

function buildWindChartSeries(
  plasma: Array<{ timeTag: string; speed: number }>,
  mag: Array<{ timeTag: string; bz: number }>
): SolarWindChartPoint[] {
  const magByMinute = new Map<string, number>();
  for (const m of mag) {
    magByMinute.set(m.timeTag.slice(0, 16), m.bz);
  }
  const step = Math.max(10, Math.floor(plasma.length / 48));
  const series: SolarWindChartPoint[] = [];
  for (let i = 0; i < plasma.length; i += step) {
    const p = plasma[i];
    const key = p.timeTag.slice(0, 16);
    const bz = magByMinute.get(key) ?? null;
    series.push({
      time: p.timeTag.slice(11, 16),
      speed: Math.round(p.speed),
      bz: bz != null ? Number(bz.toFixed(1)) : null,
    });
  }
  return series;
}

function parseScales(raw: any): NoaaScales | null {
  const cur = raw?.["0"];
  if (!cur) return null;
  return {
    r: { scale: Number(cur?.R?.Scale ?? 0), text: String(cur?.R?.Text || "none") },
    s: { scale: Number(cur?.S?.Scale ?? 0), text: String(cur?.S?.Text || "none") },
    g: { scale: Number(cur?.G?.Scale ?? 0), text: String(cur?.G?.Text || "none") },
  };
}

function parseAlerts(raw: any): SwpcAlertItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 5).map((item: any, idx: number) => {
    const msg = String(item?.message || "");
    const lines = msg
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 0 &&
          !l.startsWith("Space Weather Message Code:") &&
          !l.startsWith("Serial Number:") &&
          !l.startsWith("Issue Time:")
      );
    return {
      id: `${item?.product_id || "SWPC"}-${idx}`,
      issueTime: String(item?.issue_datetime || "").slice(0, 19).replace("T", " "),
      productId: String(item?.product_id || "SWPC"),
      summary: lines.slice(0, 3).join(" • ") || "NOAA SWPC Space Weather Bulletin",
    };
  });
}

export async function fetchLiveSpaceWeather(): Promise<LiveSpaceWeatherData> {
  const [kpRes, plasmaRes, magRes, scalesRes, xrayRes, alertsRes] = await Promise.allSettled([
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"),
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json", 14000),
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json", 14000),
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/noaa-scales.json"),
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json"),
    fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/alerts.json"),
  ]);

  const kpSeries = kpRes.status === "fulfilled" ? parseKpSeries(kpRes.value) : [];
  const latestKp = kpSeries.length > 0 ? kpSeries[kpSeries.length - 1].kp : null;
  const kpCategory = latestKp != null ? classifyKp(latestKp) : "Unavailable";
  const auroraLatDeg =
    latestKp != null ? Number(Math.max(30, 66.5 - 2.2 * latestKp).toFixed(1)) : null;

  const plasma = plasmaRes.status === "fulfilled" ? parsePlasma(plasmaRes.value) : [];
  let latestPlasma: { timeTag: string; density: number | null; speed: number; temp: number } | null = null;
  for (let i = plasma.length - 1; i >= 0; i--) {
    if (plasma[i].speed > 0) {
      latestPlasma = plasma[i];
      break;
    }
  }

  const mag = magRes.status === "fulfilled" ? parseMag(magRes.value) : [];
  let latestMag: { timeTag: string; bz: number; bt: number } | null = null;
  for (let i = mag.length - 1; i >= 0; i--) {
    if (Number.isFinite(mag[i].bz) && Number.isFinite(mag[i].bt)) {
      latestMag = mag[i];
      break;
    }
  }

  // Fallback to NOAA SWPC lightweight live summary endpoints if 1-day arrays are empty/unavailable
  if (!latestPlasma || !latestMag) {
    const [speedSumRes, magSumRes] = await Promise.allSettled([
      !latestPlasma
        ? fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json")
        : Promise.resolve(null),
      !latestMag
        ? fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/summary/solar-wind-mag-field.json")
        : Promise.resolve(null),
    ]);

    if (!latestPlasma && speedSumRes.status === "fulfilled" && speedSumRes.value) {
      const row = Array.isArray(speedSumRes.value) ? speedSumRes.value[0] : speedSumRes.value;
      const windSpeed = safeFloat(row?.proton_speed ?? row?.WindSpeed);
      if (windSpeed !== null && windSpeed > 0) {
        latestPlasma = {
          timeTag: String(row?.time_tag || row?.TimeStamp || new Date().toISOString()),
          density: null,
          speed: windSpeed,
          temp: 0,
        };
      }
    }

    if (!latestMag && magSumRes.status === "fulfilled" && magSumRes.value) {
      const row = Array.isArray(magSumRes.value) ? magSumRes.value[0] : magSumRes.value;
      const bzSum = safeFloat(row?.bz_gsm ?? row?.Bz);
      const btSum = safeFloat(row?.bt ?? row?.Bt);
      if (bzSum !== null && btSum !== null) {
        latestMag = {
          timeTag: String(row?.time_tag || row?.TimeStamp || new Date().toISOString()),
          bz: bzSum,
          bt: btSum,
        };
      }
    }
  }

  const windChartSeries =
    plasma.length > 0 ? buildWindChartSeries(plasma, mag) : [];

  const scales = scalesRes.status === "fulfilled" ? parseScales(scalesRes.value) : null;

  let flareClass: string | null = null;
  let flareFlux: number | null = null;
  let flareLetter: string | null = null;
  let flareVal = 0;
  if (xrayRes.status === "fulfilled" && Array.isArray(xrayRes.value)) {
    const longChannel = xrayRes.value.filter(
      (x: any) => x?.energy === "0.1-0.8nm" && typeof x?.flux === "number" && x.flux > 0
    );
    const latestXray = longChannel[longChannel.length - 1];
    if (latestXray) {
      flareFlux = latestXray.flux;
      const formatted = formatFlareClass(latestXray.flux);
      flareClass = formatted.label;
      flareLetter = formatted.letter;
      flareVal = formatted.value;
    }
  }

  const alerts = alertsRes.status === "fulfilled" ? parseAlerts(alertsRes.value) : [];

  let leoRiskLevel: LiveSpaceWeatherData["leoRiskLevel"] = null;
  if (latestKp != null || latestMag != null || flareLetter != null) {
    const kp = latestKp ?? 0;
    const bz = latestMag?.bz ?? 0;
    const speed = latestPlasma?.speed ?? 0;
    if (kp >= 6 || bz < -10 || flareLetter === "X" || (flareLetter === "M" && flareVal >= 5)) {
      leoRiskLevel = "SEVERE GNSS/HF DISRUPTION";
    } else if (kp >= 4 || bz < -5 || speed >= 550 || flareLetter === "M") {
      leoRiskLevel = "ELEVATED DRAG";
    } else {
      leoRiskLevel = "NOMINAL";
    }
  }

  return {
    kpSeries,
    latestKp,
    kpCategory,
    auroraLatDeg,
    solarWindSpeed: latestPlasma ? Math.round(latestPlasma.speed) : null,
    solarWindDensity:
      latestPlasma && latestPlasma.density != null ? Number(latestPlasma.density.toFixed(1)) : null,
    solarWindTemp: latestPlasma ? Math.round(latestPlasma.temp) : null,
    imfBz: latestMag ? Number(latestMag.bz.toFixed(1)) : null,
    imfBt: latestMag ? Number(latestMag.bt.toFixed(1)) : null,
    windChartSeries,
    scales,
    flareClass,
    flareFlux,
    flareLetter,
    leoRiskLevel,
    alerts,
    providerHealth: {
      kpAndScales: kpSeries.length > 0 && scales != null,
      solarWindAndImf: latestPlasma != null && latestMag != null,
      goesXray: flareClass != null,
      alertsFeed: alertsRes.status === "fulfilled",
    },
    fetchedAt: new Date().toLocaleTimeString(),
  };
}
