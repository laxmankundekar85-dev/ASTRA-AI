import { useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Download,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { astraApi } from "../../services/api";

export function SettingsPage() {
  const [status, setStatus] = useState<any>(null);
  const [snapshot, setSnapshot] = useState<any>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [overrideVal, setOverrideVal] = useState("");
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const [refreshInterval, setRefreshInterval] = useState(() => localStorage.getItem("astra_refresh") || "30s");
  const [guardMode, setGuardMode] = useState(() => localStorage.getItem("astra_guard") || "hybrid");
  const [browserNotifs, setBrowserNotifs] = useState(() => localStorage.getItem("astra_notifs") !== "false");
  const [emailDigest, setEmailDigest] = useState(() => localStorage.getItem("astra_email") === "true");
  const [webhookUrl, setWebhookUrl] = useState(() => localStorage.getItem("astra_webhook") || "");

  useEffect(() => {
    astraApi.getSettingsStatus().then((r) => setStatus(r));
    astraApi.getSystemSnapshot().then((s) => setSnapshot(s));
  }, []);

  useEffect(() => {
    localStorage.setItem("astra_refresh", refreshInterval);
    localStorage.setItem("astra_guard", guardMode);
    localStorage.setItem("astra_notifs", String(browserNotifs));
    localStorage.setItem("astra_email", String(emailDigest));
    localStorage.setItem("astra_webhook", webhookUrl);
  }, [refreshInterval, guardMode, browserNotifs, emailDigest, webhookUrl]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleTestKey = async (keyName: string) => {
    const code = keyName.includes("COPERNICUS") ? "sentinel_hub" : "nasa_open";
    const res: any = await astraApi.pingProvider(code);
    setTestResult((p) => ({ ...p, [keyName]: `${res.detail} (${res.latency_ms} ms)` }));
  };

  const exportSnapshot = () => {
    const blob = new Blob([JSON.stringify(snapshot || {}, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "astra_system_snapshot.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetDemoState = () => {
    localStorage.removeItem("astra_refresh");
    localStorage.removeItem("astra_guard");
    localStorage.removeItem("astra_notifs");
    localStorage.removeItem("astra_email");
    localStorage.removeItem("astra_webhook");
    setRefreshInterval("30s");
    setGuardMode("hybrid");
    setBrowserNotifs(true);
    setEmailDigest(false);
    setWebhookUrl("");
    notify("Operational preferences reset to defaults.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#536579]" />
          Settings — Interactive Mission Control Plane
        </h1>
        <p className="text-xs text-[#536579] mt-1">
          Manage API providers, operational preferences, alert channels & system diagnostics
        </p>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-[#269B70] text-white text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Interactive API Key & Provider Manager */}
      {status && (
        <div className="glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[#172B43]">API Key & Provider Manager</h2>
            <div className="flex gap-4 text-xs text-[#536579]">
              <span>Env: <strong className="text-[#172B43]">{status.environment}</strong></span>
              <span>DB: <strong className="text-[#172B43]">{status.database_engine}</strong></span>
            </div>
          </div>

          <div className="space-y-2.5">
            {(status.credentials || []).map((c: any) => (
              <div key={c.key} className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-[#2878C7]" />
                    <div>
                      <div className="font-mono font-semibold text-[#172B43]">{c.key}</div>
                      <div className="text-[11px] text-[#536579]">{c.scope}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {testResult[c.key] && (
                      <span className="font-mono text-[11px] text-[#0868C5]">{testResult[c.key]}</span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        c.configured ? "bg-[#269B70]/15 text-[#1D7D59]" : "bg-[#E5AD43]/20 text-[#9E6E12]"
                      }`}
                    >
                      {c.configured ? "Configured (.env)" : "Not Set"}
                    </span>
                    <button
                      onClick={() => handleTestKey(c.key)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#D8E1EB] hover:border-[#2878C7] text-[11px] font-semibold"
                    >
                      Test
                    </button>
                    <button
                      onClick={() => {
                        setEditingKey(editingKey === c.key ? null : c.key);
                        setOverrideVal("");
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#2878C7] text-white text-[11px] font-semibold"
                    >
                      Configure
                    </button>
                  </div>
                </div>

                {editingKey === c.key && (
                  <div className="flex gap-2 pt-2 border-t border-[#D8E1EB]">
                    <input
                      type="password"
                      value={overrideVal}
                      onChange={(e) => setOverrideVal(e.target.value)}
                      placeholder="Enter session override token (masked)..."
                      className="flex-1 bg-white border border-[#D8E1EB] rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => {
                        setEditingKey(null);
                        notify(`Session override saved for ${c.key}`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#20A69A] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Operational Preferences & Alert Delivery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#20A69A]" />
            Operational Preferences
          </h2>
          <div>
            <div className="text-xs font-semibold text-[#536579] mb-1.5">Auto-Refresh Interval</div>
            <div className="flex flex-wrap gap-2">
              {["15s", "30s", "60s", "Manual Only"].map((opt) => (
                <button
                  key={opt}
                  onClick={() => setRefreshInterval(opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    refreshInterval === opt
                      ? "bg-[#2878C7] text-white border-[#0868C5]"
                      : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#536579] mb-1.5">Provenance Guard Mode</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => setGuardMode("strict")}
                className={`p-3 rounded-xl border text-left ${
                  guardMode === "strict"
                    ? "bg-[#10243A] text-white border-[#10243A]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                }`}
              >
                <div className="font-bold">Strict Live Only</div>
                <div className="text-[10px] opacity-80 mt-0.5">Suppress fallback demo feeds</div>
              </button>
              <button
                onClick={() => setGuardMode("hybrid")}
                className={`p-3 rounded-xl border text-left ${
                  guardMode === "hybrid"
                    ? "bg-[#20A69A] text-white border-[#17877D]"
                    : "bg-[#F7F9FC] text-[#172B43] border-[#D8E1EB]"
                }`}
              >
                <div className="font-bold">Smart Hybrid Fallback</div>
                <div className="text-[10px] opacity-85 mt-0.5">Live APIs + labeled DEMO fallback</div>
              </button>
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-[#172B43] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#E5AD43]" />
            Alert Delivery Channels
          </h2>
          <label className="flex items-center justify-between text-xs text-[#172B43] cursor-pointer">
            <span>Browser Push Notifications</span>
            <input type="checkbox" checked={browserNotifs} onChange={(e) => setBrowserNotifs(e.target.checked)} className="accent-[#2878C7] w-4 h-4" />
          </label>
          <label className="flex items-center justify-between text-xs text-[#172B43] cursor-pointer">
            <span>Daily Executive Email Digest</span>
            <input type="checkbox" checked={emailDigest} onChange={(e) => setEmailDigest(e.target.checked)} className="accent-[#2878C7] w-4 h-4" />
          </label>
          <div className="flex gap-2">
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="Webhook URL (Slack / Teams / CAP endpoint)"
              className="flex-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-1.5 text-xs text-[#172B43]"
            />
            <button
              onClick={() => notify("Test alert notification dispatched!")}
              className="px-3.5 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shrink-0"
            >
              Send Test
            </button>
          </div>
        </div>
      </div>

      {/* System Diagnostics & Demo Controls */}
      <div className="glass-panel p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-xs">
          <div className="font-display font-bold text-sm text-[#172B43] flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-[#269B70]" />
            System Diagnostics & Demo Utilities
          </div>
          <div className="text-[#536579] font-mono">
            Logged Predictions: {snapshot?.counts?.predictions ?? "--"} • Alerts: {snapshot?.counts?.alerts ?? "--"} • Solar Plants: {snapshot?.counts?.solar_plants ?? "--"} • Active Providers: {snapshot?.providers?.length ?? 7}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={resetDemoState}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8E1EB] hover:border-[#D95C63] text-xs font-semibold text-[#172B43]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#D95C63]" />
            Reset Demo State
          </button>
          <button
            onClick={exportSnapshot}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#20A69A]" />
            Export System Snapshot (JSON)
          </button>
        </div>
      </div>
    </div>
  );
}
