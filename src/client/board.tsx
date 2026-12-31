"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { say } from "@/engine/changes";
import { at, clock, dayOf, nextDay } from "@/engine/clock";
import { openNow, withReading } from "@/engine/nowcast";
import { compass } from "@/engine/place";
import { Planner } from "@/engine/plan";
import type { Visit } from "@/engine/types";
import { toInput } from "@/product/input";
import type { BoardState, JobView } from "@/product/model";
import { Boom, rigColours } from "./boom";
import { FieldMap } from "./map";
import { send } from "./send";
import { Axis, Key, openTimes, spans, Strip, why, WindLine } from "./strip";

export const directions = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const dayName = (day: string, tz: string) => new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: tz }).format(at(day, 720, tz));
const ago = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };

export function Board({ first }: { first: BoardState }) {
  const [s, setS] = useState(first);
  const [day, setDay] = useState(0);
  const [extra, setExtra] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [keep, setKeep] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [loadedAt, setLoadedAt] = useState(() => first.now);
  const mounted = useRef(0);
  const detail = useRef<HTMLDivElement>(null);
  const tz = s.settings.timeZone, now = loadedAt;

  const load = async () => { const next = await send<BoardState>("/api/plan", undefined, "GET"); setS(next); mounted.current = Date.now(); setLoadedAt(next.now); };
  useEffect(() => {
    mounted.current = Date.now();
    // The clock line moves each minute and the board is read again every four.
    const tick = setInterval(() => setLoadedAt((t) => t + 60000), 60000), read = setInterval(() => { if (document.visibilityState === "visible") load().catch(() => setError("The board could not be refreshed. Check your connection.")); }, 240000);
    return () => { clearInterval(tick); clearInterval(read); };
  }, []);
  const act = async (name: string, work: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(name); setError(""); setNote("");
    try { const said = await work(); await load(); setNote(said ?? ""); } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  };

  const planner = useMemo(() => new Planner(toInput(s, { wind: extra })), [s, extra]);
  const shown = s.draft ?? s.plan, old = s.draft ? s.plan : null;
  const from = at(s.days[day], Math.min(...s.rigs.map((r) => r.dayStart), 360), tz), to = at(s.days[day], Math.max(...s.rigs.map((r) => r.dayEnd), 1200), tz);
  const field = (j: JobView) => s.fields.find((f) => f.id === j.fieldId)!;
  const job = (id: string) => s.jobs.find((j) => j.id === id);
  const colour = (rigId: string) => rigColours[s.rigs.findIndex((r) => r.id === rigId) % rigColours.length];
  const open = s.jobs.filter((j) => j.state === "open");
  const placed = new Map((shown?.visits ?? []).map((v) => [v.jobId, v]));
  const loose = open.filter((j) => !placed.has(j.id));
  const bad = (v: Visit) => { const r = planner.prepared.has(v.jobId) && planner.strip(v.jobId); if (!r) return false; for (let t = v.start; t < v.end; t += r.slot) if (r.state[Math.floor((t - r.from) / r.slot)] === 2) return true; return false; };
  const broken = [...placed.values()].filter((v) => v.end > now && bad(v));
  const hours = Object.values(s.forecasts)[0]?.hours ?? [], near = hours.reduce<(typeof hours)[number] | null>((a, h) => (h.t <= Math.max(now, from) ? h : (a ?? h)), null);
  const pick = (id: string) => { setPicked(id); setTimeout(() => detail.current?.focus(), 0); };
  const today = dayOf(now, tz);

  const line = (j: JobView, rigId?: string) => {
    if (!planner.prepared.has(j.id)) return null;
    const f = field(j), v = placed.get(j.id), o = old?.visits.find((x) => x.jobId === j.id), row = planner.strip(j.id), dirty = v?.steps.some((x) => x.kind === "clean");
    const moved = o && v && (o.start !== v.start || o.rigId !== v.rigId) && o.rigId === rigId;
    const elsewhere = v && (v.start >= to || v.end <= from);
    return (
      <div key={j.id} className={picked === j.id ? "line sel" : "line"}>
        <div className="name"><button type="button" className="link" onClick={() => pick(j.id)} aria-expanded={picked === j.id}>{f.name}</button><small>{v && !elsewhere && <b>{clock(v.start, tz)}, </b>}{elsewhere && <b>{dayOf(v.start, tz) === s.days[0] ? "first day" : "next day"} {clock(v.start, tz)}, </b>}{j.acres} ac {f.crop}, {j.productIds.map((id) => s.products.find((p) => p.id === id)?.name).join(" + ")}{j.pinned && ", locked"}{dirty && ", clean out first"}</small></div>
        <Strip row={row} from={from} to={to} tz={tz} now={now} colour={rigId && colour(rigId)} label={f.name} block={v && { start: v.start, end: v.end, bad: bad(v) }} ghost={moved ? o : undefined} />
      </div>
    );
  };

  return (
    <>
      <div className="top">
        <h1>{s.place || "The board"}</h1>
        <div className="tabs" role="group" aria-label="Day">{s.days.map((d, i) => <button key={d} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>{d === today ? "Today, " : ""}{dayName(d, tz)}</button>)}</div>
        <div className="row">
          <button type="button" className={s.draft ? undefined : "main"} disabled={!!busy || !open.length || s.weather.stale} onClick={() => act("plan", async () => { const r = await send<{ placed: number; left: number; changes: unknown[] }>("/api/plan", {}); setKeep([]); return s.plan && !r.changes.length ? "The best plan is the one you already have." : `Planned ${r.placed} jobs${r.left ? `, ${r.left} left out` : ""}. Check it, then use it.`; })}>{busy === "plan" ? "Planning" : s.plan ? "Plan again" : "Plan the day"}</button>
          <a className="button" href="/api/plan/file" download>Print plan</a>
        </div>
      </div>
      <p role="alert">{error}</p><p role="status">{note}</p>

      <section className="tool" aria-label="Forecast and wind" style={{ marginTop: 0 }}>
        <p>
          {s.weather.fetched === null
            ? <strong>No forecast yet. </strong>
            : s.weather.stale
              ? <strong>The last forecast was read {ago(now - s.weather.fetched)}, which is too old to plan on. </strong>
              : <>{s.weather.source === "nws" ? "US National Weather Service" : "Made-up sample weather"}, issued {clock(s.weather.issued!, tz)}{dayOf(s.weather.issued!, tz) !== today && ` on ${dayName(dayOf(s.weather.issued!, tz), tz)}`}, read {ago(now - s.weather.fetched)}. </>}
          {s.weather.error && <strong>{s.weather.error} We will try again. </strong>}
          <button type="button" className="link" disabled={!!busy} onClick={() => act("forecast", async () => { await send("/api/forecast", {}); return "New forecast read. Plan again to see what should move."; })}>{s.sample ? "Bring in the next sample forecast" : "Read the forecast now"}</button>
        </p>
        <div className="wind">
          <label htmlFor="extra">What if the wind changes?</label>
          <input id="extra" type="range" min={-8} max={12} step={1} value={extra} onChange={(e) => setExtra(+e.target.value)} aria-valuetext={extra ? `${Math.abs(extra)} mph ${extra > 0 ? "more" : "less"} than forecast` : "as forecast"} />
          <output htmlFor="extra">{extra ? `${Math.abs(extra)} mph ${extra > 0 ? "more" : "less"} than forecast. ${broken.length ? `${broken.length} planned ${broken.length === 1 ? "job falls" : "jobs fall"} outside the limits.` : "Every planned job still fits."} ` : broken.length ? `As forecast. ${broken.length} planned ${broken.length === 1 ? "job is" : "jobs are"} outside the limits now. ` : "As forecast. "}{extra !== 0 && <button type="button" className="link" onClick={() => setExtra(0)}>Back to the forecast</button>}</output>
        </div>
        <Boom wind={Math.max(0, (near?.wind ?? 5) + extra)} count={32} />
      </section>

      {s.draft && (
        <section className="panel new" aria-labelledby="new" style={{ marginTop: 0 }}>
          <h2 id="new">{s.plan ? (s.draft.changes.length ? `The new plan moves ${s.draft.changes.length} ${s.draft.changes.length === 1 ? "job" : "jobs"}` : "The new plan moves nothing") : "Your plan is ready to check"}</h2>
          {!s.plan && <p>{s.draft.visits.length} jobs placed{s.draft.left.length ? `, ${s.draft.left.length} left out` : ""}. Cabs see it when you use it.</p>}
          {s.draft.changes.map((c) => (
            <div key={c.jobId} className="change">
              <div><p><strong>{c.text}</strong></p><p className="small">{say(c.reasons.slice(0, 3))}</p></div>
              {c.kind !== "add" && <label className="tick"><input type="checkbox" checked={keep.includes(c.jobId)} onChange={(e) => setKeep(e.target.checked ? [...keep, c.jobId] : keep.filter((x) => x !== c.jobId))} /> Keep it where it was</label>}
            </div>
          ))}
          <div className="row">
            <button type="button" className="main" disabled={!!busy} onClick={() => act("send", async () => { const r = await send<{ sent: number }>(`/api/plan/${s.draft!.id}`, { keep }); setKeep([]); return `Plan sent. ${r.sent} jobs are on the cab phones.`; })}>{busy === "send" ? "Sending" : keep.length ? `Use this plan, keep ${keep.length}` : "Use this plan"}</button>
            <button type="button" disabled={!!busy} onClick={() => act("drop", async () => { await send(`/api/plan/${s.draft!.id}`, undefined, "DELETE"); return "Thrown away. The cabs keep the plan they have."; })}>Throw it away</button>
          </div>
        </section>
      )}

      <div className="two">
        <div>
          <section className="times" aria-label="Rigs and fields" style={{ marginTop: 0 }}>
            <Key />
            <div className="line"><div className="name">Wind, mph</div><WindLine hours={hours} from={from} to={to} tz={tz} extra={extra} /></div>
            <div className="line"><span /><Axis from={from} to={to} tz={tz} /></div>
            {s.rigs.map((r) => {
              const mine = (shown?.visits ?? []).filter((v) => v.rigId === r.id).sort((a, b) => a.start - b.start), doing = s.today.find((x) => x.rigId === r.id && !x.ended);
              return (
                <div key={r.id} style={{ "--rig": colour(r.id) } as React.CSSProperties}>
                  <div className="line rig-line"><h3>{r.name}</h3><small>{r.off ? "Off today" : doing ? `Spraying ${doing.field} since ${clock(doing.started, tz)}` : mine.length ? `${Math.round(mine.reduce((a, v) => a + (job(v.jobId)?.acres ?? 0), 0))} acres, ${Math.round(mine.reduce((a, v) => a + v.miles, 0))} miles${r.operator ? `, ${r.operator}` : ""}` : "Nothing planned"}</small></div>
                  {mine.map((v) => { const j = job(v.jobId); return j && line(j, r.id); })}
                </div>
              );
            })}
            {loose.length > 0 && <><div className="line rig-line"><h3>Not on a rig</h3><small>{loose.length} {loose.length === 1 ? "job" : "jobs"}</small></div>{loose.map((j) => { const l = shown?.left.find((x) => x.jobId === j.id); return <div key={j.id}>{line(j)}{l?.reasons[0] && <p className="line small" style={{ margin: 0, border: 0 }}><span />{l.reasons[0].text}</p>}</div>; })}</>}
          </section>
          {s.today.some((x) => x.ended) && <section aria-labelledby="done"><h2 id="done">Finished today</h2><ul>{s.today.filter((x) => x.ended).map((x, i) => <li key={i}>{x.field}, {x.acres} acres, {clock(x.started, tz)} to {clock(x.ended!, tz)}</li>)}</ul><Link href="/app/records">Open the records</Link></section>}
        </div>

        <aside>
          <div ref={detail} tabIndex={-1}>{picked && job(picked) && planner.prepared.has(picked) && <Detail key={picked} s={s} j={job(picked)!} planner={planner} v={placed.get(picked)} from={from} to={to} act={act} busy={!!busy} close={() => setPicked(null)} />}</div>
          <FieldMap
            spots={open.map((j) => { const f = field(j), v = placed.get(j.id); return { ...f, id: j.id, colour: v && colour(v.rigId), stop: v && bad(v) }; })}
            base={{ ...s.base, name: "Branch" }} selected={picked ?? undefined} onSelect={pick} wind={near ? { from: near.from, mph: Math.max(0, near.wind + extra) } : undefined}
            routes={s.rigs.map((r) => ({ colour: colour(r.id), points: [r, ...(shown?.visits ?? []).filter((v) => v.rigId === r.id && v.start < to && v.end > from).sort((a, b) => a.start - b.start).map((v) => job(v.jobId)).filter((j): j is JobView => !!j).map(field)] })).filter((r) => r.points.length > 1)}
          />
          <OpenNow s={s} now={now} act={act} busy={!!busy} />
        </aside>
      </div>
    </>
  );
}

type Act = (name: string, work: () => Promise<string | void>) => Promise<void>;

function Detail({ s, j, planner, v, from, to, act, busy, close }: { s: BoardState; j: JobView; planner: Planner; v?: Visit; from: number; to: number; act: Act; busy: boolean; close: () => void }) {
  const tz = s.settings.timeZone, f = s.fields.find((x) => x.id === j.fieldId)!, row = planner.strip(j.id), blocks = why(row, from, to);
  const [rig, setRig] = useState(j.pinned?.rigId ?? v?.rigId ?? s.rigs[0]?.id ?? ""), start = j.pinned?.start ?? v?.start ?? s.now;
  const [day, setDay] = useState(dayOf(start, tz)), [time, setTime] = useState(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(start));
  const minutes = +time.slice(0, 2) * 60 + +time.slice(3), t = at(day, minutes, tz), i = Math.floor((t - row.from) / row.slot), off = row.state[i] === 2 ? row.reasonsAt(t) : [];
  const products = s.products.filter((p) => j.productIds.includes(p.id));
  return (
    <section className="panel" aria-labelledby="job" style={{ marginTop: 0 }}>
      <div className="top"><h2 id="job">{f.name}</h2><button type="button" className="link" onClick={close}>Close</button></div>
      <p>{[f.grower, `${j.acres} acres`, f.crop, products.map((p) => p.name).join(" + "), j.rate].filter(Boolean).join(", ")}</p>
      <p><strong>{openTimes(spans(row, from, to), tz) ? `Inside the limits ${openTimes(spans(row, from, to), tz)}.` : "No time inside the limits this day."}</strong>{v && ` Planned ${clock(v.start, tz)} to ${clock(v.end, tz)}${dayOf(v.start, tz) !== dayOf(from, tz) ? ` on ${dayName(dayOf(v.start, tz), tz)}` : ""}.`}</p>
      {j.heldUntil && j.heldUntil > s.now && <p>Held until {clock(j.heldUntil, tz)}: {j.heldWhy}</p>}
      {blocks.length > 0 && <details open><summary>What stands in the way</summary><ul className="plain">{blocks.map((b) => <li key={b.start}><strong>{clock(b.start, tz)} to {clock(b.end, tz)}{b.state === 1 && ", take care"}.</strong> {say(b.reasons)}</li>)}</ul></details>}
      <details><summary>Limits and where they come from</summary>{products.map((p) => <div key={p.id}><h3>{p.name}{p.labelDate && `, label dated ${p.labelDate}`}</h3>{Object.values(p.limits).filter(Boolean).map((r, n) => <blockquote key={n}>{r.source.quote || "No label wording entered"} <small>({r.source.place || "page not given"})</small></blockquote>)}{!Object.keys(p.limits).length && <p>No limits entered. The board can&apos;t check this product.</p>}</div>)}</details>
      <h3>Lock it to a rig and time</h3>
      <div className="cols">
        <p data-part="field"><label htmlFor="lk-r">Rig</label><select id="lk-r" value={rig} onChange={(e) => setRig(e.target.value)}>{s.rigs.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></p>
        <p data-part="field"><label htmlFor="lk-d">Day</label><select id="lk-d" value={day} onChange={(e) => setDay(e.target.value)}>{s.days.map((d) => <option key={d} value={d}>{dayName(d, tz)}</option>)}</select></p>
        <p data-part="field"><label htmlFor="lk-t">Start</label><input id="lk-t" type="time" step={900} value={time} onChange={(e) => e.target.value && setTime(e.target.value)} /></p>
      </div>
      {off.length > 0 && <div className="warn"><p><strong>That start is outside the limits.</strong> {say(off)} You can lock it, and the plan will show it as outside. The cab can&apos;t start until what the operator measures is inside.</p></div>}
      <div className="row">
        <button type="button" disabled={busy || !rig} onClick={() => act("lock", async () => { await send(`/api/jobs/${j.id}`, { pinned: { rigId: rig, start: t } }, "PATCH"); await send("/api/plan", {}); return `${f.name} is locked. The rest was planned around it.`; })}>{j.pinned ? "Move the lock" : "Lock and plan again"}</button>
        {j.pinned && <button type="button" disabled={busy} onClick={() => act("unlock", async () => { await send(`/api/jobs/${j.id}`, { pinned: null }, "PATCH"); await send("/api/plan", {}); return `${f.name} is free to move.`; })}>Unlock</button>}
        <Link href={`/app/jobs?edit=${j.id}`}>Change the job</Link>
      </div>
      {j.pinned && <p className="small">Locked by {j.pinned.by}.</p>}
    </section>
  );
}

/** A rig is free and someone has measured the wind: what could it start right now? */
function OpenNow({ s, now, act, busy }: { s: BoardState; now: number; act: Act; busy: boolean }) {
  const [wind, setWind] = useState(s.reading ? String(s.reading.wind) : ""), [from, setFrom] = useState(s.reading ? directions.indexOf(compass(s.reading.from)) * 45 : 180), [temp, setTemp] = useState(s.reading ? String(s.reading.temp) : "");
  const tz = s.settings.timeZone, planner = s.plan ?? s.draft;
  const idle = s.rigs.filter((r) => !r.off && !s.today.some((x) => x.rigId === r.id && !x.ended) && !planner?.visits.some((v) => v.rigId === r.id && v.start - 15 * 60000 <= now && v.end > now));
  const input = toInput(s), known = wind !== "" && +wind >= 0;
  const forecasts = known ? Object.fromEntries(Object.entries(input.forecasts).map(([k, f]) => [k, withReading(f, { t: now, wind: +wind, from, temp: temp === "" ? undefined : +temp })])) : {};
  return (
    <section className="panel" aria-labelledby="idle">
      <h2 id="idle">What could start now</h2>
      <p>{idle.length ? `${idle.map((r) => r.name).join(", ")} ${idle.length === 1 ? "is" : "are"} free.` : "Every rig is busy."} Enter wind that someone measured, and see which fields are open whatever the forecast said.{s.reading && ` Last reading: ${s.reading.place}, ${clock(s.reading.at, tz)}.`}</p>
      <div className="cols">
        <p data-part="field"><label htmlFor="m-w">Wind, mph</label><input id="m-w" type="number" inputMode="decimal" min={0} max={60} value={wind} onChange={(e) => setWind(e.target.value)} /></p>
        <p data-part="field"><label htmlFor="m-f">Blowing from</label><select id="m-f" value={from} onChange={(e) => setFrom(+e.target.value)}>{directions.map((d, i) => <option key={d} value={i * 45}>{d}</option>)}</select></p>
        <p data-part="field"><label htmlFor="m-t">Temperature, °F</label><input id="m-t" type="number" inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} /></p>
      </div>
      {known && idle.map((r) => {
        const list = openNow({ now, place: r, jobs: input.jobs.filter((j) => !j.rigIds?.length || j.rigIds.includes(r.id)), fields: s.fields, products: s.products, forecasts, settings: s.settings }).slice(0, 4);
        return <div key={r.id}><h3>{r.name}</h3>{list.length ? <ul className="plain">{list.map((x) => <li key={x.job.id} className="row"><span>{x.field.name}, {x.job.acres} acres, {x.miles.toFixed(1)} miles</span><button type="button" className="link" disabled={busy} onClick={() => act("now", async () => { await send(`/api/jobs/${x.job.id}`, { pinned: { rigId: r.id, start: now + 15 * 60000 } }, "PATCH"); await send("/api/plan", {}); return `${x.field.name} is next for ${r.name}. Check the plan, then use it.`; })}>Send it here next</button></li>)}</ul> : <p>Nothing is inside its limits at that wind.</p>}</div>;
      })}
    </section>
  );
}
