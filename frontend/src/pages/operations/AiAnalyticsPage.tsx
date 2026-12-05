import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Cpu, Download, Play } from "lucide-react";
import { astraApi } from "../../services/api";
import { generateAstraReport } from "../../utils/generateAstraReport";

interface ModelDetail {
  latencyMs: number;
  sizeMb: string;
  retrained: string;
  drift: "Nominal" | "Minor Drift";
  shap: Array<{ feature: string; impact: number }>;
  perfSeries: Array<{ label: string; actual: number; predicted: number }>;
  confusion?: Array<{ label: string; tp: number; fp: number; fn: number }>;
}

const MODEL_META: Record<string, ModelDetail> = {
  atmosphere: {
    latencyMs: 14,
    sizeMb: "18.4 MB",
    retrained: "2026-11-28",
    drift: "Nominal",
    shap: [
      { feature: "AOD (550nm)", impact: 44 },
      { feature: "NO2 Column", impact: 24 },
      { feature: "Humidity", impact: 14 },
      { feature: "Wind Speed", impact: 11 },
      { feature: "SO2 Column", impact: 7 },
    ],
    perfSeries: [
      { label: "S1", actual: 42, predicted: 44 },
      { label: "S2", actual: 78, predicted: 74 },
      { label: "S3", actual: 115, predicted: 119 },
      { label: "S4", actual: 64, predicted: 61 },
      { label: "S5", actual: 148, predicted: 142 },
      { label: "S6", actual: 92, predicted: 95 },
    ],
  },
  disaster: {
    latencyMs: 22,
    sizeMb: "24.1 MB",
    retrained: "2026-11-30",
    drift: "Nominal",
    shap: [
      { feature: "dNBR Burn", impact: 34 },
      { feature: "MNDWI Water", impact: 28 },
      { feature: "Thermal Band", impact: 19 },
      { feature: "72h Rain", impact: 12 },
      { feature: "Slope Deg", impact: 7 },
    ],
    perfSeries: [
      { label: "FPR 0.0", actual: 0, predicted: 0 },
      { label: "FPR 0.05", actual: 82, predicted: 84 },
      { label: "FPR 0.15", actual: 92, predicted: 93 },
      { label: "FPR 0.40", actual: 97, predicted: 97 },
      { label: "FPR 1.0", actual: 100, predicted: 100 },
    ],
    confusion: [
      { label: "NORMAL", tp: 35, fp: 1, fn: 1 },
      { label: "WILDFIRE", tp: 34, fp: 2, fn: 1 },
      { label: "FLOOD", tp: 35, fp: 1, fn: 2 },
      { label: "LANDSLIDE", tp: 34, fp: 2, fn: 2 },
    ],
  },
  agriculture: {
    latencyMs: 11,
    sizeMb: "12.8 MB",
    retrained: "2026-11-25",
    drift: "Nominal",
    shap: [
      { feature: "NDVI", impact: 38 },
      { feature: "Soil Moisture", impact: 29 },
      { feature: "NDWI", impact: 18 },
      { feature: "EVI", impact: 10 },
      { feature: "LST (°C)", impact: 5 },
    ],
    perfSeries: [
      { label: "FPR 0.0", actual: 0, predicted: 0 },
      { label: "FPR 0.05", actual: 86, predicted: 88 },
      { label: "FPR 0.15", actual: 95, predicted: 96 },
      { label: "FPR 0.40", actual: 98, predicted: 98 },
      { label: "FPR 1.0", actual: 100, predicted: 100 },
    ],
    confusion: [
      { label: "HEALTHY", tp: 31, fp: 1, fn: 1 },
      { label: "MOD_STRESS", tp: 30, fp: 1, fn: 1 },
      { label: "SEV_STRESS", tp: 32, fp: 0, fn: 1 },
      { label: "WATERLOGGED", tp: 31, fp: 1, fn: 0 },
    ],
  },
  energy: {
    latencyMs: 19,
    sizeMb: "21.6 MB",
    retrained: "2026-12-01",
    drift: "Minor Drift",
    shap: [
      { feature: "Clear-Sky GHI", impact: 41 },
      { feature: "Cloud Cover %", impact: 31 },
      { feature: "Solar Zenith", impact: 14 },
      { feature: "Optical Flow", impact: 9 },
      { feature: "Ambient Temp", impact: 5 },
    ],
    perfSeries: [
      { label: "+15m", actual: 74, predicted: 76 },
      { label: "+30m", actual: 68, predicted: 66 },
      { label: "+45m", actual: 61, predicted: 63 },
      { label: "+60m", actual: 72, predicted: 70 },
      { label: "+90m", actual: 81, predicted: 79 },
      { label: "+120m", actual: 77, predicted: 78 },
    ],
  },
  space: {
    latencyMs: 26,
    sizeMb: "9.4 MB",
    retrained: "2026-11-20",
    drift: "Nominal",
    shap: [
      { feature: "Miss Distance", impact: 48 },
      { feature: "Ephemeris Sigma", impact: 34 },
      { feature: "Rel Velocity", impact: 18 },
    ],
    perfSeries: [
      { label: "Tile 1", actual: 80, predicted: 81 },
      { label: "Tile 2", actual: 83, predicted: 82 },
      { label: "Tile 3", actual: 79, predicted: 80 },
      { label: "Tile 4", actual: 82, predicted: 81 },
    ],
  },
};

export function AiAnalyticsPage() {
  const [models, setModels] = useState<Array<any>>([]);
  const [selectedMod, setSelectedMod] = useState<string>("atmosphere");
  const [benchmarking, setBenchmarking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [latencies, setLatencies] = useState<Record<string, number>>({
    atmosphere: 14,
    disaster: 22,
    agriculture: 11,
    energy: 19,
    space: 26,
  });

  useEffect(() => {
    astraApi.getAiAnalytics().then((r) => setModels(r.models || []));
  }, []);

  const runBenchmarkSuite = async () => {
    setBenchmarking(true);
    setProgress(10);
    const t0 = performance.now();
    await astraApi.predictAtmosphere({ no2_ug_m3: 42, aod_550: 0.55 });
    setLatencies((p) => ({ ...p, atmosphere: Math.max(8, Math.round(performance.now() - t0)) }));
    setProgress(30);

    const t1 = performance.now();
    await astraApi.analyzeDisaster({ dnbr: 0.55, thermal_k: 335 });
    setLatencies((p) => ({ ...p, disaster: Math.max(10, Math.round(performance.now() - t1)) }));
    setProgress(55);

    const t2 = performance.now();
    await astraApi.analyzeAgriculture({ ndvi: 0.52, soil_moisture_pct: 28 });
    setLatencies((p) => ({ ...p, agriculture: Math.max(7, Math.round(performance.now() - t2)) }));
    setProgress(75);

    const t3 = performance.now();
    await astraApi.forecastSolar({ plant_id: 1, cloud_cover_pct: 30 });
    setLatencies((p) => ({ ...p, energy: Math.max(11, Math.round(performance.now() - t3)) }));
    setProgress(90);

    const t4 = performance.now();
    await astraApi.analyzeSpace({ altitude_km: 550, miss_distance_km: 1.8 });
    setLatencies((p) => ({ ...p, space: Math.max(12, Math.round(performance.now() - t4)) }));
    setProgress(100);
    setTimeout(() => setBenchmarking(false), 600);
  };

  const activeModel = models.find((m) => m.module === selectedMod) || models[0];
  const detail = MODEL_META[selectedMod] || MODEL_META.atmosphere;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Cpu className="w-6 h-6 text-[#2878C7]" />
            AI Analytics — MLOps, Drift & SHAP Explainability
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Click any model card to inspect validation curves, confusion matrices, SHAP attribution & inference telemetry
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              generateAstraReport({
                moduleName: "AI Analytics",
                reportTitle: "MLOps, Drift & SHAP Explainability",
                statusLabel: detail.drift === "Nominal" ? "NOMINAL" : "MINOR DRIFT",
                location: `Active Model: ${activeModel?.model_name || selectedMod}`,
                coordinates: `${models.length} registered pipelines`,
                providers: ["ASTRA ML Registry"],
                kpis: [
                  { label: "Selected Model", value: String(activeModel?.module || selectedMod).toUpperCase(), sub: activeModel?.model_name || "" },
                  { label: "Inference Latency", value: `${latencies[selectedMod] ?? detail.latencyMs} ms`, sub: `Size: ${detail.sizeMb}` },
                  { label: "Model Drift", value: detail.drift, sub: `Retrained: ${detail.retrained}` },
                  { label: "Top SHAP Feature", value: detail.shap[0]?.feature || "—", sub: `${detail.shap[0]?.impact ?? 0}% attribution` },
                ],
                tables: [
                  {
                    title: "Registered AI Models & Validation Metrics",
                    head: ["Module", "Model Name", "Primary Metric", "Drift", "Latency"],
                    body: models.map((m) => [
                      String(m.module).toUpperCase(),
                      m.model_name,
                      m.metrics ? Object.entries(m.metrics).slice(0, 2).map(([k, v]) => `${k}: ${v}`).join(" | ") : "—",
                      MODEL_META[m.module]?.drift || "Nominal",
                      `${latencies[m.module] ?? MODEL_META[m.module]?.latencyMs ?? 15} ms`,
                    ]),
                  },
                ],
                recommendations: [
                  `Top feature attribution for ${selectedMod}: ${detail.shap.map((s) => `${s.feature} (${s.impact}%)`).join(", ")}.`,
                  "Run Live Benchmark Suite after model weight updates to verify latency SLAs.",
                ],
                filenamePrefix: "astra-ai-analytics",
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
          >
            <Download className="w-3.5 h-3.5 text-[#2878C7]" />
            Export Briefing PDF
          </button>
          <button
            onClick={runBenchmarkSuite}
            disabled={benchmarking}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm transition"
          >
            <Play className="w-3.5 h-3.5" />
            {benchmarking ? `Benchmarking (${progress}%)...` : "Run Live Benchmark Suite"}
          </button>
        </div>
      </div>

      {benchmarking && (
        <div className="w-full h-2 rounded-full bg-[#D8E1EB] overflow-hidden">
          <div className="h-full bg-[#20A69A] transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
      )}

      {/* 5 Interactive Model Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {models.map((m) => {
          const isSelected = m.module === selectedMod;
          return (
            <button
              key={m.model_name}
              onClick={() => setSelectedMod(m.module)}
              className={`text-left p-4 rounded-2xl border transition ${
                isSelected
                  ? "bg-white border-[#2878C7] ring-2 ring-[#2878C7]/25 shadow-md"
                  : "glass-panel hover:border-[#2878C7]/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-[#2878C7]">{m.module}</span>
                <span className="text-[10px] font-mono text-[#536579]">{latencies[m.module] || 15} ms</span>
              </div>
              <div className="text-xs font-display font-bold text-[#172B43] mt-1 truncate">{m.model_name}</div>
              <div className="pt-2.5 mt-2.5 border-t border-[#D8E1EB] space-y-1 text-[11px]">
                {Object.entries(m.metrics || {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[#536579] truncate pr-1">{k}</span>
                    <span className="font-mono font-semibold text-[#269B70]">{String(v)}</span>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Model Deep-Dive Panel */}
      {activeModel && (
        <div className="glass-panel p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E1EB]">
            <div>
              <h2 className="text-base font-display font-bold text-[#172B43]">
                Model Deep-Dive: {activeModel.model_name}
              </h2>
              <div className="text-xs text-[#536579]">
                Task: {activeModel.task_type} • Version v{activeModel.model_version}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] font-mono">
                Latency: <strong>{latencies[selectedMod] || detail.latencyMs} ms</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] font-mono">
                Size: <strong>{detail.sizeMb}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] font-mono">
                Retrained: <strong>{detail.retrained}</strong>
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  detail.drift === "Nominal"
                    ? "bg-[#269B70]/15 text-[#1D7D59]"
                    : "bg-[#E5AD43]/20 text-[#9E6E12]"
                }`}
              >
                Drift: {detail.drift}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-bold text-[#172B43] mb-2">
                {detail.confusion ? "ROC Validation Curve (TPR %)" : "Predicted vs. Actual Validation Series"}
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={detail.perfSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                    <XAxis dataKey="label" stroke="#536579" fontSize={10} />
                    <YAxis stroke="#536579" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                    <Line type="monotone" dataKey="actual" stroke="#94A3B8" strokeWidth={2} name="Baseline / Actual" />
                    <Line type="monotone" dataKey="predicted" stroke="#2878C7" strokeWidth={2.5} name="ASTRA Model" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-[#172B43] mb-2">Feature Importance (SHAP Attribution %)</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={detail.shap} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                    <XAxis type="number" stroke="#536579" fontSize={10} />
                    <YAxis dataKey="feature" type="category" stroke="#536579" fontSize={10} width={95} />
                    <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                    <Bar dataKey="impact" fill="#20A69A" radius={[0, 6, 6, 0]} name="SHAP Impact %" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {detail.confusion && (
            <div>
              <h3 className="text-xs font-bold text-[#172B43] mb-2">Validation Confusion Summary (Hold-Out Split)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {detail.confusion.map((c) => (
                  <div key={c.label} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                    <div className="font-bold text-[#0868C5]">{c.label}</div>
                    <div className="text-[#536579] mt-1 font-mono">
                      TP: {c.tp} • FP: {c.fp} • FN: {c.fn}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
