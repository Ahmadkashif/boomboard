import type { Workspace } from "../server/workspace.ts";
import { branchOf, byName, nowIn, rigOf } from "./board.ts";
import { type BranchRow, fieldOf, type FieldRow, jobOf, type JobRow, productOf, type ProductRow, type RigRow } from "./model.ts";

/** The lists the edit pages need. */
export function lists(ws: Workspace) {
  const b = branchOf(ws.id), now = b ? nowIn(b) : Date.now();
  const products = ws.data.list<ProductRow>("product", { order: "name" }).map(productOf), names = new Map(products.map((p) => [p.id, p.name]));
  return {
    branch: b, now, tz: b?.time_zone ?? "America/Chicago", products,
    fields: ws.data.list<FieldRow>("field", { order: "name", limit: 5000 }).map(fieldOf),
    rigs: ws.data.list<RigRow>("rig").map((r) => rigOf(r, b ?? ({ lat: 0, lon: 0, time_zone: "America/Chicago" } as BranchRow), now, names)).sort(byName),
    jobs: ws.data.list<JobRow>("job", { desc: true, limit: 2000 }).map(jobOf).sort((a, b) => (a.number || "~").localeCompare(b.number || "~", "en", { numeric: true })),
  };
}
