# Changelog

Per minor version; numbers are pull requests. The dashboard checks the integration's data format
(`api` on `sensor.mpc_heating_status` and in mpc.json): it understands 1–2 and shows a warning
outside that range.

## v1.31.0
Goes with HeatMind 1.58.0 and moprecont 1.38.0.

- Control page: the switch **Usual control (to compare)**, with the days used this month and the days that are planned. On those days the house is heated as without the optimiser, so you can measure what it saves.

## v1.30.0
Goes with HeatMind 1.57.0 and moprecont 1.36.0.

- **What the electricity cost**, on the Electric tab and with its check on the Health tab: what heat pump, car, household and all of them together paid per kWh against the average price, over 24 or 48 hours. Electricity from the battery counts for what it cost when it was charged; own solar power is not bought and stays out of it. Next to it is what it would have been without battery and sun.

## v1.29.0
Goes with HeatMind 1.56.0 and moprecont 1.35.0.

- Health tab: **Copy debug report**, with your settings, the state of every sensor and what HeatMind read, decided and sent in the last 24 hours. With an older HeatMind the button says which version it needs.
- Health tab: **Anonymise**, ticked by default. Rooms and entities get a number in both reports; without the tick they keep their names. People are never in it.
- Copying works in Safari too. Where the browser does not allow it (Home Assistant over http), the text is shown to copy by hand, and that box can now be closed.
- Three sensor names on the Health tab were still Dutch on the English page.

## v1.28.0
Goes with HeatMind 1.55.0 and moprecont 1.34.0; older versions keep working and show a heat pump as before.
- **A house on gas, district heat or an electric boiler is shown as one.** House, Diorama, Control and the cards name and draw what stands there: a boiler with flame and flue, or the exchanger of district heating. No heat pump, compressor or COP ([#99](https://github.com/Kwabratseur/heatmind-dashboard/issues/99)). The tour and *Explain every field* use the same names.
- **Fuel is a flow of its own** in the energy pictures, with its own price, and with the heat that leaves through the flue. It no longer counts as electricity.
- **Every page and card reads the house in one place** (`www/house/huis_data.js`): one way to fetch the data, one description of the installation. They no longer guess what is there from the sensors that happen to exist.
- Health names the forms of HeatMind 1.55 when a sensor is missing.

## v1.27.0
Preparation for a game around the Diorama, a package of its own (heatmind-game). In Home Assistant nothing changes.
- The Diorama can be the board of a page around it: `window.HM_BOARD` there chooses the views, says what they show, and fills the panel and the place of the time bar. Used by the game; without it nothing changes.
- The Diorama can show another window than 12 hours back and 36 ahead: `"window": {"t0", "hours", "measured"}` in mpc.json. It stays where it is while the time moves through it, so what is measured grows from left to right. Used by the game for a whole mission; without it nothing changes. The *Learning* view names the first and last hour of such a window.

## v1.26.1
Fixes on *Control*, found with the data of a real house:
- A room without a thermostat said *neighbours 0* when its neighbours were not typed in at *Rooms*. It now counts the rooms the model links it to.
- *Entities & data sources* had a row for every day of a solar forecast, all with the same name; it is one row now, with the worst state of them.
- On a phone the slot table of the battery was wider than the screen, and the reason of an incident stood below its time.
- The first digit of prices next to the chart was cut off. The savings charts no longer have empty space around them.
- *Appliance learning* said that it would come in a later version. HeatMind has had it for a long time; the text now says what to do when the sensor is missing.

## v1.26.0
Goes with HeatMind 1.53.3 and newer; older versions keep working.
- **Much less *unexplained* heat in the Sankey of the Diorama.** Heat that is left over now and comes back later the same day went into the floors, walls and furniture, and is now shown there. Too much in one room and too little in another moved between them, through an open door for example. Only what the whole house has over for 24 hours is still called *unexplained*. With moprecont 1.32 (HeatMind 1.54) it shrinks further, because the model then knows all the heat the radiators give.
- **Every wide band has its name.** When the place of a label is taken, it moves one line up or down, and the widest bands go first. The widest one could be without a name.
- *Explain every field* describes the new lanes of the House page.

## v1.25.0
Goes with moprecont 1.31.0 / HeatMind 1.53.0; older versions keep working.
- **Somebody is home when a person or device says so, or when the switch is on.** The Home button of Control and House says which: *Home · detected*, *Home · by hand*, *Away*. The card on *Goals* shows who can tell, the switch, and why HeatMind thinks what it thinks.
- **Fixed**: in a house with its own helper as home switch, the Home button of the control bar and the row on the control card changed HeatMind's switch, which that house does not use.

## v1.24.0
- **Explain every field**, behind the same question mark as the tour, in Dutch and English. Point at a field, a button, a line in a chart or a part of the Diorama (tap it on a phone) and a card says what it is, what it changes and, where there is one, what a good value is, with the choices and the value it has now. Buttons do nothing while the explanation is open, so you can try them all. It covers all eight tabs of Control, House, every view of the Diorama and every dashboard card, each of which has a question mark of its own.
- **Find a field**: type a word behind the question mark, such as *price* or *legionella*. A result opens the right tab and points at it.
- Tests walk through every tab, view and card, and fail when a field has no explanation.
- **Fixed**: the profile *Balanced* said *standaard* on an English page.

## v1.23.0
- **Fixed, *Heating mode* on the control page** (under *Summer & cooling*): it asked for a helper you had to make yourself. It now is HeatMind's own choice, `select.mpc_heating_cv_modus`. A home that has the helper keeps both the same. Heat, Cool and Off work from HeatMind 1.52 on.
- **Fixed**: that card said *cooling* all summer. It now says so only when there is cooling, and otherwise why not: no cooling demand, or the dew point is too high.

## v1.22.0
- **Fixed, *Scan house* on the Learning tab**: the button sent a command HeatMind does not know, so nothing happened. It now runs the scan and names the areas of Home Assistant that are not in HeatMind yet. Nothing changes; adding them is done at the integration.
- A command that does not arrive only mentions administrator rights when that is the reason.
- *How far ahead* says that the plan looks at least 36 hours ahead: before cold or expensive days it looks up to 72.

## v1.21.0
- **How far ahead**: a slider under *Anticipation* on the Thermal goals tab, and a control in the panel of the Diorama, for how many hours before it comes HeatMind reacts to cold, heat and expensive days in the 7-day outlook. Below it: which cold is coming and from when the battery keeps extra for it. Needs HeatMind 1.51.
- The messages about a coming cold snap, heatwave, expensive or mild stretch say when HeatMind starts to react, instead of always that the plan already does.

## v1.20.1
- **Fixed, Diorama on a computer or tablet without a fast graphics card**: it lowers its quality when the picture cannot keep up, but pictures that took longer than 0.4 s did not count. The slowest devices therefore kept drawing at full quality, and the browser could stop drawing altogether. They now get a lighter picture within a few seconds, and the rest of the page stays quick.
- **Fixed**: Diorama went on drawing while another tab of HeatMind Lab was open.

## v1.20.0
- **Guided tour on every page** (Diorama, MPC and House, in Dutch and English). The question mark at the top opens it. Each step points at the real control and does what it describes, or asks you to do it. Below the tour are questions such as *What did the energy in my battery cost?*, which take you straight to the answer. The first visit offers the tour once.
- **Diorama on a phone**: turning is easier. A swipe works wherever it starts, also on the name of a room, and the house stays under your finger. A swipe across the screen turns it more than half way round, and it runs on for a moment when you let go. Two fingers zoom, move and twist. Two buttons at the thumb turn it a quarter; hold one to keep turning.
- **Diorama, only the house**: one button hides everything around it and fills the screen where the browser allows that. A phone on its side has a layout of its own.
- **Fixed**: the battery view of the Diorama never showed the learned efficiency of the battery; now it does.

## v1.19.0
- **Heat from the heating water has its own place** in the Energy view of the Diorama, in the Sankey of the house and in the network per room. When the heat pump stands still, the pump goes on bringing the warm water round; that heat used to be called *unexplained* or *thermal mass*. Needs HeatMind 1.49 or newer; with an older version nothing changes.

## v1.18.0
- **Diorama, new view Energy**: power and heat in one 3D Sankey, joined by the heat pump, in three layouts to choose from: the classic one, a quarter turn (power lies flat, heat stands up behind it) and one that ends in your own rooms. Buying, selling, charging and discharging each have a fixed place, also when nothing flows.
- **Diorama, the sun**: by day its light falls on the panels and through the windows on the floor of each room, with the power and the heat it brings in watts.
- **Diorama, cut through**: the cut now starts on the side you look from and goes all the way through, and follows when you turn the house. Or cut from above, or take the same share off every room.
- **Diorama, take apart**: more room between the rooms, with the heat between them, to the roof, to the ground and with the air visible, and the biggest flows in watts.

## v1.17.0
- **Diorama**: a third page next to House and MPC (button, dashboard view `diorama`, card `page: diorama`). Your own rooms, devices and plan as a 3D swarm in ten views: house, flat, time, power, battery, heat, week, choices, twin and learning, with the main controls beside it. The battery view shows where every piece of stored energy came from, what it cost and what it earns. three.js and the font are inside the package, so nothing is loaded from the internet; the file grows from 0.9 to 1.3 MB.

## Unreleased (with HeatMind 1.41)
- Electric tab: one combined chart for the last 48 hours with a shared time axis: the house's uses as stacked areas, the battery as bars with its plan dashed, the grid as a line (kW, left), and the battery charge, the planned charge and the floor (%, right). Hover for every value at that moment.
- "Now" in the energy Sankey and the *Power now* card follow live.json (every minute) instead of the 15-minute cycle; bands under 2 % are left out.
- Overview: the battery card shows the next changes as small chips (reason on hover) and backup / today / week as a table; the *Power now* card lists the flows in a table beside the Sankey.
- Car charging: a *Charge now to the target* button (page and card); the car card has the ready-by time and the target and minimum sliders.
## v1.16.0
- Car charging card (`heatmind-ev-card`) and phone card (`heatmind-phone-card`); the dashboard strategy adds a Car section
- Overview: quick settings (comfort ↔ cost, trading, safety target, car target) and the savings per week and month
- Thermal goals: lowest supply with its leading room, felt-comfort slider and table, what comfort costs per week
- Health: the next level's needs link to the integration's settings with the step to open

## v1.15.0
- Electric goals: main fuse with the headroom now, the learned battery efficiency and capacity, and the export cap at negative prices with its switch

## v1.14.0
- EV charging (HeatMind 1.34): a section on the Electric goals tab with charging control, mode (cheapest / solar first / now / off), ready-by days and time, target, minimum and cheap top-up, the car's status, the reason this quarter, the learned charging speed and the 36 h plan; the tab also shows without a home battery
- Incident timeline (HeatMind 1.34): a banner above the tabs for every open incident (power cut, doubtful power cut, comfort safety net, no plan) with how long it has lasted, and a 14-day list on the Health tab
- English pages: the last Dutch notes translated (cost explanation, reference bands, heat-flow note, heat sources); multi-line notes are matched regardless of line breaks
- Tests: every tab of both pages in English is checked for untranslated Dutch; incident banner in both languages (fixture L5_island)

## v1.13.0
- Battery texts consistent in English and Dutch (exact sentences no longer half-translated; decimal commas in Dutch reasons)
- HAEO / HAFO next to HeatMind: planned charge and load as purple dotted lines and a comparison box; rows on the battery card
- Health ladder shows level 5 (all electric)
- The battery card no longer appears twice on the overview view

## v1.12.0
- Overview: a battery card first in the grid (charge ring with safety floor and reserves, decision and why, next changes, backup time, today's money, 24 h charge over price, a warning when the battery does not follow); it opens Electric goals
- Electric goals: one energy timeline (solar, house + heat pump, hot water, car, battery, grid)
- Battery card: ring, next changes, backup now, today, price under the chart, follow warning; also on the strategy's main view

## v1.11.5
- **Electric goals** tab: battery control, trading slider, safety/backup hours/reserves, now and why, stored-energy value, 7-day charge/plan/prices, trade-off chart (click to apply), next 24 h, appliance windows, power-cut banner (#65)
- Cards: `heatmind-battery-card`, `heatmind-electric-goals-card`; the strategy adds an Electricity section with a battery (#65)
- Goals renamed *Thermal goals*; Learning: the learned table and the timeline in one section (#65)

## v1.11.3 – v1.11.4
- Goals page: *Anticipation* switches (pre-heat, pre-cool, cold snap, heatwave) and *Solar surplus* policy chips (#63)
- Solar surplus per day on the MPC page (both outlook layouts) and in the 7-day outlook card (#62)
- Page header: title, House button and source caption follow the HA language and update when it changes; the dashboard version shows on the MPC page too (#62)

## v1.11.2
- Outlook: solar surplus per day (own use, battery, export) and a holiday tag on the presence line (#61)
- The dashboard waits for HeatMind to start instead of saying it is not set up (#60)

## Earlier, unreleased notes
- Charts without any data (ventilation on a house without a fan sensor) drew NaN / -Infinity axes; now an empty axis or 'no data'
- Goals page: changing a time sent {value} to time.set_value, which Home Assistant rejects; it sends {time} now
- Tests: every tab of the pages in Chromium per house profile (fixtures from HeatMind's harness), in Dutch and English
- Goals page: times (night setback, hot water) in 24 h with an own hour/minute picker; the browser's time field showed AM/PM by region (12 h only when the HA profile asks for it)
- Goals page (mpc.html): *Hot water* row with the 'ready for the showers' switch, tonight's plan, the learned showers, boost state and all its settings
- Goals card: *Hot water* section (ready-by times, showers, tonight's plan, learned showers, boost)
- Health texts 'missing', 'not a number' and the price-forecast hint translated
- Warning when the integration's data format is newer/older than this dashboard understands
  (health card, strategy overview, MPC page)
- English: ~70 page texts that stayed Dutch (zone cards, outlook, learning, RC table, health checks);
  `tools/i18n_scan.js` lists what is left
- MPC page: the "live … s ago" status in the header works again

## v1.9 (4 Dec 2026)
- Strategy: classic MPC page first, full-width control cards, "Take control" docs (#30)
- RC network layered layout, events in two columns, entity table wraps (#29)
- Native HA cards (control, goals, plan, history, outlook, health, house, Sankey, RC network),
  `custom:heatmind` dashboard strategy, COP on overview and 7 days (#28)

## v1.7 – v1.8 (4 Dec 2026)
- English interface, automatic from the HA language, NL/EN switch; integration texts translated (#23, #27)
- Live energy flows and Sankey from mpc.json; cooling status from extras (#21, #22, #24)
- Phones: nothing wider than the screen; device serial removed from an example (#25, #26)

## v1.6 (3 Dec 2026)
- Control bar on integration entities, presence, view tabs; health data sources, goals, learning,
  tank forecast; consistent styling; card-shrinking fix; icon (#14 – #20)

## v1.0 – v1.5 (1 – 2 Dec 2026)
- UI moved from the HeatMind repo: house generator, house page, MPC page (#1)
- heatmind-page card with URL fallbacks and House/MPC toggle; card editor presets; dynamic rooms (#2 – #13)
