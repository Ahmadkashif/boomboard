import { z } from "zod";
import { addField } from "@/product/jobs";
import { FieldIn } from "@/product/model";
import { api } from "@/server/api";
import { db } from "@/server/db";

export const POST = api(async ({ ws, body }) => {
  const { fields } = await body(z.object({ fields: z.array(FieldIn).min(1, "There are no fields to add").max(1000) }));
  db().transaction(() => { for (const f of fields) addField(ws, f); ws.record("fields.imported", `${fields.length} fields`); })();
  return { fields: fields.length };
});
