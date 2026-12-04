import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, Download, Send, Sparkles, X } from "lucide-react";
import { astraApi } from "../services/api";
import { DashboardOverview } from "../types/astra";

interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  bullets?: string[];
  actionRoute?: string;
  actionLabel?: string;
  canExportPdf?: boolean;
}

const QUICK_PROMPTS = [
  "Summarize critical risks in India right now",
  "Generate Disaster Evacuation Plan",
  "How does this wildfire affect nearby AQI & Solar output?",
  "Draft Executive Briefing",
];

export function MissionCopilotDrawer({
  open,
  onClose,
  currentRoute,
  selectedLocation,
}: {
  open: boolean;
  onClose: () => void;
  currentRoute: string;
  selectedLocation: string;
}) {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: `ASTRA Mission Commander online. Context: ${currentRoute === "/" ? "Global Overview" : currentRoute} • ${selectedLocation}. Select a quick-action directive below or ask a mission question.`,
    },
  ]);

  if (!open) return null;

  const runQuery = async (promptText: string) => {
    const q = promptText.trim();
    if (!q) return;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", text: q }]);
    setInput("");
    setLoading(true);

    try {
      const dash = (await astraApi.getDashboard()) as DashboardOverview;
      const lower = q.toLowerCase();
      const disasters = dash.summary.active_disasters || [];
      const aqs = dash.summary.air_quality_records || [];
      const plants = dash.summary.solar_plants || [];
      const critical = disasters.find((d) => d.severity === "CRITICAL") || disasters[0];
      const peakAq = aqs.reduce((a, b) => (b.estimated_aqi > a.estimated_aqi ? b : a), aqs[0]);

      let reply: CopilotMessage;

      if (lower.includes("evacuation") || lower.includes("disaster")) {
        reply = {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: `Automated Evacuation Plan for ${critical?.title || "Active Hazard"} (${critical?.severity || "HIGH"}):`,
          bullets: [
            `Establish ${critical?.type === "flood" ? "18 km" : "12 km"} exclusion perimeter around ${critical?.latitude.toFixed(2)}°N, ${critical?.longitude.toFixed(2)}°E.`,
            `Affected footprint: ${critical?.affected_area_km2 || 42} km². Prioritize hospital & 132kV substation protection.`,
            "Issue bilingual English + Regional CAP/SMS broadcast from the Disaster AI Command Card.",
          ],
          actionRoute: "/disaster",
          actionLabel: "Open Disaster Command",
          canExportPdf: true,
        };
      } else if (lower.includes("wildfire") || lower.includes("solar") || lower.includes("aqi")) {
        reply = {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: "Cross-Domain Cascade Analysis (Wildfire → Atmosphere → Solar Grid):",
          bullets: [
            "1. Thermal Wildfire plumes elevate downwind AOD (>0.55), driving a +35% to +42% surface PM2.5 spike within 6–12 hours.",
            "2. Elevated aerosol optical depth + smoke advection attenuates direct irradiance by ~18%, triggering DSM under-generation risk.",
            `3. Recommended Action: Shift Bhadla/Pavagada commitment below P50 and pre-charge BESS reserves.`,
          ],
          actionRoute: "/energy",
          actionLabel: "Open Solar Optimizer",
          canExportPdf: true,
        };
      } else if (lower.includes("briefing") || lower.includes("report") || lower.includes("export")) {
        reply = {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: `Executive Briefing Ready (${selectedLocation}):`,
          bullets: [
            `Active Disasters: ${disasters.length} (${disasters.filter((d) => d.severity === "CRITICAL" || d.severity === "HIGH").length} High/Critical).`,
            `Peak Atmospheric Risk: ${peakAq?.location || "Delhi NCR"} at Est. AQI ${peakAq?.estimated_aqi || 180}.`,
            `Monitored Solar Fleet: ${plants.reduce((s, p) => s + p.capacity_mw, 0)} MW across ${plants.length} plants.`,
          ],
          canExportPdf: true,
          actionRoute: "/",
          actionLabel: "View Overview",
        };
      } else {
        reply = {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: `Critical Risk Summary (${selectedLocation}):`,
          bullets: [
            `Disaster Alert: ${critical?.title} (${critical?.severity}, ${critical?.data_mode}).`,
            `Air Quality: ${peakAq?.location} Est. AQI ${peakAq?.estimated_aqi} — vulnerable group advisory active.`,
            `Solar Grid: ${plants[0]?.name || "Bhadla"} (${plants[0]?.capacity_mw || 120} MW) — BESS pre-charge recommended for cloud ramp.`,
          ],
          actionRoute: "/atmosphere",
          actionLabel: "Inspect Atmosphere AI",
          canExportPdf: true,
        };
      }
      setMessages((m) => [...m, reply]);
    } catch {
      setMessages((m) => [
        ...m,
        { id: `err-${Date.now()}`, role: "assistant", text: "Unable to reach backend telemetry; verify server on port 8000." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#061321]/40 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#D8E1EB] flex flex-col">
        {/* Drawer Header */}
        <div className="h-16 px-5 bg-[#10243A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2878C7] flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-display font-bold">ASTRA Mission Commander</div>
              <div className="text-[10px] text-[#AAB9CA] font-mono">CONTEXT-AWARE AI COPILOT</div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[#AAB9CA] hover:text-white hover:bg-[#17314D]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick-Action Prompts */}
        <div className="p-3.5 bg-[#F7F9FC] border-b border-[#D8E1EB] space-y-2 shrink-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#536579] flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#20A69A]" />
            Quick-Action Directives
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                onClick={() => runQuery(qp)}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#D8E1EB] hover:border-[#2878C7] text-[11px] text-[#172B43] font-medium text-left transition"
              >
                {qp}
              </button>
            ))}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[90%] rounded-2xl p-3.5 text-xs space-y-2 ${
                  m.role === "user"
                    ? "bg-[#2878C7] text-white"
                    : "bg-[#F7F9FC] border border-[#D8E1EB] text-[#172B43]"
                }`}
              >
                <div className="font-medium leading-relaxed">{m.text}</div>
                {m.bullets && (
                  <ul className="space-y-1 text-[11px] text-[#536579] list-disc pl-4">
                    {m.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
                {(m.actionRoute || m.canExportPdf) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {m.actionRoute && (
                      <button
                        onClick={() => {
                          navigate(m.actionRoute!);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2878C7] text-white text-[10px] font-semibold"
                      >
                        {m.actionLabel}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {m.canExportPdf && (
                      <button
                        onClick={() =>
                          astraApi.exportReportPdf({
                            location: selectedLocation,
                            module: "Mission Commander Briefing",
                            risk_level: "HIGH",
                            summary_text: `${m.text} ${(m.bullets || []).join(" ")}`,
                            recommendations: m.bullets || [],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#D8E1EB] text-[#172B43] text-[10px] font-semibold"
                      >
                        <Download className="w-3 h-3 text-[#2878C7]" />
                        Export PDF
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && <div className="text-xs text-[#2878C7] animate-pulse">Analyzing multi-domain telemetry...</div>}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery(input);
          }}
          className="p-3 border-t border-[#D8E1EB] bg-white flex gap-2 shrink-0"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask ASTRA Mission Commander..."
            className="flex-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#2878C7]"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
