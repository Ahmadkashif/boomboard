import { Planner } from "../engine/plan.ts";
import { clock, dayOf } from "../engine/clock.ts";
import { record } from "../server/audit.ts";
import { db } from "../server/db.ts";
import { sendMail } from "../server/email.ts";
import { env } from "../server/env.ts";
import { boardState } from "./board.ts";
import { toInput } from "./input.ts";
import type { BranchRow } from "./model.ts";

/** Looks at every branch with a sent plan. When the newest forecast breaks a planned job, it tells the branch once. */
export async function watchOnce(): Promise<number> {
  const all = db().prepare("select b.* from branch b join workspace w on w.id = b.workspace_id where w.sample = 0 and b.alert_email <> '' and exists (select 1 from plan p where p.workspace_id = b.workspace_id and p.state = 'sent' and p.made > ? + b.clock_shift)").all(Date.now() - 48 * 3600000) as BranchRow[];
  let told = 0;
  for (const b of all) {
    try {
      const s = await boardState(b.workspace_id);
      if (!s.plan || s.weather.stale) continue;
      const planner = new Planner(toInput(s)), lines: string[] = [], keys: string[] = [];
      for (const v of s.plan.visits.filter((v) => v.start > s.now && v.start < s.now + 24 * 3600000 && !v.pinned)) {
        const strip = planner.strip(v.jobId);
        let why = "";
        for (let t = v.start; t < v.end && !why; t += strip.slot) if (strip.state[Math.floor((t - strip.from) / strip.slot)] === 2) why = strip.reasonsAt(t)[0]?.text ?? "";
        if (!why) continue;
        const f = s.fields.find((x) => x.id === s.jobs.find((j) => j.id === v.jobId)?.fieldId);
        lines.push(`${s.rigs.find((r) => r.id === v.rigId)?.name ?? "A rig"}, ${f?.name} at ${clock(v.start, b.time_zone)}: ${why}`);
        keys.push(`${v.jobId}@${v.start}`);
      }
      const key = `${dayOf(s.now, b.time_zone)} ${keys.sort().join(" ")}`;
      if (!lines.length || b.alerted === key) continue;
      await sendMail({ to: b.alert_email, subject: `${lines.length} planned ${lines.length === 1 ? "job no longer fits" : "jobs no longer fit"} the forecast`, text: `The newest forecast puts these outside their limits:\n\n${lines.join("\n")}\n\nOpen the board to plan again: ${env.appUrl}/app` });
      db().prepare("update branch set alerted = ? where id = ?").run(key, b.id);
      record({ workspaceId: b.workspace_id, userId: null, userName: "Boomboard" }, "alert.sent", `${lines.length} jobs`, null, lines);
      told++;
    } catch (e) { console.error("watch", b.workspace_id, e); }
  }
  return told;
}
