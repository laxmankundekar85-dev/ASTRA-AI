import { useEffect, useState } from "react";
import { Cpu, ShieldAlert } from "lucide-react";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

export function SatelliteHealthPage() {
  const [form, setForm] = useState({
    satellite_name: "SENTINEL-2A",
    battery_v: 28.1,
    bus_temp_c: 26.0,
    power_w: 415.0,
    comms_snr_db: 16.2,
  });
  const [result, setResult] = useState<any>(null);

  const runHealth = async (payload = form) => {
    const res = await astraApi.analyzeSatelliteHealth(payload);
    setResult(res);
  };

  useEffect(() => {
    runHealth(form);
  }, []);

  const injectFault = () => {
    const faulty = { ...form, battery_v: 24.4, bus_temp_c: 56.5, power_w: 560, comms_snr_db: 7.8 };
    setForm(faulty);
    runHealth(faulty);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Cpu className="w-6 h-6 text-[#2878C7]" />
            Satellite Health & Anomaly Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Scikit-learn IsolationForest bus telemetry anomaly detection (EPS, Thermal, Payload & RF Comms)
          </p>
        </div>
        <ProvenanceBadge mode="SIMULATED" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5 space-y-3.5">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Simulated Bus Telemetry</h2>
          <div>
            <label className="block text-xs text-[#536579] mb-1">Spacecraft</label>
            <select
              value={form.satellite_name}
              onChange={(e) => setForm({ ...form, satellite_name: e.target.value })}
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
            >
              {["SENTINEL-2A", "SENTINEL-5P", "ISS (ZARYA)", "CHANDRAYAAN-2 ORBITER"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {[
            ["Battery Bus Voltage (V)", "battery_v", 22, 30, 0.2],
            ["Bus Temperature (°C)", "bus_temp_c", -15, 65, 1],
            ["Power Consumption (W)", "power_w", 280, 620, 10],
            ["Comms Downlink SNR (dB)", "comms_snr_db", 5, 22, 0.5],
          ].map(([lbl, key, min, max, step]) => (
            <div key={String(key)}>
              <div className="flex justify-between text-xs text-[#536579]">
                <span>{lbl}</span>
                <span className="font-mono font-bold text-[#0868C5]">{(form as any)[String(key)]}</span>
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

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => runHealth(form)}
              className="py-2 rounded-xl bg-[#2878C7] text-white text-xs font-semibold"
            >
              Evaluate Health
            </button>
            <button
              onClick={injectFault}
              className="py-2 rounded-xl bg-[#D95C63] text-white text-xs font-semibold"
            >
              Simulate Fault
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          {result && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-xs text-[#536579]">Composite Health Score</div>
                  <div className={`text-3xl font-display font-bold mt-1 ${result.is_anomaly ? "text-[#D95C63]" : "text-[#269B70]"}`}>
                    {result.health_score} / 100
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-xs text-[#536579]">Detector Status</div>
                  <div className={`text-lg font-display font-bold mt-1 ${result.is_anomaly ? "text-[#D95C63]" : "text-[#269B70]"}`}>
                    {result.status}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-xs text-[#536579]">Model</div>
                  <div className="text-xs font-mono font-semibold text-[#172B43] mt-2">{result.model_name}</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2 text-xs">
                <div className="font-bold text-[#172B43]">Subsystem Diagnostics</div>
                <ul className="list-disc pl-5 space-y-1 text-[#536579]">
                  {(result.suspected_subsystems || []).map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/40 text-[11px] text-[#7A540C] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{result.disclaimer}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
