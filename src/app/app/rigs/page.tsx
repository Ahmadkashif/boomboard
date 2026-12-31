import type { Metadata } from "next";
import { Rigs } from "@/client/rigs";
import { lists } from "@/product/lists";
import { pageWorkspace } from "@/server/page";
import { getShare } from "@/server/share";

export const metadata: Metadata = { title: "Rigs" };
export default async function Page() {
  const ws = await pageWorkspace(), { rigs, products } = lists(ws);
  return <><h1>Rigs</h1><Rigs rigs={rigs} links={Object.fromEntries(rigs.map((r) => [r.id, getShare(ws, "rig", r.id)]))} products={products.map(({ id, name }) => ({ id, name }))} /></>;
}
