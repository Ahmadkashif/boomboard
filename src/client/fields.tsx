"use client";
import { type FormEvent, useState } from "react";
import { readFields, type RoughField } from "@/engine/import";
import { compass } from "@/engine/place";
import type { Neighbor } from "@/engine/types";
import type { FieldView } from "@/product/model";
import { directions } from "./board";
import { FieldMap } from "./map";
import { send } from "./send";
import { useAct } from "./use-act";

const kinds = { sensitive: "A crop or site this could hurt", homes: "Homes, a school or people", other: "Something else" };

function FieldForm({ field, done }: { field?: FieldView; done: () => void }) {
  const { act, busy, error, note, setError } = useAct();
  const [around, setAround] = useState<Neighbor[]>(field?.neighbors ?? []), [place, setPlace] = useState({ lat: field ? String(field.lat) : "", lon: field ? String(field.lon) : "" });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, v = Object.fromEntries(new FormData(form)), moved = field && (+place.lat !== field.lat || +place.lon !== field.lon);
    if (await act(async () => { await send(field ? `/api/fields/${field.id}` : "/api/fields", { ...v, ...place, neighbors: around, boundary: moved ? null : (field?.boundary ?? null) }, field ? "PATCH" : "POST"); return field ? "Saved." : "Field added."; })) { if (field) done(); else { form.reset(); setAround([]); setPlace({ lat: "", lon: "" }); } }
  }
  const change = (i: number, c: Partial<Neighbor>) => setAround(around.map((n, k) => (k === i ? { ...n, ...c } : n)));
  return (
    <form onSubmit={submit}>
      <p data-part="field"><label htmlFor="f-n">Field name</label><input id="f-n" name="name" required maxLength={120} defaultValue={field?.name} /></p>
      <div className="cols">
        <p data-part="field"><label htmlFor="f-g">Grower</label><input id="f-g" name="grower" maxLength={120} defaultValue={field?.grower} /></p>
        <p data-part="field"><label htmlFor="f-c">Crop</label><input id="f-c" name="crop" required maxLength={60} defaultValue={field?.crop} list="crops" /></p>
        <p data-part="field"><label htmlFor="f-a">Acres</label><input id="f-a" name="acres" type="number" step="any" min="0.1" required defaultValue={field?.acres} /></p>
      </div>
      <datalist id="crops">{["Corn", "Soybeans", "DT soybeans", "Wheat", "Cotton", "Alfalfa", "Sorghum"].map((c) => <option key={c} value={c} />)}</datalist>
      <div className="cols">
        <p data-part="field"><label htmlFor="f-la">Latitude</label><input id="f-la" inputMode="text" required value={place.lat} onChange={(e) => { const two = /^\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*$/.exec(e.target.value); setPlace(two ? { lat: two[1], lon: two[2] } : { ...place, lat: e.target.value }); }} /></p>
        <p data-part="field"><label htmlFor="f-lo">Longitude</label><input id="f-lo" required value={place.lon} onChange={(e) => setPlace({ ...place, lon: e.target.value })} /></p>
      </div>
      <p className="small">Paste both numbers from a map app into the first box. <button type="button" className="link" onClick={() => navigator.geolocation?.getCurrentPosition((p) => setPlace({ lat: p.coords.latitude.toFixed(5), lon: p.coords.longitude.toFixed(5) }), () => setError("Your device did not share its location. Type the numbers instead."))}>I am standing in it now</button></p>
      <fieldset><legend>Who and what is around it</legend>
        {around.map((n, i) => <div key={i} className="cols" style={{ marginBottom: ".6rem" }}>
          <p data-part="field"><label htmlFor={`n${i}`}>What is there</label><input id={`n${i}`} required maxLength={80} value={n.name} onChange={(e) => change(i, { name: e.target.value })} /></p>
          <p data-part="field"><label htmlFor={`d${i}`}>Which side</label><select id={`d${i}`} value={directions.indexOf(compass(n.bearing)) * 45} onChange={(e) => change(i, { bearing: +e.target.value })}>{directions.map((d, k) => <option key={d} value={k * 45}>{d}</option>)}</select></p>
          <p data-part="field"><label htmlFor={`k${i}`}>Kind</label><select id={`k${i}`} value={n.kind} onChange={(e) => change(i, { kind: e.target.value as Neighbor["kind"] })}>{Object.entries(kinds).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></p>
          <button type="button" onClick={() => setAround(around.filter((_, k) => k !== i))}>Remove</button>
        </div>)}
        {around.length < 16 && <button type="button" onClick={() => setAround([...around, { name: "", bearing: 0, kind: "sensitive" }])}>Add a neighbor</button>}
      </fieldset>
      <p role="alert">{error}</p><p role="status">{note}</p>
      <div className="row"><button type="submit" disabled={busy}>{field ? "Save field" : "Add field"}</button>{field && <button type="button" onClick={done}>Close</button>}</div>
    </form>
  );
}

function ImportFields() {
  const { act, busy, error, note, setError } = useAct(), [found, setFound] = useState<{ fields: RoughField[]; problems: string[] } | null>(null), [crop, setCrop] = useState("");
  const missing = found?.fields.filter((f) => !f.crop).length ?? 0;
  return (
    <div>
      <p data-part="field"><label htmlFor="gj">Open a GeoJSON or CSV file</label><input id="gj" type="file" accept=".geojson,.json,.csv,application/geo+json,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; setFound(null); setError(""); if (!f) return; if (f.size > 15e6) { setError("That file is over 15 MB. Export fewer fields at a time."); return; } const r = readFields(await f.text()); if (r.fields.length) setFound(r); else setError(r.problems[0] ?? "There are no fields in this file."); }} /><small>GeoJSON brings the outline. A CSV needs name, latitude, longitude and acres. Most farm software can export one of them.</small></p>
      <p role="alert">{error}</p><p role="status">{note}</p>
      {found && <>
        <FieldMap spots={found.fields.map((f, i) => ({ ...f, id: String(i) }))} height={300} />
        <p style={{ marginTop: ".8rem" }}>{found.fields.length} fields, {Math.round(found.fields.reduce((a, f) => a + f.acres, 0))} acres.</p>
        {found.problems.length > 0 && <ul>{found.problems.slice(0, 20).map((p) => <li key={p}>{p}</li>)}</ul>}
        {missing > 0 && <p data-part="field"><label htmlFor="ic">Crop for the {missing} fields without one</label><input id="ic" value={crop} onChange={(e) => setCrop(e.target.value)} maxLength={60} /></p>}
        <div className="row"><button type="button" className="main" disabled={busy || (missing > 0 && !crop.trim())} onClick={async () => { if (await act(async () => { const all = found.fields.map((f) => ({ ...f, crop: f.crop || crop, acres: Math.max(0.1, f.acres) })); for (let i = 0; i < all.length; i += 100) await send("/api/fields/import", { fields: all.slice(i, i + 100) }); return `Added ${all.length} fields.`; })) setFound(null); }}>Add {found.fields.length} fields</button><button type="button" onClick={() => setFound(null)}>Don&apos;t add them</button></div>
      </>}
    </div>
  );
}

export function Fields({ fields, base }: { fields: FieldView[]; base?: { lat: number; lon: number; name: string } }) {
  const { act, busy, error, note } = useAct(), [edit, setEdit] = useState<string | null>(null), [find, setFind] = useState("");
  const list = fields.filter((f) => `${f.name} ${f.grower} ${f.crop}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <div className="two">
      <div>
        {fields.length > 8 && <p data-part="field" style={{ maxWidth: "20rem" }}><label htmlFor="ff">Find a field</label><input id="ff" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></p>}
        <p role="alert">{error}</p><p role="status">{note}</p>
        {!fields.length && <p>No fields yet. Add one here, or open a file from your farm software.</p>}
        <ul className="items">{list.map((f) => (
          <li key={f.id} className="item brief">
            <h3>{f.name}</h3>
            {edit === f.id ? <FieldForm field={f} done={() => setEdit(null)} /> : <>
              <p>{[f.grower, `${f.acres} acres`, f.crop].filter(Boolean).join(", ")}.{f.neighbors.length > 0 && ` Around it: ${f.neighbors.map((n) => `${n.name} to the ${compass(n.bearing)}`).join(", ")}.`}</p>
              <div className="row"><button type="button" onClick={() => setEdit(f.id)}>Change</button><button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/fields/${f.id}`, {}, "DELETE"); return `${f.name} is deleted.`; })}>Delete</button></div>
            </>}
          </li>
        ))}</ul>
      </div>
      <aside>
        {fields.length > 0 && <FieldMap spots={list} base={base} selected={edit ?? undefined} onSelect={setEdit} />}
        <div className="panel" style={{ marginTop: "1rem" }}><h2>Add a field</h2><FieldForm done={() => {}} /></div>
        <div className="panel"><h2>Bring in many fields</h2><ImportFields /></div>
      </aside>
    </div>
  );
}
