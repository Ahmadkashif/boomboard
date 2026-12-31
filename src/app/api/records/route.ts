import { recordsCsv } from "@/product/papers";
import { api, download } from "@/server/api";

export const GET = api(({ ws }) => download(recordsCsv(ws.id), "spray-records.csv", "text/csv; charset=utf-8"));
