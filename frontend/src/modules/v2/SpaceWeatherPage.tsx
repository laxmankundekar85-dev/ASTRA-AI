import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RefreshCw, Sun } from "lucide-react";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

export function SpaceWeatherPage() {
  const [sw, setSw] = useState<any>(null);
  const [donki, setDonki] = useState<Array<any>>([]);

  const load = () => {
    astraApi.getSpaceWeatherLive().then((r) => setSw(r));
    astraApi.getLiveSpace().then((r: any) => setDonki(r.donki?.flares || []));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sun className="w-6 h-6 text-[#E5AD43]" />
            Space Weather & Geomagnetic Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Live NOAA SWPC Planetary Kp-index, solar wind, aurora oval boundary & NASA DONKI solar flares
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceBadge mode={sw?.data_mode || "LIVE"} />
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2878C7] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync SWPC
          </button>
        </div>
      </div>

      {sw && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel p-4">
              <div className="text-[11px] text-[#536579]">Latest Planetary Kp</div>
              <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">{sw.latest_kp}</div>
              <div className="text-[10px] text-[#536579]">{sw.storm_scale}</div>
            </div>
            <div className="glass-panel p-4">
              <div className="text-[11px] text-[#536579]">Aurora Equatorward Limit</div>
              <div className="text-2xl font-display font-bold text-[#20A69A] mt-1">
                {sw.aurora_equatorward_lat_deg}° Lat
              </div>
            </div>
            <div className="glass-panel p-4">
              <div className="text-[11px] text-[#536579]">Solar Wind Speed</div>
              <div className="text-2xl font-display font-bold text-[#172B43] mt-1">{sw.solar_wind_kms} km/s</div>
            </div>
            <div className="glass-panel-gold p-4">
              <div className="text-[11px] text-[#536579]">LEO Drag & Comms Risk</div>
              <div className="text-lg font-display font-bold text-[#9E6E12] mt-1">{sw.leo_drag_and_comms_risk}</div>
            </div>
          </div>

          <div className="glass-panel p-5">
            <h2 className="text-sm font-display font-bold text-[#172B43] mb-3">
              NOAA SWPC Planetary K-Index Timeline ({sw.source_name})
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sw.kp_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="time" stroke="#536579" fontSize={10} />
                  <YAxis domain={[0, 9]} stroke="#536579" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                  <Area type="monotone" dataKey="kp" stroke="#E5AD43" fill="#E5AD43" fillOpacity={0.25} name="Kp Index" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {donki.length > 0 && (
        <div className="glass-panel p-5">
          <h2 className="text-sm font-display font-bold text-[#172B43] mb-3">Recent NASA DONKI Solar Flares</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {donki.map((f) => (
              <div key={f.flr_id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="font-bold text-[#D95C63]">Class {f.class_type}</div>
                <div className="text-[#172B43] mt-0.5">{f.source_location || "Solar Disk"}</div>
                <div className="text-[10px] text-[#536579] mt-0.5">{f.peak_time}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
