"use client";
import { type FormEvent, useState } from "react";
import type { RigView } from "@/product/model";
import { ShareLink } from "./account-forms";
import { rigColours } from "./boom";
import { send } from "./send";
import { useAct } from "./use-act";

type Link = { url: string; expiresAt: string; openedAt: string | null } | null;
const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);

function RigForm({ rig, done }: { rig?: RigView; done: () => void }) {
  const { act, busy, error, note } = useAct();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, v = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await act(async () => { await send(rig ? `/api/rigs/${rig.id}` : "/api/rigs", { ...v, day_start: mins(v.day_start), day_end: mins(v.day_end), off: v.off === "on" }, rig ? "PATCH" : "POST"); return rig ? "Saved." : "Rig added. Send its link to the operator's phone."; })) { if (rig) done(); else form.reset(); }
  }
  return (
    <form onSubmit={submit}>
      <div className="cols">
        <p data-part="field"><label htmlFor="r-n">Rig name</label><input id="r-n" name="name" required maxLength={60} defaultValue={rig?.name} /></p>
        <p data-part="field"><label htmlFor="r-o">Operator</label><input id="r-o" name="operator" maxLength={100} defaultValue={rig?.operator} /></p>
        <p data-part="field"><label htmlFor="r-p">Phone</label><input id="r-p" name="phone" type="tel" maxLength={40} defaultValue={rig?.phone} /></p>
      </div>
      <div className="cols">
        <p data-part="field"><label htmlFor="r-a">Acres an hour while spraying</label><input id="r-a" name="acres_per_hour" type="number" min={1} max={400} step="any" required defaultValue={rig?.acresPerHour ?? 70} /></p>
        <p data-part="field"><label htmlFor="r-s">Day starts</label><input id="r-s" name="day_start" type="time" step={900} required defaultValue={time(rig?.dayStart ?? 360)} /></p>
        <p data-part="field"><label htmlFor="r-e">Day ends</label><input id="r-e" name="day_end" type="time" step={900} required defaultValue={time(rig?.dayEnd ?? 1200)} /></p>
      </div>
      <label className="tick"><input type="checkbox" name="off" defaultChecked={rig?.off} /> Not working today</label>
      <p role="alert">{error}</p><p role="status">{note}</p>
      <div className="row"><button type="submit" disabled={busy}>{rig ? "Save rig" : "Add rig"}</button>{rig && <button type="button" onClick={done}>Close</button>}</div>
    </form>
  );
}

function Tank({ rig, products }: { rig: RigView; products: { id: string; name: string }[] }) {
  const { act, busy, error, note } = useAct(), [how, setHow] = useState(""), [what, setWhat] = useState(rig.tank.productIds);
  return (
    <details><summary>Tank: {rig.tankNames.length ? `${rig.tankNames.join(" + ")}${rig.tank.cleaned ? ", cleaned out since" : ", not cleaned out"}` : "empty and clean"}</summary>
      <div style={{ display: "grid", gap: ".6rem", maxWidth: "34rem" }}>
        {!rig.tank.cleaned && rig.tankNames.length > 0 && <><p data-part="field" style={{ margin: 0 }}><label htmlFor={`c-${rig.id}`}>How was it cleaned out?</label><input id={`c-${rig.id}`} value={how} onChange={(e) => setHow(e.target.value)} maxLength={600} /></p><div><button type="button" disabled={busy || !how.trim()} onClick={() => act(async () => { await send(`/api/rigs/${rig.id}/clean`, { method: how }); return "Clean-out recorded."; })}>Record the clean-out</button></div></>}
        <fieldset><legend>Or say what was last in it</legend>{products.map((p) => <label key={p.id} className="tick"><input type="checkbox" checked={what.includes(p.id)} onChange={(e) => setWhat(e.target.checked ? [...what, p.id] : what.filter((x) => x !== p.id))} /> {p.name}</label>)}</fieldset>
        <div><button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/rigs/${rig.id}/clean`, { tank: what, cleaned: false }); return "Tank set."; })}>Set the tank</button></div>
        <p role="alert" style={{ margin: 0 }}>{error}</p><p role="status" style={{ margin: 0 }}>{note}</p>
      </div>
    </details>
  );
}

export function Rigs({ rigs, links, products }: { rigs: RigView[]; links: Record<string, Link>; products: { id: string; name: string }[] }) {
  const { act, busy, error, note } = useAct(), [edit, setEdit] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null);
  return (
    <>
      <p role="alert">{error}</p><p role="status">{note}</p>
      {!rigs.length && <p>No rigs yet. Add each sprayer you send out.</p>}
      <ul className="items">{rigs.map((r, i) => (
        <li key={r.id} className="item" style={{ borderColor: rigColours[i % rigColours.length] }}>
          <h2>{r.name}</h2>
          {edit === r.id ? <RigForm rig={r} done={() => setEdit(null)} /> : <>
            <p>{[r.operator, r.phone, `${r.acresPerHour} acres an hour`, r.off ? "not working today" : ""].filter(Boolean).join(", ")}</p>
            <h3>Link for the cab phone</h3>
            <p className="small">Send this to the operator. It opens {r.name}&apos;s jobs without an account. Anyone with the link can use it, so replace it if a phone is lost.</p>
            <ShareLink key={links[r.id]?.url} kind="rig" id={r.id} link={links[r.id]} />
            <Tank key={`${r.tank.productIds}${r.tank.cleaned}`} rig={r} products={products} />
            <div className="row"><button type="button" onClick={() => setEdit(r.id)}>Change</button>{sure === r.id ? <span className="row" role="group" aria-label={`Delete ${r.name}?`}>Its records stay. <button type="button" disabled={busy} onClick={() => act(async () => { await send(`/api/rigs/${r.id}`, {}, "DELETE"); return `${r.name} is deleted. Plan again.`; })}>Yes, delete {r.name}</button><button type="button" onClick={() => setSure(null)}>Keep it</button></span> : <button type="button" onClick={() => setSure(r.id)}>Delete</button>}</div>
          </>}
        </li>
      ))}</ul>
      <section className="sec panel"><h2>Add a rig</h2><RigForm done={() => {}} /></section>
    </>
  );
}
