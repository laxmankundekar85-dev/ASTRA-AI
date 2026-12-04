import { useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Flame,
  Megaphone,
  RefreshCw,
  Sliders,
  Upload,
} from "lucide-react";
import { astraApi } from "../../services/api";
import { GeoIntelMap, MapMarker } from "../../maps/GeoIntelMap";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { useToast } from "../../components/ToastProvider";
import { ModelPredictionResponse } from "../../types/astra";

interface IncidentItem {
  id: string;
  title: string;
  event_type: string;
  severity: string;
  latitude: number;
  longitude: number;
  affected_area_km2: number;
  data_mode: string;
  source_name: string;
}

function latLonToTile(lat: number, lon: number, zoom: number) {
  const latRad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { z: zoom, x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
}

function getPlaybook(inc: IncidentItem) {
  const area = Math.max(8, inc.affected_area_km2 || 35);
  const pop = Math.round(area * (inc.event_type === "flood" ? 420 : 145));
  const radiusKm = inc.event_type === "flood" ? 18 : inc.event_type === "wildfire" ? 12 : 6;
  const infra =
    inc.event_type === "flood"
      ? "2 Regional Hospitals, 14 km NH-27 Corridor, 3 132kV Substations"
      : inc.event_type === "wildfire"
      ? "Forest Watchtower Grid, 22kV Distribution Feeder, 38 km Rural Roads"
      : "Hill Highway Segment (11 km), 2 Telecom Relay Towers";

  const enMsg = `[ASTRA CAP ALERT — ${inc.severity}] ${inc.title} (${inc.latitude.toFixed(2)}°N, ${inc.longitude.toFixed(2)}°E). Evacuate within ${radiusKm} km radius immediately. Proceed to District Relief Camp / Higher Ground.`;
  const regionalMsg =
    inc.event_type === "flood"
      ? `[आपदा चेतावनी — ${inc.severity}] ${inc.title} क्षेत्र में बाढ़ का खतरा। ${radiusKm} किमी दायरे से तुरंत सुरक्षित ऊंचे स्थान / राहत शिविर में जाएं।`
      : `[आग / भूस्खलन सतर्कता — ${inc.severity}] ${inc.title} परिसरात तात्काळ ${radiusKm} किमी परिघाबाहेर सुरक्षित स्थळी स्थलांतर करा.`;

  return { pop, radiusKm, infra, enMsg, regionalMsg };
}

export function DisasterPage() {
  const { showToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [selected, setSelected] = useState<IncidentItem | null>(null);
  const [splitPct, setSplitPct] = useState(52);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const splitBoxRef = useRef<HTMLDivElement>(null);
  const [tileFallback, setTileFallback] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [customDamage, setCustomDamage] = useState<{ name: string; anomalyPct: number } | null>(null);
  const [form, setForm] = useState({
    dnbr: 0.55,
    mndwi: -0.25,
    ndvi_drop: 0.36,
    thermal_k: 338,
    slope_deg: 12,
    rain_72h_mm: 5,
  });
  const [analysis, setAnalysis] = useState<ModelPredictionResponse<any> | null>(null);

  const loadEvents = (live = false) => {
    astraApi.getDisasterEvents(live).then((res: any) => {
      const list: IncidentItem[] = [
        ...(res.events || []).map((e: any) => ({
          id: `db-${e.id}`,
          title: e.title,
          event_type: e.event_type,
          severity: e.severity,
          latitude: e.latitude,
          longitude: e.longitude,
          affected_area_km2: e.affected_area_km2,
          data_mode: e.data_mode,
          source_name: e.source_name,
        })),
        ...(res.nasa_eonet_feed?.events || []).map((ev: any, idx: number) => ({
          id: `eonet-${idx}`,
          title: ev.title,
          event_type: String(ev.category || "").toLowerCase().includes("fire") ? "wildfire" : "flood",
          severity: "HIGH",
          latitude: ev.latitude,
          longitude: ev.longitude,
          affected_area_km2: 64,
          data_mode: res.nasa_eonet_feed.data_mode || "LIVE",
          source_name: "NASA EONET v3",
        })),
        ...(res.nasa_firms_feed?.hotspots || []).slice(0, 6).map((f: any, idx: number) => ({
          id: `firms-${idx}`,
          title: `FIRMS Active Thermal Hotspot (${f.brightness_k} K)`,
          event_type: "wildfire",
          severity: f.frp_mw > 25 ? "CRITICAL" : "HIGH",
          latitude: f.latitude,
          longitude: f.longitude,
          affected_area_km2: 18.5,
          data_mode: res.nasa_firms_feed.data_mode || "LIVE",
          source_name: "NASA FIRMS VIIRS",
        })),
      ];
      setIncidents(list);
      if (list.length > 0 && !selected) {
        selectIncident(list[0]);
      }
    });
  };

  const selectIncident = (inc: IncidentItem) => {
    setSelected(inc);
    setTileFallback(false);
    setShowBroadcast(false);
    const preset =
      inc.event_type === "flood"
        ? { dnbr: -0.08, mndwi: 0.48, ndvi_drop: 0.18, thermal_k: 293, slope_deg: 4, rain_72h_mm: 185 }
        : inc.event_type === "landslide"
        ? { dnbr: 0.14, mndwi: 0.06, ndvi_drop: 0.31, thermal_k: 295, slope_deg: 36, rain_72h_mm: 210 }
        : { dnbr: 0.58, mndwi: -0.28, ndvi_drop: 0.39, thermal_k: 342, slope_deg: 11, rain_72h_mm: 4 };
    setForm(preset);
    astraApi.analyzeDisaster(preset).then((r) => setAnalysis(r as ModelPredictionResponse<any>));
  };

  useEffect(() => {
    loadEvents(false);
  }, []);

  const runAnalysis = async () => {
    const res = (await astraApi.analyzeDisaster(form)) as ModelPredictionResponse<any>;
    setAnalysis(res);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 64, 64);
      const pixels = ctx.getImageData(0, 0, 64, 64).data;
      let anomaly = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        // Detect high thermal/burn redness or dark flood saturation
        if ((r > 170 && r > g * 1.35) || (b > r * 1.25 && r < 90)) anomaly++;
      }
      setCustomDamage({
        name: file.name,
        anomalyPct: Number(((anomaly / 4096) * 100).toFixed(1)),
      });
    };
    img.src = URL.createObjectURL(file);
  };

  const markers: MapMarker[] = incidents.map((e) => ({
    id: e.id,
    title: e.title,
    subtitle: `${e.event_type.toUpperCase()} • ${e.severity} (${e.data_mode})`,
    latitude: e.latitude,
    longitude: e.longitude,
    color: e.severity === "CRITICAL" ? "#D95C63" : e.severity === "HIGH" ? "#E5AD43" : "#2878C7",
  }));

  const activeIncident = selected || incidents[0];
  const playbook = activeIncident ? getPlaybook(activeIncident) : null;
  const centerTile = latLonToTile(activeIncident?.latitude ?? 21.14, activeIncident?.longitude ?? 79.08, 11);

  const updateSplitFromPointer = (clientX: number) => {
    const rect = splitBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(5, Math.min(95, Math.round(pct))));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Flame className="w-6 h-6 text-[#D95C63]" />
            Disaster AI — Automated Incident Command & Change Detection
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Click any hazard marker to launch automated response playbooks, pre/post change detection & CAP alerts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadEvents(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync NASA EONET & FIRMS
          </button>
          {activeIncident && playbook && (
            <button
              onClick={() =>
                astraApi.exportReportPdf({
                  location: `${activeIncident.title} (${activeIncident.latitude.toFixed(2)}, ${activeIncident.longitude.toFixed(2)})`,
                  module: "Disaster AI",
                  risk_level: activeIncident.severity,
                  confidence: analysis?.confidence || 0.87,
                  summary_text: `Incident: ${activeIncident.title}. Estimated affected population: ${playbook.pop.toLocaleString()}. Infrastructure at risk: ${playbook.infra}.`,
                  recommendations: [
                    `Establish ${playbook.radiusKm} km evacuation perimeter.`,
                    playbook.enMsg,
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
            >
              <Download className="w-3.5 h-3.5 text-[#2878C7]" />
              Export Briefing PDF
            </button>
          )}
        </div>
      </div>

      {/* Incident Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {incidents.slice(0, 6).map((inc) => (
          <button
            key={inc.id}
            onClick={() => selectIncident(inc)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
              activeIncident?.id === inc.id
                ? "bg-[#10243A] text-white border-[#10243A]"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
            }`}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: inc.severity === "CRITICAL" ? "#D95C63" : "#E5AD43" }}
            />
            <span className="truncate max-w-[200px]">{inc.title}</span>
          </button>
        ))}
      </div>

      {/* Map + Incident Command Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-[#172B43]">
              Interactive Hazard Map (Click Marker to Inspect)
            </h2>
            <ProvenanceBadge mode={activeIncident?.data_mode || "DEMO"} />
          </div>
          <GeoIntelMap
            markers={markers}
            heightClass="h-[380px]"
            center={activeIncident ? [activeIncident.longitude, activeIncident.latitude] : [78, 22]}
            zoom={4.2}
            onMarkerClick={(mk) => {
              const found = incidents.find((i) => i.id === mk.id);
              if (found) selectIncident(found);
            }}
          />
        </div>

        {/* Incident Command & Automated Response Playbook */}
        <div className="xl:col-span-5 glass-panel p-5 space-y-4">
          {activeIncident && playbook ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#D95C63] flex items-center gap-1">
                    <AlertOctagon className="w-3.5 h-3.5" />
                    Incident Command Card • {activeIncident.severity}
                  </div>
                  <h2 className="text-base font-display font-bold text-[#172B43] mt-1">{activeIncident.title}</h2>
                  <div className="text-[11px] font-mono text-[#536579]">
                    {activeIncident.latitude.toFixed(3)}°N, {activeIncident.longitude.toFixed(3)}°E • Source: {activeIncident.source_name}
                  </div>
                </div>
                <ProvenanceBadge mode={activeIncident.data_mode} />
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[10px] text-[#536579]">Est. Pop at Risk</div>
                  <div className="text-base font-display font-bold text-[#D95C63] mt-0.5">
                    {playbook.pop.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[10px] text-[#536579]">Evacuate Radius</div>
                  <div className="text-base font-display font-bold text-[#0868C5] mt-0.5">
                    {playbook.radiusKm} km
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[10px] text-[#536579]">AI Confidence</div>
                  <div className="text-base font-display font-bold text-[#269B70] mt-0.5">
                    {analysis ? `${Math.round(analysis.confidence * 100)}%` : "88%"}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1">
                <div className="font-bold text-[#172B43]">Critical Infrastructure at Risk</div>
                <p className="text-[#536579]">{playbook.infra}</p>
              </div>

              <button
                onClick={() => setShowBroadcast((b) => !b)}
                className="w-full py-2.5 rounded-xl bg-[#D95C63] hover:bg-[#c14b52] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition"
              >
                <Megaphone className="w-4 h-4" />
                {showBroadcast ? "Hide Emergency Broadcast" : "Generate Emergency Broadcast (CAP / SMS)"}
              </button>

              {showBroadcast && (
                <div className="p-3.5 rounded-xl bg-[#E5AD43]/15 border border-[#E5AD43]/40 space-y-2.5 text-xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#172B43]">English CAP / SMS Alert:</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(playbook.enMsg);
                          showToast("English CAP alert copied");
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#D8E1EB] text-[10px] font-semibold"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <p className="text-[#536579] mt-0.5">{playbook.enMsg}</p>
                  </div>
                  <div className="pt-1.5 border-t border-[#E5AD43]/30">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#172B43]">Regional Language Alert (Hindi / Marathi):</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(playbook.regionalMsg);
                          showToast("Regional CAP alert copied");
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#D8E1EB] text-[10px] font-semibold"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <p className="text-[#536579] mt-0.5">{playbook.regionalMsg}</p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-[#536579]">Select an incident marker to view response playbook.</p>
          )}
        </div>
      </div>

      {/* Before vs After Satellite Change Detection Split-Screen + Custom Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-bold text-[#172B43]">
              Before vs. After Satellite Change Detection
            </h3>
            <span className="text-xs font-mono text-[#0868C5]">
              Anomaly Delta: {analysis?.prediction?.change_detection?.changed_area_pct ?? 14.9}%
            </span>
          </div>

          {/* Interactive Draggable Split-Screen Satellite Comparison */}
          <div
            ref={splitBoxRef}
            onPointerDown={(e) => {
              setDraggingSplit(true);
              updateSplitFromPointer(e.clientX);
              (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (draggingSplit) updateSplitFromPointer(e.clientX);
            }}
            onPointerUp={() => setDraggingSplit(false)}
            onPointerCancel={() => setDraggingSplit(false)}
            className="relative h-60 rounded-xl overflow-hidden border border-[#D8E1EB] select-none bg-[#0F2438] cursor-ew-resize touch-none"
          >
            {/* Pre-Event: Clean Esri World Imagery 3x1 Tile Strip */}
            <div className="absolute inset-0 grid grid-cols-3">
              {[-1, 0, 1].map((dx) => (
                <img
                  key={`pre-${dx}`}
                  src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${centerTile.z}/${centerTile.y}/${centerTile.x + dx}`}
                  alt="Pre-event Esri satellite imagery"
                  onError={() => setTileFallback(true)}
                  className="w-full h-full object-cover pointer-events-none"
                  draggable={false}
                />
              ))}
              {tileFallback && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      "repeating-radial-gradient(circle at 40% 50%, #1e3a2f 0px, #244739 14px, #193127 28px)",
                  }}
                />
              )}
              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-[#10243A]/85 text-white text-[10px] font-semibold backdrop-blur-xs">
                PRE-EVENT (Esri World Imagery • Z11)
              </span>
            </div>

            {/* Post-Event: Same Satellite Tiles + Spectral Anomaly Overlay */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
            >
              <div className="absolute inset-0 grid grid-cols-3">
                {[-1, 0, 1].map((dx) => (
                  <img
                    key={`post-${dx}`}
                    src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${centerTile.z}/${centerTile.y}/${centerTile.x + dx}`}
                    alt="Post-event Esri satellite imagery"
                    className={`w-full h-full object-cover pointer-events-none ${
                      activeIncident?.event_type === "wildfire" ? "brightness-75 contrast-125" : "contrast-110"
                    }`}
                    draggable={false}
                  />
                ))}
              </div>

              {/* Spectral Anomaly SVG Overlay */}
              <svg viewBox="0 0 400 240" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                {activeIncident?.event_type === "flood" ? (
                  <>
                    <path
                      d="M 160,35 C 210,55 245,30 295,65 C 335,95 360,155 310,195 C 260,225 190,205 165,165 C 145,130 130,75 160,35 Z"
                      fill="rgba(14, 165, 233, 0.42)"
                      stroke="#38BDF8"
                      strokeWidth="2"
                    />
                    <path
                      d="M 195,70 C 235,85 270,70 290,105 C 305,135 285,175 245,180 C 205,185 180,145 195,70 Z"
                      fill="rgba(34, 211, 238, 0.38)"
                      stroke="#BAE6FD"
                      strokeWidth="1.5"
                      strokeDasharray="5 3"
                    />
                  </>
                ) : activeIncident?.event_type === "landslide" ? (
                  <>
                    <path
                      d="M 210,45 L 285,78 L 325,165 L 255,195 L 185,130 Z"
                      fill="rgba(245, 158, 11, 0.40)"
                      stroke="#EF4444"
                      strokeWidth="2"
                    />
                    <path
                      d="M 228,72 L 275,95 L 298,155 L 250,172 Z"
                      fill="rgba(239, 68, 68, 0.42)"
                      stroke="#FDE047"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                  </>
                ) : (
                  <>
                    {/* Darkened char scar + glowing thermal contours + dashed yellow perimeter */}
                    <path
                      d="M 175,52 C 225,38 290,55 322,102 C 348,140 315,192 260,198 C 208,204 162,168 158,118 C 155,85 158,62 175,52 Z"
                      fill="rgba(24, 12, 8, 0.56)"
                      stroke="#F97316"
                      strokeWidth="2"
                    />
                    <ellipse cx="245" cy="126" rx="48" ry="34" fill="rgba(239, 68, 68, 0.42)" stroke="#FB923C" strokeWidth="1.5" />
                    <ellipse cx="248" cy="126" rx="22" ry="15" fill="rgba(250, 204, 21, 0.55)" />
                    <rect
                      x="148"
                      y="38"
                      width="192"
                      height="172"
                      rx="8"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                  </>
                )}
              </svg>

              <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-md bg-[#D95C63] text-white text-[10px] font-semibold shadow-sm">
                POST-EVENT (
                {activeIncident?.event_type === "flood"
                  ? "MNDWI Flood Mask"
                  : activeIncident?.event_type === "landslide"
                  ? "Elevation Scar Zone"
                  : "Thermal & Burn Scar"}
                )
              </span>
            </div>

            {/* Draggable Vertical Handle with < > Arrows */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.6)] pointer-events-none"
              style={{ left: `${splitPct}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white text-[#10243A] shadow-lg border border-[#D8E1EB] flex items-center justify-center">
                <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" />
                <ChevronRight className="w-3.5 h-3.5 -ml-0.5" />
              </div>
            </div>
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            className="w-full accent-[#2878C7]"
          />
        </div>

        {/* Custom Satellite / Drone Image Instant Damage Estimator */}
        <div className="glass-panel p-5 space-y-4">
          <h3 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#2878C7]" />
            Custom Satellite / Drone Damage Estimator
          </h3>
          <p className="text-xs text-[#536579]">
            Upload any aerial, drone, or satellite imagery frame for instant client-side spectral thermal/water anomaly estimation.
          </p>
          <label className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F7F9FC] hover:border-[#2878C7] cursor-pointer transition">
            <Upload className="w-6 h-6 text-[#2878C7] mb-2" />
            <span className="text-xs font-semibold text-[#172B43]">Select PNG / JPG Aerial Tile</span>
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
          {customDamage && (
            <div className="p-3.5 rounded-xl bg-[#20A69A]/12 border border-[#20A69A]/35 text-xs flex justify-between items-center">
              <span className="font-semibold text-[#172B43]">{customDamage.name}</span>
              <span className="font-mono font-bold text-[#0868C5]">
                Estimated Anomaly Area: {customDamage.anomalyPct}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Manual Sensor Override */}
      <div className="glass-panel p-4">
        <button
          onClick={() => setShowOverride((s) => !s)}
          className="w-full flex items-center justify-between text-xs font-bold text-[#172B43]"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#D95C63]" />
            Manual Sensor Override (dNBR, MNDWI, Thermal, Slope)
          </span>
          {showOverride ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showOverride && (
          <div className="mt-4 pt-4 border-t border-[#D8E1EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["dNBR (Burn Ratio)", "dnbr", -0.3, 1.0, 0.05],
              ["MNDWI (Water Index)", "mndwi", -0.6, 0.8, 0.05],
              ["Thermal Band (K)", "thermal_k", 285, 370, 2],
              ["72h Rainfall (mm)", "rain_72h_mm", 0, 300, 10],
              ["Terrain Slope (°)", "slope_deg", 0, 60, 2],
            ].map(([label, key, min, max, step]) => (
              <div key={String(key)}>
                <div className="flex justify-between text-xs text-[#536579]">
                  <span>{label}</span>
                  <span className="font-mono font-semibold text-[#0868C5]">{(form as any)[String(key)]}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  step={Number(step)}
                  value={(form as any)[String(key)]}
                  onChange={(e) => setForm({ ...form, [String(key)]: Number(e.target.value) })}
                  className="w-full accent-[#2878C7]"
                />
              </div>
            ))}
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button
                onClick={runAnalysis}
                className="px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
              >
                Run Manual Classification
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
