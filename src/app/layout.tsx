import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { product } from "@config";
import { env } from "@/server/env";
import "./globals.css";

// Asked for at once. If it comes too late for the first page, that page keeps the plain font instead of jumping.
const saira = localFont({ src: "../../brand/fonts/saira.woff2", weight: "100 900", display: "optional", variable: "--saira", declarations: [{ prop: "font-stretch", value: "50% 125%" }] });

const description = "Plans the day for a branch that runs several sprayers. It checks each field's hours against your label limits and the forecast, and shows what to move when the wind changes.";
export const metadata: Metadata = { metadataBase: new URL(env.appUrl), title: { default: `${product.name}: a dispatch board for farm sprayers`, template: `%s | ${product.name}` }, description, openGraph: { siteName: product.name, type: "website", description, images: [{ url: "/share.png", width: 1200, height: 630, alt: "Boomboard: when the wind moves, the plan moves" }] }, twitter: { card: "summary_large_image" } };
export const viewport = { themeColor: "#12313a" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={saira.variable}><body>{children}</body></html>;
}
