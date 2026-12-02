# HeatMind Dashboard (HACS frontend plugin)

<img src="logo.png" alt="HeatMind" width="120">


Lovelace cards for the **HeatMind (MoPreCont)** custom integration
([Kwabratseur/HeatMind](https://github.com/Kwabratseur/HeatMind)):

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

## Full UI pages (served automatically via HACS)

HACS serves **every file of this repo** at `/hacsfiles/heatmind-dashboard/`, so the rich
dynamic pages need no manual copy to `/config/www/`:

- `custom:heatmind-page` card with `page: house` or `page: mpc` embeds the full page in a
  Lovelace card (see Use below), or use the iframe views in `view_*.yaml` which point at
  `/hacsfiles/heatmind-dashboard/www/house/...`.
- `www/house/house_overview.html` — the generated house picture. Inside HA it syncs its
  rooms/entities live from `sensor.mpc_heating_status` `layout`, which the HeatMind
  integration builds from its **config flow** (rooms, floors, climate/sensor entities) —
  so the picture follows the config flow on every install/refresh.
- `www/house/mpc.html` — the rich MPC control page ("Regeling").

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

**Troubleshooting:** the `custom:heatmind-page` card tries several URLs in order —
`/hacsfiles/heatmind-dashboard/www/house/...`, `/local/community/heatmind-dashboard/www/house/...`
(HACS stores frontend repos under `www/community/`), and `/local/house/...` — and only embeds
the iframe when the page is really served. If none work it shows an error: run **Update** on
`heatmind-dashboard` in HACS, refresh the dashboard (clear app cache), or copy `www/house/`
to `/config/www/house/` and set `url: /local/house/...` explicitly.

## AI disclosure

Developed with AI assistance — see [AI_USAGE.md](AI_USAGE.md).

## Versioning

Releases are annotated semver tags like the HeatMind repo: `v1.0.0`, `v1.0.1`, … To publish:
`bash tools/release.sh 1.0.2` — this pushes tag `v1.0.2`, and `.github/workflows/release.yml`
turns it into the GitHub release automatically (HACS then shows `1.0.2` as the available
version). Current: `v1.0.1`.

MIT license.
