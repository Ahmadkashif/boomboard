import { z } from "zod";
import type { Field, Forecast, Job, Limits, Neighbor, Plan, Product, Reason, Rig, Settings } from "../engine/types.ts";
import type { Change } from "../engine/changes.ts";
import { defaults } from "../engine/types.ts";

/** Rows as the database holds them. JSON columns are text. */
export type BranchRow = { id: string; workspace_id: string; place: string; lat: number; lon: number; time_zone: string; road_mph: number; load_minutes: number; clean_minutes: number; rain_chance: number; downwind_angle: number; forecast_source: string; clock_shift: number; sample_step: number; alert_email: string; alerted: string };
export type ProductRow = { id: string; name: string; reg_no: string; label_date: string; label_link: string; file_id: string | null; limits: string; hurts: string; checks: string; finished_at: string | null };
export type FieldRow = { id: string; name: string; grower: string; lat: number; lon: number; acres: number; crop: string; neighbors: string; boundary: string | null; grid: string | null };
export type RigRow = { id: string; name: string; operator: string; phone: string; acres_per_hour: number; day_start: number; day_end: number; lat: number | null; lon: number | null; at_time: number | null; tank: string; cleaned: number; off: number };
export type JobRow = { id: string; number: string; field_id: string; products: string; acres: number; acres_done: number; rate: string; note: string; ready: number | null; due: number | null; priority: number; state: "open" | "started" | "done" | "cancelled"; pinned: string | null; rigs: string; held_until: number | null; held_why: string; updated_at: string };
export type PlanRow = { id: string; state: "draft" | "sent" | "old"; made: number; made_by: string; days: string; visits: string; left_out: string; changes: string; issued: number | null; created_at: string };
export type ForecastRow = { id: string; cell: string; source: string; issued: number; fetched: number; hours: string };
export type Reading = { at: number; temp: number; wind: number; from: number; inversionSeen: boolean; out: string[] };
export type RecordRow = { id: string; job_id: string | null; rig_id: string | null; started: number; ended: number | null; acres: number | null; operator: string; license: string; readings: string; checked: string; forecast: string | null; details: string; stopped_why: string; nozzle: string; corrections: string };
export type Details = { rig: string; job: string; field: string; grower: string; lat: number; lon: number; crop: string; acres: number; rate: string; products: { name: string; regNo: string; labelDate: string; bufferFt?: number }[]; timeZone: string; downwind: string };

/** What the board page and the cab page work with. Safe to send to a member of the workspace. */
export type ProductView = Product & { labelLink: string; fileId: string | null; checks: string[] };
export type FieldView = Field & { boundary: [number, number][] | null; cell: string };
export type RigView = Rig & { operator: string; phone: string; tankNames: string[] };
export type JobView = Omit<Job, "state"> & { state: JobRow["state"]; number: string; rate: string; note: string; acresDone: number; heldUntil?: number; heldWhy: string };
export type Weather = { source: string; issued: number | null; fetched: number | null; error: string; stale: boolean };
export type SentPlan = Plan & { id: string; by: string; issued: number | null };
export type BoardState = {
  now: number; days: string[]; place: string; sample: boolean; sampleStep: number; settings: Settings; base: { lat: number; lon: number };
  products: ProductView[]; fields: FieldView[]; rigs: RigView[]; jobs: JobView[];
  forecasts: Record<string, Forecast>; weather: Weather;
  plan: SentPlan | null; draft: (SentPlan & { changes: Change[] }) | null;
  today: { jobId: string | null; rigId: string | null; started: number; ended: number | null; acres: number | null; field: string }[];
  /** The last wind anyone measured at a field, if it is under 45 minutes old. */
  reading: (Omit<Reading, "out"> & { place: string }) | null;
};

export const parse = <T,>(text: string | null | undefined, otherwise: T): T => { try { return text ? (JSON.parse(text) as T) : otherwise; } catch { return otherwise; } };

export const settingsOf = (b: BranchRow): Settings => ({ ...defaults, timeZone: b.time_zone, roadMph: b.road_mph, loadMinutes: b.load_minutes, cleanMinutes: b.clean_minutes, rainChance: b.rain_chance, downwindAngle: b.downwind_angle });
export const productOf = (p: ProductRow): ProductView => ({ id: p.id, name: p.name, regNo: p.reg_no, labelDate: p.label_date, labelLink: p.label_link, fileId: p.file_id, limits: parse<Limits>(p.limits, {}), hurts: parse(p.hurts, []), checks: parse(p.checks, []) });
export const fieldOf = (f: FieldRow): FieldView => ({ id: f.id, name: f.name, grower: f.grower, lat: f.lat, lon: f.lon, acres: f.acres, crop: f.crop, neighbors: parse<Neighbor[]>(f.neighbors, []), boundary: parse(f.boundary, null), cell: f.grid ?? "" });
export const jobOf = (j: JobRow): JobView => ({ id: j.id, number: j.number, fieldId: j.field_id, productIds: parse(j.products, []), acres: j.acres, acresDone: j.acres_done, rate: j.rate, note: j.note, ready: j.ready ?? undefined, due: j.due ?? undefined, priority: j.priority as 1 | 2 | 3, state: j.state, pinned: parse<Job["pinned"]>(j.pinned, undefined), rigIds: parse(j.rigs, []), heldUntil: j.held_until ?? undefined, heldWhy: j.held_why });

// What we accept from forms. Messages are shown as they are.
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} letters`);
const need = (what: string, max = 120) => text(max).min(1, what);
const number = (what: string, min: number, max: number) => z.coerce.number({ error: what }).min(min, `${what}: ${min} or more`).max(max, `${what}: ${max} or less`);
export const lat = number("Latitude", 17, 72), lon = number("Longitude", -180, -64);
const minutes = z.coerce.number().int().min(0).max(1440);

export const BranchIn = z.object({
  place: text(120).default(""), lat, lon, time_zone: need("Choose a time zone").refine((z) => { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return true; } catch { return false; } }, "That time zone is not known"),
  road_mph: number("Road speed", 5, 60).default(30), load_minutes: number("Loading time", 0, 240).default(20), clean_minutes: number("Clean-out time", 0, 480).default(45),
  rain_chance: number("Chance of rain", 5, 100).default(50), downwind_angle: number("Downwind angle", 10, 90).default(45),
  alert_email: z.union([z.literal(""), z.email("That email address does not look right")]).default(""),
});

const rule = <T extends z.ZodType>(value: T) => z.object({ value, source: z.object({ quote: text(600), place: text(200) }) }).optional();
const mph = z.number().min(0).max(40), degrees = z.number().min(20).max(130);
export const LimitsIn = z.object({
  windMin: rule(mph), windMax: rule(mph), tempMax: rule(degrees), dayHighMax: rule(degrees), dayHighCaution: rule(degrees), noInversion: rule(z.literal(true)),
  afterSunrise: rule(z.number().min(0).max(600)), beforeSunset: rule(z.number().min(0).max(600)), dryHours: rule(z.number().min(0).max(72)), bufferFt: rule(z.number().min(0).max(5000)),
  noSensitiveDownwind: rule(z.literal(true)), cleanBefore: rule(z.literal(true)), cleanAfter: rule(z.literal(true)),
}).refine((l) => !l.windMin || !l.windMax || l.windMin.value <= l.windMax.value, "The lowest wind can't be higher than the highest wind");
export const ProductIn = z.object({
  name: need("Give the product a name"), reg_no: text(60).default(""), label_date: text(30).default(""), label_link: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "The link should start with https://" })]).default(""),
  file_id: z.string().max(64).nullable().default(null), limits: LimitsIn.default({}), hurts: z.array(need("Empty crop", 60)).max(60).default([]), checks: z.array(need("Empty line", 400)).max(30).default([]),
});
export const NeighborIn = z.object({ name: need("Name the neighbor", 80), bearing: z.number().min(0).max(360), kind: z.enum(["sensitive", "homes", "other"]) });
export const FieldIn = z.object({
  name: need("Give the field a name"), grower: text(120).default(""), lat, lon, acres: number("Acres", 0.1, 20000), crop: need("Say which crop", 60),
  neighbors: z.array(NeighborIn).max(16).default([]), boundary: z.array(z.tuple([z.number(), z.number()])).min(3).max(2000).nullable().default(null),
});
export const RigIn = z.object({
  name: need("Give the rig a name", 60), operator: text(100).default(""), phone: text(40).default(""), acres_per_hour: number("Acres an hour", 1, 400),
  day_start: minutes.default(360), day_end: minutes.default(1200), off: z.boolean().default(false),
}).refine((r) => r.day_end > r.day_start, "The day must end after it starts");
export const JobIn = z.object({
  number: text(40).default(""), field_id: need("Choose a field", 64), products: z.array(z.string().max(64)).min(1, "Choose at least one product").max(8), acres: number("Acres", 0.1, 20000),
  rate: text(120).default(""), note: text(600).default(""), ready: z.number().int().nullable().default(null), due: z.number().int().nullable().default(null), priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2), rigs: z.array(z.string().max(64)).max(50).default([]),
});
export const ImportIn = z.object({ rows: z.array(JobIn.omit({ field_id: true }).extend({ field_id: z.string().max(64).optional(), field: FieldIn.optional() }).refine((r) => r.field_id || r.field, "Choose a field")).min(1, "There is nothing to add").max(500) });

export const ReadingIn = z.object({ temp: number("Temperature", -20, 130), wind: number("Wind speed", 0, 60), from: number("Wind direction", 0, 360), inversionSeen: z.boolean() });
export const CabIn = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), jobId: z.string().max(64), operator: need("Enter your name", 100), license: need("Enter your applicator license number", 60), nozzle: text(120).default(""), checked: z.array(z.string().max(400)).max(60).default([]), reading: ReadingIn }),
  z.object({ type: z.literal("reading"), reading: ReadingIn }),
  z.object({ type: z.literal("finish"), acres: number("Acres sprayed", 0, 20000), why: text(300).default("") }),
  z.object({ type: z.literal("hold"), jobId: z.string().max(64), why: need("Say why", 200), minutes: number("Minutes", 15, 720) }),
  z.object({ type: z.literal("clean"), by: need("Enter your name", 100), method: need("Say how it was cleaned", 600) }),
]);
export type { Change, Reason };
