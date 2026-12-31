import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/client/logo";
import { Nav } from "@/client/nav";

// The public address is only known when the server runs, so these pages are made on request.
export const dynamic = "force-dynamic";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <header className="site-head"><Link href="/" className="logo" aria-label="Boomboard, home"><Logo /></Link><Nav links={[["/how-it-works", "How it works"], ["/method", "Method"], ["/pricing", "Pricing"], ["/help", "Help"], ["/sign-in", "Sign in"]]} /></header>
      <div id="main">{children}</div>
      <footer className="site-foot">
        <p><strong>Boomboard</strong> plans. The licensed applicator measures the weather at the field, reads the label and decides go or no-go.</p>
        <nav aria-label="Footer"><ul className="plain">{[["/how-it-works", "How it works"], ["/method", "Method and limits"], ["/pricing", "Pricing"], ["/help", "Help"], ["/contact", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"]].map(([h, t]) => <li key={h}><Link href={h}>{t}</Link></li>)}</ul></nav>
      </footer>
    </>
  );
}
