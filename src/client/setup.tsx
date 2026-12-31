"use client";
import { type FormEvent, useState } from "react";
import type { BranchRow } from "@/product/model";
import { send } from "./send";
import { useAct } from "./use-act";

const zones = ["America/New_York", "America/Detroit", "America/Indiana/Indianapolis", "America/Chicago", "America/Denver", "America/Phoenix", "America/Boise", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];

export function Setup({ branch }: { branch: Omit<BranchRow, "workspace_id"> | null }) {
  const { act, busy, error, note, setError } = useAct();
  const [at, setAt] = useState({ lat: branch ? String(branch.lat) : "", lon: branch ? String(branch.lon) : "" }), [place, setPlace] = useState(branch?.place ?? ""), [zone, setZone] = useState(branch?.time_zone ?? "America/Chicago"), [found, setFound] = useState("");
  const look = async (p = at) => { setFound(""); await act(async () => { const r = await send<{ place: string; timeZone: string }>("/api/place", p); setPlace((x) => x || r.place); setZone(r.timeZone); setFound(r.place); }); };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    if (await act(async () => { await send("/api/branch", { ...v, ...at, place, time_zone: zone }, "PUT"); return "Saved."; }) && !branch) window.location.assign("/app");
  }
  const n = (label: string, name: keyof BranchRow, unit: string, d: number, min: number, max: number, hint?: string) => <p data-part="field"><label htmlFor={name}>{label}, {unit}</label><input id={name} name={name} type="number" min={min} max={max} step="any" required defaultValue={(branch?.[name as keyof typeof branch] as number) ?? d} />{hint && <small>{hint}</small>}</p>;
  return (
    <form onSubmit={submit}>
      <h2 style={{ margin: 0 }}>Where do the rigs start from?</h2>
      <div className="cols">
        <p data-part="field"><label htmlFor="b-la">Latitude</label><input id="b-la" required value={at.lat} onChange={(e) => { const two = /^\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*$/.exec(e.target.value); setAt(two ? { lat: two[1], lon: two[2] } : { ...at, lat: e.target.value }); }} /></p>
        <p data-part="field"><label htmlFor="b-lo">Longitude</label><input id="b-lo" required value={at.lon} onChange={(e) => setAt({ ...at, lon: e.target.value })} /></p>
      </div>
      <p className="small">Paste both numbers from a map app into the first box, or <button type="button" className="link" onClick={() => navigator.geolocation?.getCurrentPosition((p) => { const x = { lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) }; setAt(x); void look(x); }, () => setError("Your device did not share its location. Type the numbers instead."))}>use where I am now</button>.</p>
      <div><button type="button" disabled={busy || !at.lat || !at.lon} onClick={() => look()}>Check the place</button></div>
      {found && <p role="status">The nearest town is <strong>{found}</strong>. If that is wrong, check the numbers.</p>}
      <div className="cols">
        <p data-part="field"><label htmlFor="b-p">Name of the place</label><input id="b-p" maxLength={120} required value={place} onChange={(e) => setPlace(e.target.value)} /></p>
        <p data-part="field"><label htmlFor="b-z">Time zone</label><select id="b-z" value={zone} onChange={(e) => setZone(e.target.value)}>{[...new Set([...zones, zone])].map((z) => <option key={z} value={z}>{z.split("/").slice(1).join(", ").replaceAll("_", " ")}</option>)}</select></p>
      </div>
      <p data-part="field"><label htmlFor="alert_email">Tell this address when a new forecast breaks the plan</label><input id="alert_email" name="alert_email" type="email" defaultValue={branch?.alert_email} /><small>Leave it empty for no messages.</small></p>
      <details open={!!branch}><summary>How your rigs work</summary><div className="cols" style={{ paddingTop: ".5rem", alignItems: "start" }}>
        {n("Road speed", "road_mph", "mph", 30, 5, 60)}{n("Loading and setting up", "load_minutes", "minutes", 20, 0, 240)}{n("Tank clean-out", "clean_minutes", "minutes", 45, 0, 480)}
        {n("Count it as rain from", "rain_chance", "% chance", 50, 5, 100)}{n("Downwind, each side", "downwind_angle", "degrees", 45, 10, 90, "How far off straight downwind a neighbor still counts.")}
      </div></details>
      <p role="alert">{error}</p><p role="status">{note}</p>
      <button type="submit" disabled={busy}>{branch ? "Save" : "Save and go on"}</button>
    </form>
  );
}

export function Correct({ id }: { id: string }) {
  const { act, busy, error, note } = useAct(), [text, setText] = useState("");
  return <details><summary>Add a correction</summary><div style={{ display: "grid", gap: ".5rem", maxWidth: "34rem" }}><p data-part="field" style={{ margin: 0 }}><label htmlFor={`k-${id}`}>What was wrong, and what is right?</label><textarea id={`k-${id}`} style={{ minHeight: "4rem" }} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /><small>The record stays as it was. Your note is added under it with your name.</small></p><div><button type="button" disabled={busy || text.trim().length < 3} onClick={async () => { if (await act(async () => { await send(`/api/records/${id}`, { text }); return "Added."; })) setText(""); }}>Add correction</button></div><p role="alert">{error}</p><p role="status">{note}</p></div></details>;
}
