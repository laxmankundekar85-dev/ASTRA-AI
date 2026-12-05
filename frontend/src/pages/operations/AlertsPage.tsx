import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  Megaphone,
  Plus,
  Sliders,
} from "lucide-react";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";
import { generateAstraReport } from "../../utils/generateAstraReport";

interface AutoRule {
  id: string;
  condition: string;
  action: string;
  severity: string;
  enabled: boolean;
}

const DEFAULT_RULES: AutoRule[] = [
  { id: "r-aqi", condition: "AQI > 200", action: "Auto-create HIGH Atmosphere Alert + School Advisory", severity: "HIGH", enabled: true },
  { id: "r-solar", condition: "Cloud Cover Ramp > 25%", action: "Trigger Energy Grid BESS Pre-Charge Warning", severity: "MODERATE", enabled: true },
  { id: "r-fire", condition: "dNBR > 0.45 & Thermal > 330K", action: "Trigger CRITICAL Wildfire Alert", severity: "CRITICAL", enabled: true },
];

export function AlertsPage() {
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState<Array<any>>([]);
  const [filter, setFilter] = useState("All");
  const [statuses, setStatuses] = useState<Record<number, string>>({});
  const [rules, setRules] = useState<AutoRule[]>(DEFAULT_RULES);
  const [newRuleCond, setNewRuleCond] = useState("");
  const [newRuleAct, setNewRuleAct] = useState("");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMsg, setAlertMsg] = useState("");
  const [alertMod, setAlertMod] = useState("atmosphere");
  const [alertSev, setAlertSev] = useState("MODERATE");
  const [toast, setToast] = useState<string | null>(null);

  const loadAlerts = () => {
    astraApi.getAllAlerts().then((r) => setAlerts(r.alerts || []));
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const getWorkflowStatus = (a: any) => {
    if (statuses[a.id]) return statuses[a.id];
    return a.is_active ? "Active" : "Resolved";
  };

  const handleStatusChange = async (a: any, nextStatus: string) => {
    setStatuses((p) => ({ ...p, [a.id]: nextStatus }));
    if (nextStatus === "Resolved" && a.is_active) {
      await astraApi.acknowledgeAlert(a.id);
      loadAlerts();
    }
  };

  const counts: Record<string, number> = {
    All: alerts.length,
    Critical: alerts.filter((a) => a.severity === "CRITICAL").length,
    High: alerts.filter((a) => a.severity === "HIGH").length,
    Moderate: alerts.filter((a) => a.severity === "MODERATE").length,
    Acknowledged: alerts.filter((a) => !a.is_active).length,
    Resolved: alerts.filter((a) => getWorkflowStatus(a) === "Resolved").length,
  };

  const filtered = alerts.filter((a) => {
    if (filter === "All") return true;
    if (filter === "Critical") return a.severity === "CRITICAL";
    if (filter === "High") return a.severity === "HIGH";
    if (filter === "Moderate") return a.severity === "MODERATE";
    if (filter === "Acknowledged") return !a.is_active;
    if (filter === "Resolved") return getWorkflowStatus(a) === "Resolved";
    return true;
  });

  const addCustomRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleCond.trim() || !newRuleAct.trim()) return;
    setRules((r) => [
      ...r,
      { id: `r-${Date.now()}`, condition: newRuleCond.trim(), action: newRuleAct.trim(), severity: "HIGH", enabled: true },
    ]);
    setNewRuleCond("");
    setNewRuleAct("");
    showToast("Automated threshold rule added.");
  };

  const createNewAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMsg.trim()) return;
    await astraApi.createAlert({ module: alertMod, severity: alertSev, title: alertTitle.trim(), message: alertMsg.trim() });
    setAlertTitle("");
    setAlertMsg("");
    loadAlerts();
    showToast("New alert created and logged.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-[#E5AD43]" />
            Alerts — Automated Rule Engine & Incident Command
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Filterable multi-module alerts, automated threshold triggers & direct dispatch actions
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            generateAstraReport({
              moduleName: "Alerts Command",
              reportTitle: `Filter: ${filter}`,
              statusLabel: counts.Critical > 0 ? "CRITICAL" : counts.High > 0 ? "HIGH" : "NOMINAL",
              location: "Multi-Module Alert Queue",
              coordinates: `${filtered.length} matching alerts`,
              providers: ["ASTRA Alert Engine"],
              kpis: [
                { label: "Total Alerts", value: `${counts.All}`, sub: "In command queue" },
                { label: "Critical", value: `${counts.Critical}`, sub: "Immediate action" },
                { label: "High Severity", value: `${counts.High}`, sub: "Priority watch" },
                { label: "Active Rules", value: `${rules.filter((r) => r.enabled).length}`, sub: "Automated triggers" },
              ],
              tables: [
                {
                  title: "Active & Historical Alerts",
                  head: ["Module", "Severity", "Title", "Status", "Message"],
                  body: filtered.slice(0, 15).map((a) => [
                    String(a.module).toUpperCase(),
                    a.severity,
                    a.title,
                    getWorkflowStatus(a),
                    a.message || "—",
                  ]),
                },
              ],
              recommendations: [
                "Acknowledge and dispatch CRITICAL alerts to regional operators immediately.",
                "Verify automated threshold rules for AQI, solar cloud ramps, and thermal anomalies.",
              ],
              filenamePrefix: "astra-alerts-briefing",
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] text-xs font-semibold text-[#172B43] hover:border-[#2878C7]"
        >
          <Download className="w-3.5 h-3.5 text-[#2878C7]" />
          Export Briefing PDF
        </button>
      </div>

      {/* Create Custom Alert Form */}
      <form onSubmit={createNewAlert} className="glass-panel p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-semibold text-[#536579] mb-1">Module</label>
          <select
            value={alertMod}
            onChange={(e) => setAlertMod(e.target.value)}
            className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          >
            {["atmosphere", "disaster", "agriculture", "energy", "space"].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#536579] mb-1">Severity</label>
          <select
            value={alertSev}
            onChange={(e) => setAlertSev(e.target.value)}
            className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          >
            {["LOW", "MODERATE", "HIGH", "CRITICAL"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#536579] mb-1">Alert Title</label>
          <input
            value={alertTitle}
            onChange={(e) => setAlertTitle(e.target.value)}
            placeholder="e.g. Cloud Ramp Alert"
            className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#536579] mb-1">Details</label>
          <input
            value={alertMsg}
            onChange={(e) => setAlertMsg(e.target.value)}
            placeholder="Threshold or observation note"
            className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Alert
        </button>
      </form>

      {toast && (
        <div className="p-3 rounded-xl bg-[#269B70] text-white text-xs font-semibold shadow-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Filter Pills with Live Counts */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(counts).map(([k, cnt]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
              filter === k
                ? "bg-[#2878C7] text-white border-[#0868C5]"
                : "bg-white text-[#172B43] border-[#D8E1EB] hover:border-[#2878C7]"
            }`}
          >
            <span>{k}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${filter === k ? "bg-white/20" : "bg-[#F3F6FA]"}`}>
              {cnt}
            </span>
          </button>
        ))}
      </div>

      {/* Actionable Alert Cards */}
      <div className="space-y-3">
        {filtered.map((a) => {
          const wf = getWorkflowStatus(a);
          const targetRoute =
            a.module === "energy" ? "/energy" : a.module === "disaster" ? "/disaster" : a.module === "agriculture" ? "/agriculture" : "/atmosphere";

          return (
            <div key={a.id} className="glass-panel p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold uppercase text-[#2878C7]">{a.module}</span>
                    <span className="font-bold text-[#D95C63]">{a.severity}</span>
                    <ProvenanceBadge mode={a.data_mode} />
                    <span className="text-[11px] font-mono text-[#536579]">
                      {a.created_at?.slice(0, 16) || "Recent"}
                      {a.latitude != null ? ` • ${a.latitude.toFixed(2)}°N, ${a.longitude.toFixed(2)}°E` : ""}
                    </span>
                  </div>
                  <div className="text-sm font-display font-bold text-[#172B43] mt-1">{a.title}</div>
                  <p className="text-xs text-[#536579] mt-0.5">{a.message}</p>
                </div>

                <select
                  value={wf}
                  onChange={(e) => handleStatusChange(a, e.target.value)}
                  className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-1.5 text-xs font-semibold text-[#172B43]"
                >
                  <option value="Active">Active</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#D8E1EB]">
                <button
                  onClick={() => navigate(targetRoute)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-[11px] font-semibold"
                >
                  Inspect in Module
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent("astra-open-copilot", { detail: a.title }))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#10243A] text-white text-[11px] font-semibold"
                >
                  <Bot className="w-3 h-3 text-[#20A69A]" />
                  Ask Mission Commander
                </button>
                <button
                  onClick={() => showToast(`Broadcast dispatched via SMS & Webhook for "${a.title}"`)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#D8E1EB] hover:border-[#2878C7] text-[#172B43] text-[11px] font-semibold"
                >
                  <Megaphone className="w-3 h-3 text-[#E5AD43]" />
                  Dispatch Broadcast
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Automated Threshold Rule Engine */}
      <div className="glass-panel p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2878C7]" />
            Automated Threshold Rule Engine
          </h2>
          <span className="text-[11px] text-[#269B70] font-semibold">
            {rules.filter((r) => r.enabled).length} / {rules.length} Active
          </span>
        </div>

        <div className="space-y-2">
          {rules.map((r) => (
            <div key={r.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-mono font-bold text-[#0868C5]">{r.condition}</span>
                <span className="text-[#536579] mx-2">→</span>
                <span className="text-[#172B43] font-medium">{r.action}</span>
              </div>
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={() => setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)))}
                className="accent-[#20A69A] w-4 h-4"
              />
            </div>
          ))}
        </div>

        <form onSubmit={addCustomRule} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
          <input
            value={newRuleCond}
            onChange={(e) => setNewRuleCond(e.target.value)}
            placeholder="Condition (e.g. NDVI < 0.30)"
            className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          />
          <input
            value={newRuleAct}
            onChange={(e) => setNewRuleAct(e.target.value)}
            placeholder="Action (e.g. Trigger Drought Alert)"
            className="bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-xs text-[#172B43]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[#2878C7] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Threshold Rule
          </button>
        </form>
      </div>
    </div>
  );
}
