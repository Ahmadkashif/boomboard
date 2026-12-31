import type { Metadata } from "next";
import { Products } from "@/client/products";
import { library } from "@/product/library";
import { lists } from "@/product/lists";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Products" };
export default async function Page() {
  const ws = await pageWorkspace();
  return <><h1>Products and their label limits</h1><p>The label is the law. The board only knows what you enter here, so copy each limit from the label you hold, with its words.</p><Products products={lists(ws).products} files={ws.data.list<{ id: string; name: string }>("file").map(({ id, name }) => ({ id, name }))} library={library} /></>;
}
