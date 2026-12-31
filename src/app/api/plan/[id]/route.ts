import { z } from "zod";
import { sendPlan } from "@/product/board";
import type { PlanRow } from "@/product/model";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";

/** Sends a draft to the cabs. `keep` lists jobs that should stay where they were. */
export const POST = api(async ({ ws, params, body }) => {
  ws.data.get("plan", params.id, "That plan");
  const { keep } = await body(z.object({ keep: z.array(z.string().max(64)).max(1000).default([]) }));
  return sendPlan(ws, params.id, keep);
});
export const DELETE = api(({ ws, params }) => {
  if (ws.data.get<PlanRow>("plan", params.id, "That plan").state !== "draft") throw new Oops(409, "Only a plan that has not been sent can be thrown away.");
  ws.data.remove("plan", params.id);
});
