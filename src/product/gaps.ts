import { byRegNo } from "./library.ts";
import type { Details } from "./model.ts";

export type Gap = { product: string; /** How many records the label asks for, and where it says so. Missing when we have not read the label. */ asked?: number; place?: string; missing: string[] };

/** What a product's label asks people to keep that a spray record here does not hold, or holds only in part. */
export function gapsOf(d: Pick<Details, "products">): Gap[] {
  return (d.products ?? []).map((p) => {
    const label = p.regNo ? byRegNo(p.regNo) : undefined;
    return label ? { product: p.name, asked: label.records.asked, place: `label dated ${label.labelDate}, ${label.records.place}`, missing: label.records.notHeld.map((x) => `${x.n}. ${x.text}`) } : { product: p.name, missing: [] };
  });
}
export const gapTitle = (g: Gap) => (g.asked ? `The ${g.product} label asks for ${g.asked} records. ${g.missing.length} of them are not here, or only in part` : `We have not read what the ${g.product} label asks you to keep. Check it yourself`);
