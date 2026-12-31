import { RigIn, type RigRow } from "@/product/model";
import { api } from "@/server/api";
import { assertRoom } from "@/server/plans";
import { makeShare } from "@/server/share";

export const GET = api(({ ws }) => ({ rigs: ws.data.list<RigRow>("rig") }));
export const POST = api(async ({ ws, body }) => {
  const given = await body(RigIn);
  assertRoom(ws.id, "rigs");
  const rig = ws.data.insert<RigRow>("rig", given);
  ws.record("rig.added", rig.name);
  makeShare(ws, "rig", rig.id, { days: 400 }); // the link for its cab
  return { rig };
});
