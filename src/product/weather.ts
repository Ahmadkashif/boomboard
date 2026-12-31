import { db } from "../server/db.ts";
import { env } from "../server/env.ts";
import { scoped } from "../server/scoped.ts";
import { product } from "../../product.config.ts";
import { sampleForecast } from "../engine/sample.ts";
import { dayOf } from "../engine/clock.ts";
import type { Forecast, Hour } from "../engine/types.ts";
import { type BranchRow, type FieldRow, type ForecastRow, parse, type Weather } from "./model.ts";

const HOUR = 3600000;
/** A forecast is fetched again after this long, and never planned on after `useFor`. */
export const refreshAfter = 55 * 60000, useFor = 3 * HOUR;

/** Where forecasts come from. Add another by writing these two functions. `cell` is the source's own name for a place. */
export type Source = {
  name: string;
  /** A place's cell. Kept with the field, so it is asked for once. */
  cellOf: (lat: number, lon: number) => Promise<string>;
  read: (cell: string) => Promise<Forecast>;
};

export class Unavailable extends Error {}
/** Outside the area the source covers, or a cell that no longer exists. */
export class NoSuchPlace extends Error {}

// ---- US National Weather Service: https://www.weather.gov/documentation/services-web-api

/** NWS_URL points tests at a stand-in, so they never call the real service. */
const host = () => env.named("NWS_URL") ?? "https://api.weather.gov";
async function ask(path: string): Promise<{ properties: Record<string, unknown> }> {
  const contact = env.named("NWS_CONTACT");
  let res: Response;
  try {
    res = await fetch(host() + path, { headers: { "user-agent": `${product.name}/1.0${contact ? ` (${contact})` : ""}`, accept: "application/geo+json" }, signal: AbortSignal.timeout(15_000) });
  } catch { throw new Unavailable("The National Weather Service could not be reached."); }
  if (res.status === 404) throw new NoSuchPlace("The National Weather Service has no forecast for this place.");
  if (!res.ok) throw new Unavailable(`The National Weather Service answered with an error (${res.status}).`);
  return res.json() as Promise<{ properties: Record<string, unknown> }>;
}

/** Turns "2026-06-10T03:00:00+00:00/P1DT3H" into the hours it covers. */
export function hoursIn(validTime: string): number[] {
  const [start, length] = validTime.split("/");
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(length ?? "PT1H");
  const from = Math.floor(Date.parse(start) / HOUR) * HOUR, n = m ? Math.max(1, +(m[1] ?? 0) * 24 + +(m[2] ?? 0)) : 1;
  return Array.from({ length: Math.min(n, 400) }, (_, i) => from + i * HOUR);
}
type Series = { uom?: string; values: { validTime: string; value: number | null }[] };
const convert: Record<string, (x: number) => number> = { "wmoUnit:degC": (x) => x * 1.8 + 32, "wmoUnit:km_h-1": (x) => x / 1.609344, "wmoUnit:m_s-1": (x) => x * 2.2369363 };

/** Reads the service's grid data. An hour with no temperature, wind, direction or rain chance is left out, never guessed. */
export function readGrid(p: Record<string, unknown>, fetched: number): Forecast {
  const series = (name: string) => {
    const s = p[name] as Series | undefined, out = new Map<number, number>(), f = convert[s?.uom ?? ""] ?? ((x: number) => x);
    for (const v of s?.values ?? []) if (v.value !== null) for (const t of hoursIn(v.validTime)) out.set(t, f(v.value));
    return out;
  };
  const temp = series("temperature"), wind = series("windSpeed"), gust = series("windGust"), from = series("windDirection"), sky = series("skyCover"), rain = series("probabilityOfPrecipitation");
  const hours: Hour[] = [];
  for (const [t, value] of [...temp].sort((a, b) => a[0] - b[0])) {
    if (!wind.has(t) || !from.has(t) || !rain.has(t)) continue;
    hours.push({ t, temp: Math.round(value * 10) / 10, wind: Math.round(wind.get(t)! * 10) / 10, gust: gust.has(t) ? Math.round(gust.get(t)! * 10) / 10 : undefined, from: from.get(t)!, sky: sky.get(t) ?? 0, rain: rain.get(t)! });
  }
  if (!hours.length) throw new Unavailable("The National Weather Service sent a forecast with no usable hours.");
  return { hours, issued: Date.parse(p.updateTime as string) || fetched, fetched, source: "nws" };
}

export const nws: Source = {
  name: "US National Weather Service",
  cellOf: async (lat, lon) => { const { properties: p } = await ask(`/points/${+lat.toFixed(4)},${+lon.toFixed(4)}`); return `${p.gridId}/${p.gridX},${p.gridY}`; },
  read: async (cell) => readGrid((await ask(`/gridpoints/${cell}`)).properties, Date.now()),
};
export const sources: Record<string, Source> = { nws };

/** The nearest town and time zone, to check a place that was typed in. */
export async function placeAt(lat: number, lon: number): Promise<{ place: string; timeZone: string }> {
  const { properties: p } = await ask(`/points/${+lat.toFixed(4)},${+lon.toFixed(4)}`);
  const near = (p.relativeLocation as { properties: { city: string; state: string } }).properties;
  return { place: `${near.city}, ${near.state}`, timeZone: String(p.timeZone) };
}

// ---- Keeping them

const waits = new Map<string, { until: number; tries: number; why: string }>();
const running = new Map<string, Promise<string>>();
export const forgetWaits = () => waits.clear();

/** Brings a workspace's forecasts up to date. Returns the problem in words, or "". Two calls at once share the work. */
export function refresh(workspaceId: string, b: BranchRow, now: number, force = false): Promise<string> {
  const same = running.get(workspaceId);
  if (same) return same;
  const work = run(workspaceId, b, now, force).finally(() => running.delete(workspaceId));
  running.set(workspaceId, work);
  return work;
}

async function run(workspaceId: string, b: BranchRow, now: number, force: boolean): Promise<string> {
  const data = scoped(workspaceId);
  const keep = (cell: string, f: Forecast) => db().prepare(`insert into forecast (id, workspace_id, cell, source, issued, fetched, hours) values (?, ?, ?, ?, ?, ?, ?)
    on conflict (workspace_id, cell) do update set source = excluded.source, issued = excluded.issued, fetched = excluded.fetched, hours = excluded.hours`)
    .run(crypto.randomUUID(), workspaceId, cell, f.source, f.issued, f.fetched, JSON.stringify(f.hours));
  // Only fields with open work need weather.
  const fields = db().prepare("select * from field where workspace_id = ? and id in (select field_id from job where workspace_id = ? and state in ('open', 'started'))").all(workspaceId, workspaceId) as FieldRow[];

  if (b.forecast_source === "sample") {
    db().prepare("update field set grid = 'sample' where workspace_id = ?").run(workspaceId);
    const old = data.list<ForecastRow>("forecast")[0];
    // The sample's weather is tied to the day it was made, so it never drifts under the visitor.
    const made = old && parse<Hour[]>(old.hours, [])[6].t, fits = made && now - made < 40 * HOUR;
    const day = dayOf(fits ? made : now, b.time_zone);
    const f = sampleForecast(day, b.time_zone, now, b.sample_step);
    if (!fits || force) keep("sample", f);
    else db().prepare("update forecast set fetched = ? where workspace_id = ?").run(now, workspaceId);
    return "";
  }

  const source = sources[b.forecast_source] ?? nws;
  let problem = "";
  const blocked = (key: string) => { const w = waits.get(key); if (w && w.until > Date.now()) { problem = w.why; return true; } return false; };
  const failed = (key: string, e: unknown) => {
    const why = e instanceof Unavailable || e instanceof NoSuchPlace ? e.message : "The forecast could not be read.";
    if (!(e instanceof Unavailable) && !(e instanceof NoSuchPlace)) console.error("forecast", key, e);
    const tries = (waits.get(key)?.tries ?? 0) + 1;
    waits.set(key, { until: Date.now() + Math.min(60, 2 ** tries) * 60000, tries, why }); // 2, 4, 8 minutes, up to an hour
    problem = why;
  };
  for (const f of fields) if (!f.grid) {
    const key = `point:${f.lat},${f.lon}`;
    if (blocked(key) || blocked("service")) continue;
    try { f.grid = await source.cellOf(f.lat, f.lon); db().prepare("update field set grid = ? where id = ? and workspace_id = ?").run(f.grid, f.id, workspaceId); }
    catch (e) { failed(e instanceof NoSuchPlace ? key : "service", e); if (e instanceof NoSuchPlace) problem = `${f.name}: ${problem}`; }
  }
  const have = new Map(data.list<ForecastRow>("forecast", { limit: 5000 }).map((r) => [r.cell, r.fetched]));
  const cells = [...new Set(fields.map((f) => f.grid).filter((x): x is string => !!x))];
  for (const cell of cells) { // one at a time, as the service asks callers to go easy
    if (!force && now - (have.get(cell) ?? 0) < refreshAfter) continue;
    if (blocked("service")) break;
    try { keep(cell, { ...(await source.read(cell)), fetched: now }); waits.delete("service"); }
    catch (e) {
      failed("service", e);
      if (e instanceof NoSuchPlace) db().prepare("update field set grid = null where grid = ? and workspace_id = ?").run(cell, workspaceId); // the service moved its grid
    }
  }
  db().prepare("delete from forecast where workspace_id = ? and fetched < ?").run(workspaceId, now - 48 * HOUR);
  return problem;
}

/** Forecasts by cell, with only the hours the board needs, and how good they are. */
export function forecasts(workspaceId: string, cells: string[], from: number, to: number, now: number, error = ""): { forecasts: Record<string, Forecast>; weather: Weather } {
  const rows = scoped(workspaceId).list<ForecastRow>("forecast", { limit: 5000 }).filter((r) => cells.includes(r.cell));
  const fresh = rows.filter((r) => now - r.fetched <= useFor);
  const oldest = rows.length ? rows.reduce((a, r) => (r.fetched < a.fetched ? r : a)) : null;
  return {
    forecasts: Object.fromEntries(fresh.map((r) => [r.cell, { hours: parse<Hour[]>(r.hours, []).filter((h) => h.t >= from - HOUR && h.t < to), issued: r.issued, fetched: r.fetched, source: r.source }])),
    weather: { source: rows[0]?.source ?? "nws", issued: oldest?.issued ?? null, fetched: oldest?.fetched ?? null, error, stale: cells.length > 0 && !fresh.length },
  };
}
