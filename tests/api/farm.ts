import { at } from "@/engine/clock";
import { db } from "@/server/db";
import { Browser, type Person } from "./helpers";

export const day = "2026-06-10", zone = "America/Chicago";
export const time = (h: number, m = 0, d = day) => at(d, h * 60 + m, zone);

/** Fills a workspace with a small board on the made-up sample forecast, at seven in the morning of a June day. */
export async function farm(p: Person, { source = "sample", hour = 7 } = {}) {
  await p.ok("PUT", "/api/branch", { place: "Test branch", lat: 42, lon: -93.6, time_zone: zone, alert_email: "desk@example.com" });
  db().prepare("update branch set forecast_source = ?, clock_shift = ? where workspace_id = ?").run(source, time(hour) - Date.now(), p.ws);
  const src = { quote: "test", place: "test" };
  const calm = (await p.ok("POST", "/api/products", { name: "Calm mix", reg_no: "1-1", limits: { windMin: { value: 3, source: src }, windMax: { value: 10, source: src }, noInversion: { value: true, source: src }, dryHours: { value: 2, source: src } }, hurts: ["Soybeans"], checks: ["Boom is 24 inches or lower"] })).product.id as string;
  const easy = (await p.ok("POST", "/api/products", { name: "Easy mix", limits: { windMax: { value: 15, source: src } } })).product.id as string;
  const fields: string[] = [], jobs: string[] = [];
  for (const [i, name] of ["North", "South", "East", "West"].entries()) {
    fields.push((await p.ok("POST", "/api/fields", { name, grower: "Test grower", lat: 42 + i * 0.03, lon: -93.6 - i * 0.02, acres: 80, crop: i < 2 ? "Corn" : "Soybeans" })).field.id);
    jobs.push((await p.ok("POST", "/api/jobs", { number: `T-${i}`, field_id: fields[i], products: [i < 2 ? calm : easy], acres: 80, rate: "1 pint" })).job.id);
  }
  const rigs: string[] = [];
  for (const name of ["Rig 1", "Rig 2"]) rigs.push((await p.ok("POST", "/api/rigs", { name, acres_per_hour: 80 })).rig.id);
  return { calm, easy, fields, jobs, rigs };
}

export const cabToken = async (p: Person, rig: string) => (await p.ok("POST", "/api/shares", { kind: "rig", id: rig, do: "make" })).link.url.split("/s/")[1] as string;
export const good = { temp: 70, wind: 6, from: 200, inversionSeen: false };
export const start = (jobId: string, over = {}) => ({ type: "start", jobId, operator: "Pat Test", license: "L-1", checked: ["Boom is 24 inches or lower"], reading: good, ...over });

/** Plans, sends, starts and finishes one job. Returns the record's id. */
export async function spray(p: Person) {
  await farm(p);
  await p.ok("POST", `/api/plan/${(await p.ok("POST", "/api/plan")).id}`, {});
  const { plan } = await p.ok("GET", "/api/plan"), v = [...plan.visits].sort((a, b) => a.start - b.start)[0];
  const cab = new Browser(), url = `/api/shared/${await cabToken(p, v.rigId)}`;
  db().prepare("update branch set clock_shift = ? where workspace_id = ?").run(time(9) - Date.now(), p.ws);
  await cab.ok("POST", url, start(v.jobId));
  await cab.ok("POST", url, { type: "finish", acres: 80 });
  return (db().prepare("select id from record where workspace_id = ?").get(p.ws) as { id: string }).id;
}
