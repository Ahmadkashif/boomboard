import type { Metadata } from "next";
import { Correct } from "@/client/setup";
import { clock, dayOf } from "@/engine/clock";
import { compass } from "@/engine/place";
import { gapsOf, gapTitle } from "@/product/gaps";
import { type Details, parse, type Reading, type RecordRow } from "@/product/model";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Records" };
type Clean = { id: string; rig_name: string; done_at: number; done_by: string; method: string; was: string };

export default async function Page({ searchParams }: PageProps<"/app/records">) {
  const ws = await pageWorkspace(), { find = "", page = "0" } = await searchParams, from = Math.max(0, Math.floor(+page) || 0) * 50;
  const all = ws.data.list<RecordRow>("record", { order: "started", desc: true, limit: 100000 }).filter((r) => `${r.details} ${r.operator}`.toLowerCase().includes(String(find).toLowerCase()));
  const cleanouts = ws.data.list<Clean>("cleanout", { order: "done_at", desc: true, limit: 50 });
  const tz = parse<Details>(all[0]?.details, { timeZone: "America/Chicago" } as Details).timeZone, link = (p: number) => `/app/records?${new URLSearchParams({ find: String(find), page: String(p) })}`;
  return (
    <>
      <div className="top"><h1>Spray records</h1><a className="button" href="/api/records" download>Download all as a spreadsheet</a></div>
      <p>Each record is made in the cab when a field is sprayed. It can be corrected, never rewritten. It does not hold everything a label or a state asks you to keep. Each one says what we know is missing. The restricted-use record rule of the federal government, for one, sets its own list and keeping time.</p>
      <form action="/app/records" style={{ marginBottom: "1rem" }}><p data-part="field"><label htmlFor="q">Find by field, grower, product or operator</label><input id="q" name="find" type="search" defaultValue={String(find)} /></p><button type="submit">Find</button></form>
      {!all.length && <p>{find ? "Nothing matches." : "No records yet. They appear when an operator starts a field from the cab phone."}</p>}
      <ul className="items">{all.slice(from, from + 50).map((r) => {
        const d = parse<Details>(r.details, {} as Details), x = parse<Reading[]>(r.readings, []), out = x.filter((y) => y.out.length), fixes = parse<{ text: string; by: string; at: number }[]>(r.corrections, []);
        return (
          <li key={r.id} className="item" style={out.length ? { borderColor: "var(--stop)" } : undefined}>
            <h2>{d.field}, {dayOf(r.started, d.timeZone)}</h2>
            <p>{clock(r.started, d.timeZone)} to {r.ended ? `${clock(r.ended, d.timeZone)}, ${r.acres} acres` : "still spraying"}. {d.products.map((p) => p.name).join(" + ")} on {d.crop}{d.grower && ` for ${d.grower}`}. {r.operator}, license {r.license}, {d.rig}.{r.stopped_why && ` Stopped early: ${r.stopped_why}.`}</p>
            <p>{x.map((y) => `${clock(y.at, d.timeZone)}: ${y.wind} mph from the ${compass(y.from)}, ${y.temp} °F`).join(". ")}.</p>
            {out.length > 0 && <p><strong>{out.length} {out.length === 1 ? "reading" : "readings"} outside the limits:</strong> {out.flatMap((y) => y.out).join(" ")}</p>}
            {fixes.map((f) => <p key={f.at}><strong>Corrected by {f.by}:</strong> {f.text}</p>)}
            <p><a href={`/api/records/${r.id}`} download>Download as PDF</a></p>
            {gapsOf(d).map((g) => g.missing.length ? <details key={g.product}><summary>{gapTitle(g)}</summary><ul>{g.missing.map((m) => <li key={m}>{m}</li>)}</ul><p className="small">The numbers are those of the {g.place}.</p></details> : <p key={g.product} className="small">{gapTitle(g)}.</p>)}
            <Correct id={r.id} />
          </li>
        );
      })}</ul>
      <p className="row">{from > 0 && <a href={link(from / 50 - 1)}>Newer</a>}{all.length > from + 50 && <a href={link(from / 50 + 1)}>Older</a>}</p>
      {cleanouts.length > 0 && <section><h2>Tank clean-outs</h2><ul>{cleanouts.map((c) => <li key={c.id}>{c.rig_name}, {dayOf(c.done_at, tz)} {clock(c.done_at, tz)}, {c.done_by}: {c.method}. Had held {parse<string[]>(c.was, []).join(" + ") || "nothing recorded"}.</li>)}</ul></section>}
    </>
  );
}
