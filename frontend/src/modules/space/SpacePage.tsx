import { useEffect, useState } from "react";
import { Orbit, Radio, RefreshCw } from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ModelPredictionResponse } from "../../types/astra";

export function SpacePage() {
  const [catalog, setCatalog] = useState<{ objects: any[]; events: any[] }>({ objects: [], events: [] });
  const [liveSpace, setLiveSpace] = useState<any>(null);
  const [form, setForm] = useState({
    altitude_km: 550,
    inclination_deg: 53.2,
    miss_distance_km: 1.8,
    position_uncertainty_km: 0.9,
    relative_velocity_kms: 11.4,
    lunar_seed: 19,
  });
  const [result, setResult] = useState<ModelPredictionResponse<any> | null>(null);

  const loadLive = () => {
    astraApi.getLiveSpace().then((res) => setLiveSpace(res)).catch(() => {});
  };

  useEffect(() => {
    astraApi.getSpaceCatalog().then((res: any) => setCatalog(res));
    loadLive();
    runAnalysis();
  }, []);

  const runAnalysis = async () => {
    const res = (await astraApi.analyzeSpace(form)) as ModelPredictionResponse<any>;
    setResult(res);
  };

  const iss = liveSpace?.iss;
  const flares = liveSpace?.donki?.flares || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Orbit className="w-6 h-6 text-[#2878C7]" />
            Space Intelligence — Live ISS Tracking, Space Weather & Lunar CV
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Real-time ISS telemetry, NASA DONKI solar flares, conjunction risk proxy, and Chandrayaan-scale lunar boulder CV
          </p>
        </div>
        <button
          onClick={loadLive}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Live Space Feeds
        </button>
      </div>

      {/* Live ISS Telemetry Strip */}
      {iss && (
        <div className="glass-panel-emerald p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#269B70]/15 text-[#1D7D59]">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#172B43] flex items-center gap-2">
                <span>International Space Station (ISS) Live Telemetry</span>
                <ProvenanceBadge mode="LIVE" />
              </div>
              <div className="text-xs font-mono text-[#536579] mt-0.5">
                Lat: {iss.latitude}° • Lon: {iss.longitude}° • Alt: {iss.altitude_km} km • Speed: {iss.velocity_kmh} km/h ({iss.visibility})
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5 space-y-3.5">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Orbital & Lunar Analysis Parameters</h2>
          {[
            ["Orbital Altitude (km)", "altitude_km", 250, 2000, 25],
            ["Inclination (°)", "inclination_deg", 0, 110, 1],
            ["Miss Distance Proxy (km)", "miss_distance_km", 0.2, 10, 0.2],
            ["Ephemeris Sigma (km)", "position_uncertainty_km", 0.2, 5, 0.1],
            ["Lunar Tile Seed", "lunar_seed", 1, 100, 1],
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
          <button
            onClick={runAnalysis}
            className="w-full py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white font-semibold text-xs shadow-sm transition"
          >
            Run Orbital & Lunar CV Pipeline
          </button>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {result && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="glass-panel p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <h3 className="font-display font-bold text-[#172B43]">Educational Conjunction Estimate</h3>
                  <ProvenanceBadge mode="SIMULATED" />
                </div>
                <div className="text-xl font-display font-bold text-[#0868C5]">
                  {result.prediction.conjunction_risk.risk_tier}
                </div>
                <div className="text-[#172B43]">
                  Proxy Pc:{" "}
                  <span className="font-mono font-semibold">
                    {result.prediction.conjunction_risk.estimated_probability_proxy}
                  </span>
                </div>
                <div className="text-[#536579]">
                  Orbit Velocity: {result.prediction.orbit.orbital_velocity_kms} km/s • Period:{" "}
                  {result.prediction.orbit.orbital_period_min} min
                </div>
                <p className="text-[11px] text-[#7A540C] bg-[#E5AD43]/15 border border-[#E5AD43]/40 rounded-lg p-2 mt-1">
                  {result.prediction.conjunction_risk.disclaimer}
                </p>
              </div>

              <div className="glass-panel p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <h3 className="font-display font-bold text-[#172B43]">Lunar Surface Boulder & Scarp CV</h3>
                  <ProvenanceBadge mode="DEMO" />
                </div>
                <div className="text-xl font-display font-bold text-[#20A69A]">
                  {result.prediction.lunar_analysis.detected_boulder_candidates} Boulder Candidates
                </div>
                <div className="text-[#172B43]">
                  Regolith Edge Density: {result.prediction.lunar_analysis.regolith_edge_density}
                </div>
                <div className="text-[#172B43]">
                  Landslide Susceptibility: {result.prediction.lunar_analysis.lunar_landslide_susceptibility}
                </div>
                <p className="text-[11px] text-[#536579] pt-1">
                  {result.prediction.lunar_analysis.tile_resolution_note}
                </p>
              </div>
            </div>
          )}

          <div className="glass-panel p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold text-[#172B43]">
                Live NASA DONKI Solar Flares & Ground Track
              </h3>
              <ProvenanceBadge mode={flares.length ? "LIVE" : "DEMO"} />
            </div>
            {flares.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {flares.slice(0, 3).map((f: any) => (
                  <div key={f.flr_id} className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                    <div className="font-bold text-[#E5AD43]">Class {f.class_type}</div>
                    <div className="text-[11px] text-[#172B43]">{f.source_location || "Solar Disk"}</div>
                    <div className="text-[10px] text-[#536579]">{f.peak_time?.slice(0, 16)}</div>
                  </div>
                ))}
              </div>
            )}

            {result?.prediction?.orbit?.ground_track && (
              <GeoIntelMap
                heightClass="h-[220px]"
                center={iss ? [iss.longitude, iss.latitude] : [0, 15]}
                zoom={1.2}
                markers={[
                  ...(iss
                    ? [
                        {
                          id: "iss-live",
                          title: "ISS (LIVE)",
                          subtitle: `Alt ${iss.altitude_km} km • ${iss.velocity_kmh} km/h`,
                          latitude: iss.latitude,
                          longitude: iss.longitude,
                          color: "#269B70",
                        },
                      ]
                    : []),
                  ...(result.prediction.orbit.ground_track as any[])
                    .filter((_, i) => i % 3 === 0)
                    .map((pt, idx) => ({
                      id: `gt-${idx}`,
                      title: `Orbital Step ${pt.step}`,
                      subtitle: `${pt.latitude}°, ${pt.longitude}° (SIMULATED)`,
                      latitude: pt.latitude,
                      longitude: pt.longitude,
                      color: "#2878C7",
                    })),
                ]}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
