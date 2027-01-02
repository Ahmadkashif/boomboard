# Status

Version 0.1, 2026-12-31, changed 2027-01-02. Each acceptance criterion in `docs/PRODUCT.md`, with its proof.

| # | What must be true | Proof |
|---|---|---|
| 1 | No job in an hour that breaks a limit, unless a named person locked it there | `tests/unit/engine.test.ts`, "never breaks a rule in 60 random days" and "leaves a locked job alone and shows what it breaks" |
| 2 | Every blocked hour gives product, limit, forecast value and label wording | `tests/unit/engine.test.ts`, "label limits" group |
| 3 | A clean-out is added when needed, and a job without it cannot start | `tests/unit/engine.test.ts`, "clean-outs"; `tests/api/board.test.ts`, "the cab can't start outside the limits, unchecked, or with a dirty tank" |
| 4 | A new forecast lists the moves and why. Locked and started jobs stay | `tests/unit/engine.test.ts`, "says what moves when the wind comes early, and why"; `tests/api/board.test.ts`; the sample journey in the browser |
| 5 | Forty jobs and eight rigs in under two seconds | `tests/unit/engine.test.ts`, "plans 40 jobs on 8 rigs in under two seconds" |
| 6 | Work orders by paste, CSV or form, with a screen to fix bad lines | `tests/unit/import.test.ts`; `tests/e2e/journey.spec.ts`, "set up a branch with your own data" |
| 7 | The operator does it all on a 360 px phone, and a bad reading stops the start | The same journey: 14 mph is refused, 7 mph starts |
| 8 | The record holds the readings, times, product, rate, operator and forecast copy, and comes out as CSV and PDF. It says which of the label's records it does not hold | `tests/api/board.test.ts`, "spraying, a bad refill reading, stopping short, and the record in PDF and CSV" and "a record says what its label asks for that it does not hold"; `docs/screenshots/spray-record.pdf` |
| 9 | Weather Service forecasts. If it is down or old, the board says so | `tests/api/board.test.ts`, "when the service is down it says so, waits, and never plans on old weather". Read by hand once on the real service on 2026-12-31 (one place, 190 hours read) |
| 10 | One workspace never sees another's data | `tests/api/isolation.test.ts`, every route |
| 11 | Scored on past forecasts and real weather, result published | `scripts/backtest.ts`, `docs/backtest.json`, the README and `/method` |
| 12 | The sample works with no account and is marked | `tests/e2e/journey.spec.ts`, "in the sample, a new forecast moves jobs"; `tests/api/board.test.ts`, "the sample opens with finished and canceled work" |

## Limits

- No real dispatcher or applicator has used it yet. The job lists in the test were made up. Run it beside one branch's own plan for a few weeks in spring before charging money.
- Only one label is ready to start from (Engenia, 2026 and 2027). Every other limit is typed in by the branch.
- Labels ask for wind at boom height and the forecast is for 33 feet. We compare them directly, which may be too hopeful at the lowest limit.
- The inversion warning misses some and is often wrong. The operator's own check is required.
- A cab phone needs a signal to start and finish a field.
- In the sample, Directions says that the fields are made up. On your own fields it opens a map.
- State rules are one tick for the applicator. Boomboard names Iowa's date, from a news report, and knows no other state's rule.
- Drive times use straight-line miles times 1.3, not roads.
- The Docker image and compose file were written but have not been run.
- A spray record is not complete on its own. The Engenia label asks for 24 records, and 13 of them are missing or only partly there. Each record lists them. Records are not matched to any one state's form either.

## Before launch, for the owner

- [ ] Lawyer's review of `/privacy` and `/terms`. Both are drafts.
- [ ] Trademark search for "Boomboard". It is a working name.
- [ ] `NWS_CONTACT`: the name and contact address the Weather Service asks for with each request.
- [ ] `AUTH_SECRET`, `APP_URL`, `CONTACT_EMAIL`, `SMTP_URL`, `MAIL_FROM` and the Stripe keys and prices. Without Stripe keys the app takes no money and says so.
- [ ] Without `CONTACT_EMAIL` and `SMTP_URL`, contact messages wait in the outbox. Read them with `npm run outbox`.
- [ ] A licensed applicator checks the Engenia limits against the label, and again each season.
- [ ] A server with daily backups.

## Changed in the shared kit

Only `tests/api/isolation.test.ts`, which now points at products, as the kit's guide asks. Nothing in `src/server` was changed.
