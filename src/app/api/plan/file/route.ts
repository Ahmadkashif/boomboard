import { planCsv, planPdf } from "@/product/papers";
import { api, download } from "@/server/api";

export const GET = api(async ({ ws, req }) => {
  const day = new URL(req.url).searchParams.get("type") === "csv" ? await planCsv(ws.id) : null;
  if (day !== null) return download(day, "spray-plan.csv", "text/csv; charset=utf-8");
  return download(new Uint8Array(await planPdf(ws.id, ws.name)), "spray-plan.pdf", "application/pdf");
});
