import type { Field, Forecast, Hour, Job, Plan, Product, Settings } from "./types.ts";
import { Weather, check } from "./check.ts";
import { roadMiles } from "./place.ts";

const HOUR = 3600000;
export type Reading = { t: number; temp?: number; wind: number; from?: number; sky?: number; raining?: boolean };

/**
 * Puts a measured reading in place of the forecast for the hour it was taken in. Later hours keep the forecast:
 * bending them towards the reading was tried on 2025 weather and planned no more acres.
 */
export function withReading(f: Forecast, r: Reading): Forecast {
  const at = Math.floor(r.t / HOUR) * HOUR, near = f.hours.find((h) => h.t === at) ?? f.hours.find((h) => h.t > at && h.t - at <= HOUR);
  if (!near) return f;
  const now: Hour = { ...near, t: at, wind: r.wind, gust: undefined, temp: r.temp ?? near.temp, from: r.from ?? near.from, sky: r.sky ?? near.sky, rain: r.raining ? 100 : near.rain };
  return { ...f, hours: [...f.hours.filter((h) => h.t !== at), now].sort((x, y) => x.t - y.t) };
}

/**
 * Jobs an idle rig could start now, because the measured weather is inside every limit even if the forecast said otherwise.
 * Best first: the ones with the narrowest limits, then the nearest.
 */
export function openNow(o: { now: number; place: { lat: number; lon: number }; jobs: Job[]; fields: Field[]; products: Product[]; forecasts: Record<string, Forecast>; settings: Settings; plan?: Plan }): { job: Job; field: Field; miles: number; narrow: number }[] {
  const seen = new Map<Forecast, Weather>();
  const out = [];
  for (const job of o.jobs) {
    if (job.state !== "open" || job.pinned || (job.ready ?? 0) > o.now) continue;
    const field = o.fields.find((f) => f.id === job.fieldId), forecast = field && o.forecasts[field.id];
    if (!field || !forecast) continue;
    let w = seen.get(forecast); if (!w) seen.set(forecast, (w = new Weather(forecast, o.settings.timeZone)));
    const products = o.products.filter((p) => job.productIds.includes(p.id));
    if (check(products, field, o.now, w, o.settings).state === "no") continue;
    const narrow = Math.min(...products.map((p) => (p.limits.windMax?.value ?? 40) - (p.limits.windMin?.value ?? 0)));
    out.push({ job, field, miles: roadMiles(o.place, field), narrow });
  }
  return out.sort((a, b) => a.narrow - b.narrow || a.miles - b.miles);
}
