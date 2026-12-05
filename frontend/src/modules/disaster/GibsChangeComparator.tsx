import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ChevronsLeftRight } from "lucide-react";
import {
  DEFAULT_DISASTER_GIBS_DATE,
  DEFAULT_PRE_EVENT_DATE,
  DISASTER_GIBS_LAYERS,
} from "./disasterApi";
import { getTodayLocalISO } from "../../utils/dateHelpers";

interface GibsChangeComparatorProps {
  lat: number;
  lon: number;
  title: string;
}

export function GibsChangeComparator({ lat, lon, title }: GibsChangeComparatorProps) {
  const [preDate, setPreDate] = useState(DEFAULT_PRE_EVENT_DATE);
  const [postDate, setPostDate] = useState(DEFAULT_DISASTER_GIBS_DATE);
  const [layerId, setLayerId] = useState<"true_color" | "fires">("true_color");
  const [splitPct, setSplitPct] = useState(50);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const preMapContainerRef = useRef<HTMLDivElement | null>(null);
  const postMapContainerRef = useRef<HTMLDivElement | null>(null);
  const preMapRef = useRef<maplibregl.Map | null>(null);
  const postMapRef = useRef<maplibregl.Map | null>(null);
  const draggingRef = useRef(false);

  const layerDef = DISASTER_GIBS_LAYERS.find((l) => l.id === layerId) || DISASTER_GIBS_LAYERS[0];

  const formatIsoYmd = (val: string) => {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? DEFAULT_DISASTER_GIBS_DATE : parsed.toISOString().slice(0, 10);
  };

  useEffect(() => {
    if (!preMapContainerRef.current || !postMapContainerRef.current) return;

    const buildStyle = (dateStr: string): maplibregl.StyleSpecification => ({
      version: 8,
      sources: {
        esriFallback: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 15,
        },
        gibs: {
          type: "raster",
          tiles: [layerDef.buildUrl(formatIsoYmd(dateStr))],
          tileSize: 256,
          maxzoom: 9,
          attribution: "NASA GIBS",
        },
      },
      layers: [
        {
          id: "esri-fallback-layer",
          type: "raster",
          source: "esriFallback",
          paint: { "raster-opacity": 1.0 },
        },
        {
          id: "gibs-layer",
          type: "raster",
          source: "gibs",
          paint: {
            "raster-opacity": 1.0,
            "raster-brightness-min": 0.08,
            "raster-contrast": 0.12,
          },
        },
      ],
    });

    const preMap = new maplibregl.Map({
      container: preMapContainerRef.current,
      style: buildStyle(preDate),
      center: [lon, lat],
      zoom: 8.5,
      interactive: false,
    });

    const postMap = new maplibregl.Map({
      container: postMapContainerRef.current,
      style: buildStyle(postDate),
      center: [lon, lat],
      zoom: 8.5,
      interactive: false,
    });

    preMapRef.current = preMap;
    postMapRef.current = postMap;

    return () => {
      preMap.remove();
      postMap.remove();
      preMapRef.current = null;
      postMapRef.current = null;
    };
  }, [preDate, postDate, layerId]);

  useEffect(() => {
    preMapRef.current?.jumpTo({ center: [lon, lat], zoom: 8.5 });
    postMapRef.current?.jumpTo({ center: [lon, lat], zoom: 8.5 });
  }, [lat, lon]);

  const updateSplitFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(95, Math.max(5, Math.round(pct))));
  };

  return (
    <div className="glass-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-display font-bold text-[#172B43]">
            Real Dual-Date NASA GIBS Satellite Comparator
          </h2>
          <p className="text-[11px] text-[#536579]">
            Centered on {title} ({lat.toFixed(3)}°, {lon.toFixed(3)}°) • Drag the white divider to compare dates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={layerId}
            onChange={(e) => setLayerId(e.target.value as "true_color" | "fires")}
            className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-2.5 py-1.5 text-xs text-[#172B43]"
          >
            <option value="true_color">VIIRS SNPP True Color</option>
            <option value="fires">MODIS Thermal / Fires</option>
          </select>
          <label className="flex items-center gap-1 text-[11px] text-[#536579]">
            Pre:
            <input
              type="date"
              value={preDate}
              max={getTodayLocalISO()}
              onChange={(e) => setPreDate(e.target.value)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-lg px-2 py-1 text-xs text-[#172B43]"
            />
          </label>
          <label className="flex items-center gap-1 text-[11px] text-[#536579]">
            Post:
            <input
              type="date"
              value={postDate}
              max={getTodayLocalISO()}
              onChange={(e) => setPostDate(e.target.value)}
              className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-lg px-2 py-1 text-xs text-[#172B43]"
            />
          </label>
        </div>
      </div>

      <div
        ref={containerRef}
        onMouseMove={(e) => draggingRef.current && updateSplitFromClientX(e.clientX)}
        onMouseUp={() => {
          draggingRef.current = false;
        }}
        onMouseLeave={() => {
          draggingRef.current = false;
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) updateSplitFromClientX(e.touches[0].clientX);
        }}
        className="relative w-full h-[280px] sm:h-[340px] rounded-2xl overflow-hidden border border-[#D8E1EB] select-none bg-[#061321]"
      >
        {/* Post-event full base */}
        <div ref={postMapContainerRef} className="absolute inset-0 w-full h-full" />

        {/* Pre-event clipped left side */}
        <div
          ref={preMapContainerRef}
          className="absolute inset-0 w-full h-full"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        />

        {/* Labels */}
        <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-[#061321]/80 text-white text-[11px] font-mono pointer-events-none">
          PRE-EVENT: {preDate}
        </div>
        <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-[#061321]/80 text-[#22d3ee] text-[11px] font-mono pointer-events-none">
          POST-EVENT: {postDate}
        </div>

        {/* Draggable white divider */}
        <div
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          onTouchStart={() => {
            draggingRef.current = true;
          }}
          style={{ left: `${splitPct}%` }}
          className="absolute top-0 bottom-0 -translate-x-1/2 w-1 bg-white shadow-lg cursor-ew-resize z-20 flex items-center justify-center"
        >
          <div className="w-7 h-7 rounded-full bg-white text-[#172B43] shadow-md flex items-center justify-center border border-[#D8E1EB]">
            <ChevronsLeftRight className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
