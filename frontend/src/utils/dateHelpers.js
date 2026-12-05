export function getTodayLocalISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveGibsTimeSegment(selectedDate, withTimeSuffix = false) {
  const today = getTodayLocalISO();
  const trimmed = String(selectedDate || "").trim();
  if (!trimmed || trimmed === today) {
    return "default";
  }
  return withTimeSuffix ? `${trimmed}T00:00:00Z` : trimmed;
}
