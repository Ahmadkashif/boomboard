/** Checks sent plans against each new forecast every 15 minutes while the server runs. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production" || process.env.WATCH?.trim() === "off") return;
  const { watchOnce } = await import("./product/watch.ts");
  setInterval(() => { void watchOnce(); }, 15 * 60000).unref();
}
