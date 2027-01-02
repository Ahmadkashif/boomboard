# Boomboard

A dispatch board for farm supply branches that run several sprayers. It plans which rig goes to which field and when, inside each product label's wind, heat, inversion, rain and time-of-day limits. When the forecast changes it shows what to move and why. Operators work from a link on the cab phone, and what they enter becomes the spray record. That record does not hold everything a label asks for, and it lists what is missing.

The licensed applicator always decides go or no-go.

## Run it

Needs Node 24.

```sh
npm ci
npm run build && npm start   # http://127.0.0.1:5243
```

Or `docker compose up --build`. For work on the code: `npm run dev`. The database makes itself on the first start.

- **Sample:** press "Try it with sample data" on the home page, or run `npm run seed` for a sample account. It opens on a June morning, with the day before already sprayed: finished and canceled jobs, records, clean-outs and history.
- **Settings:** copy `.env.example` to `.env`. Without keys it still works: no payments, and emails go to an outbox that `npm run outbox` prints.
- **Health check:** `/api/health`.
- **Backup:** `npm run backup` copies the database and files while the server runs. To restore, stop the server, put the copy in `DATA_DIR` and start it.

## Test it

```sh
npm run typecheck
npm test                              # engine, API and isolation tests
PW_CHANNEL=chrome npm run test:e2e    # whole journeys on laptop and phone, with axe
```

No test calls the real weather service.

## How well it plans

`scripts/backtest.ts` replays seasons. Plans see only National Weather Service forecasts (LAMP) that were already out at that hour, and are judged on the wind the airport then measured. Ten Corn Belt stations, every fourth day, three rigs, 18 **made-up** jobs a day, half with the Engenia limits and half with a 15 mph limit. Settings were chosen on 2025. One of them, how much the plan likes to finish early, was changed after 2026 had been run once. It was picked on 2025, to share work more evenly between rigs, and cost 1 acre a day.

| 2026, 296 days | Acres a day inside limits | Boomboard ahead by (95% range) |
|---|---|---|
| **Boomboard** | **1,095** | |
| A sheet of calm hours from the forecast | 995 | 101 (86 to 116), about 10% |
| Strictest label first, then hop to what is open | 987 | 108 (93 to 125) |
| Nearest field first | 827 | 269 (245 to 293) |

It was worse than the calm-hours sheet on 54 of the 296 days. It drives a little further (149 miles against 142) and has slightly more acres rained on in the drying hours (57 a day against about 51). Station days near each other share weather, so the true uncertainty is wider than the range. Raw numbers: `docs/backtest.json`.

The first version lost to a dispatcher who hops by the live wind (800 acres against 984 on 2025). That is why the board has "What could start now", which works from measured wind.

**Inversion warning**, checked against thermometers at 1.5 and 10 ft at two Iowa sites: red catches 56 to 77% of inversion hours, red and yellow together 83 to 98%, and red is right only 16 to 66% of the time. So the operator's own check can't be skipped.

## How it is built

- `src/engine/` plans and judges. Plain TypeScript with no web or database code, so it also runs in the browser for "what if" and on the home page.
- `src/product/` joins the engine to the database: board, cab, weather, papers, watcher.
- `src/server/` is the shared kit for accounts, workspaces, files, plans and share links.
- `src/product/weather.ts` holds the forecast sources. To add one, write `cellOf` and `read`. The server fetches, keeps one copy per grid square, waits longer after each failure, and never plans on a forecast read over three hours ago.
- `src/engine/labels/` holds labels we have read, each limit with its words and page.

See `STATUS.md` for what is proven and what is missing, `DATA_LICENSES.md` for sources, `docs/PRODUCT.md`, `docs/MARKET.md`, `docs/METHOD.md` and `brand/BRAND.md`.

## Licence

Copyright (c) 2026 Ahmad Kashif. AGPL-3.0, see `LICENSE`: if you host a changed version for others, you must share your changes. Fonts, data and packages by others keep their own licences, listed in `DATA_LICENSES.md`.
