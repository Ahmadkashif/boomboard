import { expect, test } from "vitest";
import { at } from "@/engine/clock";
import { match, parseTable, readDay, readFields, readJobs, shapeOf } from "@/engine/import";
import { sampleForecast } from "@/engine/sample";

test("reads tables from a spreadsheet paste, a CSV and a quoted cell", () => {
  expect(parseTable("a\tb\r\n1\t2\r\n")).toEqual([["a", "b"], ["1", "2"]]);
  expect(parseTable('a,b\n"x, ""y""",2\n\n')).toEqual([["a", "b"], ['x, "y"', "2"]]);
});

test("reads US and ISO dates, rolls over the year, and refuses days that don't exist", () => {
  expect(readDay("6/12", "2026-06-10")).toBe("2026-06-12");
  expect(readDay("1/3", "2026-12-31")).toBe("2027-01-03");
  expect(readDay("2/30/2026", "2026-01-01")).toBeNull();
  expect(readDay("soon", "2026-01-01")).toBeNull();
});

test("reads work orders and reports every doubt", () => {
  const { jobs, unknown } = readJobs("WO,Field Name,Tank Mix,Ac,Due Date,Priority,Truck\n7,North 160,Engenia + Oil,\"1,200 ac\",tomorrow,asap,3", "2026-06-10");
  expect(unknown).toEqual(["Truck"]);
  expect(jobs[0]).toMatchObject({ number: "7", field: "North 160", products: ["Engenia", "Oil"], acres: "1200", due: null, priority: 2 });
  expect(jobs[0].problems).toHaveLength(2);
  expect(readJobs("Field,Acres\nA,2", "2026-06-10").missing).toEqual(["product"]);
});

test("matches names however they were typed, but never guesses between two", () => {
  const all = [{ id: "1", name: "North 160" }, { id: "2", name: "North 80" }];
  expect(match("north-160", all)?.id).toBe("1");
  expect(match("North", all)).toBeNull();
});

test("measures a field outline and leaves out what it can't place", () => {
  const w = 804.672 / (111320 * Math.cos((42 * Math.PI) / 180)), h = 804.672 / 111132; // half a mile square is 160 acres
  const ring: [number, number][] = [[-93, 42], [-93 + w, 42], [-93 + w, 42 + h], [-93, 42 + h]];
  expect(shapeOf(ring).acres).toBeCloseTo(160, 0);
  const geo = (ring: number[][]) => JSON.stringify({ features: [{ properties: { Field_Name: "Home" }, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } }] });
  expect(readFields(geo(ring)).fields[0]).toMatchObject({ name: "Home", acres: expect.closeTo(160, 0) });
  const utm = readFields(geo([[450000, 4650000], [450800, 4650000], [450800, 4650800]]));
  expect(utm.fields).toEqual([]); expect(utm.problems[0]).toContain("WGS 84");
  expect(readFields("{oops").problems[0]).toContain("damaged");
});

test("the second sample forecast brings the wind earlier", () => {
  const day = "2026-06-10", tz = "America/Chicago", t = at(day, 9 * 60, tz);
  const wind = (step: number) => sampleForecast(day, tz, t, step).hours.find((h) => h.t === t)!.wind;
  expect(wind(1)).toBeGreaterThan(wind(0) + 1);
});
