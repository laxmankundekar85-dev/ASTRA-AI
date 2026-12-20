import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { GIBS_LAYERS, GibsLayerId } from "./agriApi";

export interface AgriMarker {
  id: string;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  color?: string;
}

interface AgriSatelliteMapProps {
  center: [number, number];
  zoom?: number;
  markers: AgriMarker[];
  gibsLayer: GibsLayerId;
  gibsDate: string;
  gibsOpacity: number;
  drawingMode: boolean;
  vertices: Array<[number, number]>;
  closedPolygon: Array<[number, number]> | null;
  onAddVertex: (coord: [number, number]) => void;
  onMarkerClick?: (m: AgriMarker) => void;
}

export function AgriSatelliteMap({
  center,
  zoom = 7,
  markers,
  gibsLayer,
  gibsDate,
  gibsOpacity,
  drawingMode,
  vertices,
  closedPolygon,
  onAddVertex,
  onMarkerClick,
}: AgriSatelliteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerObjsRef = useRef<maplibregl.Marker[]>([]);
  const drawingRef = useRef(drawingMode);
  const onAddVertexRef = useRef(onAddVertex);
  const mapReadyRef = useRef(false);

  drawingRef.current = drawingMode;
  onAddVertexRef.current = onAddVertex;

  const activeGibsDef = GIBS_LAYERS.find((l) => l.id === gibsLayer);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          esriSatellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 18,
            attribution: "Esri World Imagery",
          },
          osmLabels: {
            type: "raster",
            tiles: [
              "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 18,
          },
        },
        layers: [
          { id: "esri-base", type: "raster", source: "esriSatellite" },
          { id: "esri-labels", type: "raster", source: "osmLabels", paint: { "raster-opacity": 0.78 } },
        ],
      },
      center,
      zoom,
      minZoom: 1.5,
      maxZoom: 20,
      renderWorldCopies: false,
      maxPitch: 0,
      dragRotate: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");

    map.on("load", () => {
      mapReadyRef.current = true;
      map.addSource("farm-draw-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "farm-draw-fill",
        type: "fill",
        source: "farm-draw-src",
        filter: ["==", "$type", "Polygon"],
        paint: { "fill-color": "#269B70", "fill-opacity": 0.28 },
      });
      map.addLayer({
        id: "farm-draw-line",
        type: "line",
        source: "farm-draw-src",
        paint: { "line-color": "#22d3ee", "line-width": 2.5 },
      });
      map.addLayer({
        id: "farm-draw-pts",
        type: "circle",
        source: "farm-draw-src",
        filter: ["==", "$type", "Point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#f59e0b",
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#ffffff",
        },
      });
    });

    map.on("click", (e) => {
      if (drawingRef.current) {
        onAddVertexRef.current([Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6))]);
      }
    });

    mapRef.current = map;
    return () => {
      mapReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({ center, zoom, essential: true, duration: 900 });
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = drawingMode ? "crosshair" : "";
  }, [drawingMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyGibs = () => {
      if (map.getLayer("gibs-overlay-layer")) map.removeLayer("gibs-overlay-layer");
      if (map.getSource("gibs-overlay-src")) map.removeSource("gibs-overlay-src");

      if (gibsLayer === "none") return;
      const def = GIBS_LAYERS.find((l) => l.id === gibsLayer);
      if (!def) return;

      map.addSource("gibs-overlay-src", {
        type: "raster",
        tiles: [def.buildUrl(gibsDate)],
        tileSize: 256,
        maxzoom: def.maxzoom,
        attribution: "NASA GIBS",
      });

      map.addLayer(
        {
          id: "gibs-overlay-layer",
          type: "raster",
          source: "gibs-overlay-src",
          paint: {
            "raster-opacity": [
              "interpolate",
              ["linear"],
              ["zoom"],
              def.maxzoom,
              gibsOpacity,
              def.maxzoom + 3,
              0,
            ],
          },
        },
        "esri-labels"
      );
    };

    if (mapReadyRef.current && map.isStyleLoaded()) {
      applyGibs();
    } else {
      map.once("load", applyGibs);
    }
  }, [gibsLayer, gibsDate, gibsOpacity]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const src = map.getSource("farm-draw-src") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    const features: any[] = [];
    const activePts = closedPolygon || vertices;

    activePts.forEach((pt) => {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: pt },
        properties: {},
      });
    });

    if (closedPolygon && closedPolygon.length >= 3) {
      features.push({
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [[...closedPolygon, closedPolygon[0]]],
        },
        properties: {},
      });
    } else if (vertices.length >= 2) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: vertices },
        properties: {},
      });
    }

    src.setData({ type: "FeatureCollection", features });
  }, [vertices, closedPolygon]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerObjsRef.current.forEach((m) => m.remove());
    markerObjsRef.current = [];

    markers.forEach((mk) => {
      const el = document.createElement("div");
      el.style.width = "14px";
      el.style.height = "14px";
      el.style.borderRadius = "9999px";
      el.style.backgroundColor = mk.color || "#269B70";
      el.style.border = "2px solid #ffffff";
      el.style.boxShadow = "0 0 8px rgba(0,0,0,0.45)";
      el.style.cursor = "pointer";

      const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
        `<div style="font-family:Inter,sans-serif;color:#172B43;font-size:12px;">
          <div style="font-weight:700;">${mk.title}</div>
          <div style="color:#536579;font-size:11px;margin-top:2px;">${mk.subtitle}</div>
        </div>`
      );

      const m = new maplibregl.Marker({ element: el })
        .setLngLat([mk.longitude, mk.latitude])
        .setPopup(popup)
        .addTo(map);

      el.addEventListener("click", () => {
        if (!drawingRef.current) onMarkerClick?.(mk);
      });
      markerObjsRef.current.push(m);
    });
  }, [markers, onMarkerClick]);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-[#D8E1EB] shadow-sm">
      <div ref={containerRef} className="w-full h-full" />
      {activeGibsDef && (
        <div className="absolute bottom-3 left-3 z-10 bg-white/92 backdrop-blur-sm border border-[#D8E1EB] rounded-xl px-3 py-2 shadow-md max-w-[230px] pointer-events-none">
          <div className="text-[10px] font-bold text-[#172B43] mb-1">{activeGibsDef.legendTitle}</div>
          <div
            className="h-2 w-full rounded-full"
            style={{ background: activeGibsDef.legendGradient }}
          />
          <div className="flex justify-between text-[9px] font-mono text-[#536579] mt-1 gap-2">
            <span>{activeGibsDef.legendMin}</span>
            <span>{activeGibsDef.legendMid}</span>
            <span>{activeGibsDef.legendMax}</span>
          </div>
        </div>
      )}
    </div>
  );
}
