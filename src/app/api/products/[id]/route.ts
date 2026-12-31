import { assertCanDelete } from "@/product/finished";
import { parse, ProductIn, type JobRow, type ProductRow } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const inUse = (ws: string, id: string) => (db().prepare("select products from job where workspace_id = ? and state in ('open', 'started')").all(ws) as JobRow[]).filter((j) => parse<string[]>(j.products, []).includes(id)).length;

export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<ProductRow>("product", params.id, "That product"), given = await body(ProductIn);
  if (given.file_id) ws.data.get("file", given.file_id, "That file");
  if (old.file_id && given.file_id !== old.file_id) assertCanDelete(ws, old, `${old.name} was sprayed, so the label file stays with it.`, "change the file");
  const label = (id: string | null) => (id && ws.data.find<{ name: string }>("file", id)?.name) || "none", was = label(old.file_id);
  const product = ws.data.update<ProductRow>("product", old.id, given);
  ws.record("product.changed", product.name, { name: old.name, label_date: old.label_date, label_file: was, limits: JSON.parse(old.limits), hurts: JSON.parse(old.hurts) }, { name: given.name, label_date: given.label_date, label_file: label(given.file_id), limits: given.limits, hurts: given.hurts });
  return { product };
});
export const DELETE = api(({ ws, params }) => {
  const p = ws.data.get<ProductRow>("product", params.id, "That product"), n = inUse(ws.id, p.id);
  assertCanDelete(ws, p, `${p.name} was sprayed, so its label stays with the spray records.`);
  if (n) throw new Oops(409, `${p.name} is on ${n} open ${n === 1 ? "job" : "jobs"}. Finish, change or cancel ${n === 1 ? "it" : "them"} first.`);
  const rigs = ws.data.list<{ tank: string; name: string; cleaned: number }>("rig").filter((r) => !r.cleaned && parse<string[]>(r.tank, []).includes(p.id));
  if (rigs.length) throw new Oops(409, `${rigs[0].name} still has traces of ${p.name}. Record its clean-out first.`);
  ws.data.remove("product", p.id);
  ws.record("product.deleted", p.name);
});
