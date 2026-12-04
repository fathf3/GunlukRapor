/** Kısa, çakışma ihtimali çok düşük id (güvenli olmayan bağlamlarda da çalışır). */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
