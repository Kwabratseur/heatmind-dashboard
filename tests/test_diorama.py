"""Diorama (www/house/diorama.html) in a real browser: every view for each house profile, in Dutch and English.

Fails on a JavaScript or console error, on a grain without a finite place, on NaN / undefined in a label or
tooltip, on Dutch in the English page, on a battery account that does not match the planned charge, and on a
control that does not reach Home Assistant (or a click in the scene that does).

Run: python3 -m pytest tests/test_diorama.py   (needs playwright with chromium; skipped without it)
"""
import functools
import http.server
import json
import os
import re
import shutil
import sys
import threading

import pytest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rich_house  # noqa: E402
from test_pages import BAD_TEXT, FIX, PROFILES, ROOT, _Quiet, _site, playwright  # noqa: E402

DUTCH = re.compile(r"\b(niet|verwarming|stroomprijs|warmtepomp|gemeten|gepland|vandaag|morgen|gisteren|buiten|accu|zolder"
                   r"|huishouden|duurder|goedkoper|ondergrens|laadt|levert|leert|boven|begane|uur|geen|voor)\b", re.I)
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]   # no graphics card needed

# walks through every view at three moments; returns what a user would read and what is broken
WALK = """() => {
  const A = HM_DIO.app, g = A.g, Z = A.Z, V = A.V, out = { views: [], bad: [], text: [] };
  const look = name => {
    A.tick(12, .1); let n = 0; for (let i = 0; i < Z.T.length; i++) if (!isFinite(Z.T[i]) || !isFinite(Z.X[i])) n++; if (n) out.bad.push(name + ': ' + n + ' values not finite');
    const v = name === 'kamer' ? V.kamer : A.VIEWS.find(v => v.id === name);
    for (const l of v.labels(g)) out.text.push('label: ' + l.a + ' ' + (l.b || ''));
    for (let i = 0; i < V.N; i += 37) { const q = V.KIND.meaning(i), t = v.tip ? v.tip(g, q, i) : V.KIND.defTip(g, q); if (t) out.text.push('tip: ' + t.join(' ; ')); }
    out.text.push('page: ' + document.body.innerText.replace(/\\n/g, ' ; '));
  };
  for (const v of A.VIEWS) { A.go(v.id); out.views.push(v.id); for (const t of [2.5, g.tn, 40]) { A.setT(t); look(v.id); } }
  const E = V.energie; if (A.VIEWS.includes(E)) for (const k of Object.keys(E.KINDS)) { E.kind = k; A.go('energie'); for (const t of [2.5, g.tn, 18.4, 40]) { A.setT(t); look('energie'); } }
  A.toNow();
  for (let r = 0; r < g.NR; r++) { A.go('huis'); A.choose({ g: 'R', a: r }); look('kamer'); A.back(); }
  A.go('huis'); for (const [e, cut, how] of [[0, 0, 'kant'], [1, 0, 'kant'], [.4, .6, 'kant'], [.4, .6, 'boven'], [1, .6, 'kamer']]) { A.set({ e, cut, how }); look('huis'); }
  A.show(); return out;
}"""


@pytest.fixture(scope="module")
def browser():
    with playwright.sync_playwright() as p:
        try:
            b = p.chromium.launch(args=GL)
        except Exception as err:
            pytest.skip(f"chromium not available: {err}")
        yield b
        b.close()


@pytest.fixture(scope="module")
def rich(tmp_path_factory):
    d = tmp_path_factory.mktemp("rich")
    rich_house.build(str(d))
    return str(d)


class _Page:
    def __init__(self, browser, profile, lang, extra=None, size=(1280, 900), page="diorama.html"):
        self.root = _site(profile, page, lang)
        if extra:
            for f in ("mpc.json", "live.json"):
                shutil.copy(os.path.join(extra, f), os.path.join(self.root, "local", "house", f))
            host = os.path.join(self.root, "host.html")
            with open(host) as fh:
                h = fh.read()
            with open(os.path.join(extra, "states.json")) as fh:
                h = re.sub(r"const st = .*;\n", lambda m: "const st = " + fh.read() + ";\n", h, count=1)
            with open(host, "w") as fh:
                fh.write(h)
        host = os.path.join(self.root, "host.html")
        with open(host) as fh:
            h = fh.read().replace("width:1280px;height:2400px", "display:block;width:100vw;height:100vh")
        with open(host, "w") as fh:
            fh.write(h)
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=self.root))
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, timezone_id="Europe/Amsterdam")
        self.pg = self.ctx.new_page()
        self.problems = []
        self.pg.on("pageerror", lambda e: self.problems.append(f"JS error: {e}"))
        self.pg.on("console", lambda m: self.problems.append(f"console: {m.text}") if m.type == "error" else None)
        self.pg.on("response", lambda r: self.problems.append(f"HTTP {r.status} {r.url}") if r.status >= 400 and "favicon" not in r.url else None)
        self.url = f"http://127.0.0.1:{self.srv.server_address[1]}"

    def open(self):
        self.pg.goto(self.url + "/host.html")
        self.frame = next(f for f in self.pg.frames if "diorama" in f.url)
        return self.ready()

    def ready(self):
        self.frame.wait_for_function("() => window.HM_DIO && HM_DIO.app", timeout=60000)
        self.frame.evaluate("() => HM_DIO.app.stop()")       # the test draws; software rendering is slow
        return self

    def calls(self):
        return self.pg.evaluate("() => window.calls.splice(0)")

    def close(self):
        self.ctx.close()
        self.srv.shutdown()
        shutil.rmtree(self.root, ignore_errors=True)


def _check(res, problems, lang):
    assert not problems, problems[:5]
    assert not res["bad"], res["bad"][:5]
    bad = [t for t in res["text"] if BAD_TEXT.search(t)]
    assert not bad, bad[:5]
    if lang == "en":
        nl = sorted({m.group(0) + " in: " + t[max(0, m.start() - 40):m.end() + 40] for t in res["text"] for m in DUTCH.finditer(t)})
        assert not nl, nl[:8]


@pytest.mark.parametrize("lang", ["nl", "en"])
@pytest.mark.parametrize("profile", PROFILES)
def test_every_view(browser, profile, lang):
    p = _Page(browser, profile, lang).open()
    try:
        res = p.frame.evaluate(WALK)
        _check(res, p.problems, lang)
        with open(os.path.join(FIX, profile, "mpc.json")) as fh:
            battery = (json.load(fh).get("battery") or {}).get("cap_kwh")
        assert ("accu" in res["views"]) == bool(battery)
        assert {"huis", "plat", "tijd", "warmte", "leren"} <= set(res["views"])
    finally:
        p.close()


@pytest.mark.parametrize("lang,size", [("nl", (1280, 900)), ("en", (412, 860))])
def test_every_view_with_history(browser, rich, lang, size):
    p = _Page(browser, "L5_battery", lang, extra=rich, size=size).open()
    try:
        res = p.frame.evaluate(WALK)
        _check(res, p.problems, lang)
        assert len(res["views"]) == 11, res["views"]
        # a room's measured strand really is there
        assert p.frame.evaluate("() => HM_DIO.app.g.learn[0].n") > 150
    finally:
        p.close()


def test_battery_account_matches_the_plan(browser, rich):
    """Grains in the silo x energy per grain = the charge at that hour; nothing appears or disappears."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        rows = p.frame.evaluate("""() => { const A = HM_DIO.app, g = A.g, D = g.led, out = [];
          for (let t = 0.5; t < 47; t += 1.5) { let n = 0; for (let j = 0; j < D.n; j++) if (D.tin[j] <= t && D.tout[j] > t) n++; out.push([t, n * D.q, A.V.at(g.m.soc, t), D.q]); }
          for (let j = 0; j < D.n; j++) if (D.tout[j] < D.tin[j]) out.push(['order', j]); return out; }""")
        assert not [r for r in rows if r[0] == "order"], "a grain leaves before it came in"
        for t, silo, soc, q in rows:
            assert abs(silo - soc) < max(.25, 4 * q), f"hour {t}: {silo:.2f} kWh in the silo, {soc:.2f} kWh in the plan"
    finally:
        p.close()


BANDS = """() => { const A = HM_DIO.app, g = A.g, E = A.V.energie, out = [];
  for (const kind of Object.keys(E.KINDS)) for (const t of [2.5, g.tn, 18.4, 26, 33]) { E.kind = kind; A.go('energie'); if (t === g.tn) A.toNow(); else A.setT(t); const M = E.build(g), n = {}, l = {};
    for (const q of Object.values(M.nodes)) n[q.id] = { W: q.W, in: 0, out: 0 };
    for (const b of M.bands) if (b.a !== b.b) { if (n[b.a]) n[b.a].out += b.W; n[b.b].in += b.W; }
    for (const q of E.labels(g)) l[q.id] = q.a + ' ' + q.b;
    const P = A.V.power(g); out.push({ kind, t, n, l, P: P.map(x => x * 1000), why: E.why(g) }); }
  return out; }"""


def test_the_energy_sankey_adds_up(browser, rich):
    """Nothing appears or disappears between the meters and the losses; buying, selling, charging and discharging
    each have their own place, also when nothing flows."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        rows = p.frame.evaluate(BANDS)
        assert len(rows) == 15
        seen = set()
        for r in rows:
            n, P, who = r["n"], r["P"], f"{r['kind']} at {r['t']:.1f}"
            for i, (put, take) in {0: ("s0", "u0"), 2: ("s2", "u2")}.items():
                assert put in n and take in n, who
                assert min(n[put]["W"], n[take]["W"]) == 0, who                    # one direction at a time
                assert n[put]["W"] - n[take]["W"] == pytest.approx(P[i], abs=2), who
                seen |= {k for k in (put, take) if n[k]["W"] > 50}
            assert "Net in" in r["l"]["ns0"] and "Net uit" in r["l"]["nu0"], who
            assert "ontlaadt" in r["l"]["ns2"] and "laadt" in r["l"]["nu2"], who
            assert n["bus"]["in"] == pytest.approx(n["bus"]["out"], abs=30), who
            slack = 12 * len(n)                                                    # bands of a few watts are not drawn
            for k, v in n.items():
                if k[0] == "o" or k == "huis" or k[0] == "l" and k not in ("lrad", "lint"):
                    assert (v["out"] if k[0] == "l" else v["in"]) == pytest.approx(v["W"], abs=slack), (who, k)
                if k == "huis" or k[0] == "r":
                    if r["kind"] == "klassiek":
                        assert v["in"] == pytest.approx(v["out"], abs=slack), (who, k)
            assert sum(v["in"] for k, v in n.items() if k[0] == "o") == pytest.approx(
                sum(v["out"] for k, v in n.items() if k[0] == "l"), abs=slack), who
            assert "net" in r["why"] and "accu" in r["why"], who
        assert seen == {"s0", "u0", "s2", "u2"}, "the example has no hour with each direction"
    finally:
        p.close()


def test_the_heating_water_is_not_unexplained(browser, rich):
    """The heat pump stands still and the pump still brings warm water round: HeatMind names that heat, the page shows
    it as warm water in the pipes. While the heat pump makes the heat, it is heating and nothing is counted twice."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        out = p.frame.evaluate("""() => {
          const g = HM_DIO.app.g, heat = HM_DIO.heat, S = {}, sum = (B, k) => B.R.reduce((s, v) => s + v[k], 0);
          g.rooms.forEach((r, i) => { r.inputs = { ...r.inputs, radiator: 0, "storing (Kalman)": 40, verwarmingswater: i ? 100 : 500 }; }); g.now.cop = 4;
          const n = g.NR || g.rooms.length;
          for (const [name, el] of [["off", 0], ["on", 2]]) { const B = heat(g, true, g.tn, el), left = B.R.map(v => ["rad", "buf", "sun", "int", "odd", "wall", "roof", "vent", "ground", "store", "near"].reduce((s, k) => s + v[k], 0)); S[name] = { rad: sum(B, "rad"), buf: sum(B, "buf"), pipe: B.hp.pipe, q: B.hp.q, left: Math.max(...left.map(Math.abs)) }; }
          return { ...S, n };
        }""")
        water = 500 + 100 * (out["n"] - 1)
        assert out["off"]["buf"] == pytest.approx(water) and out["off"]["rad"] == 0 and out["off"]["pipe"] == 0
        assert out["on"]["rad"] == pytest.approx(water) and out["on"]["buf"] == pytest.approx(0)
        assert out["on"]["pipe"] == pytest.approx(out["on"]["q"] - water) and out["on"]["q"] == pytest.approx(8000)
        assert out["off"]["left"] < 1e-6 and out["on"]["left"] < 1e-6
    finally:
        p.close()


def test_only_what_stays_for_a_day_is_unexplained(browser, rich):
    """Heat that is over now and comes back the same day went into the floors and walls; too much in one room and too
    little in another moved between them. Only what the whole house has over for a day is unexplained."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        got = p.frame.evaluate("""() => {
          const g = HM_DIO.app.g, one = (now, day) => { g.rooms.forEach((r, i) => { r.day = day(i); r.inputs = { ...r.inputs, intern: 100, "constant (b)": 0, "storing (Kalman)": now(i) }; });
            const B = HM_DIO.heat(g, true, g.tn, 0), left = B.R.map(v => ["rad", "buf", "sun", "int", "odd", "wall", "roof", "vent", "ground", "store", "near"].reduce((s, k) => s + v[k], 0));
            return { in: B.tot.odd.in, out: B.tot.odd.out, store: B.R.reduce((s, v) => s + v.store, 0), left: Math.max(...left.map(Math.abs)) }; };
          const none = one(() => 0, () => 0);
          return { n: g.rooms.length, none, back: one(() => -300, () => 20), young: one(() => -300, () => null), stays: one(() => -300, () => -80), door: one(i => i ? -100 : 500, i => i ? -100 : 300) }; }""")
        n, quiet = got["n"], got["none"]["store"]
        assert n >= 3 and all(v["left"] < 1e-6 for k, v in got.items() if k != "n")
        for k in ("back", "young"):              # all of it is storage: the house gives 300 W per room less than the balance says
            assert got[k]["in"] == got[k]["out"] == 0 and got[k]["store"] == pytest.approx(quiet), k
        assert got["stays"]["out"] == pytest.approx(80 * n) and got["stays"]["in"] == 0
        assert got["stays"]["store"] == pytest.approx(quiet + 80 * n)
        net = 300 - 100 * (n - 1)
        assert got["door"]["in"] - got["door"]["out"] == pytest.approx(net) and min(got["door"]["in"], got["door"]["out"]) == 0
    finally:
        p.close()


def test_the_sun_shines_on_roof_and_rooms(browser, rich):
    """By day light falls on the panels and, in the opened house, on the floor of the rooms with sun; never at night."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        got = p.frame.evaluate("""() => { const A = HM_DIO.app, g = A.g, v = A.VIEWS.find(v => v.id === 'huis'), one = (t, e) => { A.go('huis'); A.set({ e, cut: 0 }); if (t === null) A.toNow(); else A.setT(t); A.tick(3, .05);
            return { beams: v.beams(g).map(b => b.o), text: v.labels(g).map(l => l.a + ' ' + l.b), W: A.V.balance(g).R.map(r => r.sun) }; };
          return { open: one(null, 1), shut: one(null, 0), night: one(2.5, 1), names: g.rooms.map(r => r.name) }; }""")
        lit = [n for n, w in zip(got["names"], got["open"]["W"]) if w > 5]
        assert sorted(lit) == ["Werkkamer", "Woonkamer"]
        assert sum(o > .02 for o in got["open"]["beams"]) == 1 + len(lit)
        assert sum(o > .02 for o in got["shut"]["beams"]) == 1
        assert got["night"]["beams"] == [] and not any(w > 0 for w in got["night"]["W"])
        assert any(t.startswith("Zon op het dak, stroom") for t in got["open"]["text"])
        assert any(t.startswith("Zon door de ramen, warmte") for t in got["open"]["text"])
    finally:
        p.close()


CUT = '''() => { const A = HM_DIO.app, g = A.g, out = []; A.go('huis');
  const share = r => { const q = q0[r]; let n = 0, m = 0; for (let i = .5; i < 20; i++) for (let k = .5; k < 20; k++) { const x = q.x0 + (q.x1 - q.x0) * i / 20, z = q.z0 + (q.z1 - q.z0) * k / 20; m++; if (g.gone && g.gone(x, .1 + q.fl * 2.7, z, r)) n++; } return n / m; };
  const q0 = A.V.ROOMS, roof = () => { let n = 0; for (let i = .5; i < 20; i++) for (let k = .5; k < 20; k++) if (g.gone(-4 + 8 * i / 20, A.V.WH + 1, -3.4 + 6.8 * k / 20)) n++; return n / 400; };
  for (const how of ['kant', 'boven', 'kamer']) for (let s = 0; s < (how === 'boven' ? 1 : 4); s++) for (const cut of [0, .25, .5, 1]) {
    A.set({ e: .3, cut, how }); A.stage.rig.g[0] = s * Math.PI / 2; A.stage.rig.x[0] = s * Math.PI / 2; A.tick(2, .02); A.tick(2, .02);
    const near = [[0, 3.3], [4.3, 0], [0, -3.3], [-4.3, 0]].map(([x, z]) => !!g.gone && g.gone(x, .1, z)); out.push({ how, s, cut, side: g.side, near, rooms: q0.map((_, r) => share(r)), fl: q0.map(q => q.fl), roof: g.gone ? roof() : 0 }); }
  return out; }'''


def test_the_house_can_be_cut_from_every_side(browser, rich):
    """The cut starts on the side you look from and reaches the other end; from above it takes the roof first;
    'every room' takes the same share off each of them."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    try:
        for q in p.frame.evaluate(CUT):
            who, rooms = f"{q['how']} side {q['s']} cut {q['cut']}", q["rooms"]
            if q["cut"] == 0:
                assert not any(rooms) and q["roof"] == 0, who
                continue
            if q["how"] == "boven":
                assert q["roof"] == 1, who                                   # the storeys follow, the ground floor stays
                assert [r == 1 for r in rooms] == [q["cut"] == 1 and f > 0 for f in q["fl"]], who
                continue
            assert q["side"] == q["s"], who
            assert q["near"][q["s"]] and (q["cut"] == 1 or not q["near"][(q["s"] + 2) % 4] or q["how"] == "kamer"), who
            if q["how"] == "kamer":
                assert max(rooms) - min(rooms) < .06 and rooms[0] == pytest.approx(q["cut"] * .86, abs=.06), who
            elif q["cut"] == 1:
                assert min(rooms) > .85, who
    finally:
        p.close()


def test_the_exchange_between_rooms_is_in_watts(browser, rich):
    """Taken apart, the biggest flows between the rooms carry their power, and the rooms stand clear of each other."""
    p = _Page(browser, "L5_battery", "en", extra=rich).open()
    try:
        got = p.frame.evaluate('''() => { const A = HM_DIO.app, g = A.g, v = A.VIEWS.find(v => v.id === 'huis'), at = e => { A.go('huis'); A.set({ e, cut: 0 }); A.toNow(); A.tick(3, .05); return v.labels(g).filter(l => /^t[uo]/.test(l.id)).map(l => l.a + '|' + l.b); };
            const B = A.V.balance(g); return { open: at(1), shut: at(.2), near: B.near.map(q => Math.abs(q.w)), gaps: v.glass(g).length }; }''')
        assert got["shut"] == []
        between = [t for t in got["open"] if t.startswith("|")]
        assert len(between) == min(7, sum(w >= 12 for w in got["near"])) and all(t.endswith("W") for t in between)
        assert any(t.startswith("to the roof|") for t in got["open"])
    finally:
        p.close()


def test_controls_reach_home_assistant_and_the_scene_does_not(browser, rich):
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    f = p.frame
    try:
        f.get_by_role("button", name="Zuinig", exact=True).click()
        assert ["select", "select_option", {"entity_id": "select.mpc_heating_profiel", "option": "Zuinig"}] in p.calls()
        f.get_by_role("button", name="Keuken warmer").click()
        f.get_by_role("button", name="Keuken warmer").click()                      # two quick taps: one message
        p.pg.wait_for_timeout(900)
        c = [x for x in p.calls() if x[1] == "set_value"]
        assert c == [["number", "set_value", {"entity_id": "number.mpc_heating_voorkeur_keuken", "value": c[0][2]["value"]}]]
        f.get_by_role("switch", name="HeatMind regelt").click()
        assert [x[1] for x in p.calls() if x[2].get("entity_id") == "switch.mpc_heating_active"] == ["turn_off"]
        p.pg.wait_for_timeout(1700)
        assert ["mpc_heating", "refresh", {}] in p.calls()                         # asks for a new plan by itself
        # how far ahead HeatMind reacts: a control as soon as Home Assistant has the number
        assert not f.get_by_role("button", name="Vooruitzien lager").count()
        p.pg.evaluate("""() => { document.querySelector('home-assistant').hass.states['number.mpc_heating_anticipation_hours'] =
          { state: '24', attributes: { min: 0, max: 120, step: 6 } }; }""")
        f.get_by_role("button", name="Vooruitzien lager").click()
        f.get_by_role("button", name="Vooruitzien lager").click()
        p.pg.wait_for_timeout(900)
        assert ["number", "set_value", {"entity_id": "number.mpc_heating_anticipation_hours", "value": 12}] in p.calls()
        p.pg.wait_for_timeout(1700)
        p.calls()
        # looking at a choice changes nothing; its button does
        f.evaluate("() => { const A = HM_DIO.app; A.go('keuzes'); A.look(A.g.opts.findIndex(o => o.id === 'Goedkoop')); }")
        assert p.calls() == []
        f.get_by_role("button", name="Zet op Goedkoop").click()
        assert ["select", "select_option", {"entity_id": "select.mpc_heating_profiel", "option": "Goedkoop"}] in p.calls()
        assert not p.problems, p.problems
    finally:
        p.close()


def test_a_new_plan_flows_in(browser, rich):
    """poll() picks up a newer mpc.json without a reload."""
    p = _Page(browser, "L5_battery", "nl", extra=rich).open()
    path = os.path.join(p.root, "local", "house", "mpc.json")
    try:
        with open(path) as fh:
            s = fh.read()
        p.frame.evaluate("() => { window.same = 1; HM_DIO.app.go('accu'); }")
        gen = p.frame.evaluate("() => HM_DIO.app.g.generated")
        m = json.loads(s)
        m["generated"] = "later"
        m["future"]["P"] = [x * .5 for x in m["future"]["P"]]
        with open(path, "w") as fh:
            json.dump(m, fh)
        p.frame.evaluate("async () => { const A = HM_DIO.app; for (let i = 0; i < 6; i++) await A.poll(); }")
        assert p.frame.evaluate("() => HM_DIO.app.g.generated") == "later" != gen
        _check(p.frame.evaluate(WALK), p.problems, "nl")
        assert p.frame.evaluate("() => window.same") == 1
    finally:
        p.close()


def test_from_the_bundle_through_the_card(browser, rich):
    """The way HACS delivers it: one JavaScript file, the page card, the third button."""
    p = _Page(browser, "L5_battery", "en", extra=rich)
    shutil.copy(os.path.join(ROOT, "heatmind-dashboard.js"), os.path.join(p.root, "heatmind-dashboard.js"))
    host = os.path.join(p.root, "host.html")
    with open(host) as fh:
        h = fh.read()
    h = re.sub(r"<iframe.*?</iframe>", "", h)
    h = h.replace("</body>", """<script src="heatmind-dashboard.js"></script><script>
      const c = document.createElement("heatmind-page"); c.setConfig({ page: "mpc" }); c.hass = document.querySelector("home-assistant").hass; document.body.append(c);</script></body>""")
    with open(host, "w") as fh:
        fh.write(h)
    # only the data may come from /local/house: the scripts must be in the bundle
    for f in os.listdir(os.path.join(p.root, "local", "house")):
        if f.startswith("diorama"):
            os.remove(os.path.join(p.root, "local", "house", f))
    try:
        p.pg.goto(p.url + "/host.html")
        p.pg.get_by_role("button", name="Diorama", exact=True).click()
        assert p.pg.get_by_role("button", name="Diorama", exact=True).get_attribute("aria-pressed") == "true"
        p.pg.wait_for_function("() => { const w = document.querySelector('heatmind-page iframe').contentWindow; return w.HM_DIO && w.HM_DIO.app; }", timeout=60000)
        p.frame = p.pg.query_selector("heatmind-page iframe").content_frame()
        p.frame.wait_for_selector("#hm-help, #hulpknop", state="attached")           # the card brings the guided tour along
        p.ready()
        _check(p.frame.evaluate(WALK), [x for x in p.problems if "diorama" in x.lower() or "JS error" in x], "en")
    finally:
        p.close()


@pytest.mark.parametrize("part,value,draws", [("future", None, True), ("network", None, True), ("outlook", None, True),
                                             ("energy", None, True), ("zones", [None], False)])
def test_missing_parts_of_the_plan(browser, part, value, draws):
    """A missing part is left out; a plan the page can't read gives a sentence, not an empty page."""
    p = _Page(browser, "L4", "nl")
    path = os.path.join(p.root, "local", "house", "mpc.json")
    with open(path) as fh:
        m = json.load(fh)
    m[part] = value
    with open(path, "w") as fh:
        json.dump(m, fh)
    try:
        if draws:
            _check(p.open().frame.evaluate(WALK), p.problems, "nl")
        else:
            p.pg.goto(p.url + "/host.html")
            frame = next(f for f in p.pg.frames if "diorama" in f.url)
            frame.get_by_text("Diorama kan dit plan niet tekenen").wait_for(timeout=30000)
    finally:
        p.close()


def test_a_room_without_a_sensor_has_no_temperature(browser, rich, tmp_path):
    """No reading anywhere: the room is drawn, without a number, a colour or a heat flow made up for it."""
    shutil.copytree(rich, tmp_path, dirs_exist_ok=True)
    with open(tmp_path / "mpc.json") as a, open(tmp_path / "live.json") as b:
        m, live = json.load(a), json.load(b)
    room = m["uncontrolled"][0]
    for k, v in room.items():
        if isinstance(v, list):
            room[k] = [None] * len(v)
    for n in m["network"]["nodes"]:
        if n.get("zid") == room["id"]:
            n["T"] = None
    for e in m["network"]["edges"]:
        e["flow"] = None
    for part in (m, live):
        part["now_values"].get("zones", {}).pop(room["id"], None)
    (tmp_path / "mpc.json").write_text(json.dumps(m))
    (tmp_path / "live.json").write_text(json.dumps(live))
    p = _Page(browser, "L5_battery", "nl", extra=str(tmp_path)).open()
    try:
        _check(p.frame.evaluate(WALK), p.problems, "nl")
        got = p.frame.evaluate("""name => { const a = HM_DIO.app, g = a.g, r = g.rooms.findIndex(q => q.name === name);
          a.go('huis'); a.tick(60, .05);
          const l = [...document.querySelectorAll('*')].filter(e => !e.children.length && e.parentElement && e.parentElement.textContent.startsWith(name)).map(e => e.parentElement.textContent);
          return { l: [...new Set(l)], known: Array.from(g.m.kT[r]).some(Boolean) }; }""", room["name"])
        assert not got["known"]
        assert any(t.startswith(room["name"] + "–") for t in got["l"]), got
        assert not any("20,0" in t for t in got["l"]), got
    finally:
        p.close()


def test_a_slow_computer_gets_a_lighter_picture(browser, rich):
    """One late frame is a hiccup; four in a row means there is no graphics card, and then full quality would stop the browser."""
    p = _Page(browser, "L4", "en", rich, size=(700, 500)).open()
    try:
        res = p.frame.evaluate("""() => { const s = HM_DIO.app.stage, at = () => [s.q, s.key.castShadow, s.comp.renderTarget1.samples, s.r.getPixelRatio()], out = [at()];
          s.watch(2000); for (let i = 0; i < 30; i++) s.watch(16); out.push(at());
          for (let i = 0; i < 3; i++) s.watch(900); s.watch(16); out.push(at());
          for (let i = 0; i < 4; i++) s.watch(900); out.push(at()); s.draw(); return out; }""")
        assert res[0] == res[1] == res[2] and res[0][0] < 2 and res[0][1] is True
        assert res[3] == [4, False, 0, .6]
        assert not p.problems, p.problems[:3]
    finally:
        p.close()


def test_no_drawing_behind_another_tab(browser, rich):
    """HeatMind Lab hides a page with visibility: hidden; the browser goes on asking for frames then."""
    p = _Page(browser, "L4", "en", rich, size=(500, 400))
    try:
        p.pg.goto(p.url + "/host.html")
        p.frame = next(f for f in p.pg.frames if "diorama" in f.url)
        p.frame.wait_for_function("() => window.HM_DIO && HM_DIO.app", timeout=60000)
        count = "() => { const s = HM_DIO.app.stage; if (!s.n) { s.n = 1; const d = s.draw.bind(s); s.draw = () => { s.n++; d(); }; } return s.n; }"
        p.frame.evaluate(count)
        p.frame.wait_for_function("() => HM_DIO.app.stage.n > 2", timeout=30000)
        p.pg.evaluate("() => { document.querySelector('iframe').style.visibility = 'hidden'; }")
        p.pg.wait_for_timeout(1500)
        before = p.frame.evaluate(count)
        p.pg.wait_for_timeout(1500)
        assert p.frame.evaluate(count) == before
        p.pg.evaluate("() => { document.querySelector('iframe').style.visibility = ''; }")
        p.frame.wait_for_function(f"() => HM_DIO.app.stage.n > {before}", timeout=30000)
    finally:
        p.close()


def test_a_page_around_it_can_use_it_as_a_board(browser):
    """window.HM_BOARD of the page around it: which views, which title, and a panel of its own that stays."""
    p = _Page(browser, PROFILES[0], "en")
    p.pg.add_init_script("""if (window === top) window.HM_BOARD = { title: 'Warm at seven', views: ['plat'], filled: 0, text: id => id === 'huis' ? 'Measured now.' : '', time(box) { box.textContent = 'Friday'; },
      panel(box) { this.filled++; const b = document.createElement('button'); b.id = 'start'; b.textContent = 'Go'; box.append(b); } };""")
    p.open()
    try:
        assert p.frame.evaluate("HM_DIO.app.VIEWS.map(v => v.id)") == ["huis", "plat"]
        p.frame.evaluate("async () => { HM_DIO.app.go('plat'); HM_DIO.app.go('huis'); await HM_DIO.app.poll(); }")
        p.pg.wait_for_timeout(2500)                                       # the panel looks for changes every two seconds
        assert p.frame.evaluate("[document.querySelector('h1').textContent, document.getElementById('paneel').innerText.trim()]") == ["Warm at seven", "Go"]
        assert p.frame.evaluate("[document.getElementById('uitleg').textContent, document.getElementById('bordtijd').innerText, document.getElementById('tijdbalk').offsetHeight]") == ["Measured now.", "Friday", 0]
        assert p.pg.evaluate("HM_BOARD.filled") == 1 and not p.problems, p.problems
    finally:
        p.close()


def test_a_window_of_its_own(browser, rich):
    """"window" in mpc.json: 72 hours that stay where they are, with now moving through them; at the end all of it is measured."""
    p = _Page(browser, "L5_battery", "en", extra=rich)
    path = os.path.join(p.root, "local", "house", "mpc.json")
    with open(path) as fh:
        m = json.load(fh)
    m["window"] = {"t0": m["t_now"] // 3600 * 3600 - 5 * 3600, "hours": 72, "measured": False}
    with open(path, "w") as fh:
        json.dump(m, fh)
    p.open()
    see = "() => { const g = HM_DIO.app.g; return [HM_DIO.H, HM_DIO.NOW, g.T0, g.m.T[0].length, g.K.price.reduce((a, b) => a + b), HM_DIO.shade(3, .5), HM_DIO.shade(9, .5)]; }"
    try:
        hours, now, t0, n, first, lived, ahead = p.frame.evaluate(see)
        assert [hours, now, t0, n, lived, ahead] == [72, 5, m["window"]["t0"], 73, 1, .5]
        _check(p.frame.evaluate(WALK), p.problems, "en")
        m |= {"generated": "over", "t_now": m["t_now"] + 40 * 3600, "window": {**m["window"], "measured": True}, "future": {}, "n_future": 0}
        p.frame.evaluate("m => HM_DIO.app.take(m, {})", m)
        assert p.frame.evaluate(see)[:4] == [72, 45, t0, 73] and p.frame.evaluate("HM_DIO.shade(60, .5)") == 1
        edges = p.frame.evaluate("() => { const { V, g } = HM_DIO.app, v = V.ALL.find(v => v.id === 'leren'); return Object.fromEntries(v.labels(g).map(l => [l.id, l.a])); }")
        assert edges["l2"].endswith(":00") and edges["l3"].endswith(":00") and "ago" not in edges["l2"] and edges["l3"] != "now"
        _check(p.frame.evaluate(WALK), p.problems, "en")
    finally:
        p.close()
