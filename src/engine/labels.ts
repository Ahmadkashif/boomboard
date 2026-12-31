import engenia from "./labels/engenia-2026.json" with { type: "json" };
import type { Limits } from "./types.ts";

/** Labels we read ourselves. Each limit keeps the label's wording and page. */
export const labels = [engenia];
export type Label = (typeof labels)[number];

export function limitsOf(label: Label): Limits {
  return Object.fromEntries(Object.entries(label.limits).map(([k, r]) => [k, { value: r.value, source: { quote: r.quote, place: `Label dated ${label.labelDate}, page ${r.page}` } }])) as Limits;
}
