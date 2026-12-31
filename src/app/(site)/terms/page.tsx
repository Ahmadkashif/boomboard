import type { Metadata } from "next";
export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };
// DRAFT: needs a lawyer's review before launch, above all the parts on responsibility. The owner must add the company's name, address and governing law.
export default function Page() {
  return (
    <main className="page narrow"><h1>Terms</h1>
      <section><h2>What Boomboard is</h2><p>A planning tool. It compares forecasts with limits that your branch enters and suggests an order of work.</p></section>
      <section><h2>What stays with you</h2><p>The product label and your state&apos;s rules decide what is allowed. The licensed applicator reads the label, measures the weather at the field, looks for an inversion and sensitive neighbors, and decides whether to spray. You check that the limits in Boomboard match the label in your hand. Forecasts can be wrong, and so can we.</p></section>
      <section><h2>Your account</h2><p>Use your own name. Keep your password and the cab links safe. Enter only data you may share.</p></section>
      <section><h2>Your data</h2><p>It is yours. We use it only to run the service for you.</p></section>
      <section><h2>Paying and stopping</h2><p>Plans run by the month. Stop whenever you like, and the plan ends with the month you paid for. You can still read and download your data after that.</p></section>
      <section><h2>If something goes wrong</h2><p>We work to keep the service running, and can&apos;t promise it always will. Have another way to dispatch if it is down.</p></section>
    </main>
  );
}
