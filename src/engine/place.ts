const rad = Math.PI / 180;
/** Straight-line miles. */
export function miles(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 7917.5 * Math.asin(Math.sqrt(h));
}
/** Country roads run on a grid, so a drive is longer than a straight line. */
export const roadMiles = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => miles(a, b) * 1.3;
/** Smallest angle between two directions. */
export const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
const names = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export const compass = (degrees: number) => names[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
