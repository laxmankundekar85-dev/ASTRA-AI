import { useEffect, useRef, useState } from "react";
import * as Cesium from "cesium";
import { resolveGibsTimeSegment } from "../utils/dateHelpers";
import {
  AlertTriangle,
  Cloud,
  Loader2,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  Tag,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export type EarthLayerId =
  | "satellite"
  | "blue_marble"
  | "true_color"
  | "clouds"
  | "vegetation"
  | "night_lights"
  | "air_quality"
  | "terrain"
  | "natural_earth";

export type RotationSpeed = "slow" | "normal" | "fast";

const SPEED_RAD_PER_SEC: Record<RotationSpeed, number> = {
  slow: 0.018,
  normal: 0.042,
  fast: 0.085,
};

export interface EarthLayerMeta {
  id: EarthLayerId;
  label: string;
  source: string;
  maxZoomLevel: number;
  resolutionNote: string;
  supportsDate: boolean;
  provenance: "LIVE" | "HISTORICAL";
}

export const EARTH_LAYERS: EarthLayerMeta[] = [
  {
    id: "satellite",
    label: "High-Resolution Satellite",
    source: "Esri World Imagery (Maxar / Earthstar)",
    maxZoomLevel: 17,
    resolutionNote: "Progressive LOD 0–17 (Global to regional sub-meter detail)",
    supportsDate: false,
    provenance: "LIVE",
  },
  {
    id: "blue_marble",
    label: "Natural Earth (Blue Marble)",
    source: "NASA GIBS — Blue Marble Shaded Relief",
    maxZoomLevel: 8,
    resolutionNote: "LOD 0–8 (Cloud-free natural land, ocean bathymetry & relief)",
    supportsDate: false,
    provenance: "HISTORICAL",
  },
  {
    id: "true_color",
    label: "VIIRS True Color (Gap-Free)",
    source: "NASA GIBS — Suomi NPP VIIRS Corrected Reflectance",
    maxZoomLevel: 9,
    resolutionNote: "LOD 0–9 (~375m daily global mosaic without MODIS swath gaps)",
    supportsDate: true,
    provenance: "HISTORICAL",
  },
  {
    id: "clouds",
    label: "Clouds & Weather",
    source: "NASA GIBS — NOAA-20 VIIRS Cloud & Weather Pass",
    maxZoomLevel: 9,
    resolutionNote: "LOD 0–9 (Gap-free afternoon satellite cloud & storm systems)",
    supportsDate: true,
    provenance: "HISTORICAL",
  },
  {
    id: "vegetation",
    label: "Vegetation & Land Cover (NDVI)",
    source: "NASA GIBS — MODIS Terra 8-Day NDVI",
    maxZoomLevel: 9,
    resolutionNote: "LOD 0–9 (Global canopy greenness index, 2025-11-01 composite)",
    supportsDate: false,
    provenance: "HISTORICAL",
  },
  {
    id: "night_lights",
    label: "Night Lights",
    source: "NASA GIBS — VIIRS Black Marble",
    maxZoomLevel: 8,
    resolutionNote: "LOD 0–8 (~500m nocturnal radiance)",
    supportsDate: false,
    provenance: "HISTORICAL",
  },
  {
    id: "air_quality",
    label: "Air Quality (AOD)",
    source: "NASA GIBS — MODIS Terra Aerosol Optical Depth",
    maxZoomLevel: 6,
    resolutionNote: "LOD 0–6 (Regional aerosol plume overlay)",
    supportsDate: true,
    provenance: "HISTORICAL",
  },
  {
    id: "terrain",
    label: "Terrain & Elevation",
    source: "Esri World Terrain Base",
    maxZoomLevel: 13,
    resolutionNote: "LOD 0–13 (Shaded topographic relief & mountain ranges)",
    supportsDate: false,
    provenance: "LIVE",
  },
  {
    id: "natural_earth",
    label: "Geographic Boundaries",
    source: "OpenStreetMap Standard Tiles",
    maxZoomLevel: 18,
    resolutionNote: "LOD 0–18 (Borders, cities, rivers, and labels)",
    supportsDate: false,
    provenance: "LIVE",
  },
];

export interface GlobeMarker {
  id: string;
  label: string;
  lat: number;
  lon: number;
  color: string;
  detail: string;
}

export interface LiveIssPosition {
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmh: number;
}

export interface CameraTarget {
  lat: number;
  lon: number;
  altitudeMeters?: number;
  name?: string;
}

function buildImageryProvider(layerId: EarthLayerId, dateStr: string): Cesium.UrlTemplateImageryProvider {
  const gibsDateSeg = resolveGibsTimeSegment(dateStr);
  switch (layerId) {
    case "blue_marble":
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg",
        maximumLevel: 8,
        credit: "NASA GIBS / Blue Marble",
      });
    case "true_color":
      return new Cesium.UrlTemplateImageryProvider({
        url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${gibsDateSeg}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        maximumLevel: 9,
        credit: "NASA GIBS / VIIRS SNPP",
      });
    case "clouds":
      return new Cesium.UrlTemplateImageryProvider({
        url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${gibsDateSeg}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        maximumLevel: 9,
        credit: "NASA GIBS / VIIRS NOAA-20",
      });
    case "vegetation":
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/2025-11-01/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png",
        maximumLevel: 9,
        credit: "NASA GIBS / MODIS NDVI",
      });
    case "night_lights":
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png",
        maximumLevel: 8,
        credit: "NASA GIBS / VIIRS Black Marble",
      });
    case "air_quality":
      return new Cesium.UrlTemplateImageryProvider({
        url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Aerosol/default/${gibsDateSeg}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
        maximumLevel: 6,
        credit: "NASA GIBS / MODIS Aerosol",
      });
    case "terrain":
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}",
        maximumLevel: 13,
        credit: "Esri World Terrain",
      });
    case "natural_earth":
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        maximumLevel: 18,
        credit: "© OpenStreetMap contributors",
      });
    case "satellite":
    default:
      return new Cesium.UrlTemplateImageryProvider({
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        maximumLevel: 17,
        credit: "Esri World Imagery",
      });
  }
}

/** Balanced WebGL ImageryLayer colour grading for natural oceans, forests, mountains, and deserts. */
function applyNaturalColorGrading(layer: Cesium.ImageryLayer) {
  layer.saturation = 1.2;
  layer.contrast = 1.12;
  layer.brightness = 0.97;
  layer.gamma = 0.95;
}

/** Build antimeridian-safe orbit segments so Cesium never draws streaks across the globe. */
function buildOrbitSegments(altMeters: number, incDeg: number, phaseDeg: number): number[][] {
  const segments: number[][] = [];
  let current: number[] = [];
  let prevLon: number | null = null;
  const incRad = (incDeg * Math.PI) / 180;

  for (let deg = 0; deg <= 360; deg += 3) {
    const theta = ((deg + phaseDeg) * Math.PI) / 180;
    const lat = (Math.asin(Math.sin(incRad) * Math.sin(theta)) * 180) / Math.PI;
    const lon =
      ((((Math.atan2(Math.cos(incRad) * Math.sin(theta), Math.cos(theta)) * 180) / Math.PI) + 180) % 360) - 180;

    if (prevLon !== null && Math.abs(lon - prevLon) > 180) {
      if (current.length >= 6) segments.push(current);
      current = [];
    }
    current.push(lon, lat, altMeters);
    prevLon = lon;
  }
  if (current.length >= 6) segments.push(current);
  return segments;
}

export function EarthGlobe3D({
  markers = [],
  activeLayer = "satellite",
  imageryDate = "2025-09-22",
  enableDayNight = false,
  showAtmosphere = true,
  showOrbits: propShowOrbits = true,
  flyToTarget = null,
  onLocationClick,
  heightClass = "h-[460px]",
  liveIss = null,
}: {
  markers?: GlobeMarker[];
  activeLayer?: EarthLayerId;
  imageryDate?: string;
  enableDayNight?: boolean;
  showAtmosphere?: boolean;
  showOrbits?: boolean;
  flyToTarget?: CameraTarget | null;
  onLocationClick?: (loc: { lat: number; lon: number; label?: string; detail?: string }) => void;
  heightClass?: string;
  liveIss?: LiveIssPosition | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const overlayLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  const cloudOverlayRef = useRef<Cesium.ImageryLayer | null>(null);
  const orbitIdsRef = useRef<string[]>([]);
  const markerIdsRef = useRef<string[]>([]);

  const [autoRotate, setAutoRotate] = useState(true);
  const [rotationSpeed, setRotationSpeed] = useState<RotationSpeed>("slow");
  const [cloudOverlayEnabled, setCloudOverlayEnabled] = useState(false);
  const [cloudOpacity, setCloudOpacity] = useState(0.55);
  const [orbitsEnabled, setOrbitsEnabled] = useState(propShowOrbits);
  const [orbitLabelsEnabled, setOrbitLabelsEnabled] = useState(true);

  const autoRotateRef = useRef(autoRotate);
  const rotationSpeedRef = useRef(rotationSpeed);
  const pausedByUserRef = useRef(false);
  const activePointersRef = useRef<Set<number>>(new Set());
  const resumeTimerRef = useRef<number | null>(null);

  const [tilesPending, setTilesPending] = useState(0);
  const [tileError, setTileError] = useState<string | null>(null);
  const [renderCrashed, setRenderCrashed] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    rotationSpeedRef.current = rotationSpeed;
  }, [rotationSpeed]);

  useEffect(() => {
    setOrbitsEnabled(propShowOrbits);
  }, [propShowOrbits]);

  const pauseTemporarily = (scheduleResume = true) => {
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    pausedByUserRef.current = true;
    if (scheduleResume && activePointersRef.current.size === 0) {
      resumeTimerRef.current = window.setTimeout(() => {
        if (activePointersRef.current.size === 0) {
          pausedByUserRef.current = false;
        }
        resumeTimerRef.current = null;
      }, 3000);
    }
  };

  // Initialize Cesium Viewer once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setRenderCrashed(null);

    const baseProvider = buildImageryProvider("satellite", imageryDate);
    let baseErrors = 0;
    const removeBaseErr = baseProvider.errorEvent.addEventListener(() => {
      baseErrors += 1;
      if (baseErrors === 3) {
        setTileError("Primary satellite tile CDN slow or unreachable; check network connectivity.");
      }
    });

    const baseLayer = new Cesium.ImageryLayer(baseProvider);
    applyNaturalColorGrading(baseLayer);

    const viewer = new Cesium.Viewer(el, {
      baseLayer,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      navigationHelpButton: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      animation: false,
      fullscreenButton: false,
      requestRenderMode: false,
    });

    viewer.scene.globe.tileCacheSize = 250;
    viewer.scene.globe.maximumScreenSpaceError = 1.5;
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#DCE6F0");
    viewer.scene.globe.showGroundAtmosphere = true;
    viewer.scene.fog.enabled = true;
    viewer.scene.fog.density = 0.0001;
    if (viewer.scene.skyAtmosphere) {
      viewer.scene.skyAtmosphere.brightnessShift = -0.05;
      viewer.scene.skyAtmosphere.saturationShift = 0.12;
      viewer.scene.skyAtmosphere.hueShift = -0.02;
    }

    viewer.scene.canvas.style.touchAction = "none";
    const ctrl = viewer.scene.screenSpaceCameraController;
    ctrl.enableInputs = true;
    ctrl.enableRotate = true;
    ctrl.enableZoom = true;
    ctrl.enableTilt = true;
    ctrl.enableTranslate = true;
    ctrl.enableLook = false;
    ctrl.rotateEventTypes = [Cesium.CameraEventType.LEFT_DRAG];
    ctrl.zoomEventTypes = [
      Cesium.CameraEventType.RIGHT_DRAG,
      Cesium.CameraEventType.WHEEL,
      Cesium.CameraEventType.PINCH,
    ];
    ctrl.tiltEventTypes = [
      Cesium.CameraEventType.MIDDLE_DRAG,
      {
        eventType: Cesium.CameraEventType.LEFT_DRAG,
        modifier: Cesium.KeyboardEventModifier.CTRL,
      },
    ];
    ctrl.zoomFactor = 10.0;
    ctrl.inertiaSpin = 0.88;
    ctrl.inertiaZoom = 0.68;
    ctrl.inertiaTranslate = 0.82;
    ctrl.minimumZoomDistance = 1200;
    ctrl.maximumZoomDistance = 26000000;

    viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(76.0, 20.0, 14500000),
    });

    const removeProgress = viewer.scene.globe.tileLoadProgressEvent.addEventListener((queued) => {
      setTilesPending(queued);
    });

    const removeRenderErr = viewer.scene.renderError.addEventListener((_scene, err) => {
      setRenderCrashed(err?.message || "WebGL rendering error");
    });

    const handlePointerDown = (e: PointerEvent) => {
      activePointersRef.current.add(e.pointerId);
      pauseTemporarily(false);
    };
    const handlePointerUpOrCancel = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size === 0) {
        pauseTemporarily(true);
      }
    };
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      pauseTemporarily(true);
      if (e.ctrlKey && !viewer.isDestroyed()) {
        e.stopPropagation();
        const alt = viewer.camera.positionCartographic.height;
        const step = Math.min(alt * 0.35, Math.max(alt * 0.015, Math.abs(e.deltaY) * alt * 0.012));
        if (e.deltaY < 0 && alt > 1500) {
          viewer.camera.zoomIn(step);
        } else if (e.deltaY > 0 && alt < 25000000) {
          viewer.camera.zoomOut(step);
        }
      }
    };

    const canvasEl = viewer.scene.canvas;
    canvasEl.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUpOrCancel, { passive: true });
    window.addEventListener("pointercancel", handlePointerUpOrCancel, { passive: true });
    el.addEventListener("wheel", handleWheel, { passive: false });

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((movement: { position: Cesium.Cartesian2 }) => {
      const picked = viewer.scene.pick(movement.position);
      if (Cesium.defined(picked) && picked.id instanceof Cesium.Entity) {
        const ent = picked.id;
        const pos = ent.position?.getValue(Cesium.JulianDate.now());
        if (pos) {
          const carto = Cesium.Cartographic.fromCartesian(pos);
          onLocationClick?.({
            lat: Number(Cesium.Math.toDegrees(carto.latitude).toFixed(4)),
            lon: Number(Cesium.Math.toDegrees(carto.longitude).toFixed(4)),
            label: ent.name,
            detail: ent.description?.getValue(Cesium.JulianDate.now()),
          });
          return;
        }
      }
      const ray = viewer.camera.getPickRay(movement.position);
      if (ray) {
        const hit = viewer.scene.globe.pick(ray, viewer.scene);
        if (hit) {
          const carto = Cesium.Cartographic.fromCartesian(hit);
          onLocationClick?.({
            lat: Number(Cesium.Math.toDegrees(carto.latitude).toFixed(4)),
            lon: Number(Cesium.Math.toDegrees(carto.longitude).toFixed(4)),
          });
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    let rafId = 0;
    let lastTs = performance.now();
    const tickRotation = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!viewer.isDestroyed() && autoRotateRef.current && !pausedByUserRef.current) {
        const alt = viewer.camera.positionCartographic.height;
        const zoomScale = Math.min(1.0, Math.max(0.18, alt / 10000000));
        const rad = SPEED_RAD_PER_SEC[rotationSpeedRef.current] * zoomScale * dt;
        viewer.camera.rotateRight(rad);
      }
      rafId = window.requestAnimationFrame(tickRotation);
    };
    rafId = window.requestAnimationFrame(tickRotation);

    viewerRef.current = viewer;

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
      canvasEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUpOrCancel);
      window.removeEventListener("pointercancel", handlePointerUpOrCancel);
      el.removeEventListener("wheel", handleWheel);
      activePointersRef.current.clear();
      removeBaseErr();
      removeProgress();
      removeRenderErr();
      handler.destroy();
      overlayLayerRef.current = null;
      cloudOverlayRef.current = null;
      if (!viewer.isDestroyed()) {
        viewer.destroy();
      }
      viewerRef.current = null;
    };
  }, []);

  // Update main imagery layer dynamically with error limit & automatic fallback
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    setTileError(null);
    if (overlayLayerRef.current) {
      viewer.imageryLayers.remove(overlayLayerRef.current, true);
      overlayLayerRef.current = null;
    }

    if (activeLayer === "satellite") {
      return;
    }

    let errCount = 0;
    let removeLayerErr: (() => void) | null = null;
    try {
      const provider = buildImageryProvider(activeLayer, imageryDate);
      const layer = viewer.imageryLayers.addImageryProvider(provider);
      const isTransparentOverlay = ["clouds", "air_quality", "vegetation"].includes(activeLayer);
      layer.alpha = activeLayer === "clouds" ? cloudOpacity : isTransparentOverlay ? 0.78 : 1.0;
      if (!isTransparentOverlay) {
        applyNaturalColorGrading(layer);
      }
      if (activeLayer === "true_color" || activeLayer === "clouds") {
        // Make polar-night black pixels transparent so sunlit base satellite imagery shows instead of a black cap
        layer.colorToAlpha = Cesium.Color.BLACK;
        layer.colorToAlphaThreshold = 0.06;
      }
      overlayLayerRef.current = layer;

      removeLayerErr = provider.errorEvent.addEventListener(() => {
        errCount += 1;
        if (errCount >= 5 && overlayLayerRef.current === layer && !viewer.isDestroyed()) {
          viewer.imageryLayers.remove(layer, true);
          overlayLayerRef.current = null;
          setTileError(`Imagery for ${imageryDate} unavailable; reverted to Esri World Imagery.`);
        }
      });
    } catch {
      setTileError("Unable to initialize imagery provider; showing Esri World Imagery.");
    }

    return () => {
      removeLayerErr?.();
    };
  }, [activeLayer, imageryDate]);

  // Independent optional transparent Cloud Fraction overlay (NASA GIBS MODIS Cloud Fraction PNG)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    if (cloudOverlayRef.current) {
      viewer.imageryLayers.remove(cloudOverlayRef.current, true);
      cloudOverlayRef.current = null;
    }
    if (!cloudOverlayEnabled || activeLayer === "clouds") return;

    try {
      const provider = buildImageryProvider("clouds", imageryDate);
      const layer = viewer.imageryLayers.addImageryProvider(provider);
      layer.alpha = cloudOpacity;
      layer.colorToAlpha = Cesium.Color.BLACK;
      layer.colorToAlphaThreshold = 0.06;
      cloudOverlayRef.current = layer;
    } catch {
      // Ignore if cloud overlay fails to init
    }
  }, [cloudOverlayEnabled, imageryDate, activeLayer]);

  // Live cloud opacity update without recreating layer
  useEffect(() => {
    if (cloudOverlayRef.current) {
      cloudOverlayRef.current.alpha = cloudOpacity;
    }
    if (activeLayer === "clouds" && overlayLayerRef.current) {
      overlayLayerRef.current.alpha = cloudOpacity;
    }
  }, [cloudOpacity, activeLayer]);

  // Day/night lighting & atmosphere
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    viewer.scene.globe.enableLighting = enableDayNight;
    if (viewer.scene.skyAtmosphere) {
      viewer.scene.skyAtmosphere.show = showAtmosphere;
    }
    viewer.scene.globe.showGroundAtmosphere = showAtmosphere;
  }, [enableDayNight, showAtmosphere]);

  // Render Markers
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    markerIdsRef.current.forEach((id) => viewer.entities.removeById(id));
    markerIdsRef.current = [];

    markers.forEach((m) => {
      const eid = `marker-${m.id}`;
      viewer.entities.add({
        id: eid,
        name: m.label,
        description: m.detail,
        position: Cesium.Cartesian3.fromDegrees(m.lon, m.lat, 5000),
        point: {
          pixelSize: 10,
          color: Cesium.Color.fromCssColorString(m.color),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
        },
        label: {
          text: m.label,
          font: "600 11px Inter, sans-serif",
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString("#10243A"),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -16),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 12000000),
        },
      });
      markerIdsRef.current.push(eid);
    });
  }, [markers]);

  // Render Antimeridian-Safe Illustrative Satellite Orbits
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    orbitIdsRef.current.forEach((id) => viewer.entities.removeById(id));
    orbitIdsRef.current = [];

    if (!orbitsEnabled) return;

    const sats = [
      ...(liveIss
        ? []
        : [{ id: "orbit-iss", name: "ISS [SIMULATED]", alt: 418000, inc: 51.6, color: "#20A69A", phase: 20 }]),
      { id: "orbit-s2a", name: "SENTINEL-2A [SIMULATED]", alt: 786000, inc: 98.5, color: "#2878C7", phase: 110 },
      { id: "orbit-s5p", name: "SENTINEL-5P [SIMULATED]", alt: 824000, inc: 98.7, color: "#E5AD43", phase: 210 },
    ];

    if (liveIss) {
      const issSegments = buildOrbitSegments(liveIss.altitudeKm * 1000, 51.6, liveIss.lon);
      issSegments.forEach((coords, segIdx) => {
        const lineId = `live-iss-path-${segIdx}`;
        viewer.entities.add({
          id: lineId,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(coords),
            width: 1.8,
            arcType: Cesium.ArcType.NONE,
            material: Cesium.Color.fromCssColorString("#20A69A").withAlpha(0.75),
          },
        });
        orbitIdsRef.current.push(lineId);
      });

      const issId = "live-iss-sat";
      const issLabel = `ISS (LIVE) • ${liveIss.altitudeKm.toFixed(0)} km • ${Math.round(liveIss.velocityKmh).toLocaleString()} km/h`;
      viewer.entities.add({
        id: issId,
        name: issLabel,
        position: Cesium.Cartesian3.fromDegrees(liveIss.lon, liveIss.lat, liveIss.altitudeKm * 1000),
        point: {
          pixelSize: 10,
          color: Cesium.Color.fromCssColorString("#20A69A"),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
        },
        label: orbitLabelsEnabled
          ? {
              text: issLabel,
              font: "700 10px JetBrains Mono, monospace",
              fillColor: Cesium.Color.fromCssColorString("#5eead4"),
              outlineColor: Cesium.Color.BLACK,
              outlineWidth: 2,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -16),
            }
          : undefined,
      });
      orbitIdsRef.current.push(issId);
    }

    sats.forEach((s) => {
      const segments = buildOrbitSegments(s.alt, s.inc, s.phase);
      segments.forEach((coords, segIdx) => {
        const lineId = `${s.id}-path-${segIdx}`;
        viewer.entities.add({
          id: lineId,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(coords),
            width: 1.5,
            arcType: Cesium.ArcType.NONE,
            material: Cesium.Color.fromCssColorString(s.color).withAlpha(0.7),
          },
        });
        orbitIdsRef.current.push(lineId);
      });

      const firstSeg = segments[0];
      if (firstSeg && firstSeg.length >= 3) {
        const ptId = `${s.id}-sat`;
        viewer.entities.add({
          id: ptId,
          name: s.name,
          position: Cesium.Cartesian3.fromDegrees(firstSeg[0], firstSeg[1], firstSeg[2]),
          point: {
            pixelSize: 8,
            color: Cesium.Color.fromCssColorString(s.color),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 1.5,
          },
          label: orbitLabelsEnabled
            ? {
                text: s.name,
                font: "600 10px JetBrains Mono, monospace",
                fillColor: Cesium.Color.WHITE,
                outlineColor: Cesium.Color.BLACK,
                outlineWidth: 2,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cesium.Cartesian2(0, -14),
              }
            : undefined,
        });
        orbitIdsRef.current.push(ptId);
      }
    });
  }, [orbitsEnabled, orbitLabelsEnabled, liveIss]);

  // Camera FlyTo
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || !flyToTarget) return;
    pauseTemporarily(true);
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        flyToTarget.lon,
        flyToTarget.lat,
        flyToTarget.altitudeMeters || 350000
      ),
      duration: 1.6,
    });
  }, [flyToTarget]);

  const handleZoom = (factor: number) => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    pauseTemporarily(true);
    const height = viewer.camera.positionCartographic.height;
    if (factor > 0) {
      viewer.camera.zoomIn(height * 0.45);
    } else {
      viewer.camera.zoomOut(height * 0.6);
    }
  };

  const handleResetCamera = () => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(76.0, 20.0, 14500000),
      duration: 1.2,
    });
  };

  const handleFullscreen = () => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const currentLayer = EARTH_LAYERS.find((l) => l.id === activeLayer) || EARTH_LAYERS[0];

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[#D8E1EB] bg-[#061321] shadow-inner`}>
      <div ref={containerRef} className="w-full h-full touch-none select-none" />

      {/* Top-Left Floating Arctic White Control Bar */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10 max-w-[calc(100%-64px)]">
        <div className="inline-flex items-center bg-white/95 border border-[#D8E1EB] rounded-xl p-0.5 shadow-md">
          {(["slow", "normal", "fast"] as RotationSpeed[]).map((spd) => (
            <button
              key={spd}
              onClick={() => {
                setRotationSpeed(spd);
                if (!autoRotate) setAutoRotate(true);
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold capitalize transition ${
                autoRotate && rotationSpeed === spd
                  ? "bg-[#2878C7] text-white"
                  : "text-[#536579] hover:text-[#172B43]"
              }`}
              title={`Auto-rotate speed: ${spd}`}
            >
              {spd}
            </button>
          ))}
          <button
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition ${
              !autoRotate ? "bg-[#10243A] text-white" : "text-[#536579] hover:text-[#172B43]"
            }`}
            title="Turn automatic rotation OFF/ON"
          >
            {autoRotate ? "On" : "Off"}
          </button>
        </div>

        <div className="inline-flex items-center gap-1.5 bg-white/95 border border-[#D8E1EB] rounded-xl px-2 py-1 shadow-md">
          <button
            onClick={() => setCloudOverlayEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition ${
              cloudOverlayEnabled ? "text-[#20A69A]" : "text-[#536579] hover:text-[#172B43]"
            }`}
            title="Toggle NASA GIBS Cloud Fraction Overlay"
          >
            <Cloud className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clouds</span>
          </button>
          {(cloudOverlayEnabled || activeLayer === "clouds") && (
            <input
              type="range"
              min={0.15}
              max={0.95}
              step={0.05}
              value={cloudOpacity}
              onChange={(e) => setCloudOpacity(Number(e.target.value))}
              className="w-14 accent-[#20A69A]"
              title={`Cloud Opacity: ${Math.round(cloudOpacity * 100)}%`}
            />
          )}
        </div>

        <button
          onClick={() => setOrbitsEnabled((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border shadow-md transition ${
            orbitsEnabled
              ? "bg-[#2878C7] text-white border-[#0868C5]"
              : "bg-white/95 text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
          }`}
          title="Toggle Satellite Orbits"
        >
          <Orbit className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Orbits</span>
        </button>

        {orbitsEnabled && (
          <button
            onClick={() => setOrbitLabelsEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold border shadow-md transition ${
              orbitLabelsEnabled
                ? "bg-white/95 text-[#0868C5] border-[#2878C7]/40"
                : "bg-white/95 text-[#536579] border-[#D8E1EB]"
            }`}
            title="Toggle Satellite Labels"
          >
            <Tag className="w-3 h-3" />
          </button>
        )}

        {tilesPending > 0 && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 border border-[#D8E1EB] text-[11px] font-medium text-[#172B43] shadow-md">
            <Loader2 className="w-3.5 h-3.5 text-[#2878C7] animate-spin" />
            <span>{tilesPending}</span>
          </div>
        )}
      </div>

      {/* Top-Right Camera Controls */}
      <div className="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
        <button
          onClick={() => handleZoom(1)}
          className="p-2 rounded-xl bg-white/95 hover:bg-white text-[#172B43] shadow-md border border-[#D8E1EB] transition"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => handleZoom(-1)}
          className="p-2 rounded-xl bg-white/95 hover:bg-white text-[#172B43] shadow-md border border-[#D8E1EB] transition"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={handleResetCamera}
          className="p-2 rounded-xl bg-white/95 hover:bg-white text-[#172B43] shadow-md border border-[#D8E1EB] transition"
          title="Reset Global View"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          onClick={handleFullscreen}
          className="p-2 rounded-xl bg-white/95 hover:bg-white text-[#172B43] shadow-md border border-[#D8E1EB] transition"
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {tileError && (
        <div className="absolute bottom-11 left-3 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#E5AD43]/95 text-[#172B43] text-[11px] font-medium shadow-md z-10">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{tileError}</span>
        </div>
      )}

      {renderCrashed && (
        <div className="absolute inset-0 bg-[#10243A]/95 flex flex-col items-center justify-center p-6 text-center z-20">
          <AlertTriangle className="w-8 h-8 text-[#E5AD43] mb-2" />
          <div className="text-sm font-semibold text-white">3D Globe Renderer Interrupted</div>
          <p className="text-xs text-[#CBD5E1] mt-1 max-w-md">{renderCrashed}</p>
        </div>
      )}

      <div className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-[#10243A]/85 backdrop-blur text-[10px] text-white/90 border border-white/15 z-10">
        {currentLayer.source} ({currentLayer.supportsDate ? `Historical: ${imageryDate}` : currentLayer.provenance}) • Drag / 1-Finger Rotate • Pinch / Scroll Zoom
      </div>
    </div>
  );
}
