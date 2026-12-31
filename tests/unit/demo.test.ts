import { describe, expect, it } from "vitest";
import { day, jobs, rigs, rowsOf, solve, start, summary, to } from "@/client/demo-work";

const steps = Array.from({ length: 17 }, (_, i) => i - 6);

describe("the example on the home page", () => {
  const first = start();
  it.each(steps)("accounts for every job with the wind changed by %i mph", (extra) => {
    const shown = rowsOf(extra ? solve(extra, first.plan).plan : first.plan);
    const ids = [...shown.rigs.flatMap((r) => r.rows.map((x) => x.job.id)), ...shown.loose.map((x) => x.job.id)];
    expect(ids.sort()).toEqual(jobs.map((j) => j.id).sort());
    for (const r of shown.rigs) for (const x of r.rows) expect(x.later).toBe(x.visit.start >= to);
    for (const x of shown.loose) expect(x.reason.length).toBeGreaterThan(10);
  });
  it("counts rigs and fields from the work itself", () => {
    expect(day).toBe("2026-06-10");
    expect([rigs.length, jobs.length]).toEqual([3, 11]);
    expect(summary).toMatch(/^Three rigs, eleven fields and /);
  });
});
