# Market check: Boomboard

Seen on 2026-12-31. "Our estimate" marks numbers that are ours and not a source's.

## Who buys

The operations or custom application manager at a farm supply branch (co-op or independent) that runs 3 to 15 sprayers. A dispatcher at the same branch uses it every day in season, about April to September.

- Custom application was worth about $2 billion to US retailers in 2025, down 13% on the year. [CropLife 100, 2025 and 2026 reports](https://www.croplife.com/top-100/).
- The ten biggest retailers had 3,776 locations in 2025, 71% of the locations of the CropLife 100. That makes about 5,300 for the hundred. Same source. The big ones mostly run their own or a large vendor's system.
- Farm supply wholesaling (NAICS 42491) had 9,322 US establishments in 2023, as [quoted by Vantainsights](https://vantainsights.com/) from Census data. We could not confirm this at the Census, whose service needs a key.
- **Not known:** how many of those branches run sprayers, and how many rigs each has. We found no public count.

**Our estimate** of branches that fit: 9,322 less the 3,776 of the top ten leaves about 5,500. If four in ten run three or more sprayers, that is about 2,200 branches. The four in ten is a guess. Ten calls to managers would test it.

## What they earn and lose

A self-propelled sprayer earns a median of $10.50 an acre in Iowa ($6 to $20), by the [2026 custom rate survey as reported by KLEM](https://klem1410.com/2026/04/06/2026-iowa-farm-custom-rate-survey/). In our replay the plan sprayed about 34 more acres a rig a day inside the limits than the best simple way. The job lists were made up, so this is no promise. Even five more acres a rig a day at that rate is about $50 a day.

## Rivals

| Who | What it is | Public price | Where it falls short for this buyer |
|---|---|---|---|
| Slingshot Dispatch Pro (AgSync), Raven / CNH | Full dispatch: orders, map, routes, field crews | Not public | We found no claim that it re-plans by label limits when the forecast changes |
| [Agvance SKY Dispatch](https://agvance.net/products/agronomy/dispatch) | Dispatch inside a retailer's accounting suite | "Get a Consultation" | Needs the suite |
| [Operations Center PRO Dispatch](https://deere.com/en/news/all-news/pro-ag-retailers), John Deere | Successor to AgLogic, 2023 | Not found | Strongest with Deere machines |
| [AgCinect](https://www.capterra.com/p/177027/AgCinect/) | Work orders and dispatch | $100 a user a month (Capterra) | No weather plan mentioned |
| Spraye | Lawn care scheduling | From $69.99 a month | Made for lawns |
| Bayer, AGSIST and SD Mesonet spray tools | Hour by hour spray weather for one place | Free | One field at a time, no rigs, no jobs, no tank |
| Whiteboard, phone and a weather app | What most branches we aim at use (our estimate) | Free | Someone redoes it by phone when the wind changes |

**Where we aim to be better:** the branch with 3 to 10 rigs, mixed machine makes, and no dispatch suite, that sprays products with tight wind limits next to crops they can hurt. For them: a plan that carries the label's words, shows every move with its reason, and opens in the cab without an account.

**Where rivals are better:** billing, inventory, machine data, shapefiles, long customer lists and support by phone.

## Price

![Demand and supply for the full branch plan](price-curve.svg)

All of this table is our estimate, for the middle plan (up to 10 rigs), on 2,200 branches of which we could reach one in ten in two years, so 220 buyers.

| Price a month | Share likely to stay | Branches | Revenue a month | Cost to serve a month | Left over |
|---|---|---|---|---|---|
| $199 | 34% | 75 | $14,900 | $1,900 | $13,000 |
| $349 | 27% | 59 | $20,600 | $1,500 | $19,100 |
| **$549** | **19%** | **42** | **$23,100** | **$1,100** | **$22,000** |
| $799 | 11% | 24 | $19,200 | $600 | $18,600 |
| $1,190 | 5% | 11 | $13,100 | $300 | $12,800 |

- **Cost to serve one branch:** about $25 a month. Hosting and backup $6, email $1, card fees about $16, one hour of help spread over the year. Forecasts are free.
- **Chosen price:** $549 for a full branch, $249 for up to four rigs, $1,090 for a region with 25. That is $44 to $62 a rig when full. The brief's range was $100 to $300 a rig. We start under it because the product is new and has no reference customers.
- **Risk:** the season is six months. A branch that pays only in season is worth about half a year of revenue.

## The first 100 customers

Where they gather: state ag retailer associations (Illinois Fertilizer & Chemical Association, Agribusiness Association of Iowa, Minnesota Crop Production Retailers), their winter shows from December to February, and the pesticide applicator training that states run each winter. University extension weed scientists who teach the dicamba course know the dispatchers by name.

1. **First 5, by hand.** Branch managers within driving distance. Sit beside the dispatcher for one morning and enter their list.
2. **To 25.** Ask each for one neighbor branch. Show at one state winter show.
3. **To 100.** Co-ops with several branches: start with one branch, then the region plan. A short talk on wind windows at applicator training.

First message for the owner to send. We have contacted nobody.

> Subject: Tomorrow's spray list, planned around the wind
>
> Hi [name], I made a dispatch board for branches that run a few sprayers. You paste tomorrow's work orders, and it shows which rig should go where and when, inside each label's wind and time limits. When the forecast changes it shows what to move and why.
>
> Could I sit with your dispatcher for one morning this month and run your real list through it? It costs nothing, and you keep the plan either way. If it is no better than your whiteboard, I would like to know why.
>
> [owner's name and phone]

## What needs the owner

- A trademark search for Boomboard, and a domain.
- Hosting with a disk that is backed up, an https address, `AUTH_SECRET`.
- A name and contact for the Weather Service (`NWS_CONTACT`), which asks callers for one.
- Email sending (`SMTP_URL`, `MAIL_FROM`) and `CONTACT_EMAIL`.
- Stripe keys and three prices.
- A lawyer for the terms and privacy drafts, above all who is responsible for a bad spray, and insurance.
- A licensed applicator or extension specialist to read the Engenia limits and the record fields before a paying customer relies on them.
