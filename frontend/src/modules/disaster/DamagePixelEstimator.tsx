import { useRef, useState } from "react";
import { AlertTriangle, ImageUp, Layers, RefreshCw } from "lucide-react";

export interface PixelBreakdown {
  vegetationPct: number;
  waterPct: number;
  burnedPct: number;
  barePct: number;
  severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
}

interface ValidationResult {
  isAerial: boolean;
  detectedType: string;
  reason: string;
}

async function tryGeminiAerialValidation(
  compressedDataUrl: string
): Promise<ValidationResult | null> {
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
        signal: AbortSignal.timeout(9000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Is this a real top-down satellite, aerial, or drone image of land, water, buildings, or a disaster zone? Reply JSON: { "isAerial": boolean, "detectedType": string, "reason": string }',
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
        detectedType: String(parsed.detectedType || "Non-aerial image"),
        reason: String(parsed.reason || "Classified by Vision AI."),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function runClientSideAerialValidator(
  d: Uint8ClampedArray,
  w: number,
  h: number
): ValidationResult {
  const total = w * h;
  let paperPixels = 0;
  let sharpTextEdges = 0;
  let centralPixels = 0;
  let centralSkinPixels = 0;

  // Coarse 16-step RGB histogram to find dominant color
  const bins = new Map<string, { count: number; r: number; g: number; b: number }>();

  const xMin = Math.floor(w * 0.25);
  const xMax = Math.floor(w * 0.75);
  const yMin = Math.floor(h * 0.25);
  const yMax = Math.floor(h * 0.75);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (sat < 0.22 && lum > 175) {
        paperPixels++;
      }

      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const existing = bins.get(key);
      if (existing) {
        existing.count++;
      } else {
        bins.set(key, { count: 1, r, g, b });
      }

      // Horizontal & vertical sharp grayscale contrast transitions
      if (x > 0 && y > 0) {
        const iLeft = (y * w + (x - 1)) * 4;
        const iUp = ((y - 1) * w + x) * 4;
        const lumLeft = 0.299 * d[iLeft] + 0.587 * d[iLeft + 1] + 0.114 * d[iLeft + 2];
        const lumUp = 0.299 * d[iUp] + 0.587 * d[iUp + 1] + 0.114 * d[iUp + 2];
        if (Math.abs(lum - lumLeft) > 68 || Math.abs(lum - lumUp) > 68) {
          sharpTextEdges++;
        }
      }

      // Central portrait skin-tone check
      if (x >= xMin && x <= xMax && y >= yMin && y <= yMax) {
        centralPixels++;
        if (
          r > 95 &&
          g > 40 &&
          b > 20 &&
          max - min > 15 &&
          Math.abs(r - g) > 15 &&
          r > g &&
          r > b
        ) {
          centralSkinPixels++;
        }
      }
    }
  }

  // Find dominant color and count pixels within ±20 RGB band of it
  let dom = { count: 0, r: 255, g: 255, b: 255 };
  bins.forEach((v) => {
    if (v.count > dom.count) dom = v;
  });

  let narrowBandCount = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (
      Math.abs(d[i] - dom.r) <= 20 &&
      Math.abs(d[i + 1] - dom.g) <= 20 &&
      Math.abs(d[i + 2] - dom.b) <= 20
    ) {
      narrowBandCount++;
    }
  }

  const paperPct = (paperPixels / total) * 100;
  const bandPct = (narrowBandCount / total) * 100;
  const edgePct = (sharpTextEdges / total) * 100;
  const centralSkinPct = centralPixels > 0 ? (centralSkinPixels / centralPixels) * 100 : 0;
  const domLum = 0.299 * dom.r + 0.587 * dom.g + 0.114 * dom.b;
  const domMax = Math.max(dom.r, dom.g, dom.b);
  const domSat = domMax === 0 ? 0 : (domMax - Math.min(dom.r, dom.g, dom.b)) / domMax;

  if (paperPct >= 38 && edgePct >= 2.2) {
    return {
      isAerial: false,
      detectedType: "Document / Marksheet / Text Table",
      reason: `Detected a scanned document or printed table (${paperPct.toFixed(0)}% bright paper background with sharp text edges) rather than satellite or drone terrain.`,
    };
  }

  if (paperPct >= 45) {
    return {
      isAerial: false,
      detectedType: "Document / White-Background Screenshot",
      reason: `Detected ${paperPct.toFixed(0)}% uniform low-saturation bright background typical of documents or UI screenshots.`,
    };
  }

  if (bandPct > 55 && (domLum > 165 || (domSat < 0.18 && bandPct > 65))) {
    return {
      isAerial: false,
      detectedType: "Uniform Background / Screenshot",
      reason: `${bandPct.toFixed(0)}% of pixels cluster within a narrow ±20 RGB band around a flat neutral color.`,
    };
  }

  if (centralSkinPct >= 28 && edgePct < 10) {
    return {
      isAerial: false,
      detectedType: "Human Portrait / Selfie",
      reason: `Central frame contains ${centralSkinPct.toFixed(0)}% human skin-tone pixels with smooth non-terrain texture.`,
    };
  }

  return {
    isAerial: true,
    detectedType: "Aerial / Satellite Terrain",
    reason: "Terrain spectral & texture checks passed.",
  };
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
  const [validationError, setValidationError] = useState<ValidationResult | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setImageUrl(dataUrl);
      setStats(null);
      setMaskUrl(null);
      setValidationError(null);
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
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const frame = ctx.getImageData(0, 0, w, h);
        const d = frame.data;

        // 1. Primary Check (if Gemini API key is configured) -> else Client-Side Fallback Validator
        const compressedJpeg = canvas.toDataURL("image/jpeg", 0.75);
        const aiCheck = await tryGeminiAerialValidation(compressedJpeg);
        const verdict = aiCheck ?? runClientSideAerialValidator(d, w, h);

        setValidating(false);

        if (!verdict.isAerial) {
          setValidationError(verdict);
          setStats(null);
          setMaskUrl(null);
          onAnalysisComplete?.(null);
          return;
        }

        // 2. Valid aerial imagery -> run pixel damage classifier & heat-mask overlay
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
            Validates aerial/satellite imagery first, then runs HTML5 &lt;canvas&gt; RGB pixel classification &amp; heat-masking
          </p>
        </div>

        <div className="flex items-center gap-2">
          {maskUrl && !validationError && (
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
        <div className="p-6 rounded-xl border border-[#D8E1EB] bg-[#F7F9FC] flex items-center justify-center gap-2 text-xs text-[#536579]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#2878C7]" />
          Validating whether uploaded image is aerial or satellite terrain...
        </div>
      ) : imageUrl && validationError ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 relative rounded-xl overflow-hidden border border-[#D95C63]/40 bg-[#061321] h-[220px]">
            <img src={imageUrl} alt="Rejected non-aerial upload" className="w-full h-full object-contain bg-[#0F172A]" />
          </div>
          <div className="md:col-span-7 p-4 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/40 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-[#B4383F]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Invalid Image — Not Aerial or Satellite Imagery
            </div>
            <div className="text-xs font-semibold text-[#172B43]">
              Detected: {validationError.detectedType}
            </div>
            <p className="text-xs text-[#536579] leading-relaxed">{validationError.reason}</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-xl bg-[#D95C63] hover:bg-[#B4383F] text-white text-xs font-semibold"
            >
              Try Another Aerial Image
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
          Upload any drone, aerial, or satellite JPG/PNG image to validate terrain and compute real pixel-level damage percentages.
        </div>
      )}
    </div>
  );
}
