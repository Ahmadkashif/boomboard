import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { Demo } from "@/client/demo";
import { start } from "@/client/demo-work";
import cab from "@/site/cab-phone.png";
import moves from "@/site/changes.png";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const first = start();

export default function Home() {
  return (
    <main>
      <div className="hero">
        <h1>When the wind moves, the plan moves</h1>
        <div>
          <p>Boomboard plans the day for a branch that runs several sprayers. It checks every field&apos;s hours against your label limits and the forecast, then shows which rig should go where, and what to move.</p>
          <div className="row"><Do path="/api/sample" then="/app">Try it with sample data</Do><Link className="button main" href="/sign-up">Start a free month</Link></div>
        </div>
      </div>
      <Demo first={first} />
      <div className="page">
        <section className="split">
          <div>
            <h2>You see each move before anyone drives</h2>
            <p>A new forecast comes in. Boomboard works the day out again and lists what should move, from where to where, and which limit is behind it. You keep any job where it was with one tick. Nothing reaches a cab until you say so.</p>
            <p>Lock a job to a rig and time when you know something the forecast doesn&apos;t. Your name goes on it, and the rest is planned around it.</p>
          </div>
          <Image className="shot" src={moves} alt="The board lists the jobs a new forecast moves, with the label limit behind each one" sizes="(min-width: 900px) 45vw, 100vw" />
        </section>
        <section className="split">
          <Image className="shot" style={{ maxWidth: "17rem" }} src={cab} alt="The cab phone shows the next field, its products, limits and a button to start" sizes="20rem" />
          <div>
            <h2>The operator measures, then starts</h2>
            <p>Each rig has a link that opens on the phone in its cab, with no account. The operator enters the wind, direction and temperature they measure and says if they see signs of an inversion. If a number is outside the limits, the field does not start.</p>
            <p>The tank matters too. If the last load could hurt the next crop, the field stays shut until a clean-out is recorded.</p>
            <p>What they enter becomes the spray record, ready as a PDF or a spreadsheet. It also lists what the label asks you to keep that is not in it.</p>
          </div>
        </section>
        <section>
          <h2>Tested on two years of real weather</h2>
          <p>We replayed 296 days of 2026 at ten weather stations in the Corn Belt. The plans saw only forecasts that were already out at that hour, and were judged on the wind the airport then measured. The lists of jobs were made up: three rigs and 18 jobs a day.</p>
          <div className="bars" role="img" aria-label="Acres a day sprayed inside the limits. Boomboard 1,095. A sheet of calm hours 995. Strictest label first 987. Nearest field first 827.">
            {([["Boomboard", 1095.3], ["A sheet of calm hours", 994.5], ["Strictest label first", 987.1], ["Nearest field first", 826.6]] as const).map(([n, v], i) => <div key={n} className={i ? undefined : "us"}><span>{n}</span><i style={{ width: `${(v / 1095.3) * 100}%` }}>{Math.round(v).toLocaleString("en-US")} acres</i></div>)}
          </div>
          <p style={{ marginTop: "1rem" }}>That is about 10% more acres a day inside the limits than the best simple way, or 101 acres, with a likely range of 86 to 116. It did worse than that simple way on 54 of the 296 days. <Link href="/method">Read how we tested it, and where it falls short</Link>.</p>
        </section>
        <section className="split">
          <div><h2>What it does not do</h2><ul><li>It does not decide go or no-go. The licensed applicator does.</li><li>It does not know a label until you enter it. One label is ready to start from: Engenia for 2026 and 2027.</li><li>It can miss an inversion. Forecasts of still air are often wrong, so the operator&apos;s own check is always asked for.</li><li>It does not steer sprayers or read their computers.</li></ul></div>
          <div><h2>Start with your own list</h2><p>Paste tomorrow&apos;s work orders from a spreadsheet, bring your fields as GeoJSON or CSV, and have a plan the same morning. The first 30 days are free, and no card is needed.</p><div className="row"><Link className="button main" href="/sign-up">Start a free month</Link><Link href="/pricing">See prices</Link></div></div>
        </section>
      </div>
    </main>
  );
}
