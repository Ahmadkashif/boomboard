import { RigIn, type RigRow } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const spraying = (ws: string, id: string) => db().prepare("select 1 from record where workspace_id = ? and rig_id = ? and ended is null").get(ws, id);
export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<RigRow>("rig", params.id, "That rig"), given = await body(RigIn);
  const rig = ws.data.update<RigRow>("rig", old.id, given);
  ws.record("rig.changed", rig.name, Object.fromEntries(Object.keys(given).map((k) => [k, old[k as keyof RigRow]])), given);
  return { rig };
});
export const DELETE = api(({ ws, params }) => {
  const r = ws.data.get<RigRow>("rig", params.id, "That rig");
  if (spraying(ws.id, r.id)) throw new Oops(409, `${r.name} is spraying now.`);
  db().prepare("update job set pinned = null where workspace_id = ? and json_extract(pinned, '$.rigId') = ?").run(ws.id, r.id);
  ws.data.remove("rig", r.id);
  ws.record("rig.deleted", r.name);
});
