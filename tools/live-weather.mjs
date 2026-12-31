// Asks the real api.weather.gov once for a place and its grid, and keeps the answer in a folder you name. usage: node tools/live-weather.mjs <folder>
// Run by hand only. No test calls it.
import { mkdirSync, writeFileSync } from "node:fs";
const out = process.argv[2]; if (!out) throw new Error("Name a folder"); mkdirSync(out, { recursive: true });
const ask = async (path, file) => {
  const r = await fetch(`https://api.weather.gov${path}`, { headers: { "user-agent": "Boomboard/1.0", accept: "application/geo+json" } });
  console.log(r.status, path); if (!r.ok) process.exit(1);
  const j = await r.json(); writeFileSync(`${out}/${file}`, JSON.stringify(j)); return j;
};
const p = (await ask("/points/42.02,-93.55", "point.json")).properties;
await new Promise((r) => setTimeout(r, 2000));
await ask(`/gridpoints/${p.gridId}/${p.gridX},${p.gridY}`, "grid.json");
