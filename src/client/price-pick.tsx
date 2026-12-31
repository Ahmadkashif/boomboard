"use client";
import { useState } from "react";
type P = { id: string; name: string; monthly: number; limits: { rigs: number } };
export const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
/** Which plan fits, and what a year of it costs when you only pay for the months you spray. */
export function PricePick({ plans }: { plans: P[] }) {
  const [rigs, setRigs] = useState(3), [months, setMonths] = useState(7);
  const plan = plans.find((p) => rigs <= p.limits.rigs) ?? plans[plans.length - 1];
  return (
    <div className="pick">
      <div><label htmlFor="pk-r">Rigs you run: {rigs}</label><input id="pk-r" type="range" min={1} max={plans[plans.length - 1].limits.rigs} value={rigs} onChange={(e) => setRigs(+e.target.value)} /></div>
      <div><label htmlFor="pk-m">Months you spray: {months}</label><input id="pk-m" type="range" min={1} max={12} value={months} onChange={(e) => setMonths(+e.target.value)} /></div>
      <p role="status"><strong>{dollars(plan.monthly * months)} a year</strong> {plan.name}, {months} {months === 1 ? "month" : "months"} at {dollars(plan.monthly)}. That is {dollars(Math.round((plan.monthly * months) / rigs))} a rig for the year.</p>
    </div>
  );
}
