import { addField } from "@/product/jobs";
import { FieldIn, type FieldRow } from "@/product/model";
import { api } from "@/server/api";

export const GET = api(({ ws }) => ({ fields: ws.data.list<FieldRow>("field", { order: "name", limit: 5000 }) }));
export const POST = api(async ({ ws, body }) => { const field = addField(ws, await body(FieldIn)); ws.record("field.added", field.name); return { field }; });
