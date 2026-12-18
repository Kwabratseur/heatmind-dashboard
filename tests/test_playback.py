"""De standalone afspeelpagina (www/house/playback.html, contract v1) in een echte browser,
plus de dev-server tools/serve_playback.py (data-dir fallback, traversal-veilig, jsonl-mime).

Increment 2b adds: de control-API van de server (GET /api/status, POST /api/control,
GET/POST /api/goals, GET /api/runs), de BOPTEST-runs-watcher, de replay->contract conversie
(fallback tools/replay_live_to_contract.py + voorkeur voor moprecont bench/replay_to_contract.py)
en de pagina in live/goals-modus (bron-tabs uit /api/runs, groeiende live-lijnen, goals-roundtrip,
dynamisch verschijnt een nieuwe BOPTEST-run zonder herladen).

Anders dan test_pages.py hoeft playback.html geen Home Assistant-host: de pagina is standalone
en laadt contract-JSONL via ?file=<pad> (relatief aan de server-root). De test zet daarom een
tijdelijke site neer met de pagina onder /www/house/ en twee zelfgegenereerde JSONL-bestanden
in de root, en serveert die met een gewone http.server.

Fails op wat een gebruiker als stuk zou zien: een JavaScript-fout, een console-fout, een file
die niet laadt, NaN / undefined / [object Object] / Infinity in de zichtbare tekst, en een
afspeelpagina waarvan de lijnen niet meegroeien met de afspeeltijd.

Run: python3 -m pytest tests/test_playback.py   (needs playwright with chromium; skipped without it)
"""
import functools
import http.client
import http.server
import importlib.util
import json
import os
import shutil
import tempfile
import threading
import time
import urllib.request

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BAD_TEXT = __import__("re").compile(r"\bNaN\b|\bundefined\b|\[object Object\]|\bInfinity\b")

playwright = pytest.importorskip("playwright.sync_api")


def _contract_jsonl(case, zones, n, step_s=3600, t0=0, band=False):
    """Deterministische contract-v1 JSONL: meta-regel + n tijdstappen met base en mpc.
    Bevat bewust een stap met weggelaten velden (mag volgens het contract) en -0.0."""
    lines = [json.dumps({"meta": {"case": case, "source": "boptest", "step_s": step_s, "zones": zones}})]
    cb = cm = 0.0
    for i in range(n):
        price = 0.3 if (i // 6) % 2 == 0 else 0.15
        base = {"T": {z: round(18 + 0.1 * i + 0.5 * k, 2) for k, z in enumerate(zones)},
                "P": 100.0 + 10 * i, "q": 500.0 + 20 * i,
                "sp": {z: 19.0 for z in zones}, "price": price}
        mpc = {"T": {z: round(18.5 + 0.08 * i + 0.4 * k, 2) for k, z in enumerate(zones)},
               "P": 80.0 + 8 * i, "q": 400.0 + 15 * i,
               "sp": {z: 20.0 for z in zones}, "sup": 35.0 + i % 5, "price": price,
               "stored_j": 1e6 * (i - n / 2)}
        if band:                       # optionele uitbreiding buiten contract v1: expliciete band
            mpc["band"] = {zones[0]: [18.0, 22.0]}
        if i == 3:                     # ontbrekende velden mogen weggelaten worden
            del mpc["q"]
            del mpc["stored_j"]
        if i == 0:
            base["P"] = -0.0           # negatieve nul mag niet als "-0,00" in de KPI verschijnen
        cb += base["P"] * step_s / 3600 / 1000 * price
        cm += mpc["P"] * step_s / 3600 / 1000 * price
        base["cost_cum"] = round(cb, 4) + 0.0
        mpc["cost_cum"] = round(cm, 4) + 0.0
        lines.append(json.dumps({"t": t0 + i * step_s, "base": base, "mpc": mpc}))
    return "\n".join(lines) + "\n"


def _site():
    """Tijdelijke site: de pagina onder /www/house/ en twee contract-bestanden in de root."""
    root = tempfile.mkdtemp(prefix="hm_playback_")
    house = os.path.join(root, "www", "house")
    os.makedirs(house)
    for name in ("playback.html", "playback.css", "playback.js"):   # pagina is gesplitst in html+css+js
        shutil.copy(os.path.join(ROOT, "www", "house", name), house)
    with open(os.path.join(root, "case_a.jsonl"), "w") as fh:
        fh.write(_contract_jsonl("case_a", ["woonkamer", "slaapkamer"], 25))
    with open(os.path.join(root, "case_b.jsonl"), "w") as fh:
        fh.write(_contract_jsonl("case_b", ["zon"], 13, t0=3600, band=True))   # korter + t start niet op 0
    return root


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def browser():
    with playwright.sync_playwright() as p:
        try:
            b = p.chromium.launch()
        except Exception as err:          # no browser installed: skip, the other tests still run
            pytest.skip(f"chromium not available: {err}")
        yield b
        b.close()


@pytest.fixture(scope="module")
def site():
    root = _site()
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield root, srv.server_address[1]
    srv.shutdown()
    shutil.rmtree(root, ignore_errors=True)


def _open(browser, port, query):
    ctx = browser.new_context(viewport={"width": 1280, "height": 1000}, timezone_id="Europe/Amsterdam")
    pg = ctx.new_page()
    problems = []
    pg.on("pageerror", lambda e: problems.append(f"JS error: {e}"))
    pg.on("console", lambda m: problems.append(f"console {m.type}: {m.text}")
          if m.type == "error" and "nope.jsonl" not in m.text and "404" not in m.text else None)
    pg.on("response", lambda r: problems.append(f"HTTP {r.status} {r.url}")
          if r.status >= 400 and "nope.jsonl" not in r.url and "/api/" not in r.url
          and "favicon" not in r.url else None)
    # NB: "/api/" is gewhitelist: de pagina probeert de 2b-API te detecteren (GET /api/status);
    # op een gewone statische server zonder die API is een 404 daar verwacht en geen stuk behaviour.
    pg.goto(f"http://127.0.0.1:{port}/www/house/playback.html{query}")
    return ctx, pg, problems


def _visible(pg):
    return pg.evaluate("() => document.body.innerText")


def _path_lens(pg):
    """Som van de padlengtes per chart: maat voor hoe ver de lijnen getekend zijn."""
    return pg.evaluate("""() => [...document.querySelectorAll('#charts section')].map(
        s => [...s.querySelectorAll('svg path')].reduce((a, p) => a + (p.getAttribute('d') || '').length, 0))""")


def test_playback_page_grows_plays_and_syncs(browser, site):
    """Twee cases: tabs, autoplay met progressieve opbouw, play/pause, speed, scrobber, sync-toggle.
    De lijnen moeten groeien naarmate de afspeeltijd vordert (chronologische opbouw)."""
    root, port = site
    ctx, pg, problems = _open(browser, port, "?file=case_a.jsonl&file=case_b.jsonl")
    try:
        pg.wait_for_selector("#charts section", timeout=10000)
        assert pg.locator("#caseTabs .tab").count() == 2
        assert pg.locator("#sync").is_visible()
        # autoplay: de cursor loopt vanzelf op
        pg.wait_for_function("() => +document.querySelector('#scrub').value >= 2", timeout=10000)
        pg.locator("#play").click()                     # pauze
        pg.wait_for_timeout(150)
        assert "Pauze" not in pg.locator("#play").inner_text()
        # progressieve opbouw: verder scrobben laat elke chart groeien
        pg.locator("#scrub").fill("5")
        pg.wait_for_timeout(200)
        l1 = _path_lens(pg)
        pg.locator("#scrub").fill("20")
        pg.wait_for_timeout(200)
        l2 = _path_lens(pg)
        assert len(l1) == len(l2) >= 4, (l1, l2)
        assert all(b > a for a, b in zip(l1, l2) if a > 0), f"lijnen groeien niet: {l1} -> {l2}"
        # KPI-header: sim-tijd, kosten base/mpc, delta
        kpi = pg.locator("#kpis").inner_text()
        for w in ("sim-tijd", "kosten base (cumulatief)", "kosten mpc (cumulatief)", "t.o.v. base", "€"):
            assert w in kpi, (w, kpi)
        assert "-0,00" not in kpi and "-0 W" not in kpi, kpi   # negatieve nul uit de data
        # speed-chips
        pg.locator("#speeds .chip", has_text="8×").click()
        assert pg.locator("#speeds .chip", has_text="8×").get_attribute("aria-pressed") == "true"
        # sync aan: de scrobber zet alle cases op dezelfde sim-tijd (case_b is korter -> clapt)
        pg.locator("#sync").click()
        assert pg.locator("#sync").get_attribute("aria-checked") == "true"
        pg.locator("#scrub").fill("20")                   # case_a stap 21; case_b heeft maar 13 stappen
        pg.wait_for_timeout(200)
        pg.locator("#caseTabs .tab").nth(1).click()
        pg.wait_for_timeout(200)
        lbl_b = pg.evaluate("() => document.querySelector('#timeLabel').textContent")
        assert "stap 13/13" in lbl_b, lbl_b               # geclapt op het eind van case_b
        assert "case_b" in _visible(pg)
        pg.locator("#caseTabs .tab").nth(0).click()
        pg.wait_for_timeout(200)
        lbl_a = pg.evaluate("() => document.querySelector('#timeLabel').textContent")
        assert "stap 21/25" in lbl_a, lbl_a
        # tooltip op de temperatuurchart (binnen het afgespeelde deel)
        pg.locator("#scrub").fill("20")
        pg.wait_for_timeout(200)
        svg = pg.locator("#charts section").nth(0).locator("svg")
        box = svg.bounding_box()
        svg.hover(position={"x": box["width"] * 0.5, "y": box["height"] * 0.5})
        pg.wait_for_timeout(150)
        tip = pg.locator("#charts section").nth(0).locator(".tip")
        assert tip.is_visible() and "°C" in tip.inner_text(), tip.inner_text()
        # geen stukke tekst ergens
        for m in BAD_TEXT.finditer(_visible(pg)):
            problems.append(f"'{m.group(0)}' in zichtbare tekst")
        assert not problems, "\n".join(dict.fromkeys(problems))
    finally:
        ctx.close()


def test_playback_single_file_and_missing_file(browser, site):
    """Eén file: geen case-tabs en geen sync-toggle. Ontbrekend bestand: nette foutmelding."""
    root, port = site
    ctx, pg, problems = _open(browser, port, "?file=case_a.jsonl")
    try:
        pg.wait_for_selector("#charts section", timeout=10000)
        pg.wait_for_timeout(400)
        assert not pg.locator("#caseTabs").is_visible()
        assert not pg.locator("#sync").is_visible()
        assert pg.locator("#charts section").count() >= 4
        assert not BAD_TEXT.search(_visible(pg))
        assert not problems, problems
    finally:
        ctx.close()
    ctx, pg, problems = _open(browser, port, "?file=nope.jsonl")
    try:
        pg.wait_for_selector("#charts .err", timeout=10000)
        assert "niet laden" in pg.locator("#charts .err").inner_text()
        assert pg.locator("#controls").is_hidden()
    finally:
        ctx.close()


def test_serve_playback_data_dir_fallback_and_traversal(site):
    """tools/serve_playback.py: repo-root statisch, data-dir als fallback voor JSONL,
    root wint bij dubbele namen, traversal blijft binnen de data-dir, jsonl-mime, index."""
    root, _ = site
    spec = importlib.util.spec_from_file_location("serve_playback", os.path.join(ROOT, "tools", "serve_playback.py"))
    sp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sp)
    data = tempfile.mkdtemp(prefix="hm_playback_data_")
    try:
        with open(os.path.join(data, "d.jsonl"), "w") as fh:
            fh.write(_contract_jsonl("d", ["zon"], 4))
        with open(os.path.join(data, "dup.jsonl"), "w") as fh:
            fh.write("UIT DATA\n")
        with open(os.path.join(root, "dup.jsonl"), "w") as fh:
            fh.write("UIT ROOT\n")
        handler = type("T", (sp.PlaybackHandler,), {"data_dir": data})
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(handler, directory=root))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        port = srv.server_address[1]
        try:
            def get(path, raw=False):
                if raw:
                    c = http.client.HTTPConnection("127.0.0.1", port)
                    c.putrequest("GET", path, skip_host=True, skip_accept_encoding=True)
                    c.endheaders()
                    r = c.getresponse()
                    body = r.read().decode()
                    c.close()
                    return r.status, r.getheader("Content-Type"), body
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}") as r:
                    return r.status, r.headers.get("Content-Type"), r.read().decode()

            st, ct, body = get("/www/house/playback.html")
            assert st == 200 and "Afspelen" in body                      # repo-root statisch
            st, ct, body = get("/d.jsonl")
            assert st == 200 and ct == "application/x-ndjson" and '"meta"' in body   # data-dir fallback
            st, _, body = get("/dup.jsonl")
            assert body == "UIT ROOT\n"                                  # root wint van data-dir
            st, _, body = get("/")
            assert st == 200 and "d.jsonl" in body and "playback.html?file=" in body  # index
            # "/../d.jsonl" normaliseert volgens RFC 3986 naar "/d.jsonl" (binnen de data-dir): mag 200 zijn
            st, _, body = get("/../d.jsonl", raw=True)
            assert st == 200 and '"meta"' in body
            # paden die buiten de data-dir zouden moeten uitkomen, mogen nooit iets opleveren
            outside = tempfile.mkdtemp(prefix="hm_playback_outside_")
            try:
                with open(os.path.join(outside, "secret.txt"), "w") as fh:
                    fh.write("GEHEIM\n")
                os.symlink(os.path.join(outside, "secret.txt"), os.path.join(data, "link.txt"))
                for raw in ("/../../etc/passwd", "/..%2f..%2fetc/passwd",
                            "/" + os.path.relpath(os.path.join(outside, "secret.txt"), data).replace(os.sep, "/"),
                            "/link.txt"):                                   # symlink naar buiten de data-dir
                    st, _, body = get(raw, raw=True)
                    assert st == 404 and "GEHEIM" not in body, (raw, st)
            finally:
                shutil.rmtree(outside, ignore_errors=True)
            try:
                get("/ontbreekt.jsonl")
                raise AssertionError("verwachtte 404")
            except urllib.error.HTTPError as e:
                assert e.code == 404
        finally:
            srv.shutdown()
    finally:
        shutil.rmtree(data, ignore_errors=True)


# ============================================================================
# Increment 2b: control-API, BOPTEST-watcher, replay->contract conversie en de
# pagina in live/goals-modus. Draait tegen tijdelijke dirs en nep-moprecont-
# repo's (stub bench-modules), behalve één test tegen de echte adapter.
# ============================================================================

REAL_MOPRECONT = "/home/jeroen/MPC/git/moprecont-viz"


def _load_server_module():
    """Laad tools/serve_playback.py als verse module (eigen klassen per test)."""
    spec = importlib.util.spec_from_file_location(
        "serve_playback_2b", os.path.join(ROOT, "tools", "serve_playback.py"))
    sp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sp)
    return sp


def _api_server(root, data, moprecont, runs, watch_interval=0.2, with_watcher=False):
    """Start de 2b-server op een vrije poort met tijdelijke dirs.
    Geeft (module, handler, srv, port, state)."""
    sp = _load_server_module()
    handler = type("T2b", (sp.PlaybackHandler,), {
        "data_dir": str(data), "moprecont": str(moprecont), "runs_dir": str(runs),
        "watch_interval": watch_interval})
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(handler, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    st = handler.get_state()
    if with_watcher:
        sp.start_watcher(st)
    return sp, handler, srv, srv.server_address[1], st


def _get_json(port, path):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}") as r:
        return r.status, json.loads(r.read().decode())


def _post_json(port, path, obj=None, raw=None):
    data = raw if raw is not None else json.dumps(obj).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data,
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read().decode() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or b"{}")


def _site_root(tmp_path):
    root = tmp_path / "site"
    house = root / "www" / "house"
    house.mkdir(parents=True)
    for name in ("playback.html", "playback.css", "playback.js"):   # pagina is gesplitst in html+css+js
        shutil.copy(os.path.join(ROOT, "www", "house", name), house)
    return root


def _write_live(path, n=5, step_s=3600, zones=("Living room", "kitchen"), done=False, t0=1767225600):
    """Nep live.jsonl in het rec-formaat van bench/replay.py (met optionele done-regel).
    Bevat de velden die de canonieke adapter bench/replay_to_contract.py leest."""
    lines = []
    for k in range(n):
        rec = {"k": k, "n": n, "t": t0 + k * step_s, "step_s": float(step_s), "price": 0.3,
               "t_out": round(5.0 + 0.1 * k, 2), "solar": 100.0 * k, "ev_w": 0.0,
               "measured": {z: round(20.0 + 0.1 * k + i, 2) for i, z in enumerate(zones)},
               "setpoints": {z: 21.0 for z in zones},
               "sp_plan": [21.0] * len(zones),
               "sup_plan": 35.0, "hp_el_w": 500.0 + 10 * k, "hp_th_w": 1500.0 + 5 * k,
               "hp_base_w": 600.0, "hp_meas_w": 490.0, "cop_now": 3.1,
               "soc_pct": 55.0, "bat_p": -200.0,
               "grid_w": round(300.0 + 5 * k, 1), "grid_base_w": round(350.0 + 5 * k, 1),
               "cost_plan": round(0.5 * (k + 1), 2),
               "cost_base": round(0.6 * (k + 1), 2),
               "goals": {"setpoints": {z: 21.0 for z in zones}}}
        lines.append(json.dumps(rec))
    if done:
        lines.append(json.dumps({"k": n, "n": n, "t": t0 + n * step_s, "done": True,
                                 "report": {"ok": True}}))
    path.write_text("\n".join(lines) + "\n")


STUB_REPLAY_PY = '''
import argparse, json, time

ap = argparse.ArgumentParser()
ap.add_argument("--days", type=float, default=1.0)
ap.add_argument("--step-s", type=float, default=3600.0)
ap.add_argument("--seed", type=int, default=0)
ap.add_argument("--out", default=None)
ap.add_argument("--live", default=None)
ap.add_argument("--slice", default=None)
ap.add_argument("--workers", type=int, default=1)
ap.add_argument("--outlook", action="store_true")
ap.add_argument("--scenario", default=None)
a = ap.parse_args()
n = max(1, int(a.days * 86400 / a.step_s))
t0 = 1767225600
if a.live:
    with open(a.live, "w") as f:
        for k in range(n):
            f.write(json.dumps({"k": k, "n": n, "t": t0 + k * a.step_s, "step_s": a.step_s,
                                "measured": {"zon": round(20 + 0.1 * k, 2)},
                                "setpoints": {"zon": 21.0}, "price": 0.3,
                                "hp_el_w": 100.0 + k, "hp_th_w": 300.0, "hp_base_w": 120.0,
                                "grid_w": 250.0 + k, "grid_base_w": 280.0 + k,
                                "cost_plan": round(0.1 * k, 2),
                                "cost_base": round(0.12 * k, 2)}) + "\\n")
            f.flush()
            time.sleep(0.05)
        f.write(json.dumps({"k": n, "n": n, "t": t0 + n * a.step_s, "done": True,
                            "report": {"ok": True}}) + "\\n")
if a.out:
    with open(a.out, "w") as f:
        json.dump({"ok": True, "cycles": n}, f)
'''

STUB_BOPTEST_PY = '''
import json, sys

inp, out = sys.argv[1], sys.argv[2]
with open(inp) as f:
    data = json.load(f)
n = len((data.get("logs") or {}).get("mpc") or [])
with open(out, "w") as f:
    f.write(json.dumps({"meta": {"case": "stub_" + str(data.get("testcase") or "run"),
                                  "source": "boptest", "step_s": 3600, "zones": ["z0"]}}) + "\\n")
    for i in range(n):
        f.write(json.dumps({"t": (i + 1) * 3600,
                            "mpc": {"T": {"z0": round(20 + i, 2)}}}) + "\\n")
'''

# Stub met de gedocumenteerde CLI van de parallelle agent:
#   python3 -m bench.replay_to_contract <live.jsonl> <out.jsonl> [--report ...] [--case ...]
# De marker source "replay_stub" bewijst in de test dat dít pad is aangeroepen.
STUB_REPLAY_CONVERTER_PY = '''
import argparse, json

ap = argparse.ArgumentParser()
ap.add_argument("input")
ap.add_argument("output")
ap.add_argument("--report", default=None)
ap.add_argument("--case", default=None)
a = ap.parse_args()
with open(a.input) as f:
    n = sum(1 for ln in f if ln.strip())
with open(a.output, "w") as f:
    f.write(json.dumps({"meta": {"case": a.case or "stub", "source": "replay_stub",
                                  "step_s": 3600, "zones": ["zon"]}}) + "\\n")
    for i in range(max(0, n - 1)):
        f.write(json.dumps({"t": i * 3600, "mpc": {"T": {"zon": 20.0}}}) + "\\n")
'''


def _fake_moprecont(path, with_replay=False, with_boptest_stub=False, with_replay_converter_stub=False):
    bench = path / "bench"
    bench.mkdir(parents=True, exist_ok=True)
    (path / "src").mkdir(exist_ok=True)
    (bench / "__init__.py").write_text("")
    if with_replay:
        (bench / "replay.py").write_text(STUB_REPLAY_PY)
    if with_boptest_stub:
        (bench / "boptest_to_contract.py").write_text(STUB_BOPTEST_PY)
    if with_replay_converter_stub:
        (bench / "replay_to_contract.py").write_text(STUB_REPLAY_CONVERTER_PY)
    return path


def _boptest_run(testcase="demo", n=3):
    """Minimale run_boptest.py output-JSON (logs.baseline/logs.mpc, 1 zone)."""
    base = [{"t": (i + 1) * 3600, "T": [20.0 + 0.1 * i], "P": 100.0 + i, "q": 500.0,
             "t_set": [19.0], "price": 0.3} for i in range(n)]
    mpc = [{"t": (i + 1) * 3600, "T": [20.5 + 0.1 * i], "P": 80.0 + i, "q": 400.0,
            "sp": [21.0], "sup": 35.0, "t_set": [21.0], "price": 0.3, "stored_j": 1e6 * i}
           for i in range(n)]
    return {"testcase": testcase, "step_s": 3600, "logs": {"baseline": base, "mpc": mpc}}


def test_goals_api_roundtrip(tmp_path):
    """GET/POST /api/goals: defaults zonder bestand, atomische write, merge-semantiek van
    load_goals (setpoints mergen over de defaults), 400 bij ongeldige bodies."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont")
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs)
    try:
        code, g = _get_json(port, "/api/goals")
        assert code == 200 and g == sp.DEFAULT_GOALS
        assert set(g) == {"setpoints", "presence", "away_k", "away_hours", "preheat", "precool",
                          "ev_target", "ev_min", "ev_ready", "battery_mode", "battery_safety",
                          "hp_supply"}
        new = dict(g)
        new["presence"] = "away"
        new["ev_target"] = 80
        new["setpoints"] = {"kitchen": 22.5}
        code, r = _post_json(port, "/api/goals", new)
        assert code == 200 and r == {"ok": True}
        written = json.loads((moprecont / "bench" / "goals.json").read_text())
        assert written["presence"] == "away" and written["setpoints"] == {"kitchen": 22.5}
        assert not (moprecont / "bench" / "goals.json.tmp").exists()      # atomisch geschreven
        code, g2 = _get_json(port, "/api/goals")
        assert g2["presence"] == "away" and g2["ev_target"] == 80
        assert g2["setpoints"]["kitchen"] == 22.5                          # overschrijft default
        assert g2["setpoints"]["Living room"] == 21.0                     # default blijft
        assert g2["battery_mode"] == "bill" and g2["ev_ready"] == "07:30:00"
        code, r = _post_json(port, "/api/goals", raw=b"[1,2]")
        assert code == 400 and r["ok"] is False
        code, r = _post_json(port, "/api/goals", raw=b"not json")
        assert code == 400
        code, r = _post_json(port, "/api/goals", {"setpoints": [1]})
        assert code == 400
    finally:
        st.stop_event.set()
        srv.shutdown()


def test_runs_index_dynamic(tmp_path):
    """GET /api/runs: contract-bestanden met meta (case/source/steps/mtime) plus live.jsonl;
    nieuwe en verdwenen bestanden reflecteren zonder herstart; meta-cache invalidate bij wijziging."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont")
    (data / "case_a.jsonl").write_text(_contract_jsonl("case_a", ["woonkamer"], 7))
    _write_live(data / "live.jsonl", n=5, done=True)     # done-regel telt niet als stap
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs)
    try:
        code, runs_list = _get_json(port, "/api/runs")
        assert code == 200 and isinstance(runs_list, list)
        by_file = {r["file"]: r for r in runs_list}
        assert by_file["live.jsonl"]["kind"] == "live"
        assert by_file["live.jsonl"]["source"] == "replay"
        assert by_file["live.jsonl"]["steps"] == 5
        assert by_file["case_a.jsonl"]["kind"] == "contract"
        assert by_file["case_a.jsonl"]["case"] == "case_a"
        assert by_file["case_a.jsonl"]["source"] == "boptest"
        assert by_file["case_a.jsonl"]["steps"] == 7
        assert isinstance(by_file["case_a.jsonl"]["mtime"], float)
        assert runs_list[0]["file"] == "live.jsonl"       # live eerst
        # dynamisch: een nieuw bestand verschijnt direct
        (data / "c0_nieuw.jsonl").write_text(_contract_jsonl("c0_nieuw", ["zon"], 3))
        code, runs2 = _get_json(port, "/api/runs")
        assert "c0_nieuw.jsonl" in {r["file"] for r in runs2}
        # gewijzigde meta wordt opnieuw gelezen (cache op mtime+size)
        (data / "case_a.jsonl").write_text(_contract_jsonl("case_a_v2", ["woonkamer"], 7))
        code, runs3 = _get_json(port, "/api/runs")
        assert {r["file"]: r for r in runs3}["case_a.jsonl"]["case"] == "case_a_v2"
        # en een verwijderd bestand verdwijnt
        (data / "c0_nieuw.jsonl").unlink()
        code, runs4 = _get_json(port, "/api/runs")
        assert "c0_nieuw.jsonl" not in {r["file"] for r in runs4}
    finally:
        st.stop_event.set()
        srv.shutdown()


def test_boptest_watcher_picks_up_new_and_changed_runs(tmp_path):
    """Watcher: c0_*.json met logs.baseline/mpc wordt via de adapter (subprocess in --moprecont)
    naar de data-dir omgezet en verschijnt in /api/runs; niet-run-JSONs worden genegeerd;
    ongewijzigde bestanden worden niet opnieuw omgezet, gewijzigde wel."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont", with_boptest_stub=True)
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs)
    try:
        (runs / "c0_demo.json").write_text(json.dumps(_boptest_run("demo", 3)))
        (runs / "not_a_run.json").write_text(json.dumps({"foo": 1}))
        (runs / ".verborgen.json").write_text(json.dumps(_boptest_run("hidden", 1)))
        written = sp.scan_runs_once(st)
        assert "c0_demo.jsonl" in written
        assert (data / "c0_demo.jsonl").exists()
        assert not (data / "not_a_run.jsonl").exists()
        assert not (data / ".verborgen.jsonl").exists()
        code, runs_list = _get_json(port, "/api/runs")
        entry = next(r for r in runs_list if r["file"] == "c0_demo.jsonl")
        assert entry["case"] == "stub_demo" and entry["source"] == "boptest" and entry["steps"] == 3
        # ongewijzigd: geen nieuwe conversie
        assert sp.scan_runs_once(st) == []
        # gewijzigd bestand (extra stap) wordt wél opnieuw omgezet
        run = _boptest_run("demo", 5)
        (runs / "c0_demo.json").write_text(json.dumps(run))
        written = sp.scan_runs_once(st)
        assert "c0_demo.jsonl" in written
        code, runs_list = _get_json(port, "/api/runs")
        entry = next(r for r in runs_list if r["file"] == "c0_demo.jsonl")
        assert entry["steps"] == 5
        # c2_-patroon werkt ook
        (runs / "c2_andere.json").write_text(json.dumps(_boptest_run("ander", 2)))
        assert "c2_andere.jsonl" in sp.scan_runs_once(st)
    finally:
        st.stop_event.set()
        srv.shutdown()


@pytest.mark.skipif(not os.path.exists(os.path.join(REAL_MOPRECONT, "bench", "boptest_to_contract.py")),
                    reason="moprecont-viz met de echte BOPTEST-adapter niet aanwezig")
def test_boptest_watcher_with_real_adapter(tmp_path):
    """Dezelfde watcher tegen de echte bench/boptest_to_contract.py van moprecont-viz:
    zone-namen komen uit TESTCASES (bestest_hydronic -> ['zon'])."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    sp, handler, srv, port, st = _api_server(root, data, REAL_MOPRECONT, runs)
    try:
        (runs / "c0_real.json").write_text(json.dumps(_boptest_run("bestest_hydronic", 3)))
        written = sp.scan_runs_once(st)
        assert "c0_real.jsonl" in written, "echte adapter heeft niets geschreven"
        lines = [json.loads(l) for l in (data / "c0_real.jsonl").read_text().splitlines()]
        meta = lines[0]["meta"]
        assert meta["source"] == "boptest" and meta["zones"] == ["zon"] and meta["step_s"] == 3600
        assert len(lines) == 4                                   # meta + 3 stappen
        assert lines[1]["mpc"]["T"]["zon"] == 20.5
        assert "cost_cum" in lines[1]["mpc"]                     # de adapter cumuleert zelf
        code, runs_list = _get_json(port, "/api/runs")
        entry = next(r for r in runs_list if r["file"] == "c0_real.jsonl")
        assert entry["case"] == "bestest_hydronic" and entry["steps"] == 3
    finally:
        st.stop_event.set()
        srv.shutdown()


def test_replay_conversion_fallback_and_preference(tmp_path):
    """Afgeronde live.jsonl (done-regel) -> replay_year.jsonl in contract v1. Zonder
    moprecont-module valt de server terug op tools/replay_live_to_contract.py; mét de module
    (gedocumenteerde CLI) heeft die de voorkeur."""
    root = _site_root(tmp_path)
    runs = tmp_path / "runs"; runs.mkdir()
    # --- fallback-pad ---
    data = tmp_path / "data"; data.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont")
    _write_live(data / "live.jsonl", n=4, done=True)
    (data / "replay_year.json").write_text(json.dumps({"ok": True}))
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs)
    try:
        assert sp.convert_finished_replay(st) is True
        lines = [json.loads(l) for l in (data / "replay_year.jsonl").read_text().splitlines()]
        meta = lines[0]["meta"]
        assert meta["source"] == "replay" and meta["case"] == "replay_year" and meta["step_s"] == 3600
        assert meta["zones"] == ["Living room", "kitchen"]      # setpoints-sleutels
        assert len(lines) == 5                                    # meta + 4 stappen; done overgeslagen
        step0 = lines[1]
        assert step0["t"] == 0
        # mapping gelijk aan de canonieke adapter (increment 2a): P = grid_w/grid_base_w,
        # base deelt T en sp met mpc (één gemeten werkelijkheid)
        assert step0["mpc"]["T"] == {"Living room": 20.0, "kitchen": 21.0}
        assert step0["base"]["T"] == step0["mpc"]["T"]
        assert step0["mpc"]["sp"] == {"Living room": 21.0, "kitchen": 21.0}
        assert step0["base"]["sp"] == step0["mpc"]["sp"]
        assert step0["mpc"]["P"] == 300.0 and step0["base"]["P"] == 350.0
        assert step0["mpc"]["q"] == 1500.0 and step0["mpc"]["sup"] == 35.0
        assert step0["mpc"]["price"] == 0.3 and step0["base"]["price"] == 0.3
        assert step0["mpc"]["cost_cum"] == 0.5 and step0["base"]["cost_cum"] == 0.6
        assert "q" not in step0["base"] and "sup" not in step0["base"]   # geen eerlijke baseline-bron
        # optionele velden (contract.md, increment 2a)
        assert step0["mpc"]["t_out"] == 5.0 and step0["base"]["t_out"] == 5.0
        assert step0["mpc"]["hp_el_w"] == 500.0 and step0["base"]["hp_el_w"] == 600.0
        assert step0["mpc"]["soc_pct"] == 55.0 and step0["mpc"]["bat_w"] == -200.0
        assert step0["mpc"]["cop"] == 3.1 and step0["mpc"]["sp_plan"] == {"Living room": 21.0, "kitchen": 21.0}
        assert step0["mpc"]["goals"]["setpoints"] == {"Living room": 21.0, "kitchen": 21.0}
        assert lines[-1]["t"] == 3 * 3600
        assert sp.convert_finished_replay(st) is False            # geen dubbele conversie
        code, runs_list = _get_json(port, "/api/runs")
        entry = next(r for r in runs_list if r["file"] == "replay_year.jsonl")
        assert entry["kind"] == "contract" and entry["source"] == "replay" and entry["steps"] == 4
    finally:
        st.stop_event.set()
        srv.shutdown()
    # --- preferentie-pad: de moprecont-module met de gedocumenteerde CLI wint ---
    data2 = tmp_path / "data2"; data2.mkdir()
    moprecont2 = _fake_moprecont(tmp_path / "moprecont2", with_replay_converter_stub=True)
    _write_live(data2 / "live.jsonl", n=3, done=True)
    sp2, handler2, srv2, port2, st2 = _api_server(root, data2, moprecont2, runs)
    try:
        assert sp2.convert_finished_replay(st2) is True
        meta2 = json.loads((data2 / "replay_year.jsonl").read_text().splitlines()[0])["meta"]
        assert meta2["source"] == "replay_stub"                   # bewijs: moprecont-module aangeroepen
        assert meta2["case"] == "replay_year"                     # --case is doorgegeven
    finally:
        st2.stop_event.set()
        srv2.shutdown()


@pytest.mark.skipif(not os.path.exists(os.path.join(REAL_MOPRECONT, "bench", "replay_to_contract.py")),
                    reason="moprecont-viz met bench/replay_to_contract.py (increment 2a) niet aanwezig")
def test_replay_conversion_with_real_module(tmp_path):
    """De preferentie-route tegen de echte bench/replay_to_contract.py van de parallelle agent:
    de server roept die aan met de geverifieerde CLI (input output --case, géén --report) en het
    resultaat verschijnt in /api/runs."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    _write_live(data / "live.jsonl", n=4, done=True)
    (data / "replay_year.json").write_text(json.dumps({"ok": True}))   # mag er zijn; wordt niet meegegeven
    sp, handler, srv, port, st = _api_server(root, data, REAL_MOPRECONT, runs)
    try:
        assert sp.convert_finished_replay(st) is True
        lines = [json.loads(l) for l in (data / "replay_year.jsonl").read_text().splitlines()]
        meta = lines[0]["meta"]
        assert meta["source"] == "replay" and meta["case"] == "replay_year"
        assert meta["zones"] == ["Living room", "kitchen"]
        assert len(lines) == 5
        step0 = lines[1]
        assert step0["t"] == 0
        assert step0["mpc"]["P"] == 300.0 and step0["base"]["P"] == 350.0   # grid_w/grid_base_w
        assert step0["base"]["T"] == step0["mpc"]["T"]
        assert step0["mpc"]["cost_cum"] == 0.5 and step0["base"]["cost_cum"] == 0.6
        code, runs_list = _get_json(port, "/api/runs")
        entry = next(r for r in runs_list if r["file"] == "replay_year.jsonl")
        assert entry["source"] == "replay" and entry["steps"] == 4
    finally:
        st.stop_event.set()
        srv.shutdown()


def test_control_start_stop_and_status(tmp_path):
    """POST /api/control start een `python3 -m bench.replay` in --moprecont (hier een stub):
    /api/status wordt live met oplopende cyclus; na natuurlijk einde converteert de monitor
    het jaar naar replay_year.jsonl; stop werkt; validatie geeft 400."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    runs = tmp_path / "runs"; runs.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont", with_replay=True)
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs)
    try:
        code, s0 = _get_json(port, "/api/status")
        assert s0 == {"running": False, "workers": 0, "cycle": 0, "mode": "idle"}
        code, r = _post_json(port, "/api/control", {"action": "start", "workers": 1, "days": 0.17})
        assert code == 200 and r["ok"] and r["running"] and r["workers"] == 1
        seen_cycle = 0
        deadline = time.time() + 25
        while time.time() < deadline:
            code, s = _get_json(port, "/api/status")
            if s["running"]:
                assert s["mode"] == "live" and s["workers"] == 1
                seen_cycle = max(seen_cycle, s["cycle"])
            elif seen_cycle:
                break
            time.sleep(0.1)
        assert seen_cycle >= 2, f"cyclus liep niet op: {seen_cycle}"
        # na het natuurlijke einde verschijnt het contract-bestand (monitor + fallback-converter)
        deadline = time.time() + 25
        while time.time() < deadline:
            code, runs_list = _get_json(port, "/api/runs")
            if any(r["file"] == "replay_year.jsonl" for r in runs_list):
                break
            time.sleep(0.2)
        else:
            raise AssertionError("replay_year.jsonl verschijnt niet na afloop van de run")
        code, s = _get_json(port, "/api/status")
        assert s["running"] is False and s["mode"] == "idle" and s["cycle"] >= 4
        entry = next(r for r in runs_list if r["file"] == "replay_year.jsonl")
        assert entry["kind"] == "contract" and entry["source"] == "replay" and entry["steps"] >= 4
        # stop op een draaiende run
        code, r = _post_json(port, "/api/control", {"action": "start", "workers": 2, "days": 5})
        assert r["ok"] and r["workers"] == 2
        time.sleep(0.4)
        code, r = _post_json(port, "/api/control", {"action": "stop"})
        assert code == 200 and r == {"ok": True, "running": False}
        code, s = _get_json(port, "/api/status")
        assert s["running"] is False
        # validatie
        code, r = _post_json(port, "/api/control", {"action": "start", "workers": 0})
        assert code == 400 and r["ok"] is False
        code, r = _post_json(port, "/api/control", {"action": "start", "days": 999})
        assert code == 400
        code, r = _post_json(port, "/api/control", {"action": "bogus"})
        assert code == 400
        code, r = _post_json(port, "/api/control", raw=b"[1]")
        assert code == 400
    finally:
        st.stop_event.set()
        sp.control_stop(st)
        srv.shutdown()


def test_page_with_api_live_goals_and_dynamic_runs(browser, tmp_path):
    """De pagina op de 2b-server, zonder ?file=: bron-tabs uit /api/runs (live + case_a),
    live-lijnen die meegroeien zonder herladen, goals-paneel actief in live-modus en disabled
    met tooltip in playback-modus, goals-roundtrip via de UI, en een nieuwe BOPTEST-run die
    automatisch in de tablijst verschijnt terwijl je speelt."""
    root = _site_root(tmp_path)
    data = tmp_path / "data"; data.mkdir()
    (data / "case_a.jsonl").write_text(_contract_jsonl("case_a", ["woonkamer", "slaapkamer"], 25))
    _write_live(data / "live.jsonl", n=6, done=False)
    runs = tmp_path / "runs"; runs.mkdir()
    moprecont = _fake_moprecont(tmp_path / "moprecont", with_boptest_stub=True)
    sp, handler, srv, port, st = _api_server(root, data, moprecont, runs,
                                             watch_interval=0.2, with_watcher=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1400}, timezone_id="Europe/Amsterdam")
    pg = ctx.new_page()
    problems = []
    pg.on("pageerror", lambda e: problems.append(f"JS error: {e}"))
    pg.on("console", lambda m: problems.append(f"console {m.type}: {m.text}")
          if m.type == "error" and "404" not in m.text else None)
    pg.on("response", lambda r: problems.append(f"HTTP {r.status} {r.url}")
          if r.status >= 400 and "favicon" not in r.url else None)
    try:
        pg.goto(f"http://127.0.0.1:{port}/www/house/playback.html?poll=300&livepoll=250")
        # bron-tabs uit /api/runs zonder ?file=
        pg.wait_for_function("() => document.querySelectorAll('#caseTabs .tab').length >= 2",
                             timeout=15000)
        labels = pg.locator("#caseTabs .tab").all_inner_texts()
        assert any("Live synthetisch jaar" in l for l in labels), labels
        assert any("case_a" in l for l in labels), labels
        # live-bron is automatisch actief en toont data
        pg.wait_for_selector("#charts section svg", timeout=15000)
        assert "Live" in pg.locator("#statusText").inner_text()
        # goals-paneel + livebalk zichtbaar; goals ACTIEF in live-modus
        assert pg.locator("#goals").is_visible() and pg.locator("#livebar").is_visible()
        pg.wait_for_function("() => document.querySelectorAll('.zone-card').length >= 4",
                             timeout=15000)
        pg.wait_for_function("() => !document.querySelector('#gFields').disabled", timeout=15000)
        assert "alleen live" not in (pg.locator("#goals").get_attribute("title") or "")
        # goals wijzigen via de UI (presence away + modus eco) en toepassen -> roundtrip
        pg.locator("#gThermal .chip", has_text="away").click()
        pg.locator("#gThermal .chip", has_text="eco").click()
        pg.locator("#gApply").click()
        pg.wait_for_function(
            "() => document.querySelector('#gFeedback').textContent.includes('volgende cyclus')",
            timeout=15000)
        g = json.loads((moprecont / "bench" / "goals.json").read_text())
        assert g["presence"] == "away"
        assert set(g["setpoints"]) == {"Living room", "kitchen", "bedroom", "study"}
        for z, v in g["setpoints"].items():
            basis = 20.8 if z == "study" else 21.0
            assert abs(v - (basis - 1)) < 0.01, (z, v)      # eco = comfort −1° per zone
        # playback-modus: goals disabled met tooltip; het bestand speelt nog steeds gewoon
        pg.locator("#caseTabs .tab", has_text="case_a").click()
        pg.wait_for_function(
            "() => document.querySelector('#statusText').textContent.includes('case_a')",
            timeout=15000)
        pg.wait_for_function("() => document.querySelector('#gFields').disabled", timeout=15000)
        assert "alleen live" in (pg.locator("#goals").get_attribute("title") or "")
        pg.locator("#scrub").fill("10")
        pg.wait_for_timeout(250)
        assert len(_path_lens(pg)) >= 4
        # terug naar live: goals weer actief
        pg.locator("#caseTabs .tab", has_text="Live synthetisch jaar").click()
        pg.wait_for_function("() => !document.querySelector('#gFields').disabled", timeout=15000)
        # live groeit mee: meer recs in live.jsonl -> scrub-bereik groeit zonder herladen
        pg.evaluate("() => window.__marker = 42")
        n0 = pg.evaluate("() => +document.querySelector('#scrub').max")
        _write_live(data / "live.jsonl", n=12, done=False)
        pg.wait_for_function(f"() => +document.querySelector('#scrub').max > {n0}", timeout=20000)
        assert pg.evaluate("() => window.__marker") == 42      # geen herlading
        # nieuwe BOPTEST-run in de --runs dir verschijnt automatisch in de tabs
        (runs / "c0_demo.json").write_text(json.dumps(_boptest_run("demo", 3)))
        pg.wait_for_function(
            "() => [...document.querySelectorAll('#caseTabs .tab')]"
            ".some(b => b.textContent.includes('stub_demo'))", timeout=20000)
        assert pg.evaluate("() => window.__marker") == 42
        # en de nieuwe run is direct afspeelbaar
        pg.locator("#caseTabs .tab", has_text="stub_demo").click()
        pg.wait_for_function(
            "() => document.querySelector('#statusText').textContent.includes('stub_demo')",
            timeout=15000)
        pg.wait_for_selector("#charts section svg", timeout=15000)
        for m in BAD_TEXT.finditer(_visible(pg)):
            problems.append(f"'{m.group(0)}' in zichtbare tekst")
        assert not problems, "\n".join(dict.fromkeys(problems))
    finally:
        ctx.close()
        st.stop_event.set()
        sp.control_stop(st)
        srv.shutdown()
