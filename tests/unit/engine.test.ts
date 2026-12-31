import { describe, expect, it } from "vitest";
import { check, checkReading, cleanNeeded, Weather } from "@/engine/check";
import { changes } from "@/engine/changes";
import { at, clock, dayOf } from "@/engine/clock";
import { Planner, plan, type Input } from "@/engine/plan";
import { sunHeight, sunTimes } from "@/engine/sun";
import { defaults, type Field, type Forecast, type Hour, type Job, type Product, type Rig } from "@/engine/types";

const day = "2026-06-10", tz = defaults.timeZone, source = { quote: "words", place: "page 1" };
const rule = <T,>(value: T) => ({ value, source });
const T = (h: number, d = day) => at(d, h * 60, tz);
const forecast = (change: (h: Hour, local: number) => Partial<Hour> = () => ({}), days = 3): Forecast => ({
  issued: T(0), fetched: T(0), source: "test",
  hours: Array.from({ length: days * 24 }, (_, i) => { const h: Hour = { t: T(0) + i * 3600000, temp: 75, wind: 6, from: 270, sky: 20, rain: 0 }; return { ...h, ...change(h, i) }; }),
});
const dicamba: Product = { id: "d", name: "Dicamba", hurts: ["Soybeans"], limits: { windMin: rule(3), windMax: rule(10), dayHighMax: rule(95), dayHighCaution: rule(85), noInversion: rule(true as const), afterSunrise: rule(60), beforeSunset: rule(120), dryHours: rule(4), bufferFt: rule(240), noSensitiveDownwind: rule(true as const), cleanBefore: rule(true as const), cleanAfter: rule(true as const) } };
const plain: Product = { id: "g", name: "Plain", hurts: [], limits: { windMax: rule(15) } };
const field = (id: string, o: Partial<Field> = {}): Field => ({ id, name: `Field ${id}`, lat: 42.03, lon: -93.6, acres: 80, crop: "Corn", neighbors: [], ...o });
const job = (id: string, o: Partial<Job> = {}): Job => ({ id, fieldId: id, productIds: ["d"], acres: 80, priority: 2, state: "open", ...o });
const rig = (id: string, o: Partial<Rig> = {}): Rig => ({ id, name: `Rig ${id}`, lat: 42.02, lon: -93.62, acresPerHour: 80, tank: { productIds: [], cleaned: true }, free: 0, dayStart: 360, dayEnd: 1200, ...o });
const at1 = (f: Forecast, h: number, p = dicamba, x = field("a")) => check([p], x, T(h), new Weather(f, tz), defaults);
const rules = (v: { reasons: { rule: string }[] }) => v.reasons.map((r) => r.rule);

describe("sun and clock", () => {
  it("matches the published sunrise and sunset for Ames, 10 June 2026, within three minutes", () => {
    const s = sunTimes(T(12), 42.03, -93.6)!;
    expect(Math.abs(s.rise - T(5 + 39 / 60))).toBeLessThan(4 * 60000);
    expect(Math.abs(s.set - T(20 + 48 / 60))).toBeLessThan(4 * 60000);
    expect(sunHeight(s.rise, 42.03, -93.6)).toBeCloseTo(-0.83, 1);
  });
  it("uses the sun of the local day, just after midnight and late at night", () => {
    expect(at1(forecast(), 0.5).reasons.find((r) => r.rule === "afterSunrise")!.text).toMatch(/not before 6:3\d am|not before 6:4\d am/);
    expect(at1(forecast(), 23).reasons.find((r) => r.rule === "beforeSunset")!.text).toMatch(/not after 6:4\d pm/);
  });
  it("handles the day the clocks change", () => {
    expect(at("2026-03-08", 12 * 60, tz) - at("2026-03-08", 0, tz)).toBe(11 * 3600000);
    expect(dayOf(at("2026-11-01", 5, tz), tz)).toBe("2026-11-01");
    expect(clock(T(13.5), tz)).toBe("1:30 pm");
  });
});

describe("label limits", () => {
  it("treats the limit itself as allowed and anything over it as not", () => {
    expect(at1(forecast(() => ({ wind: 10 })), 12).state).toBe("tight");
    expect(rules(at1(forecast(() => ({ wind: 10.1 })), 12))).toEqual(["windMax"]);
    expect(at1(forecast(() => ({ wind: 3 })), 12).state).toBe("tight");
    expect(rules(at1(forecast(() => ({ wind: 2.9 })), 12))).toContain("windMin");
  });
  it("blocks today when tomorrow is too hot, and names tomorrow", () => {
    const v = at1(forecast((_, i) => ({ temp: i >= 24 && i < 48 ? 95 : 75 })), 12);
    expect(rules(v)).toEqual(["dayHighMax"]);
    expect(v.reasons[0].text).toContain("the next day");
  });
  it("flags the warm band without blocking", () => expect(at1(forecast(() => ({ temp: 86 })), 12)).toMatchObject({ state: "tight", reasons: [{ rule: "dayHighCaution" }] }));
  it("keeps to the sun hours", () => {
    expect(rules(at1(forecast(), 6.5))).toContain("afterSunrise");
    expect(at1(forecast(), 9).state).toBe("ok");
    expect(rules(at1(forecast(), 19))).toContain("beforeSunset");
  });
  it("looks ahead for rain, but only as far as the label asks", () => {
    const f = forecast((_, i) => ({ rain: i === 15 ? 70 : 0 }));
    expect(rules(at1(f, 12))).toEqual(["dryHours"]);
    expect(at1(f, 10).state).toBe("ok");
    expect(at1(f, 16).state).toBe("ok");
  });
  it("blocks a sensitive crop downwind, across north too", () => {
    const x = field("a", { neighbors: [{ name: "the vineyard", bearing: 10, kind: "sensitive" }] });
    expect(rules(at1(forecast(() => ({ from: 180 })), 12, dicamba, x))).toEqual(["noSensitiveDownwind"]);
    expect(rules(at1(forecast(() => ({ from: 145 })), 12, dicamba, x))).toEqual(["noSensitiveDownwind"]);
    expect(at1(forecast(() => ({ from: 0 })), 12, dicamba, x).state).toBe("ok");
  });
  it("never allows an hour it has no forecast for", () => expect(at1(forecast(undefined, 1), 30).state).toBe("no"));
  it("uses every product in the tank", () => expect(rules(check([plain, dicamba], field("a"), T(12), new Weather(forecast(() => ({ wind: 12 })), tz), defaults))).toEqual(["windMax"]));
  it("shows the label wording", () => expect(at1(forecast(() => ({ wind: 20 })), 12).reasons[0].source).toEqual(source));
  it("stops a start on measured readings", () => {
    const ok = { t: T(12), temp: 80, wind: 6, from: 270, inversionSeen: false };
    expect(checkReading([dicamba], field("a"), ok, defaults)).toEqual([]);
    expect(rules({ reasons: checkReading([dicamba], field("a"), { ...ok, wind: 11, inversionSeen: true }, defaults) })).toEqual(["windMax", "noInversion"]);
  });
});

describe("clean-outs", () => {
  it("asks when traces can hurt the next crop, even with the same product", () => {
    expect(cleanNeeded([dicamba], false, [plain], "soybeans ")).toContain("can hurt");
    expect(cleanNeeded([dicamba], false, [dicamba], "Soybeans")).toContain("can hurt");
  });
  it("does not ask after a recorded clean-out, or for the same mix on a safe crop", () => {
    expect(cleanNeeded([dicamba], true, [plain], "Soybeans")).toBeNull();
    expect(cleanNeeded([dicamba], false, [dicamba], "Corn")).toBeNull();
    expect(cleanNeeded([plain], false, [dicamba], "Corn")).toContain("clean tank first");
  });
});

const input = (o: Partial<Input> = {}): Input => {
  const fields = o.fields ?? ["a", "b", "c"].map((x, i) => field(x, { lat: 42.03 + i * 0.03 }));
  const f = forecast((_, i) => ({ wind: i % 24 >= 13 ? 14 : 6 }));
  return { now: T(5), days: [day], jobs: fields.map((x) => job(x.id)), fields, products: [dicamba, plain], rigs: [rig("1")], forecasts: Object.fromEntries(fields.map((x) => [x.id, f])), settings: defaults, ...o };
};

describe("plan", () => {
  it("fits the morning before the wind and says why the rest wait", () => {
    const p = plan(input({ jobs: ["a", "b", "c"].map((x) => job(x, { acres: 160 })) }));
    expect(p.visits.length).toBeGreaterThan(0);
    for (const v of p.visits) expect(v.end).toBeLessThanOrEqual(T(13));
    expect(p.visits.length + p.left.length).toBe(3);
    expect(p.left[0].reasons[0].text).toBeTruthy();
  });
  it("puts the wind-tolerant job in the windy afternoon", () => {
    const p = plan(input({ jobs: [job("a", { productIds: ["g"], acres: 240, priority: 1 }), job("b", { acres: 160 }), job("c", { acres: 160 })] }));
    expect(p.left).toEqual([]);
  });
  it("leaves a locked job alone and shows what it breaks", () => {
    const p = plan(input({ jobs: [job("a", { pinned: { rigId: "1", start: T(15), by: "Sam" } }), job("b")] }));
    const v = p.visits.find((x) => x.jobId === "a")!;
    expect(v.start).toBe(T(15));
    expect(rules({ reasons: v.broken })).toContain("windMax");
  });
  it("gives the same answer twice", () => expect(plan(input())).toEqual(plan(input())));
  it("does not shuffle when nothing changed", () => {
    const i = input({ rigs: [rig("1"), rig("2")] }), a = new Planner(i).run(), again = new Planner({ ...i, before: a });
    expect(changes(a, again.run(), again, { ...i, timeZone: tz })).toEqual([]);
  });
  it("says what moves when the wind comes early, and why", () => {
    const i = input(), old = plan(i);
    const early = forecast((_, h) => ({ wind: h % 24 >= 9 && h % 24 < 14 ? 14 : 6 }));
    const next = new Planner({ ...i, forecasts: { a: early, b: early, c: early }, before: old });
    const list = changes(old, next.run(), next, { ...i, timeZone: tz });
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((c) => c.reasons.some((r) => r.text.includes("over the 10 mph limit")))).toBe(true);
  });
  it("explains a day with no allowed hour", () => {
    const windy = forecast(() => ({ wind: 20 })), p = plan(input({ forecasts: { a: windy, b: windy, c: windy } }));
    expect(p.visits).toEqual([]);
    expect(rules(p.left[0])).toContain("windMax");
  });

  it("never breaks a rule in 60 random days", () => {
    let seed = 1; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const fields = Array.from({ length: 10 }, (_, i) => field("f" + i, { lat: 42 + r() * 0.3, lon: -93.6 + r() * 0.4, crop: r() < 0.5 ? "Corn" : "Soybeans", neighbors: r() < 0.4 ? [{ name: "beans", bearing: r() * 360, kind: "sensitive" }] : [] }));
      const f = forecast(() => ({ wind: r() * 13, from: r() * 360, rain: r() < 0.05 ? 80 : 0, temp: 70 + r() * 20, sky: r() * 100 }));
      const i = input({ fields, jobs: fields.map((x) => job(x.id, { acres: 20 + r() * 100, productIds: r() < 0.5 ? ["d"] : ["g"], ready: r() < 0.2 ? T(10) : undefined })), rigs: [rig("1"), rig("2", { tank: { productIds: ["d"], cleaned: false } })], forecasts: Object.fromEntries(fields.map((x) => [x.id, f])), effort: 40, days: [day, "2026-06-11"] });
      const p = plan(i), w = new Weather(f, tz);
      expect(new Set([...p.visits.map((v) => v.jobId), ...p.left.map((x) => x.jobId)]).size).toBe(10);
      for (const g of i.rigs) {
        let tank = g.tank.productIds, cleaned = g.tank.cleaned, free = i.now;
        for (const v of p.visits.filter((x) => x.rigId === g.id)) {
          const j = i.jobs.find((x) => x.id === v.jobId)!, x = fields.find((y) => y.id === j.fieldId)!, prods = i.products.filter((q) => j.productIds.includes(q.id));
          expect(v.steps[0].start).toBeGreaterThanOrEqual(free);
          for (let s = 1; s < v.steps.length; s++) expect(Math.abs(v.steps[s].start - v.steps[s - 1].end)).toBeLessThan(1);
          for (let t = v.start; t < v.end; t += 60000) expect(check(prods, x, t, w, defaults).state).not.toBe("no");
          expect(v.start).toBeGreaterThanOrEqual(j.ready ?? 0);
          const needs = cleanNeeded(i.products.filter((q) => tank.includes(q.id)), cleaned, prods, x.crop);
          expect(v.steps.some((s) => s.kind === "clean")).toBe(!!needs);
          tank = j.productIds; cleaned = false; free = v.end;
        }
      }
    }
  });
  it("plans 40 jobs on 8 rigs in under two seconds", () => {
    const fields = Array.from({ length: 40 }, (_, i) => field("f" + i, { lat: 42 + (i % 7) * 0.04, lon: -93.6 + (i % 6) * 0.05 }));
    const f = forecast((_, i) => ({ wind: i % 24 >= 15 ? 12 : 6 }));
    const i = input({ fields, jobs: fields.map((x, k) => job(x.id, { productIds: [k % 3 ? "g" : "d"] })), rigs: Array.from({ length: 8 }, (_, k) => rig(String(k))), forecasts: Object.fromEntries(fields.map((x) => [x.id, f])) });
    const t = process.cpuUsage(), p = plan(i), used = process.cpuUsage(t), ms = (used.user + used.system) / 1000; // our own work, not the wait for a busy machine
    console.log(Math.round(ms), "ms", p.visits.length, "placed");
    expect(ms).toBeLessThan(2000);
  });
});
