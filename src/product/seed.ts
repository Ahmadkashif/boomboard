import { checkReading, downwind } from "../engine/check.ts";
import { at, nextDay } from "../engine/clock.ts";
import { checksIn, labels } from "../engine/labels.ts";
import { sampleBase, sampleFields, sampleJobs, sampleProducts, sampleRigs, sampleTimeZone } from "../engine/samplework.ts";
import { sampleForecast } from "../engine/sample.ts";
import { onDay, sampleCleanouts, samplePast } from "../engine/samplepast.ts";
import { defaults } from "../engine/types.ts";
import type { Scoped } from "../server/scoped.ts";
import { propose } from "./board.ts";
import { db } from "../server/db.ts";
import type { Details } from "./model.ts";

/** The sample's clock is set to seven on a June morning, so there is always a day ahead to plan. */
export const sampleDate = "2026-06-10";

/** Fills a sample workspace. Used by "try it with sample data" and by `npm run seed`. Every name is made up. */
export async function seedSample({ id, data }: { id: string; data: Scoped }) {
  const ids = new Map<string, string>(), keep = (old: string, row: { id: string }) => ids.set(old, row.id);
  data.insert("branch", { place: "Sample branch near Ames, IA", ...sampleBase, time_zone: sampleTimeZone, forecast_source: "sample", clock_shift: at(sampleDate, 7 * 60, sampleTimeZone) - Date.now() });
  for (const p of sampleProducts) keep(p.id, data.insert("product", { name: p.name, reg_no: p.regNo ?? "", label_date: p.labelDate ?? "", label_link: p.regNo ? labels[0].link : "", limits: p.limits, hurts: p.hurts, checks: p.regNo ? checksIn(labels[0], "Iowa") : [] }));
  for (const f of sampleFields) keep(f.id, data.insert("field", { name: f.name, grower: f.grower, lat: f.lat, lon: f.lon, acres: f.acres, crop: f.crop, neighbors: f.neighbors, boundary: f.boundary }));
  for (const r of sampleRigs) keep(r.id, data.insert("rig", { name: r.name, operator: r.operator, phone: r.phone, acres_per_hour: r.acresPerHour, tank: r.tank.productIds.map((x) => ids.get(x)), cleaned: r.tank.cleaned }));
  sampleJobs(sampleDate).forEach((j, i) => data.insert("job", { number: `S-${101 + i}`, field_id: ids.get(j.fieldId), products: j.productIds.map((x) => ids.get(x)), acres: j.acres, priority: j.priority, due: j.due, rate: j.productIds[0] === "p-dicamba" ? "12.8 fl oz an acre" : "Sample rate" }));
  yesterday(id, data, ids);
  const plan = await propose({ id, userName: "Sample dispatcher" });
  db().prepare("update plan set state = 'sent' where id = ? and workspace_id = ?").run(plan.id, id);
  note(id, at(sampleDate, 7 * 60, sampleTimeZone) - 60000, "Sample dispatcher", "plan.sent", `${plan.placed} jobs`);
}

/** Adds a line to the history as if it had been written at a time on the sample's clock. */
function note(workspaceId: string, t: number, who: string, action: string, subject: string, before: unknown = null, after: unknown = null) {
  const shift = at(sampleDate, 7 * 60, sampleTimeZone) - Date.now(), text = (v: unknown) => (v === null ? null : typeof v === "string" ? v : JSON.stringify(v));
  db().prepare("insert into audit (workspace_id, user_name, action, subject, before, after, at) values (?, ?, ?, ?, ?, ?, ?)").run(workspaceId, who, action, subject, text(before), text(after), new Date(t - shift).toISOString());
}

/** The day before: finished and canceled jobs, with the records, clean-outs and history the cabs would have left. */
function yesterday(id: string, data: Scoped, ids: Map<string, string>) {
  const day = nextDay(sampleDate, -1), lines: { t: number; who: string; action: string; subject: string; before?: unknown; after?: unknown }[] = [];
  const start = at(day, 360, sampleTimeZone), dry = sampleForecast(day, sampleTimeZone, start), forecast = { source: "sample", issued: start, hours: dry.hours.filter((h) => h.t < start + 40 * 3600000).map((h) => ({ ...h, rain: 5 })) };
  const log = (t: number, who: string, action: string, subject: string, before?: unknown, after?: unknown) => lines.push({ t, who, action, subject, before, after });
  log(start - 20 * 60000, "Sample dispatcher", "plan.sent", `${samplePast.length - 2} jobs`);
  for (const j of samplePast) {
    const product = sampleProducts.find((p) => p.id === j.product)!, label = product.regNo ? labels[0] : undefined, rate = label ? "12.8 fl oz an acre" : "Sample rate";
    const f = data.insert<{ id: string }>("field", { ...j.field }), last = j.passes.at(-1), done = j.passes.reduce((n, p) => n + p.acres, 0);
    const job = data.insert<{ id: string }>("job", { number: j.number, field_id: f.id, products: [ids.get(j.product)], acres: last?.acres ?? j.field.acres, acres_done: done, rate, note: j.cancelled ?? "", state: j.cancelled ? "cancelled" : "done" });
    if (j.cancelled) log(onDay(day, "06:40") + samplePast.indexOf(j) * 60000, "Sample dispatcher", "job.cancelled", j.number, null, j.cancelled);
    for (const p of j.passes) {
      const rig = sampleRigs[p.rig], field = { ...j.field, id: f.id }, a = onDay(day, p.from), b = onDay(day, p.to), first = p.readings[0];
      const readings = p.readings.map((r) => { const t = onDay(day, r.at), m = { temp: r.temp, wind: r.wind, from: r.from, inversionSeen: false }; return { at: t, ...m, out: checkReading([product], field, { t, ...m }, { ...defaults, timeZone: sampleTimeZone }).map((x) => x.text) }; });
      const details: Details = { rig: rig.name, job: j.number, field: j.field.name, grower: j.field.grower ?? "", lat: j.field.lat, lon: j.field.lon, crop: j.field.crop, acres: j.field.acres, rate, timeZone: sampleTimeZone, products: [{ name: product.name, regNo: product.regNo ?? "", labelDate: product.labelDate ?? "", bufferFt: product.limits.bufferFt?.value }], downwind: downwind(field, first.from, defaults.downwindAngle).map((n) => n.name).join(", ") };
      const fix = p.correction && { text: p.correction, by: "Sample dispatcher", at: onDay(day, "17:10") };
      data.insert("record", { job_id: job.id, rig_id: ids.get(rig.id), started: a, ended: b, acres: p.acres, operator: rig.operator, license: `SAMPLE-${p.rig + 1}`, nozzle: "Sample nozzle, size 04, 40 psi", readings, checked: label ? checksIn(label, "Iowa") : [], forecast, details, stopped_why: p.stopped ?? "", corrections: fix ? [fix] : [] });
      log(a, rig.operator, "spraying.started", j.field.name, undefined, first);
      for (const r of readings.slice(1)) log(r.at, rig.operator, r.out.length ? "reading.outside" : "reading.added", j.field.name, undefined, r);
      log(b, rig.operator, p.stopped ? "spraying.stopped" : "spraying.finished", j.field.name, undefined, { acres: p.acres, why: p.stopped ?? "" });
      if (fix) log(fix.at, fix.by, "record.corrected", j.field.name, undefined, fix.text);
    }
  }
  for (const c of sampleCleanouts) {
    const rig = sampleRigs[c.rig], t = onDay(day, c.at), was = [sampleProducts.find((p) => p.id === c.product)!.name], method = "Sample triple rinse, screens and boom ends cleaned";
    data.insert("cleanout", { rig_id: ids.get(rig.id), rig_name: rig.name, done_at: t, done_by: rig.operator, method, was });
    log(t, rig.operator, "tank.cleaned", rig.name, was, method);
  }
  // Rig 2 still shows Engenia in its tank, so its history says how far Kim got.
  const kim = sampleRigs[1];
  log(onDay(day, "12:10"), kim.operator, "tank.flushed", kim.name, undefined, "Drained and boom flushed, full clean-out still to do");
  // the workspace itself was made before any of this
  db().prepare("update audit set at = ? where workspace_id = ?").run(new Date(start - 86400000 - (at(sampleDate, 7 * 60, sampleTimeZone) - Date.now())).toISOString(), id);
  for (const l of lines.sort((x, y) => x.t - y.t)) note(id, l.t, l.who, l.action, l.subject, l.before ?? null, l.after ?? null);
}
