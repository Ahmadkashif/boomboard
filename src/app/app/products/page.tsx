import type { Metadata } from "next";
import { Products } from "@/client/products";
import { askOwner, canDelete } from "@/product/finished";
import { library } from "@/product/library";
import { lists } from "@/product/lists";
import type { ProductRow } from "@/product/model";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Products" };
export default async function Page() {
  const ws = await pageWorkspace();
  return <><h1>Products and their label limits</h1><p>The label is the law. The board only knows what you enter here, so copy each limit from the label you hold, with its words.</p><Products products={lists(ws).products} kept={ws.data.list<ProductRow>("product").filter((p) => !canDelete(ws, p)).map((p) => p.id)} ask={[askOwner(ws), askOwner(ws, "change it")]} files={ws.data.list<{ id: string; name: string }>("file").map(({ id, name }) => ({ id, name }))} library={library} /></>;
}
