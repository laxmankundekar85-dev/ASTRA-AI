import { useRef, useState } from "react";
import { AlertTriangle, ImageUp, Layers, RefreshCw } from "lucide-react";

export interface PixelBreakdown {
  vegetationPct: number;
  waterPct: number;
  burnedPct: number;
  barePct: number;
  severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
}

interface VisionVerdict {
  isAerial: boolean;
  detected: string;
}

const AERIAL_ALLOWLIST = [
  "valley",
  "volcano",
  "seashore",
  "coast",
  "promontory",
  "lakeside",
  "sandbar",
  "cliff",
  "alp",
  "dam",
  "viaduct",
  "breakwater",
  "coral reef",
  "geyser",
  "pier",
  "suspension bridge",
  "mountain",
  "glacier",
  "iceberg",
  "rapids",
  "maze",
];

let cachedModelPromise: Promise<any> | null = null;

async function getMobileNetModel() {
  if (!cachedModelPromise) {
    cachedModelPromise = (async () => {
      await import("@tensorflow/tfjs");
      const mobilenet = await import("@tensorflow-models/mobilenet");
      return mobilenet.load({ version: 2, alpha: 1.0 });
    })();
  }
  return cachedModelPromise;
}

async function tryGeminiAerialValidation(
  compressedDataUrl: string
): Promise<VisionVerdict | null> {
  const apiKey = (import.meta.env.VITE_GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;

  try {
    const base64 = compressedDataUrl.split(",")[1];
    if (!base64) return null;
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Is this a top-down satellite, drone, or aerial photograph of outdoor terrain, buildings, water, or a disaster zone? Reply ONLY JSON: {"isAerial": boolean, "detected": string}',
                },
                { inline_data: { mime_type: "image/jpeg", data: base64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (typeof parsed?.isAerial === "boolean") {
      return {
        isAerial: parsed.isAerial,
        detected: String(parsed.detected || "Non-aerial image"),
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function runMobileNetGatekeeper(img: HTMLImageElement): Promise<VisionVerdict> {
  try {
    const model = await getMobileNetModel();
    const predictions: Array<{ className: string; probability: number }> = await model.classify(img, 3);
    if (!predictions || predictions.length === 0) {
      return { isAerial: false, detected: "unrecognized object" };
    }
    const topPrediction = predictions[0].className;
    const matched = predictions.some((p) => {
      const lower = p.className.toLowerCase();
      return AERIAL_ALLOWLIST.some((kw) => lower.includes(kw));
    });
    return {
      isAerial: matched,
      detected: topPrediction,
    };
  } catch {
    // Fail-closed: if classifier cannot confirm outdoor/aerial imagery, reject
    return { isAerial: false, detected: "unverified image (Vision AI unavailable)" };
  }
}

export function DamagePixelEstimator({
  onAnalysisComplete,
}: {
  onAnalysisComplete?: (stats: PixelBreakdown | null) => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [maskUrl, setMaskUrl] = useState<string | null>(null);
  const [showMask, setShowMask] = useState(true);
  const [stats, setStats] = useState<PixelBreakdown | null>(null);
  const [validating, setValidating] = useState(false);
  const [rejectedLabel, setRejectedLabel] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setImageUrl(dataUrl);
      setStats(null);
      setMaskUrl(null);
      setRejectedLabel(null);
      setValidating(true);
      onAnalysisComplete?.(null);

      const img = new Image();
      img.onload = async () => {
        const w = Math.min(320, img.width || 320);
        const h = Math.max(180, Math.round((img.height / Math.max(1, img.width)) * w));
        const canvas = canvasRef.current || document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setValidating(false);
          setRejectedLabel("canvas initialization error");
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);

        // 1. Real AI Vision Gatekeeper (Gemini Vision if key set -> else lazy-loaded TensorFlow MobileNet)
        const compressedJpeg = canvas.toDataURL("image/jpeg", 0.75);
        const geminiVerdict = await tryGeminiAerialValidation(compressedJpeg);
        const verdict = geminiVerdict ?? (await runMobileNetGatekeeper(img));

        setValidating(false);

        if (!verdict.isAerial) {
          setRejectedLabel(verdict.detected);
          setStats(null);
          setMaskUrl(null);
          onAnalysisComplete?.(null);
          return;
        }

        // 2. Confirmed aerial/terrain imagery -> run pixel damage classifier & heat-mask overlay
        const frame = ctx.getImageData(0, 0, w, h);
        const d = frame.data;
        const maskFrame = ctx.createImageData(w, h);
        const md = maskFrame.data;

        let veg = 0;
        let water = 0;
        let burned = 0;
        let bare = 0;
        const total = w * h;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          if (r > g + 28 && r > b + 28 && r > 110) {
            burned++;
            md[i] = 239;
            md[i + 1] = 68;
            md[i + 2] = 68;
            md[i + 3] = 175;
          } else if (lum < 58 && Math.abs(r - g) < 18 && Math.abs(g - b) < 18) {
            burned++;
            md[i] = 220;
            md[i + 1] = 38;
            md[i + 2] = 38;
            md[i + 3] = 155;
          } else if (b > r + 15 && b >= g) {
            water++;
            md[i] = 6;
            md[i + 1] = 182;
            md[i + 2] = 212;
            md[i + 3] = 165;
          } else if (g > r + 10 && g > b + 8) {
            veg++;
            md[i] = 34;
            md[i + 1] = 197;
            md[i + 2] = 94;
            md[i + 3] = 110;
          } else {
            bare++;
            md[i] = 245;
            md[i + 1] = 158;
            md[i + 2] = 11;
            md[i + 3] = 120;
          }
        }

        ctx.putImageData(maskFrame, 0, 0);
        setMaskUrl(canvas.toDataURL("image/png"));

        const vegetationPct = Number(((veg / total) * 100).toFixed(1));
        const waterPct = Number(((water / total) * 100).toFixed(1));
        const burnedPct = Number(((burned / total) * 100).toFixed(1));
        const barePct = Number(((bare / total) * 100).toFixed(1));
        const hazardSum = burnedPct + waterPct;
        const severity: PixelBreakdown["severity"] =
          hazardSum >= 45 ? "CRITICAL" : hazardSum >= 25 ? "HIGH" : hazardSum >= 12 ? "MODERATE" : "LOW";

        const resultStats: PixelBreakdown = { vegetationPct, waterPct, burnedPct, barePct, severity };
        setStats(resultStats);
        onAnalysisComplete?.(resultStats);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="glass-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <ImageUp className="w-4 h-4 text-[#2878C7]" />
            Client-Side Drone / Satellite Damage Pixel Estimator
          </h2>
          <p className="text-[11px] text-[#536579]">
            Fail-closed AI Vision Gatekeeper (TensorFlow MobileNet / Gemini Vision) + HTML5 &lt;canvas&gt; damage pixel classifier
          </p>
        </div>

        <div className="flex items-center gap-2">
          {maskUrl && !rejectedLabel && (
            <button
              type="button"
              onClick={() => setShowMask((m) => !m)}
              className="px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs font-semibold text-[#172B43] flex items-center gap-1"
            >
              <Layers className="w-3.5 h-3.5 text-[#2878C7]" />
              {showMask ? "Hide Heat Mask" : "Show Heat Mask"}
            </button>
          )}
          <label className="px-3.5 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold cursor-pointer">
            Upload Aerial Image
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {imageUrl && validating ? (
        <div className="p-6 rounded-xl border border-[#D8E1EB] bg-[#F7F9FC] flex items-center justify-center gap-2.5 text-xs font-medium text-[#172B43]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#2878C7]" />
          Verifying aerial imagery with Vision AI...
        </div>
      ) : imageUrl && rejectedLabel ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 relative rounded-xl overflow-hidden border border-[#D95C63]/40 bg-[#0F172A] h-[220px]">
            <img src={imageUrl} alt="Rejected non-aerial upload" className="w-full h-full object-contain" />
          </div>
          <div className="md:col-span-7 p-4 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/40 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-[#B4383F]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Upload Rejected — Non-Aerial Image Detected
            </div>
            <p className="text-xs text-[#172B43] leading-relaxed">
              AI Vision detected: &ldquo;<strong>{rejectedLabel}</strong>&rdquo; (not satellite or drone terrain). Please upload a valid top-down aerial or satellite image.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-xl bg-[#D95C63] hover:bg-[#B4383F] text-white text-xs font-semibold"
            >
              Upload Valid Aerial Image
            </button>
          </div>
        </div>
      ) : imageUrl && stats ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-6 relative rounded-xl overflow-hidden border border-[#D8E1EB] bg-[#061321] h-[220px]">
            <img src={imageUrl} alt="Uploaded aerial" className="w-full h-full object-cover" />
            {showMask && maskUrl && (
              <img
                src={maskUrl}
                alt="Classification heat mask"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}
          </div>

          <div className="md:col-span-6 grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Vegetation / Intact</div>
              <div className="text-lg font-display font-bold text-[#269B70]">{stats.vegetationPct}%</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Water / Flooded</div>
              <div className="text-lg font-display font-bold text-[#0868C5]">{stats.waterPct}%</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Burned / Thermal</div>
              <div className="text-lg font-display font-bold text-[#D95C63]">{stats.burnedPct}%</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
              <div className="text-[#536579]">Bare / Debris</div>
              <div className="text-lg font-display font-bold text-[#9E6E12]">{stats.barePct}%</div>
            </div>
            <div className="col-span-2 p-3 rounded-xl bg-[#10243A] text-white flex items-center justify-between">
              <span className="text-xs">Classified Damage Severity</span>
              <span className="font-display font-bold text-[#22d3ee]">{stats.severity}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-xl border border-dashed border-[#D8E1EB] bg-[#F7F9FC] text-center text-xs text-[#536579]">
          Upload any drone, aerial, or satellite JPG/PNG image to verify with AI Vision and compute real pixel-level damage percentages.
        </div>
      )}
    </div>
  );
}
