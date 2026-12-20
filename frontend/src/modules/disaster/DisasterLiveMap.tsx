import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { DISASTER_GIBS_LAYERS, DisasterGibsLayerId, LiveHazardEvent } from "./disasterApi";

interface DisasterLiveMapProps {
  center: [number, number];
  zoom: number;
  events: LiveHazardEvent[];
  selectedId: string | null;
  gibsLayer: DisasterGibsLayerId;
  gibsDate: string;
  gibsOpacity: number;
  drawingMode: boolean;
  vertices: Array<[number, number]>;
  closedPolygon: Array<[number, number]> | null;
  onAddVertex: (coord: [number, number]) => void;
  onSelectEvent: (ev: LiveHazardEvent) => void;
  onMapClickPoint: (lat: number, lon: number) => void;
}

const CATEGORY_COLOR: Record<string, string> = {
  wildfire: "#ef4444",
  earthquake: "#f59e0b",
  storm: "#8b5cf6",
  flood: "#06b6d4",
  volcano: "#ea580c",
};

export function DisasterLiveMap({
  center,
  zoom,
  events,
  selectedId,
  gibsLayer,
  gibsDate,
  gibsOpacity,
  drawingMode,
  vertices,
  closedPolygon,
  onAddVertex,
  onSelectEvent,
  onMapClickPoint,
}: DisasterLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerObjsRef = useRef<maplibregl.Marker[]>([]);
  const mapReadyRef = useRef(false);
  const [basemap, setBasemap] = useState<"satellite" | "street">("satellite");
  const drawingRef = useRef(drawingMode);
  const onAddVertexRef = useRef(onAddVertex);
  const onClickPointRef = useRef(onMapClickPoint);
  drawingRef.current = drawingMode;
  onAddVertexRef.current = onAddVertex;
  onClickPointRef.current = onMapClickPoint;
  const activeGibsDef = DISASTER_GIBS_LAYERS.find((l) => l.id === gibsLayer);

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
            maxzoom: 17,
            attribution: "Esri World Imagery",
          },
          osmStreet: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: "OpenStreetMap",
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
          { id: "osm-street-base", type: "raster", source: "osmStreet", layout: { visibility: "none" } },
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
      map.addSource("impact-zone-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "impact-zone-fill",
        type: "fill",
        source: "impact-zone-src",
        filter: ["==", "$type", "Polygon"],
        paint: { "fill-color": "#ef4444", "fill-opacity": 0.25 },
      });
      map.addLayer({
        id: "impact-zone-line",
        type: "line",
        source: "impact-zone-src",
        paint: {
          "line-color": "#ef4444",
          "line-width": 2.5,
          "line-dasharray": [3, 2],
        },
      });
      map.addLayer({
        id: "impact-zone-pts",
        type: "circle",
        source: "impact-zone-src",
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
        return;
      }
      // Only trigger point inspect if click didn't hit a marker element
      const target = e.originalEvent.target as HTMLElement | null;
      if (target && target.dataset?.hazardMarker === "1") return;
      onClickPointRef.current(Number(e.lngLat.lat.toFixed(5)), Number(e.lngLat.lng.toFixed(5)));
    });

    mapRef.current = map;
    return () => {
      mapReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    if (map.getLayer("esri-base")) {
      map.setLayoutProperty("esri-base", "visibility", basemap === "satellite" ? "visible" : "none");
    }
    if (map.getLayer("osm-street-base")) {
      map.setLayoutProperty("osm-street-base", "visibility", basemap === "street" ? "visible" : "none");
    }
    if (map.getLayer("esri-labels")) {
      map.setLayoutProperty("esri-labels", "visibility", basemap === "satellite" ? "visible" : "none");
    }
  }, [basemap]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = drawingMode ? "crosshair" : "";
  }, [drawingMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const src = map.getSource("impact-zone-src") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    const features: any[] = [];
    const pts = closedPolygon || vertices;
    pts.forEach((pt) => {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: pt },
        properties: {},
      });
    });

    if (closedPolygon && closedPolygon.length >= 3) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[...closedPolygon, closedPolygon[0]]] },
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
    if (!mapRef.current) return;
    mapRef.current.flyTo({ center, zoom, essential: true, duration: 900 });
  }, [center[0], center[1], zoom]);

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
      const def = DISASTER_GIBS_LAYERS.find((l) => l.id === gibsLayer);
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

      if ((gibsLayer === "fires" || gibsLayer === "precipitation") && map.getZoom() > 8) {
        map.easeTo({ zoom: 5.5, duration: 700 });
      }
    };

    if (mapReadyRef.current && map.isStyleLoaded()) {
      applyGibs();
    } else {
      map.once("load", applyGibs);
    }
  }, [gibsLayer, gibsDate, gibsOpacity]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerObjsRef.current.forEach((m) => m.remove());
    markerObjsRef.current = [];

    events.forEach((ev) => {
      const color = CATEGORY_COLOR[ev.category] || "#ef4444";
      const isSelected = ev.id === selectedId;
      const el = document.createElement("div");
      el.dataset.hazardMarker = "1";
      el.style.width = isSelected ? "18px" : "13px";
      el.style.height = isSelected ? "18px" : "13px";
      el.style.borderRadius = "9999px";
      el.style.backgroundColor = color;
      el.style.border = isSelected ? "3px solid #ffffff" : "2px solid #ffffff";
      el.style.boxShadow = `0 0 ${isSelected ? "14px" : "8px"} ${color}`;
      el.style.cursor = "pointer";

      const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
        `<div style="font-family:Inter,sans-serif;color:#172B43;font-size:12px;">
          <div style="font-weight:700;">${ev.title}</div>
          <div style="color:#536579;font-size:11px;margin-top:2px;">${ev.categoryLabel} • ${new Date(ev.timestamp).toLocaleDateString()}</div>
        </div>`
      );

      const m = new maplibregl.Marker({ element: el })
        .setLngLat([ev.longitude, ev.latitude])
        .setPopup(popup)
        .addTo(map);

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectEvent(ev);
      });
      markerObjsRef.current.push(m);
    });
  }, [events, selectedId, onSelectEvent]);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-[#D8E1EB] shadow-sm">
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1 bg-white/95 backdrop-blur-sm border border-[#D8E1EB] rounded-xl p-1 shadow-sm text-[10px] font-semibold">
        <button
          type="button"
          onClick={() => setBasemap("satellite")}
          className={`px-2 py-1 rounded-lg transition ${
            basemap === "satellite" ? "bg-[#172B43] text-white" : "text-[#536579] hover:text-[#172B43]"
          }`}
        >
          Satellite
        </button>
        <button
          type="button"
          onClick={() => setBasemap("street")}
          className={`px-2 py-1 rounded-lg transition ${
            basemap === "street" ? "bg-[#2878C7] text-white" : "text-[#536579] hover:text-[#172B43]"
          }`}
        >
          OSM Street
        </button>
      </div>
      {activeGibsDef && (
        <div className="absolute bottom-3 left-3 z-10 bg-white/92 backdrop-blur-sm border border-[#D8E1EB] rounded-xl px-3 py-2 shadow-md max-w-[215px] pointer-events-none">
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
