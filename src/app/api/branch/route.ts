import { branchOf } from "@/product/board";
import { BranchIn } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";

export const GET = api(({ ws }) => ({ branch: branchOf(ws.id) ?? null }));

export const PUT = api(async ({ ws, body }) => {
  const given = await body(BranchIn), old = branchOf(ws.id);
  if (!old) { const branch = ws.data.insert("branch", given); ws.record("branch.set", given.place); return { branch }; }
  const branch = ws.data.update("branch", old.id, given);
  if (old.lat !== given.lat || old.lon !== given.lon) db().prepare("delete from forecast where workspace_id = ?").run(ws.id);
  ws.record("branch.changed", given.place, { ...given, ...Object.fromEntries(Object.keys(given).map((k) => [k, old[k as keyof typeof old]])) }, given);
  return { branch };
});
