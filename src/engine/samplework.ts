import type { Field, Job, Product, Rig } from "./types.ts";
import { at } from "./clock.ts";
import { labels, limitsOf } from "./labels.ts";

/** Made-up work near Ames, Iowa for the sample workspace and the home page. No real grower, field or person. */
const s = (quote: string) => ({ quote, place: "Sample limits, not a real label" });
export const sampleTimeZone = "America/Chicago", sampleBase = { lat: 42.02, lon: -93.55 };
export const sampleProducts: Product[] = [
  { id: "p-dicamba", name: "Engenia", regNo: labels[0].regNo, labelDate: labels[0].labelDate, limits: limitsOf(labels[0]), hurts: labels[0].hurts },
  { id: "p-corn", name: "Sample corn herbicide", limits: { windMax: { value: 15, source: s("Do not apply when wind is over 15 mph.") }, noInversion: { value: true, source: s("Do not apply during an inversion.") }, dryHours: { value: 2, source: s("Allow 2 hours to dry before rain.") } }, hurts: ["Soybeans"] },
  { id: "p-insecticide", name: "Sample insecticide", limits: { windMax: { value: 10, source: s("Do not apply when wind is over 10 mph.") }, tempMax: { value: 90, source: s("Do not apply at 90 °F or above.") }, dryHours: { value: 1, source: s("Allow 1 hour to dry before rain.") } }, hurts: [] },
];
const beans = (bearing: number, name = "soybeans next door") => ({ name, bearing, kind: "sensitive" as const });
type Row = [name: string, grower: string, dLat: number, dLon: number, acres: number, crop: string, product: string, neighbors: Field["neighbors"], priority?: 1 | 2 | 3];
const rows: Row[] = [
  ["Home 80", "Sample Grower A", 0.031, -0.02, 78, "DT soybeans", "p-dicamba", []],
  ["Creek bottom", "Sample Grower A", 0.052, 0.015, 64, "DT soybeans", "p-dicamba", [beans(75)]],
  ["North 160", "Sample Grower B", 0.094, -0.046, 152, "DT soybeans", "p-dicamba", [], 1],
  ["Church corner", "Sample Grower C", 0.012, 0.071, 41, "DT soybeans", "p-dicamba", [{ name: "houses on the county road", bearing: 20, kind: "homes" }]],
  ["Airport east", "Sample Grower C", -0.036, 0.048, 118, "Corn", "p-corn", []],
  ["Airport west", "Sample Grower C", -0.041, 0.012, 96, "Corn", "p-corn", []],
  ["Long quarter", "Sample Grower D", -0.078, -0.052, 149, "Corn", "p-corn", []],
  ["Silo field", "Sample Grower D", -0.061, -0.091, 72, "Corn", "p-corn", []],
  ["Grandpa's", "Sample Grower E", 0.022, -0.103, 88, "Soybeans", "p-insecticide", []],
  ["Triangle", "Sample Grower E", 0.058, -0.121, 37, "Soybeans", "p-insecticide", []],
  ["Mill road south", "Sample Grower F", -0.013, -0.142, 134, "DT soybeans", "p-dicamba", [], 1],
  ["Mill road north", "Sample Grower F", 0.009, -0.151, 80, "Corn", "p-corn", []],
  ["Big flat", "Sample Grower G", 0.101, 0.062, 156, "Corn", "p-corn", []],
  ["Tile field", "Sample Grower G", 0.082, 0.094, 69, "Soybeans", "p-insecticide", []],
  ["Bridge 40", "Sample Grower H", -0.082, 0.081, 38, "Soybeans", "p-insecticide", []],
  ["County line", "Sample Grower H", -0.101, 0.034, 121, "Corn", "p-corn", [], 3],
];
/** A square-ish outline of the right size, tilted a little so the map looks like land. */
function outline(lat: number, lon: number, acres: number, i: number): [number, number][] {
  const side = Math.sqrt(acres * 4046.8564), wide = side * (1 + ((i * 7) % 5) / 8), tall = (side * side) / wide, dy = tall / 2 / 111132, dx = wide / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  const cut = i % 3 === 0 ? 0.45 : 1;
  return [[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy * cut], [lon + dx * (cut === 1 ? 1 : 0.35), lat + dy], [lon - dx, lat + dy]];
}
export const sampleFields = rows.map(([name, grower, a, o, acres, crop, , neighbors], i) => { const lat = sampleBase.lat + a, lon = sampleBase.lon + o; return { id: `f${i}`, name, grower, lat, lon, acres, crop, neighbors, boundary: outline(lat, lon, acres, i) }; });
export const sampleJobs = (day: string): Job[] => rows.map(([, , , , acres, , product, , priority = 2], i) => ({ id: `j${i}`, fieldId: `f${i}`, productIds: [product], acres, priority, state: "open", due: i % 4 === 0 ? at(day, 20 * 60, sampleTimeZone) : undefined }));
export const sampleRigs: (Rig & { operator: string; phone: string })[] = [
  { name: "Rig 1", operator: "Sample operator Lee", acresPerHour: 80, tank: { productIds: [], cleaned: true } },
  { name: "Rig 2", operator: "Sample operator Kim", acresPerHour: 65, tank: { productIds: ["p-dicamba"], cleaned: false } },
  { name: "Rig 3", operator: "Sample operator Ray", acresPerHour: 65, tank: { productIds: ["p-corn"], cleaned: true } },
].map((r, i) => ({ id: `r${i + 1}`, ...sampleBase, free: 0, dayStart: 360, dayEnd: 1200, phone: `515-555-010${i}`, ...r }));
