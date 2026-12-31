/** Everything a product changes first. Safe to import anywhere: no secrets here. */
export type Limits = { members: number; storageMb: number } & Record<string, number>;
export type Plan = {
  id: string;
  name: string;
  /** Shown to buyers. The amount charged is set in Stripe under the price id. */
  monthly: number;
  currency: string;
  /** Name of the environment variable that holds the Stripe price id. */
  stripePriceEnv?: string;
  limits: Limits;
};

export const product = {
  name: "Boomboard",
  /** Short, lower case. Used for cookies and file names. */
  slug: "boomboard",
  port: 5243,
  trialDays: 30,
  /** What a new workspace gets during its trial, and what a sample workspace gets. */
  trial: { id: "trial", name: "Free trial", monthly: 0, currency: "USD", limits: { members: 10, storageMb: 200, rigs: 10 } } as Plan,
  plans: [
    { id: "small", name: "Small branch", monthly: 249, currency: "USD", stripePriceEnv: "STRIPE_PRICE_SMALL", limits: { members: 5, storageMb: 1000, rigs: 4 } },
    { id: "branch", name: "Full branch", monthly: 549, currency: "USD", stripePriceEnv: "STRIPE_PRICE_BRANCH", limits: { members: 20, storageMb: 5000, rigs: 10 } },
    { id: "region", name: "Region", monthly: 1090, currency: "USD", stripePriceEnv: "STRIPE_PRICE_REGION", limits: { members: 60, storageMb: 20000, rigs: 25 } },
  ] as Plan[],
  uploads: {
    maxMb: 20,
    /** Checked against the bytes of the file, not its name. */
    types: ["application/pdf", "image/png", "image/jpeg", "text/csv", "text/plain"],
  },
};
