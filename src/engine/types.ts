/** Shapes used by the planner. Times are milliseconds since 1970. Wind direction is where it blows FROM, in degrees. */

/** Where a limit came from, so the board can always show it. */
export type Source = { quote: string; place: string };
export type Rule<T> = { value: T; source: Source };

/** Weather limits for one product, as a person entered them from the label. A missing rule means the label sets no such limit. */
export type Limits = {
  windMin?: Rule<number>; // mph
  windMax?: Rule<number>; // mph
  tempMax?: Rule<number>; // °F at the time of spraying; blocked at or above
  dayHighMax?: Rule<number>; // °F forecast high, that day or the next; blocked at or above
  dayHighCaution?: Rule<number>; // °F forecast high from which an extra rule applies; a person must check it
  noInversion?: Rule<true>;
  afterSunrise?: Rule<number>; // minutes after sunrise when spraying may start
  beforeSunset?: Rule<number>; // minutes before sunset when it must end
  dryHours?: Rule<number>; // hours without rain needed after spraying
  bufferFt?: Rule<number>; // downwind buffer
  noSensitiveDownwind?: Rule<true>;
  cleanBefore?: Rule<true>;
  cleanAfter?: Rule<true>;
};

export type Product = {
  id: string;
  name: string;
  regNo?: string;
  labelDate?: string;
  limits: Limits;
  /** Crops that traces of this product in the tank could hurt. */
  hurts: string[];
};

export type Neighbor = {
  name: string;
  /** Direction from the field to the neighbor, in degrees. */
  bearing: number;
  kind: "sensitive" | "homes" | "other";
};

export type Field = { id: string; name: string; grower?: string; lat: number; lon: number; acres: number; crop: string; neighbors: Neighbor[] };

export type Job = {
  id: string;
  fieldId: string;
  productIds: string[];
  acres: number;
  /** Not before, and wanted by. */
  ready?: number;
  due?: number;
  priority: 1 | 2 | 3; // 1 is most urgent
  /** A named person put it on this rig at this time. The planner leaves it there. */
  pinned?: { rigId: string; start: number; by: string };
  state: "open" | "started" | "done";
  /** Only these rigs may do it. Empty means any. */
  rigIds?: string[];
};

export type Rig = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  acresPerHour: number;
  /** What was last in the tank, and whether a clean-out was recorded since. */
  tank: { productIds: string[]; cleaned: boolean };
  /** When it can next move. */
  free: number;
  /** Working hours, minutes after local midnight. */
  dayStart: number;
  dayEnd: number;
  off?: boolean;
};

export type Settings = {
  timeZone: string;
  roadMph: number;
  loadMinutes: number;
  cleanMinutes: number;
  /** Forecast wind this close to a limit is shown as tight. */
  windMargin: number;
  /** Chance of rain that counts as rain, percent. */
  rainChance: number;
  /** Degrees either side of straight downwind that still count as downwind. */
  downwindAngle: number;
};

export const defaults: Settings = { timeZone: "America/Chicago", roadMph: 30, loadMinutes: 20, cleanMinutes: 45, windMargin: 2, rainChance: 50, downwindAngle: 45 };

/** One forecast hour. It holds from `t` until the next hour. */
export type Hour = { t: number; temp: number; wind: number; gust?: number; from: number; sky: number; rain: number };
export type Forecast = { hours: Hour[]; issued: number; fetched: number; source: string };

export type Reason = {
  rule: keyof Limits | "forecast" | "hours" | "gust";
  productId?: string;
  /** Plain words, with the numbers. */
  text: string;
  source?: Source;
};
export type Verdict = { state: "ok" | "tight" | "no"; reasons: Reason[] };

export type Step = { kind: "drive" | "clean" | "load" | "wait" | "spray"; start: number; end: number; jobId: string };
export type Visit = { jobId: string; rigId: string; arrive: number; start: number; end: number; steps: Step[]; miles: number; tight: Reason[]; pinned: boolean; broken: Reason[] };
export type Plan = { made: number; visits: Visit[]; left: { jobId: string; reasons: Reason[] }[] };
