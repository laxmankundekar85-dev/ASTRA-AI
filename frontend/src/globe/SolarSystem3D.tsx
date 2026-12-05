import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { NeoObject } from "../modules/explorer/explorerLiveApi";

export interface PlanetInfo {
  name: string;
  radius: number;
  distance: number;
  speed: number;
  color: string;
  orbitDays: string;
  distanceAu: string;
  orbitalVelocityKps: string;
  surfaceGravityMs2: string;
  meanTempC: string;
  knownMoons: number;
  atmosphere: string;
  type: string;
  highlights: string;
  hasRing?: boolean;
}

export const SOLAR_SYSTEM_PLANETS: PlanetInfo[] = [
  {
    name: "Mercury",
    radius: 0.22,
    distance: 3.2,
    speed: 1.4,
    color: "#94a3b8",
    orbitDays: "88.0 d",
    distanceAu: "0.39 AU",
    orbitalVelocityKps: "47.36 km/s",
    surfaceGravityMs2: "3.70 m/s²",
    meanTempC: "167 °C",
    knownMoons: 0,
    atmosphere: "Trace exosphere (O₂, Na, H₂, He, K)",
    type: "Terrestrial",
    highlights: "Extreme thermal swings; heavily cratered silicate crust and large iron core.",
  },
  {
    name: "Venus",
    radius: 0.34,
    distance: 4.5,
    speed: 1.05,
    color: "#eab308",
    orbitDays: "224.7 d",
    distanceAu: "0.72 AU",
    orbitalVelocityKps: "35.02 km/s",
    surfaceGravityMs2: "8.87 m/s²",
    meanTempC: "464 °C",
    knownMoons: 0,
    atmosphere: "96.5% CO₂, 3.5% N₂, sulfuric acid clouds",
    type: "Terrestrial",
    highlights: "Dense CO₂ atmosphere with runaway greenhouse effect and retrograde rotation.",
  },
  {
    name: "Earth",
    radius: 0.38,
    distance: 6.1,
    speed: 0.85,
    color: "#38bdf8",
    orbitDays: "365.25 d",
    distanceAu: "1.00 AU",
    orbitalVelocityKps: "29.78 km/s",
    surfaceGravityMs2: "9.81 m/s²",
    meanTempC: "15 °C",
    knownMoons: 1,
    atmosphere: "78% N₂, 21% O₂, 0.9% Ar, 0.04% CO₂",
    type: "Terrestrial",
    highlights: "Liquid water oceans, magnetosphere shielding, and active biosphere.",
  },
  {
    name: "Mars",
    radius: 0.28,
    distance: 7.8,
    speed: 0.68,
    color: "#f97316",
    orbitDays: "687.0 d",
    distanceAu: "1.52 AU",
    orbitalVelocityKps: "24.07 km/s",
    surfaceGravityMs2: "3.72 m/s²",
    meanTempC: "-65 °C",
    knownMoons: 2,
    atmosphere: "95.3% CO₂, 2.6% N₂, 1.9% Ar",
    type: "Terrestrial",
    highlights: "Olympus Mons, Valles Marineris, polar water/CO₂ ice caps, active rovers.",
  },
  {
    name: "Jupiter",
    radius: 0.85,
    distance: 10.8,
    speed: 0.42,
    color: "#fdba74",
    orbitDays: "11.86 yr",
    distanceAu: "5.20 AU",
    orbitalVelocityKps: "13.07 km/s",
    surfaceGravityMs2: "24.79 m/s²",
    meanTempC: "-110 °C",
    knownMoons: 95,
    atmosphere: "89.8% H₂, 10.2% He, trace NH₃ & CH₄",
    type: "Gas Giant",
    highlights: "Great Red Spot anticyclonic storm, intense magnetosphere, Galilean moons.",
  },
  {
    name: "Saturn",
    radius: 0.72,
    distance: 14.2,
    speed: 0.32,
    color: "#fde047",
    orbitDays: "29.45 yr",
    distanceAu: "9.58 AU",
    orbitalVelocityKps: "9.68 km/s",
    surfaceGravityMs2: "10.44 m/s²",
    meanTempC: "-140 °C",
    knownMoons: 146,
    atmosphere: "96.3% H₂, 3.25% He, trace CH₄ & NH₃",
    type: "Gas Giant",
    highlights: "Extensive water-ice ring system, hexagonal polar jet, and Titan's methane lakes.",
    hasRing: true,
  },
  {
    name: "Uranus",
    radius: 0.48,
    distance: 17.4,
    speed: 0.22,
    color: "#67e8f9",
    orbitDays: "84.0 yr",
    distanceAu: "19.20 AU",
    orbitalVelocityKps: "6.80 km/s",
    surfaceGravityMs2: "8.69 m/s²",
    meanTempC: "-195 °C",
    knownMoons: 28,
    atmosphere: "82.5% H₂, 15.2% He, 2.3% CH₄",
    type: "Ice Giant",
    highlights: "97.8° axial tilt causing extreme 42-year seasonal illumination cycles.",
  },
  {
    name: "Neptune",
    radius: 0.46,
    distance: 20.2,
    speed: 0.16,
    color: "#60a5fa",
    orbitDays: "164.8 yr",
    distanceAu: "30.05 AU",
    orbitalVelocityKps: "5.43 km/s",
    surfaceGravityMs2: "11.15 m/s²",
    meanTempC: "-200 °C",
    knownMoons: 16,
    atmosphere: "80% H₂, 19% He, 1.5% CH₄",
    type: "Ice Giant",
    highlights: "Supersonic methane winds exceeding 2,000 km/h and Triton's cryovolcanism.",
  },
];

function getPlanetPos(planet: PlanetInfo, simTime: number): THREE.Vector3 {
  const t = simTime * planet.speed * 0.45;
  return new THREE.Vector3(Math.cos(t) * planet.distance, 0, Math.sin(t) * planet.distance);
}

interface NeoOrbitParams {
  semiMajor: number;
  semiMinor: number;
  inclination: number;
  rotationY: number;
  phase: number;
  speed: number;
}

function deriveNeoOrbit(neo: NeoObject, idx: number): NeoOrbitParams {
  const seed = Math.abs(
    neo.id.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  );
  const missFactor = Math.min(1.6, Math.max(0.35, (neo.missDistanceLunar || 8) / 25));
  return {
    semiMajor: 6.1 + 0.55 + (idx % 3) * 0.38 + missFactor * 0.35,
    semiMinor: 5.5 + ((seed % 7) * 0.14),
    inclination: (((seed % 11) - 5) / 5) * 0.24,
    rotationY: ((idx * 1.05) + (seed % 6) * 0.4) % (Math.PI * 2),
    phase: (idx * 1.15) % (Math.PI * 2),
    speed: 0.72 + Math.min(0.45, (neo.velocityKps || 15) / 80),
  };
}

function getNeoPos(params: NeoOrbitParams, simTime: number): THREE.Vector3 {
  const angle = simTime * params.speed * 0.5 + params.phase;
  const lx = Math.cos(angle) * params.semiMajor;
  const lz = Math.sin(angle) * params.semiMinor;
  const ly = Math.sin(angle) * Math.sin(params.inclination) * 2.2;
  const cosR = Math.cos(params.rotationY);
  const sinR = Math.sin(params.rotationY);
  return new THREE.Vector3(lx * cosR - lz * sinR, ly, lx * sinR + lz * cosR);
}

function AsteroidBelt({
  simTimeRef,
  visible,
}: {
  simTimeRef: React.MutableRefObject<number>;
  visible: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 680;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const particles = useMemo(() => {
    const list: Array<{
      radius: number;
      angle: number;
      y: number;
      speed: number;
      scale: number;
      spinX: number;
      spinY: number;
    }> = [];
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random distribution between Mars (7.8) and Jupiter (10.8)
      const r1 = Math.sin(i * 12.9898) * 43758.5453;
      const frac1 = r1 - Math.floor(r1);
      const r2 = Math.sin(i * 78.233 + 1.7) * 43758.5453;
      const frac2 = r2 - Math.floor(r2);
      const r3 = Math.sin(i * 45.164 + 3.1) * 43758.5453;
      const frac3 = r3 - Math.floor(r3);

      const radius = 8.45 + frac1 * 1.65;
      list.push({
        radius,
        angle: (i / count) * Math.PI * 2 + frac2 * 0.5,
        y: (frac3 - 0.5) * 0.55,
        speed: 0.22 + (10.1 - radius) * 0.04,
        scale: 0.55 + frac2 * 1.15,
        spinX: 0.4 + frac1 * 1.4,
        spinY: 0.3 + frac3 * 1.5,
      });
    }
    return list;
  }, []);

  useFrame(() => {
    if (!visible || !meshRef.current) return;
    const t = simTimeRef.current;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const a = p.angle + t * p.speed * 0.35;
      dummy.position.set(Math.cos(a) * p.radius, p.y, Math.sin(a) * p.radius);
      dummy.rotation.set(t * p.spinX, t * p.spinY, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!visible) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <dodecahedronGeometry args={[0.048, 0]} />
      <meshStandardMaterial color="#94a3b8" roughness={0.85} metalness={0.15} />
    </instancedMesh>
  );
}

function PlanetMesh({
  planet,
  selected,
  showOrbits,
  simTimeRef,
  onSelect,
}: {
  planet: PlanetInfo;
  selected: boolean;
  showOrbits: boolean;
  simTimeRef: React.MutableRefObject<number>;
  onSelect: (p: PlanetInfo) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) {
      const pos = getPlanetPos(planet, simTimeRef.current);
      ref.current.position.copy(pos);
    }
  });

  const orbitPoints = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 112; i++) {
      const a = (i / 112) * Math.PI * 2;
      pts.push([Math.cos(a) * planet.distance, 0, Math.sin(a) * planet.distance]);
    }
    return pts;
  }, [planet.distance]);

  return (
    <>
      {showOrbits && (
        <Line
          points={orbitPoints}
          color={selected ? "#22d3ee" : "#334155"}
          transparent
          opacity={selected ? 0.85 : 0.42}
          lineWidth={selected ? 1.5 : 1}
        />
      )}
      <group
        ref={ref}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(planet);
        }}
      >
        <mesh>
          <sphereGeometry args={[planet.radius, 28, 28]} />
          <meshStandardMaterial color={planet.color} roughness={0.6} metalness={0.1} />
        </mesh>
        {planet.hasRing && (
          <>
            <mesh rotation={[Math.PI / 2.45, 0.12, 0]}>
              <ringGeometry args={[planet.radius * 1.32, planet.radius * 1.78, 56]} />
              <meshBasicMaterial color="#fde68a" side={THREE.DoubleSide} transparent opacity={0.65} />
            </mesh>
            <mesh rotation={[Math.PI / 2.45, 0.12, 0]}>
              <ringGeometry args={[planet.radius * 1.85, planet.radius * 2.25, 56]} />
              <meshBasicMaterial color="#fcd34d" side={THREE.DoubleSide} transparent opacity={0.38} />
            </mesh>
          </>
        )}
        <Html distanceFactor={18} zIndexRange={[10, 0]} center>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(planet);
            }}
            className={`px-1.5 py-0.5 rounded text-[10px] border whitespace-nowrap transition ${
              selected
                ? "bg-cyan-500/40 border-cyan-300 text-white font-semibold shadow-sm"
                : "bg-slate-950/85 border-slate-700 text-slate-300 hover:border-cyan-400"
            }`}
          >
            {planet.name}
          </button>
        </Html>
      </group>
    </>
  );
}

function NeoFlybyMesh({
  neo,
  index,
  selected,
  showOrbits,
  simTimeRef,
  onSelect,
}: {
  neo: NeoObject;
  index: number;
  selected: boolean;
  showOrbits: boolean;
  simTimeRef: React.MutableRefObject<number>;
  onSelect: (neo: NeoObject) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const params = useMemo(() => deriveNeoOrbit(neo, index), [neo, index]);

  const baseColor = neo.hazardous ? "#ef4444" : "#22d3ee";
  const accentColor = neo.hazardous ? "#fb923c" : "#67e8f9";

  const orbitPoints = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    const cosR = Math.cos(params.rotationY);
    const sinR = Math.sin(params.rotationY);
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const lx = Math.cos(a) * params.semiMajor;
      const lz = Math.sin(a) * params.semiMinor;
      const ly = Math.sin(a) * Math.sin(params.inclination) * 2.2;
      pts.push([lx * cosR - lz * sinR, ly, lx * sinR + lz * cosR]);
    }
    return pts;
  }, [params]);

  useFrame(({ clock }) => {
    const t = simTimeRef.current;
    const pos = getNeoPos(params, t);
    if (groupRef.current) {
      groupRef.current.position.copy(pos);
    }
    if (meshRef.current) {
      meshRef.current.rotation.x += 0.025;
      meshRef.current.rotation.y += 0.03;
    }
    if (glowRef.current) {
      const pulse = 1 + Math.sin(clock.getElapsedTime() * (neo.hazardous ? 5.5 : 3.0)) * 0.25;
      glowRef.current.scale.setScalar(selected ? pulse * 1.35 : pulse);
    }
  });

  // Short curved ion/dust trail behind the asteroid
  const trailPoints = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 16; i++) {
      const p = getNeoPos(params, -i * 0.055);
      pts.push([p.x, p.y, p.z]);
    }
    return pts;
  }, [params]);

  return (
    <>
      {showOrbits && (
        <Line
          points={orbitPoints}
          color={baseColor}
          transparent
          opacity={selected ? 0.85 : 0.38}
          lineWidth={selected ? 1.8 : 1}
          dashed
          dashScale={3}
          dashSize={0.5}
          gapSize={0.3}
        />
      )}
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(neo);
        }}
      >
        <mesh ref={meshRef}>
          <dodecahedronGeometry args={[selected ? 0.19 : 0.14, 0]} />
          <meshStandardMaterial
            color={baseColor}
            emissive={accentColor}
            emissiveIntensity={selected ? 1.4 : 0.75}
            roughness={0.5}
          />
        </mesh>
        <mesh ref={glowRef}>
          <sphereGeometry args={[selected ? 0.34 : 0.24, 16, 16]} />
          <meshBasicMaterial color={accentColor} transparent opacity={selected ? 0.38 : 0.22} />
        </mesh>
        <Html distanceFactor={16} zIndexRange={[10, 0]} center>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(neo);
            }}
            className={`px-1.5 py-0.5 rounded text-[9px] border whitespace-nowrap transition ${
              selected
                ? neo.hazardous
                  ? "bg-red-600/85 border-orange-300 text-white font-bold"
                  : "bg-cyan-600/85 border-cyan-200 text-white font-bold"
                : neo.hazardous
                ? "bg-red-950/85 border-red-500/70 text-red-200 hover:border-orange-400"
                : "bg-slate-950/85 border-cyan-500/60 text-cyan-200 hover:border-cyan-300"
            }`}
          >
            {neo.hazardous ? "⚠ " : ""}
            {neo.name}
          </button>
        </Html>
      </group>
      {/* Faint orbital velocity vector arc */}
      {!showOrbits ? null : (
        <Line points={trailPoints} color={accentColor} transparent opacity={0.18} lineWidth={1.5} />
      )}
    </>
  );
}

function SimulationScene({
  selectedPlanet,
  selectedNeo,
  neos,
  paused,
  timeWarp,
  showBelt,
  showNeos,
  showOrbits,
  focusTrigger,
  resetTrigger,
  onSelectPlanet,
  onSelectNeo,
}: {
  selectedPlanet: PlanetInfo | null;
  selectedNeo: NeoObject | null;
  neos: NeoObject[];
  paused: boolean;
  timeWarp: number;
  showBelt: boolean;
  showNeos: boolean;
  showOrbits: boolean;
  focusTrigger: number;
  resetTrigger: number;
  onSelectPlanet: (p: PlanetInfo) => void;
  onSelectNeo: (n: NeoObject) => void;
}) {
  const simTimeRef = useRef(0);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  const targetFocusRef = useRef<{
    active: boolean;
    desiredTarget: THREE.Vector3;
    desiredCamPos: THREE.Vector3;
  }>({
    active: false,
    desiredTarget: new THREE.Vector3(0, 0, 0),
    desiredCamPos: new THREE.Vector3(0, 14, 24),
  });

  // Trigger camera reset
  useEffect(() => {
    if (resetTrigger === 0) return;
    targetFocusRef.current = {
      active: true,
      desiredTarget: new THREE.Vector3(0, 0, 0),
      desiredCamPos: new THREE.Vector3(0, 14, 24),
    };
  }, [resetTrigger]);

  // Trigger camera focus on selected NEO or Planet
  useEffect(() => {
    if (focusTrigger === 0) return;
    if (selectedNeo) {
      const idx = neos.findIndex((n) => n.id === selectedNeo.id);
      if (idx >= 0) {
        const pos = getNeoPos(deriveNeoOrbit(selectedNeo, idx), simTimeRef.current);
        const offset = pos.clone().normalize().multiplyScalar(4.2).add(new THREE.Vector3(0, 2.8, 4.2));
        targetFocusRef.current = {
          active: true,
          desiredTarget: pos,
          desiredCamPos: pos.clone().add(offset),
        };
      }
    } else if (selectedPlanet) {
      const pos = getPlanetPos(selectedPlanet, simTimeRef.current);
      const offsetDist = Math.max(3.2, selectedPlanet.radius * 6.5);
      const dir = pos.lengthSq() > 0.01 ? pos.clone().normalize() : new THREE.Vector3(0, 0, 1);
      const camPos = pos
        .clone()
        .add(dir.multiplyScalar(offsetDist))
        .add(new THREE.Vector3(0, offsetDist * 0.65, 0));
      targetFocusRef.current = {
        active: true,
        desiredTarget: pos,
        desiredCamPos: camPos,
      };
    }
  }, [focusTrigger, selectedNeo, selectedPlanet, neos]);

  useFrame((_, delta) => {
    if (!paused) {
      // Scale timeWarp smoothly so 1x is comfortable, 10x and 100x speed up visibly without teleporting
      const warpFactor = timeWarp === 1 ? 1 : timeWarp === 10 ? 4.5 : 16;
      simTimeRef.current += Math.min(delta, 0.05) * warpFactor;
    }

    if (targetFocusRef.current.active && controlsRef.current) {
      controlsRef.current.target.lerp(targetFocusRef.current.desiredTarget, 0.08);
      camera.position.lerp(targetFocusRef.current.desiredCamPos, 0.08);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(targetFocusRef.current.desiredCamPos) < 0.08 &&
        controlsRef.current.target.distanceTo(targetFocusRef.current.desiredTarget) < 0.08
      ) {
        targetFocusRef.current.active = false;
      }
    }
  });

  const topNeos = useMemo(() => neos.slice(0, 6), [neos]);

  return (
    <>
      <ambientLight intensity={0.32} />
      <pointLight position={[0, 0, 0]} intensity={3.5} distance={70} color="#fef08a" />
      <Stars radius={120} depth={60} count={3400} factor={3.5} fade />

      {/* Sun + multi-layer Corona Glow */}
      <mesh>
        <sphereGeometry args={[1.55, 36, 36]} />
        <meshBasicMaterial color="#fde047" />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.82, 32, 32]} />
        <meshBasicMaterial color="#fb923c" transparent opacity={0.28} />
      </mesh>
      <mesh>
        <sphereGeometry args={[2.25, 32, 32]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.1} />
      </mesh>

      {SOLAR_SYSTEM_PLANETS.map((planet) => (
        <PlanetMesh
          key={planet.name}
          planet={planet}
          selected={!selectedNeo && selectedPlanet?.name === planet.name}
          showOrbits={showOrbits}
          simTimeRef={simTimeRef}
          onSelect={onSelectPlanet}
        />
      ))}

      <AsteroidBelt simTimeRef={simTimeRef} visible={showBelt} />

      {showNeos &&
        topNeos.map((neo, idx) => (
          <NeoFlybyMesh
            key={neo.id}
            neo={neo}
            index={idx}
            selected={selectedNeo?.id === neo.id}
            showOrbits={showOrbits}
            simTimeRef={simTimeRef}
            onSelect={onSelectNeo}
          />
        ))}

      <OrbitControls
        ref={controlsRef}
        enablePan
        enableZoom
        minDistance={3}
        maxDistance={55}
        onStart={() => {
          targetFocusRef.current.active = false;
        }}
      />
    </>
  );
}

export function SolarSystem3D({
  selectedPlanet,
  selectedNeo,
  neos = [],
  focusTrigger = 0,
  onSelectPlanet,
  onSelectNeo,
}: {
  selectedPlanet: PlanetInfo | null;
  selectedNeo?: NeoObject | null;
  neos?: NeoObject[];
  focusTrigger?: number;
  onSelectPlanet: (p: PlanetInfo) => void;
  onSelectNeo?: (n: NeoObject) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [timeWarp, setTimeWarp] = useState<1 | 10 | 100>(1);
  const [showBelt, setShowBelt] = useState(true);
  const [showNeos, setShowNeos] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [resetTrigger, setResetTrigger] = useState(0);

  return (
    <div className="relative w-full h-[380px] sm:h-[520px] rounded-xl overflow-hidden isolate z-0 bg-[#02040a] border border-indigo-500/25">
      <Canvas camera={{ position: [0, 14, 24], fov: 48 }}>
        <SimulationScene
          selectedPlanet={selectedPlanet}
          selectedNeo={selectedNeo || null}
          neos={neos}
          paused={paused}
          timeWarp={timeWarp}
          showBelt={showBelt}
          showNeos={showNeos}
          showOrbits={showOrbits}
          focusTrigger={focusTrigger}
          resetTrigger={resetTrigger}
          onSelectPlanet={onSelectPlanet}
          onSelectNeo={(n) => onSelectNeo?.(n)}
        />
      </Canvas>

      {/* Interactive 3D Controls Bar inside the canvas */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto bg-slate-950/85 backdrop-blur-md border border-slate-700/80 rounded-xl p-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white transition"
          >
            {paused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-amber-400" />}
            {paused ? "Play" : "Pause"}
          </button>

          <div className="flex items-center gap-0.5 bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            {([1, 10, 100] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setTimeWarp(w)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
                  timeWarp === w ? "bg-cyan-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {w}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowBelt((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
              showBelt
                ? "bg-indigo-500/25 border-indigo-400/60 text-indigo-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            Asteroid Belt
          </button>

          <button
            type="button"
            onClick={() => setShowNeos((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
              showNeos
                ? "bg-cyan-500/25 border-cyan-400/60 text-cyan-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            NEO Flybys ({Math.min(6, neos.length)})
          </button>

          <button
            type="button"
            onClick={() => setShowOrbits((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
              showOrbits
                ? "bg-slate-700/80 border-slate-500 text-slate-100"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            Orbit Rings
          </button>

          <button
            type="button"
            onClick={() => setResetTrigger((c) => c + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Camera
          </button>
        </div>
      </div>

      {/* Bottom Legend */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[10px] text-slate-300">
          Click any planet or NEO to focus camera & inspect telemetry • 680-body Asteroid Belt
        </div>
        <div className="flex items-center gap-3 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[10px]">
          <span className="inline-flex items-center gap-1 text-red-300">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            PHA (Hazardous)
          </span>
          <span className="inline-flex items-center gap-1 text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            Nominal NEO
          </span>
        </div>
      </div>
    </div>
  );
}
