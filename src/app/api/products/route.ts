import { z } from "zod";
import { byRegNo, fromLabel } from "@/product/library";
import { ProductIn, type ProductRow } from "@/product/model";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";

export const GET = api(({ ws }) => ({ products: ws.data.list<ProductRow>("product", { order: "name" }) }));

/** Adds a product a person typed in, or one of the labels we have read, by its registration number. */
export const POST = api(async ({ ws, body }) => {
  const given = await body(z.union([z.object({ from: z.string().max(40) }), ProductIn]));
  if ("from" in given) {
    const label = byRegNo(given.from);
    if (!label) throw new Oops(404, "We have not read that label.");
    if (ws.data.list("product", { where: { reg_no: given.from } }).length) throw new Oops(409, `${label.name} is already on your list.`);
    const product = ws.data.insert<ProductRow>("product", fromLabel(label));
    ws.record("product.added", product.name, null, { label: label.regNo, dated: label.labelDate });
    return { product };
  }
  if (given.file_id) ws.data.get("file", given.file_id, "That file");
  const product = ws.data.insert<ProductRow>("product", given);
  ws.record("product.added", product.name, null, given.limits);
  return { product };
});
