import type { Input } from "../engine/plan.ts";
import type { Forecast, Job, Rig } from "../engine/types.ts";
import type { BoardState } from "./model.ts";

/** Turns the board into the planner's question. Used on the server for real plans and in the browser for "what if". */
export function toInput(s: BoardState, change: { wind?: number; effort?: number } = {}): Input {
  const forecasts: Record<string, Forecast> = {};
  const bent = new Map<string, Forecast>();
  if (!s.weather.stale) for (const f of s.fields) {
    let w = bent.get(f.cell);
    if (!w && s.forecasts[f.cell]) {
      w = s.forecasts[f.cell];
      if (change.wind) w = { ...w, hours: w.hours.map((h) => ({ ...h, wind: Math.max(0, h.wind + change.wind!), gust: h.gust === undefined ? undefined : Math.max(0, h.gust + change.wind!) })) };
      bent.set(f.cell, w);
    }
    if (w) forecasts[f.id] = w;
  }
  const place = (id: string) => s.fields.find((f) => f.id === id)!;
  const rigs: Rig[] = s.rigs.map((r) => {
    const busy = s.today.find((x) => x.rigId === r.id && !x.ended), job = busy && s.jobs.find((j) => j.id === busy.jobId);
    if (!busy || !job) return { ...r, free: Math.max(r.free, s.now) };
    const f = place(job.fieldId);
    return { ...r, lat: f.lat, lon: f.lon, free: Math.max(s.now, busy.started + (job.acres / r.acresPerHour) * 3600000), tank: { productIds: job.productIds, cleaned: false } };
  });
  const jobs: Job[] = s.jobs.filter((j) => j.state === "open").map((j) => ({ id: j.id, fieldId: j.fieldId, productIds: j.productIds, acres: j.acres, priority: j.priority, state: "open", due: j.due, pinned: j.pinned, rigIds: j.rigIds, ready: Math.max(j.ready ?? 0, j.heldUntil ?? 0) || undefined }));
  return { now: s.now, days: s.days, jobs, fields: s.fields, products: s.products, rigs, forecasts, settings: s.settings, before: s.plan ?? undefined, effort: change.effort };
}
