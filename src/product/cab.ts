import type { z } from "zod";
import { check, checkReading, cleanNeeded, downwind, Weather } from "../engine/check.ts";
import { at, dayOf } from "../engine/clock.ts";
import { withReading } from "../engine/nowcast.ts";
import type { Forecast, Hour, Product, Reason, Step } from "../engine/types.ts";
import { db } from "../server/db.ts";
import { notFound, Oops } from "../server/errors.ts";
import type { Visit as Shared } from "../server/share.ts";
import { scoped } from "../server/scoped.ts";
import { needBranch, nowIn } from "./board.ts";
import { type BranchRow, type CabIn, type Details, fieldOf, type FieldRow, type ForecastRow, jobOf, type JobRow, parse, type PlanRow, productOf, type ProductRow, type ProductView, type Reading, type RecordRow, type RigRow, settingsOf } from "./model.ts";
import { useFor } from "./weather.ts";

export type CabJob = { id: string; number: string; field: string; grower: string; crop: string; lat: number; lon: number; acres: number; rate: string; note: string; start: number; end: number; clean: string | null; tight: string[]; broken: string[]; buffer: number; neighbors: string[]; products: { id: string; name: string; regNo: string; limits: string[]; fileId: null }[]; checks: string[] };
export type CabState = { rig: string; operator: string; branch: string; now: number; timeZone: string; sample: boolean; planMade: number | null; planBy: string; tank: string[]; cleaned: boolean; jobs: CabJob[]; spraying: { job: string; field: string; acres: number; started: number; readings: Reading[]; crop: string; limits: string[] } | null; done: { field: string; acres: number | null; ended: number | null; /** False for work that ended before the last midnight */ today: boolean }[] };

const list = (ids: string[], all: ProductView[]) => ids.map((id) => all.find((p) => p.id === id)).filter((p): p is ProductView => !!p);
/** The limits an operator checks at the field, in words. */
export function limitWords(p: Product): string[] {
  const l = p.limits, out: string[] = [];
  if (l.windMin && l.windMax) out.push(`Wind ${l.windMin.value} to ${l.windMax.value} mph`);
  else if (l.windMax) out.push(`Wind up to ${l.windMax.value} mph`);
  else if (l.windMin) out.push(`Wind at least ${l.windMin.value} mph`);
  if (l.tempMax) out.push(`Below ${l.tempMax.value} °F`);
  if (l.dayHighMax) out.push(`Forecast high below ${l.dayHighMax.value} °F today and tomorrow`);
  if (l.noInversion) out.push("No inversion");
  if (l.noSensitiveDownwind) out.push("No sensitive neighbor downwind");
  if (l.bufferFt) out.push(`${l.bufferFt.value} ft downwind buffer`);
  return out;
}

function load(workspaceId: string, rig: RigRow) {
  const b = needBranch(workspaceId), data = scoped(workspaceId), now = nowIn(b);
  const products = data.list<ProductRow>("product").map(productOf);
  const running = db().prepare("select * from record where workspace_id = ? and rig_id = ? and ended is null").get(workspaceId, rig.id) as RecordRow | undefined;
  const plan = db().prepare("select * from plan where workspace_id = ? and state = 'sent' order by made desc limit 1").get(workspaceId) as PlanRow | undefined;
  const visits = parse<{ jobId: string; rigId: string; start: number; end: number; steps: Step[]; tight: Reason[]; broken: Reason[] }[]>(plan?.visits, []).filter((v) => v.rigId === rig.id && v.end > now - 12 * 3600000);
  return { b, data, now, products, running, plan, visits };
}

/** Work that ended since midnight at the branch. On a night shift also what was done before midnight, back to the last break of six hours. */
function ofShift(records: RecordRow[], midnight: number, next: number): RecordRow[] {
  let same = true;
  return records.toReversed().filter((r) => {
    same &&= next - r.ended! < 6 * 3600000;
    next = Math.min(next, r.started);
    return same || r.ended! >= midnight;
  }).reverse();
}

/** What the phone in one cab shows: this rig's own jobs and nothing else from the branch. */
export function cabState(workspaceId: string, workspaceName: string, rig: RigRow): CabState {
  const { b, data, now, products, running, plan, visits } = load(workspaceId, rig);
  const tank = list(parse<string[]>(rig.tank, []), products);
  const jobs: CabJob[] = [];
  for (const v of visits.sort((a, c) => a.start - c.start)) {
    const row = data.find<JobRow>("job", v.jobId);
    if (!row || row.state !== "open") continue;
    const j = jobOf(row), f = fieldOf(data.get<FieldRow>("field", row.field_id)), mix = list(j.productIds, products);
    jobs.push({
      id: j.id, number: j.number, field: f.name, grower: f.grower ?? "", crop: f.crop, lat: f.lat, lon: f.lon, acres: j.acres, rate: j.rate, note: j.note, start: v.start, end: v.end,
      clean: jobs.length ? (v.steps.some((s) => s.kind === "clean") ? "The tank needs a clean-out before this job." : null) : cleanNeeded(tank, !!rig.cleaned, mix, f.crop),
      tight: v.tight.map((r) => r.text), broken: v.broken.map((r) => r.text), buffer: Math.max(0, ...mix.map((p) => p.limits.bufferFt?.value ?? 0)), neighbors: f.neighbors.map((n) => n.name),
      products: mix.map((p) => ({ id: p.id, name: p.name, regNo: p.regNo ?? "", limits: limitWords(p), fileId: null })),
      checks: [...new Set(mix.flatMap((p) => [...p.checks, ...(p.limits.dayHighCaution ? [`Forecast high is under ${p.limits.dayHighCaution.value} °F, or the extra ${p.name} rule for warm days is met.`] : [])]))],
    });
  }
  const midnight = at(dayOf(now, b.time_zone), 0, b.time_zone), recent = ofShift(db().prepare("select * from record where workspace_id = ? and rig_id = ? and ended >= ? order by started").all(workspaceId, rig.id, midnight - 86400000) as RecordRow[], midnight, running?.started ?? now);
  const d = running && parse<Details>(running.details, {} as Details), runningJob = running?.job_id ? data.find<JobRow>("job", running.job_id) : undefined;
  return {
    rig: rig.name, operator: rig.operator, branch: workspaceName, now, timeZone: b.time_zone, sample: b.forecast_source === "sample", planMade: plan?.made ?? null, planBy: plan?.made_by ?? "", tank: tank.map((p) => p.name), cleaned: !!rig.cleaned, jobs,
    spraying: running && d ? { job: running.job_id ?? "", field: d.field, acres: runningJob?.acres ?? d.acres, started: running.started, readings: parse<Reading[]>(running.readings, []), crop: d.crop, limits: runningJob ? list(parse<string[]>(runningJob.products, []), products).flatMap((p) => limitWords(p).map((x) => `${p.name}: ${x}`)) : [] } : null,
    done: recent.map((r) => ({ field: parse<Details>(r.details, {} as Details).field, acres: r.acres, ended: r.ended, today: r.ended! >= midnight })),
  };
}

/** Label rules that need a forecast. Wind, inversion and neighbors are judged on what the operator measured and saw. */
const fromForecast = new Set(["dayHighMax", "dryHours", "forecast"]);
function against(products: Product[], b: BranchRow, field: ReturnType<typeof fieldOf>, forecast: Forecast | null, now: number, r: { temp: number; wind: number; from: number; inversionSeen: boolean }): Reason[] {
  const s = settingsOf(b), out = checkReading(products, field, { t: now, ...r }, s);
  if (products.some((p) => p.limits.dayHighMax || p.limits.dryHours)) {
    if (!forecast) out.push({ rule: "forecast", text: "There is no current forecast, so the label's heat and rain rules can't be checked. Ask the office." });
    else {
      const v = check(products, field, now, new Weather(withReading(forecast, { t: now, ...r }), b.time_zone), s);
      if (v.state === "no") out.push(...v.reasons.filter((x) => fromForecast.has(x.rule)));
    }
  }
  return out;
}

export function cabAct(visit: Shared<RigRow>, ask: z.infer<typeof CabIn>): { ok: true; warn?: string[] } {
  const rig = visit.row, id = visit.workspaceId;
  const { b, data, now, products, running, visits } = load(id, rig);
  const currentForecast = (field: FieldRow): Forecast | null => {
    const row = field.grid ? data.list<ForecastRow>("forecast", { where: { cell: field.grid } })[0] : undefined;
    return row && now - row.fetched <= useFor ? { hours: parse<Hour[]>(row.hours, []), issued: row.issued, fetched: row.fetched, source: row.source } : null;
  };
  const own = (jobId: string) => {
    const j = visits.some((v) => v.jobId === jobId) ? data.find<JobRow>("job", jobId) : undefined;
    if (!j || j.state !== "open") throw notFound("That job");
    return j;
  };

  if (ask.type === "clean") {
    if (running) throw new Oops(409, "Finish the field you are spraying first.");
    const was = list(parse<string[]>(rig.tank, []), products).map((p) => p.name);
    data.insert("cleanout", { rig_id: rig.id, rig_name: rig.name, done_at: now, done_by: ask.by, method: ask.method, was });
    visit.update({ cleaned: 1 });
    visit.record(ask.by, "tank.cleaned", rig.name, was, ask.method);
    return { ok: true };
  }
  if (ask.type === "hold") {
    const j = own(ask.jobId);
    data.update("job", j.id, { held_until: now + ask.minutes * 60000, held_why: ask.why, pinned: null });
    visit.record(rig.operator || rig.name, "job.held", j.number || data.get<FieldRow>("field", j.field_id).name, null, { minutes: ask.minutes, why: ask.why });
    return { ok: true };
  }
  if (ask.type === "start") {
    if (running) throw new Oops(409, "This rig is already spraying. Finish that field first.");
    const j = own(ask.jobId), fieldRow = data.get<FieldRow>("field", j.field_id), f = fieldOf(fieldRow), mix = list(parse<string[]>(j.products, []), products);
    if (mix.length !== parse<string[]>(j.products, []).length || !mix.length) throw new Oops(409, "A product on this job was deleted. Ask the office to fix the job.");
    const dirty = cleanNeeded(list(parse<string[]>(rig.tank, []), products), !!rig.cleaned, mix, f.crop);
    if (dirty) throw new Oops(409, `Clean the tank first: ${dirty}. Record the clean-out, then start.`, "clean_first");
    const needed = cabState(id, visit.workspaceName, rig).jobs.find((x) => x.id === j.id)?.checks ?? [];
    const missing = needed.filter((x) => !ask.checked.includes(x));
    if (missing.length) throw new Oops(400, `Check this first: ${missing[0]}`, "not_checked");
    const forecast = currentForecast(fieldRow), out = against(mix, b, f, forecast, now, ask.reading);
    if (out.length) {
      visit.record(ask.operator, "start.stopped", f.name, ask.reading, out.map((r) => r.text));
      throw new Oops(409, `Don't start. ${out.map((r) => r.text).join(". ")}.`, "outside_label");
    }
    const details: Details = { rig: rig.name, job: j.number, field: f.name, grower: f.grower ?? "", lat: f.lat, lon: f.lon, crop: f.crop, acres: j.acres, rate: j.rate, timeZone: b.time_zone, products: mix.map((p) => ({ name: p.name, regNo: p.regNo ?? "", labelDate: p.labelDate ?? "", bufferFt: p.limits.bufferFt?.value })), downwind: downwind(f, ask.reading.from, b.downwind_angle).map((n) => n.name).join(", ") };
    const near = forecast && { source: forecast.source, issued: forecast.issued, hours: forecast.hours.filter((h) => h.t > now - 3600000 && h.t < now + 36 * 3600000) };
    db().transaction(() => {
      data.insert("record", { job_id: j.id, rig_id: rig.id, started: now, operator: ask.operator, license: ask.license, nozzle: ask.nozzle, readings: [{ at: now, ...ask.reading, out: [] }], checked: ask.checked, forecast: near, details });
      data.update("job", j.id, { state: "started", held_until: null, held_why: "" });
      visit.update({ tank: j.products, cleaned: 0, lat: f.lat, lon: f.lon, at_time: now });
      visit.record(ask.operator, "spraying.started", f.name, null, ask.reading);
    })();
    return { ok: true };
  }
  if (!running) throw new Oops(409, "Nothing is being sprayed on this rig.");
  const job = running.job_id ? data.find<JobRow>("job", running.job_id) : undefined, d = parse<Details>(running.details, {} as Details);
  if (ask.type === "reading") {
    const fieldRow = job && data.find<FieldRow>("field", job.field_id);
    const out = job && fieldRow ? against(list(parse<string[]>(job.products, []), products), b, fieldOf(fieldRow), currentForecast(fieldRow), now, ask.reading).map((r) => r.text) : [];
    data.update("record", running.id, { readings: [...parse<Reading[]>(running.readings, []), { at: now, ...ask.reading, out }] });
    visit.record(running.operator, out.length ? "reading.outside" : "reading.added", d.field, null, ask.reading);
    return { ok: true, warn: out };
  }
  const rest = (job?.acres ?? 0) - ask.acres;
  if (rest > 0.5 && !ask.why) throw new Oops(400, "Say why the field was not finished.");
  if (rest < -Math.max(5, (job?.acres ?? 0) * 0.25)) throw new Oops(400, `That is more than the ${job?.acres} acres on the job. Check the number.`);
  db().transaction(() => {
    data.update("record", running.id, { ended: now, acres: ask.acres, stopped_why: ask.why });
    if (job) data.update("job", job.id, rest > 0.5 ? { state: "open", acres: Math.round(rest * 10) / 10, acres_done: job.acres_done + ask.acres, pinned: null } : { state: "done", acres_done: job.acres_done + ask.acres, pinned: null });
    visit.update({ at_time: now });
    visit.record(running.operator, rest > 0.5 ? "spraying.stopped" : "spraying.finished", d.field, null, { acres: ask.acres, why: ask.why });
  })();
  return { ok: true };
}
