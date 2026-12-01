# HeatMind Dashboard (HACS frontend plugin)

Lovelace cards for the **HeatMind (MoPreCont)** custom integration
([Kwabratseur/HeatMind](https://github.com/Kwabratseur/HeatMind)):

- `custom:heatmind-card` — MPC status, per-zone shadow plan (measured vs planned setpoint,
  kWh/cost/supply/heat-need), marker switch toggle, `fit_now` / `refresh` buttons.
- `custom:heatmind-house-card` — house cross-section generated from the integration's
  `layout` attribute (floors → rooms, temperature-colored, controlled vs uncontrolled;
  click a room for its native more-info popup). The layout comes straight from the
  HeatMind config flow (rooms, floors, climate/sensor entities).

## Install

[![Open your Home Assistant instance and add this repository inside HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Kwabratseur&repository=heatmind-dashboard&category=frontend)

Or manually: HACS → Custom repositories → `https://github.com/Kwabratseur/heatmind-dashboard` (this repo),
category **Frontend** → Install → restart Home Assistant. HACS registers the JS resource
automatically.

## ⚠️ Disclaimer — work in progress

The cards are read-only views: the marker switch (`switch.mpc_heating_active`) determines
who is in control — on: the HACS integration, off: AppDaemon.

## Use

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

Note: HACS only auto-installs the JS resource (`heatmind-dashboard.js`) with the two
cards above. The HTML pages are served from `/config/www/` as usual (copy them there,
the `view_*.yaml` examples reference `/local/house/...`). The old static house image
(`house_section.svg`) is intentionally left out — the generated page is the replacement.

## AI disclosure

Developed with AI assistance — see [AI_USAGE.md](AI_USAGE.md).

MIT license.
