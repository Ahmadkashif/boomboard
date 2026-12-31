import { clock } from "../engine/clock.ts";

export type Row = { from: number; slot: number; state: number[]; reasonsAt: (t: number) => { text: string; source?: { quote: string; place: string } }[] };
export type Span = { state: number; start: number; end: number };

/** Joins quarter hours with the same verdict. */
export function spans(row: Row, from: number, to: number): Span[] {
  const out: Span[] = [];
  for (let t = from; t < to; t += row.slot) {
    const state = row.state[Math.floor((t - row.from) / row.slot)] ?? 2, last = out.at(-1);
    if (last?.state === state) last.end = t + row.slot; else out.push({ state, start: t, end: t + row.slot });
  }
  return out;
}
/** Joins quarter hours that are blocked, or tight, for the same reasons. */
export function why(row: Row, from: number, to: number) {
  const out: { start: number; end: number; state: number; reasons: ReturnType<Row["reasonsAt"]> }[] = [];
  const bare = (s: string) => s.replace(/[\d.]+/g, "#");
  for (let t = from; t < to; t += row.slot) {
    const state = row.state[Math.floor((t - row.from) / row.slot)] ?? 2;
    if (!state) continue;
    const reasons = row.reasonsAt(t), last = out.at(-1), same = (a: { text: string }[]) => a.map((r) => bare(r.text)).join("|");
    if (last && last.end === t && last.state === state && same(last.reasons) === same(reasons)) last.end = t + row.slot;
    else out.push({ start: t, end: t + row.slot, state, reasons });
  }
  return out;
}
export const openTimes = (s: Span[], tz: string) => {
  const joined: { start: number; end: number }[] = [];
  for (const x of s) if (x.state < 2) { const last = joined.at(-1); if (last?.end === x.start) last.end = x.end; else joined.push({ start: x.start, end: x.end }); }
  return joined.length ? joined.map((x) => `${clock(x.start, tz)} to ${clock(x.end, tz)}`).join(", ") : "";
};
const names = ["go", "careful", "stop"];

export function Strip({ row, from, to, tz, now, block, ghost, label, colour }: { row: Row; from: number; to: number; tz: string; now?: number; block?: { start: number; end: number; bad: boolean }; ghost?: { start: number; end: number }; label: string; colour?: string }) {
  const s = spans(row, from, to), pc = (t: number) => `${(Math.max(0, Math.min(1, (t - from) / (to - from))) * 100).toFixed(2)}%`, wide = (a: number, b: number) => `${(((Math.min(b, to) - Math.max(a, from)) / (to - from)) * 100).toFixed(2)}%`;
  const seen = (b?: { start: number; end: number }): b is { start: number; end: number } => !!b && b.end > from && b.start < to;
  const open = openTimes(s, tz);
  const says = `${label}: ${open ? `inside the limits ${open}` : "no time inside the limits"}.${seen(block) ? ` Planned ${clock(block.start, tz)} to ${clock(block.end, tz)}${block.bad ? ", outside the limits" : ""}.` : ""}`;
  return (
    <div className="strip" role="img" aria-label={says} style={{ "--rig": colour } as React.CSSProperties}>
      {s.map((x) => <i key={x.start} className={names[x.state]} style={{ width: wide(x.start, x.end) }} />)}
      {seen(ghost) && <span className="ghost" style={{ left: pc(ghost.start), width: wide(ghost.start, ghost.end) }} />}
      {seen(block) && <span className={block.bad ? "block bad" : "block"} style={{ left: pc(block.start), width: wide(block.start, block.end) }}>{(Math.min(block.end, to) - Math.max(block.start, from)) / (to - from) > 0.095 && <em>{clock(block.start, tz)}</em>}</span>}
      {now !== undefined && now > from && now < to && <span className="now" style={{ left: pc(now) }} />}
    </div>
  );
}
export function Axis({ from, to, tz }: { from: number; to: number; tz: string }) {
  const marks: number[] = [];
  for (let t = from; t <= to; t += 2 * 3600000) marks.push(t);
  return <div className="axis" aria-hidden="true">{marks.map((t) => <span key={t} style={{ left: `${((t - from) / (to - from)) * 100}%` }}>{clock(t, tz).replace(":00", "")}</span>)}</div>;
}
export const Key = () => <ul className="plain key"><li><i className="go" />Inside the limits</li><li><i className="careful" />Close to a limit</li><li><i className="stop" />Outside a limit</li></ul>;

/** Wind through the day, with the direction it blows. */
export function WindLine({ hours, from, to, tz, extra = 0 }: { hours: { t: number; wind: number; from: number }[]; from: number; to: number; tz: string; extra?: number }) {
  const list = hours.filter((h) => h.t >= from - 1800000 && h.t <= to), top = 24, y = (w: number) => 40 - (Math.min(top, Math.max(0, w)) / top) * 34, x = (t: number) => ((t - from) / (to - from)) * 100;
  if (!list.length) return null;
  const says = list.filter((_, i) => i % 3 === 0).map((h) => `${clock(h.t, tz)} ${Math.round(h.wind + extra)} mph`).join(", ");
  return (
    <div className="windline" role="img" aria-label={`Wind: ${says}`}>
      <svg viewBox="0 0 100 48" preserveAspectRatio="none"><path d={list.map((h, i) => `${i ? "L" : "M"}${x(h.t)} ${y(h.wind + extra)}`).join("")} fill="none" stroke="#12313a" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg>
      {list.filter((h) => Math.round((h.t - from) / 3600000) % 2 === 1).map((h) => (
        <span key={h.t} style={{ position: "absolute", left: `${x(h.t)}%`, bottom: 0, transform: "translateX(-50%)", fontSize: ".8rem", fontStretch: "76%", whiteSpace: "nowrap" }}>
          <svg viewBox="0 0 10 10" style={{ width: 10, height: 10, display: "inline", transform: `rotate(${h.from + 180}deg)` }}><path d="M5 0l3.4 9L5 7 1.6 9z" fill="#12313a" /></svg> {Math.round(h.wind + extra)}
        </span>
      ))}
    </div>
  );
}
