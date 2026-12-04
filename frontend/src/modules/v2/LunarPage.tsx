import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { Globe, Moon, RotateCw } from "lucide-react";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { ErrorBoundary } from "../../components/ErrorBoundary";

const MOON_RADIUS = 2.05;

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): [number, number, number] {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

function EarthriseBody() {
  const earthRef = useRef<THREE.Mesh>(null);
  const earthTex = useTexture("/textures/earth_atmos_2048.jpg");

  useFrame((_, d) => {
    if (earthRef.current) earthRef.current.rotation.y += d * 0.08;
  });

  return (
    <group position={[5.6, 2.35, -7.2]}>
      <mesh ref={earthRef}>
        <sphereGeometry args={[0.72, 64, 64]} />
        <meshStandardMaterial map={earthTex} roughness={0.65} metalness={0.05} />
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[0.72, 48, 48]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

function MoonGlobe({
  regions,
  selectedId,
  onSelect,
  autoRotate,
}: {
  regions: Array<any>;
  selectedId: string;
  onSelect: (id: string) => void;
  autoRotate: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const moonTex = useTexture("/textures/moon_1024.jpg");
  moonTex.colorSpace = THREE.SRGBColorSpace;

  const selectedRegion = useMemo(
    () => regions.find((r) => r.id === selectedId),
    [regions, selectedId]
  );

  useFrame((_, d) => {
    if (!groupRef.current) return;
    if (autoRotate) {
      groupRef.current.rotation.y += d * 0.09;
    } else if (selectedRegion) {
      const targetLon = -((selectedRegion.lon + 90) * Math.PI) / 180;
      const targetLat = (selectedRegion.lat * Math.PI) / 180 * 0.55;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetLon, 0.06);
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetLat, 0.06);
    }
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <sphereGeometry args={[MOON_RADIUS, 128, 128]} />
        <meshStandardMaterial
          map={moonTex}
          bumpMap={moonTex}
          bumpScale={0.045}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>

      {regions.map((r) => {
        const pos = latLonToVec3(Number(r.lat), Number(r.lon), MOON_RADIUS + 0.03);
        const isSelected = r.id === selectedId;
        return (
          <group key={r.id} position={pos}>
            <mesh onClick={() => onSelect(r.id)}>
              <sphereGeometry args={[isSelected ? 0.055 : 0.038, 16, 16]} />
              <meshBasicMaterial color={isSelected ? "#22d3ee" : "#f59e0b"} />
            </mesh>
            <Html distanceFactor={7} style={{ pointerEvents: "none" }}>
              <div
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap border shadow-sm ${
                  isSelected
                    ? "bg-[#061321]/90 text-[#22d3ee] border-[#22d3ee]"
                    : "bg-[#061321]/75 text-white/85 border-white/25"
                }`}
              >
                {r.name.split("(")[0].trim()}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

export function LunarPage() {
  const [regions, setRegions] = useState<Array<any>>([]);
  const [selectedId, setSelectedId] = useState("shiv_shakti");
  const [analysis, setAnalysis] = useState<any>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showEarthrise, setShowEarthrise] = useState(true);

  const runRegion = async (id: string) => {
    setSelectedId(id);
    const res = await astraApi.analyzeLunarRegion(id);
    setAnalysis(res);
  };

  useEffect(() => {
    astraApi.getLunarRegions().then((r: any) => setRegions(r.regions || []));
    runRegion("shiv_shakti");
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Moon className="w-6 h-6 text-[#536579]" />
            Lunar Intelligence & Landing Site Selection
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Interactive 3D Moon + OpenCV crater, boulder, slope & landing-site suitability scoring
          </p>
        </div>
        <ProvenanceBadge mode="SIMULATED" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel p-3 relative">
          <div className="absolute top-5 right-5 z-10 flex items-center gap-2">
            <button
              onClick={() => setShowEarthrise((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition ${
                showEarthrise
                  ? "bg-[#0B223C]/90 text-[#38bdf8] border-[#38bdf8]/40"
                  : "bg-[#0B223C]/70 text-white/70 border-white/20"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Earthrise
            </button>
            <button
              onClick={() => setAutoRotate((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition ${
                autoRotate
                  ? "bg-[#0B223C]/90 text-[#22d3ee] border-[#22d3ee]/40"
                  : "bg-[#0B223C]/70 text-white/70 border-white/20"
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              Auto-Rotate
            </button>
          </div>
          <ErrorBoundary fallbackTitle="3D Moon Recovery">
            <div className="h-[320px] sm:h-[460px] w-full rounded-xl overflow-hidden bg-[#061321]">
              <Canvas camera={{ position: [0, 0.5, 5.4], fov: 42 }}>
                <ambientLight intensity={0.28} />
                <directionalLight position={[6, 3, 5]} intensity={2.35} color="#f8fafc" />
                <Stars radius={90} depth={45} count={2500} factor={3} fade />
                <Suspense fallback={null}>
                  <MoonGlobe
                    regions={regions}
                    selectedId={selectedId}
                    onSelect={runRegion}
                    autoRotate={autoRotate}
                  />
                  {showEarthrise && <EarthriseBody />}
                </Suspense>
                <OrbitControls enableZoom minDistance={2.8} maxDistance={10} />
              </Canvas>
            </div>
          </ErrorBoundary>
        </div>

        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43]">Select Lunar Region</h2>
          <div className="space-y-1.5">
            {regions.map((r) => (
              <button
                key={r.id}
                onClick={() => runRegion(r.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition ${
                  selectedId === r.id
                    ? "bg-[#2878C7] text-white border-[#0868C5] font-semibold"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                }`}
              >
                <div>{r.name}</div>
                <div className={`text-[10px] ${selectedId === r.id ? "text-white/80" : "text-[#536579]"}`}>
                  {r.mission} • {r.lat}°, {r.lon}°
                </div>
              </button>
            ))}
          </div>

          {analysis && (
            <div className="space-y-3 pt-2 border-t border-[#D8E1EB] text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Suitability</div>
                  <div className="text-xl font-display font-bold text-[#269B70]">{analysis.suitability_score}/100</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Mean Slope</div>
                  <div className="text-xl font-display font-bold text-[#0868C5]">{analysis.mean_slope_deg}°</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Boulders / Craters</div>
                  <div className="text-sm font-bold text-[#172B43] mt-1">
                    {analysis.boulder_count} / {analysis.crater_count}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#536579]">Hazard Class</div>
                  <div className="text-xs font-bold text-[#9E6E12] mt-1">{analysis.hazard_class}</div>
                </div>
              </div>
              <p className="text-[11px] text-[#7A540C] bg-[#E5AD43]/15 border border-[#E5AD43]/40 rounded-xl p-2.5">
                {analysis.disclaimer}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
