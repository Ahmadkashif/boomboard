import type { Hour } from "./types.ts";
import { sunHeight } from "./sun.ts";

/**
 * How likely the air near the ground is colder than the air above it. No forecast says this directly.
 * A low or absent sun, light wind and open sky make an inversion. The cut-offs were set on measured
 * temperatures at 1.5 and 10 feet in Iowa in 2025 and then scored on 2026. See docs/METHOD.md.
 */
export const inversionCuts = { sun: 8, likelyWind: 9, possibleWind: 14, likelySky: 85 };

export function inversion(h: Hour, t: number, lat: number, lon: number): "likely" | "possible" | "unlikely" {
  const sun = sunHeight(t, lat, lon), c = inversionCuts;
  if (sun > c.sun) return "unlikely";
  if (h.wind <= c.likelyWind && h.sky <= c.likelySky) return "likely";
  return h.wind <= c.possibleWind ? "possible" : "unlikely";
}
