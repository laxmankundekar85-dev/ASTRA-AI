import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";

export interface PlanetInfo {
  name: string;
  radius: number;
  distance: number;
  speed: number;
  color: string;
  orbitDays: string;
  type: string;
  highlights: string;
  hasRing?: boolean;
}

export const SOLAR_SYSTEM_PLANETS: PlanetInfo[] = [
  { name: "Mercury", radius: 0.22, distance: 3.2, speed: 1.4, color: "#94a3b8", orbitDays: "88 d", type: "Terrestrial", highlights: "Extreme thermal swings; heavily cratered silicate crust." },
  { name: "Venus", radius: 0.34, distance: 4.5, speed: 1.05, color: "#eab308", orbitDays: "225 d", type: "Terrestrial", highlights: "Dense CO2 atmosphere with runaway greenhouse effect." },
  { name: "Earth", radius: 0.38, distance: 6.1, speed: 0.85, color: "#38bdf8", orbitDays: "365.25 d", type: "Terrestrial", highlights: "Liquid water oceans, nitrogen-oxygen atmosphere, active biosphere." },
  { name: "Mars", radius: 0.28, distance: 7.8, speed: 0.68, color: "#f97316", orbitDays: "687 d", type: "Terrestrial", highlights: "Olympus Mons, polar CO2/water ice caps, active rovers." },
  { name: "Jupiter", radius: 0.85, distance: 10.8, speed: 0.42, color: "#fdba74", orbitDays: "11.86 yr", type: "Gas Giant", highlights: "Great Red Spot anticyclonic storm, Galilean moons." },
  { name: "Saturn", radius: 0.72, distance: 14.2, speed: 0.32, color: "#fde047", orbitDays: "29.45 yr", type: "Gas Giant", highlights: "Extensive water-ice ring system and Titan's methane lakes.", hasRing: true },
  { name: "Uranus", radius: 0.48, distance: 17.4, speed: 0.22, color: "#67e8f9", orbitDays: "84 yr", type: "Ice Giant", highlights: "97.8° axial tilt causing extreme seasonal illumination." },
  { name: "Neptune", radius: 0.46, distance: 20.2, speed: 0.16, color: "#60a5fa", orbitDays: "165 yr", type: "Ice Giant", highlights: "Supersonic methane winds exceeding 2,000 km/h." },
];

function PlanetMesh({
  planet,
  selected,
  onSelect,
}: {
  planet: PlanetInfo;
  selected: boolean;
  onSelect: (p: PlanetInfo) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() * planet.speed * 0.45;
    if (ref.current) {
      ref.current.position.set(Math.cos(t) * planet.distance, 0, Math.sin(t) * planet.distance);
    }
  });

  const orbitPoints = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push([Math.cos(a) * planet.distance, 0, Math.sin(a) * planet.distance]);
    }
    return pts;
  }, [planet.distance]);

  return (
    <>
      <Line
        points={orbitPoints}
        color={selected ? "#22d3ee" : "#334155"}
        transparent
        opacity={selected ? 0.75 : 0.45}
        lineWidth={1}
      />
      <group ref={ref} onClick={() => onSelect(planet)}>
        <mesh>
          <sphereGeometry args={[planet.radius, 28, 28]} />
          <meshStandardMaterial color={planet.color} roughness={0.6} metalness={0.1} />
        </mesh>
        {planet.hasRing && (
          <mesh rotation={[Math.PI / 2.4, 0, 0]}>
            <ringGeometry args={[planet.radius * 1.35, planet.radius * 2.1, 48]} />
            <meshBasicMaterial color="#fde68a" side={THREE.DoubleSide} transparent opacity={0.55} />
          </mesh>
        )}
        <Html distanceFactor={18}>
          <button
            onClick={() => onSelect(planet)}
            className={`px-1.5 py-0.5 rounded text-[10px] border whitespace-nowrap ${
              selected
                ? "bg-cyan-500/30 border-cyan-300 text-white font-semibold"
                : "bg-slate-950/80 border-slate-700 text-slate-300"
            }`}
          >
            {planet.name}
          </button>
        </Html>
      </group>
    </>
  );
}

export function SolarSystem3D({
  selectedPlanet,
  onSelectPlanet,
}: {
  selectedPlanet: PlanetInfo;
  onSelectPlanet: (p: PlanetInfo) => void;
}) {
  return (
    <div className="relative w-full h-[340px] sm:h-[500px] rounded-xl overflow-hidden bg-[#02040a] border border-indigo-500/25">
      <Canvas camera={{ position: [0, 14, 24], fov: 48 }}>
        <ambientLight intensity={0.28} />
        <pointLight position={[0, 0, 0]} intensity={3.2} distance={60} color="#fef08a" />
        <Stars radius={120} depth={60} count={3200} factor={3.5} fade />

        {/* Sun */}
        <mesh>
          <sphereGeometry args={[1.55, 36, 36]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
        <mesh>
          <sphereGeometry args={[1.85, 32, 32]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.2} />
        </mesh>

        {SOLAR_SYSTEM_PLANETS.map((planet) => (
          <PlanetMesh
            key={planet.name}
            planet={planet}
            selected={selectedPlanet.name === planet.name}
            onSelect={onSelectPlanet}
          />
        ))}

        <OrbitControls enablePan enableZoom minDistance={6} maxDistance={48} />
      </Canvas>

      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-slate-950/85 border border-slate-800 text-[10px] text-slate-400">
        Click any planet label to inspect telemetry • SIMULATED orbital scale
      </div>
    </div>
  );
}
