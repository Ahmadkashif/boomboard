/**
 * Plays made-up job lists against past forecasts and the weather that really came.
 *   node scripts/backtest.ts <folder with lav_XXX_YYYY.csv and obs_XXX_YYYY.csv> [every nth day] [year]
 * The weather files are NOAA data from the Iowa Environmental Mesonet. They are not kept in this repository.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, cleanNeeded, Weather } from "../src/engine/check.ts";
import { at, nextDay } from "../src/engine/clock.ts";
import { labels, limitsOf } from "../src/engine/labels.ts";
import { Planner } from "../src/engine/plan.ts";
import { roadMiles } from "../src/engine/place.ts";
import { defaults, type Field, type Forecast, type Hour, type Job, type Plan, type Product, type Rig } from "../src/engine/types.ts";

const [folder, step = "4", only] = process.argv.slice(2);
const HOUR = 3600000, MIN = 60000, KT = 1.15078, s = defaults, tz = s.timeZone;
const src = { quote: "", place: "" };
const strict: Product = { id: "strict", name: "Engenia limits", hurts: labels[0].hurts, limits: limitsOf(labels[0]) };
const loose: Product = { id: "loose", name: "15 mph limits", hurts: [], limits: { windMax: { value: 15, source: src }, noInversion: { value: true, source: src }, dryHours: { value: 4, source: src }, noSensitiveDownwind: { value: true, source: src } } };
const products = [strict, loose];
const stations: Record<string, [number, number]> = {};

function table(path: string) {
  const [head, ...rows] = readFileSync(path, "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  const names = head.split(",");
  return rows.map((r) => { const c = r.split(","); return Object.fromEntries(names.map((n, i) => [n, c[i]])); });
}
const time = (x: string) => Date.parse(x.slice(0, 16).replace(" ", "T") + "Z");
const cover: Record<string, number> = { CLR: 0, SKC: 0, NCD: 0, FEW: 20, SCT: 45, BKN: 75, OVC: 100, OV: 100, BK: 75, SC: 45, FW: 20, CL: 0, VV: 100 };

function load(station: string, year: string) {
  const runs = new Map<number, Hour[]>();
  for (const r of table(join(folder, `lav_${station}_${year}.csv`))) {
    if (!r.wsp || !r.tmp || !r.wdr) continue;
    const run = time(r.runtime);
    if (!runs.has(run)) runs.set(run, []);
    runs.get(run)!.push({ t: time(r.ftime), temp: +r.tmp, wind: +r.wsp * KT, gust: +r.gst > 0 ? +r.gst * KT : undefined, from: +r.wdr, sky: cover[r.cld] ?? 50, rain: +(r.p01 || r.ppo || 0) });
  }
  const seen = table(join(folder, `obs_${station}_${year}.csv`)).filter((r) => r.sknt && r.tmpf).map((r) => {
    stations[station] = [+r.lat, +r.lon];
    return { t: time(r.valid), temp: +r.tmpf, wind: +r.sknt * KT, from: r.drct ? +r.drct : NaN, sky: Math.max(...[r.skyc1, r.skyc2, r.skyc3].map((k) => cover[k] ?? 0)), wet: +r.p01i > 0.01 };
  }).sort((a, b) => a.t - b.t);
  return { runs, seen };
}
type Seen = ReturnType<typeof load>["seen"];
function last(seen: Seen, t: number) {
  let a = 0, b = seen.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (seen[m].t <= t) a = m; else b = m - 1; }
  return seen[a] && t - seen[a].t < 100 * MIN && seen[a].t <= t ? seen[a] : null;
}

function random(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

/** Three rigs and eighteen jobs within about 12 miles, half with the strict label. */
function morning(seed: number, [lat, lon]: [number, number], day: string) {
  const r = random(seed);
  const fields: Field[] = Array.from({ length: 18 }, (_, i) => ({ id: "f" + i, name: "Field " + i, lat: lat + (r() - 0.5) * 0.34, lon: lon + (r() - 0.5) * 0.46, acres: 40 + Math.round(r() * 100), crop: i % 2 ? "Corn" : "DT soybeans", neighbors: r() < 0.35 ? [{ name: "beans", bearing: r() * 360, kind: "sensitive" as const }] : [] }));
  const jobs: Job[] = fields.map((f, i) => ({ id: "j" + i, fieldId: f.id, productIds: [i % 2 ? "loose" : "strict"], acres: f.acres, priority: 2, state: "open" }));
  const rigs: Rig[] = [0, 1, 2].map((i) => ({ id: "r" + i, name: "Rig " + i, lat, lon, acresPerHour: 70, tank: { productIds: [], cleaned: true }, free: at(day, 360, tz), dayStart: 360, dayEnd: 1200 }));
  return { fields, jobs, rigs };
}

type Policy = "nearest first" | "strict first, then hop" | "calm-hours sheet" | "Boomboard";
type Score = { acres: number; strict: number; stops: number; wait: number; rained: number; miles: number; done: number };

function play(policy: Policy, seed: number, station: string, day: string, data: ReturnType<typeof load>): Score {
  const { fields, jobs, rigs } = morning(seed, stations[station], day);
  const by = new Map(fields.map((f) => [f.id, f])), product = (j: Job) => products.filter((p) => j.productIds.includes(p.id));
  const left = new Map(jobs.map((j) => [j.id, { ...j }])), held = new Map<string, number>();
  const out: Score = { acres: 0, strict: 0, stops: 0, wait: 0, rained: 0, miles: 0, done: 0 };
  const close = at(day, 1200, tz);
  const forecastAt = (t: number) => { // a run is used 100 minutes after its start time, when it is really out
    let best = -Infinity;
    for (const run of data.runs.keys()) if (run <= t - 100 * MIN && run > best) best = run;
    return { run: best, hours: data.runs.get(best)! };
  };
  const cache = new Map<string, Weather>();
  /** What a careful operator knows at the field: measured wind, sky and temperature now, and the latest forecast for heat and rain. */
  const now = (t: number) => {
    const o = last(data.seen, t); if (!o) return null;
    const f = forecastAt(t), key = `${f.run}/${o.t}/${Math.floor(t / HOUR)}`;
    let w = cache.get(key);
    if (!w) { const h = Math.floor(t / HOUR) * HOUR; const mine: Hour = { t: h, temp: o.temp, wind: o.wind, from: Number.isNaN(o.from) ? 0 : o.from, sky: o.sky, rain: o.wet ? 100 : 0 }; w = new Weather({ hours: [...f.hours.filter((x) => Math.floor(x.t / HOUR) !== t - (t % HOUR) && x.t !== h), mine], issued: f.run, fetched: t, source: "" }, tz); cache.set(key, w); }
    return w;
  };
  const allowed = (j: Job, t: number) => { const w = now(t); return !!w && check(product(j), by.get(j.fieldId)!, t, w, s).state !== "no"; };

  type State = { rig: Rig; at: { lat: number; lon: number }; t: number; tank: Product[]; cleaned: boolean };
  const states: State[] = rigs.map((rig) => ({ rig, at: rig, t: rig.free, tank: [], cleaned: true }));
  let plan: Plan | undefined, planned = 0, dirty = true;
  const replan = (t: number) => {
    const f = forecastAt(t), hour = Math.floor(t / HOUR);
    if (!dirty && planned === hour && plan) return plan;
    const forecast: Forecast = { hours: f.hours, issued: f.run, fetched: t, source: "" };
    const busy = new Set(states.filter((x) => x.t > t).map((x) => x.rig.id));
    const planner = new Planner({ now: t, days: [day], jobs: [...left.values()].filter((j) => !taken.has(j.id)).map((j) => ({ ...j, ready: held.get(j.id) })), fields, products, settings: s, before: plan, effort: 60,
      rigs: states.map((x) => ({ ...x.rig, lat: x.at.lat, lon: x.at.lon, free: busy.has(x.rig.id) ? x.t : t, tank: { productIds: x.tank.map((p) => p.id), cleaned: x.cleaned } })),
      forecasts: Object.fromEntries(fields.map((x) => [x.id, forecast])) });
    plan = planner.run(); planned = hour; dirty = false;
    return plan;
  };
  const taken = new Set<string>();
  const calm = forecastAt(at(day, 300, tz)).hours;

  /** Which job this rig goes to next, or null to wait 15 minutes. */
  const choose = (x: State): Job | null => {
    const open = [...left.values()].filter((j) => !taken.has(j.id) && (held.get(j.id) ?? 0) <= x.t);
    if (!open.length) return null;
    const near = (list: Job[]) => list.sort((a, b) => roadMiles(x.at, by.get(a.fieldId)!) - roadMiles(x.at, by.get(b.fieldId)!))[0] ?? null;
    if (policy === "nearest first") return near(open);
    const can = open.filter((j) => allowed(j, x.t));
    if (policy === "strict first, then hop") return near(can.filter((j) => j.productIds[0] === "strict")) ?? near(can);
    if (policy === "calm-hours sheet") { // looks at the 5 am forecast: strict label in forecast hours of 3 to 10 mph, the rest otherwise, and hops
      const h = calm.find((q) => Math.floor(q.t / HOUR) === Math.floor((x.t + 45 * MIN) / HOUR));
      const good = !!h && h.wind >= 3 && h.wind <= 10;
      return near(can.filter((j) => (j.productIds[0] === "strict") === good)) ?? near(can);
    }
    const mine = replan(x.t).visits.filter((v) => v.rigId === x.rig.id && !taken.has(v.jobId)).sort((a, b) => a.start - b.start)[0];
    // Go when the plan says so. If it says wait, take a job the measured weather allows now and that fits in the gap.
    if (mine) {
      const lead = mine.start - s.loadMinutes * MIN - (mine.miles / s.roadMph) * HOUR - (mine.steps.some((q) => q.kind === "clean") ? s.cleanMinutes * MIN : 0);
      if (lead <= x.t + 10 * MIN) return left.get(mine.jobId)!;
      const fits = can.filter((j) => x.t + (roadMiles(x.at, by.get(j.fieldId)!) / s.roadMph) * HOUR + s.loadMinutes * MIN + (j.acres / x.rig.acresPerHour) * HOUR <= mine.start);
      return near(fits.filter((j) => j.productIds[0] === "strict")) ?? near(fits);
    }
    return near(can.filter((j) => j.productIds[0] === "strict")) ?? near(can);
  };

  for (let guard = 0; guard < 3000; guard++) {
    const x = states.reduce((a, b) => (b.t < a.t ? b : a));
    if (x.t >= close) break;
    const j = choose(x);
    if (!j) { if (left.size) out.wait += 15; x.t += 15 * MIN; continue; }
    const f = by.get(j.fieldId)!, miles = roadMiles(x.at, f), next = product(j);
    taken.add(j.id); out.miles += miles;
    let t = x.t + (miles / s.roadMph) * HOUR + s.loadMinutes * MIN;
    if (cleanNeeded(x.tank, x.cleaned, next, f.crop)) t += s.cleanMinutes * MIN;
    x.at = f;
    // At the gate: start if the measured weather is inside the label. Otherwise wait, or give up on it for now.
    const patience = policy === "nearest first" ? Infinity : 60 * MIN, came = t;
    while (t < close && !allowed(j, t) && t - came < patience) { t += 15 * MIN; out.wait += 15; }
    if (t >= close || !allowed(j, t)) { taken.delete(j.id); held.set(j.id, t + 60 * MIN); x.t = t; dirty = true; continue; }
    let acres = 0; const start = t;
    while (acres < j.acres - 1e-6 && t < close && allowed(j, t)) { const more = Math.min(j.acres - acres, x.rig.acresPerHour / 4); acres += more; t += (more / x.rig.acresPerHour) * HOUR; }
    x.tank = next; x.cleaned = false; x.t = t; taken.delete(j.id);
    out.acres += acres; if (j.productIds[0] === "strict") out.strict += acres;
    if (data.seen.some((o) => o.wet && o.t > start && o.t <= t + 4 * HOUR)) out.rained += acres;
    if (acres >= j.acres - 1e-6) { left.delete(j.id); out.done++; } else { out.stops++; left.set(j.id, { ...j, acres: j.acres - acres }); held.set(j.id, t + 60 * MIN); dirty = true; }
  }
  return out;
}

const policies: Policy[] = ["nearest first", "strict first, then hop", "calm-hours sheet", "Boomboard"];
const years = only ? [only] : ["2025", "2026"], result: Record<string, unknown> = {};
for (const year of years) {
  const rows: { station: string; day: string; scores: Score[] }[] = [];
  for (const station of ["AMW", "MCW", "DSM", "CMI", "PIA", "LAF", "GRI", "FSD", "RST", "JEF"]) {
    if (!["lav", "obs"].every((k) => existsSync(join(folder, `${k}_${station}_${year}.csv`)))) { console.log("missing", station, year); continue; }
    const data = load(station, year);
    let day = `${year}-04-16`;
    for (let i = 0; day <= `${year}-08-13`; i++, day = nextDay(day)) {
      if (i % +step) continue;
      if (!last(data.seen, at(day, 420, tz)) || !last(data.seen, at(day, 900, tz))) continue;
      const run = [...data.runs.keys()].some((t) => t === Date.parse(day + "T06:00Z"));
      if (!run) continue;
      rows.push({ station, day, scores: policies.map((p) => play(p, Date.parse(day) / 86400000 + station.charCodeAt(0) * 1000 + station.charCodeAt(1), station, day, data)) });
    }
  }
  console.log(`\n${year}: ${rows.length} days`);
  const sum = policies.map((p, k) => { const m = (f: keyof Score) => rows.reduce((a, r) => a + r.scores[k][f], 0) / rows.length; return { policy: p, acres: m("acres"), strict: m("strict"), stops: m("stops"), waitHours: m("wait") / 60, rained: m("rained"), miles: m("miles"), jobs: m("done") }; });
  console.table(sum.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 10) / 10 : v]))));
  // spread: resample days
  const versus = policies.slice(0, 3).map((p, k) => { const r = random(1), d = rows.map((x) => x.scores[3].acres - x.scores[k].acres), means = Array.from({ length: 2000 }, () => { let a = 0; for (let i = 0; i < d.length; i++) a += d[Math.floor(r() * d.length)]; return a / d.length; }).sort((a, b) => a - b); return { against: p, moreAcres: d.reduce((a, b) => a + b, 0) / d.length, low: means[50], high: means[1949], better: d.filter((x) => x > 1).length, worse: d.filter((x) => x < -1).length }; });
  console.table(versus.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 10) / 10 : v]))));
  result[year] = { days: rows.length, policies: sum, versus };
}
if (!only) writeFileSync("docs/backtest.json", JSON.stringify(result, null, 1));
