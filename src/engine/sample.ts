import type { Forecast, Hour } from "./types.ts";
import { at, nextDay } from "./clock.ts";

/**
 * A made-up June day for the sample workspace and the home page: calm at dawn, breezy from late morning, a shower the next night.
 * Step 1 is the "new forecast": the wind comes three hours earlier and turns to the south.
 */
export function sampleForecast(day: string, timeZone: string, now: number, step = 0): Forecast {
  const start = at(day, 0, timeZone), hours: Hour[] = [];
  const early = step ? 3 : 0;
  for (let i = -6; i < 96; i++) {
    const h = ((i % 24) + 24) % 24, d = Math.floor(i / 24);
    const climb = Math.max(0, Math.min(1, (h + (d === 0 ? early : 0) - 9.5) / 4)), fall = Math.max(0, Math.min(1, (h - 17.5) / 3));
    const wind = 4.6 + (d === 0 ? 9.4 : 5.2) * climb * (1 - fall) + 0.5 * Math.sin(i * 1.7);
    hours.push({
      t: start + i * 3600000, temp: Math.round(63 + 17 * Math.sin(((h - 8) / 24) * 2 * Math.PI) + (d === 1 ? 2 : 0)), wind: Math.round(wind * 10) / 10, gust: Math.round((wind * 1.35 + 1) * 10) / 10,
      from: Math.round((205 + (step ? 3 : 0) + (h < 10 ? -30 : 0) + 10 * Math.sin(i)) % 360), sky: h < 9 ? 15 : 40, rain: i >= 45 && i < 52 ? 65 : i >= 40 && i < 45 ? 25 : 5,
    });
  }
  return { hours, issued: now - (step ? 5 : 95) * 60000, fetched: now, source: "sample" };
}
