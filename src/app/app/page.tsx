import type { Metadata } from "next";
import Link from "next/link";
import { Board } from "@/client/board";
import { boardState, branchOf } from "@/product/board";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Board" };

export default async function Page() {
  const ws = await pageWorkspace();
  const steps = [
    { done: !!branchOf(ws.id), href: "/app/setup", name: "Say where your branch is", why: "The forecast and the drive times start from there." },
    { done: ws.data.count("product") > 0, href: "/app/products", name: "Enter your products and their label limits", why: "Start from a label we have read, or type the limits from yours." },
    { done: ws.data.count("rig") > 0, href: "/app/rigs", name: "Add your rigs", why: "Each one gets a link for the phone in its cab." },
    { done: ws.data.count("field") > 0, href: "/app/fields", name: "Add your fields", why: "One at a time, or from a GeoJSON or CSV file." },
    { done: ws.data.count("job") > 0, href: "/app/jobs", name: "Add the work", why: "Type a job, or paste your list of work orders." },
  ];
  if (steps.some((s) => !s.done)) return (
    <>
      <h1>Five things, then your board</h1>
      <ol className="steps" style={{ marginTop: "1.5rem" }}>{steps.map((s) => <li key={s.href}><h2 style={{ margin: 0 }}>{s.done ? <>{s.name} <small>(done)</small></> : <Link href={s.href}>{s.name}</Link>}</h2><p>{s.why}{s.done && <> <Link href={s.href}>Change it</Link></>}</p></li>)}</ol>
    </>
  );
  const state = await boardState(ws.id);
  if (!state.jobs.length) return <><h1>{state.place}</h1><p>There are no open jobs. <Link href="/app/jobs">Add the next work</Link>, or <Link href="/app/records">look at the records</Link>.</p></>;
  return <Board first={state} />;
}
