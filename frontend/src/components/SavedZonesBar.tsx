import { useEffect, useState } from "react";
import { BookmarkPlus, Lock, MapPin, Trash2 } from "lucide-react";
import {
  deleteSavedZone,
  getActiveOperator,
  getSavedZones,
  openAuthModal,
  saveDrawnZone,
  type OperatorSession,
  type SavedDrawnZone,
  type ZoneModuleKey,
} from "../utils/operatorAuth";

interface SavedZonesBarProps {
  module: ZoneModuleKey;
  closedPolygon: Array<[number, number]> | null;
  defaultLabel: string;
  onLoadPolygon: (polygon: Array<[number, number]>) => void;
}

export function SavedZonesBar({
  module,
  closedPolygon,
  defaultLabel,
  onLoadPolygon,
}: SavedZonesBarProps) {
  const [operator, setOperator] = useState<OperatorSession | null>(() => getActiveOperator());
  const [savedZones, setSavedZones] = useState<SavedDrawnZone[]>(() => getSavedZones(module));
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    const sync = () => {
      setOperator(getActiveOperator());
      setSavedZones(getSavedZones(module));
    };
    window.addEventListener("astra-auth-changed", sync);
    return () => window.removeEventListener("astra-auth-changed", sync);
  }, [module]);

  const handleSave = () => {
    if (!closedPolygon || closedPolygon.length < 3) return;
    if (!operator) {
      openAuthModal("Sign in as an Operator to save custom drawn zones");
      return;
    }
    const next = saveDrawnZone(module, defaultLabel, closedPolygon);
    setSavedZones(next);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2200);
  };

  const handleDelete = (id: string) => {
    setSavedZones(deleteSavedZone(module, id));
  };

  if (!closedPolygon && savedZones.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 pt-2 border-t border-[#D8E1EB]/70 flex flex-wrap items-center gap-2 text-[11px]">
      {closedPolygon && closedPolygon.length >= 3 && (
        <button
          type="button"
          onClick={handleSave}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold border transition ${
            operator
              ? "bg-[#269B70]/12 border-[#269B70]/40 text-[#1D7D59] hover:bg-[#269B70]/20"
              : "bg-[#F7F9FC] border-[#D8E1EB] text-[#536579] hover:border-[#2878C7]"
          }`}
        >
          {operator ? <BookmarkPlus className="w-3.5 h-3.5" /> : <Lock className="w-3 h-3" />}
          {justSaved ? "Zone Saved to Profile" : "Save Drawn Zone"}
        </button>
      )}

      {operator && savedZones.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#536579]">
            Saved Zones:
          </span>
          {savedZones.map((z) => (
            <span
              key={z.id}
              className="inline-flex items-center gap-1 bg-[#F7F9FC] border border-[#D8E1EB] rounded-lg pl-2 pr-1 py-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => onLoadPolygon(z.polygon)}
                className="inline-flex items-center gap-1 font-medium text-[#172B43] hover:text-[#2878C7]"
                title={`Reload ${z.label} (${z.polygon.length} pts)`}
              >
                <MapPin className="w-3 h-3 text-[#2878C7]" />
                {z.label}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(z.id)}
                className="p-0.5 text-[#7E95AE] hover:text-[#D95C63]"
                title="Remove saved zone"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
