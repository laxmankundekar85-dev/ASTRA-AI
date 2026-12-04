import { useEffect, useState } from "react";
import { Waves } from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

export function OceanPage() {
  const [data, setData] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<string>("arabian_sea");

  const loadBasin = async (id: string) => {
    setSelectedId(id);
    const res = await astraApi.getOceanIntelligence(id);
    setData(res);
  };

  useEffect(() => {
    loadBasin("arabian_sea");
  }, []);

  const basins: Array<any> = data?.basins || [];
  const sel = data?.selected;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Waves className="w-6 h-6 text-[#20A69A]" />
            Ocean & Coastal Intelligence
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Sea surface temperature (SST), chlorophyll-a algal blooms, coastal erosion & marine heatwave monitoring
          </p>
        </div>
        <ProvenanceBadge mode={data?.data_mode || "DEMO"} />
      </div>

      <div className="flex flex-wrap gap-2">
        {basins.map((b) => (
          <button
            key={b.id}
            onClick={() => loadBasin(b.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              selectedId === b.id
                ? "bg-[#2878C7] text-white border-[#0868C5]"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      {sel && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579]">Sea Surface Temp (SST)</div>
            <div className="text-2xl font-display font-bold text-[#0868C5] mt-1">{sel.sst_c} °C</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579]">Chlorophyll-a</div>
            <div className="text-2xl font-display font-bold text-[#20A69A] mt-1">{sel.chl} mg/m³</div>
          </div>
          <div className="glass-panel p-4">
            <div className="text-[11px] text-[#536579]">Coastal Erosion</div>
            <div className="text-2xl font-display font-bold text-[#172B43] mt-1">{sel.erosion_m_yr} m/yr</div>
          </div>
          <div className="glass-panel-gold p-4">
            <div className="text-[11px] text-[#536579]">Anomaly Flag</div>
            <div className="text-sm font-display font-bold text-[#9E6E12] mt-1">{sel.anomaly}</div>
          </div>
        </div>
      )}

      <div className="glass-panel p-5">
        <h2 className="text-sm font-display font-bold text-[#172B43] mb-3">Global Ocean & Coastal Monitoring Map</h2>
        <GeoIntelMap
          heightClass="h-[340px]"
          center={sel ? [sel.lon, sel.lat] : [75, 12]}
          zoom={2.4}
          onMarkerClick={(m) => loadBasin(String(m.id))}
          markers={basins.map((b) => ({
            id: b.id,
            title: b.name,
            subtitle: `SST ${b.sst_c}°C • Chl ${b.chl} mg/m³ (${b.anomaly})`,
            latitude: b.lat,
            longitude: b.lon,
            color: b.sst_c >= 29.5 ? "#D95C63" : "#20A69A",
          }))}
        />
      </div>
    </div>
  );
}
