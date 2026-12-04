/** Excel'deki açılır listeden gelen kategoriler (renk sırası sabittir). */
export const DEFAULT_CATEGORIES = ["İngilizce", "Yazılım", "Kitap", "Spor", "Sosyal", "Plan", "Dinlenme"];

/** Kişisel gelişim kategorileri: "gelişim süresi" bunlardan hesaplanır. */
export const GROWTH_CATEGORIES = ["İngilizce", "Yazılım", "Kitap"];

/**
 * Kategori → renk yuvası. Sıra, renk körlüğü testinden geçen sıradır;
 * değiştirmeyin. Kullanıcının eklediği kategoriler nötr gri alır
 * (renk asla tek başına anlam taşımaz; ad her zaman yanında yazılır).
 */
const SLOTS: Record<string, number> = {
  "İngilizce": 1,
  "Yazılım": 2,
  "Kitap": 3,
  "Spor": 4,
  "Sosyal": 5,
  "Plan": 6,
  "Dinlenme": 7,
};

export function categoryColor(category: string): string {
  const slot = SLOTS[category];
  return slot ? `var(--cat-${slot})` : "var(--cat-other)";
}

/** Varsayılan kategorilerle büyük/küçük harf duyarsız eşleştirir. */
export function normalizeCategory(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!trimmed) return "Diğer";
  const lower = trimmed.toLocaleLowerCase("tr");
  return DEFAULT_CATEGORIES.find((c) => c.toLocaleLowerCase("tr") === lower) ?? trimmed;
}

/** Varsayılanlar + verilen görevlerde geçen özel kategoriler. */
export function allCategories(extra: Iterable<string>): string[] {
  const set = new Set(DEFAULT_CATEGORIES);
  for (const c of extra) if (c) set.add(c);
  return [...set];
}

export function compareCategories(a: string, b: string): number {
  const ia = SLOTS[a] ?? 99;
  const ib = SLOTS[b] ?? 99;
  return ia - ib || a.localeCompare(b, "tr");
}
