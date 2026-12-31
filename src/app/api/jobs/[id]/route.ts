import { z } from "zod";
import { checkJob } from "@/product/jobs";
import { JobIn, type JobRow } from "@/product/model";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";

const Change = JobIn.partial().extend({
  /** Lock to a rig and time, or null to let the planner place it. */
  pinned: z.object({ rigId: z.string().max(64), start: z.number().int() }).nullable().optional(),
  /** Bring back a cancelled or finished job, or clear a hold. */
  reopen: z.literal(true).optional(),
});

export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<JobRow>("job", params.id, "That job");
  const { pinned, reopen, ...change } = await body(Change);
  if (old.state === "started") throw new Oops(409, "This job is being sprayed now. Change it when the operator has finished.");
  const given = Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) as Partial<z.infer<typeof JobIn>>;
  checkJob(ws, { products: given.products ?? [], rigs: given.rigs ?? [], field_id: given.field_id });
  const row: Record<string, unknown> = { ...given };
  if (pinned !== undefined) { if (pinned) ws.data.get("rig", pinned.rigId, "That rig"); row.pinned = pinned && { ...pinned, by: ws.userName }; }
  if (reopen) Object.assign(row, { state: "open", held_until: null, held_why: "" });
  const job = ws.data.update<JobRow>("job", old.id, row);
  const field = ws.data.get<{ name: string }>("field", job.field_id).name;
  ws.record(pinned ? "job.locked" : pinned === null ? "job.unlocked" : reopen ? "job.reopened" : "job.changed", job.number ? `${job.number}, ${field}` : field, Object.fromEntries(Object.keys(row).map((k) => [k, old[k as keyof JobRow]])), row);
  return { job };
});

/** Cancels. The job stays in the history and can be reopened. */
export const DELETE = api(({ ws, params }) => {
  const old = ws.data.get<JobRow>("job", params.id, "That job");
  if (old.state === "started") throw new Oops(409, "This job is being sprayed now.");
  ws.data.update("job", old.id, { state: "cancelled", pinned: null });
  ws.record("job.cancelled", old.number || ws.data.get<{ name: string }>("field", old.field_id).name);
});
