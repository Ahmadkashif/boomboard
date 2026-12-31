import type { Metadata } from "next";
import { Setup } from "@/client/setup";
import { branchOf } from "@/product/board";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Branch" };
export default async function Page() {
  const b = branchOf((await pageWorkspace()).id);
  return <><h1>Your branch</h1><Setup branch={b ?? null} /></>;
}
