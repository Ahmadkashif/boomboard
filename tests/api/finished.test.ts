import { expect, test } from "vitest";
import { askOwner } from "@/product/finished";
import { db } from "@/server/db";
import { spray } from "./farm";
import { join, pdf, type Person, signUp, upload } from "./helpers";

const lines = (p: Person, action: string) => db().prepare("select user_name, subject from audit where workspace_id = ? and action = ?").all(p.ws, action) as { user_name: string; subject: string }[];
const nameOf = (p: Person) => p.email.split("@")[0];
async function refused(p: Person, method: string, url: string, body?: unknown) { const res = await p.call(method, url, body); expect(res.status).toBe(403); expect((await res.json()).error).toMatch(/Only an owner can [a-z ]+\. Ask person\d+\.$/); }
const change = (p: { name: string }, file_id: string | null) => ({ name: p.name, file_id });
const label = async (p: Person) => (await p.ok("POST", "/api/files", upload("label.pdf", pdf))).file.id as string;

test("a member can change the label of a product that was never sprayed, and delete it", async () => {
  const o = await signUp(), m = await join(o), a = await label(m), { product } = await m.ok("POST", "/api/products", { name: "Never sprayed", file_id: a }), url = `/api/products/${product.id}`;
  await m.ok("PATCH", url, change(product, null));
  expect(JSON.stringify(db().prepare("select * from audit where workspace_id = ? and action = 'product.changed'").all(o.ws))).toContain("label.pdf");
  await m.ok("DELETE", url);
  expect(lines(o, "product.deleted")[0].subject).toBe("Never sprayed");
});

test("only an owner can delete a sprayed product or take its label off, also after the job is opened again", async () => {
  const o = await signUp(), m = await join(o); await spray(o);
  const used = db().prepare("select p.id, p.name from product p, job j, json_each(j.products) u where j.workspace_id = ? and j.state = 'done' and u.value = p.id").get(o.ws) as { id: string; name: string }, url = `/api/products/${used.id}`;
  for (const j of (db().prepare("select id from job where workspace_id = ? and state = 'open'").all(o.ws) as { id: string }[])) await o.ok("DELETE", `/api/jobs/${j.id}`);
  const file = await label(m), done = db().prepare("select id from job where workspace_id = ? and state = 'done'").get(o.ws) as { id: string };
  // Adding the label that was missing is daily work. Taking it away is not.
  await m.ok("PATCH", url, change(used, file));
  await refused(m, "PATCH", url, change(used, null)); await refused(m, "PATCH", url, change(used, await label(m)));
  await refused(m, "DELETE", url);
  await m.ok("PATCH", `/api/jobs/${done.id}`, { reopen: true });
  expect(lines(o, "job.reopened")[0].user_name).toBe(nameOf(m));
  await refused(m, "DELETE", url); await refused(m, "PATCH", url, change(used, null));
  await m.ok("DELETE", `/api/jobs/${done.id}`);
  await refused(m, "DELETE", url);
  expect((await m.call("DELETE", `/api/files/${file}`)).status).toBe(409);
  expect((await o.get(`/api/files/${file}`)).status).toBe(200);
  db().prepare("update rig set cleaned = 1 where workspace_id = ?").run(o.ws);
  await o.ok("PATCH", url, change(used, null)); await o.ok("DELETE", url);
  expect(lines(o, "product.deleted")[0].subject).toBe(used.name);
  expect(db().prepare("select count(*) n from record where workspace_id = ?").get(o.ws)).toEqual({ n: 1 });
});

test("the refusal names every owner", async () => {
  const o = await signUp(), two = await join(o, "owner"); await join(o);
  expect(askOwner({ id: o.ws })).toBe(`Only an owner can delete it. Ask ${o.email.split("@")[0]} or ${two.email.split("@")[0]}.`);
});
