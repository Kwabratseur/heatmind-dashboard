# HeatMind Dashboard (HACS frontend plugin)

![HeatMind dashboard](docs/images/hero.png)

> 📖 **Setting up HeatMind? Follow the [step-by-step Setup guide](https://github.com/Kwabratseur/HeatMind/wiki/Setup-guide)** — every wizard screen and field explained.

![Electricity page with the home battery](docs/images/electric.png)


Lovelace cards and full UI pages for the **HeatMind (MoPreCont)** custom integration.

| | |
|---|---|
| ![MPC page: overview](docs/images/screen-overview.png) | ![RC network with live heat flows](docs/images/rc-network-flow.gif) |
| **MPC page:** next 36 h with and without MPC, every room's plan | **RC network:** the learned model of your house, heat flowing live |
| ![Per zone](docs/images/screen-per-zone.png) | ![7 days](docs/images/screen-7-days.png) |
| **Per zone:** 48 h back, 36 h ahead | **7 days:** kWh and € per day with an uncertainty band |
| ![Goals](docs/images/screen-goals.png) | ![RC network as a still](docs/images/screen-rc-network.png) |
| **Goals:** comfort profiles side by side, your own weights | **Fitted model:** capacities, time constants, conductances |

**Lovelace cards** (`custom:heatmind-*`, each with a visual editor):

![Plan, room history, health and 7-day outlook cards](docs/images/lovelace-cards.png)

> **Companion repository — install both:** this repo is the UI; the controller lives in
> [**Kwabratseur/HeatMind**](https://github.com/Kwabratseur/HeatMind) (`custom_components/mpc_heating`,
> HACS category **Integration**). The two repos belong together and are versioned in step:
> the cards read `sensor.mpc_heating_status` / `sensor.mpc_heating_plan` /
> `switch.mpc_heating_active` from that integration, and the full pages (`mpc`, `house`) are
> embedded in this repo's single `heatmind-dashboard.js` since v1.4.

## Cards

Every card appears in **Add card** (search "HeatMind") with a preview and a visual editor; no YAML needed.

| Card | What it shows | Controls |
|---|---|---|
| `custom:heatmind-page` | the complete **house view**, the **control (MPC)** page or the 3D **Diorama** | everything on the page |
| `custom:heatmind-control-card` | HeatMind on/off, heating mode, warmer/cooler, someone home, visitors, night setback, boiler | native switches, selects, numbers; "I'm away" / "Plan again" |
| `custom:heatmind-goals-card` | profile, comfort class, comfort band, air quality, away drop, preference per room (optional: the own profile's weights) | native rows |
| `custom:heatmind-plan-card` | in control or shadow, per room now vs setpoint, kWh and cost vs the normal schedule, price and heat pump for the next 36 h | "Plan again" |
| `custom:heatmind-history-card` | per room: measured, the setpoint applied, what the model predicted 1 h / 6 h earlier, and the plan ahead | pick the room in the card |
| `custom:heatmind-outlook-card` | next 7 days: cold snaps, comfort risks, best charging times, battery, solar surplus per day (own use, battery, export), hours warm enough in a power cut | "Recalculate" |
| `custom:heatmind-battery-card` | home battery: charge, what it does now and why, safety/reserves, value of the stored energy, 7-day charge with its floor, power-cut banner | "Start/Stop control" |
| `custom:heatmind-electric-goals-card` | battery control, trading, safety target, backup hours, reserves, solar policy, the decision now | native rows |
| `custom:heatmind-health-card` | level 0–5 and every check with what to do; checks that are fine are folded away | "Fit the model now", "Check again" |
| `custom:heatmind-ev-card` | car charging (v1.16): charge level to target, ready-by, mode and days, the 36 h charge plan | native rows |
| `custom:heatmind-phone-card` | one-glance card (v1.16): inside/outside temperature, battery or car, the next hours, one warning | — |
| `custom:heatmind-house-card` | the house picture with rooms, radiators and heat flows | click a room or value for its details |
| `custom:heatmind-sankey-card` | the heat balance: where the heat comes from and where it goes | |
| `custom:heatmind-network-card` | the thermal model as an RC network | click a node |

`custom:heatmind-card` (the old status card) still works and is now the plan card. The house,
Sankey and RC-network cards use the same drawing code as the pages, so they always match.

The cards follow your Home Assistant theme and language (English or Dutch); texts that come from
the integration are translated with the same table as the pages. The page header (title, House/MPC
buttons, source and dashboard version) follows the language too and switches without a reload.

On the Control (MPC) page, **Electric goals** (with a home battery, HeatMind ≥ 1.31) has the battery
control switch, a trading slider (own use / lower bill / arbitrage presets), safety target, backup
hours and reserves, what the battery does now and why, the stored-energy value, the 7-day charge,
plan and prices, a trade-off chart of savings against energy kept for a power cut (click a point to
use it), the next 24 h of decisions and the cheapest appliance start. **Learning** shows what was learned
and the learning timeline in one section.

On the Control (MPC) page, **Thermal goals** has an *Anticipation* row (pre-heat, pre-cool, anticipate cold
snaps, anticipate heatwaves; all on by default) and a *Solar surplus* row (Automatic / Use it
yourself / Grid price). They are the HeatMind entities `switch.mpc_heating_preheat`,
`switch.mpc_heating_precool`, `switch.mpc_heating_anticipate_cold_snap`,
`switch.mpc_heating_anticipate_heatwave` and `select.mpc_heating_pv_policy` (HeatMind ≥ 1.29), and
`number.mpc_heating_anticipation_hours` (*How far ahead*: how many hours before it comes HeatMind reacts; HeatMind ≥ 1.51),
so they also work in your own cards and automations.

Other recent page features: the **overview** has quick settings (comfort ↔ cost, trading, safety target,
car target) and the **savings per week and month** (v1.16); **Thermal goals** shows the lowest supply
with its leading room, the felt-comfort slider and what ±comfort costs per week (v1.16); **Electric
goals** additionally has the **EV charging section** with the 36 h plan (v1.14), the **main fuse
headroom**, learned battery efficiency/capacity and the **export cap** at negative prices with its
switch (v1.15), and an **incident banner** above the tabs for every open incident with the 14-day list
on the Health tab (v1.14). The Health tab's "next level needs" links straight to the integration
settings with the step to open (v1.16). Below the sensors are two reports to copy, for help or for an issue: the
diagnostic report and the **debug report** (v1.29), with a box to take the names of rooms and entities out of both.

### A ready-made dashboard

Settings → Dashboards → **Add dashboard** → *New dashboard from scratch* → open it → ⋮ → **Edit** →
⋮ → **Raw configuration editor**, and replace everything with:

```yaml
strategy:
  type: custom:heatmind
```

You get the **Control (MPC)** page, the **House** page, an **Overview** with the native cards
(control, comfort goals, plan, room history, health, next 7 days) and an **Analysis** view (heat
balance, house view, RC network, 48 h history), built from what your installation provides.
Recent Home Assistant versions also offer *HeatMind* directly in the **Add dashboard** dialog.

Options: `hide: [outlook, history, analysis]`, `pages: false`, `first: overview` (cards before the pages).

**Editing it in the visual editor:** open the dashboard → ⋮ → **Edit dashboard** → **Take control**.
Home Assistant copies the generated views and cards into a normal dashboard; from then on you can
reorder views, move cards and use every card's visual editor. (It no longer updates itself when
HeatMind adds new cards; re-create it from the strategy to pick those up.)

### Building

The cards are written in `src/*.js`; `python3 tools/build.py` builds `heatmind-dashboard.js`
(with the NL→EN table `www/house/i18n_table.js` and the embedded pages). The tests check that the
built file is up to date.

## Install

[![Open your Home Assistant instance and add this repository inside HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Kwabratseur&repository=heatmind-dashboard&category=frontend)

Or manually: HACS → Custom repositories → `https://github.com/Kwabratseur/heatmind-dashboard` (this repo),
category **Frontend** → Install → restart Home Assistant. HACS registers the JS resource
automatically.

## ⚠️ Disclaimer — work in progress

The cards are read-only views: the marker switch (`switch.mpc_heating_active`) determines
who is in control — on: the HACS integration, off: AppDaemon.

## Use

Add a card from the card picker and set it up in the visual editor. In YAML, for example:

```yaml
type: custom:heatmind-history-card
room: Living room      # leave out to pick the room in the card
hours: "48"
```
```yaml
type: custom:heatmind-control-card
show_learning: true
```

Requires the HeatMind integration (domain `mpc_heating`): it provides `sensor.mpc_heating_status`,
`sensor.mpc_heating_plan`, the control entities and `/local/house/mpc.json` (the time series).

## Full UI pages (single-JS bundle, since v1.4)

The rich pages are **embedded in `heatmind-dashboard.js`** (`window.__HEATMAMD_PAGES`, built by
`tools/embed_pages.py`), so the `custom:heatmind-page` card renders them via `iframe.srcdoc` —
no separate `www/` copy under `/config/www/` is needed anymore (this also fixes HACS 1.3.x,
which only serves the JS of a frontend repo). The card's `bron:` badge shows
`ingebouwd in heatmind-dashboard.js · vX.Y.Z` when the bundle is used.

- `custom:heatmind-page` with `page: house`, `page: mpc` or `page: diorama` embeds the full page in a Lovelace
  card (see Use below); `view_*.yaml` remain as iframe examples for HACS 2.x (`/hacsfiles/...`).
- `www/house/house_overview.html` — the house picture, **generated in JS from the config flow**:
  rooms/floors/entities come live from the `layout` attribute of `sensor.mpc_heating_status`
  (built by the HeatMind integration from its config entry), so the picture follows the config
  flow automatically.
- `www/house/mpc.html` — the rich MPC control page ("Regeling"): overview, per-zone detail,
  goals (incl. the presence card: who can tell, the switch, away drop, prediction toggle, away timer), 7-day outlook,
  RC network, parameters, learning, health; presence chip + "Ik ben weg" button in the topbar.

## Diorama

The third button next to House and MPC: your house, the plan and the choices as one swarm of some 20,000 grains (half of
that on a phone) that rearranges itself per view. Rooms, floors and devices come from your own HeatMind setup; what you don't have (battery,
car, solar, hot water) is left out, and hours without a reading stay empty.

| | |
|---|---|
| ![Diorama: the house taken apart](docs/images/diorama-house.jpg) | ![Diorama: the battery](docs/images/diorama-battery.jpg) |
| **House:** warm and cool rooms, 48 hours on each back wall | **Battery:** where the energy came from and what it cost |
| ![Diorama: power and heat in one Sankey](docs/images/diorama-energy.jpg) | ![Diorama: the house cut through](docs/images/diorama-cut.jpg) |
| **Energy:** from grid, sun and battery to the heat in each room | **Cut through:** every room open on the side you look from |

- **House** — the building taken apart: temperature now on the floor, 48 hours on the back wall, heat and power flowing.
  By day the sun lights the panels and the floors, with its power and heat in watts. *Take apart* shows what the rooms
  exchange; *cut through* works from the side you look from, from above, or takes the same share off every room.
- **Flat / Time** — every room and device as a chart, and the same plan as a city of 48-hour streets.
- **Power** — each device with its own 24-hour clock around the power price.
- **Battery** — a silo where every grain is a fixed piece of energy: gold came from the sun, any other colour is the price
  paid. Point at a grain to see when it was charged and what it earns; seven days of planned charge stand around it. Which
  energy leaves first can't be measured: the page assumes first in, first out.
- **Energy** — one Sankey for power and heat, joined by the heat source, in three layouts. Gas and district heat are a flow of their own. Buying, selling, charging and
  discharging always have their own place. The heat side is measured where HeatMind has a sensor and worked out with the
  learned model elsewhere; what doesn't add up goes to or comes from the building's mass.
- **Heat / Week / Choices / Twin / Learning** — the thermal model with its flows, seven days ahead, the profiles HeatMind
  worked out, the same house on the normal schedule, and predicted against measured.

Drag to turn, scroll or pinch to zoom, tap a room to unfold it, let time run with the play button. A click in the scene
never changes a setting; the controls beside it do. Needs a browser with WebGL (Safari 16.4 or newer).

**On a phone** a swipe turns the house wherever it starts; two fingers zoom, move and twist it. The two buttons at the
sides turn it a quarter, or keep turning while you hold them. The button with the corners hides everything but the house.

| | |
|---|---|
| ![Diorama: a step of the guided tour](docs/images/diorama-tour.jpg) | ![Diorama on a phone](docs/images/diorama-phone.jpg) |
| **The tour** points at the real controls and lets you try them | **On a phone:** the house, only the house, and the battery |

### Guided tour, and an explanation of every field

The question mark at the top of Diorama, MPC and House opens a short tour (about two minutes) and a list of questions,
such as *Why is HeatMind doing this now?* or *What did the energy in my battery cost?* A question takes you to the place with the
answer. The tour is offered once per browser, changes no settings and stops with Esc.

**Explain every field**, in the same menu, tells you what anything on the page is: point at a field, a button, a line in a
chart or a part of the Diorama, or tap it on a phone. A card says what it does, what each choice means and what a good value
is. Buttons do nothing until you close the explanation, so pointing and clicking is safe. Every card on your own dashboard has the
question mark too. Looking for something? Type a word behind the question mark, and it opens the right tab and points at the field.

![Explain every field, on the Thermal goals tab](docs/images/explain.jpg)

The files are `www/house/diorama*.js` and `diorama.html`; `diorama_3d.js` holds three.js (MIT) and the Figtree font (OFL),
rebuilt with `tools/diorama_vendor/build.sh`.

## Full UI pages (reference copies)

Next to the HACS cards, this repo also carries the complete UI elements from the
[HeatMind](https://github.com/Kwabratseur/HeatMind) repo, so they version and update
together with the dashboard:

- `house_render/` — the house generator: builds a dynamic, interactive house
  cross-section + thermal Sankey from `huis.yaml` + `installatie.yaml` + a live
  snapshot (`python3 house_render/build_overview.py ...`, see `house_render/README.md`).
- `www/house/house_overview.html` — the generated house image (dynamic variant).
- `www/house/mpc.html` — the MPC control page ("Regeling"): model insight, plans,
  learning mode; also drives the AppDaemon line via the shared entities.
- `www/house/huis_bediening.js`, `www/house/iframe_fit.js` — shared control bar and
  iframe auto-fit used by the pages above.
- `view_huisoverzicht.yaml`, `view_mpc.yaml`, `view_mpc_hacs.yaml` — ready-to-paste
  Lovelace view examples (raw configuration editor).

```yaml
type: custom:heatmind-page
page: mpc      # or: house, diorama
```

Note: HACS auto-installs the JS resource (`heatmind-dashboard.js`) with the cards above;
the HTML pages are auto-served from `/hacsfiles/heatmind-dashboard/www/house/`. The old
static house image (`house_section.svg`) is intentionally left out — the generated page
is the replacement.

**Troubleshooting:** if the card shows an old version in its `bron:` badge, the dashboard is
loading a stale JS copy — check the Lovelace resource URL (Instellingen → Dashboarden → ⋮ →
Bronnen), run **Update** / **Opnieuw downloaden** on `heatmind-dashboard` in HACS, bump the
`?v=` cache-buster in the resource URL, and hard-refresh the app (profile → "Cache legen en
herladen"; Firefox: Ctrl+Shift+R). Data pages (`mpc.json`/`live.json`) are written by the
HeatMind integration to `/config/www/house/` and fetched from `/local/house/`.

## AI disclosure

Developed with AI assistance — see [AI_USAGE.md](AI_USAGE.md).

## Versioning

Releases are annotated semver tags like the HeatMind repo: `v1.0.0`, `v1.0.1`, … To publish:
`bash tools/release.sh 1.0.2` — this pushes tag `v1.0.2`, and `.github/workflows/release.yml`
turns it into the GitHub release automatically (HACS then shows `1.0.2` as the available
version). Current: `v1.5.4`.

MIT license.

## Releasing

Pull requests with the label `automerge` merge themselves once they are out of draft and the tests
pass. Every merged pull request into `main` is released automatically (`autorelease.yml`): the version
is the PR's own bump, otherwise the last tag + 1 (labels `release:minor` / `release:major`; `no-release`
skips). The workflow sets the version in `src/00_core.js`, rebuilds the bundle, commits, tags and
creates the GitHub release. `tools/release.sh` still works by hand.
