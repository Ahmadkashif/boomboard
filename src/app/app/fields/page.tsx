import type { Metadata } from "next";
import { Fields } from "@/client/fields";
import { lists } from "@/product/lists";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Fields" };
export default async function Page() {
  const { fields, branch } = lists(await pageWorkspace());
  return <><h1>Fields</h1><Fields fields={fields} base={branch && { lat: branch.lat, lon: branch.lon, name: "Branch" }} /></>;
}
