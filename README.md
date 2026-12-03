# HeatMind Dashboard (HACS frontend plugin)

<img src="logo.png" alt="HeatMind" width="120">


Lovelace cards and full UI pages for the **HeatMind (MoPreCont)** custom integration.

> **Companion repository — install both:** this repo is the UI; the controller lives in
> [**Kwabratseur/HeatMind**](https://github.com/Kwabratseur/HeatMind) (`custom_components/mpc_heating`,
> HACS category **Integration**). The two repos belong together and are versioned in step:
> the cards read `sensor.mpc_heating_status` / `sensor.mpc_heating_plan` /
> `switch.mpc_heating_active` from that integration, and the full pages (`mpc`, `house`) are
> embedded in this repo's single `heatmind-dashboard.js` since v1.4.

Cards:

- `custom:heatmind-card` — MPC status, live strip (buitistemperatuur, prijs, WP-vermogen, accu,
  countdown naar de volgende cyclus), per-zone shadow plan (measured vs planned setpoint,
  kWh/cost/supply/heat-need), marker switch toggle, `fit_now` / `refresh` buttons.
- `custom:heatmind-house-card` — house cross-section generated from the integration's
  `layout` attribute (floors → rooms, temperature-colored, controlled vs uncontrolled;
  click a room for its native more-info popup). The layout comes straight from the
  HeatMind config flow (rooms, floors, climate/sensor entities).
- `custom:heatmind-health-card` — health-rapport uit het `health`-attribuut (niveau 0–4,
  checks met status, entiteitenlijst) + knop **Huis scannen** (`mpc_heating.discover_house`).
- `custom:heatmind-outlook-card` — 7-daagse vooruitblik uit het `outlook`-attribuut:
  koufront (p10), EV-laadvensters, accuplan met weekbesparing, eilandbedrijf per dag
  (p50/p10) en comfortrisico's + knop `mpc_heating.outlook_now`.

## Install

[![Open your Home Assistant instance and add this repository inside HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Kwabratseur&repository=heatmind-dashboard&category=frontend)

Or manually: HACS → Custom repositories → `https://github.com/Kwabratseur/heatmind-dashboard` (this repo),
category **Frontend** → Install → restart Home Assistant. HACS registers the JS resource
automatically.

## ⚠️ Disclaimer — work in progress

The cards are read-only views: the marker switch (`switch.mpc_heating_active`) determines
who is in control — on: the HACS integration, off: AppDaemon.

## Use

Visual card editor: every card has a **preset dropdown** (plus a title field; `custom:heatmind-page`
also a page picker and optional custom URL). Adding a card from the card picker already uses the
first preset as its default config (`getStubConfig`).

Raw card editor:

```yaml
type: custom:heatmind-card
title: HeatMind
```
```yaml
type: custom:heatmind-house-card
title: House
```

Requires the HeatMind integration (domain `mpc_heating`) to be set up: it provides
`sensor.mpc_heating_status` (incl. `layout`), `sensor.mpc_heating_plan` and
`switch.mpc_heating_active`.

## Full UI pages (single-JS bundle, since v1.4)

The rich pages are **embedded in `heatmind-dashboard.js`** (`window.__HEATMAMD_PAGES`, built by
`tools/embed_pages.py`), so the `custom:heatmind-page` card renders them via `iframe.srcdoc` —
no separate `www/` copy under `/config/www/` is needed anymore (this also fixes HACS 1.3.x,
which only serves the JS of a frontend repo). The card's `bron:` badge shows
`ingebouwd in heatmind-dashboard.js · vX.Y.Z` when the bundle is used.

- `custom:heatmind-page` with `page: house` or `page: mpc` embeds the full page in a Lovelace
  card (see Use below); `view_*.yaml` remain as iframe examples for HACS 2.x (`/hacsfiles/...`).
- `www/house/house_overview.html` — the house picture, **generated in JS from the config flow**:
  rooms/floors/entities come live from the `layout` attribute of `sensor.mpc_heating_status`
  (built by the HeatMind integration from its config entry), so the picture follows the config
  flow automatically.
- `www/house/mpc.html` — the rich MPC control page ("Regeling"): overview, per-zone detail,
  goals (incl. the presence card: away drop, prediction toggle, away timer), 7-day outlook,
  RC network, parameters, learning, health; presence chip + "Ik ben weg" button in the topbar.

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
page: mpc      # or: house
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
