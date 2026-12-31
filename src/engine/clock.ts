/** Local days and hours in a named time zone, without a library. */
const makers = new Map<string, Intl.DateTimeFormat>();
function parts(t: number, timeZone: string) {
  let f = makers.get(timeZone);
  if (!f) makers.set(timeZone, (f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })));
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(t)) if (x.type !== "literal") p[x.type] = +x.value;
  return p;
}
/** Offsets only change on a quarter hour, so each quarter is worked out once. */
const known = new Map<string, Map<number, number>>();
export function offset(t: number, timeZone: string): number {
  let zone = known.get(timeZone);
  if (!zone) known.set(timeZone, (zone = new Map()));
  const quarter = Math.floor(t / 900000);
  let o = zone.get(quarter);
  if (o === undefined) {
    const p = parts(quarter * 900000, timeZone);
    o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - quarter * 900000;
    if (zone.size > 50000) zone.clear();
    zone.set(quarter, o);
  }
  return o;
}
/** The time on a local day (YYYY-MM-DD) at some minutes after midnight. */
export function at(day: string, minutes: number, timeZone: string): number {
  const wall = Date.parse(day + "T00:00:00Z") + minutes * 60000;
  const first = wall - offset(wall, timeZone);
  return wall - offset(first, timeZone);
}
export function dayOf(t: number, timeZone: string): string {
  return new Date(t + offset(t, timeZone)).toISOString().slice(0, 10);
}
export const nextDay = (day: string, n = 1) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export function clock(t: number, timeZone: string): string {
  const p = parts(t, timeZone);
  return `${p.hour % 12 || 12}${p.minute ? ":" + String(p.minute).padStart(2, "0") : ""} ${p.hour < 12 ? "am" : "pm"}`;
}
