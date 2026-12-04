import { useEffect, useState } from "react";
import {
  Bug,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Download,
  Sliders,
  Sprout,
} from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ModelPredictionResponse } from "../../types/astra";

function buildAgriAdvisory(ndvi: number, moisture: number, lst: number, status: string) {
  const yieldPreventedPct =
    status === "SEVERE_STRESS" ? 24 : status === "MODERATE_STRESS" ? 14 : status === "WATERLOGGED" ? 18 : 6;
  const droughtRisk = moisture < 22 || lst > 35 ? "HIGH" : moisture < 30 ? "MODERATE" : "LOW";
  const pestRisk = lst > 30 && moisture > 45 ? "ELEVATED (Fungal / Aphid)" : lst > 34 ? "MODERATE (Mite / Thrips)" : "LOW";

  const schedule = [
    { day: "Day 1", action: status === "WATERLOGGED" ? "Open drainage channels" : moisture < 25 ? "Drip Irrigation (22 mm)" : "Canopy check", fertilizer: "Foliar K₂O (1.5%)" },
    { day: "Day 2", action: "Soil moisture probe check", fertilizer: "Hold Nitrogen" },
    { day: "Day 3", action: moisture < 28 ? "Supplemental Irrigation (15 mm)" : "No irrigation", fertilizer: "Micronutrient Zn+B" },
    { day: "Day 4", action: "Sentinel-2 NDVI re-scan", fertilizer: "None" },
    { day: "Day 5", action: status === "WATERLOGGED" ? "Root aeration check" : "Drip Irrigation (18 mm)", fertilizer: "NPK 19:19:19 fertigation" },
    { day: "Day 6", action: "Weed & pest trap audit", fertilizer: "Neem-oil bio-spray (if pest > mod)" },
    { day: "Day 7", action: "Weekly canopy vigor review", fertilizer: "Hold" },
  ];

  return { yieldPreventedPct, droughtRisk, pestRisk, schedule };
}

export function AgriculturePage() {
  const [zones, setZones] = useState<Array<any>>([]);
  const [selectedZone, setSelectedZone] = useState<any>(null);
  const [showCalib, setShowCalib] = useState(false);
  const [form, setForm] = useState({
    zone_name: "Nashik Cropland Belt",
    ndvi: 0.68,
    evi: 0.51,
    ndwi: 0.16,
    soil_moisture_pct: 36,
    lst_c: 29.5,
  });
  const [result, setResult] = useState<ModelPredictionResponse<any> | null>(null);

  const selectZone = async (z: any) => {
    setSelectedZone(z);
    const next = {
      zone_name: z.zone_name,
      ndvi: z.ndvi,
      evi: z.evi,
      ndwi: z.ndwi,
      soil_moisture_pct: z.soil_moisture_pct,
      lst_c: z.health_status === "MODERATE_STRESS" ? 35.5 : 29.5,
    };
    setForm(next);
    const res = (await astraApi.analyzeAgriculture(next)) as ModelPredictionResponse<any>;
    setResult(res);
  };

  useEffect(() => {
    astraApi.getAgricultureZones().then((res: any) => {
      const list = res.zones || [];
      setZones(list);
      if (list.length > 0) {
        selectZone(list[0]);
      } else {
        runAnalysis();
      }
    });
  }, []);

  const runAnalysis = async () => {
    const res = (await astraApi.analyzeAgriculture(form)) as ModelPredictionResponse<any>;
    setResult(res);
  };

  const healthStatus = result?.prediction?.health_status || "HEALTHY";
  const adv = buildAgriAdvisory(form.ndvi, form.soil_moisture_pct, form.lst_c, healthStatus);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sprout className="w-6 h-6 text-[#269B70]" />
            Agriculture AI — Precision Farm Action Center
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Click a monitored agricultural belt for automated 7-day irrigation schedules, yield protection & pest alerts
          </p>
        </div>
        {result && (
          <button
            onClick={() =>
              astraApi.exportReportPdf({
                location: form.zone_name,
                module: "Agriculture AI",
                risk_level: healthStatus,
                confidence: result.confidence,
                summary_text: `Zone: ${form.zone_name} (${selectedZone?.crop_type || "Mixed Crops"}). NDVI: ${form.ndvi}, Soil Moisture: ${form.soil_moisture_pct}%. Estimated Yield Loss Prevented: ${adv.yieldPreventedPct}%.`,
                recommendations: [
                  result.prediction.irrigation_recommendation,
                  `Drought Risk: ${adv.droughtRisk} | Pest Risk: ${adv.pestRisk}`,
                ],
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
          >
            <Download className="w-3.5 h-3.5 text-[#2878C7]" />
            Export Briefing PDF
          </button>
        )}
      </div>

      {/* Zone Quick-Select */}
      <div className="flex flex-wrap gap-2">
        {zones.map((z: any) => (
          <button
            key={z.id}
            onClick={() => selectZone(z)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
              selectedZone?.id === z.id
                ? "bg-[#269B70] text-white border-[#1D7D59] shadow-xs"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#269B70]"
            }`}
          >
            <span>{z.zone_name}</span>
            <span className="text-[10px] opacity-85">({z.crop_type})</span>
          </button>
        ))}
      </div>

      {/* Top KPI Cards */}
      {result && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel-emerald p-4">
            <div className="text-[11px] text-[#536579] font-medium">Canopy Health</div>
            <div className="text-lg font-display font-bold text-[#269B70] mt-1">{healthStatus}</div>
            <div className="text-[10px] text-[#536579]">Crop: {selectedZone?.crop_type || "Regional"}</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">Yield Loss Prevented</div>
            <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">+{adv.yieldPreventedPct}%</div>
            <div className="text-[10px] text-[#536579]">With precision irrigation</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579] font-medium">NDVI / Soil Moisture</div>
            <div className="text-xl font-display font-bold text-[#172B43] mt-1">
              {result.prediction.ndvi} / {form.soil_moisture_pct}%
            </div>
            <div className="text-[10px] text-[#536579]">Confidence: {Math.round(result.confidence * 100)}%</div>
          </div>
          <div className="glass-panel-gold p-4">
            <div className="text-[11px] text-[#536579] font-medium">Drought & Pest Early Warning</div>
            <div className="text-sm font-display font-bold text-[#9E6E12] mt-1 flex items-center gap-1.5">
              <Bug className="w-4 h-4" />
              Drought: {adv.droughtRisk}
            </div>
            <div className="text-[10px] text-[#7A540C]">Pest: {adv.pestRisk}</div>
          </div>
        </div>
      )}

      {/* 7-Day Irrigation & Fertilizer Schedule + Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#269B70]" />
              7-Day Precision Irrigation & Fertilizer Schedule
            </h2>
            <ProvenanceBadge mode="AI_PREDICTION" />
          </div>

          {result && (
            <div className="p-3.5 rounded-xl bg-[#269B70]/10 border border-[#269B70]/30 text-xs text-[#172B43]">
              <strong className="text-[#1D7D59]">Immediate Action:</strong> {result.prediction.irrigation_recommendation}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#536579] border-b border-[#D8E1EB]">
                <tr>
                  <th className="py-2">Day</th>
                  <th className="py-2">Irrigation / Field Action</th>
                  <th className="py-2">Fertilizer / Bio-Care</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E1EB]/70">
                {adv.schedule.map((row) => (
                  <tr key={row.day}>
                    <td className="py-2 font-mono font-bold text-[#0868C5]">{row.day}</td>
                    <td className="py-2 text-[#172B43]">{row.action}</td>
                    <td className="py-2 text-[#536579]">{row.fertilizer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 glass-panel p-5 space-y-3">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Agricultural Belt Map</h2>
          <GeoIntelMap
            heightClass="h-[320px]"
            center={selectedZone ? [selectedZone.longitude, selectedZone.latitude] : [74.5, 19.9]}
            zoom={6.0}
            onMarkerClick={(mk) => {
              const found = zones.find((z) => z.id === mk.id);
              if (found) selectZone(found);
            }}
            markers={zones.map((z: any) => ({
              id: z.id,
              title: z.zone_name,
              subtitle: `${z.crop_type} • NDVI ${z.ndvi} (${z.health_status})`,
              latitude: z.latitude,
              longitude: z.longitude,
              color: z.health_status === "HEALTHY" ? "#269B70" : "#E5AD43",
            }))}
          />
        </div>
      </div>

      {/* Collapsible Custom Field Calibration */}
      <div className="glass-panel p-4">
        <button
          onClick={() => setShowCalib((s) => !s)}
          className="w-full flex items-center justify-between text-xs font-bold text-[#172B43]"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#269B70]" />
            Custom Field Calibration (Manual NDVI / Moisture Override)
          </span>
          {showCalib ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showCalib && (
          <div className="mt-4 pt-4 border-t border-[#D8E1EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["NDVI", "ndvi", -0.1, 0.9, 0.02],
              ["EVI", "evi", -0.1, 0.8, 0.02],
              ["NDWI", "ndwi", -0.4, 0.6, 0.02],
              ["Soil Moisture (%)", "soil_moisture_pct", 5, 90, 1],
              ["Land Surface Temp (°C)", "lst_c", 15, 48, 1],
            ].map(([label, key, min, max, step]) => (
              <div key={String(key)}>
                <div className="flex justify-between text-xs text-[#536579]">
                  <span>{label}</span>
                  <span className="font-mono font-semibold text-[#269B70]">{(form as any)[String(key)]}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  step={Number(step)}
                  value={(form as any)[String(key)]}
                  onChange={(e) => setForm({ ...form, [String(key)]: Number(e.target.value) })}
                  className="w-full accent-[#20A69A]"
                />
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button
                onClick={runAnalysis}
                className="px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Recalculate Field Stress
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
