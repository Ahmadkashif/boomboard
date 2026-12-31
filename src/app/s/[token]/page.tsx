import type { Metadata } from "next";
import { Cab } from "@/client/cab";
import { cabState } from "@/product/cab";
import type { RigRow } from "@/product/model";
import { pageShare } from "@/server/page";

export const metadata: Metadata = { title: "Your jobs", robots: "noindex" };
export default async function Page({ params }: PageProps<"/s/[token]">) {
  const { token } = await params, visit = await pageShare<RigRow>("rig", token);
  return <Cab token={token} first={cabState(visit.workspaceId, visit.workspaceName, visit.row)} />;
}
