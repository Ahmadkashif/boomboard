import type { Field, Forecast, Hour, Limits, Product, Reason, Rule, Settings, Verdict } from "./types.ts";
import { apart, compass } from "./place.ts";
import { at, clock, dayOf, nextDay } from "./clock.ts";
import { inversion } from "./inversion.ts";
import { sunTimes } from "./sun.ts";

const hourMs = 3600000;
const n = (x: number) => String(Math.round(x * 10) / 10);

/** Looks up forecast hours and daily highs without searching each time. */
export class Weather {
  private byHour = new Map<number, Hour>();
  private highs = new Map<string, number>();
  readonly first: number;
  readonly last: number;
  readonly forecast: Forecast;
  constructor(forecast: Forecast, timeZone: string) {
    this.forecast = forecast;
    this.first = Infinity;
    this.last = -Infinity;
    for (const h of forecast.hours) {
      this.byHour.set(Math.floor(h.t / hourMs), h);
      const day = dayOf(h.t, timeZone);
      this.highs.set(day, Math.max(this.highs.get(day) ?? -Infinity, h.temp));
      this.first = Math.min(this.first, h.t);
      this.last = Math.max(this.last, h.t + hourMs);
    }
  }
  at(t: number) { return this.byHour.get(Math.floor(t / hourMs)); }
  high(day: string) { return this.highs.get(day); }
}

/** Neighbors the wind would carry spray towards. */
export function downwind(field: Field, windFrom: number, angle: number) {
  return field.neighbors.filter((x) => x.kind !== "other" && apart(x.bearing, windFrom + 180) <= angle);
}

/** Checks one moment in one field against every product in the tank. */
export function check(products: Product[], field: Field, t: number, weather: Weather, s: Settings): Verdict {
  const h = weather.at(t);
  if (!h) return { state: "no", reasons: [{ rule: "forecast", text: "There is no forecast for this hour." }] };
  const no: Reason[] = [], tight: Reason[] = [];
  const day = dayOf(t, s.timeZone);
  const sun = sunTimes(at(day, 720, s.timeZone), field.lat, field.lon);
  for (const p of products) {
    const l = p.limits;
    const add = (to: Reason[], rule: keyof Limits, text: string) => to.push({ rule, productId: p.id, text: `${p.name}: ${text}`, source: (l[rule] as Rule<unknown>).source });

    if (l.windMax) {
      if (h.wind > l.windMax.value) add(no, "windMax", `wind ${n(h.wind)} mph is over the ${n(l.windMax.value)} mph limit`);
      else if (h.wind > l.windMax.value - s.windMargin) add(tight, "windMax", `wind ${n(h.wind)} mph is close to the ${n(l.windMax.value)} mph limit`);
      else if ((h.gust ?? 0) > l.windMax.value) add(tight, "windMax", `gusts of ${n(h.gust!)} mph are over the ${n(l.windMax.value)} mph limit`);
    }
    if (l.windMin) {
      if (h.wind < l.windMin.value) add(no, "windMin", `wind ${n(h.wind)} mph is under the ${n(l.windMin.value)} mph minimum`);
      else if (h.wind < l.windMin.value + s.windMargin) add(tight, "windMin", `wind ${n(h.wind)} mph is close to the ${n(l.windMin.value)} mph minimum, and it is lighter near the ground`);
    }
    if (l.tempMax && h.temp >= l.tempMax.value) add(no, "tempMax", `${n(h.temp)} °F is at or over the ${n(l.tempMax.value)} °F limit`);
    if (l.dayHighMax || l.dayHighCaution) {
      const today = weather.high(day), next = weather.high(nextDay(day));
      const high = Math.max(today ?? -Infinity, next ?? -Infinity);
      const which = (next ?? -Infinity) > (today ?? -Infinity) ? "the next day" : "that day";
      if (l.dayHighMax && high >= l.dayHighMax.value) add(no, "dayHighMax", `the forecast high is ${n(high)} °F ${which}, and the limit is ${n(l.dayHighMax.value)} °F`);
      else if (l.dayHighMax && next === undefined) add(tight, "dayHighMax", "the forecast does not reach the next day yet, so check the next day's high");
      else if (l.dayHighCaution && high >= l.dayHighCaution.value) add(tight, "dayHighCaution", `the forecast high is ${n(high)} °F ${which}, so an extra label rule applies from ${n(l.dayHighCaution.value)} °F`);
    }
    if (l.noInversion) {
      const risk = inversion(h, t, field.lat, field.lon);
      if (risk === "likely") add(no, "noInversion", `an inversion is likely (wind ${n(h.wind)} mph, ${n(h.sky)}% cloud, low sun)`);
      else if (risk === "possible") add(tight, "noInversion", "an inversion is possible, so check with smoke or a thermometer");
    }
    if (l.afterSunrise || l.beforeSunset) {
      if (!sun) add(no, l.afterSunrise ? "afterSunrise" : "beforeSunset", "the sun does not rise and set here on this day");
      else {
        const from = sun.rise + (l.afterSunrise?.value ?? 0) * 60000, to = sun.set - (l.beforeSunset?.value ?? 0) * 60000;
        if (l.afterSunrise && t < from) add(no, "afterSunrise", `not before ${clock(from, s.timeZone)}, ${l.afterSunrise.value} minutes after sunrise`);
        if (l.beforeSunset && t >= to) add(no, "beforeSunset", `not after ${clock(to, s.timeZone)}, ${l.beforeSunset.value} minutes before sunset`);
      }
    }
    if (l.dryHours) {
      let worst = 0, when = 0, blind = false;
      for (let u = Math.floor(t / hourMs) * hourMs; u < t + l.dryHours.value * hourMs; u += hourMs) {
        const x = weather.at(u);
        if (!x) blind = true;
        else if (x.rain > worst) { worst = x.rain; when = u; }
      }
      if (worst >= s.rainChance) add(no, "dryHours", `${n(worst)}% chance of rain around ${clock(when, s.timeZone)}, and it needs ${n(l.dryHours.value)} dry hours`);
      else if (blind) add(tight, "dryHours", "the forecast ends before the dry hours do");
      else if (worst >= s.rainChance / 2) add(tight, "dryHours", `${n(worst)}% chance of rain within the ${n(l.dryHours.value)} dry hours it needs`);
    }
    if (l.noSensitiveDownwind || l.bufferFt) {
      const hit = downwind(field, h.from, s.downwindAngle);
      if (hit.length) {
        const who = hit.map((x) => x.name).join(" and ");
        const wind = `the wind is from the ${compass(h.from)}, towards ${who}`;
        if (l.noSensitiveDownwind) add(no, "noSensitiveDownwind", wind);
        else add(tight, "bufferFt", `${wind}; leave ${n(l.bufferFt!.value)} feet`);
      }
    }
  }
  return no.length ? { state: "no", reasons: no } : tight.length ? { state: "tight", reasons: tight } : { state: "ok", reasons: [] };
}

/** Checks a short stretch by its first and last moment, so a limit that starts partway through still counts. */
export function checkSpan(products: Product[], field: Field, from: number, to: number, weather: Weather, s: Settings): Verdict {
  const a = check(products, field, from, weather, s), b = check(products, field, to - 1, weather, s);
  if (a.state === b.state) return a;
  return a.state === "no" || (a.state === "tight" && b.state === "ok") ? a : b;
}

/** Checks readings an operator measured in the field. Rules a forecast is needed for are left to the plan. */
export function checkReading(products: Product[], field: Field, r: { t: number; temp: number; wind: number; from: number; inversionSeen: boolean }, s: Settings): Reason[] {
  const out: Reason[] = [];
  const sun = sunTimes(at(dayOf(r.t, s.timeZone), 720, s.timeZone), field.lat, field.lon);
  for (const p of products) {
    const l = p.limits;
    const add = (rule: keyof Limits, text: string) => out.push({ rule, productId: p.id, text: `${p.name}: ${text}`, source: (l[rule] as Rule<unknown>).source });
    if (l.windMax && r.wind > l.windMax.value) add("windMax", `measured wind ${n(r.wind)} mph is over the ${n(l.windMax.value)} mph limit`);
    if (l.windMin && r.wind < l.windMin.value) add("windMin", `measured wind ${n(r.wind)} mph is under the ${n(l.windMin.value)} mph minimum`);
    const hot = l.tempMax ?? l.dayHighMax;
    if (hot && r.temp >= hot.value) add(l.tempMax ? "tempMax" : "dayHighMax", `measured ${n(r.temp)} °F is at or over the ${n(hot.value)} °F limit`);
    if (l.noInversion && r.inversionSeen) add("noInversion", "you reported signs of an inversion");
    if (l.afterSunrise && sun && r.t < sun.rise + l.afterSunrise.value * 60000) add("afterSunrise", `not before ${clock(sun.rise + l.afterSunrise.value * 60000, s.timeZone)}`);
    if (l.beforeSunset && sun && r.t >= sun.set - l.beforeSunset.value * 60000) add("beforeSunset", `not after ${clock(sun.set - l.beforeSunset.value * 60000, s.timeZone)}`);
    if (l.noSensitiveDownwind) {
      const hit = downwind(field, r.from, s.downwindAngle);
      if (hit.length) add("noSensitiveDownwind", `the wind is from the ${compass(r.from)}, towards ${hit.map((x) => x.name).join(" and ")}`);
    }
  }
  return out;
}

/** Why the tank must be cleaned before this job, or null. */
export function cleanNeeded(tank: Product[], cleaned: boolean, next: Product[], crop: string): string | null {
  if (cleaned || !tank.length) return null;
  const same = tank.length === next.length && tank.every((p) => next.some((q) => q.id === p.id));
  const crops = crop.trim().toLowerCase();
  const harm = tank.find((p) => p.hurts.some((c) => c.trim().toLowerCase() === crops));
  if (harm) return `traces of ${harm.name} can hurt ${crop.toLowerCase()}`;
  if (same) return null;
  const after = tank.find((p) => p.limits.cleanAfter && !next.some((q) => q.id === p.id));
  if (after) return `the ${after.name} label asks for a clean-out after use`;
  const before = next.find((p) => p.limits.cleanBefore && !tank.some((q) => q.id === p.id));
  if (before) return `the ${before.name} label asks for a clean tank first`;
  return null;
}
