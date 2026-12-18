#!/usr/bin/env python3
"""Adapter: bench/replay.py live-feed (live.jsonl) -> unified visualisatie-contract v1 (JSONL).

Dit is de **fallback** voor de replay->contract converter van de parallelle agent (increment 2a):
``moprecont-viz/bench/replay_to_contract.py``. ``tools/serve_playback.py`` roept die module het
liefst aan (subprocess, zie de docstring daar); ontbreekt hij of faalt de aanroep, dan valt de
server terug op dit bestand. Zelfde positionele CLI + --case:

    python3 tools/replay_live_to_contract.py <live.jsonl> <out.jsonl> [--case <naam>] [--report <rapport.json>]

(--report wordt geaccepteerd voor CLI-compatibiliteit maar niet uitgelezen: het --out-rapport van
replay.py is alleen een samenvatting; de live-feed is de series-bron.) Alleen python3 stdlib.

De veld-mapping is afgestemd op die van bench/replay_to_contract.py (increment 2a), zodat fallback
en echte module hetzelfde contractyield geven (zie bench/contract.md, "Optionele velden"):

- **zones**: de sleutels van ``setpoints`` (de geregelde zones); fallback: sleutels van
  ``measured``. Niet-geregelde ruimten (bijv. ``bathroom``) vallen buiten de zone-lijst.
- **t**: ``rec.t - t0`` met ``t0`` de t van de eerste data-regel (bij een volledige replay is dat
  START = 2026-01-01T00:00:00Z, dus t = 0, 3600, ...).
- **mpc**: ``T`` ← ``measured``, ``P`` ← ``grid_w`` (fallback ``hp_el_w``), ``q`` ← ``hp_th_w``,
  ``sp`` ← ``setpoints``, ``sup`` ← ``sup_plan``, ``price`` ← ``price``,
  ``cost_cum`` ← ``cost_plan`` (al cumulatief in de feed; er wordt niets zelf gecumuleerd).
- **base**: ``T`` ← ``measured`` en ``sp`` ← ``setpoints`` (de replay kent één gemeten
  werkelijkheid — fixed readings — dus base en mpc delen T en sp; het verschil zit in
  P/q/sup/cost_cum), ``P`` ← ``grid_base_w`` (fallback ``hp_base_w``), ``price``,
  ``cost_cum`` ← ``cost_base``. ``q`` en ``sup`` hebben geen eerlijke baseline-bron: weglaten.
- **Optionele velden** (contract.md, increment 2a): ``t_out``, ``solar_w`` ← ``solar``,
  ``ev_w`` in beide series; ``hp_el_w`` (mpc ← ``hp_el_w``, base ← ``hp_base_w``); in mpc ook
  ``hp_meas_w``, ``cop`` ← ``cop_now``, ``soc_pct``, ``bat_w`` ← ``bat_p`` (fallback
  ``battery_w``; positief = laden), ``sp_plan`` (positionele lijst → dict) en ``goals``.
- ``stored_j`` wordt niet verzonnen (de feed heeft geen eerlijke bron).
- Regels met ``"error"`` en de afsluitende ``"done"``-regel worden overgeslagen; ``None``-waarden
  vallen weg; bij dubbele cyclus-index ``k`` (de parallelle merge herschrijft het bestand) wint
  de laatste regel. Afronding zoals de BOPTEST-adapter.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

ROUND = {"t": 3, "T": 3, "sp": 3, "sup": 3, "P": 3, "q": 3, "price": 6, "cost_cum": 6,
         "t_out": 2, "solar_w": 1, "ev_w": 1, "hp_el_w": 1, "hp_meas_w": 1, "cop": 3,
         "soc_pct": 2, "bat_w": 1, "sp_plan": 3}


def _round(v, field):
    if v is None:
        return None
    v = round(float(v), ROUND[field])
    if v == 0:
        v = 0.0                       # weg met -0.0 in de JSON
    if field == "t" and float(v).is_integer():
        return int(v)
    return v


def _zone_dict(d, zones, field):
    """Filter een {naam: waarde}-dict op de canonieke zones; None-waarden vallen weg."""
    if not isinstance(d, dict):
        return None
    out = {z: _round(d[z], field) for z in zones if d.get(z) is not None}
    return out or None


def _zones_of(recs):
    """Canonieke zones = sleutels van 'setpoints'; fallback: sleutels van 'measured'."""
    for r in recs:
        sp = r.get("setpoints")
        if isinstance(sp, dict) and sp:
            zones = []
            for z in sp:
                if z not in zones:
                    zones.append(z)
            return zones
    for r in recs:
        m = r.get("measured")
        if isinstance(m, dict) and m:
            return list(m)
    return []


def _build_series(rec, zones, kind):
    """Eén rec -> (base|mpc)-series-dict volgens de mapping in de module-docstring."""
    s = {}
    meas = _zone_dict(rec.get("measured"), zones, "T")
    if meas:
        s["T"] = meas                       # één gemeten werkelijkheid: base en mpc delen T
    if kind == "mpc":
        P = rec.get("grid_w") if rec.get("grid_w") is not None else rec.get("hp_el_w")
        if P is not None:
            s["P"] = _round(P, "P")
        if rec.get("hp_th_w") is not None:
            s["q"] = _round(rec["hp_th_w"], "q")
        if rec.get("sup_plan") is not None:
            s["sup"] = _round(rec["sup_plan"], "sup")
    else:
        P = rec.get("grid_base_w") if rec.get("grid_base_w") is not None else rec.get("hp_base_w")
        if P is not None:
            s["P"] = _round(P, "P")
        # base heeft geen eerlijke q (thermisch) of sup (aanvoer): weglaten.
    sp = _zone_dict(rec.get("setpoints"), zones, "sp")
    if sp:
        s["sp"] = sp
    if rec.get("price") is not None:
        s["price"] = _round(rec["price"], "price")
    cost = rec.get("cost_plan") if kind == "mpc" else rec.get("cost_base")
    if cost is not None:
        s["cost_cum"] = _round(cost, "cost_cum")

    # --- optionele velden (contract.md, sectie "Optionele velden", increment 2a) ---
    if rec.get("t_out") is not None:
        s["t_out"] = _round(rec["t_out"], "t_out")
    if rec.get("solar") is not None:
        s["solar_w"] = _round(rec["solar"], "solar_w")
    if rec.get("ev_w") is not None:
        s["ev_w"] = _round(rec["ev_w"], "ev_w")
    hp_el = rec.get("hp_el_w") if kind == "mpc" else rec.get("hp_base_w")
    if hp_el is not None:
        s["hp_el_w"] = _round(hp_el, "hp_el_w")
    if kind == "mpc":
        if rec.get("hp_meas_w") is not None:
            s["hp_meas_w"] = _round(rec["hp_meas_w"], "hp_meas_w")
        if rec.get("cop_now") is not None:
            s["cop"] = _round(rec["cop_now"], "cop")
        if rec.get("soc_pct") is not None:
            s["soc_pct"] = _round(rec["soc_pct"], "soc_pct")
        bat = rec.get("bat_p") if rec.get("bat_p") is not None else rec.get("battery_w")
        if bat is not None:
            s["bat_w"] = _round(bat, "bat_w")     # positief = laden
        sp_plan = rec.get("sp_plan")
        if isinstance(sp_plan, list) and len(sp_plan) == len(zones):
            d = {z: _round(v, "sp_plan") for z, v in zip(zones, sp_plan) if v is not None}
            if d:
                s["sp_plan"] = d
        if isinstance(rec.get("goals"), dict) and rec["goals"]:
            s["goals"] = rec["goals"]
    return s


def convert(live_path, output_path, report_path=None, case=None):
    """Converteer een replay live.jsonl naar contract-v1 JSONL; geeft een samenvatting."""
    recs = {}          # k -> rec (laatste wint bij duplicaten van de parallelle merge)
    with open(live_path) as f:
        for ln in f:
            ln = ln.strip()
            if not ln:
                continue
            try:
                r = json.loads(ln)
            except Exception:
                continue
            if not isinstance(r, dict) or r.get("done") or r.get("error"):
                continue
            if r.get("t") is None:
                continue
            key = r.get("k") if r.get("k") is not None else r["t"]
            recs[key] = r
    if not recs:
        raise ValueError(f"{live_path}: geen bruikbare rec-regels (alleen done/error/leeg?)")
    ordered = sorted(recs.values(), key=lambda r: float(r["t"]))
    zones = _zones_of(ordered)
    if not zones:
        raise ValueError(f"{live_path}: geen setpoints/measured gevonden; kan de zones niet bepalen")
    step_s = float(ordered[0].get("step_s") or 3600.0)
    t0 = float(ordered[0]["t"])

    meta = {"meta": {"case": case or "replay_year", "source": "replay",
                     "step_s": int(step_s) if float(step_s).is_integer() else step_s,
                     "zones": zones}}
    lines = [meta]
    for r in ordered:
        line = {"t": _round(float(r["t"]) - t0, "t")}
        base = _build_series(r, zones, "base")
        mpc = _build_series(r, zones, "mpc")
        if base:
            line["base"] = base
        if mpc:
            line["mpc"] = mpc
        lines.append(line)

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    tmp = output_path + ".tmp"
    with open(tmp, "w") as f:
        for line in lines:
            f.write(json.dumps(line) + "\n")
    os.replace(tmp, output_path)
    return {"case": meta["meta"]["case"], "zones": zones, "step_s": meta["meta"]["step_s"],
            "n_steps": len(lines) - 1,
            "t_first": lines[1]["t"] if len(lines) > 1 else None,
            "t_last": lines[-1]["t"] if len(lines) > 1 else None}


def main(argv=None):
    ap = argparse.ArgumentParser(
        prog="replay_live_to_contract.py",
        description="Converteer een bench/replay.py live.jsonl naar contract-v1 JSONL "
                    "(fallback voor moprecont-viz bench/replay_to_contract.py; zie bench/contract.md).")
    ap.add_argument("input", help="replay live-feed (live.jsonl met rec-regels)")
    ap.add_argument("output", help="doel-JSONL in contract v1")
    ap.add_argument("--report", default=None,
                    help="optioneel: het replay-rapport (wordt niet uitgelezen; alleen voor "
                         "CLI-compatibiliteit)")
    ap.add_argument("--case", default=None, help="case-naam in de meta-regel (default: replay_year)")
    args = ap.parse_args(argv)
    info = convert(args.input, args.output, report_path=args.report, case=args.case)
    print(f"{args.output}: {info['n_steps']} stappen, case={info['case']!r}, "
          f"source=replay, step_s={info['step_s']}, zones={info['zones']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
