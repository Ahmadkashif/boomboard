import { randomUUID } from "node:crypto";
import { changes } from "../engine/changes.ts";
import { at, dayOf, nextDay } from "../engine/clock.ts";
import { Planner } from "../engine/plan.ts";
import type { Plan } from "../engine/types.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import { scoped } from "../server/scoped.ts";
import type { Workspace } from "../server/workspace.ts";
import { toInput } from "./input.ts";
import { type BoardState, type BranchRow, type Change, type Details, fieldOf, type FieldRow, jobOf, type JobRow, parse, type PlanRow, productOf, type ProductRow, type Reading, type RecordRow, type RigRow, type RigView, settingsOf } from "./model.ts";
import { forecasts, refresh } from "./weather.ts";

export const branchOf = (workspaceId: string) => db().prepare("select * from branch where workspace_id = ?").get(workspaceId) as BranchRow | undefined;
export function needBranch(workspaceId: string): BranchRow {
  const b = branchOf(workspaceId);
  if (!b) throw new Oops(409, "Say where your branch is first.", "no_branch");
  return b;
}
/** The time in this workspace. Only a sample's clock differs from the real one. */
export const nowIn = (b: BranchRow) => Date.now() + b.clock_shift;

export const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "en", { numeric: true });
export const rigOf = (r: RigRow, b: BranchRow, now: number, names: Map<string, string>): RigView => {
  const here = r.at_time !== null && dayOf(r.at_time, b.time_zone) === dayOf(now, b.time_zone) && r.lat !== null && r.lon !== null; // it goes home at night
  const tank = parse<string[]>(r.tank, []);
  return { id: r.id, name: r.name, operator: r.operator, phone: r.phone, acresPerHour: r.acres_per_hour, dayStart: r.day_start, dayEnd: r.day_end, off: !!r.off, lat: here ? r.lat! : b.lat, lon: here ? r.lon! : b.lon, free: 0, tank: { productIds: tank, cleaned: !!r.cleaned }, tankNames: tank.map((id) => names.get(id) ?? "a product since deleted") };
};

const sentOf = (p: PlanRow) => ({ id: p.id, by: p.made_by, made: p.made, issued: p.issued, visits: parse<Plan["visits"]>(p.visits, []), left: parse<Plan["left"]>(p.left_out, []) });
const latest = (workspaceId: string, state: string) => db().prepare("select * from plan where workspace_id = ? and state = ? order by made desc, created_at desc limit 1").get(workspaceId, state) as PlanRow | undefined;

/** Everything the board shows. `fetch` brings the weather up to date first. */
export async function boardState(workspaceId: string, { fetch = true, force = false } = {}): Promise<BoardState> {
  const b = needBranch(workspaceId), data = scoped(workspaceId), now = nowIn(b), tz = b.time_zone;
  const problem = fetch ? await refresh(workspaceId, b, now, force) : "";
  const names = new Map<string, string>();
  const products = data.list<ProductRow>("product", { order: "name" }).map(productOf);
  for (const p of products) names.set(p.id, p.name);
  const rigs = data.list<RigRow>("rig", { order: "created_at" }).map((r) => rigOf(r, b, now, names)).sort(byName);
  const today = dayOf(now, tz), end = Math.max(...rigs.filter((r) => !r.off).map((r) => r.dayEnd), 600);
  const first = now > at(today, end - 60, tz) ? nextDay(today) : today;
  const days = [first, nextDay(first)];
  const jobs = (db().prepare("select * from job where workspace_id = ? and state in ('open', 'started') order by created_at, id limit 1000").all(workspaceId) as JobRow[]).map(jobOf);
  const used = new Set(jobs.map((j) => j.fieldId));
  const fields = data.list<FieldRow>("field", { limit: 5000 }).filter((f) => used.has(f.id)).map(fieldOf);
  const w = forecasts(workspaceId, [...new Set(fields.map((f) => f.cell))], at(days[0], 0, tz) - 6 * 3600000, at(nextDay(days[1], 2), 0, tz), now, problem);
  const sent = latest(workspaceId, "sent"), draft = latest(workspaceId, "draft");
  const records = db().prepare("select * from record where workspace_id = ? and (ended is null or started >= ?) order by started").all(workspaceId, at(today, 0, tz)) as RecordRow[];
  const open = new Set(jobs.filter((j) => j.state === "open").map((j) => j.id));
  const plan = sent ? sentOf(sent) : null;
  if (plan) plan.visits = plan.visits.filter((v) => open.has(v.jobId) && v.end > now - 12 * 3600000);
  return {
    now, days, place: b.place, sample: b.forecast_source === "sample", sampleStep: b.sample_step, settings: settingsOf(b), base: { lat: b.lat, lon: b.lon }, products, fields, rigs, jobs, ...w,
    plan, draft: draft ? { ...sentOf(draft), changes: parse<Change[]>(draft.changes, []) } : null,
    today: records.map((r) => ({ jobId: r.job_id, rigId: r.rig_id, started: r.started, ended: r.ended, acres: r.acres, field: parse<Details>(r.details, { field: "" } as Details).field })),
    reading: records.flatMap((r) => parse<Reading[]>(r.readings, []).map((x) => ({ at: x.at, temp: x.temp, wind: x.wind, from: x.from, inversionSeen: x.inversionSeen, place: parse<Details>(r.details, {} as Details).field }))).filter((x) => now - x.at < 45 * 60000).sort((a, c) => c.at - a.at)[0] ?? null,
  };
}

/** Works out a plan and keeps it as a draft. Cabs see nothing until it is sent. */
export async function propose(ws: Pick<Workspace, "id" | "userName">, { force = false } = {}) {
  const s = await boardState(ws.id, { force });
  if (!s.rigs.some((r) => !r.off)) throw new Oops(409, "Add a rig first, then plan.");
  if (!s.jobs.some((j) => j.state === "open")) throw new Oops(409, "There are no open jobs to plan.");
  if (s.weather.stale) throw new Oops(503, `There is no current forecast, so nothing was planned. ${s.weather.error}`.trim(), "no_forecast");
  const planner = new Planner(toInput(s));
  const plan = planner.run();
  const list = s.plan ? changes(s.plan, plan, planner, { jobs: planner.jobs, fields: s.fields, rigs: s.rigs, timeZone: s.settings.timeZone }) : [];
  db().prepare("delete from plan where workspace_id = ? and state = 'draft'").run(ws.id);
  db().prepare("delete from plan where workspace_id = ? and state = 'old' and made < ?").run(ws.id, s.now - 400 * 86400000);
  const id = randomUUID();
  scoped(ws.id).insert("plan", { id, state: "draft", made: s.now, made_by: ws.userName, days: s.days, visits: plan.visits, left_out: plan.left, changes: list, issued: s.weather.issued });
  return { id, changes: list, placed: plan.visits.length, left: plan.left.length };
}

/** Sends a draft to the cabs. Jobs in `keep` stay where they were: they are locked there by this person and the rest is planned again around them. */
export async function sendPlan(ws: Workspace, id: string, keep: string[]) {
  const draft = ws.data.get<PlanRow>("plan", id, "That plan");
  if (draft.state !== "draft") throw new Oops(409, "That plan was already used or replaced. Look at the board again.");
  const b = needBranch(ws.id), now = nowIn(b);
  if (now - draft.made > 60 * 60000) throw new Oops(409, "That plan is over an hour old and the forecast may have changed. Plan again.");
  if (keep.length) {
    const old = latest(ws.id, "sent"), visits = old ? sentOf(old).visits : [];
    for (const jobId of keep) {
      const v = visits.find((x) => x.jobId === jobId), job = ws.data.get<JobRow>("job", jobId, "That job");
      if (!v || job.state !== "open") continue;
      ws.data.update("job", jobId, { pinned: { rigId: v.rigId, start: v.start, by: ws.userName } });
      ws.record("job.locked", job.number || jobId, null, { rigId: v.rigId, start: v.start, why: "kept when the plan changed" });
    }
    id = (await propose(ws)).id;
  }
  const d = ws.data.get<PlanRow>("plan", id);
  db().transaction(() => {
    db().prepare("update plan set state = 'old' where workspace_id = ? and state = 'sent'").run(ws.id);
    ws.data.update("plan", id, { state: "sent", made_by: ws.userName });
  })();
  ws.record("plan.sent", `${sentOf(d).visits.length} jobs`, null, { changes: parse<Change[]>(d.changes, []).map((c) => c.text), left: sentOf(d).left.length, forecast: d.issued });
  return { sent: sentOf(d).visits.length };
}
