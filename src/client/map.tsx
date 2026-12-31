"use client";
export type Spot = { id: string; name: string; lat: number; lon: number; acres: number; boundary: [number, number][] | null; colour?: string; stop?: boolean };

/** Our own plain map: fields to scale, the branch, each rig's route and the wind. No outside map service. */
export function FieldMap({ spots, base, routes = [], wind, selected, onSelect, height = 420 }: { spots: Spot[]; base?: { lat: number; lon: number; name: string }; routes?: { colour: string; points: { lat: number; lon: number }[] }[]; wind?: { from: number; mph: number }; selected?: string; onSelect?: (id: string) => void; height?: number }) {
  const W = 480, H = height, pad = 34;
  const all = [...spots.flatMap((s) => s.boundary?.map(([lon, lat]) => ({ lat, lon })) ?? [s]), ...(base ? [base] : [])];
  if (!all.length) return null;
  const mid = all.reduce((a, p) => a + p.lat, 0) / all.length, k = Math.cos((mid * Math.PI) / 180);
  const xs = all.map((p) => p.lon * k), ys = all.map((p) => p.lat), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const scale = Math.min((W - pad * 2) / Math.max(x1 - x0, 0.01), (H - pad * 2) / Math.max(y1 - y0, 0.01));
  const X = (lon: number) => W / 2 + (lon * k - (x0 + x1) / 2) * scale, Y = (lat: number) => H / 2 - (lat - (y0 + y1) / 2) * scale;
  const mile = scale / 69.05, bar = [0.25, 0.5, 1, 2, 5, 10, 20].find((m) => m * mile > 50) ?? 50;
  const small = (s: Spot) => Math.sqrt(s.acres / 640) * mile;
  // Each name goes right, left, below or above its field, wherever it covers nothing. With no free place it is left out; the title still has it.
  const taken = [...spots.map((s) => ({ x: X(s.lon) - 7, y: Y(s.lat) - 7, w: 14, h: 14 })), ...(base ? [{ x: X(base.lon) - 24, y: Y(base.lat) - 10, w: 48, h: 34 }] : []), { x: 0, y: 0, w: 90, h: 28 }, { x: W - 70, y: 0, w: 70, h: 74 }];
  const labels: { id: string; name: string; x: number; y: number; end: boolean }[] = [];
  for (const s of [...spots].sort((a, b) => +(b.id === selected) - +(a.id === selected))) {
    const w = s.name.length * 7 + 4, off = Math.max(13, small(s)) / 2 + 4, x = X(s.lon), y = Y(s.lat);
    const place = [[x + off, y - 7], [x - off - w, y - 7], [x - w / 2, y + off], [x - w / 2, y - off - 14]].find(([a, b]) => a > 2 && a + w < W - 2 && b > 2 && b + 14 < H - 2 && !taken.some((t) => a < t.x + t.w && a + w > t.x && b < t.y + t.h && b + 14 > t.y));
    if (!place) continue;
    taken.push({ x: place[0], y: place[1], w, h: 14 });
    const end = place[0] + w < x; // a name on the left ends at its field
    labels.push({ id: s.id, name: s.name, x: end ? place[0] + w - 2 : place[0] + 2, y: place[1] + 11, end });
  }
  return (
    <svg className="map" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Map of ${spots.length} fields`}>
      {routes.map((r, i) => <polyline key={i} points={r.points.map((p) => `${X(p.lon)},${Y(p.lat)}`).join(" ")} fill="none" stroke={r.colour} strokeWidth="2.5" strokeDasharray={["", "7 4", "2 4", "10 3 2 3"][i % 4]} opacity=".8" />)}
      {spots.map((s) => {
        const side = Math.max(13, Math.sqrt(s.acres / 640) * mile);
        const shape = s.boundary && small(s) >= 13 ? s.boundary.map(([lon, lat]) => `${X(lon)},${Y(lat)}`).join(" ") : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => `${X(s.lon) + (a * side) / 2},${Y(s.lat) + (b * side) / 2}`).join(" ");
        const go = onSelect && (() => onSelect(s.id));
        return <polygon key={s.id} points={shape} fill={s.colour ?? "#c5d2d6"} fillOpacity={s.colour ? 0.85 : 1} stroke={selected === s.id ? "#12313a" : "#fff"} strokeWidth={selected === s.id ? 4 : 1.5} strokeDasharray={s.stop ? "4 3" : undefined} onClick={go} style={go && { cursor: "pointer" }}><title>{`${s.name}, ${s.acres} acres`}</title></polygon>;
      })}
      {labels.map((l) => <text key={l.id} x={l.x} y={l.y} textAnchor={l.end ? "end" : undefined} pointerEvents="none">{l.name}</text>)}
      {base && <g transform={`translate(${X(base.lon)} ${Y(base.lat)})`}><path d="M-8 6V-3L0 -9 8 -3V6z" fill="#12313a" stroke="#fff" strokeWidth="2" /><text y="19" textAnchor="middle">{base.name}</text></g>}
      {wind && <g transform={`translate(${W - 36} 34)`}><g transform={`rotate(${wind.from + 180})`}><path d="M0 -20l8 26L0 1l-8 5z" fill="#12313a" /></g><text y="34" textAnchor="middle">{Math.round(wind.mph)} mph</text></g>}
      <g transform={`translate(14 ${H - 14})`}><path d={`M0 -5V0H${bar * mile}V-5`} fill="none" stroke="#12313a" strokeWidth="1.5" /><text x={bar * mile + 6} y="2">{bar} mi</text></g>
      <text x="14" y="22">North is up</text>
    </svg>
  );
}
