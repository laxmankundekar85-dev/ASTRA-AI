import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Copy, Download, GitCompare, History, Search, X } from "lucide-react";
import { astraApi } from "../../services/api";
import { generateAstraReport } from "../../utils/generateAstraReport";

function formatOutputBadge(module: string, out: Record<string, any>) {
  if (!out) return { text: "Completed", cls: "bg-[#2878C7]/12 text-[#0868C5]" };
  if (module === "atmosphere") {
    const aqi = out.estimated_aqi ?? "--";
    const pm = out.estimated_pm25 ?? "--";
    const severe = Number(aqi) > 150;
    return {
      text: `AQI ${aqi} • PM₂.₅ ${pm} µg/m³`,
      cls: severe ? "bg-[#D95C63]/15 text-[#D95C63]" : "bg-[#20A69A]/15 text-[#157B72]",
    };
  }
  if (module === "disaster") {
    const hc = out.hazard_class || "EVENT";
    const sev = out.severity || "MODERATE";
    return {
      text: `${hc} • ${sev}`,
      cls: sev === "CRITICAL" || sev === "HIGH" ? "bg-[#D95C63]/15 text-[#D95C63]" : "bg-[#E5AD43]/20 text-[#9E6E12]",
    };
  }
  if (module === "agriculture") {
    const st = out.health_status || "NOMINAL";
    return {
      text: st.replace("_", " "),
      cls: st === "HEALTHY" ? "bg-[#269B70]/15 text-[#1D7D59]" : "bg-[#E5AD43]/20 text-[#9E6E12]",
    };
  }
  if (module === "energy") {
    return {
      text: `Bid: ${out.recommended_commitment_mw ?? "--"} MW`,
      cls: "bg-[#2878C7]/12 text-[#0868C5]",
    };
  }
  return {
    text: out.risk_tier || "SIMULATED",
    cls: "bg-[#536579]/15 text-[#172B43]",
  };
}

export function HistoricalPage() {
  const [moduleFilter, setModuleFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [predictions, setPredictions] = useState<Array<any>>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [inspected, setInspected] = useState<any | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    astraApi.getHistory(moduleFilter).then((res) => {
      const raw = res.predictions || [];
      // Deduplicate identical consecutive runs
      const deduped: any[] = [];
      for (const item of raw) {
        const prev = deduped[deduped.length - 1];
        if (
          prev &&
          prev.module === item.module &&
          JSON.stringify(prev.output_summary) === JSON.stringify(item.output_summary) &&
          String(prev.created_at || "").slice(0, 16) === String(item.created_at || "").slice(0, 16)
        ) {
          continue;
        }
        deduped.push(item);
      }
      setPredictions(deduped);
    });
  }, [moduleFilter]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return predictions;
    return predictions.filter(
      (p) =>
        String(p.module).toLowerCase().includes(q) ||
        String(p.model_name).toLowerCase().includes(q) ||
        JSON.stringify(p.input_summary).toLowerCase().includes(q) ||
        JSON.stringify(p.output_summary).toLowerCase().includes(q)
    );
  }, [predictions, searchText]);

  const moduleCounts = useMemo(() => {
    const counts: Record<string, number> = { atmosphere: 0, disaster: 0, agriculture: 0, energy: 0, space: 0 };
    filtered.forEach((p) => {
      counts[p.module] = (counts[p.module] || 0) + 1;
    });
    return Object.entries(counts).map(([module, runs]) => ({ module, runs }));
  }, [filtered]);

  const confSeries = useMemo(
    () =>
      filtered
        .slice(0, 15)
        .reverse()
        .map((p) => ({
          id: `#${p.id}`,
          confidence: Math.round((p.confidence || 0.8) * 100),
        })),
    [filtered]
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 2 ? [prev[1], id] : [...prev, id]
    );
  };

  const compareRuns = selectedIds.map((id) => predictions.find((p) => p.id === id)).filter(Boolean);

  const exportCsv = () => {
    const header = "id,module,model_name,confidence,created_at,output_summary\n";
    const rows = filtered
      .map(
        (p) =>
          `${p.id},${p.module},"${p.model_name}",${p.confidence},${p.created_at},"${JSON.stringify(p.output_summary).replace(/"/g, '""')}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `astra_prediction_history_${moduleFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <History className="w-6 h-6 text-[#2878C7]" />
            Historical Data — Searchable Audit & Trend Explorer
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Inspect persisted AI runs, analyze confidence trends & compare two historical runs side-by-side
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              generateAstraReport({
                moduleName: "Historical Data",
                reportTitle: `Audit Trail (${moduleFilter.toUpperCase()})`,
                statusLabel: "AUDIT LOG",
                location: `Filter: ${moduleFilter}`,
                coordinates: `${filtered.length} persisted runs`,
                providers: ["ASTRA Prediction Store"],
                kpis: [
                  { label: "Total Records", value: `${filtered.length}`, sub: `Filter: ${moduleFilter}` },
                  { label: "Selected Compare", value: `${compareRuns.length} / 2`, sub: "Side-by-side runs" },
                  { label: "Latest Module", value: String(filtered[0]?.module || "—").toUpperCase(), sub: filtered[0]?.model_name || "" },
                  { label: "Latest Confidence", value: filtered[0] ? `${Math.round((filtered[0].confidence || 0) * 100)}%` : "—", sub: String(filtered[0]?.created_at || "").slice(0, 16) },
                ],
                tables: [
                  {
                    title: "Persisted Prediction Audit Log (Latest 15)",
                    head: ["ID", "Module", "Model", "Confidence", "Output Summary", "Timestamp"],
                    body: filtered.slice(0, 15).map((p) => [
                      p.id,
                      String(p.module).toUpperCase(),
                      p.model_name,
                      `${Math.round((p.confidence || 0) * 100)}%`,
                      formatOutputBadge(p.module, p.output_summary).text,
                      String(p.created_at || "").slice(0, 16).replace("T", " "),
                    ]),
                  },
                ],
                recommendations: [
                  "Review low-confidence historical runs alongside live telemetry drift.",
                  "Use CSV export for bulk offline statistical audits.",
                ],
                filenamePrefix: "astra-historical-audit",
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
          >
            <Download className="w-3.5 h-3.5 text-[#2878C7]" />
            Export Briefing PDF
          </button>
          <button
            disabled={compareRuns.length !== 2}
            onClick={() => setShowCompare(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              compareRuns.length === 2
                ? "bg-[#20A69A] text-white border-[#17877D]"
                : "bg-white text-[#8291A3] border-[#D8E1EB] cursor-not-allowed"
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            Compare Selected ({compareRuns.length}/2)
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Compact Trend Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-4">
          <h2 className="text-xs font-display font-bold text-[#172B43] mb-2">
            Predictions & Anomalies Logged by Module
          </h2>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={moduleCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                <XAxis dataKey="module" stroke="#536579" fontSize={10} />
                <YAxis stroke="#536579" fontSize={10} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                <Bar dataKey="runs" fill="#2878C7" radius={[6, 6, 0, 0]} name="Logged Runs" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-4">
          <h2 className="text-xs font-display font-bold text-[#172B43] mb-2">
            Model Confidence Distribution (%)
          </h2>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={confSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                <XAxis dataKey="id" stroke="#536579" fontSize={10} />
                <YAxis domain={[50, 100]} stroke="#536579" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#D8E1EB", borderRadius: "12px" }} />
                <Area type="monotone" dataKey="confidence" stroke="#20A69A" fill="#20A69A" fillOpacity={0.22} name="Confidence %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["all", "atmosphere", "disaster", "agriculture", "energy", "space"].map((mod) => (
            <button
              key={mod}
              onClick={() => setModuleFilter(mod)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
                moduleFilter === mod
                  ? "bg-[#2878C7] text-white border-[#0868C5]"
                  : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
              }`}
            >
              {mod}
            </button>
          ))}
        </div>
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search runs, locations, models..."
            className="w-full bg-white border border-[#D8E1EB] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#172B43]"
          />
        </div>
      </div>

      {/* Audit Table */}
      <div className="glass-panel p-5 overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="text-xs text-[#536579]">No prediction records match your filter.</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="text-[#536579] border-b border-[#D8E1EB]">
              <tr>
                <th className="py-2.5 w-8">Cmp</th>
                <th className="py-2.5">Run</th>
                <th className="py-2.5">Module</th>
                <th className="py-2.5">Model</th>
                <th className="py-2.5">Confidence</th>
                <th className="py-2.5">Outcome Summary</th>
                <th className="py-2.5">Timestamp (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8E1EB]/70">
              {filtered.map((p) => {
                const badge = formatOutputBadge(p.module, p.output_summary);
                return (
                  <tr
                    key={p.id}
                    onClick={() => setInspected(p)}
                    className="hover:bg-[#F7F9FC] cursor-pointer transition"
                  >
                    <td className="py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelect(p.id)}
                        className="accent-[#2878C7]"
                      />
                    </td>
                    <td className="py-2.5 font-mono text-[#536579]">#{p.id}</td>
                    <td className="py-2.5 font-bold uppercase text-[#2878C7]">{p.module}</td>
                    <td className="py-2.5 text-[#172B43]">{p.model_name}</td>
                    <td className="py-2.5 font-mono font-semibold text-[#269B70]">
                      {Math.round((p.confidence || 0) * 100)}%
                    </td>
                    <td className="py-2.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-[#536579]">{p.created_at?.slice(0, 19)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Slide-Over Run Inspector */}
      {inspected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#061321]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#D8E1EB] flex flex-col">
            <div className="h-14 px-5 bg-[#10243A] text-white flex items-center justify-between">
              <span className="text-sm font-display font-bold">Run Inspector #{inspected.id}</span>
              <button onClick={() => setInspected(null)} className="text-[#AAB9CA] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-1">
                <div><strong>Module:</strong> <span className="uppercase text-[#2878C7] font-bold">{inspected.module}</span></div>
                <div><strong>Model:</strong> {inspected.model_name}</div>
                <div><strong>Confidence:</strong> {Math.round((inspected.confidence || 0) * 100)}%</div>
                <div><strong>Timestamp:</strong> {inspected.created_at}</div>
              </div>
              <div>
                <div className="font-bold text-[#172B43] mb-1">Formatted Inputs</div>
                <pre className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(inspected.input_summary, null, 2)}
                </pre>
              </div>
              <div>
                <div className="font-bold text-[#172B43] mb-1">Formatted Outputs</div>
                <pre className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(inspected.output_summary, null, 2)}
                </pre>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(inspected, null, 2));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="w-full py-2 rounded-xl bg-[#2878C7] text-white font-semibold flex items-center justify-center gap-2"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? "Copied Raw JSON!" : "Copy Raw JSON"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Compare Modal */}
      {showCompare && compareRuns.length === 2 && (
        <div className="fixed inset-0 z-50 bg-[#061321]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-panel-elevated w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold text-[#172B43]">Side-by-Side Run Comparison</h2>
              <button onClick={() => setShowCompare(false)} className="text-[#536579] hover:text-[#172B43]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              {compareRuns.map((r) => (
                <div key={r.id} className="p-4 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2">
                  <div className="font-bold text-[#0868C5]">Run #{r.id} ({r.module.toUpperCase()})</div>
                  <div>Model: {r.model_name}</div>
                  <div>Confidence: {Math.round(r.confidence * 100)}%</div>
                  <pre className="p-2 rounded bg-white border border-[#D8E1EB] font-mono text-[10px] overflow-x-auto">
                    {JSON.stringify(r.output_summary, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
