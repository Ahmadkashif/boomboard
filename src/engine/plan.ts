import type { Field, Forecast, Job, Plan, Product, Reason, Rig, Settings, Step, Visit } from "./types.ts";
import { Weather, checkSpan, cleanNeeded } from "./check.ts";
import { at, nextDay } from "./clock.ts";
import { roadMiles } from "./place.ts";

const slot = 900000; // the plan moves in quarter hours
const minute = 60000;

export type Input = {
  now: number;
  /** Local days to plan, first to last, as YYYY-MM-DD. */
  days: string[];
  jobs: Job[]; fields: Field[]; products: Product[]; rigs: Rig[];
  forecasts: Record<string, Forecast>; // by field id
  settings: Settings;
  /** The plan people already have. Changes to it cost something, so small forecast changes do not shuffle the board. */
  before?: Plan;
  /** How many improving passes to try. */
  effort?: number;
};

type Prepared = { job: Job; field: Field; products: Product[]; state: Uint8Array; reasons: Map<number, Reason[]>; /** bad slots before each index */ bad: Int32Array; tight: Int32Array };

/** Where a rig stands between two jobs, and the points of its day so far. */
type At = { here: { lat: number; lon: number }; clock: number; tank: Product[]; cleaned: boolean; count: number; points: number };

/** Small repeatable random numbers, so the same input always gives the same plan. */
function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

export class Planner {
  readonly from: number;
  readonly slots: number;
  readonly prepared = new Map<string, Prepared>();
  private rigs: Rig[];
  private shifts = new Map<string, [number, number][]>();
  private products: Map<string, Product>;
  private was = new Map<string, Visit>();
  private input: Input;

  constructor(input: Input) {
    this.input = input;
    const s = input.settings;
    this.products = new Map(input.products.map((p) => [p.id, p]));
    this.from = Math.floor(at(input.days[0], 0, s.timeZone) / slot) * slot;
    this.slots = Math.ceil((at(nextDay(input.days.at(-1)!), 0, s.timeZone) - this.from) / slot);
    this.rigs = input.rigs.filter((r) => !r.off);
    for (const r of this.rigs) this.shifts.set(r.id, input.days.map((d) => [at(d, r.dayStart, s.timeZone), at(d, r.dayEnd, s.timeZone)]));
    for (const v of input.before?.visits ?? []) this.was.set(v.jobId, v);
    const fields = new Map(input.fields.map((f) => [f.id, f]));
    const weather = new Map<Forecast, Weather>();
    for (const job of input.jobs) {
      if (job.state === "done") continue;
      const field = fields.get(job.fieldId);
      if (!field) throw new Error(`Job ${job.id} has no field`);
      const products = job.productIds.map((id) => { const p = this.products.get(id); if (!p) throw new Error(`Job ${job.id} has an unknown product`); return p; });
      const forecast = input.forecasts[field.id];
      let w: Weather | undefined;
      if (forecast) { w = weather.get(forecast); if (!w) weather.set(forecast, (w = new Weather(forecast, s.timeZone))); }
      const state = new Uint8Array(this.slots), reasons = new Map<number, Reason[]>(), bad = new Int32Array(this.slots + 1), tight = new Int32Array(this.slots + 1);
      for (let i = 0; i < this.slots; i++) {
        const t = this.from + i * slot;
        const v = w ? checkSpan(products, field, t, t + slot, w, s) : { state: "no" as const, reasons: [{ rule: "forecast" as const, text: "There is no forecast for this field." }] };
        state[i] = v.state === "ok" ? 0 : v.state === "tight" ? 1 : 2;
        if (v.reasons.length) reasons.set(i, v.reasons);
        bad[i + 1] = bad[i] + (state[i] === 2 ? 1 : 0);
        tight[i + 1] = tight[i] + (state[i] === 1 ? 1 : 0);
      }
      this.prepared.set(job.id, { job, field, products, state, reasons, bad, tight });
    }
  }

  get jobs() { return this.input.jobs; }

  private roads = new Map<object, Map<object, number>>();
  /** Road miles, worked out once for each pair of places. */
  private road(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
    let from = this.roads.get(a);
    if (!from) this.roads.set(a, (from = new Map()));
    let d = from.get(b);
    if (d === undefined) from.set(b, (d = roadMiles(a, b)));
    return d;
  }

  private index(t: number) { return Math.floor((t - this.from) / slot); }

  /** Start of the first run of allowed slots long enough for the job, at or after `t`, inside the rig's working hours. */
  private window(p: Prepared, rig: Rig, t: number, length: number): number | null {
    for (const [open, close] of this.shifts.get(rig.id)!) {
      let start = Math.max(t, open, p.job.ready ?? 0);
      while (start + length <= close) {
        const a = this.index(start), b = this.index(start + length - 1);
        if (a < 0 || b >= this.slots) break;
        if (p.bad[b + 1] === p.bad[a]) return start;
        let k = b;
        while (p.state[k] !== 2) k--;
        start = this.from + (k + 1) * slot;
      }
    }
    return null;
  }

  private minutes(job: Job, rig: Rig) { return Math.max(5, (job.acres / rig.acresPerHour) * 60); }

  private begin(rig: Rig): At {
    return { here: rig, clock: Math.max(rig.free, this.input.now), tank: rig.tank.productIds.map((id) => this.products.get(id)).filter((x) => x !== undefined), cleaned: rig.tank.cleaned, count: 0, points: 0 };
  }

  /** The next job on a rig's day: when it leaves, starts and ends. Null when the job does not fit. */
  private next(rig: Rig, from: At, id: string) {
    const s = this.input.settings, p = this.prepared.get(id)!, pin = p.job.pinned;
    if (p.job.rigIds?.length && !p.job.rigIds.includes(rig.id)) return null;
    if (pin && pin.rigId !== rig.id) return null;
    const miles = this.road(from.here, p.field), drive = (miles / s.roadMph) * 60 * minute;
    const cleaning = cleanNeeded(from.tank, from.cleaned, p.products, p.field.crop) ? s.cleanMinutes * minute : 0;
    const load = s.loadMinutes * minute, length = this.minutes(p.job, rig) * minute, ready = cleaning + drive + load;
    let leave = from.clock, start: number | null;
    if (pin) {
      start = pin.start;
      if (from.clock > pin.start + minute && from.count) return null;
    } else {
      // the working day starts with the first drive, not at the field gate
      const shifts = this.shifts.get(rig.id)!, shift = shifts.find(([, close]) => close > leave);
      if (!shift) return null;
      leave = Math.max(leave, shift[0]);
      start = this.window(p, rig, leave + ready, length);
      if (start === null) return null;
      const own = shifts.find(([open, close]) => start! >= open && start! < close)!;
      if (own[0] > leave) { // it waits for another day
        leave = own[0];
        start = this.window(p, rig, leave + ready, length);
        if (start === null) return null;
      }
    }
    const end = start + length, room = !pin || leave + ready <= start;
    const to: At = { here: p.field, clock: end, tank: p.products, cleaned: false, count: from.count + 1, points: this.score(from.points, p, rig, start, end, miles, room && cleaning > 0) };
    return { to, p, miles, drive, cleaning, load, leave, start, end, room };
  }

  /** Lays jobs out in order for one rig. Null when one of them does not fit. */
  lay(rig: Rig, order: string[]): Visit[] | null {
    const out: Visit[] = [];
    let from = this.begin(rig);
    for (const id of order) {
      const x = this.next(rig, from, id);
      if (!x) return null;
      const { p, start, end } = x, steps: Step[] = [];
      let c = x.leave;
      const step = (kind: Step["kind"], ms: number) => { if (ms > 0) { steps.push({ kind, start: c, end: c + ms, jobId: id }); c += ms; } };
      if (x.room) { step("clean", x.cleaning); step("drive", x.drive); step("load", x.load); step("wait", start - c); }
      steps.push({ kind: "spray", start, end, jobId: id });
      const a = this.index(start), b = this.index(end - 1);
      const tight = new Map<string, Reason>(), broken = new Map<string, Reason>();
      for (let i = Math.max(0, a); i <= Math.min(b, this.slots - 1); i++) for (const r of p.reasons.get(i) ?? []) (p.state[i] === 2 ? broken : tight).set(r.rule + (r.productId ?? ""), r);
      out.push({ jobId: id, rigId: rig.id, arrive: start - x.load, start, end, steps, miles: x.miles, tight: [...tight.values()], pinned: !!p.job.pinned, broken: [...broken.values()] });
      from = x.to;
    }
    return out;
  }

  /** Only the points of an order, for the search. `from` is where the rig stands after the jobs before `i`. Null when a job does not fit. */
  private points(rig: Rig, from: At, order: string[], i = 0): number | null {
    for (; i < order.length; i++) { const x = this.next(rig, from, order[i]); if (!x) return null; from = x.to; }
    return from.points;
  }

  /** Adds one job's points to a rig's day. More is better. */
  private score(total: number, p: Prepared, rig: Rig, start: number, end: number, miles: number, clean: boolean): number {
    const job = p.job, late = job.due !== undefined && end > job.due ? (end - job.due) / 3600000 : 0;
    total += 1000 + job.acres * 4 * (4 - job.priority) - Math.min(late, 72) * 12 * (4 - job.priority);
    total -= miles * 2;
    const a = this.index(start), b = this.index(end - 1);
    total -= Math.max(0, p.tight[Math.min(b + 1, this.slots)] - p.tight[Math.max(0, a)]) * 6;
    total -= ((start - this.input.now) / 3600000) * 4; // sooner is safer, and no rig sits idle while another works late
    if (clean) total -= 30;
    const old = this.was.get(job.id);
    if (old) total -= (old.rigId !== rig.id ? 60 : 0) + Math.min(Math.abs(old.start - start) / 3600000, 4) * 8;
    return total;
  }

  run(): Plan {
    const { effort = 400 } = this.input;
    const rigs = this.rigs, orders = rigs.map(() => [] as string[]), scores = rigs.map(() => 0);
    const pins = [...this.prepared.values()].filter((p) => p.job.pinned).sort((a, b) => a.job.pinned!.start - b.job.pinned!.start);
    const lost = new Set<string>();
    for (const p of pins) {
      const k = rigs.findIndex((r) => r.id === p.job.pinned!.rigId);
      const points = k < 0 ? null : this.points(rigs[k], this.begin(rigs[k]), [...orders[k], p.job.id]);
      if (points !== null) { orders[k].push(p.job.id); scores[k] = points; } else lost.add(p.job.id);
    }
    const free = [...this.prepared.keys()].filter((id) => !this.prepared.get(id)!.job.pinned);

    const rnd = random(7);
    // `stir` shakes the choice of place a little, so the search can leave a poor order. Scores stay true.
    const bestSpot = (id: string, stir: number) => {
      let gain = -Infinity, second = -Infinity, rig = -1, order: string[] = [], score = 0;
      for (let k = 0; k < rigs.length; k++) {
        let mine = -Infinity, from: At | null = this.begin(rigs[k]);
        for (let i = 0; from && i <= orders[k].length; from = i < orders[k].length ? (this.next(rigs[k], from, orders[k][i])?.to ?? null) : null, i++) {
          const next = [...orders[k].slice(0, i), id, ...orders[k].slice(i)];
          const sc = this.points(rigs[k], from, next, i);
          if (sc === null) continue;
          const g = sc - scores[k] - (stir ? rnd() * stir : 0);
          if (g > mine) mine = g;
          if (g > gain) { gain = g; rig = k; order = next; score = sc; }
        }
        if (mine > second && k !== rig) second = mine;
      }
      return { gain, second, rig, order, score };
    };
    const fill = (waiting: Set<string>, stir = 0) => {
      while (waiting.size) {
        let pick: { id: string; spot: ReturnType<typeof bestSpot>; regret: number } | null = null;
        for (const id of waiting) {
          const spot = bestSpot(id, stir);
          if (spot.rig < 0 || spot.gain <= 0) continue;
          const regret = spot.gain + (spot.second > -Infinity ? spot.gain - spot.second : 500);
          if (!pick || regret > pick.regret) pick = { id, spot, regret };
        }
        if (!pick) return;
        orders[pick.spot.rig] = pick.spot.order; scores[pick.spot.rig] = pick.spot.score;
        waiting.delete(pick.id);
      }
    };
    // Begin from the plan people have, where it still holds, then fill the rest.
    const waiting = new Set(free);
    for (const v of [...(this.input.before?.visits ?? [])].sort((a, b) => a.start - b.start)) {
      const k = rigs.findIndex((r) => r.id === v.rigId);
      if (k < 0 || !waiting.has(v.jobId)) continue;
      const points = this.points(rigs[k], this.begin(rigs[k]), [...orders[k], v.jobId]);
      if (points !== null) { orders[k].push(v.jobId); scores[k] = points; waiting.delete(v.jobId); }
    }
    fill(waiting);

    // Take a few jobs out, put them back another way, keep what improves. Early on a slightly worse board is accepted, to get past dead ends.
    const total = () => scores.reduce((a, b) => a + b, 0), copy = () => ({ orders: orders.map((o) => [...o]), scores: [...scores], total: total(), left: new Set<string>() });
    let current = { ...copy(), left: new Set(waiting) }, best = current;
    for (let pass = 0; pass < effort && free.length > 1; pass++) {
      const heat = 80 * (1 - pass / effort) ** 2;
      const placed = current.orders.flat().filter((id) => !this.prepared.get(id)!.job.pinned);
      if (!placed.length) break;
      const out = new Set(current.left), seed = this.prepared.get(placed[Math.floor(rnd() * placed.length)])!;
      const many = 1 + Math.floor(rnd() * Math.min(5, placed.length));
      const near = placed.map((id) => ({ id, d: this.road(seed.field, this.prepared.get(id)!.field) * (0.3 + rnd()) })).sort((a, b) => a.d - b.d).slice(0, many);
      for (const x of near) out.add(x.id);
      let ok = true;
      for (let k = 0; k < rigs.length; k++) {
        orders[k] = current.orders[k].filter((id) => !out.has(id));
        if (orders[k].length === current.orders[k].length) { scores[k] = current.scores[k]; continue; }
        const points = this.points(rigs[k], this.begin(rigs[k]), orders[k]);
        if (points === null) { ok = false; break; }
        scores[k] = points;
      }
      if (!ok) continue;
      fill(out, pass % 2 ? 60 : 0);
      const now = { ...copy(), left: out };
      if (now.total > current.total - heat * rnd()) current = now;
      if (now.total > best.total + 0.01) best = now;
    }
    const kept = best.orders, left = best.left;
    const visits = kept.flatMap((o, k) => this.lay(rigs[k], o)!);
    return { made: this.input.now, visits, left: [...left, ...lost].map((id) => ({ jobId: id, reasons: this.whyNot(id) })) };
  }

  /** The shortest honest explanation for a job that did not fit. */
  whyNot(id: string): Reason[] {
    const p = this.prepared.get(id)!, rigs = this.rigs.filter((r) => !p.job.rigIds?.length || p.job.rigIds.includes(r.id));
    if (p.job.pinned) return [{ rule: "hours", text: "It is locked to a rig and time that no longer work together with the rig's other locked jobs." }];
    if (!rigs.length) return [{ rule: "hours", text: "No rig that may do this job is working." }];
    const open = rigs.some((r) => this.window(p, r, Math.max(r.free, this.input.now), this.minutes(p.job, r) * minute) !== null);
    if (open) return [{ rule: "hours", text: "There are hours that fit the label, but every rig is busy or too far away in them." }];
    const count = new Map<string, { r: Reason; c: number }>();
    let free = 0;
    for (let i = Math.max(0, this.index(this.input.now)); i < this.slots; i++) {
      const t = this.from + i * slot;
      if (!rigs.some((r) => this.shifts.get(r.id)!.some(([a, b]) => t >= a && t < b))) continue;
      if (p.state[i] !== 2) { free++; continue; }
      for (const r of p.reasons.get(i)!) { const key = r.rule + (r.productId ?? ""), x = count.get(key); if (x) x.c++; else count.set(key, { r, c: 1 }); }
    }
    const top = [...count.values()].sort((a, b) => b.c - a.c).slice(0, 3).map((x) => x.r);
    if (free) top.unshift({ rule: "hours", text: `No allowed stretch is long enough. The job needs about ${Math.round(Math.min(...rigs.map((r) => this.minutes(p.job, r))))} minutes.` });
    return top.length ? top : [{ rule: "hours", text: "The working day is over." }];
  }

  /** The verdict for each quarter hour, for the coloured strips. 0 allowed, 1 tight, 2 not allowed. */
  strip(jobId: string) { const p = this.prepared.get(jobId)!; return { from: this.from, slot, state: [...p.state], reasonsAt: (t: number) => p.reasons.get(this.index(t)) ?? [] }; }
}

export const plan = (input: Input): Plan => new Planner(input).run();
export { slot };
