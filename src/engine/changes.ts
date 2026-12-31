import type { Field, Job, Plan, Reason, Rig } from "./types.ts";
import type { Planner } from "./plan.ts";
import { clock, dayOf } from "./clock.ts";

/** Reasons as sentences. */
export const say = (rs: { text: string }[]) => [...new Set(rs.map((r) => (/[.!?]$/.test(r.text) ? r.text : `${r.text}.`)))].join(" ");

export type Change = { jobId: string; kind: "move" | "add" | "drop"; text: string; reasons: Reason[]; from?: { rigId: string; start: number }; to?: { rigId: string; start: number } };

/** What is different between the plan people have and the new one, and why. Small shifts are left out. */
export function changes(old: Plan, next: Plan, planner: Planner, who: { jobs: Job[]; fields: Field[]; rigs: Rig[]; timeZone: string }, ignoreMinutes = 30): Change[] {
  const field = (jobId: string) => { const j = who.jobs.find((x) => x.id === jobId); return who.fields.find((f) => f.id === j?.fieldId)?.name ?? "A field"; };
  const rig = (id: string) => who.rigs.find((r) => r.id === id)?.name ?? "A rig";
  const day = (t: number) => new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: who.timeZone }).format(t);
  const today = dayOf(next.made, who.timeZone);
  const when = (t: number) => clock(t, who.timeZone) + (dayOf(t, who.timeZone) !== today ? ` ${day(t)}` : "");
  const out: Change[] = [];
  const after = new Map(next.visits.map((v) => [v.jobId, v]));
  for (const v of old.visits) {
    const p = planner.prepared.get(v.jobId);
    if (!p) continue; // finished
    const w = after.get(v.jobId);
    // what is wrong with the old time under the new forecast, or else what is close to a limit in it
    const strip = planner.strip(v.jobId), found = new Map<string, Reason>(), close = new Map<string, Reason>();
    for (let t = v.start; t < v.end; t += strip.slot) { const i = Math.floor((t - strip.from) / strip.slot); for (const r of strip.reasonsAt(t)) (strip.state[i] === 2 ? found : close).set(r.rule + (r.productId ?? ""), r); }
    const reasons = [...found.values()];
    const tight = (x: { start: number; end: number }) => { let n = 0; for (let t = x.start; t < x.end; t += strip.slot) if (strip.state[Math.floor((t - strip.from) / strip.slot)] === 1) n++; return n; }; // quarter hours close to a limit
    if (!w) { out.push({ jobId: v.jobId, kind: "drop", text: `${field(v.jobId)} comes off ${rig(v.rigId)}.`, reasons: reasons.length ? reasons : planner.whyNot(v.jobId), from: { rigId: v.rigId, start: v.start } }); continue; }
    const moved = Math.abs(w.start - v.start) >= ignoreMinutes * 60000, other = w.rigId !== v.rigId;
    if (!moved && !other) continue;
    const text = other
      ? `${field(v.jobId)} goes from ${rig(v.rigId)} at ${when(v.start)} to ${rig(w.rigId)} at ${when(w.start)}.`
      : `${rig(v.rigId)}: ${field(v.jobId)} moves from ${when(v.start)} to ${when(w.start)}.`;
    out.push({ jobId: v.jobId, kind: "move", text, reasons: reasons.length ? reasons : tight(w) < tight(v) ? [...close.values()] : [{ rule: "hours", text: w.start < v.start ? "The jobs before it moved, so this one can go sooner." : "This makes room for the other moves." }], from: { rigId: v.rigId, start: v.start }, to: { rigId: w.rigId, start: w.start } });
  }
  const had = new Set(old.visits.map((v) => v.jobId));
  for (const w of next.visits) if (!had.has(w.jobId)) out.push({ jobId: w.jobId, kind: "add", text: `${rig(w.rigId)} takes ${field(w.jobId)} at ${when(w.start)}.`, reasons: [], to: { rigId: w.rigId, start: w.start } });
  const order = (c: Change) => who.rigs.findIndex((r) => r.id === (c.to ?? c.from)!.rigId);
  return out.sort((a, b) => order(a) - order(b) || (a.from?.start ?? a.to!.start) - (b.from?.start ?? b.to!.start));
}
