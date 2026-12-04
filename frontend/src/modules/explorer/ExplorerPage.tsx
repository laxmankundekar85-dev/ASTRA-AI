import { useEffect, useState } from "react";
import { Compass, Sparkles } from "lucide-react";
import { SOLAR_SYSTEM_PLANETS, SolarSystem3D, PlanetInfo } from "../../globe/SolarSystem3D";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { astraApi } from "../../services/api";

export function ExplorerPage() {
  const [selected, setSelected] = useState<PlanetInfo>(SOLAR_SYSTEM_PLANETS[2]);
  const [apod, setApod] = useState<any>(null);
  const [neos, setNeos] = useState<Array<any>>([]);

  useEffect(() => {
    astraApi.getLiveSpace().then((res: any) => {
      if (res.apod) setApod(res.apod);
      if (res.neows?.neos) setNeos(res.neows.neos);
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Compass className="w-6 h-6 text-[#2878C7]" />
            3D Space Explorer — Solar System, NASA APOD & Near-Earth Asteroids
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Interactive 3D planetary simulation paired with live NASA Astronomy Picture of the Day & NeoWs feed
          </p>
        </div>
        <ProvenanceBadge mode={apod ? "LIVE" : "SIMULATED"} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel p-3">
          <ErrorBoundary fallbackTitle="3D Solar System Recovery">
            <SolarSystem3D selectedPlanet={selected} onSelectPlanet={setSelected} />
          </ErrorBoundary>
        </div>

        <div className="glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-display font-bold text-[#172B43]">{selected.name}</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#2878C7]/12 border border-[#2878C7]/30 text-[11px] font-semibold text-[#0868C5]">
              {selected.type}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Orbital Period</div>
              <div className="text-[#172B43] font-semibold mt-0.5">{selected.orbitDays}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Relative Scale</div>
              <div className="text-[#172B43] font-semibold mt-0.5">{selected.radius} u</div>
            </div>
          </div>

          <p className="text-xs text-[#536579] leading-relaxed">{selected.highlights}</p>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#536579] mb-2">
              Quick Select Body
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SOLAR_SYSTEM_PLANETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => setSelected(p)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-medium border transition ${
                    selected.name === p.name
                      ? "bg-[#2878C7] border-[#0868C5] text-white"
                      : "bg-[#F7F9FC] border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7]"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live NASA APOD + NeoWs Flyby Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {apod ? (
          <div className="glass-panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E5AD43]" />
                NASA Astronomy Picture of the Day ({apod.date || "Latest"})
              </h3>
              <ProvenanceBadge mode="LIVE" />
            </div>
            {apod.media_type === "image" ? (
              <img
                src={apod.url}
                alt={apod.title}
                className="w-full h-52 object-cover rounded-xl border border-[#D8E1EB]"
              />
            ) : (
              <a
                href={apod.url}
                target="_blank"
                rel="noreferrer"
                className="block p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-semibold text-[#2878C7] hover:underline"
              >
                Open NASA APOD Media ({apod.media_type || "external link"}) →
              </a>
            )}
            <div className="text-sm font-semibold text-[#172B43]">{apod.title}</div>
            <p className="text-xs text-[#536579] leading-relaxed line-clamp-4">{apod.explanation}</p>
          </div>
        ) : (
          <div className="glass-panel p-5 space-y-2">
            <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E5AD43]" />
              NASA Astronomy Picture of the Day
            </h3>
            <p className="text-xs text-[#536579]">
              Loading or rate-limited on NASA APOD public endpoint; Solar System 3D & NeoWs telemetry remain active.
            </p>
          </div>
        )}

        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-bold text-[#172B43]">
              Live NASA NeoWs — Near-Earth Asteroid Approaches
            </h3>
            <ProvenanceBadge mode={neos.length ? "LIVE" : "DEMO"} />
          </div>
          {neos.length === 0 ? (
            <p className="text-xs text-[#536579]">Fetching live Near-Earth Object approach telemetry from NASA JPL...</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {neos.map((n: any) => (
                <div key={n.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#172B43]">{n.name}</div>
                    <div className="text-[11px] text-[#536579]">
                      Miss: {Math.round(Number(n.miss_distance_km || 0)).toLocaleString()} km • Speed:{" "}
                      {Math.round(Number(n.velocity_kph || 0)).toLocaleString()} km/h
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      n.hazardous ? "bg-[#D95C63]/15 text-[#D95C63]" : "bg-[#269B70]/15 text-[#1D7D59]"
                    }`}
                  >
                    {n.hazardous ? "PHA" : "Nominal"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
