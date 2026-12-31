import type { Metadata } from "next";
import { ContactForm } from "@/client/contact-form";
export const metadata: Metadata = { title: "Contact", description: "Write to the people behind Boomboard.", alternates: { canonical: "/contact" } };
export default function Page() {
  return (
    <main className="page">
      <h1>Write to us</h1>
      <div className="contact">
        <div><p>Say which branch you are with and what you were trying to do. We most want to hear about a limit or a plan that looks wrong.</p><ContactForm /></div>
        <aside className="warn"><h2>A spill, drift or someone exposed?</h2><p>Don&apos;t wait for us. We can&apos;t help with those.</p><ol><li>Follow the emergency numbers and first aid on the product&apos;s label.</li><li>Call your state&apos;s pesticide office about a spill or a drift complaint.</li></ol></aside>
      </div>
    </main>
  );
}
