// Answers like api.weather.gov with made-up weather: 6 mph from the south, 68 °F, dry.
import { createServer } from "node:http";
const one = (value, uom) => ({ uom, values: [{ validTime: `${new Date(Date.now() - 86400000).toISOString().slice(0, 11)}00:00:00+00:00/P6D`, value }] });
createServer((req, res) => {
  const properties = req.url.startsWith("/points/")
    ? { gridId: "TST", gridX: 1, gridY: 2, timeZone: "America/Chicago", relativeLocation: { properties: { city: "Testville", state: "IA" } } }
    : { updateTime: new Date(Date.now() - 3600000).toISOString(), temperature: one(20, "wmoUnit:degC"), windSpeed: one(9.656, "wmoUnit:km_h-1"), windGust: one(14, "wmoUnit:km_h-1"), windDirection: one(180), skyCover: one(20), probabilityOfPrecipitation: one(5) };
  res.setHeader("content-type", "application/json").end(JSON.stringify({ properties }));
}).listen(Number(process.argv[2]), "127.0.0.1");
