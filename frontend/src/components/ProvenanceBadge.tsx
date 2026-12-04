import { DataMode } from "../types/astra";

const MODE_STYLES: Record<string, string> = {
  LIVE: "bg-[#269B70]/12 text-[#1D7D59] border-[#269B70]/35",
  HISTORICAL: "bg-[#2878C7]/12 text-[#0868C5] border-[#2878C7]/35",
  DEMO: "bg-[#E5AD43]/18 text-[#9E6E12] border-[#E5AD43]/45",
  AI_PREDICTION: "bg-[#20A69A]/12 text-[#157B72] border-[#20A69A]/35",
  SIMULATED: "bg-[#536579]/12 text-[#334155] border-[#536579]/30",
};

export function ProvenanceBadge({ mode }: { mode: DataMode | string }) {
  const cls = MODE_STYLES[mode] || MODE_STYLES.DEMO;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase border ${cls}`}
      title={`Data Provenance: ${mode}`}
    >
      {mode.replace("_", " ")}
    </span>
  );
}
