import { useEffect, useRef } from "react";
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
  onSelectEvent,
  onMapClickPoint,
}: DisasterLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerObjsRef = useRef<maplibregl.Marker[]>([]);
  const mapReadyRef = useRef(false);
  const onClickPointRef = useRef(onMapClickPoint);
  onClickPointRef.current = onMapClickPoint;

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
            maxzoom: 15,
            attribution: "Esri World Imagery",
          },
          osmLabels: {
            type: "raster",
            tiles: [
              "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 15,
          },
        },
        layers: [
          { id: "esri-base", type: "raster", source: "esriSatellite" },
          { id: "esri-labels", type: "raster", source: "osmLabels", paint: { "raster-opacity": 0.78 } },
        ],
      },
      center,
      zoom,
      maxZoom: 17,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    map.on("load", () => {
      mapReadyRef.current = true;
    });

    map.on("click", (e) => {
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
    if (!mapRef.current) return;
    mapRef.current.flyTo({ center, zoom, essential: true, duration: 900 });
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyGibs = () => {
      if (map.getLayer("disaster-gibs-layer")) map.removeLayer("disaster-gibs-layer");
      if (map.getSource("disaster-gibs-src")) map.removeSource("disaster-gibs-src");

      if (gibsLayer === "none") return;
      const def = DISASTER_GIBS_LAYERS.find((l) => l.id === gibsLayer);
      if (!def) return;

      map.addSource("disaster-gibs-src", {
        type: "raster",
        tiles: [def.buildUrl(gibsDate)],
        tileSize: 256,
        maxzoom: def.maxzoom,
        attribution: "NASA GIBS",
      });

      map.addLayer(
        {
          id: "disaster-gibs-layer",
          type: "raster",
          source: "disaster-gibs-src",
          paint: { "raster-opacity": gibsOpacity },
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
    <div
      ref={containerRef}
      className="w-full h-[340px] sm:h-[400px] rounded-2xl overflow-hidden border border-[#D8E1EB] shadow-sm"
    />
  );
}
