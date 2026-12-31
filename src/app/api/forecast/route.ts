import { boardState, needBranch } from "@/product/board";
import { api } from "@/server/api";
import { limit } from "@/server/limit";

/** Fetches the forecast now. In a sample it brings in the next made-up forecast, so people can see the board react. */
export const POST = api(async ({ ws }) => {
  const b = needBranch(ws.id);
  limit(`forecast:${ws.id}`, b.forecast_source === "sample" ? 60 : 6, 600);
  if (b.forecast_source === "sample") ws.data.update("branch", b.id, { sample_step: b.sample_step ? 0 : 1 });
  return { weather: (await boardState(ws.id, { force: true })).weather };
});
