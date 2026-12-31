import type { Metadata } from "next";
import Link from "next/link";
import { ImportJobs, JobForm, JobList } from "@/client/jobs";
import { lists } from "@/product/lists";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Jobs" };
export default async function Page({ searchParams }: PageProps<"/app/jobs">) {
  const ws = await pageWorkspace(), { fields, products, rigs, jobs, tz, now } = lists(ws), { edit } = await searchParams, all = { fields, products, rigs, tz, now };
  if (!products.length) return <><h1>Jobs</h1><p>A job needs a product. <Link href="/app/products">Add your products first</Link>.</p></>;
  return (
    <>
      <h1>Jobs</h1>
      <div className="two">
        <div><JobList jobs={jobs} editing={typeof edit === "string" ? edit : undefined} {...all} /><section className="sec panel"><h2>Paste a list of work orders</h2><ImportJobs {...all} /></section></div>
        <aside className="panel"><h2>Add a job</h2>{fields.length ? <JobForm {...all} /> : <p>You have no fields yet. <Link href="/app/fields">Add a field</Link>, or paste a list that has latitude and longitude.</p>}</aside>
      </div>
    </>
  );
}
