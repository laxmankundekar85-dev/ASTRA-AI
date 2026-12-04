import { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Radio } from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

const TARGETS = [
  { name: "Mumbai Coastal AOI", lat: 19.076, lon: 72.8777 },
  { name: "Bhadla Solar Park", lat: 27.5396, lon: 71.9153 },
  { name: "Brahmaputra Floodplain", lat: 26.14, lon: 91.73 },
  { name: "California Central Valley", lat: 36.7378, lon: -119.7871 },
];

export function MissionPlannerPage() {
  const [catalog, setCatalog] = useState<Array<any>>([]);
  const [noradId, setNoradId] = useState("40697");
  const [target, setTarget] = useState(TARGETS[0]);
  const [plan, setPlan] = useState<any>(null);

  const runPlan = async (satId = noradId, tgt = target) => {
    const res = await astraApi.createMissionPlan({
      norad_id: satId,
      target_name: tgt.name,
      target_lat: tgt.lat,
      target_lon: tgt.lon,
    });
    setPlan(res);
  };

  useEffect(() => {
    astraApi.getOrbitalCatalog().then((res: any) => setCatalog(res.objects || []));
    runPlan();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-[#20A69A]" />
            Autonomous Satellite Mission Planner & Acquisition Optimizer
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            SGP4 pass scheduling, Open-Meteo cloud-cover acquisition scoring & ground-station downlink windows
          </p>
        </div>
        <ProvenanceBadge mode="SIMULATED" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Target & Asset Selection</h2>
          <div>
            <label className="block text-xs font-medium text-[#536579] mb-1">Imaging Satellite</label>
            <select
              value={noradId}
              onChange={(e) => setNoradId(e.target.value)}
              className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
            >
              {catalog.map((o) => (
                <option key={o.norad_id} value={o.norad_id}>
                  {o.name} ({o.norad_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#536579] mb-1">Observation Target</label>
            <div className="space-y-1.5">
              {TARGETS.map((t) => (
                <button
                  key={t.name}
                  onClick={() => setTarget(t)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition ${
                    target.name === t.name
                      ? "bg-[#2878C7] text-white border-[#0868C5] font-semibold"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => runPlan(noradId, target)}
            className="w-full py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
          >
            Optimize Observation Window
          </button>
        </div>

        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          {plan && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Acquisition Score</div>
                  <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                    {plan.acquisition_feasibility_score}/100
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Target Cloud Cover</div>
                  <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">
                    {plan.cloud_cover_pct}%
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Best Imaging Pass</div>
                  <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                    T+{plan.best_imaging_window?.minute_offset ?? "--"} min
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Battery / Storage</div>
                  <div className="text-sm font-display font-bold text-[#20A69A] mt-1">
                    {plan.battery_soc_pct}% • {plan.storage_free_gb} GB
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-[#172B43] mb-2 flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-[#2878C7]" />
                  Ground-Station Visibility Windows
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {(plan.ground_station_passes || []).map((gs: any) => (
                    <div key={gs.station} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                      <div className="font-semibold text-[#172B43]">{gs.station}</div>
                      <div className="text-[#536579] mt-1">
                        Pass: T+{gs.pass_minute}m • {gs.ground_range_km} km
                      </div>
                      <div className={`mt-1 font-bold flex items-center gap-1 ${gs.visible ? "text-[#269B70]" : "text-[#8291A3]"}`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {gs.visible ? "Downlink Visible" : "Out of Horizon"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <GeoIntelMap
                heightClass="h-[240px]"
                center={[plan.target_lon, plan.target_lat]}
                zoom={2.2}
                markers={[
                  {
                    id: "target",
                    title: plan.target_name,
                    subtitle: `Score ${plan.acquisition_feasibility_score}/100 • Cloud ${plan.cloud_cover_pct}%`,
                    latitude: plan.target_lat,
                    longitude: plan.target_lon,
                    color: "#269B70",
                  },
                  ...(plan.ground_track || []).map((pt: any, idx: number) => ({
                    id: `mgt-${idx}`,
                    title: `${plan.satellite} (+${pt.minute_offset}m)`,
                    subtitle: `Alt ${pt.altitude_km} km`,
                    latitude: pt.latitude,
                    longitude: pt.longitude,
                    color: "#2878C7",
                  })),
                ]}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
