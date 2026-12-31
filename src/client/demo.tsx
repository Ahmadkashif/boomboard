"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { changes } from "@/engine/changes";
import { at, clock } from "@/engine/clock";
import { sampleProducts, sampleTimeZone as tz } from "@/engine/samplework";
import type { Job, Visit } from "@/engine/types";
import { Boom, rigColours } from "./boom";
import { base, day, fields, from, jobs, rigs, rowsOf, solve, type Start, summary, to } from "./demo-work";
import { Axis, Key, Strip, WindLine } from "./strip";

/** The real planner, running in the page on made-up work. */
export function Demo({ first }: { first: Start }) {
  const [extra, setExtra] = useState(0), slow = useDeferredValue(extra);
  const now = useMemo(() => (slow ? solve(slow, first.plan) : null), [slow, first]), plan = now?.plan ?? first.plan;
  const moved = useMemo(() => (now ? changes(first.plan, now.plan, now.planner, { jobs, fields, rigs, timeZone: tz }) : []), [now, first]);
  const nine = base.hours.find((h) => h.t === at(day, 540, tz))!.wind, noon = base.hours.find((h) => h.t === at(day, 780, tz))!.wind;
  const shown = rowsOf(plan);
  const line = (j: Job, i = 0, v?: Visit, later = false) => {
    const f = fields.find((x) => x.id === j.fieldId)!, o = first.plan.visits.find((x) => x.jobId === j.id), moves = o && (!v || o.rigId !== v.rigId || o.start !== v.start);
    return (
      <div key={j.id} className="line" data-job={j.id}>
        <div className="name"><strong>{f.name}</strong><small>{v && later && <b>next day {clock(v.start, tz)}, </b>}{j.acres} ac, {sampleProducts.find((p) => p.id === j.productIds[0])!.name}</small></div>
        <Strip row={now ? now.planner.strip(j.id) : { ...first.strips[j.id], reasonsAt: () => [] }} from={from} to={to} tz={tz} label={f.name} colour={rigColours[i]} block={v && !later ? { start: v.start, end: v.end, bad: false } : undefined} ghost={o && moves && o.start < to && (!v || o.rigId === v.rigId) ? o : undefined} />
      </div>
    );
  };
  return (
    <section className="demo" data-wind={slow} aria-label="Try the board">
      <Boom wind={Math.max(0, nine + extra)} count={28} />
      <div className="ground">
        <div className="wind" style={{ marginBottom: "1rem" }}>
          <label htmlFor="hw">Change the wind</label>
          <input id="hw" type="range" min={-6} max={10} value={extra} onChange={(e) => setExtra(+e.target.value)} aria-valuetext={extra ? `${Math.abs(extra)} mph ${extra > 0 ? "more" : "less"} than forecast` : "as forecast"} />
          <output htmlFor="hw">{extra ? `${Math.abs(extra)} mph ${extra > 0 ? "more" : "less"} than forecast` : "As forecast"}: {Math.round(Math.max(0, nine + extra))} mph at 9 am, {Math.round(Math.max(0, noon + extra))} mph at 1 pm.</output>
        </div>
        <div className="split lead">
          <div>
            <h2>{slow ? (moved.length ? `${moved.length} ${moved.length === 1 ? "job moves" : "jobs move"}` : "Nothing has to move") : "The plan at 6 am"}</h2>
            {!slow && <p>{summary}. Each strip shows when that field is inside its label limits. Drag the wind and the plan is worked out again, here in your browser.</p>}
            {moved.slice(0, 4).map((c) => <div key={c.jobId} className="change"><p><strong>{c.text}</strong></p>{c.reasons[0] && <p className="small">{c.reasons[0].text}</p>}</div>)}
            {moved.length > 4 && <p className="small">And {moved.length - 4} more.</p>}
            <Key />
            <p className="small">The growers, fields and weather are made up. The Engenia limits come from its 2026 label. The other two products are samples.</p>
          </div>
          <div>
            <div className="line"><div className="name">Wind, mph</div><WindLine hours={base.hours} from={from} to={to} tz={tz} extra={slow} /></div>
            <div className="line"><span /><Axis from={from} to={to} tz={tz} /></div>
            {shown.rigs.map(({ rig, rows }, i) => (
              <div key={rig.id} style={{ "--rig": rigColours[i] } as React.CSSProperties}>
                <div className="line rig-line"><h3>{rig.name}</h3></div>
                {rows.map(({ visit, job, later }) => line(job, i, visit, later))}
              </div>
            ))}
            {shown.loose.length > 0 && <div>
              <div className="line rig-line"><h3>Not on a rig</h3><small>{shown.loose.length} {shown.loose.length === 1 ? "job" : "jobs"}</small></div>
              {shown.loose.map(({ job, reason }) => <div key={job.id}>{line(job)}<p className="line small" style={{ margin: 0, border: 0 }}><span />{reason}</p></div>)}
            </div>}
          </div>
        </div>
      </div>
    </section>
  );
}
