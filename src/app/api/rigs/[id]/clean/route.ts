import { z } from "zod";
import { nowIn, needBranch } from "@/product/board";
import { parse, type ProductRow, type RigRow } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

/** Records a clean-out from the office, or what is in a tank that we did not see being filled. */
const Body = z.union([
  z.object({ method: z.string().trim().min(1, "Say how it was cleaned").max(600) }),
  z.object({ tank: z.array(z.string().max(64)).max(8), cleaned: z.boolean() }),
]);
export const POST = api(async ({ ws, params, body }) => {
  const rig = ws.data.get<RigRow>("rig", params.id, "That rig"), given = await body(Body);
  if (db().prepare("select 1 from record where workspace_id = ? and rig_id = ? and ended is null").get(ws.id, rig.id)) throw new Oops(409, `${rig.name} is spraying now.`);
  if ("tank" in given) {
    for (const p of given.tank) ws.data.get("product", p, "That product");
    ws.data.update("rig", rig.id, { tank: given.tank, cleaned: given.cleaned || !given.tank.length });
    ws.record("tank.set", rig.name, { tank: parse(rig.tank, []), cleaned: !!rig.cleaned }, given);
    return;
  }
  const was = parse<string[]>(rig.tank, []).map((id) => ws.data.find<ProductRow>("product", id)?.name ?? "deleted product");
  ws.data.insert("cleanout", { rig_id: rig.id, rig_name: rig.name, done_at: nowIn(needBranch(ws.id)), done_by: ws.userName, method: given.method, was });
  ws.data.update("rig", rig.id, { cleaned: 1 });
  ws.record("tank.cleaned", rig.name, was, given.method);
});
