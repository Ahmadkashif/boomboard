import { addField, checkJob } from "@/product/jobs";
import { ImportIn } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";

/** Adds many jobs at once. Either every line goes in or none does. */
export const POST = api(async ({ ws, body }) => {
  const { rows } = await body(ImportIn);
  for (const r of rows) checkJob(ws, r);
  let fields = 0;
  db().transaction(() => {
    const made = new Map<string, string>(); // two jobs on one new field
    for (const { field, ...job } of rows) {
      let field_id = job.field_id;
      if (!field_id) {
        const key = `${field!.grower}|${field!.name}`.toLowerCase();
        field_id = made.get(key);
        if (!field_id) { field_id = addField(ws, field!).id; made.set(key, field_id); fields++; }
      }
      ws.data.insert("job", { ...job, field_id });
    }
    ws.record("jobs.imported", `${rows.length} jobs`, null, { jobs: rows.length, newFields: fields });
  })();
  return { jobs: rows.length, fields };
});
