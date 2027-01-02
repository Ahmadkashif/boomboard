"use client";
import { type FormEvent, useEffect, useState } from "react";
import { clock, dayOf } from "@/engine/clock";
import type { CabJob, CabState } from "@/product/cab";
import { send } from "./send";

const sides = [[315, "NW"], [0, "N"], [45, "NE"], [90, "E"], [270, "W"], [225, "SW"], [180, "S"], [135, "SE"]] as const;
const words: Record<string, string> = { N: "north", NE: "northeast", E: "east", SE: "southeast", S: "south", SW: "southwest", W: "west", NW: "northwest" };
/** Kept on this phone only, so an operator types a name and license once. */
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(`bb-${k}`) ?? ""; localStorage.setItem(`bb-${k}`, v); } catch { /* private mode */ } return ""; };

function Measured() {
  return (
    <fieldset style={{ display: "grid", gap: ".8rem" }}>
      <legend><h3>What you measure at the field</h3></legend>
      <div className="cols">
        <p data-part="field"><label htmlFor="w">Wind, mph</label><input id="w" name="wind" type="number" step="any" min={0} max={60} inputMode="decimal" required /></p>
        <p data-part="field"><label htmlFor="t">Temperature, °F</label><input id="t" name="temp" type="number" step="any" min={-20} max={130} inputMode="decimal" required /></p>
      </div>
      <fieldset><legend>Wind blows from the</legend><div className="sides">{sides.map(([d, n]) => <label key={d}><input type="radio" name="from" value={d} required aria-label={words[n]} />{n}</label>)}</div></fieldset>
      <fieldset><legend>Signs of an inversion?</legend><p className="small" style={{ margin: 0 }}>Fog or dew, smoke or dust that hangs in a flat layer, clear sky with little wind near sunrise or sunset.</p>
        <label className="tick"><input type="radio" name="inv" value="no" required /> No, none that I can see</label><label className="tick"><input type="radio" name="inv" value="yes" /> Yes</label></fieldset>
    </fieldset>
  );
}
const reading = (d: FormData) => ({ wind: d.get("wind"), temp: d.get("temp"), from: d.get("from"), inversionSeen: d.get("inv") === "yes" });

export function Cab({ token, first }: { token: string; first: CabState }) {
  const [s, setS] = useState(first), [open, setOpen] = useState<string | null>(null), [mode, setMode] = useState<"" | "reading" | "finish" | "clean" | "hold">(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [warn, setWarn] = useState<string[]>([]), [note, setNote] = useState("");
  const [me, setMe] = useState({ name: "", license: "", nozzle: "" });
  // The phone's own storage can only be read after the page loads.
  useEffect(() => { setMe({ name: keep("name") || first.operator, license: keep("license"), nozzle: keep("nozzle") }); }, [first.operator]);
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible" && !open && !mode) window.location.reload(); }, 300000); return () => clearInterval(t); }, [open, mode]);
  const tz = s.timeZone, day = (t: number) => (dayOf(t, tz) === dayOf(s.now, tz) ? "" : `${new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: tz }).format(t)} `);
  async function act(body: object, said: string) {
    if (busy) return;
    setBusy(true); setError(""); setWarn([]); setNote("");
    try {
      const r = await send<{ cab: CabState; warn?: string[] }>(`/api/shared/${token}`, body);
      setS(r.cab); setWarn(r.warn ?? []); setOpen(null); setMode(""); setNote(r.warn?.length ? "" : said); window.scrollTo(0, 0);
    } catch (e) { setError(`${(e as Error).message}${/reach the server/.test((e as Error).message) ? " What you typed is still here." : ""}`); } finally { setBusy(false); }
  }
  const form = (fn: (d: FormData) => [object, string]) => (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void act(...fn(new FormData(e.currentTarget))); };
  const wrong = <div role="alert">{error && <div className="warn"><p>{error}</p></div>}</div>;
  const kids = (c: string, set: (v: string) => void, label: string, id: string, extra = {}) => <p data-part="field"><label htmlFor={id}>{label}</label><input id={id} required value={c} onChange={(e) => set(e.target.value)} {...extra} /></p>;

  const start = (j: CabJob) => (
    <form onSubmit={form((d) => { keep("name", me.name); keep("license", me.license); keep("nozzle", me.nozzle); return [{ type: "start", jobId: j.id, operator: me.name, license: me.license, nozzle: me.nozzle, checked: d.getAll("check"), reading: reading(d) }, `Started ${j.field}.`]; })} style={{ marginTop: "1rem" }}>
      <Measured />
      {j.checks.length > 0 && <fieldset><legend><h3>Check before you start</h3></legend>{j.checks.map((c) => <label key={c} className="tick"><input type="checkbox" name="check" value={c} required /> <span>{c}</span></label>)}</fieldset>}
      <h3 style={{ margin: 0 }}>For the record</h3>
      {kids(me.name, (name) => setMe({ ...me, name }), "Your name", "nm", { autoComplete: "name", maxLength: 100 })}
      {kids(me.license, (license) => setMe({ ...me, license }), "Applicator license number", "li", { maxLength: 60 })}
      {kids(me.nozzle, (nozzle) => setMe({ ...me, nozzle }), "Nozzle and pressure", "nz", { required: false, maxLength: 120 })}
      {wrong}
      <button type="submit" disabled={busy}>{busy ? "Checking" : "Check and start spraying"}</button>
      <p className="small">You decide go or no-go. This checks your numbers against the limits your office entered from the label.</p>
      <button type="button" onClick={() => { setOpen(null); setError(""); }}>Back</button>
    </form>
  );

  return (
    <>
      <header className="cab-head"><h1>{s.rig}</h1><p>{s.branch}{s.planMade && `. Plan from ${day(s.planMade)}${clock(s.planMade, tz)}, ${s.planBy}`}</p></header>
      {s.sample && <p className="band">Sample data and made-up weather. Don&apos;t spray by this.</p>}
      <main className="cab" id="main">
        {warn.length > 0 && <div className="warn" role="alert"><h2>Outside the limits</h2>{warn.map((w) => <p key={w}>{w}</p>)}<p>The reading is on the record. Stop and call the office if you can&apos;t get back inside.</p></div>}
        <p role="status" style={{ marginTop: "1rem" }}>{note}</p>

        {s.spraying && <section className="item" style={{ borderColor: "var(--blue)" }} aria-labelledby="sp">
          <h2 id="sp">Spraying {s.spraying.field}</h2>
          <p>{s.spraying.acres} acres of {s.spraying.crop}, since {clock(s.spraying.started, tz)}.</p>
          {s.spraying.limits.length > 0 && <ul>{s.spraying.limits.map((l) => <li key={l}>{l}</li>)}</ul>}
          <p>Last reading {clock(s.spraying.readings.at(-1)!.at, tz)}: {s.spraying.readings.at(-1)!.wind} mph, {s.spraying.readings.at(-1)!.temp} °F.</p>
          {mode === "" && <div style={{ display: "grid", gap: ".6rem" }}><button type="button" className="main" onClick={() => setMode("reading")}>Add a weather reading</button><button type="button" onClick={() => setMode("finish")}>Finish or stop</button></div>}
          {mode === "reading" && <form onSubmit={form((d) => [{ type: "reading", reading: reading(d) }, "Reading saved. Still inside the limits."])}><Measured />{wrong}<button type="submit" disabled={busy}>Save reading</button><button type="button" onClick={() => setMode("")}>Back</button></form>}
          {mode === "finish" && <form onSubmit={form((d) => [{ type: "finish", acres: d.get("acres"), why: d.get("why") }, "Saved to the record."])}>
            <p data-part="field"><label htmlFor="ac">Acres you sprayed</label><input id="ac" name="acres" type="number" step="any" min={0} inputMode="decimal" required defaultValue={s.spraying.acres} /></p>
            <p data-part="field"><label htmlFor="wy">If you stopped early, say why</label><input id="wy" name="why" maxLength={300} /></p>{wrong}
            <button type="submit" disabled={busy}>Save and close the field</button><button type="button" onClick={() => setMode("")}>Back</button></form>}
        </section>}

        {!s.jobs.length && !s.spraying && <section className="item"><h2>No jobs for this rig</h2><p>{s.planMade ? "Everything on your plan is done." : "The office has not sent a plan yet."} This page checks again every few minutes.</p></section>}
        {s.jobs.map((j, i) => (
          <section key={j.id} className="item" aria-label={j.field} style={j.broken.length ? { borderColor: "var(--stop)" } : i === 0 && !s.spraying ? { borderColor: "var(--ink)" } : undefined}>
            <h2>{day(j.start)}{clock(j.start, tz)}, {j.field}</h2>
            <p>{[j.grower, `${j.acres} acres`, j.crop, j.number].filter(Boolean).join(", ")}</p>
            <ul>{j.products.map((p) => <li key={p.id}><strong>{p.name}</strong>{j.products.length === 1 && j.rate && `, ${j.rate}`}. {p.limits.join(". ")}{p.limits.length > 0 && "."}</li>)}</ul>
            {j.products.length > 1 && j.rate && <p>Rate: {j.rate}</p>}
            {j.note && <p>Note: {j.note}</p>}
            {j.neighbors.length > 0 && <p>Look out for {j.neighbors.join(", ")}.</p>}
            {j.clean && <div className="warn"><p><strong>Clean out the tank first.</strong> {j.clean}</p></div>}
            {[...j.broken, ...j.tight].slice(0, 4).map((t) => <p key={t} className="small">{t}</p>)}
            {open === j.id ? start(j) : open === `hold-${j.id}` ? <form onSubmit={form((d) => [{ type: "hold", jobId: j.id, why: d.get("why"), minutes: d.get("minutes") }, "The office will see it. They plan around it."])}>
              <p data-part="field"><label htmlFor="hw">What is stopping you?</label><select id="hw" name="why">{["Wind", "Signs of an inversion", "Rain or wet field", "Too hot", "Machine trouble", "Someone or something downwind", "Something else"].map((w) => <option key={w}>{w}</option>)}</select></p>
              <p data-part="field"><label htmlFor="hm">Try again in</label><select id="hm" name="minutes" defaultValue="60"><option value="30">30 minutes</option><option value="60">1 hour</option><option value="180">3 hours</option><option value="720">12 hours</option></select></p>{wrong}
              <button type="submit" disabled={busy}>Tell the office</button><button type="button" onClick={() => setOpen(null)}>Back</button></form>
              : <div style={{ display: "grid", gap: ".6rem" }}>{!s.spraying && <button type="button" className={i === 0 ? "main" : undefined} onClick={() => { setOpen(j.id); setError(""); setMode(""); }}>Start this field</button>}{s.sample ? <button type="button" onClick={() => { setNote("The sample fields are made up, so there is nowhere to drive to. With your own fields, this opens directions on the phone."); window.scrollTo(0, 0); }}>Directions</button> : <a className="button" style={{ minHeight: 56 }} href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat.toFixed(5)},${j.lon.toFixed(5)}`} target="_blank" rel="noreferrer">Directions</a>}<button type="button" className="link" onClick={() => { setOpen(`hold-${j.id}`); setError(""); }}>I can&apos;t start this one</button></div>}
          </section>
        ))}

        {!s.spraying && <section className="item" aria-labelledby="tk"><h2 id="tk">Tank</h2><p>{s.tank.length ? `Last in it: ${s.tank.join(" + ")}. ${s.cleaned ? "Cleaned out since." : "Not cleaned out."}` : "Empty and clean."}</p>
          {mode === "clean" ? <form onSubmit={form((d) => { keep("name", me.name); return [{ type: "clean", by: me.name, method: d.get("method") }, "Clean-out recorded."]; })}>{kids(me.name, (name) => setMe({ ...me, name }), "Your name", "cn")}<p data-part="field"><label htmlFor="mt">How you cleaned it</label><textarea id="mt" name="method" required maxLength={600} style={{ minHeight: "5rem" }} /></p>{wrong}<button type="submit" disabled={busy}>Record the clean-out</button><button type="button" onClick={() => setMode("")}>Back</button></form>
            : s.tank.length > 0 && !s.cleaned && <button type="button" onClick={() => { setMode("clean"); setOpen(null); setError(""); }}>Record a clean-out</button>}</section>}
        {[{ title: "Done today", list: s.done.filter((d) => d.today) }, { title: "Done before midnight", list: s.done.filter((d) => !d.today) }].map(({ title, list }) => list.length > 0 && <section key={title}><h2 style={{ marginTop: "1.5rem" }}>{title}</h2><ul>{list.map((d, i) => <li key={i}>{d.field}, {d.acres} acres, {clock(d.ended!, tz)}</li>)}</ul></section>)}
      </main>
    </>
  );
}
