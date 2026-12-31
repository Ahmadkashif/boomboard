"use client";
import { type FormEvent, useState } from "react";
import type { Limits } from "@/engine/types";
import type { ProductView } from "@/product/model";
import { send } from "./send";
import { useAct } from "./use-act";

const rules: { key: keyof Limits; name: string; unit?: string }[] = [
  { key: "windMin", name: "Lowest wind", unit: "mph" }, { key: "windMax", name: "Highest wind", unit: "mph" }, { key: "tempMax", name: "Don't spray at or above", unit: "°F" },
  { key: "dayHighMax", name: "Don't spray if the high today or tomorrow is", unit: "°F" }, { key: "dayHighCaution", name: "Extra rule applies from a high of", unit: "°F" }, { key: "noInversion", name: "Not during an inversion" },
  { key: "afterSunrise", name: "Start this long after sunrise", unit: "minutes" }, { key: "beforeSunset", name: "Stop this long before sunset", unit: "minutes" }, { key: "dryHours", name: "No rain for", unit: "hours after" },
  { key: "bufferFt", name: "Downwind buffer", unit: "feet" }, { key: "noSensitiveDownwind", name: "Not with a sensitive neighbor downwind" }, { key: "cleanBefore", name: "Clean the tank before" }, { key: "cleanAfter", name: "Clean the tank after" },
];
export type LabelInfo = { id: string; name: string; maker: string; labelDate: string; seasons: string; read: string; link: string; linkIs: string; note: string };
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function ProductForm({ product: p, kept, files, done }: { product?: ProductView; /** Whom to ask when it was sprayed and this person is not an owner */ kept?: string; files: { id: string; name: string }[]; done: () => void }) {
  const { act, busy, error, note } = useAct();
  const [on, setOn] = useState<Set<string>>(new Set(Object.keys(p?.limits ?? {})));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, d = new FormData(form), v = (k: string) => String(d.get(k) ?? "").trim();
    const limits = Object.fromEntries(rules.filter((r) => on.has(r.key)).map((r) => [r.key, { value: r.unit ? +v(`${r.key}-v`) : true, source: { quote: v(`${r.key}-q`), place: v(`${r.key}-p`) } }]));
    if (await act(async () => {
      let file_id = kept && p?.fileId ? p.fileId : v("file_id") || null;
      const file = d.get("file");
      if (file instanceof File && file.size) { const up = new FormData(); up.set("file", file); file_id = (await send<{ file: { id: string } }>("/api/files", up)).file.id; }
      await send(p ? `/api/products/${p.id}` : "/api/products", { name: v("name"), reg_no: v("reg_no"), label_date: v("label_date"), label_link: v("label_link"), file_id, limits, hurts: lines(v("hurts")), checks: lines(v("checks")) }, p ? "PATCH" : "POST");
      return p ? "Saved. Plan again to use the change." : "Product added.";
    })) { if (p) done(); else { form.reset(); setOn(new Set()); } }
  }
  return (
    <form onSubmit={submit} style={{ maxWidth: "46rem" }}>
      <div className="cols">
        <p data-part="field"><label htmlFor="p-n">Product name</label><input id="p-n" name="name" required maxLength={120} defaultValue={p?.name} /></p>
        <p data-part="field"><label htmlFor="p-r">EPA registration number</label><input id="p-r" name="reg_no" maxLength={60} defaultValue={p?.regNo} /></p>
        <p data-part="field"><label htmlFor="p-d">Date on the label</label><input id="p-d" name="label_date" maxLength={30} defaultValue={p?.labelDate} /></p>
      </div>
      <fieldset><legend>Limits on the label</legend>
        <p className="small">Tick each limit the label sets. Copy its exact words, so everyone can see where the number came from. Tank mixes follow the strictest.</p>
        {rules.map((r) => {
          const old = p?.limits[r.key];
          return (
            <div key={r.key}>
              <label className="tick"><input type="checkbox" checked={on.has(r.key)} onChange={(e) => { const n = new Set(on); if (e.target.checked) n.add(r.key); else n.delete(r.key); setOn(n); }} /> {r.name}</label>
              {on.has(r.key) && <div style={{ display: "grid", gap: ".5rem", padding: "0 0 1rem 2rem" }}>
                <div className="cols">
                  {r.unit && <p data-part="field"><label htmlFor={`${r.key}-v`}>Number, {r.unit}</label><input id={`${r.key}-v`} name={`${r.key}-v`} type="number" step="any" required defaultValue={typeof old?.value === "number" ? old.value : ""} aria-label={`${r.name}, ${r.unit}`} /></p>}
                  <p data-part="field"><label htmlFor={`${r.key}-p`}>Page or section</label><input id={`${r.key}-p`} name={`${r.key}-p`} maxLength={200} defaultValue={old?.source.place} aria-label={`${r.name}, page or section`} /></p>
                </div>
                <p data-part="field"><label htmlFor={`${r.key}-q`}>The label&apos;s words</label><textarea id={`${r.key}-q`} name={`${r.key}-q`} maxLength={600} style={{ minHeight: "4rem" }} defaultValue={old?.source.quote} aria-label={`${r.name}, the label's words`} /></p>
              </div>}
            </div>
          );
        })}
      </fieldset>
      <p data-part="field"><label htmlFor="p-h">Crops that traces in the tank could hurt, one a line</label><textarea id="p-h" name="hurts" style={{ minHeight: "4rem" }} defaultValue={p?.hurts.join("\n")} /></p>
      <p data-part="field"><label htmlFor="p-c">What the operator must tick before starting, one a line</label><textarea id="p-c" name="checks" defaultValue={p?.checks.join("\n")} /></p>
      <p data-part="field"><label htmlFor="p-l">Link to the label</label><input id="p-l" name="label_link" type="url" defaultValue={p?.labelLink} /></p>
      {kept && p?.fileId ? <p>This product was sprayed, so its label file stays. {kept}</p> : <div className="cols">
        <p data-part="field"><label htmlFor="p-f">Label file, PDF or photo</label><input id="p-f" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" /></p>
        {files.length > 0 && <p data-part="field"><label htmlFor="p-o">Or one you already uploaded</label><select id="p-o" name="file_id" defaultValue={p?.fileId ?? ""}><option value="">None</option>{files.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></p>}
      </div>}
      <p role="alert">{error}</p><p role="status">{note}</p>
      <div className="row"><button type="submit" disabled={busy}>{p ? "Save product" : "Add product"}</button>{p && <button type="button" onClick={done}>Close</button>}</div>
    </form>
  );
}

export function Products({ products, kept, ask, files, library }: { products: ProductView[]; /** Products this person can't delete, and whom to ask */ kept: string[]; ask: [string, string]; files: { id: string; name: string }[]; library: LabelInfo[] }) {
  const { act, busy, error, note } = useAct(), [edit, setEdit] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null);
  const fresh = library.filter((l) => !products.some((p) => p.regNo === l.id));
  return (
    <>
      <p role="alert">{error}</p><p role="status">{note}</p>
      {!products.length && <p>No products yet. Start from a label we have read, or type the limits from your own.</p>}
      <ul className="items">{products.map((p) => (
        <li key={p.id} className="item">
          <h2>{p.name}</h2>
          {edit === p.id ? <ProductForm product={p} kept={kept.includes(p.id) ? ask[1] : undefined} files={files} done={() => setEdit(null)} /> : <>
            <p>{[p.regNo && `EPA Reg. No. ${p.regNo}`, p.labelDate && `label dated ${p.labelDate}`].filter(Boolean).join(", ")} {p.labelLink && <a href={p.labelLink} rel="noreferrer" target="_blank">Read the label</a>} {p.fileId && <a href={`/api/files/${p.fileId}`} download>Download your copy</a>}</p>
            {Object.keys(p.limits).length ? <details><summary>{Object.keys(p.limits).length} limits{p.checks.length > 0 && `, ${p.checks.length} things to tick`}</summary>
              <div className="scroll"><table><thead><tr><th scope="col">Limit</th><th scope="col">The label&apos;s words</th></tr></thead><tbody>{rules.filter((r) => p.limits[r.key]).map((r) => { const x = p.limits[r.key]!; return <tr key={r.key}><td>{r.name}{r.unit && ` ${x.value} ${r.unit}`}</td><td>{x.source.quote || "Not entered"} <small>{x.source.place}</small></td></tr>; })}</tbody></table></div>
              {p.checks.length > 0 && <><h3>The operator ticks before starting</h3><ul>{p.checks.map((c) => <li key={c}>{c}</li>)}</ul></>}
              {p.hurts.length > 0 && <p>Traces could hurt: {p.hurts.join(", ")}.</p>}
            </details> : <p><strong>No limits entered, so the board can&apos;t check this product.</strong></p>}
            <div className="row"><button type="button" onClick={() => setEdit(p.id)}>Change</button>{kept.includes(p.id) ? null : sure === p.id ? <span className="row" role="group" aria-label={`Delete ${p.name}?`}>This deletes {p.name}, its limits{p.fileId && " and its label file"}. Spray records stay. <button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/products/${p.id}`, {}, "DELETE"); return `${p.name} is deleted.`; })}>Yes, delete it</button><button type="button" autoFocus onClick={() => setSure(null)}>Keep it</button></span> : <button type="button" disabled={busy} onClick={() => setSure(p.id)}>Delete</button>}</div>
            {kept.includes(p.id) && <p className="small">This product was sprayed. {ask[0]}</p>}
          </>}
        </li>
      ))}</ul>
      {fresh.length > 0 && <section className="sec"><h2>Labels we have read</h2><ul className="items">{fresh.map((l) => <li key={l.id} className="item"><h3>{l.name}, {l.maker}</h3><p>EPA Reg. No. {l.id}, label dated {l.labelDate}, for {l.seasons}. Read by us on {l.read}. <a href={l.link} target="_blank" rel="noreferrer">{l.linkIs}</a></p><p>Check it against the label on your jug and your state&apos;s own rules before you use it. You can change any number.</p><button type="button" disabled={busy} onClick={() => act(async () => { await send("/api/products", { from: l.id }); return `${l.name} is on your list. Check each limit against your label.`; })}>Add {l.name}</button></li>)}</ul></section>}
      <section className="sec panel"><h2>Add a product from your label</h2><ProductForm files={files} done={() => {}} /></section>
    </>
  );
}
