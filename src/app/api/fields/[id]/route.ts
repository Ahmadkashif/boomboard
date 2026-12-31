import { FieldIn, type FieldRow } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<FieldRow>("field", params.id, "That field"), given = await body(FieldIn);
  const moved = old.lat !== given.lat || old.lon !== given.lon;
  const field = ws.data.update<FieldRow>("field", old.id, { ...given, ...(moved && { grid: null }) });
  ws.record("field.changed", field.name, { ...old, workspace_id: undefined, boundary: undefined }, { ...given, boundary: undefined });
  return { field };
});
export const DELETE = api(({ ws, params }) => {
  const f = ws.data.get<FieldRow>("field", params.id, "That field");
  const { n } = db().prepare("select count(*) n from job where workspace_id = ? and field_id = ?").get(ws.id, f.id) as { n: number };
  if (n) throw new Oops(409, `${f.name} has ${n} ${n === 1 ? "job" : "jobs"}, so it can't be deleted. Its spray records depend on it.`);
  ws.data.remove("field", f.id);
  ws.record("field.deleted", f.name);
});
