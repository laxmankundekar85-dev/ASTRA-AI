import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { OCEAN_GIBS_LAYERS, OceanGibsLayerId } from "./oceanApi";

interface OceanLiveMapProps {
  center: [number, number];
  zoom: number;
  locationLabel: string;
  gibsLayer: OceanGibsLayerId;
  gibsDate: string;
  gibsOpacity: number;
  drawingMode: boolean;
  vertices: Array<[number, number]>;
  closedPolygon: Array<[number, number]> | null;
  vectorsGeoJson: GeoJSON.FeatureCollection | null;
  onAddVertex: (coord: [number, number]) => void;
  onMapClickPoint: (lat: number, lon: number) => void;
}

export function OceanLiveMap({
  center,
  zoom,
  locationLabel,
  gibsLayer,
  gibsDate,
  gibsOpacity,
  drawingMode,
  vertices,
  closedPolygon,
  vectorsGeoJson,
  onAddVertex,
  onMapClickPoint,
}: OceanLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const mapReadyRef = useRef(false);
  const drawingRef = useRef(drawingMode);
  const onAddVertexRef = useRef(onAddVertex);
  const onMapClickRef = useRef(onMapClickPoint);

  drawingRef.current = drawingMode;
  onAddVertexRef.current = onAddVertex;
  onMapClickRef.current = onMapClickPoint;

  const activeGibsDef = OCEAN_GIBS_LAYERS.find((l) => l.id === gibsLayer);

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
            maxzoom: 13,
            attribution: "Esri World Imagery",
          },
          osmLabels: {
            type: "raster",
            tiles: [
              "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 13,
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
      map.addSource("marine-zone-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "marine-zone-fill",
        type: "fill",
        source: "marine-zone-src",
        filter: ["==", "$type", "Polygon"],
        paint: { "fill-color": "#0ea5e9", "fill-opacity": 0.25 },
      });
      map.addLayer({
        id: "marine-zone-line",
        type: "line",
        source: "marine-zone-src",
        paint: { "line-color": "#22d3ee", "line-width": 2.5, "line-dasharray": [3, 2] },
      });
      map.addLayer({
        id: "marine-zone-pts",
        type: "circle",
        source: "marine-zone-src",
        filter: ["==", "$type", "Point"],
        paint: { "circle-radius": 5, "circle-color": "#f59e0b", "circle-stroke-width": 1.5, "circle-stroke-color": "#ffffff" },
      });

      map.addSource("ocean-vectors-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "ocean-current-vec",
        type: "line",
        source: "ocean-vectors-src",
        filter: ["==", ["get", "kind"], "current"],
        paint: { "line-color": "#22d3ee", "line-width": 3 },
      });
      map.addLayer({
        id: "ocean-swell-vec",
        type: "line",
        source: "ocean-vectors-src",
        filter: ["==", ["get", "kind"], "swell"],
        paint: { "line-color": "#f59e0b", "line-width": 2.5, "line-dasharray": [2, 2] },
      });
    });

    map.on("click", (e) => {
      const lat = Number(e.lngLat.lat.toFixed(5));
      const lon = Number(e.lngLat.lng.toFixed(5));
      if (drawingRef.current) {
        onAddVertexRef.current([lon, lat]);
      } else {
        onMapClickRef.current(lat, lon);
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
    el.style.backgroundColor = "#0ea5e9";
    el.style.border = "2px solid #ffffff";
    el.style.boxShadow = "0 0 10px rgba(14,165,233,0.9)";

    markerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(center)
      .setPopup(new maplibregl.Popup({ offset: 14 }).setText(locationLabel))
      .addTo(mapRef.current);
  }, [center[0], center[1], zoom, locationLabel]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = drawingMode ? "crosshair" : "pointer";
  }, [drawingMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyGibs = () => {
      if (map.getLayer("gibs-overlay")) map.removeLayer("gibs-overlay");
      if (map.getSource("gibs-overlay")) map.removeSource("gibs-overlay");

      if (gibsLayer === "none") return;
      const def = OCEAN_GIBS_LAYERS.find((l) => l.id === gibsLayer);
      if (!def) return;

      map.addSource("gibs-overlay", {
        type: "raster",
        tiles: [def.buildUrl(gibsDate)],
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
    const src = map.getSource("marine-zone-src") as maplibregl.GeoJSONSource | undefined;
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
    const src = map.getSource("ocean-vectors-src") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData(vectorsGeoJson || { type: "FeatureCollection", features: [] });
  }, [vectorsGeoJson]);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-[#D8E1EB] shadow-sm">
      <div ref={containerRef} className="w-full h-full" />
      {activeGibsDef && (
        <div className="absolute bottom-3 left-3 z-10 bg-white/92 backdrop-blur-sm border border-[#D8E1EB] rounded-xl px-3 py-2 shadow-md max-w-[225px] pointer-events-none">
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
