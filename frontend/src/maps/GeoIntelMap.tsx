import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";

export interface MapMarker {
  id: string | number;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  color: string;
}

export function GeoIntelMap({
  markers,
  center = [76.5, 21.5],
  zoom = 3.6,
  heightClass = "h-[380px]",
  onMarkerClick,
}: {
  markers: MapMarker[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  onMarkerClick?: (marker: MapMarker) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          "osm-standard": {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [
          {
            id: "osm-standard-layer",
            type: "raster",
            source: "osm-standard",
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center,
      zoom,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.on("error", () => {
      setMapError("Basemap tile stream interrupted; markers remain active.");
    });
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const added: maplibregl.Marker[] = [];
    markers.forEach((m) => {
      if (!Number.isFinite(m.latitude) || !Number.isFinite(m.longitude)) return;
      const el = document.createElement("div");
      el.className = "w-4 h-4 rounded-full border-2 border-white shadow-lg cursor-pointer transition-transform hover:scale-125";
      el.style.backgroundColor = m.color;
      if (onMarkerClick) {
        el.addEventListener("click", () => onMarkerClick(m));
      }

      const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
        `<div style="color:#172B43;font-size:12px;"><strong>${m.title}</strong><br/><span>${m.subtitle}</span></div>`
      );
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([m.longitude, m.latitude])
        .setPopup(popup)
        .addTo(map);
      added.push(marker);
    });

    return () => {
      added.forEach((mk) => mk.remove());
    };
  }, [markers]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#D8E1EB] bg-[#F7F9FC]`}>
      <div ref={containerRef} className="w-full h-full" />
      {mapError && (
        <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-[#E5AD43]/95 text-[#172B43] text-[10px] font-medium">
          {mapError}
        </div>
      )}
    </div>
  );
}
