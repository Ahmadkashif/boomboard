import { afterEach, expect, test, vi } from "vitest";
import { db } from "@/server/db";
import type { BoardState } from "@/product/model";
import { watchOnce } from "@/product/watch";
import { forgetWaits, hoursIn } from "@/product/weather";
import { PDFDocument } from "pdf-lib";
import { nextDay } from "@/engine/clock";
import { cabToken, farm, good, start, time } from "./farm";
import { Browser, join, lastMail, type Person, signUp } from "./helpers";

afterEach(() => { vi.unstubAllGlobals(); forgetWaits(); });
const board = (p: Person) => p.ok<BoardState>("GET", "/api/plan");
const setClock = (p: Person, t: number) => db().prepare("update branch set clock_shift = ? where workspace_id = ?").run(t - Date.now(), p.ws);
const sendNew = async (p: Person, keep: string[] = []) => p.ok("POST", `/api/plan/${(await p.ok("POST", "/api/plan")).id}`, { keep });
async function ready() { const p = await signUp(), f = await farm(p); await sendNew(p); return { p, f, plan: (await board(p)).plan! }; }

/** Answers like api.weather.gov, with made-up numbers. */
function service(over: { wind?: number; status?: number; hole?: boolean } = {}) {
  const calls: { url: string; agent: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url: String(url), agent: init.headers["user-agent"] });
    if (over.status) return new Response("no", { status: over.status });
    if (String(url).includes("/points/")) return Response.json({ properties: { gridId: "DMX", gridX: 70, gridY: 55, timeZone: "America/Chicago", relativeLocation: { properties: { city: "Testville", state: "IA" } } } });
    const one = (value: number, uom?: string) => ({ uom, values: [{ validTime: "2026-06-10T00:00:00+00:00/P3DT0H", value }] });
    const wind = over.hole ? { uom: "wmoUnit:km_h-1", values: [{ validTime: "2026-06-10T00:00:00+00:00/P3D", value: null }] } : one((over.wind ?? 6) * 1.609344, "wmoUnit:km_h-1");
    return Response.json({ properties: { updateTime: "2026-06-10T10:00:00+00:00", temperature: one(20, "wmoUnit:degC"), windSpeed: wind, windGust: one(16, "wmoUnit:km_h-1"), windDirection: one(200), skyCover: one(20), probabilityOfPrecipitation: one(5) } });
  });
  return calls;
}

test("a plan is a draft until someone sends it, and then the cab sees only its own jobs", async () => {
  const p = await signUp(), f = await farm(p);
  const made = await p.ok("POST", "/api/plan");
  expect(made).toMatchObject({ placed: 4, left: 0 });
  const token = await cabToken(p, f.rigs[0]);
  const { cabState } = await import("@/product/cab");
  const { openShare } = await import("@/server/share");
  const cab = () => { const v = openShare<never>(token, "rig", "10.9.9.9"); return cabState(v.workspaceId, v.workspaceName, v.row); };
  expect(cab().jobs).toHaveLength(0);
  await p.ok("POST", `/api/plan/${made.id}`, {});
  const plan = (await board(p)).plan!;
  expect(cab().jobs.map((j) => j.id).sort()).toEqual(plan.visits.filter((v) => v.rigId === f.rigs[0]).map((v) => v.jobId).sort());
  expect((await p.post(`/api/plan/${made.id}`, {})).status).toBe(409);
});

test("a new forecast shows what moves and why, and a kept job stays", async () => {
  const { p, plan } = await ready();
  await p.ok("POST", "/api/forecast");
  setClock(p, time(8));
  const next = await p.ok("POST", "/api/plan");
  for (const c of next.changes) expect(c.text).toBeTruthy();
  const keep = plan.visits.at(-1)!;
  await sendNew(p, [keep.jobId]);
  const s = await board(p), now = s.plan!.visits.find((v) => v.jobId === keep.jobId)!;
  expect([now.rigId, now.start]).toEqual([keep.rigId, keep.start]);
  expect(s.jobs.find((j) => j.id === keep.jobId)!.pinned!.by).toMatch(/^person/);
});

test("the cab can't start outside the limits, unchecked, or with a dirty tank", async () => {
  const { p, f, plan } = await ready();
  setClock(p, time(9));
  const calm = plan.visits.find((v) => f.jobs.slice(0, 2).includes(v.jobId))!, cab = new Browser(), url = `/api/shared/${await cabToken(p, calm.rigId)}`;
  const no = async (over: object) => { const r = await cab.post(url, start(calm.jobId, over)); return [r.status, (await r.json()).error]; };
  expect(await no({ reading: { ...good, wind: 12 } })).toEqual([409, expect.stringMatching(/12 mph/)]);
  expect(await no({ reading: { ...good, wind: 1 } })).toEqual([409, expect.stringMatching(/Don't start/)]);
  expect(await no({ reading: { ...good, inversionSeen: true } })).toEqual([409, expect.stringMatching(/inversion/i)]);
  expect(await no({ checked: [] })).toEqual([400, expect.stringMatching(/Boom is 24/)]);
  expect(await no({ license: "" })).toEqual([400, expect.stringMatching(/license/)]);
  await p.ok("POST", `/api/rigs/${calm.rigId}/clean`, { tank: [f.calm], cleaned: false });
  const bean = plan.visits.find((v) => v.rigId === calm.rigId && f.jobs.slice(2).includes(v.jobId));
  if (bean) expect((await (await cab.post(url, start(bean.jobId))).json()).error).toMatch(/Clean the tank first/);
  const other = plan.visits.find((v) => v.rigId !== calm.rigId);
  if (other) expect((await cab.post(url, start(other.jobId))).status).toBe(404);
  expect(db().prepare("select count(*) n from record").get()).toEqual({ n: 0 });
  expect(db().prepare("select count(*) n from audit where action = 'start.stopped' and workspace_id = ?").get(p.ws)).toEqual({ n: 3 });
});

test("spraying, a bad refill reading, stopping short, and the record in PDF and CSV", async () => {
  const { p, f, plan } = await ready();
  setClock(p, time(9));
  const v = plan.visits.find((v) => f.jobs.slice(0, 2).includes(v.jobId))!, cab = new Browser(), url = `/api/shared/${await cabToken(p, v.rigId)}`;
  const { cab: seen } = await cab.ok("POST", url, start(v.jobId));
  expect(seen.spraying.field).toMatch(/North|South/);
  expect((await cab.post(url, start(v.jobId))).status).toBe(409);
  expect((await cab.ok("POST", url, { type: "reading", reading: { ...good, wind: 13 } })).warn.join()).toMatch(/13 mph/);
  expect((await cab.post(url, { type: "finish", acres: 30 })).status).toBe(400);
  expect((await cab.post(url, { type: "finish", acres: 500 })).status).toBe(400);
  await cab.ok("POST", url, { type: "finish", acres: 30, why: "Wind over 10" });
  const job = (await p.ok("GET", "/api/jobs")).jobs.find((j: { id: string }) => j.id === v.jobId);
  expect([job.state, job.acres, job.acres_done]).toEqual(["open", 50, 30]);
  const { id } = db().prepare("select id from record where workspace_id = ?").get(p.ws) as { id: string };
  await p.ok("POST", `/api/records/${id}`, { text: "License should read L-2" });
  const file = await p.get(`/api/records/${id}`);
  expect((await PDFDocument.load(await file.arrayBuffer())).getPageCount()).toBeGreaterThan(0);
  const table = await (await p.get("/api/records")).text();
  expect(table).toMatch(/Pat Test,L-1,Rig \d,T-\d/);
  expect(table).toContain("License should read L-2");
  expect((await p.get("/api/plan/file")).status).toBe(200);
  expect(await (await p.get("/api/plan/file?type=csv")).text()).toContain("rig,day,start");
});

test("done today starts at the branch's midnight, and a night shift keeps its evening work", async () => {
  const p = await signUp(), f = await farm(p), rig = f.rigs[0];
  const { cabState } = await import("@/product/cab");
  const row = () => db().prepare("select * from rig where id = ?").get(rig) as Parameters<typeof cabState>[2];
  const add = (field: string, started: number, ended: number) => db().prepare("insert into record (id, workspace_id, job_id, rig_id, started, ended, acres, operator, license, readings, details) values (?, ?, null, ?, ?, ?, 10, 'Pat Test', 'L-1', '[]', ?)").run(`${field}-${p.ws}`, p.ws, rig, started, ended, JSON.stringify({ field, timeZone: "America/Chicago", products: [] }));
  const cab = (t: number) => { setClock(p, t); return cabState(p.ws, "Test", row()).done.map((d) => [d.field, d.today]); };
  const office = async (t: number) => { setClock(p, t); return (await board(p)).today.map((x) => x.field); };
  const next = nextDay("2026-06-10");
  add("Morning", time(8), time(9)); add("Evening", time(20), time(21)); add("Across", time(23), time(0, 40, next));
  // one in the morning: the evening's work is there, under its own name, and the morning's lies behind a long break
  expect(cab(time(1, 0, next))).toEqual([["Evening", false], ["Across", true]]);
  expect(await office(time(1, 0, next))).toEqual(["Across"]);
  // seven in the morning, after a night's rest: only what ended today
  expect(cab(time(7, 0, next))).toEqual([["Across", true]]);
  expect(cab(time(7, 0, nextDay(next)))).toEqual([]);
  expect(await office(time(7, 0, nextDay(next)))).toEqual([]);
});

test("a record says what its label asks for that it does not hold", async () => {
  const { gapsOf, gapTitle } = await import("@/product/gaps");
  const [known, other] = gapsOf({ products: [{ name: "Engenia", regNo: "7969-507", labelDate: "2026-02-06" }, { name: "Calm mix", regNo: "1-1", labelDate: "" }] });
  expect(known.missing.map((x) => parseInt(x))).toEqual([5, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 24]);
  expect(gapTitle(known)).toBe("The Engenia label asks for 24 records. 13 of them are not here, or only in part");
  expect([other.missing, gapTitle(other)]).toEqual([[], "We have not read what the Calm mix label asks you to keep. Check it yourself"]);
  const b = new Browser();
  await b.post("/api/sample");
  const rows = await (await b.get("/api/records")).text();
  expect(rows).toContain("13. Receipts for the product");
  expect(rows).toContain("We have not read what the");
});

test("the state tick: general for everyone, with Iowa's date only in the sample", async () => {
  const p = await signUp();
  const { product } = await p.ok("POST", "/api/products", { from: "7969-507" });
  expect(JSON.parse(product.checks).at(-1)).toBe("State rules checked in the last 7 days.");
  expect(product.checks).not.toMatch(/Iowa|June 12/);
  const b = new Browser();
  await b.post("/api/sample");
  const mine = ((await (await b.get("/api/products")).json()).products as { reg_no: string; checks: string }[]).find((x) => x.reg_no === "7969-507")!;
  expect(JSON.parse(mine.checks)).toHaveLength(JSON.parse(product.checks).length);
  expect(JSON.parse(mine.checks).at(-1)).toBe("State rules checked in the last 7 days. In Iowa in 2026 and 2027: not after June 12 or V4, whichever is first. (DTN, March 5, 2026)");
});

test("a clean-out from the cab is recorded and a held job waits", async () => {
  const { p, f, plan } = await ready();
  const cab = new Browser(), v = plan.visits[0], url = `/api/shared/${await cabToken(p, v.rigId)}`;
  await cab.ok("POST", url, { type: "clean", by: "Pat Test", method: "Triple rinse" });
  expect(db().prepare("select done_by, method from cleanout where workspace_id = ?").get(p.ws)).toEqual({ done_by: "Pat Test", method: "Triple rinse" });
  await cab.ok("POST", url, { type: "hold", jobId: v.jobId, why: "Field too wet", minutes: 120 });
  await sendNew(p);
  expect((await board(p)).plan!.visits.find((x) => x.jobId === v.jobId)!.start).toBeGreaterThanOrEqual(time(9) - 1000);
  void f;
});

test("import adds jobs and new fields together, or nothing at all", async () => {
  const p = await signUp(), f = await farm(p);
  const field = { name: "New one", grower: "G", lat: 42.2, lon: -93.4, acres: 60, crop: "Corn" };
  const out = await p.ok("POST", "/api/jobs/import", { rows: [{ field, products: [f.easy], acres: 60 }, { field, products: [f.calm], acres: 60 }, { field_id: f.fields[0], products: [f.easy], acres: 10 }] });
  expect(out).toEqual({ jobs: 3, fields: 1 });
  const before = (await p.ok("GET", "/api/jobs")).jobs.length;
  expect((await p.post("/api/jobs/import", { rows: [{ field, products: [f.easy], acres: 60 }, { field, products: ["someone-elses"], acres: 60 }] })).status).toBe(400);
  expect((await p.ok("GET", "/api/jobs")).jobs).toHaveLength(before);
  const other = await signUp();
  expect((await other.post("/api/jobs", { field_id: f.fields[0], products: [f.easy], acres: 5 })).status).toBe(404);
});

test("things in use can't be deleted from under a job", async () => {
  const { p, f } = await ready();
  expect((await p.call("DELETE", `/api/products/${f.calm}`)).status).toBe(409);
  expect((await p.call("DELETE", `/api/fields/${f.fields[0]}`)).status).toBe(409);
  await p.ok("PATCH", `/api/jobs/${f.jobs[0]}`, { pinned: { rigId: f.rigs[0], start: time(10) } });
  await p.ok("DELETE", `/api/rigs/${f.rigs[0]}`);
  await sendNew(p);
  expect((await board(p)).plan!.visits.every((v) => v.rigId === f.rigs[1])).toBe(true);
});

test("a member can plan; the label starter fills in its limits once", async () => {
  const { p } = await ready(), m = await join(p);
  await sendNew(m);
  const { product } = await m.ok("POST", "/api/products", { from: "7969-507" });
  expect(JSON.parse(product.limits).windMax.source.quote).toMatch(/10 mph/i);
  expect((await m.post("/api/products", { from: "7969-507" })).status).toBe(409);
});

test("the weather service: one call a grid cell, our own name, kept for an hour", async () => {
  const p = await signUp(), calls = service();
  await farm(p, { source: "nws" });
  const s = await board(p);
  expect(calls.filter((c) => c.url.includes("/gridpoints/"))).toHaveLength(1);
  expect(calls[0].agent).toBe("Boomboard/1.0");
  expect(calls[0].url).not.toContain("person");
  const h = Object.values(s.forecasts)[0].hours[0];
  expect([h.temp, Math.round(h.wind), h.rain]).toEqual([68, 6, 5]);
  const n = calls.length;
  await board(p); await p.ok("POST", "/api/plan");
  expect(calls).toHaveLength(n);
});

test("when the service is down it says so, waits, and never plans on old weather", async () => {
  const p = await signUp();
  service(); await farm(p, { source: "nws" }); await board(p);
  const calls = service({ status: 503 });
  setClock(p, time(8, 30));
  let s = await board(p);
  expect(s.weather).toMatchObject({ stale: false, error: expect.stringContaining("503") });
  const n = calls.length;
  await board(p);
  expect(calls).toHaveLength(n); // backing off
  setClock(p, time(10, 30));
  s = await board(p);
  expect(s.weather.stale).toBe(true);
  expect(s.forecasts).toEqual({});
  const res = await p.post("/api/plan");
  expect([res.status, (await res.json()).error]).toEqual([503, expect.stringContaining("no current forecast")]);
});

test("hours without wind are left out, never guessed", async () => {
  expect(hoursIn("2026-06-10T03:00:00+00:00/P1DT3H")).toHaveLength(27);
  const p = await signUp();
  service({ hole: true }); await farm(p, { source: "nws" });
  expect((await board(p)).weather).toMatchObject({ stale: true, error: expect.stringContaining("no usable hours") });
});

test("when the wind rises over a sent plan, the branch is told once", async () => {
  const p = await signUp();
  service({ wind: 6 }); const f = await farm(p, { source: "nws" }); await sendNew(p);
  db().prepare("update branch set alert_email = '' where workspace_id <> ?").run(p.ws); // only this test's branch
  expect(await watchOnce()).toBe(0);
  service({ wind: 13 });
  setClock(p, time(8, 5));
  const plan = (await board(p)).plan!;
  const waiting = plan.visits.filter((v) => f.jobs.slice(0, 2).includes(v.jobId) && v.start > time(8, 5));
  const told = await watchOnce();
  expect(told).toBe(waiting.length ? 1 : 0);
  if (told) expect(lastMail("desk@example.com")!.body).toMatch(/13 mph/);
  expect(await watchOnce()).toBe(0);
});

test("the sample opens with finished and canceled work, and the records and history it left", async () => {
  const b = new Browser();
  expect((await b.post("/api/sample")).status).toBe(200);
  const s = await (await b.get("/api/plan")).json() as BoardState, id = (db().prepare("select workspace_id w from branch order by created_at desc, rowid desc limit 1").get() as { w: string }).w;
  const n = (sql: string) => (db().prepare(sql).get(id) as { n: number }).n;
  expect(s.plan!.visits.length).toBeGreaterThan(10);
  expect(n("select count(*) n from job where workspace_id = ? and state = 'done'")).toBe(5);
  expect(n("select count(*) n from job where workspace_id = ? and state = 'cancelled'")).toBe(2);
  expect(n("select count(*) n from record where workspace_id = ? and ended is not null")).toBe(6);
  expect(n("select count(*) n from cleanout where workspace_id = ?")).toBe(2);
  const log = db().prepare("select at, action from audit where workspace_id = ? order by id").all(id) as { at: string; action: string }[];
  expect(log.length).toBeGreaterThan(20);
  expect(log.map((x) => x.at)).toEqual(log.map((x) => x.at).sort());
  expect(n("select count(*) n from audit where workspace_id = ? and action = 'tank.flushed' and after like '%full clean-out still to do%'")).toBe(1);
  // every start was inside its limits, and only the later readings meant to be over are marked
  const starts = (db().prepare("select readings from record where workspace_id = ?").all(id) as { readings: string }[]).map((r) => JSON.parse(r.readings) as { out: string[] }[]);
  expect(starts.every((r) => r[0].out.length === 0)).toBe(true);
  expect(starts.flat().filter((r) => r.out.length)).toHaveLength(1);
  const pdfs = await b.get(`/api/records/${(db().prepare("select id from record where workspace_id = ? limit 1").get(id) as { id: string }).id}`);
  expect((await pdfs.text()).slice(0, 5)).toBe("%PDF-");
});
