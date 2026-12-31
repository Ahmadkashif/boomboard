import { cabAct, cabState } from "@/product/cab";
import { CabIn, type RigRow } from "@/product/model";
import { visitor } from "@/server/api";
import { scoped } from "@/server/scoped";

/** What the operator in a cab does. The link opens one rig and nothing else. */
export const POST = visitor<RigRow>("rig", async ({ visit, body }) => {
  const done = cabAct(visit, await body(CabIn));
  return { ...done, cab: cabState(visit.workspaceId, visit.workspaceName, scoped(visit.workspaceId).get<RigRow>("rig", visit.row.id)) };
});
