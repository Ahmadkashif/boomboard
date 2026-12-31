import { farm, spray } from "./farm";
import { pdf, type Person, upload } from "./helpers";

const product = async (p: Person) => (await p.ok("POST", "/api/products", { name: "SECRET-A" })).product.id as string;
const field = async (p: Person) => (await p.ok("POST", "/api/fields", { name: "SECRET-A", lat: 42, lon: -93, acres: 50, crop: "Corn" })).field.id as string;
const rig = async (p: Person) => (await p.ok("POST", "/api/rigs", { name: "SECRET-A", acres_per_hour: 60 })).rig.id as string;

/**
 * One line for each address with an id in it. `make` creates the thing as its owner and returns its address.
 * The isolation test tries every method on it from another workspace. A route that is missing here fails the test.
 */
export const cases: Record<string, { make: (p: Person) => Promise<string>; change?: unknown }> = {
  "/api/files/[id]": { make: async (p) => `/api/files/${(await p.ok("POST", "/api/files", upload("secret.pdf", pdf))).file.id}` },
  "/api/products/[id]": { make: async (p) => `/api/products/${await product(p)}`, change: { name: "stolen" } },
  "/api/fields/[id]": { make: async (p) => `/api/fields/${await field(p)}`, change: { name: "stolen", lat: 42, lon: -93, acres: 50, crop: "Corn" } },
  "/api/rigs/[id]": { make: async (p) => `/api/rigs/${await rig(p)}`, change: { name: "stolen", acres_per_hour: 60 } },
  "/api/rigs/[id]/clean": { make: async (p) => `/api/rigs/${await rig(p)}/clean`, change: { method: "stolen" } },
  "/api/jobs/[id]": { make: async (p) => `/api/jobs/${(await p.ok("POST", "/api/jobs", { field_id: await field(p), products: [await product(p)], acres: 50 })).job.id}`, change: { acres: 1 } },
  "/api/plan/[id]": { make: async (p) => { await farm(p); return `/api/plan/${(await p.ok("POST", "/api/plan")).id}`; }, change: { keep: [] } },
  "/api/records/[id]": { make: async (p) => `/api/records/${await spray(p)}`, change: { text: "stolen" } },
};

/** Routes that do not need a workspace. Everything else must answer 401 to a stranger. */
export const open = ["/api/auth/[...all]", "/api/contact", "/api/health", "/api/sample", "/api/billing/webhook", "/api/shared/[token]"];
