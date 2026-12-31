import Link from "next/link";
import type { ReactNode } from "react";
import { Do } from "@/client/account-forms";
import { Logo } from "@/client/logo";
import { Nav } from "@/client/nav";
import { pageWorkspace } from "@/server/page";
import { standing } from "@/server/plans";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ws = await pageWorkspace();
  const { state, trialEndsAt, billing } = standing(ws.id);
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <header className="app-head">
        <Link href="/app" className="logo" aria-label="Boomboard, open the board"><Logo /></Link>
        <Nav links={[["/app", "Board"], ["/app/jobs", "Jobs"], ["/app/fields", "Fields"], ["/app/products", "Products"], ["/app/rigs", "Rigs"], ["/app/records", "Records"], ["/app/setup", "Branch"], ["/app/history", "History"], ["/app/settings", "Workspace"], ...(ws.sample ? [] : [["/app/account", "Account"] as [string, string]])]} />
        {!ws.sample && <><p className="who">{ws.name}</p><Do path="/api/auth/sign-out" then="/">Sign out</Do></>}
      </header>
      {state === "sample" && <p role="note" className="band">Sample data and made-up weather, set to a June morning. It is deleted after 24 hours. <Link href="/sign-up">Create an account to use your own</Link></p>}
      {state === "trial" && billing && <p role="note" className="band">Free trial until {trialEndsAt.slice(0, 10)}. <Link href="/app/settings#plan">See plans</Link></p>}
      {state === "ended" && <p role="note" className="band">Your free trial has ended. You can read and export everything. <Link href="/app/settings#plan">Choose a plan to make changes</Link></p>}
      <main id="main" className="app">{children}</main>
    </>
  );
}
