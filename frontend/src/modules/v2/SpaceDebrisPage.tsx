import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Orbit, ShieldAlert } from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

export function SpaceDebrisPage() {
  const [catalog, setCatalog] = useState<Array<any>>([]);
  const [catMode, setCatMode] = useState("DEMO");
  const [primary, setPrimary] = useState("25544");
  const [secondary, setSecondary] = useState("34602");
  const [dv, setDv] = useState(0);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    astraApi.getOrbitalCatalog().then((res: any) => {
      setCatalog(res.objects || []);
      setCatMode(res.data_mode || "DEMO");
    });
    runScreen("25544", "34602", 0);
  }, []);

  const runScreen = async (p1 = primary, p2 = secondary, burn = dv) => {
    const res = await astraApi.screenConjunction({
      primary_norad: p1,
      secondary_norad: p2,
      avoidance_dv_ms: burn,
    });
    setResult(res);
  };

  const primaryObj = catalog.find((o) => o.norad_id === primary);
  const secondaryObj = catalog.find((o) => o.norad_id === secondary);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Orbit className="w-6 h-6 text-[#2878C7]" />
            Space Debris Intelligence & SGP4 Conjunction Screening
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            CelesTrak GP TLE ingestion + real SGP4 orbital propagation & avoidance Δv simulation
          </p>
        </div>
        <ProvenanceBadge mode={catMode} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Conjunction & Avoidance Parameters</h2>
          <div>
            <label className="block text-xs font-medium text-[#536579] mb-1">Primary Asset</label>
            <select
              value={primary}
              onChange={(e) => setPrimary(e.target.value)}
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
            <label className="block text-xs font-medium text-[#536579] mb-1">Secondary / Debris Object</label>
            <select
              value={secondary}
              onChange={(e) => setSecondary(e.target.value)}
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
            <div className="flex justify-between text-xs text-[#536579] mb-1">
              <span>Avoidance Burn Δv (m/s)</span>
              <span className="font-mono font-bold text-[#0868C5]">{dv} m/s</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.25}
              value={dv}
              onChange={(e) => setDv(Number(e.target.value))}
              className="w-full accent-[#2878C7]"
            />
          </div>
          <button
            onClick={() => runScreen(primary, secondary, dv)}
            className="w-full py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
          >
            Run SGP4 Conjunction Screening
          </button>
        </div>

        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          {result && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Min Miss Distance</div>
                  <div className="text-xl font-display font-bold text-[#0868C5] mt-1">
                    {result.min_miss_distance_km} km
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Time to TCA</div>
                  <div className="text-xl font-display font-bold text-[#172B43] mt-1">
                    T+{result.tca_minutes} min
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Relative Velocity</div>
                  <div className="text-xl font-display font-bold text-[#20A69A] mt-1">
                    {result.relative_velocity_kms} km/s
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Screening Tier</div>
                  <div className="text-sm font-display font-bold text-[#E5AD43] mt-1">{result.risk_tier}</div>
                </div>
              </div>

              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                    <XAxis dataKey="minute" stroke="#536579" fontSize={10} tickFormatter={(v) => `+${v}m`} />
                    <YAxis stroke="#536579" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                    <Line type="monotone" dataKey="miss_distance_km" stroke="#2878C7" strokeWidth={2.5} name="Separation (km)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="p-3 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/40 text-[11px] text-[#7A540C] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{result.disclaimer}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* SGP4 Ground Tracks */}
      <div className="glass-panel p-5">
        <h2 className="text-sm font-display font-bold text-[#172B43] mb-3">
          SGP4 90-Minute Propagated Ground Tracks
        </h2>
        <GeoIntelMap
          heightClass="h-[280px]"
          center={[0, 15]}
          zoom={1.2}
          markers={[
            ...(primaryObj?.track || []).filter((_: any, i: number) => i % 2 === 0).map((pt: any, idx: number) => ({
              id: `p1-${idx}`,
              title: `${primaryObj.name} (+${pt.minute_offset}m)`,
              subtitle: `Alt ${pt.altitude_km} km • ${pt.velocity_kms} km/s`,
              latitude: pt.latitude,
              longitude: pt.longitude,
              color: "#2878C7",
            })),
            ...(secondaryObj?.track || []).filter((_: any, i: number) => i % 2 === 0).map((pt: any, idx: number) => ({
              id: `p2-${idx}`,
              title: `${secondaryObj.name} (+${pt.minute_offset}m)`,
              subtitle: `Alt ${pt.altitude_km} km • ${pt.velocity_kms} km/s`,
              latitude: pt.latitude,
              longitude: pt.longitude,
              color: "#D95C63",
            })),
          ]}
        />
      </div>
    </div>
  );
}
