# Sources and licenses

No government data file is in this folder. Numbers from them are in `docs/backtest.json` and the README.

| What | Where | Terms, as written there | Used for |
|---|---|---|---|
| Forecasts | US National Weather Service API, https://www.weather.gov/documentation/services-web-api | "All of the information presented via the API is intended to be open data, free to use for any purpose." | The product, live. No endorsement is implied |
| Old forecasts (LAMP) and airport weather | Iowa Environmental Mesonet, https://mesonet.agron.iastate.edu/ | "in the public domain and may be used freely by anyone for any lawful purpose" | The replay test |
| Air temperature at 1.5 and 10 ft | Iowa State soil moisture network, by the same service | Same | The inversion check |
| DTN article of March 5, 2026 on state limits for dicamba | Linked in `src/engine/labels/engenia-2026.json` | We state one fact from it, in our own words, and name it | The Iowa date in the sample |
| Engenia label, EPA Reg. No. 7969-507, dated 2026-02-06 | Copy hosted by Ohio State University Extension, linked in `src/engine/labels/engenia-2026.json` | A public pesticide label. We quote single sentences with page numbers and link to it | Starter limits |
| Saira typeface | https://github.com/Omnibus-Type/Saira, by npm `@fontsource-variable/saira` | SIL Open Font License 1.1, in `brand/fonts/OFL.txt` | All text |
| Nozzle colours | ISO 10625 colour names, colours picked by us | Facts | The boom drawing |

Open-Meteo was looked at and not used: its free service is for non-commercial use.

Early in the research three addresses were asked for pages although their robots.txt asks crawlers to stay away: ordspub.epa.gov, assets.greenbook.net and api.weather.gov. Nothing from the first two shaped the product. The third is a documented public API, and the product uses it as its documentation describes.

Everything in the sample is made up: growers, fields, operators, weather, and two of its three products.

Code libraries and their licenses are in `package-lock.json`. All are MIT, Apache-2.0, ISC, BSD or similar.
