import {
  addDays,
  diffDays,
  endOfMonth,
  endOfWeek,
  formatShort,
  isISODate,
  startOfMonth,
  startOfWeek,
} from "./dates";

export type RangeKey = "hafta" | "gecen-hafta" | "ay" | "30" | "90" | "ozel";

export const PRESETS: { key: Exclude<RangeKey, "ozel">; label: string }[] = [
  { key: "hafta", label: "Bu hafta" },
  { key: "gecen-hafta", label: "Geçen hafta" },
  { key: "ay", label: "Bu ay" },
  { key: "30", label: "Son 30 gün" },
  { key: "90", label: "Son 90 gün" },
];

export type ReportRange = { key: RangeKey; label: string; from: string; to: string };

type SearchParams = Record<string, string | string[] | undefined>;

const one = (sp: SearchParams, k: string) => {
  const v = sp[k];
  return Array.isArray(v) ? v[0] : v;
};

export function resolveRange(sp: SearchParams, today: string): ReportRange {
  const bas = one(sp, "bas");
  const bit = one(sp, "bit");
  if (isISODate(bas) && isISODate(bit) && bas <= bit && diffDays(bas, bit) <= 366) {
    return { key: "ozel", label: `${formatShort(bas)} – ${formatShort(bit)}`, from: bas, to: bit };
  }
  const key = one(sp, "aralik");
  const label = PRESETS.find((p) => p.key === key)?.label ?? "Bu hafta";
  switch (key) {
    case "gecen-hafta": {
      const from = addDays(startOfWeek(today), -7);
      return { key, label, from, to: addDays(from, 6) };
    }
    case "ay":
      return { key, label, from: startOfMonth(today), to: endOfMonth(today) };
    case "30":
      return { key, label, from: addDays(today, -29), to: today };
    case "90":
      return { key, label, from: addDays(today, -89), to: today };
    default:
      return { key: "hafta", label, from: startOfWeek(today), to: endOfWeek(today) };
  }
}
