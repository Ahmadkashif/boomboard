import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import board from "@/site/board.png";
export const metadata: Metadata = { title: "How it works", description: "From a list of work orders to a plan on every cab phone, and a spray record at the end.", alternates: { canonical: "/how-it-works" } };
export default function Page() {
  return (
    <main className="page">
      <h1>From a list of work orders to a plan in every cab</h1>
      <Image className="shot" src={board} alt="The board: rigs and their fields as strips through the day, beside a map" sizes="(min-width: 1250px) 1150px, 100vw" priority />
      <section><ol className="steps">
        <li><h2>Enter your limits once</h2><p>For each product, copy the wind, heat, inversion, rain and time-of-day limits from the label, with the label&apos;s own words. A tank mix follows the strictest one. Keep the label file beside it.</p></li>
        <li><h2>Bring in fields and jobs</h2><p>Open a GeoJSON or CSV file from your farm software, or type a field in. Say what grows next to it, and on which side. Paste the work orders. Anything we can&apos;t match is shown for you to fix.</p></li>
        <li><h2>Plan the day</h2><p>Boomboard reads the forecast for each field from the US National Weather Service. It counts the drive, the loading, the clean-outs and the spraying time, and puts the jobs where they fit inside the limits. A job that doesn&apos;t fit says why.</p></li>
        <li><h2>Check it and use it</h2><p>You see the plan as a draft. When you use it, each cab phone shows its own fields in order.</p></li>
        <li><h2>Follow the weather</h2><p>The forecast is read again every hour. If a planned job no longer fits, the branch gets an email. Plan again to see what should move, keep what you want where it is, and send it out.</p></li>
        <li><h2>Use a gap when it opens</h2><p>A rig is idle, and someone measures less wind than forecast. Type in the reading, and see which fields are open now and how far away they are.</p></li>
        <li><h2>Keep the record</h2><p>Every start, reading, stop and clean-out is saved with a name and time. Download it as PDF or as a spreadsheet. A mistake is corrected with a note, and the first entry stays. Labels ask for more than this, such as receipts and proof of training. Each record lists what we know is missing.</p></li>
      </ol></section>
      <p><Link className="button main" href="/sign-up">Start a free month</Link></p>
    </main>
  );
}
