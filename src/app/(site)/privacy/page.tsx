import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };
// DRAFT: needs a lawyer's review before launch. The owner must add the company's name and address.
export default function Page() {
  return (
    <main className="page narrow"><h1>Privacy</h1>
      <p>What we keep, why, and how to remove it.</p>
      <section><h2>What we keep</h2><ul><li>Your name, email address and a scrambled form of your password.</li><li>What your branch enters: products, label files, fields with their location and grower, rigs, jobs, plans.</li><li>Spray records, with the applicator&apos;s name, license number and what they measured.</li><li>A history of changes with names and times.</li><li>What you write on the contact page, with your name and email address, so we can answer.</li><li>For a short time, internet addresses, to stop password guessing.</li></ul></section>
      <section><h2>Who sees it</h2><p>The people in your workspace. A cab link shows one rig&apos;s jobs to anyone who has the link. To get a forecast, our server sends the location of a field to the US National Weather Service, without your name or the grower&apos;s. If you pay, Stripe handles your card and we never see its number. Emails go through our mail provider. We don&apos;t sell data, show ads or use tracking cookies.</p></section>
      <section><h2>Cookies</h2><p>One, to keep you signed in. The cab phone page also keeps the operator&apos;s name, license number and nozzle on that phone, so they don&apos;t have to be typed again.</p></section>
      <section><h2>Getting it out and deleting it</h2><p>An owner can download everything, and can delete the workspace. Deleting removes it at once from the live system, and from backups as they are replaced. Your spray records may have to be kept by law, so download them first. Sample workspaces are deleted after 24 hours.</p></section>
    </main>
  );
}
