import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Help", description: "Answers for the dispatcher and for the operator in the cab.", alternates: { canonical: "/help" } };
const q: [string, [string, string][]][] = [
  ["At the desk", [
    ["How do I bring in my work orders?", "Open Jobs and go to Paste a list of work orders. Copy the rows from your spreadsheet with the column names on the first line. A field and a product are needed. If a new field has latitude, longitude, crop and acres, it is added too. You check every line before it goes in."],
    ["Which files can I use for fields?", "GeoJSON with outlines, or CSV with name, latitude, longitude and acres. GeoJSON has to be in latitude and longitude, which most software calls WGS 84. Shapefiles are not read yet: export them as GeoJSON."],
    ["A job is not on a rig. Why?", "The reason is written under it. Usually no stretch of the two days is long enough inside the limits. Select the field's name to see hour by hour what stands in the way."],
    ["I want a job at a certain time.", "Select the field's name, choose the rig and time, and lock it. The rest is planned around it. If the time is outside a limit you will see that, and so will the cab."],
    ["The forecast is old or missing.", "The Weather Service may be down. The board tries again by itself and will not plan on a forecast it read more than three hours ago. You can still use measured wind under What could start now once a forecast is back."],
    ["I entered a limit wrongly.", "Change it under Products. The board uses it at once. History shows who changed what, with the old and the new number."],
    ["Why can't I delete this product?", "It was sprayed, so only an owner can delete it or change its label file. That stays so when the job is opened again. The Workspace page shows who the owners are. An owner can make a second person an owner there, for days away."],
    ["How do I get my data out?", "Workspace has a download with everything in your workspace. Records can be downloaded on their own as a spreadsheet or PDF."],
    ["Is the spray record all I have to keep?", "No. The Engenia label, for one, asks for 24 records, and 13 of them are missing from ours or only partly there. Receipts and proof of training are examples. Each record lists them. For a product whose label we have not read, we say so, and you check it yourself. Your state can ask for more."],
  ]],
  ["In the cab", [
    ["My phone says don't start.", "A number you entered is outside a limit, and the page names it. Wait, measure again, or press I can't start this one so the office can plan around it."],
    ["There is no signal in the field.", "The page needs a signal to start and to finish a field. What you typed stays on the page until it is sent. Write the numbers down if you close it. Working fully without a signal is not there yet."],
    ["I pressed finish by mistake.", "Tell the office. They can open the job again and add a correction to the record."],
    ["The link stopped working.", "The office may have made a new one. Ask them to send it."],
  ]],
];
export default function Page() {
  const [desk, cab] = q, list = (l: [string, string][]) => l.map(([a, b], i) => <details key={a} open={i === 0}><summary>{a}</summary><p>{b}</p></details>);
  return (
    <main className="page">
      <h1>Help</h1>
      <div className="help">
        <section><h2>{desk[0]}</h2>{list(desk[1])}</section>
        <section className="cabhelp"><h2>{cab[0]}</h2><div>{list(cab[1])}</div></section>
        <p className="ask">Not here? <Link href="/contact">Write to us</Link>. New to Boomboard? <Link href="/how-it-works">See how a day goes</Link>, from the list of work to the record.</p>
      </div>
    </main>
  );
}
