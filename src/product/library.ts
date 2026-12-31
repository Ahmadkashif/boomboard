import { type Label, labels, limitsOf } from "../engine/labels.ts";

/** A label we read, as a row for the product table. */
export const fromLabel = (l: Label) => ({ name: l.name, reg_no: l.regNo, label_date: l.labelDate, label_link: l.link, limits: limitsOf(l), hurts: l.hurts, checks: l.alsoCheck });
export const library = labels.map((l) => ({ id: l.regNo, name: l.name, maker: l.maker, labelDate: l.labelDate, seasons: l.seasons, read: l.read, link: l.link, linkIs: l.linkIs, note: l.hurtsNote }));
export const byRegNo = (regNo: string) => labels.find((l) => l.regNo === regNo);
