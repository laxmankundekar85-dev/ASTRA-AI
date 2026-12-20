import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { ConjunctionResult } from "./spaceDebrisLiveApi";

interface GroundTrackMapProps {
  primaryName: string;
  secondaryName: string;
  result: ConjunctionResult | null;
}

export function GroundTrackMap({
  primaryName,
  secondaryName,
  result,
}: GroundTrackMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  // Initialize MapLibre GL once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          "esri-world-imagery": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "Esri World Imagery | MapLibre",
          },
        },
        layers: [
          {
            id: "esri-world-imagery-layer",
            type: "raster",
            source: "esri-world-imagery",
          },
        ],
      },
      center: [0, 15],
      zoom: 1.5,
      minZoom: 1.5,
      maxZoom: 8,
      renderWorldCopies: false,
      maxPitch: 0,
      dragRotate: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");

    map.on("load", () => {
      map.addSource("primary-track", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "primary-track-line",
        type: "line",
        source: "primary-track",
        paint: {
          "line-color": "#22d3ee",
          "line-width": 2.4,
          "line-opacity": 0.9,
        },
      });

      map.addSource("secondary-track", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "secondary-track-line",
        type: "line",
        source: "secondary-track",
        paint: {
          "line-color": "#f97316",
          "line-width": 2.0,
          "line-dasharray": [3, 2],
          "line-opacity": 0.85,
        },
      });
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update tracks & markers whenever conjunction result changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !result) return;

    const updateSources = () => {
      const pSrc = map.getSource("primary-track") as maplibregl.GeoJSONSource | undefined;
      const sSrc = map.getSource("secondary-track") as maplibregl.GeoJSONSource | undefined;

      if (pSrc) {
        pSrc.setData({
          type: "FeatureCollection",
          features: result.primaryTrackSegments.map((coords) => ({
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: coords },
          })),
        });
      }

      if (sSrc) {
        sSrc.setData({
          type: "FeatureCollection",
          features: result.secondaryTrackSegments.map((coords) => ({
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: coords },
          })),
        });
      }

      // Clear old markers
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      // Primary Live Position Marker (Cyan)
      const pEl = document.createElement("div");
      pEl.className =
        "w-3.5 h-3.5 rounded-full bg-cyan-400 border-2 border-white shadow-md";
      const pMarker = new maplibregl.Marker({ element: pEl })
        .setLngLat([result.primaryNow.lon, result.primaryNow.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 12 }).setHTML(
            `<div style="font-size:11px;color:#0f172a;"><strong>${primaryName}</strong><br/>Live Alt: ${result.primaryNow.altKm} km<br/>Speed: ${result.primaryNow.speedKps} km/s</div>`
          )
        )
        .addTo(map);
      markersRef.current.push(pMarker);

      // Secondary Debris Live Position Marker (Orange/Red)
      const sEl = document.createElement("div");
      sEl.className =
        "w-3 h-3 rounded-full bg-orange-500 border-2 border-white shadow-md";
      const sMarker = new maplibregl.Marker({ element: sEl })
        .setLngLat([result.secondaryNow.lon, result.secondaryNow.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 12 }).setHTML(
            `<div style="font-size:11px;color:#0f172a;"><strong>${secondaryName}</strong><br/>Live Alt: ${result.secondaryNow.altKm} km<br/>Speed: ${result.secondaryNow.speedKps} km/s</div>`
          )
        )
        .addTo(map);
      markersRef.current.push(sMarker);

      // Pulsing Amber TCA Conjunction Marker
      const tcaEl = document.createElement("div");
      tcaEl.innerHTML =
        '<div style="width:16px;height:16px;border-radius:9999px;background:#f59e0b;border:2px solid #fff;box-shadow:0 0 12px #f59e0b;animation:pulse 1.5s infinite;"></div>';
      const tcaMarker = new maplibregl.Marker({ element: tcaEl })
        .setLngLat([result.tcaPoint.lon, result.tcaPoint.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 14 }).setHTML(
            `<div style="font-size:11px;color:#0f172a;">
              <strong>TCA Conjunction Point (T+${result.tcaMinute}m)</strong><br/>
              TCA: ${result.tcaUtc}<br/>
              Miss Distance: <strong>${result.minMissKm} km</strong><br/>
              Rel. Velocity: <strong>${result.relVelocityKps} km/s</strong>
            </div>`
          )
        )
        .addTo(map);
      markersRef.current.push(tcaMarker);
    };

    if (map.isStyleLoaded()) {
      updateSources();
    } else {
      map.once("load", updateSources);
    }
  }, [result, primaryName, secondaryName]);

  return (
    <div className="relative w-full h-[360px] rounded-xl overflow-hidden border border-[#D8E1EB] bg-[#090d16]">
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-700 text-[10px] text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-cyan-400 inline-block" />
          Primary 90m Track
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 border-t-2 border-dashed border-orange-500 inline-block" />
          Debris 90m Track
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
          TCA Point
        </span>
      </div>
    </div>
  );
}
