import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import { say } from "../engine/changes.ts";
import { clock, dayOf } from "../engine/clock.ts";
import { compass } from "../engine/place.ts";
import { csv } from "../server/export.ts";
import { scoped } from "../server/scoped.ts";
import { boardState, needBranch } from "./board.ts";
import { gapsOf, gapTitle } from "./gaps.ts";
import { type Details, parse, type Reading, type RecordRow } from "./model.ts";

/** The built-in PDF letters cover western European text only. Anything else becomes a question mark instead of an error. */
const safe = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
const ink = rgb(0.07, 0.17, 0.2), soft = rgb(0.32, 0.41, 0.44);

class Paper {
  doc!: PDFDocument; page!: PDFPage; font!: PDFFont; bold!: PDFFont; y = 0; foot = "";
  static async make(title: string, foot: string) {
    const p = new Paper();
    p.doc = await PDFDocument.create(); p.doc.setTitle(title); p.doc.setProducer("Boomboard"); p.doc.setCreator("Boomboard");
    p.font = await p.doc.embedFont(StandardFonts.Helvetica); p.bold = await p.doc.embedFont(StandardFonts.HelveticaBold);
    p.foot = foot; p.turn();
    return p;
  }
  turn() {
    this.page = this.doc.addPage([612, 792]); this.y = 744;
    this.page.drawText(safe(`${this.foot}   Page ${this.doc.getPageCount()}`), { x: 48, y: 30, size: 8, font: this.font, color: soft });
  }
  text(s: string, { size = 10, bold = false, x = 48, width = 516, color = ink, gap = 4 } = {}) {
    const font = bold ? this.bold : this.font, words = safe(s).split(" ");
    let line = "";
    const put = () => { if (this.y < 60) this.turn(); this.page.drawText(line, { x, y: this.y, size, font, color }); this.y -= size + gap; line = ""; };
    for (let w of words) {
      while (font.widthOfTextAtSize(w, size) > width) { let n = w.length; while (font.widthOfTextAtSize(w.slice(0, n), size) > width) n--; if (line) put(); line = w.slice(0, n); put(); w = w.slice(n); }
      if (font.widthOfTextAtSize(line ? `${line} ${w}` : w, size) > width) put();
      line = line ? `${line} ${w}` : w;
    }
    put();
  }
  pair(name: string, value: string) {
    if (this.y < 60) this.turn();
    this.page.drawText(safe(name), { x: 48, y: this.y, size: 9, font: this.font, color: soft });
    this.text(value || "Not given", { x: 200, width: 364 });
  }
  head(s: string) { this.y -= 10; if (this.y < 110) this.turn(); this.text(s, { size: 12, bold: true, gap: 6 }); }
  save() { return this.doc.save(); }
}
const stamp = (t: number, tz: string) => `${dayOf(t, tz)} ${clock(t, tz)}`;

export async function recordPdf(r: RecordRow, branch: string) {
  const d = parse<Details>(r.details, {} as Details), readings = parse<Reading[]>(r.readings, []), tz = d.timeZone;
  const f = parse<{ source: string; issued: number; hours: { t: number; temp: number; wind: number; from: number; rain: number }[] } | null>(r.forecast, null);
  const p = await Paper.make(`Spray record, ${d.field}`, `${branch}. Record ${r.id.slice(0, 8)}. Made with Boomboard.`);
  p.text("Spray application record", { size: 18, bold: true, gap: 8 });
  p.text(`${d.field}${d.grower ? `, ${d.grower}` : ""}`, { size: 12 });
  p.head("Application");
  p.pair("Applied by", branch); p.pair("Applicator", r.operator); p.pair("License number", r.license); p.pair("Rig", d.rig); p.pair("Work order", d.job);
  p.pair("Started", stamp(r.started, tz)); p.pair("Finished", r.ended ? stamp(r.ended, tz) : "Still spraying"); p.pair("Acres sprayed", r.acres === null ? "Not finished" : `${r.acres} of ${d.acres}`);
  if (r.stopped_why) p.pair("Why it stopped short", r.stopped_why);
  p.pair("Crop", d.crop); p.pair("Location", `${d.lat.toFixed(5)}, ${d.lon.toFixed(5)}`); p.pair("Rate", d.rate); p.pair("Nozzle and pressure", r.nozzle); p.pair("Neighbors downwind at start", d.downwind || "None entered");
  p.head("Products");
  for (const x of d.products) p.text(`${x.name}${x.regNo ? `, EPA Reg. No. ${x.regNo}` : ""}${x.labelDate ? `, label dated ${x.labelDate}` : ""}${x.bufferFt ? `, ${x.bufferFt} ft downwind buffer` : ""}`);
  p.head("Weather measured at the field");
  for (const x of readings) p.text(`${stamp(x.at, tz)}: ${x.temp} F, wind ${x.wind} mph from the ${compass(x.from)} (${Math.round(x.from)} degrees), ${x.inversionSeen ? "signs of an inversion" : "no signs of an inversion"}${x.out.length ? `. OUTSIDE THE LIMITS: ${x.out.join("; ")}` : ""}`);
  p.head("Checked by the applicator before starting");
  for (const x of parse<string[]>(r.checked, [])) p.text(`Yes: ${x}`);
  if (!parse<string[]>(r.checked, []).length) p.text("This job's products had no extra checks.");
  p.head("Forecast used");
  if (f) {
    p.text(`${f.source === "nws" ? "US National Weather Service" : "Made-up sample forecast"}, issued ${stamp(f.issued, tz)}`);
    for (const h of f.hours.filter((h) => h.t < r.started + 6 * 3600000).slice(0, 8)) p.text(`${stamp(h.t, tz)}: ${h.temp} F, wind ${h.wind} mph from the ${compass(h.from)}, ${h.rain}% chance of rain`, { size: 9 });
    const highs = new Map<string, number>();
    for (const h of f.hours) highs.set(dayOf(h.t, tz), Math.max(highs.get(dayOf(h.t, tz)) ?? -99, h.temp));
    p.text(`Highest in the forecast kept here: ${[...highs].map(([k, v]) => `${v} F on ${k}`).join(", ")}`, { size: 9 });
  } else p.text("No forecast was kept with this record.");
  const fixes = parse<{ text: string; by: string; at: number }[]>(r.corrections, []);
  if (fixes.length) { p.head("Corrections"); for (const c of fixes) p.text(`${stamp(c.at, tz)}, ${c.by}: ${c.text}`); }
  p.head("Not in this record");
  for (const g of gapsOf(d)) {
    p.text(`${gapTitle(g)}${g.asked ? ` (${g.place}):` : "."}`);
    for (const x of g.missing) p.text(x, { x: 62, width: 500, size: 9, gap: 3 });
  }
  p.text("This record is not complete on its own. Keep the rest yourself, and check what your state asks for.", { bold: true });
  return p.save();
}

export function recordsCsv(workspaceId: string) {
  const rows = scoped(workspaceId).list<RecordRow>("record", { order: "started", limit: 100000 }).map((r) => {
    const d = parse<Details>(r.details, {} as Details), readings = parse<Reading[]>(r.readings, []), first = readings[0];
    return { started: stamp(r.started, d.timeZone), finished: r.ended ? stamp(r.ended, d.timeZone) : "", applicator: r.operator, license: r.license, rig: d.rig, work_order: d.job, field: d.field, grower: d.grower, latitude: d.lat, longitude: d.lon, crop: d.crop, acres: r.acres, products: d.products.map((p) => p.name).join(" + "), epa_reg_no: d.products.map((p) => p.regNo).join(" + "), rate: d.rate, nozzle: r.nozzle, temp_f: first?.temp, wind_mph: first?.wind, wind_from_degrees: first?.from, readings: readings.length, readings_outside_limits: readings.filter((x) => x.out.length).length, stopped_why: r.stopped_why, corrections: parse<{ text: string }[]>(r.corrections, []).map((c) => c.text).join(" | "), not_in_this_record: gapsOf(d).map((g) => `${gapTitle(g)}${g.missing.length ? `: ${g.missing.join("; ")}` : ""}.`).join(" ") };
  });
  return csv(Object.keys(rows[0] ?? { started: 0, finished: 0, applicator: 0, field: 0, acres: 0 }), rows);
}

async function planned(workspaceId: string) {
  const s = await boardState(workspaceId, { fetch: false }), tz = needBranch(workspaceId).time_zone;
  const name = (id: string) => s.products.find((p) => p.id === id)?.name ?? "";
  return { s, tz, rows: (s.plan?.visits ?? []).map((v) => { const j = s.jobs.find((x) => x.id === v.jobId)!, f = s.fields.find((x) => x.id === j.fieldId)!; return { v, j, f, rig: s.rigs.find((r) => r.id === v.rigId)?.name ?? "", products: j.productIds.map(name).join(" + ") }; }).sort((a, b) => a.rig.localeCompare(b.rig) || a.v.start - b.v.start) };
}
export async function planCsv(workspaceId: string) {
  const { tz, rows } = await planned(workspaceId);
  return csv(["rig", "day", "start", "end", "field", "grower", "crop", "acres", "products", "rate", "work_order", "clean_out_first", "watch"], rows.map(({ v, j, f, rig, products }) => ({ rig, day: dayOf(v.start, tz), start: clock(v.start, tz), end: clock(v.end, tz), field: f.name, grower: f.grower, crop: f.crop, acres: j.acres, products, rate: j.rate, work_order: j.number, clean_out_first: v.steps.some((x) => x.kind === "clean") ? "yes" : "", watch: [...v.broken, ...v.tight].map((r) => r.text).join("; ") })));
}
export async function planPdf(workspaceId: string, branch: string) {
  const { s, tz, rows } = await planned(workspaceId);
  const p = await Paper.make("Spray plan", `${branch}. ${s.plan ? `Sent ${stamp(s.plan.made, tz)} by ${s.plan.by}.` : ""} Made with Boomboard.`);
  p.text("Spray plan", { size: 18, bold: true, gap: 8 });
  p.text(s.plan ? `Forecast issued ${s.plan.issued ? stamp(s.plan.issued, tz) : "unknown"}. The applicator measures the weather at each field and decides go or no-go.` : "No plan has been sent yet.", { color: soft });
  for (const r of s.rigs) {
    const mine = rows.filter((x) => x.v.rigId === r.id);
    if (!mine.length) continue;
    p.head(`${r.name}${r.operator ? `, ${r.operator}` : ""}`);
    for (const { v, j, f, products } of mine) {
      if (v.steps.some((x) => x.kind === "clean")) p.text("Clean out the tank before the next field.", { bold: true });
      p.text(`${stamp(v.start, tz)} to ${clock(v.end, tz)}  ${f.name}${f.grower ? ` (${f.grower})` : ""}, ${j.acres} acres ${f.crop}, ${products}${j.rate ? `, ${j.rate}` : ""}`);
      for (const t of [...v.broken, ...v.tight]) p.text(t.text, { x: 62, width: 500, size: 8.5, color: soft });
    }
  }
  if (s.plan?.left.length) { p.head("Not planned"); for (const l of s.plan.left) { const j = s.jobs.find((x) => x.id === l.jobId), f = j && s.fields.find((x) => x.id === j.fieldId); if (f) p.text(`${f.name}: ${say(l.reasons)}`); } }
  return p.save();
}
