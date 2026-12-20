import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ATMO_GIBS_LAYERS, AtmoGibsLayerId } from "./atmosphereApi";

interface AtmoLiveMapProps {
  center: [number, number];
  zoom: number;
  locationLabel: string;
  gibsLayer: AtmoGibsLayerId;
  gibsDate: string;
  gibsOpacity: number;
  drawingMode: boolean;
  vertices: Array<[number, number]>;
  closedPolygon: Array<[number, number]> | null;
  plumeGeoJson: GeoJSON.FeatureCollection | null;
  showPlume: boolean;
  onAddVertex: (coord: [number, number]) => void;
}

export function AtmoLiveMap({
  center,
  zoom,
  locationLabel,
  gibsLayer,
  gibsDate,
  gibsOpacity,
  drawingMode,
  vertices,
  closedPolygon,
  plumeGeoJson,
  showPlume,
  onAddVertex,
}: AtmoLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const mapReadyRef = useRef(false);
  const drawingRef = useRef(drawingMode);
  const onAddVertexRef = useRef(onAddVertex);
  drawingRef.current = drawingMode;
  onAddVertexRef.current = onAddVertex;

  const activeGibsDef = ATMO_GIBS_LAYERS.find((l) => l.id === gibsLayer);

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
      map.addSource("airshed-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "airshed-fill",
        type: "fill",
        source: "airshed-src",
        filter: ["==", "$type", "Polygon"],
        paint: { "fill-color": "#20A69A", "fill-opacity": 0.25 },
      });
      map.addLayer({
        id: "airshed-line",
        type: "line",
        source: "airshed-src",
        paint: { "line-color": "#22d3ee", "line-width": 2.5, "line-dasharray": [3, 2] },
      });
      map.addLayer({
        id: "airshed-pts",
        type: "circle",
        source: "airshed-src",
        filter: ["==", "$type", "Point"],
        paint: { "circle-radius": 5, "circle-color": "#f59e0b", "circle-stroke-width": 1.5, "circle-stroke-color": "#ffffff" },
      });
      map.addSource("upwind-plume-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "upwind-plume-fill",
        type: "fill",
        source: "upwind-plume-src",
        filter: ["==", "$type", "Polygon"],
        paint: { "fill-color": "#f59e0b", "fill-opacity": 0.22 },
      });
      map.addLayer({
        id: "upwind-plume-line",
        type: "line",
        source: "upwind-plume-src",
        paint: { "line-color": "#f59e0b", "line-width": 2, "line-dasharray": [2, 2] },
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

    markerRef.current?.remove();
    const el = document.createElement("div");
    el.style.width = "14px";
    el.style.height = "14px";
    el.style.borderRadius = "9999px";
    el.style.backgroundColor = "#20A69A";
    el.style.border = "2px solid #ffffff";
    el.style.boxShadow = "0 0 10px rgba(32,166,154,0.8)";

    markerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(center)
      .setPopup(new maplibregl.Popup({ offset: 14 }).setText(locationLabel))
      .addTo(mapRef.current);
  }, [center[0], center[1], zoom, locationLabel]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = drawingMode ? "crosshair" : "";
  }, [drawingMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const formatYmd = (val: string) => {
      const t = val.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
      const d = new Date(t);
      return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
    };

    const applyGibs = () => {
      if (map.getLayer("gibs-overlay")) map.removeLayer("gibs-overlay");
      if (map.getSource("gibs-overlay")) map.removeSource("gibs-overlay");

      if (gibsLayer === "none") return;
      const def = ATMO_GIBS_LAYERS.find((l) => l.id === gibsLayer);
      if (!def) return;

      map.addSource("gibs-overlay", {
        type: "raster",
        tiles: [def.buildUrl(formatYmd(gibsDate))],
        tileSize: 256,
        maxzoom: def.maxzoom,
        attribution: "NASA GIBS",
      });

      const beforeId = map.getLayer("esri-labels") ? "esri-labels" : undefined;
      map.addLayer(
        {
          id: "gibs-overlay",
          type: "raster",
          source: "gibs-overlay",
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
        beforeId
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
    const src = map.getSource("airshed-src") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    const features: any[] = [];
    const pts = closedPolygon || vertices;
    pts.forEach((pt) => {
      features.push({ type: "Feature", geometry: { type: "Point", coordinates: pt }, properties: {} });
    });

    if (closedPolygon && closedPolygon.length >= 3) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[...closedPolygon, closedPolygon[0]]] },
        properties: {},
      });
    } else if (vertices.length >= 2) {
      features.push({ type: "Feature", geometry: { type: "LineString", coordinates: vertices }, properties: {} });
    }
    src.setData({ type: "FeatureCollection", features });
  }, [vertices, closedPolygon]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const src = map.getSource("upwind-plume-src") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (showPlume && plumeGeoJson) {
      src.setData(plumeGeoJson);
    } else {
      src.setData({ type: "FeatureCollection", features: [] });
    }
  }, [plumeGeoJson, showPlume]);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-[#D8E1EB] shadow-sm">
      <div ref={containerRef} className="w-full h-full" />
      {activeGibsDef && (
        <div className="absolute bottom-3 left-3 z-10 bg-white/92 backdrop-blur-sm border border-[#D8E1EB] rounded-xl px-3 py-2 shadow-md max-w-[220px] pointer-events-none">
          <div className="text-[10px] font-bold text-[#172B43] mb-1">{activeGibsDef.legendTitle}</div>
          <div className="h-2 w-full rounded-full" style={{ background: activeGibsDef.legendGradient }} />
          <div className="flex justify-between text-[9px] font-mono text-[#536579] mt-1 gap-2">
            <span>{activeGibsDef.legendMin}</span>
            <span>{activeGibsDef.legendMax}</span>
          </div>
        </div>
      )}
    </div>
  );
}
