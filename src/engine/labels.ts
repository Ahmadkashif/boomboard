import engenia from "./labels/engenia-2026.json" with { type: "json" };
import type { Limits } from "./types.ts";

/** Labels we read ourselves. Each limit keeps the label's wording and page. */
export const labels = [engenia];
export type Label = (typeof labels)[number];

/** The ticks for a field in a state we know. Only the sample uses it: a real branch can work on both sides of a state line, so it gets the general line. */
export const checksIn = (label: Label, state: keyof Label["stateRules"]) => label.alsoCheck.map((x) => (x.startsWith("State rules") ? `${x} ${label.stateRules[state].text} (${label.stateRules[state].source})` : x));

export function limitsOf(label: Label): Limits {
  return Object.fromEntries(Object.entries(label.limits).map(([k, r]) => [k, { value: r.value, source: { quote: r.quote, place: `Label dated ${label.labelDate}, page ${r.page}` } }])) as Limits;
}
