# Boomboard

A dispatch board for custom applicators that plans every sprayer's day around the label and the wind. Folder name: `sprayplan`.

## The buyer

The application or operations manager at an independent ag retailer or co-op branch that runs about 3 to 20 sprayers for hire. The daily user is the dispatcher. The operators in the cabs use it on a phone.

## Their job today

Before six in the morning the dispatcher has a stack of work orders, a whiteboard, a weather app and a phone. Each product in each tank has its own limits. By mid-morning the wind picks up, half the board is wrong, and the plan is rebuilt by phone. Dispatch software shows the jobs, the machines and a weather map. A person still has to hold every label in their head.

## The promise

See which fields can be sprayed, by which rig, at which hour, inside the label limits you entered. When the forecast changes, see exactly which jobs should move and why, and send the change to the cab.

## Who we serve better

Independent retailers with 3 to 20 rigs. The big dispatch suites are sold with back-office systems and treat weather as a map to look at. The free spray checkers look at one field at one moment. Boomboard joins the two: a fleet plan, checked hour by hour against each label. It works beside the system that makes the work orders, by pasting or uploading a spreadsheet.

## The journey

1. Land on the site, open the sample morning without an account, drag the wind up and watch the board change.
2. Sign up. Name the branch, choose its place on the map and its working hours.
3. Add rigs, products and fields. Start from the bundled Engenia label or type limits in from any label. Each limit keeps its wording and page.
4. Paste or upload the day's work orders. Fix the lines that could not be read.
5. Press Plan. See a lane per rig with travel, clean-outs, loading and spraying, and the jobs that cannot go with the reason.
6. Move a job by hand if you know better. The board says what the label limit would be and lets a named person lock it.
7. Send each operator their list. They open it on a phone, record the wind and temperature they measured, and start. The applicator decides go or no-go.
8. The forecast refreshes. The board shows which jobs should move and why. Accept all, some or none.
9. Finish. Download the spray records and the day's plan. Come back tomorrow and the unfinished jobs are waiting.

## Acceptance criteria

1. A plan never puts a job in an hour that breaks a limit entered for any product in its tank, unless a named person locked it there. Tested against random cases.
2. Every blocked hour says which product, which limit, the forecast value and the label wording behind it.
3. A clean-out is added when what was in the tank could hurt the next crop, or when a label asks for it. A job after a missing clean-out cannot be started.
4. A new forecast gives a list of moves in plain words with the reason. Started and locked jobs do not move.
5. Forty jobs and eight rigs are planned in under two seconds on a laptop.
6. Work orders come in by paste, CSV or form, with a screen to correct bad lines.
7. The operator can do their whole part on a 360 px phone, and must record measured wind, direction and temperature to start. A reading outside the label stops the start.
8. The spray record holds the readings, times, product, rate, operator and forecast copy, and comes out as CSV and PDF. It says which of the label's records it does not hold.
9. Forecasts come from the US National Weather Service behind an adapter. If it is down or old, the board says so and shows the age.
10. One workspace can never see another's data.
11. Plans are scored on past forecasts and the weather that really came, against planning without a forecast. The README and the site give the result, good or bad.
12. The sample morning works with no account and is marked as sample data.

## Not in version one

- Reading a label PDF by machine. A wrong limit is worse than typing one.
- Tracking machines by satellite, or sending jobs to a cab display.
- Aerial and drone work.
- Places outside the United States. The forecast source covers the US only.
- Checking runoff points, endangered species bulletins or training records. The board reminds; it does not check.
- Keeping every record a label asks for. The spray record lists what it leaves out.
- Blending, billing and inventory.
