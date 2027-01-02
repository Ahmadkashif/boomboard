import { start, day, from, to } from "./demo-work";
import { sampleFields, sampleTimeZone as tz } from "@/engine/samplework";
import { Axis, Key, Strip } from "./strip";

const s = start(), show: [string, string][] = [["North 160", "Engenia, 3 to 10 mph"], ["Long quarter", "Sample corn herbicide, up to 15 mph"], ["Grandpa's", "Sample insecticide, up to 10 mph"]];
/** One made-up day through three sets of limits, worked out by the same code as the board. */
export const Strips = () => (
  <figure><figcaption>One windy day in June, through three sets of limits. The weather is made up.</figcaption>
    {show.map(([name, limits]) => <div key={name} className="dayrow"><p>{limits}</p><Strip row={{ ...s.strips[`j${sampleFields.findIndex((f) => f.name === name)}`], reasonsAt: () => [] }} from={from} to={to} tz={tz} label={`${limits}, ${day}`} /></div>)}
    <Axis from={from} to={to} tz={tz} /><Key />
  </figure>
);
/** Why a forecast at 33 feet is not the wind at the boom. A drawing, not measurements. */
export const WindHeight = () => (
  <figure><figcaption>The forecast is for 33 feet up. The boom is near the ground, where the wind is lighter.</figcaption>
    <svg viewBox="0 0 340 170" aria-hidden="true">
      <path d="M0 160H340" stroke="#12313a" strokeWidth="2" /><path d="M40 160V22M33 22h14" stroke="#12313a" strokeWidth="3" /><text x="54" y="16">33 feet, the forecast</text>
      {[[28, 190], [58, 172], [88, 148], [118, 118], [148, 74]].map(([y, w]) => <path key={y} d={`M60 ${y}h${w}m-9 -5l9 5l-9 5`} fill="none" stroke="#1f5fbf" strokeWidth="2.5" />)}
      <path d="M170 143H330" stroke="#12313a" strokeWidth="5" />{[190, 220, 250, 280, 310].map((x) => <path key={x} d={`M${x - 1} 147h3l8 13h-19z`} fill="#8a63b8" />)}<text x="252" y="134">the boom</text>
    </svg>
  </figure>
);
const acres: [string, number, boolean][] = [["Boomboard", 1095, true], ["Sheet of calm hours", 995, false], ["Strictest label first", 987, false], ["Nearest field first", 827, false]];
export const TestBars = () => (
  <figure className="fig"><figcaption>Acres a day sprayed inside the limits, 2026</figcaption>
    <dl className="range">{acres.map(([name, n, us]) => <div key={name}><dt>{name}: <b>{n.toLocaleString("en-US")}</b></dt><dd aria-hidden="true"><span><i style={{ left: 0, width: `${n / 12}%`, background: us ? undefined : "#8fa5ad" }} /></span></dd></div>)}</dl>
  </figure>
);
const caught: [string, number, number, string][] = [["Hours with an inversion that red caught", 56, 77, "#c8372d"], ["Hours that red or yellow caught", 83, 98, "#b98a00"], ["Red warnings that were right", 16, 66, "#59686e"]];
export const InversionBars = () => (
  <figure className="fig"><figcaption>Of every 100, lowest to highest across two places and two years</figcaption>
    <dl className="range">{caught.map(([name, a, b, colour]) => <div key={name}><dt>{name}: <b>{a} to {b}</b></dt><dd aria-hidden="true"><span><i style={{ left: `${a}%`, width: `${b - a}%`, background: colour }} /></span></dd></div>)}</dl>
  </figure>
);
