import type { Field } from "./types.ts";
import { at } from "./clock.ts";
import { sampleBase, sampleTimeZone as tz } from "./samplework.ts";

/** The day before in the sample: what was sprayed, what was stopped, what was called off. All made up. */
export type Pass = { rig: 0 | 1 | 2; from: string; to: string; acres: number; stopped?: string; correction?: string; readings: { at: string; wind: number; temp: number; from: number }[] };
export type Past = { number: string; field: Omit<Field, "id">; product: "p-dicamba" | "p-corn" | "p-insecticide"; passes: Pass[]; cancelled?: string };
const field = (name: string, grower: string, dLat: number, dLon: number, acres: number, crop: string): Past["field"] => ({ name, grower: `Sample Grower ${grower}`, lat: sampleBase.lat + dLat, lon: sampleBase.lon + dLon, acres, crop, neighbors: [] });
export const samplePast: Past[] = [
  { number: "S-091", field: field("School section", "B", 0.112, -0.012, 98, "DT soybeans"), product: "p-dicamba", passes: [{ rig: 1, from: "08:05", to: "09:40", acres: 98, readings: [{ at: "08:05", wind: 5, temp: 66, from: 180 }, { at: "08:55", wind: 5.5, temp: 68, from: 185 }] }] },
  { number: "S-092", field: field("Old orchard 60", "A", 0.071, 0.034, 58, "DT soybeans"), product: "p-dicamba", passes: [{ rig: 1, from: "10:35", to: "11:30", acres: 58, readings: [{ at: "10:35", wind: 7, temp: 74, from: 195 }] }] },
  { number: "S-093", field: field("Depot field", "D", -0.071, -0.024, 110, "Corn"), product: "p-corn", passes: [{ rig: 2, from: "07:50", to: "09:35", acres: 110, correction: "Nozzle size was typed wrong. It was the 05, not the 04.", readings: [{ at: "07:50", wind: 5, temp: 65, from: 175 }] }] },
  { number: "S-094", field: field("Railroad strip", "F", -0.022, -0.118, 84, "Corn"), product: "p-corn", passes: [{ rig: 2, from: "10:20", to: "11:40", acres: 84, readings: [{ at: "10:20", wind: 8, temp: 73, from: 190 }, { at: "11:10", wind: 11, temp: 76, from: 200 }] }] },
  { number: "S-095", field: field("Windmill quarter", "E", 0.044, -0.082, 92, "Soybeans"), product: "p-insecticide", passes: [
    { rig: 0, from: "10:30", to: "11:15", acres: 57, stopped: "Wind came up", readings: [{ at: "10:30", wind: 8, temp: 74, from: 195 }, { at: "11:12", wind: 12, temp: 76, from: 205 }] },
    { rig: 0, from: "19:05", to: "19:35", acres: 35, readings: [{ at: "19:05", wind: 7, temp: 76, from: 185 }] }] },
  { number: "S-096", field: field("Pond 30", "H", -0.052, 0.094, 31, "Soybeans"), product: "p-insecticide", passes: [], cancelled: "The grower sprayed it himself" },
  { number: "S-097", field: field("Lane field", "G", 0.066, 0.081, 74, "Corn"), product: "p-corn", passes: [], cancelled: "The grower wants to wait a week" },
];
export const sampleCleanouts: { rig: 0 | 2; at: string; product: Past["product"] }[] = [{ rig: 2, at: "12:20", product: "p-corn" }, { rig: 0, at: "20:05", product: "p-insecticide" }];
export const onDay = (day: string, hhmm: string) => at(day, +hhmm.slice(0, 2) * 60 + +hhmm.slice(3), tz);
