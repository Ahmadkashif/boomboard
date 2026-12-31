import { at, dayOf } from "@/engine/clock";
import { type Input, Planner } from "@/engine/plan";
import { sampleForecast } from "@/engine/sample";
import { sampleFields, sampleJobs, sampleProducts, sampleRigs, sampleTimeZone as tz } from "@/engine/samplework";
import { defaults, type Plan, type Visit } from "@/engine/types";

export const day = "2026-06-10", now = at(day, 360, tz), from = at(day, 360, tz), to = at(day, 1200, tz);
export const base = sampleForecast(day, tz, now), jobs = sampleJobs(day).slice(0, 11), fields = sampleFields.slice(0, 11), rigs = sampleRigs;
export function solve(extra: number, before?: Plan) {
  const f = { ...base, hours: base.hours.map((h) => ({ ...h, wind: Math.max(0, h.wind + extra), gust: undefined })) };
  const input: Input = { now, days: [day, "2026-06-11"], jobs, fields, products: sampleProducts, rigs, forecasts: Object.fromEntries(fields.map((x) => [x.id, f])), settings: { ...defaults, timeZone: tz }, before, effort: 120 };
  const planner = new Planner(input);
  return { planner, plan: planner.run() };
}

export type Start = { plan: Plan; strips: Record<string, { from: number; slot: number; state: number[] }> };
/** The plan as forecast, made on the server so the page opens without planning anything. */
export function start(): Start {
  const { planner, plan } = solve(0);
  return { plan: { ...plan, visits: plan.visits.map((v) => ({ ...v, steps: [] })) }, strips: Object.fromEntries(jobs.map((j) => { const { from, slot, state } = planner.strip(j.id); return [j.id, { from, slot, state }]; })) };
}

/** Every job, once: under its rig today, under its rig on a later day, or not on a rig with the reason. */
export function rowsOf(plan: Plan) {
  const on = (rigId: string) => plan.visits.filter((v) => v.rigId === rigId).sort((a, b) => a.start - b.start).map((v: Visit) => ({ visit: v, job: jobs.find((j) => j.id === v.jobId)!, later: dayOf(v.start, tz) !== day }));
  return {
    rigs: rigs.map((rig) => ({ rig, rows: on(rig.id) })),
    loose: jobs.filter((j) => !plan.visits.some((v) => v.jobId === j.id)).map((job) => ({ job, reason: plan.left.find((l) => l.jobId === job.id)?.reasons[0]?.text ?? "There is no time left for it in the days planned." })),
  };
}

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const count = (n: number, one: string) => `${words[n] ?? n} ${one}${n === 1 ? "" : "s"}`;
const counted = `${count(rigs.length, "rig")}, ${count(new Set(jobs.map((j) => j.fieldId)).size, "field")} and ${count(new Set(jobs.flatMap((j) => j.productIds)).size, "product")}`;
export const summary = counted[0]!.toUpperCase() + counted.slice(1);
