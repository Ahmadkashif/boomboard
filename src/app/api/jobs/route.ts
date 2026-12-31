import { checkJob } from "@/product/jobs";
import { JobIn, type JobRow } from "@/product/model";
import { api } from "@/server/api";

export const GET = api(({ ws }) => ({ jobs: ws.data.list<JobRow>("job", { desc: true }) }));
export const POST = api(async ({ ws, body }) => {
  const given = await body(JobIn);
  checkJob(ws, given);
  const job = ws.data.insert<JobRow>("job", given);
  ws.record("job.added", job.number || (ws.data.get<{ name: string }>("field", job.field_id).name));
  return { job };
});
