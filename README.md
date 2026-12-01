# HeatMind Dashboard (HACS frontend plugin)

Lovelace cards for the **HeatMind (MoPreCont)** custom integration
([Kwabratseur/HeatMind](https://github.com/Kwabratseur/HeatMind)):

- `custom:heatmind-card` — MPC status, per-zone shadow plan (measured vs planned setpoint,
  kWh/cost/supply/heat-need), marker switch toggle, `fit_now` / `refresh` buttons.
- `custom:heatmind-house-card` — generated house cross-section (floors → rooms, temperature-
  colored, controlled vs uncontrolled) from the integration's `layout` attribute.

## Install

HACS → Custom repositories → `https://github.com/Kwabratseur/heatmind-dashboard` (this repo),
category **Frontend** → Install → restart Home Assistant. HACS registers the JS resource
automatically.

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

MIT license.
