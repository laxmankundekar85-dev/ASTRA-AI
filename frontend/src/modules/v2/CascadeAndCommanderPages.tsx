import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, Link2, Send } from "lucide-react";
import { astraApi } from "../../services/api";
import { ProvenanceBadge } from "../../components/ProvenanceBadge";

export function CascadePage() {
  const [trigger, setTrigger] = useState("wildfire_central_india");
  const [graph, setGraph] = useState<any>(null);

  useEffect(() => {
    astraApi.getCascadeGraph(trigger).then((r) => setGraph(r));
  }, [trigger]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
            <Link2 className="w-6 h-6 text-[#20A69A]" />
            Cross-Domain Cascade Intelligence 2.0
          </h1>
          <p className="text-xs text-[#536579] mt-1">
            Data-driven dependency graph propagating environmental shocks across Earth, Orbital & Energy domains
          </p>
        </div>
        <ProvenanceBadge mode="AI_PREDICTION" />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["wildfire_central_india", "Wildfire → Smoke → AQI → Solar"],
          ["monsoon_flood", "Monsoon Flood → Crops → Ocean → Infra"],
          ["solar_storm", "G2 Solar Storm → LEO Drag → RF SNR → Grid"],
        ].map(([id, lbl]) => (
          <button
            key={id}
            onClick={() => setTrigger(id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
              trigger === id ? "bg-[#2878C7] text-white border-[#0868C5]" : "bg-white text-[#172B43] border-[#D8E1EB]"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {graph && (
        <div className="space-y-5">
          <div className="glass-panel p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#536579]">Composite Multi-Domain Risk Score</div>
              <div className="text-3xl font-display font-bold text-[#0868C5]">{graph.composite_risk_score} / 100</div>
            </div>
            <ProvenanceBadge mode={graph.data_mode} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {(graph.nodes || []).map((n: any) => (
              <div key={n.id} className="glass-panel p-4 space-y-2">
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-[#2878C7] uppercase">{n.domain}</span>
                  <span className="text-[#D95C63]">{n.severity}</span>
                </div>
                <div className="text-sm font-display font-bold text-[#172B43]">{n.label}</div>
                <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div className="h-full bg-[#20A69A]" style={{ width: `${n.impact_pct}%` }} />
                </div>
                <div className="text-[10px] font-mono text-[#536579]">Impact Index: {n.impact_pct}%</div>
              </div>
            ))}
          </div>

          <div className="glass-panel p-5 space-y-2.5">
            <h2 className="text-sm font-display font-bold text-[#172B43]">Physical Propagation Mechanisms</h2>
            {(graph.edges || []).map((e: any, idx: number) => (
              <div key={idx} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs flex items-center gap-2">
                <span className="font-mono font-bold uppercase text-[#0868C5]">{e.from} → {e.to}</span>
                <span className="text-[#536579]">{e.mechanism}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const COMMAND_EXAMPLES = [
  "Analyze flood risk around Mumbai",
  "Track satellite conjunction risks in low Earth orbit",
  "Find potential lunar landing regions with low terrain hazards",
  "Check current space weather and geomagnetic storm risk",
  "Assess Ocean Bay of Bengal coral and SST anomalies",
];

export function CommanderPage() {
  const navigate = useNavigate();
  const [command, setCommand] = useState(COMMAND_EXAMPLES[0]);
  const [history, setHistory] = useState<Array<any>>([]);
  const [running, setRunning] = useState(false);

  const runCmd = async (cmdText = command) => {
    if (!cmdText.trim()) return;
    setRunning(true);
    try {
      const res = await astraApi.executeCommander(cmdText);
      setHistory((h) => [res, ...h]);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#172B43] flex items-center gap-2">
          <Bot className="w-6 h-6 text-[#20A69A]" />
          Autonomous ASTRA Mission Commander
        </h1>
        <p className="text-xs text-[#536579] mt-1">
          Natural-language orchestrator invoking registered backend orbital, lunar, ocean, space weather & cascade tools
        </p>
      </div>

      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {COMMAND_EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => {
                setCommand(ex);
                runCmd(ex);
              }}
              className="px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] hover:border-[#2878C7] text-xs text-[#172B43]"
            >
              {ex}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCmd(command);
          }}
          className="flex gap-2"
        >
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Enter autonomous mission directive..."
            className="flex-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-4 py-2.5 text-sm text-[#172B43]"
          />
          <button
            type="submit"
            disabled={running}
            className="px-5 py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            {running ? "Executing..." : "Execute"}
          </button>
        </form>
      </div>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <div key={idx} className="glass-panel p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display font-bold text-sm text-[#172B43]">{item.command}</div>
              <button
                onClick={() => navigate(item.recommended_route || "/")}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#2878C7] text-white font-semibold"
              >
                Open Module <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px] font-mono text-[#20A69A]">
              Tools Executed: {(item.tools_executed || []).join(", ")}
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[#172B43]">
              {(item.findings || []).map((f: string, i: number) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
            <div className="text-[11px] text-[#536579]">
              <strong>Provenance:</strong> {(item.provenance || []).join(" • ")}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
