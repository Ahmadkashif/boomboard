import { z } from "zod";
import { lat, lon } from "@/product/model";
import { NoSuchPlace, placeAt, Unavailable } from "@/product/weather";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";
import { limit } from "@/server/limit";

/** Names the town nearest to a point, so a person can see they typed the right place. */
export const POST = api(async ({ ws, body }) => {
  const p = await body(z.object({ lat, lon }));
  limit(`place:${ws.id}`, 20, 600);
  try { return await placeAt(p.lat, p.lon); } catch (e) {
    if (e instanceof NoSuchPlace) throw new Oops(400, "The forecast service does not cover that point. It covers the United States. Check the numbers.");
    if (e instanceof Unavailable) throw new Oops(503, `${e.message} You can type the town and choose the time zone yourself.`);
    throw e;
  }
});
