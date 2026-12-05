import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  RefreshCw,
  Satellite,
  Sparkles,
} from "lucide-react";
import { SOLAR_SYSTEM_PLANETS, SolarSystem3D, PlanetInfo } from "../../globe/SolarSystem3D";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { generateAstraReport } from "../../utils/generateAstraReport";
import {
  fetchLiveSpaceFeeds,
  fetchNasaImageLibrary,
  type NasaApodItem,
  type NasaLibraryImage,
  type NeoObject,
} from "./explorerLiveApi";

export function ExplorerPage() {
  const [selectedPlanet, setSelectedPlanet] = useState<PlanetInfo>(SOLAR_SYSTEM_PLANETS[2]);
  const [selectedNeo, setSelectedNeo] = useState<NeoObject | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const [apod, setApod] = useState<NasaApodItem | null>(null);
  const [libraryImg, setLibraryImg] = useState<NasaLibraryImage | null>(null);
  const [imageryLoading, setImageryLoading] = useState(false);
  const [preferApod, setPreferApod] = useState(true);

  const [neos, setNeos] = useState<NeoObject[]>([]);
  const [neowsStatus, setNeowsStatus] = useState<"loading" | "live" | "error">("loading");

  const loadSpaceFeeds = useCallback(async () => {
    setNeowsStatus("loading");
    const res = await fetchLiveSpaceFeeds();
    setApod(res.apod);
    setNeos(res.neos);
    setNeowsStatus(res.neowsStatus);
    if (!res.apod) {
      setPreferApod(false);
    }
  }, []);

  useEffect(() => {
    loadSpaceFeeds();
  }, [loadSpaceFeeds]);

  const activeBodyQuery = selectedNeo ? selectedNeo.name : selectedPlanet.name;

  // Automatically fetch NASA Image & Video Library imagery whenever APOD is unavailable or user selects a body/asteroid
  useEffect(() => {
    let cancelled = false;
    setImageryLoading(true);
    fetchNasaImageLibrary(activeBodyQuery)
      .then((img) => {
        if (!cancelled && img) {
          setLibraryImg(img);
        }
      })
      .catch(() => {
        // Keep previous imagery if request fails
      })
      .finally(() => {
        if (!cancelled) setImageryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBodyQuery]);

  const handleSelectPlanet = (planet: PlanetInfo) => {
    setSelectedNeo(null);
    setSelectedPlanet(planet);
    setPreferApod(false);
    setFocusTrigger((c) => c + 1);
  };

  const handleSelectNeo = (neo: NeoObject) => {
    setSelectedNeo(neo);
    setPreferApod(false);
    setFocusTrigger((c) => c + 1);
  };

  const handleExportPdf = () => {
    const phaCount = neos.filter((n) => n.hazardous).length;
    generateAstraReport({
      moduleName: "3D Space Explorer & NEO Observatory",
      reportTitle: "Solar System Telemetry & Live NASA NeoWs Close-Approach Briefing",
      statusLabel: phaCount > 0 ? `${phaCount} PHA TRACKED` : "NOMINAL ORBITAL WATCH",
      location: selectedNeo ? `NEO ${selectedNeo.name}` : `Planetary Target: ${selectedPlanet.name}`,
      providers: [
        "NASA NeoWs (Live NEOs)",
        apod && preferApod ? "NASA APOD" : "NASA Image & Video Library",
        "3D Orbital Engine (Three.js / R3F)",
      ],
      kpis: [
        {
          label: "Active Target",
          value: selectedNeo ? selectedNeo.name : selectedPlanet.name,
          sub: selectedNeo
            ? selectedNeo.hazardous
              ? "Potentially Hazardous Asteroid"
              : "Nominal NEO"
            : `${selectedPlanet.type} • ${selectedPlanet.distanceAu}`,
        },
        {
          label: "Live NEOs Tracked",
          value: String(neos.length),
          sub: `${phaCount} Potentially Hazardous`,
        },
        {
          label: selectedNeo ? "Closest Miss Distance" : "Orbital Velocity",
          value: selectedNeo
            ? `${selectedNeo.missDistanceLunar.toFixed(2)} LD`
            : selectedPlanet.orbitalVelocityKps,
          sub: selectedNeo
            ? `${Math.round(selectedNeo.missDistanceKm).toLocaleString()} km`
            : `Period: ${selectedPlanet.orbitDays}`,
        },
        {
          label: selectedNeo ? "Relative Speed" : "Mean Surface Temp",
          value: selectedNeo ? `${selectedNeo.velocityKps.toFixed(2)} km/s` : selectedPlanet.meanTempC,
          sub: selectedNeo
            ? `${Math.round(selectedNeo.velocityKph).toLocaleString()} km/h`
            : `Gravity: ${selectedPlanet.surfaceGravityMs2}`,
        },
      ],
      tables: [
        {
          title: "Live NASA NeoWs Close-Approach Feed",
          head: [
            "Asteroid",
            "Est. Diameter (m)",
            "Miss Distance (LD / km)",
            "Velocity (km/s | km/h)",
            "Close Approach Date",
            "Hazard Flag",
          ],
          body: neos.map((n) => [
            n.name,
            n.diameterMinM != null && n.diameterMaxM != null
              ? `${Math.round(n.diameterMinM)}–${Math.round(n.diameterMaxM)} m`
              : n.absoluteMagnitudeH != null
              ? `H ${n.absoluteMagnitudeH}`
              : "N/A",
            `${n.missDistanceLunar.toFixed(2)} LD (${Math.round(n.missDistanceKm).toLocaleString()} km)`,
            `${n.velocityKps.toFixed(2)} km/s | ${Math.round(n.velocityKph).toLocaleString()} km/h`,
            n.closeApproachDate,
            n.hazardous ? "PHA (Hazardous)" : "Nominal",
          ]),
        },
        {
          title: `Selected Planetary Telemetry — ${selectedPlanet.name}`,
          head: ["Parameter", "Value"],
          body: [
            ["Body Type", selectedPlanet.type],
            ["Distance from Sun", selectedPlanet.distanceAu],
            ["Orbital Period", selectedPlanet.orbitDays],
            ["Orbital Velocity", selectedPlanet.orbitalVelocityKps],
            ["Surface Gravity", selectedPlanet.surfaceGravityMs2],
            ["Mean Temperature", selectedPlanet.meanTempC],
            ["Known Moons", selectedPlanet.knownMoons],
            ["Atmosphere Composition", selectedPlanet.atmosphere],
          ],
        },
      ],
      advisoryTitle: "Planetary & Orbital Highlights",
      advisoryText: selectedPlanet.highlights,
      filenamePrefix: "astra-space-explorer-neo",
    });
  };

  const showingApod = Boolean(apod && preferApod);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Compass className="w-6 h-6 text-[#2878C7]" />
            3D Space Explorer — Solar System & Near-Earth Asteroid Observatory
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Interactive 3D orbital observatory with 680-body Asteroid Belt, live NASA NeoWs flyby trajectories & NASA Image Library
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSpaceFeeds}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F7F9FC] border border-[#D8E1EB] text-[#172B43] hover:border-[#2878C7] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${neowsStatus === "loading" ? "animate-spin" : ""}`} />
            Sync NeoWs
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#172B43] text-white hover:bg-[#2878C7] transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            Export Briefing PDF
          </button>
          <ProvenanceBadge mode={neowsStatus === "live" ? "LIVE" : "SIMULATED"} />
        </div>
      </div>

      {/* Main 3D Canvas + Right-Hand Scientific Telemetry Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel p-3">
          <ErrorBoundary fallbackTitle="3D Solar System Recovery">
            <SolarSystem3D
              selectedPlanet={selectedPlanet}
              selectedNeo={selectedNeo}
              neos={neos}
              focusTrigger={focusTrigger}
              onSelectPlanet={handleSelectPlanet}
              onSelectNeo={handleSelectNeo}
            />
          </ErrorBoundary>
        </div>

        <div className="glass-panel p-5 space-y-4">
          {selectedNeo ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#536579]">
                    Live Near-Earth Asteroid Telemetry
                  </div>
                  <h2 className="text-lg font-display font-bold text-[#172B43] mt-0.5">
                    {selectedNeo.name}
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    selectedNeo.hazardous
                      ? "bg-[#D95C63]/15 border-[#D95C63]/40 text-[#B4232C]"
                      : "bg-[#269B70]/15 border-[#269B70]/40 text-[#1D7D59]"
                  }`}
                >
                  {selectedNeo.hazardous ? "PHA Hazardous" : "Nominal NEO"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Estimated Diameter</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">
                    {selectedNeo.diameterMinM != null && selectedNeo.diameterMaxM != null
                      ? `${Math.round(selectedNeo.diameterMinM)} – ${Math.round(selectedNeo.diameterMaxM)} m`
                      : selectedNeo.absoluteMagnitudeH != null
                      ? `H = ${selectedNeo.absoluteMagnitudeH} mag`
                      : "Telemetry Pending"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Close Approach Date</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">
                    {selectedNeo.closeApproachDate}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Relative Velocity</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">
                    {selectedNeo.velocityKps.toFixed(2)} km/s
                  </div>
                  <div className="text-[10px] text-[#536579]">
                    {Math.round(selectedNeo.velocityKph).toLocaleString()} km/h
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Miss Distance</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">
                    {selectedNeo.missDistanceLunar.toFixed(2)} LD
                  </div>
                  <div className="text-[10px] text-[#536579]">
                    {Math.round(selectedNeo.missDistanceKm).toLocaleString()} km
                  </div>
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  selectedNeo.hazardous
                    ? "bg-[#D95C63]/10 border-[#D95C63]/30 text-[#7A1B22]"
                    : "bg-[#269B70]/10 border-[#269B70]/30 text-[#145A40]"
                }`}
              >
                {selectedNeo.hazardous ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D95C63]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#269B70]" />
                )}
                <div>
                  <span className="font-semibold">
                    {selectedNeo.hazardous
                      ? "Potentially Hazardous Asteroid (PHA):"
                      : "Nominal Close Approach:"}
                  </span>{" "}
                  {selectedNeo.hazardous
                    ? "Minimum Orbit Intersection Distance (MOID) <= 0.05 AU; tracked continuously by NASA JPL CNEOS."
                    : "Trajectory passes safely outside planetary hazard corridor."}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSelectPlanet(selectedPlanet)}
                className="w-full py-2 rounded-xl text-xs font-semibold bg-[#F7F9FC] border border-[#D8E1EB] text-[#2878C7] hover:border-[#2878C7] transition"
              >
                ← Return to {selectedPlanet.name} Planetary Telemetry
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#536579]">
                    Planetary Telemetry Inspector
                  </div>
                  <h2 className="text-lg font-display font-bold text-[#172B43]">
                    {selectedPlanet.name}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#2878C7]/12 border border-[#2878C7]/30 text-[11px] font-semibold text-[#0868C5]">
                  {selectedPlanet.type}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Distance from Sun</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.distanceAu}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Orbital Period</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.orbitDays}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Orbital Velocity</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.orbitalVelocityKps}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Surface Gravity</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.surfaceGravityMs2}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Mean Temp</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.meanTempC}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[11px] text-[#536579]">Known Moons</div>
                  <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.knownMoons}</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs">
                <div className="text-[11px] text-[#536579]">Atmosphere Composition</div>
                <div className="text-[#172B43] font-semibold mt-0.5">{selectedPlanet.atmosphere}</div>
              </div>

              <p className="text-xs text-[#536579] leading-relaxed">{selectedPlanet.highlights}</p>
            </>
          )}

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#536579] mb-2">
              Quick Select Body
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SOLAR_SYSTEM_PLANETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handleSelectPlanet(p)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-medium border transition ${
                    !selectedNeo && selectedPlanet.name === p.name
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

      {/* Live NASA Imagery (APOD + Dynamic NASA Image Library) & Live NASA NeoWs Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E5AD43]" />
              {showingApod
                ? `NASA Astronomy Picture of the Day (${apod?.date || "Latest"})`
                : `NASA Image Library — ${activeBodyQuery}`}
            </h3>
            <div className="flex items-center gap-2">
              {apod && !showingApod && (
                <button
                  type="button"
                  onClick={() => setPreferApod(true)}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[#F7F9FC] border border-[#D8E1EB] text-[#2878C7] hover:border-[#2878C7]"
                >
                  Show Today's APOD
                </button>
              )}
              <ProvenanceBadge mode="LIVE" />
            </div>
          </div>

          {showingApod && apod ? (
            <>
              {apod.media_type === "image" ? (
                <img
                  src={apod.url}
                  alt={apod.title}
                  className="w-full h-56 object-cover rounded-xl border border-[#D8E1EB]"
                />
              ) : (
                <a
                  href={apod.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-semibold text-[#2878C7] hover:underline"
                >
                  Open NASA APOD Media ({apod.media_type || "external link"})
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <div className="text-sm font-semibold text-[#172B43]">{apod.title}</div>
              <p className="text-xs text-[#536579] leading-relaxed line-clamp-4">{apod.explanation}</p>
            </>
          ) : libraryImg ? (
            <>
              <div className="relative">
                <img
                  src={libraryImg.imageUrl}
                  alt={libraryImg.title}
                  className="w-full h-56 object-cover rounded-xl border border-[#D8E1EB]"
                />
                {imageryLoading && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px]">
                    Updating…
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#536579]">
                <span className="font-semibold text-[#172B43] text-sm">{libraryImg.title}</span>
                <span>
                  ID: <code className="font-mono text-[#0868C5]">{libraryImg.nasaId}</code> • {libraryImg.dateCreated}
                </span>
              </div>
              <p className="text-xs text-[#536579] leading-relaxed line-clamp-4">{libraryImg.description}</p>
            </>
          ) : (
            <div className="h-56 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-center text-xs text-[#536579]">
              Fetching live NASA imagery for {activeBodyQuery}...
            </div>
          )}
        </div>

        {/* Live NASA NeoWs Feed */}
        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
              <Satellite className="w-4 h-4 text-[#2878C7]" />
              Live NASA NeoWs — Near-Earth Asteroid Approaches
            </h3>
            <ProvenanceBadge mode={neowsStatus === "live" ? "LIVE" : "DEMO"} />
          </div>

          {neowsStatus === "loading" && neos.length === 0 ? (
            <p className="text-xs text-[#536579]">
              Fetching live Near-Earth Object approach telemetry from NASA JPL...
            </p>
          ) : neos.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs text-[#536579] flex items-center justify-between">
              <span>Live NeoWs feed temporarily unavailable.</span>
              <button
                type="button"
                onClick={loadSpaceFeeds}
                className="px-2.5 py-1 rounded-lg bg-[#2878C7] text-white font-semibold"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {neos.map((n, idx) => {
                const isSelected = selectedNeo?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleSelectNeo(n)}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition ${
                      isSelected
                        ? "bg-[#2878C7]/10 border-[#2878C7] ring-1 ring-[#2878C7]/30"
                        : "bg-[#F7F9FC] border-[#D8E1EB] hover:border-[#2878C7]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#172B43] flex items-center gap-1.5">
                        <span>{n.name}</span>
                        {idx < 6 && (
                          <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-[#0868C5] text-[9px] font-semibold">
                            3D Flyby
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#536579] mt-0.5">
                        Miss: {n.missDistanceLunar.toFixed(2)} LD ({Math.round(n.missDistanceKm).toLocaleString()} km) •{" "}
                        {n.velocityKps.toFixed(1)} km/s ({Math.round(n.velocityKph).toLocaleString()} km/h)
                      </div>
                      <div className="text-[10px] text-[#6B7E93] mt-0.5">
                        Approach: {n.closeApproachDate}
                        {n.diameterMinM != null && n.diameterMaxM != null
                          ? ` • Est. Ø ${Math.round(n.diameterMinM)}–${Math.round(n.diameterMaxM)} m`
                          : ""}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        n.hazardous
                          ? "bg-[#D95C63]/15 text-[#D95C63]"
                          : "bg-[#269B70]/15 text-[#1D7D59]"
                      }`}
                    >
                      {n.hazardous ? "PHA" : "Nominal"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Live Provider Status Bar */}
      <div className="glass-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#536579] uppercase tracking-wider text-[10px]">
          Live Telemetry Providers
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border ${
              neowsStatus === "live"
                ? "bg-[#269B70]/10 border-[#269B70]/30 text-[#1D7D59]"
                : "bg-amber-500/10 border-amber-500/30 text-amber-700"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                neowsStatus === "live" ? "bg-[#269B70]" : "bg-amber-500"
              }`}
            />
            NASA NeoWs (Live NEOs: {neos.length})
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border bg-[#269B70]/10 border-[#269B70]/30 text-[#1D7D59]">
            <span className="w-2 h-2 rounded-full bg-[#269B70]" />
            NASA Image & Video Library / APOD
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border bg-[#269B70]/10 border-[#269B70]/30 text-[#1D7D59]">
            <span className="w-2 h-2 rounded-full bg-[#269B70]" />
            3D Orbital Engine
          </span>
        </div>
      </div>
    </div>
  );
}
