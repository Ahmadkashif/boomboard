/** Reads work orders and fields that people paste or upload. Pure text work: nothing is guessed silently, and every doubt is reported. */

export function parseTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = clean.split("\n").find((l) => l.trim()) ?? "";
  const mark = ["\t", ";", ","].map((m) => [m, first.split(m).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) { if (c === '"') { if (clean[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === mark) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell.trim()); rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

const names = {
  number: ["order", "order number", "work order", "work order number", "wo", "wo #", "job", "job number", "number", "id", "ticket"],
  field: ["field", "field name", "farm field", "location", "name"], grower: ["grower", "customer", "farm", "client", "grower name"],
  lat: ["lat", "latitude"], lon: ["lon", "lng", "long", "longitude"], acres: ["acres", "ac", "area", "size", "planned acres"], crop: ["crop", "commodity"],
  products: ["product", "products", "chemical", "chemicals", "mix", "tank mix", "herbicide"], rate: ["rate", "rates"],
  due: ["due", "due date", "by", "needed by", "deadline"], ready: ["ready", "not before", "earliest", "start after"], priority: ["priority", "urgency"], note: ["note", "notes", "comment", "comments", "instructions"],
} as const;
export type Column = keyof typeof names;
const plain = (s: string) => s.toLowerCase().replace(/[_\-.:]+/g, " ").replace(/\s+/g, " ").trim();

export function columnsOf(header: string[]): Partial<Record<Column, number>> {
  const out: Partial<Record<Column, number>> = {};
  header.forEach((h, i) => { for (const [k, all] of Object.entries(names)) if (out[k as Column] === undefined && (all as readonly string[]).includes(plain(h))) { out[k as Column] = i; break; } });
  return out;
}

/** "2026-06-12", "6/12/2026", "6/12" (the next such day) as YYYY-MM-DD, or null. US order: month first. */
export function readDay(s: string, today: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), us = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(s);
  if (!iso && !us) return null;
  let y = iso ? +iso[1] : us![3] ? +us![3] + (us![3].length === 2 ? 2000 : 0) : +today.slice(0, 4);
  const m = iso ? +iso[2] : +us![1], d = iso ? +iso[3] : +us![2];
  const make = () => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (us && !us[3] && make() < today) y++;
  const t = new Date(make() + "T00:00:00Z");
  return Number.isNaN(+t) || t.getUTCMonth() + 1 !== m ? null : make();
}

export type RoughJob = { line: number; number: string; field: string; grower: string; crop: string; acres: string; lat: string; lon: string; products: string[]; rate: string; note: string; due: string | null; ready: string | null; priority: 1 | 2 | 3; problems: string[] };

export function readJobs(text: string, today: string): { jobs: RoughJob[]; missing: string[]; unknown: string[] } {
  const rows = parseTable(text);
  if (!rows.length) return { jobs: [], missing: ["any rows"], unknown: [] };
  const col = columnsOf(rows[0]);
  const missing = (["field", "products"] as const).filter((k) => col[k] === undefined).map((k) => (k === "products" ? "product" : k));
  const used = new Set(Object.values(col)), unknown = rows[0].filter((h, i) => h && !used.has(i));
  if (missing.length) return { jobs: [], missing, unknown };
  const jobs = rows.slice(1).map((r, i): RoughJob => {
    const get = (k: Column) => (col[k] === undefined ? "" : (r[col[k]!] ?? ""));
    const problems: string[] = [];
    const day = (k: "due" | "ready") => { const s = get(k); if (!s) return null; const d = readDay(s, today); if (!d) problems.push(`"${s}" is not a date we can read. Use 6/12/2026.`); return d; };
    const p = plain(get("priority")), acres = get("acres").replace(/,/g, "").replace(/\s*(ac|acres)\.?$/i, "");
    if (acres && !(+acres > 0)) problems.push(`"${get("acres")}" is not a number of acres.`);
    const priority = ["1", "high", "urgent", "rush"].includes(p) ? 1 : ["3", "low"].includes(p) ? 3 : 2;
    if (p && priority === 2 && !["2", "normal", "medium"].includes(p)) problems.push(`Priority "${get("priority")}" was read as normal.`);
    return { line: i + 2, number: get("number"), field: get("field"), grower: get("grower"), crop: get("crop"), acres, lat: get("lat"), lon: get("lon"), products: get("products").split(/\s*(?:\+|;|\||\/|\band\b|,)\s*/i).filter(Boolean), rate: get("rate"), note: get("note"), due: day("due"), ready: day("ready"), priority, problems };
  });
  return { jobs, missing: [], unknown };
}

/** Finds a name in a list however it was typed. Null when none or more than one fits. */
export function match<T extends { id: string; name: string }>(typed: string, all: T[]): T | null {
  const k = (s: string) => plain(s).replace(/[^a-z0-9]/g, "");
  const want = k(typed);
  if (!want) return null;
  const same = all.filter((x) => k(x.name) === want);
  if (same.length === 1) return same[0];
  const near = same.length ? [] : all.filter((x) => k(x.name).startsWith(want) || want.startsWith(k(x.name)));
  return near.length === 1 ? near[0] : null;
}

export type RoughField = { name: string; grower: string; crop: string; lat: number; lon: number; acres: number; boundary: [number, number][] | null };

/** Middle and size of a ring of [lon, lat] points. */
export function shapeOf(ring: [number, number][]): { lat: number; lon: number; acres: number } {
  const lat0 = ring.reduce((a, p) => a + p[1], 0) / ring.length, lon0 = ring.reduce((a, p) => a + p[0], 0) / ring.length;
  const my = 111132, mx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  let a2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = [(ring[i][0] - lon0) * mx, (ring[i][1] - lat0) * my], q = ring[(i + 1) % ring.length], [x2, y2] = [(q[0] - lon0) * mx, (q[1] - lat0) * my];
    const c = x1 * y2 - x2 * y1; a2 += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
  }
  if (Math.abs(a2) < 1) return { lat: lat0, lon: lon0, acres: 0 };
  return { lat: lat0 + cy / (3 * a2) / my, lon: lon0 + cx / (3 * a2) / mx, acres: Math.abs(a2) / 2 / 4046.8564 };
}

/** Fields from a GeoJSON file, or from a table with name, lat, lon and acres. */
export function readFields(text: string): { fields: RoughField[]; problems: string[] } {
  const fields: RoughField[] = [], problems: string[] = [];
  if (text.trim().startsWith("{")) {
    let g: { features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } }[] };
    try { g = JSON.parse(text); } catch { return { fields, problems: ["This GeoJSON file is damaged and can't be read."] }; }
    (g.features ?? []).forEach((f, i) => {
      const flat = Object.fromEntries(Object.entries(f.properties ?? {}).map(([k, v]) => [plain(k), v === null || v === undefined ? "" : String(v)]));
      const get = (k: Column) => names[k].map((n) => flat[n]).find(Boolean) ?? "";
      const name = get("field") || `Field ${i + 1}`, c = f.geometry?.coordinates;
      let ring = f.geometry?.type === "Polygon" ? (c as [number, number][][])[0] : f.geometry?.type === "MultiPolygon" ? (c as [number, number][][][]).map((p) => p[0]).sort((a, b) => shapeOf(b).acres - shapeOf(a).acres)[0] : null;
      if (f.geometry?.type === "MultiPolygon" && (c as unknown[]).length > 1) problems.push(`${name} has ${(c as unknown[]).length} parts. The biggest is drawn; check its acres.`);
      if (!ring || ring.length < 4) { problems.push(`${name} has no boundary and was left out.`); return; }
      ring = ring.slice(0, -1).map((p) => [p[0], p[1]]);
      if (ring.some((p) => Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) { problems.push(`${name} is not in latitude and longitude. Export it as WGS 84.`); return; }
      const s = shapeOf(ring);
      const whole = +get("acres") > 0 ? +get("acres") : f.geometry?.type === "MultiPolygon" ? (c as [number, number][][][]).reduce((a, p) => a + shapeOf(p[0]).acres, 0) : s.acres;
      const every = Math.ceil(ring.length / 400);
      fields.push({ name, grower: get("grower"), crop: get("crop"), lat: s.lat, lon: s.lon, acres: Math.round(whole * 10) / 10, boundary: ring.filter((_, k) => k % every === 0) });
    });
    if (!g.features?.length) problems.push("There are no fields in this file.");
    return { fields, problems };
  }
  const rows = parseTable(text), col = columnsOf(rows[0] ?? []);
  const miss = (["field", "lat", "lon", "acres"] as const).filter((k) => col[k] === undefined);
  if (miss.length) return { fields, problems: [`The first line must name the columns. Missing: ${miss.join(", ")}.`] };
  rows.slice(1).forEach((r, i) => {
    const get = (k: Column) => (col[k] === undefined ? "" : (r[col[k]!] ?? ""));
    const lat = +get("lat"), lon = +get("lon"), acres = +get("acres").replace(/,/g, "");
    if (!get("field") || !get("lat") || !get("lon") || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || !(acres > 0)) { problems.push(`Line ${i + 2} was left out: it needs a name, latitude, longitude and acres.`); return; }
    fields.push({ name: get("field"), grower: get("grower"), crop: get("crop"), lat, lon, acres, boundary: null });
  });
  return { fields, problems };
}
