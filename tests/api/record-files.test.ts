import { expect, test } from "vitest";
import { join, pdf, signUp, upload } from "./helpers";

test("a member can't delete the label kept with a product", async () => {
  const o = await signUp(), m = await join(o), label = (await o.ok("POST", "/api/files", upload("label.pdf", pdf))).file.id as string;
  const { product } = await o.ok("POST", "/api/products", { name: "Sample herbicide", file_id: label });
  expect(product.file_id).toBe(label);
  expect((await m.call("DELETE", `/api/files/${label}`)).status).toBe(409);
  expect((await o.get(`/api/files/${label}`)).status).toBe(200);
});
