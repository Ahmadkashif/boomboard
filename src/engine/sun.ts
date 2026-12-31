/** Sunrise and sunset, and the sun's height, from the NOAA solar equations. Good to about a minute away from the poles. */
const rad = Math.PI / 180;

function solar(t: number) {
  const c = (t / 86400000 + 2440587.5 - 2451545) / 36525;
  const mean = (280.46646 + c * (36000.76983 + c * 0.0003032)) % 360;
  const anomaly = 357.52911 + c * (35999.05029 - 0.0001537 * c);
  const e = 0.016708634 - c * (0.000042037 + 0.0000001267 * c);
  const centre = Math.sin(anomaly * rad) * (1.914602 - c * (0.004817 + 0.000014 * c)) + Math.sin(2 * anomaly * rad) * (0.019993 - 0.000101 * c) + Math.sin(3 * anomaly * rad) * 0.000289;
  const long = mean + centre - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * c) * rad);
  const tilt = 23 + (26 + (21.448 - c * (46.815 + c * (0.00059 - c * 0.001813))) / 60) / 60 + 0.00256 * Math.cos((125.04 - 1934.136 * c) * rad);
  const declination = Math.asin(Math.sin(tilt * rad) * Math.sin(long * rad));
  const y = Math.tan((tilt / 2) * rad) ** 2;
  const equation = (4 / rad) * (y * Math.sin(2 * mean * rad) - 2 * e * Math.sin(anomaly * rad) + 4 * e * y * Math.sin(anomaly * rad) * Math.cos(2 * mean * rad) - 0.5 * y * y * Math.sin(4 * mean * rad) - 1.25 * e * e * Math.sin(2 * anomaly * rad));
  return { declination, equation };
}

/** Degrees above the horizon, without the bending of light. */
export function sunHeight(t: number, lat: number, lon: number): number {
  const { declination, equation } = solar(t);
  const minutes = (t % 86400000) / 60000 + equation + 4 * lon;
  const angle = (minutes / 4 - 180) * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(declination) + Math.cos(lat * rad) * Math.cos(declination) * Math.cos(angle)) / rad;
}

/** Sunrise and sunset around the local noon nearest to `t`. Null when the sun does not rise or set. */
export function sunTimes(t: number, lat: number, lon: number): { rise: number; set: number } | null {
  const utcNoon = 43200000 - lon * 240000;
  let noon = Math.round((t - utcNoon) / 86400000) * 86400000 + utcNoon;
  noon -= solar(noon).equation * 60000;
  const edge = (sign: number) => {
    let at = noon;
    for (let i = 0; i < 3; i++) {
      const { declination, equation } = solar(at);
      const cos = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(declination)) - Math.tan(lat * rad) * Math.tan(declination);
      if (Math.abs(cos) > 1) return null;
      const trueNoon = Math.round((t - utcNoon) / 86400000) * 86400000 + utcNoon - equation * 60000;
      at = trueNoon + sign * (Math.acos(cos) / rad) * 240000;
    }
    return at;
  };
  const rise = edge(-1), set = edge(1);
  return rise === null || set === null ? null : { rise, set };
}
