import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { rigColours } from "@/client/boom";
import { PricePick } from "@/client/price-pick";
export const metadata: Metadata = { title: "Pricing", description: "Priced by the branch, by how many rigs you run. The first 30 days are free.", alternates: { canonical: "/pricing" } };
export default function Page() {
  return (
    <main className="page">
      <div className="priced">
        <div><h1>One price for the branch</h1><p>Everyone at the branch and every cab phone is included. Start with {product.trialDays} days free and no card. Stop in any month, and take your records with you.</p><p><Link className="button main" href="/sign-up">Start a free month</Link></p></div>
        <PricePick plans={product.plans.map(({ id, name, monthly, limits }) => ({ id, name, monthly, limits: { rigs: limits.rigs } }))} />
      </div>
      <ul className="plans plain">{product.plans.map((p, n) => (
        <li key={p.id}>
          <svg viewBox="0 0 250 78" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4H250" stroke="#12313a" strokeWidth="7" />{Array.from({ length: p.limits.rigs }, (_, i) => { const wide = 250 / p.limits.rigs, x = wide * (i + 0.5); return <path key={i} d={`M${x - 1.5} 10h3L${x + wide * 0.46} 78H${x - wide * 0.46}z`} fill={rigColours[n]} />; })}</svg>
          <h2>{p.name}</h2><p className="price">${p.monthly.toLocaleString("en-US")} a month</p>
          <p>Up to {p.limits.rigs} rigs, {p.limits.members} people with accounts and {p.limits.storageMb / 1000} GB of label files. About ${Math.round(p.monthly / p.limits.rigs)} a rig when full.</p>
        </li>))}</ul>
      <section className="split">
        <div><h2>If you only spray in season</h2><p>Pay for the months you spray. When you stop, the board can&apos;t be changed, but you can still read and download everything. Start again next spring where you left off.</p></div>
        <div><h2>What every plan has</h2><p>The board, the cab phones, forecasts for every field, email when the plan breaks, spray records and clean-out records. Prices are in US dollars, before tax.</p></div>
      </section>
    </main>
  );
}
