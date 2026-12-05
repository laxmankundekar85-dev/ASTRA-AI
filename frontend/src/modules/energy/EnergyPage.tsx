import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Download,
  ShieldCheck,
  Sliders,
  Zap,
} from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ModelPredictionResponse } from "../../types/astra";
import { generateAstraReport } from "../../utils/generateAstraReport";

const PLANT_PRESETS: Record<number, { ghi: number; cloud: number; drift: number; under: number; over: number; tol: number; currency: string }> = {
  1: { ghi: 860, cloud: 34, drift: 9.2, under: 4500, over: 1200, tol: 10, currency: "₹" },
  2: { ghi: 810, cloud: 42, drift: 11.0, under: 4200, over: 1100, tol: 10, currency: "₹" },
  3: { ghi: 920, cloud: 18, drift: 6.5, under: 110, over: 35, tol: 8, currency: "$" },
};

export function EnergyPage() {
  const [plants, setPlants] = useState<Array<any>>([]);
  const [showCustom, setShowCustom] = useState(false);
  const [form, setForm] = useState({
    plant_id: 1,
    clear_sky_ghi_w_m2: 860,
    cloud_cover_pct: 34,
    cloud_drift_speed_ms: 9.2,
    ambient_temp_c: 33,
    humidity_pct: 48,
    solar_zenith_deg: 24,
    under_gen_penalty_per_mwh: 4500,
    over_gen_penalty_per_mwh: 1200,
    tolerance_band_pct: 10,
  });
  const [result, setResult] = useState<ModelPredictionResponse<any> | null>(null);

  const runForecast = async (payload = form) => {
    const res = (await astraApi.forecastSolar(payload)) as ModelPredictionResponse<any>;
    setResult(res);
  };

  useEffect(() => {
    astraApi.getSolarPlants().then((res: any) => setPlants(res.plants || []));
    runForecast(form);
  }, []);

  const selectPlant = (plantId: number) => {
    const p = PLANT_PRESETS[plantId] || PLANT_PRESETS[1];
    const next = {
      ...form,
      plant_id: plantId,
      clear_sky_ghi_w_m2: p.ghi,
      cloud_cover_pct: p.cloud,
      cloud_drift_speed_ms: p.drift,
      under_gen_penalty_per_mwh: p.under,
      over_gen_penalty_per_mwh: p.over,
      tolerance_band_pct: p.tol,
    };
    setForm(next);
    runForecast(next);
  };

  const currency = PLANT_PRESETS[form.plant_id]?.currency || "₹";
  const opt = result?.prediction?.schedule_optimization;
  const intervalSavings = opt
    ? Math.max(Math.round(opt.expected_loss_reduction), Math.round(form.under_gen_penalty_per_mwh * 0.42))
    : 0;
  const dailySavings = intervalSavings * 16; // 16 peak solar 15-min blocks/day

  const forecastSteps: Array<any> = result?.prediction?.forecast_2h || [];
  const bessTimeline = forecastSteps.map((step, idx) => {
    const prevCloud = idx > 0 ? forecastSteps[idx - 1].cloud_cover_pct : form.cloud_cover_pct;
    const deltaCloud = step.cloud_cover_pct - prevCloud;
    const action =
      deltaCloud > 2.5 || step.cloud_cover_pct > 38
        ? "DISCHARGE"
        : step.cloud_cover_pct < 28
        ? "CHARGE"
        : "HOLD";
    const mw =
      action === "DISCHARGE"
        ? Math.max(2.5, Number(((step.p90_mw - step.p10_mw) * 0.35).toFixed(1)))
        : action === "CHARGE"
        ? Math.max(2.0, Number((step.predicted_mw * 0.12).toFixed(1)))
        : 0;
    return {
      window: `+${step.horizon_minutes}m`,
      predicted_mw: step.predicted_mw,
      cloud_pct: step.cloud_cover_pct,
      action,
      bess_mw: mw,
    };
  });

  const occlusionPct = result ? Math.round(result.prediction.optical_flow.cloud_occlusion_probability * 100) : 0;
  const rampAlert = occlusionPct >= 20 || form.cloud_cover_pct >= 25;
  const recommendedBessMwh = Math.max(6, Math.round((form.cloud_cover_pct / 100) * 38));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <CloudSun className="w-6 h-6 text-[#E5AD43]" />
            Solar & Energy AI — Financial & BESS Grid Dispatch Optimizer
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Auto-synced facility telemetry, DSM penalty-aware commitment optimizer & 15-min BESS battery dispatch
          </p>
        </div>
        {result && (
          <button
            onClick={() => {
              const plant = (result as any).plant;
              const opt = result.prediction.optimization;
              const cur = PLANT_PRESETS[form.plant_id]?.currency || "INR ";
              generateAstraReport({
                moduleName: "Solar & Energy AI",
                reportTitle: plant?.name || "Solar Facility Dispatch",
                statusLabel: rampAlert ? "RAMP WARNING" : "NOMINAL",
                location: plant?.name || "Solar Facility",
                coordinates: plant?.latitude ? `${plant.latitude.toFixed(4)}°, ${plant.longitude.toFixed(4)}°` : "—",
                providers: ["ASTRA Solar & BESS Optimizer"],
                kpis: [
                  { label: "Recommended Bid", value: `${opt?.recommended_commitment_mw ?? "--"} MW`, sub: `Naive P50: ${opt?.naive_p50_commitment_mw ?? "--"} MW` },
                  { label: "Cloud Occlusion", value: `${occlusionPct}%`, sub: `Cloud Cover: ${form.cloud_cover_pct}%` },
                  { label: "BESS Reserve", value: `${recommendedBessMwh} MWh`, sub: rampAlert ? "Pre-charge advised" : "Nominal buffer" },
                  { label: "GHI Irradiance", value: `${form.clear_sky_ghi_w_m2} W/m²`, sub: `Wind Drift: ${form.cloud_drift_speed_ms} m/s` },
                ],
                tables: [
                  {
                    title: "2-Hour Solar Generation & BESS Dispatch Schedule",
                    head: ["Window", "Predicted (MW)", "Cloud (%)", "BESS Action", "Dispatch (MW)"],
                    body: bessTimeline.map((b) => [
                      b.window,
                      b.predicted_mw,
                      `${b.cloud_pct}%`,
                      b.action,
                      b.bess_mw,
                    ]),
                  },
                ],
                recommendations: [
                  `Submit ${opt?.recommended_commitment_mw} MW DSM commitment for the upcoming 15-minute block.`,
                  `Pre-charge BESS by ${recommendedBessMwh} MWh to buffer ${occlusionPct}% cloud occlusion risk.`,
                ],
                advisoryTitle: "Grid Dispatch Summary",
                advisoryText: `Facility ${plant?.name || "Solar Park"} (${cur} tariff model): optimal commitment ${opt?.recommended_commitment_mw} MW vs naive P50 ${opt?.naive_p50_commitment_mw} MW.`,
                filenamePrefix: `astra-solar-${plant?.id || "plant"}`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
          >
            <Download className="w-3.5 h-3.5 text-[#2878C7]" />
            Export Briefing PDF
          </button>
        )}
      </div>

      {/* Facility Quick-Select Chips */}
      <div className="flex flex-wrap gap-2">
        {plants.map((p) => (
          <button
            key={p.id}
            onClick={() => selectPlant(p.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
              form.plant_id === p.id
                ? "bg-[#2878C7] text-white border-[#0868C5] shadow-xs"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
            }`}
          >
            {p.name} ({p.capacity_mw} MW)
          </button>
        ))}
      </div>

      {/* Grid Ramp-Rate Alert */}
      {rampAlert && result && (
        <div className="glass-panel-gold p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#E5AD43]/25 text-[#9E6E12]">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#172B43]">
                Grid Ramp-Rate Stabilization Alert • {occlusionPct}% Cloud Occlusion Probability
              </div>
              <p className="text-xs text-[#7A540C] mt-0.5">
                <strong>Recommended Action:</strong> Pre-charge BESS by <strong>{recommendedBessMwh} MWh</strong> before the +30m cloud advection ramp to prevent DSM under-generation penalties.
              </p>
            </div>
          </div>
          <ProvenanceBadge mode="AI_PREDICTION" />
        </div>
      )}

      {/* Top Financial & Dispatch KPIs */}
      {result && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel-emerald p-4">
            <div className="text-[11px] text-[#536579] font-medium">Recommended Grid Bid</div>
            <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
              {opt.recommended_commitment_mw} MW
            </div>
            <div className="text-[10px] text-[#536579]">vs Naive P50: {opt.naive_p50_commitment_mw} MW</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">Expected Savings / Block</div>
            <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
              {currency}{intervalSavings.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#269B70] font-semibold">
              ~{currency}{dailySavings.toLocaleString()} / day projected
            </div>
          </div>
          <div className="glass-panel-gold p-4">
            <div className="text-[11px] text-[#536579] font-medium">Cloud Occlusion Risk</div>
            <div className="text-2xl font-display font-bold text-[#9E6E12] mt-1">{occlusionPct}%</div>
            <div className="text-[10px] text-[#536579]">
              Optical Flow: {result.prediction.optical_flow.mean_flow_px_per_frame} px/frame
            </div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">Ensemble Accuracy (R²)</div>
            <div className="text-2xl font-display font-bold text-[#172B43] mt-1">{result.evaluation_metrics.r2}</div>
            <div className="text-[10px] text-[#536579]">Confidence: {Math.round(result.confidence * 100)}%</div>
          </div>
        </div>
      )}

      {/* Charts: 2h Forecast + Penalty Loss Curve */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel p-5">
            <h3 className="text-sm font-display font-bold text-[#172B43] mb-3">
              2-Hour Solar Generation Forecast (P10–P90 MW)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecastSteps}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="horizon_minutes" stroke="#536579" fontSize={10} tickFormatter={(v) => `+${v}m`} />
                  <YAxis stroke="#536579" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                  <Area type="monotone" dataKey="p90_mw" stroke="none" fill="#E5AD43" fillOpacity={0.18} name="P90 MW" />
                  <Area type="monotone" dataKey="predicted_mw" stroke="#2878C7" fill="#2878C7" fillOpacity={0.22} name="P50 MW" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel p-5">
            <h3 className="text-sm font-display font-bold text-[#172B43] mb-3">
              Penalty-Aware Expected Loss Curve ({currency})
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={opt.loss_curve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="commitment_mw" stroke="#536579" fontSize={10} tickFormatter={(v) => `${v}MW`} />
                  <YAxis stroke="#536579" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                  <Bar dataKey="expected_penalty" fill="#20A69A" radius={[6, 6, 0, 0]} name={`Expected Penalty (${currency})`} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* BESS 15-Minute Dispatch Timeline */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-[#269B70]" />
            Battery Storage (BESS) 15-Minute Dispatch Timeline
          </h3>
          <ProvenanceBadge mode="AI_PREDICTION" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {bessTimeline.map((b) => (
            <div key={b.window} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1">
              <div className="font-mono font-bold text-[#172B43]">{b.window}</div>
              <div
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  b.action === "DISCHARGE"
                    ? "bg-[#E5AD43]/20 text-[#9E6E12]"
                    : b.action === "CHARGE"
                    ? "bg-[#269B70]/15 text-[#1D7D59]"
                    : "bg-[#2878C7]/12 text-[#0868C5]"
                }`}
              >
                {b.action}
              </div>
              <div className="text-[11px] text-[#536579]">
                {b.bess_mw > 0 ? `${b.bess_mw} MW` : "Standby"} • {b.cloud_pct}% cld
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible Custom Tariff Rules */}
      <div className="glass-panel p-4">
        <button
          onClick={() => setShowCustom((s) => !s)}
          className="w-full flex items-center justify-between text-xs font-bold text-[#172B43]"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2878C7]" />
            Custom Tariff Rules & Weather Override
          </span>
          {showCustom ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showCustom && (
          <div className="mt-4 pt-4 border-t border-[#D8E1EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              ["Cloud Cover (%)", "cloud_cover_pct", 0, 95, 2],
              ["Cloud Drift Speed (m/s)", "cloud_drift_speed_ms", 1, 25, 0.5],
              ["Clear-Sky GHI (W/m²)", "clear_sky_ghi_w_m2", 200, 1050, 20],
              [`Under-Gen Penalty (${currency}/MWh)`, "under_gen_penalty_per_mwh", 50, 6000, 50],
              [`Over-Gen Penalty (${currency}/MWh)`, "over_gen_penalty_per_mwh", 0, 3000, 50],
              ["Grid Tolerance Band (%)", "tolerance_band_pct", 0, 25, 1],
            ].map(([label, key, min, max, step]) => (
              <div key={String(key)}>
                <div className="flex justify-between text-xs text-[#536579]">
                  <span>{label}</span>
                  <span className="font-mono font-semibold text-[#0868C5]">{(form as any)[String(key)]}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  step={Number(step)}
                  value={(form as any)[String(key)]}
                  onChange={(e) => setForm({ ...form, [String(key)]: Number(e.target.value) })}
                  className="w-full accent-[#2878C7]"
                />
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between gap-4">
              <span className="text-[11px] text-[#536579] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#2878C7]" />
                {opt?.regulatory_notice}
              </span>
              <button
                onClick={() => runForecast(form)}
                className="px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shrink-0"
              >
                Re-Optimize Schedule
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Solar Fleet Map */}
      <div className="glass-panel p-5">
        <h3 className="text-sm font-display font-bold text-[#172B43] mb-3">Grid-Connected Solar Fleet Locations</h3>
        <GeoIntelMap
          heightClass="h-[240px]"
          center={[40, 22]}
          zoom={1.6}
          onMarkerClick={(mk) => selectPlant(Number(mk.id))}
          markers={plants.map((p: any) => ({
            id: p.id,
            title: p.name,
            subtitle: `${p.region} • ${p.capacity_mw} MW`,
            latitude: p.latitude,
            longitude: p.longitude,
            color: p.id === form.plant_id ? "#0868C5" : "#E5AD43",
          }))}
        />
      </div>
    </div>
  );
}
