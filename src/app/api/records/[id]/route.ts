import { z } from "zod";
import { type Details, parse, type RecordRow } from "@/product/model";
import { recordPdf } from "@/product/papers";
import { api, download } from "@/server/api";

export const GET = api(async ({ ws, params }) => {
  const r = ws.data.get<RecordRow>("record", params.id, "That record");
  return download(new Uint8Array(await recordPdf(r, ws.name)), `spray-record-${new Date(r.started).toISOString().slice(0, 10)}.pdf`, "application/pdf");
});

/** A record is never rewritten. A correction is added under it, with who and when. */
export const POST = api(async ({ ws, params, body }) => {
  const r = ws.data.get<RecordRow>("record", params.id, "That record");
  const { text } = await body(z.object({ text: z.string().trim().min(3, "Say what was wrong and what is right").max(1000) }));
  ws.data.update("record", r.id, { corrections: [...parse<unknown[]>(r.corrections, []), { text, by: ws.userName, at: Date.now() }] });
  ws.record("record.corrected", parse<Details>(r.details, {} as Details).field, null, text);
});
