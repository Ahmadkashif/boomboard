"use client";
import { type FormEvent, useState } from "react";
import { at, dayOf } from "@/engine/clock";
import { match, readJobs, type RoughJob } from "@/engine/import";
import type { FieldView, JobView, ProductView, RigView } from "@/product/model";
import { send } from "./send";
import { useAct } from "./use-act";

type Lists = { fields: FieldView[]; products: ProductView[]; rigs: RigView[]; tz: string; now: number };
const local = (t: number | undefined, tz: string) => (t ? `${dayOf(t, tz)}T${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(t)}` : "");
const back = (s: string, tz: string) => (s ? at(s.slice(0, 10), +s.slice(11, 13) * 60 + +s.slice(14, 16), tz) : null);

export function JobForm({ job, fields, products, rigs, tz, done }: Lists & { job?: JobView; done?: () => void }) {
  const { act, busy, error, note } = useAct();
  const [field, setField] = useState(job?.fieldId ?? ""), [acres, setAcres] = useState(job ? String(job.acres) : "");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, d = new FormData(form), v = (k: string) => String(d.get(k) ?? "");
    const body = { number: v("number"), field_id: field, products: d.getAll("products"), acres, rate: v("rate"), note: v("note"), ready: back(v("ready"), tz), due: back(v("due"), tz), priority: +v("priority"), rigs: d.getAll("rigs") };
    if (await act(async () => { await send(job ? `/api/jobs/${job.id}` : "/api/jobs", body, job ? "PATCH" : "POST"); return job ? "Saved. Plan again to use the change." : "Job added. It joins the board when you plan."; })) { if (!job) { form.reset(); setField(""); setAcres(""); } else done?.(); }
  }
  return (
    <form onSubmit={submit}>
      <p data-part="field"><label htmlFor="j-field">Field</label><select id="j-field" required value={field} onChange={(e) => { setField(e.target.value); const f = fields.find((x) => x.id === e.target.value); if (f) setAcres(String(f.acres)); }}><option value="">Choose a field</option>{fields.map((f) => <option key={f.id} value={f.id}>{f.name}{f.grower && `, ${f.grower}`} ({f.crop})</option>)}</select></p>
      <fieldset><legend>Products in the tank</legend>{products.map((p) => <label key={p.id} className="tick"><input type="checkbox" name="products" value={p.id} defaultChecked={job?.productIds.includes(p.id)} /> {p.name}</label>)}</fieldset>
      <div className="cols">
        <p data-part="field"><label htmlFor="j-ac">Acres</label><input id="j-ac" type="number" step="any" min="0.1" inputMode="decimal" required value={acres} onChange={(e) => setAcres(e.target.value)} /></p>
        <p data-part="field"><label htmlFor="j-pr">Priority</label><select id="j-pr" name="priority" defaultValue={job?.priority ?? 2}><option value="1">High</option><option value="2">Normal</option><option value="3">Low</option></select></p>
        <p data-part="field"><label htmlFor="j-no">Work order</label><input id="j-no" name="number" maxLength={40} defaultValue={job?.number} /></p>
      </div>
      <p data-part="field"><label htmlFor="j-rate">Rate</label><input id="j-rate" name="rate" maxLength={120} defaultValue={job?.rate} /></p>
      <div className="cols wide">
        <p data-part="field"><label htmlFor="j-re">Not before</label><input id="j-re" name="ready" type="datetime-local" defaultValue={local(job?.ready, tz)} /></p>
        <p data-part="field"><label htmlFor="j-du">Wanted by</label><input id="j-du" name="due" type="datetime-local" defaultValue={local(job?.due, tz)} /></p>
      </div>
      <p data-part="field"><label htmlFor="j-nt">Note for the operator</label><input id="j-nt" name="note" maxLength={600} defaultValue={job?.note} /></p>
      {rigs.length > 1 && <details><summary>Only certain rigs can do it</summary>{rigs.map((r) => <label key={r.id} className="tick"><input type="checkbox" name="rigs" value={r.id} defaultChecked={job?.rigIds?.includes(r.id)} /> {r.name}</label>)}</details>}
      <p role="alert">{error}</p><p role="status">{note}</p>
      <div className="row"><button type="submit" disabled={busy}>{job ? "Save job" : "Add job"}</button>{job && <button type="button" onClick={done}>Close</button>}</div>
    </form>
  );
}

export function JobList({ jobs, editing, ...lists }: Lists & { jobs: JobView[]; editing?: string }) {
  const { act, busy, error, note } = useAct(), [edit, setEdit] = useState(editing), [show, setShow] = useState("open");
  const list = jobs.filter((j) => (show === "open" ? j.state === "open" || j.state === "started" : j.state === show));
  const name = (id: string) => lists.fields.find((f) => f.id === id);
  const when = (t: number) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: lists.tz }).format(t);
  return (
    <>
      <div className="tabs" role="group" aria-label="Show">{[["open", "Open"], ["done", "Finished"], ["cancelled", "Canceled"]].map(([k, t]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{t} ({jobs.filter((j) => (k === "open" ? j.state === "open" || j.state === "started" : j.state === k)).length})</button>)}</div>
      <p role="alert">{error}</p><p role="status">{note}</p>
      {!list.length && <p style={{ marginTop: "1rem" }}>{show === "open" ? "No open jobs. Add one, or paste a list of work orders." : "None yet."}</p>}
      <ul className="items" style={{ marginTop: "1rem" }}>{list.map((j) => {
        const f = name(j.fieldId);
        return (
          <li key={j.id} className="item brief">
            <h3>{f?.name}{j.number && `, ${j.number}`}</h3>
            <p>{[f?.grower, `${j.state === "done" ? j.acresDone || j.acres : j.acres} acres`, f?.crop, j.productIds.map((id) => lists.products.find((p) => p.id === id)?.name ?? "deleted product").join(" + "), j.rate].filter(Boolean).join(", ")}{j.priority === 1 && ". High priority"}{j.due && `. Wanted by ${when(j.due)}`}{j.state === "done" ? ". Sprayed" : j.acresDone > 0 && `. ${j.acresDone} acres already sprayed`}{j.state === "cancelled" && j.note && `. ${j.note}`}{j.state === "started" && ". Being sprayed now"}{j.heldUntil && j.heldUntil > lists.now && `. Held until ${when(j.heldUntil)}: ${j.heldWhy}`}</p>
            {edit === j.id && j.state === "open" ? <JobForm job={j} {...lists} done={() => setEdit(undefined)} /> : <div className="row">
              {j.state === "open" && <><button type="button" onClick={() => setEdit(j.id)}>Change</button><button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/jobs/${j.id}`, {}, "DELETE"); return `${f?.name} is canceled. Find it under Canceled if you want it back.`; })}>Cancel job</button></>}
              {(j.state === "cancelled" || j.state === "done") && <button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/jobs/${j.id}`, { reopen: true }, "PATCH"); return `${f?.name} is open again.`; })}>Open again</button>}
            </div>}
          </li>
        );
      })}</ul>
    </>
  );
}

type Line = RoughJob & { fieldId: string; productIds: string[]; skip: boolean };
const example = "Work order,Field,Grower,Crop,Acres,Product,Due,Latitude,Longitude\n1042,North 160,Sample Farm,Corn,152,Sample corn herbicide,6/12/2026,42.12,-93.60";

/** Paste or open a list of work orders, fix what we could not match, then add them all. */
export function ImportJobs({ fields, products, tz, now }: Lists) {
  const { act, busy, error, note, setError } = useAct();
  const [text, setText] = useState(""), [lines, setLines] = useState<Line[] | null>(null), [unknown, setUnknown] = useState<string[]>([]);
  const read = () => {
    const r = readJobs(text, dayOf(now, tz));
    if (r.missing.length) { setError(`The first line must name the columns. We could not find: ${r.missing.join(", ")}.`); return; }
    if (!r.jobs.length) { setError("There are column names but no jobs under them."); return; }
    setError(""); setUnknown(r.unknown);
    setLines(r.jobs.map((j) => ({ ...j, fieldId: match(j.field, fields)?.id ?? "", productIds: j.products.map((p) => match(p, products)?.id ?? ""), skip: false })));
  };
  const set = (i: number, c: Partial<Line>) => setLines(lines!.map((l, n) => (n === i ? { ...l, ...c } : l)));
  const canMake = (l: Line) => l.field && +l.lat && +l.lon && +l.acres > 0 && l.crop;
  const wrong = (l: Line) => [...l.problems, ...(!l.fieldId ? ["Choose the field."] : []), ...(l.productIds.some((x) => !x) ? ["Choose the product."] : []), ...(!(+l.acres > 0) && !fields.some((f) => f.id === l.fieldId) ? ["Give the acres."] : [])];
  const use = (lines ?? []).filter((l) => !l.skip), ready = use.length > 0 && use.every((l) => l.fieldId && l.productIds.length && l.productIds.every(Boolean) && (+l.acres > 0 || l.fieldId !== "new"));
  const body = () => ({ rows: use.map((l) => { const f = fields.find((x) => x.id === l.fieldId); return { number: l.number, products: l.productIds, acres: +l.acres > 0 ? +l.acres : f!.acres, rate: l.rate, note: l.note, priority: l.priority, due: l.due ? at(l.due, 1200, tz) : null, ready: l.ready ? at(l.ready, 0, tz) : null, ...(f ? { field_id: f.id } : { field: { name: l.field, grower: l.grower, crop: l.crop, acres: +l.acres, lat: l.lat, lon: l.lon } }) }; }) });
  if (!lines) return (
    <div style={{ display: "grid", gap: ".8rem", maxWidth: "44rem" }}>
      <p data-part="field" style={{ margin: 0 }}><label htmlFor="im">Work orders</label><textarea id="im" value={text} onChange={(e) => setText(e.target.value)} placeholder={example} aria-describedby="im-h" spellCheck={false} /><small id="im-h">Copy the rows from your spreadsheet with the column names, or open a CSV file. We need a field and a product. We also read grower, crop, acres, rate, due, priority, work order, note, latitude and longitude.</small></p>
      <p data-part="field" style={{ margin: 0 }}><label htmlFor="im-f">Or open a CSV file</label><input id="im-f" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 2e6) { setError("That file is over 2 MB."); return; } setText(await f.text()); }} /></p>
      <p role="alert">{error}</p><p role="status">{note}</p>
      <div className="row"><button type="button" className="main" disabled={!text.trim()} onClick={read}>Read the list</button><button type="button" className="link" onClick={() => setText(example)}>Show an example</button></div>
    </div>
  );
  return (
    <div>
      <p>{lines.length} jobs read.{unknown.length > 0 && ` We did not use these columns: ${unknown.join(", ")}.`} Check each line, then add them.</p>
      <ul className="items">{lines.map((l, i) => (
        <li key={l.line} className="item brief" style={{ opacity: l.skip ? 0.6 : 1 }}>
          <h3>Line {l.line}: {l.field || "no field name"}{l.number && `, ${l.number}`}</h3>
          {!l.skip && wrong(l).map((w) => <p key={w} className="small" style={{ color: "var(--stop-ink)" }}>{w}</p>)}
          {!l.skip && <div className="cols">
            <p data-part="field"><label htmlFor={`f${i}`}>Field</label><select id={`f${i}`} value={l.fieldId} onChange={(e) => set(i, { fieldId: e.target.value })}><option value="">Choose</option>{canMake(l) && <option value="new">Add {l.field} as a new field</option>}{fields.map((f) => <option key={f.id} value={f.id}>{f.name}{f.grower && `, ${f.grower}`}</option>)}</select></p>
            {l.productIds.map((id, n) => <p key={n} data-part="field"><label htmlFor={`p${i}-${n}`}>Product: {l.products[n]}</label><select id={`p${i}-${n}`} value={id} onChange={(e) => set(i, { productIds: l.productIds.map((x, m) => (m === n ? e.target.value : x)) })}><option value="">Choose</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></p>)}
            <p data-part="field"><label htmlFor={`a${i}`}>Acres</label><input id={`a${i}`} type="number" step="any" min="0.1" value={l.acres} onChange={(e) => set(i, { acres: e.target.value })} /></p>
          </div>}
          <label className="tick"><input type="checkbox" checked={l.skip} onChange={(e) => set(i, { skip: e.target.checked })} /> Leave this line out</label>
        </li>
      ))}</ul>
      <p role="alert">{error}</p>
      <div className="row"><button type="button" className="main" disabled={!ready || busy} onClick={async () => { if (await act(async () => { const r = await send<{ jobs: number; fields: number }>("/api/jobs/import", body()); return `Added ${r.jobs} ${r.jobs === 1 ? "job" : "jobs"}${r.fields ? ` and ${r.fields} new ${r.fields === 1 ? "field" : "fields"}` : ""}. Open the board and plan.`; })) { setLines(null); setText(""); } }}>Add {use.length} jobs</button><button type="button" onClick={() => setLines(null)}>Back to the list</button>{!ready && <small>Fix the lines marked in red first, or leave them out.</small>}</div>
    </div>
  );
}
