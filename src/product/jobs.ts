import type { z } from "zod";
import { Oops } from "../server/errors.ts";
import type { Workspace } from "../server/workspace.ts";
import type { FieldIn, FieldRow, JobIn } from "./model.ts";

/** Everything a job points to must be this workspace's own. */
export function checkJob(ws: Workspace, j: Pick<z.infer<typeof JobIn>, "products" | "rigs"> & { field_id?: string }) {
  if (j.field_id) ws.data.get("field", j.field_id, "That field");
  for (const p of j.products) if (!ws.data.find("product", p)) throw new Oops(400, "One of the products is not on your list.");
  for (const r of j.rigs) if (!ws.data.find("rig", r)) throw new Oops(400, "One of the rigs is not on your list.");
}
export const addField = (ws: Workspace, f: z.infer<typeof FieldIn>) => ws.data.insert<FieldRow>("field", f);
