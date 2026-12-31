"""Every tab of the full pages (www/house/mpc.html, house_overview.html) in a real browser, for each
house profile HeatMind's fixture harness exports (tests/fixtures/pages/<profile>/: mpc.json,
live.json, house_gen, the Home Assistant states), in Dutch and in English.

Fails on what a user would see as a broken page: a JavaScript error, a console error, a file that
does not load, and NaN / undefined / [object Object] / Infinity in the visible text.

Refresh the fixtures from a HeatMind checkout:
    python3 tests/harness/export_pages.py <this repo>/tests/fixtures/pages

Run: python3 -m pytest tests/test_pages.py   (needs playwright with chromium; skipped without it)
"""
import functools
import http.server
import json
import os
import re
import shutil
import tempfile
import threading

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FIX = os.path.join(HERE, "fixtures", "pages")
PROFILES = sorted(d for d in os.listdir(FIX) if os.path.isdir(os.path.join(FIX, d))) if os.path.isdir(FIX) else []
TABS = 8
BAD_TEXT = re.compile(r"\bNaN\b|\bundefined\b|\[object Object\]|\bInfinity\b")
# requests a page may make that a fixture can't answer (the page tries several locations first)
OPTIONAL = ("/hacsfiles/", "favicon", "/api/")

playwright = pytest.importorskip("playwright.sync_api")

HOST = """<!doctype html><html><body style="margin:0;background:#1c2229">
<home-assistant></home-assistant>
<iframe id="f" src="/local/house/PAGE" style="width:1280px;height:2400px;border:0"></iframe>
<script>
const st = STATES;
for (const [k, v] of Object.entries(st)) { v.entity_id = k; v.last_updated = v.last_changed = new Date().toISOString(); }
window.calls = [];
document.querySelector("home-assistant").hass = { states: st, language: "LANG", locale: { language: "LANG", time_format: "language" },
  themes: { darkMode: true }, callService: (d, s, x) => { window.calls.push([d, s, x]); return Promise.resolve(); } };
</script></body></html>"""


def _site(profile, page, lang):
    root = tempfile.mkdtemp(prefix="hm_page_")
    house = os.path.join(root, "local", "house")
    shutil.copytree(os.path.join(ROOT, "www", "house"), house)
    src = os.path.join(FIX, profile)
    for f in os.listdir(src):
        if f != "states.json":
            shutil.copy(os.path.join(src, f), os.path.join(house, f))
    with open(os.path.join(src, "states.json")) as fh:
        states = fh.read()
    with open(os.path.join(root, "host.html"), "w") as fh:
        fh.write(HOST.replace("STATES", states).replace("PAGE", page).replace("LANG", lang))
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


def _open(browser, profile, page, lang):
    root = _site(profile, page, lang)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    ctx = browser.new_context(viewport={"width": 1280, "height": 1000}, timezone_id="Europe/Amsterdam")
    pg = ctx.new_page()
    problems = []
    pg.on("pageerror", lambda e: problems.append(f"JS error: {e}"))
    pg.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
    pg.on("response", lambda r: problems.append(f"HTTP {r.status} {r.url}")
          if r.status >= 400 and not any(o in r.url for o in OPTIONAL) else None)
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/host.html")
    pg.wait_for_timeout(2500)
    frame = next(f for f in pg.frames if page in f.url)
    return ctx, srv, root, frame, problems


def _visible_text(frame):
    return frame.evaluate("() => document.body.innerText")


@pytest.mark.parametrize("lang", ["nl", "en"])
@pytest.mark.parametrize("profile", PROFILES)
def test_every_tab_of_the_mpc_page(browser, profile, lang):
    ctx, srv, root, frame, problems = _open(browser, profile, "mpc.html", lang)
    try:
        frame.wait_for_selector("#views button.tab", timeout=10000)
        n = frame.locator("#views button.tab").count()
        with open(os.path.join(FIX, profile, "mpc.json")) as fh:
            m = json.load(fh)
        want = TABS + (1 if (m.get("battery") or (m.get("outlook") or {}).get("battery")) else 0)   # + Electric goals
        assert n == want, f"{n} tabs"
        for i in range(n):
            tab = frame.locator("#views button.tab").nth(i)
            name = tab.inner_text()
            tab.click()
            frame.wait_for_timeout(700)
            for m in BAD_TEXT.finditer(_visible_text(frame)):
                txt = _visible_text(frame)
                problems.append(f"tab {name}: '{m.group(0)}' in “…{txt[max(0, m.start() - 60):m.end() + 40]}…”")
                break
        assert not problems, f"{profile}/{lang}:\n" + "\n".join(dict.fromkeys(problems))
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("page", ["house_overview.html", "house_gen.html"])
@pytest.mark.parametrize("profile", PROFILES)
def test_house_pages(browser, profile, page):
    """The house overview page, and the house picture the integration generates (house_gen.html)."""
    ctx, srv, root, frame, problems = _open(browser, profile, page, "en")
    try:
        txt = _visible_text(frame)
        m = BAD_TEXT.search(txt)
        if m:
            problems.append(f"'{m.group(0)}' in “…{txt[max(0, m.start() - 60):m.end() + 40]}…”")
        assert not problems, f"{profile}:\n" + "\n".join(dict.fromkeys(problems))
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("width", [1280, 390])
def test_the_heat_balance_of_the_house_page_is_live(browser, width):
    """The Sankey of the house page follows the heat balance on HeatMind's status sensor, every minute. What comes back
    within a day is thermal mass; an older engine, which does not split it, still shows everything as thermal mass."""
    ctx, srv, root, frame, problems = _open(browser, PROFILES[-1], "house_gen.html", "en")
    try:
        frame.page.set_viewport_size({"width": width, "height": 900})
        rows = """hf => { parent.document.querySelector("home-assistant").hass.states["sensor.mpc_heating_status"] =
              { state: "active", last_updated: "2026-01-10T12:34:00", attributes: { live: { hf } } };
            sankeyLive(); tekenSankey(); const t = [...document.querySelectorAll("#sankeysvg text")].map(e => e.textContent), at = n => { const i = t.findIndex(x => x === n); return i < 0 ? null : t[i + 1]; };
            return { head: t.find(x => x.startsWith("Heat balance")), mass: at("Thermal mass (stored)"), back: at("Thermal mass (discharge)"), out: at("Appliances outside the rooms"), odd: at("Unexplained"), wall: at("Facade (walls, windows, infiltration)") }; }"""
        hf = {"gain_heating": 1500, "gain_water": 300, "gain_electric": 800, "gain_people": 140, "walls": 1100, "vent": 200, "roof": 300, "storage": 840}
        got = frame.evaluate(rows, {**hf, "stored": 600, "outside": 160, "unexplained": 80})
        assert (got["mass"], got["out"], got["odd"], got["wall"]) == ("600 W", "160 W", "80 W", "1100 W"), got
        assert "12:34" in got["head"] and "600 W" in got["head"]
        got = frame.evaluate(rows, {**hf, "storage": -500, "stored": -450, "outside": 0, "unexplained": -50})
        assert (got["mass"], got["back"], got["odd"]) == (None, "450 W", "50 W"), got
        got = frame.evaluate(rows, hf)
        assert (got["mass"], got["out"], got["odd"]) == ("840 W", None, None), got
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


def test_goals_page_sends_calls_home_assistant_accepts(browser):
    """Changing a time on the Goals page must call time.set_value with {time: ...} (HA's schema);
    it used to send {value: ...}, which HA rejects."""
    prof = "L4plus_showers" if "L4plus_showers" in PROFILES else PROFILES[-1]
    ctx, srv, root, frame, problems = _open(browser, prof, "mpc.html", "nl")
    try:
        frame.wait_for_selector("#views button.tab")
        frame.locator("#views button.tab").nth(3).click()
        frame.wait_for_timeout(700)
        sel = frame.locator(".tpick select").first
        sel.select_option("22")
        frame.wait_for_timeout(300)
        calls = frame.page.evaluate("() => window.calls")
        tcalls = [c for c in calls if c[0] == "time"]
        assert tcalls and "time" in tcalls[-1][2] and "value" not in tcalls[-1][2], calls
        assert tcalls[-1][2]["time"].startswith("22:"), tcalls
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_anticipation_slider(browser, lang):
    """How many hours before it comes HeatMind reacts: a slider that sets the number, and what is coming. The page
    of an older HeatMind, without the number, has no slider."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    try:
        frame.wait_for_selector("#views button.tab")
        frame.locator("#views button.tab").nth(3).click()
        frame.wait_for_timeout(500)
        assert not frame.locator("#aheadbox").count()
        frame.evaluate("""() => {
          parent.document.querySelector("home-assistant").hass.states["number.mpc_heating_anticipation_hours"] =
            { state: "24", attributes: { min: 0, max: 120, step: 6, unit_of_measurement: "h" } };
          D.snap = { strength: .8, min_p10: -4.2, at_h: 74, drop_k: 7.2, now: 3, reacts: false };
          D.outlook = { ...D.outlook, ahead_h: 24, battery: { ...D.outlook.battery, cold: { from_t: Date.now() / 1000 + 40 * 3600, to_t: 0, kwh: 11.6 } } };
          renderGoals();
        }""")
        frame.wait_for_timeout(300)
        box = frame.locator("#aheadbox")
        text = box.inner_text()
        for w in {"nl": ("Hoe ver vooruit", "24 uur", "Er komt kou aan: het kan -4,2 °C worden rond", "houdt daarvoor 12 kWh extra vast vanaf"),
                  "en": ("How far ahead", "24 h", "Cold is coming: it can be -4.2 °C around", "keeps 12 kWh extra for it from")}[lang]:
            assert w in text.replace("−", "-"), (w, text)
        assert not BAD_TEXT.search(text), text
        slider = box.locator("input[type=range]")
        assert (slider.get_attribute("min"), slider.get_attribute("max"), slider.get_attribute("step")) == ("0", "120", "6")
        slider.focus()
        slider.press("ArrowLeft")
        frame.wait_for_timeout(200)
        call = frame.page.evaluate("() => window.calls").pop()
        assert call == ["number", "set_value", {"entity_id": "number.mpc_heating_anticipation_hours", "value": 18}], call
        # the 7-day page says the same: it is coming, and when HeatMind starts to react
        note = frame.evaluate("""() => coldLater(D.snap)""")
        assert "HeatMind reageert vanaf 24 uur van tevoren" in note, note
        frame.locator("#views button.tab").nth(2).click()
        frame.wait_for_timeout(500)
        note = frame.locator("#snapnote").inner_text()
        assert {"nl": "vanaf 24 uur van tevoren", "en": "reacts from 24 hours before it"}[lang] in note, note
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_heating_mode_is_heatminds_own_choice(browser, lang):
    """It asked for a helper to make yourself. With both, they follow each other; and "cooling" means there is cooling."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    own, helper = "select.mpc_heating_cv_modus", "input_select.mpc_cv_modus"

    def card(states, cooling):
        """The card with these choices and this cooling: its text, and the choice that is marked."""
        frame.evaluate("""([states, cooling]) => {
          const all = parent.document.querySelector("home-assistant").hass.states;
          for (const e of CV_MODE) delete all[e];
          delete all["sensor.mpc_cooling"];
          for (const [e, state] of Object.entries(states)) all[e] = { state, attributes: { options: ["Auto", "Verwarmen", "Koelen", "Uit"] } };
          all["sensor.mpc_heating_plan"] = { state: "ok", attributes: { extras: { cooling } } };
          renderGoals();
        }""", [states, cooling])
        frame.wait_for_timeout(300)
        box = frame.locator("#goalset > div", has=frame.locator("h3", has_text={"nl": "Zomer & koelen", "en": "Summer & cooling"}[lang]))
        return box, box.inner_text()
    summer = {"active": True, "hvac": "off", "running": False, "reason": "geen koelvraag", "summer": True, "trm": 20.1, "dp": 17.0, "cv_mode": "Auto", "valves": {}}
    try:
        frame.wait_for_selector("#views button.tab")
        frame.locator("#views button.tab").nth(3).click()
        frame.wait_for_timeout(500)
        box, text = card({own: "Auto"}, summer)
        for w in {"nl": ("geen koelvraag · seizoen zomer", "aanvoerdoel", "nooit; een helper"), "en": ("no cooling demand · summer season", "supply target", "never; a helper")}[lang]:
            assert w in text, (w, text)
        assert "input_" not in text and "helper select" not in text, text
        box.get_by_role("button", name={"nl": "Koelen", "en": "Cool"}[lang]).first.click()
        frame.wait_for_timeout(200)
        assert frame.page.evaluate("() => window.calls") == [["select", "select_option", {"entity_id": own, "option": "Koelen"}]]
        box, text = card({own: "Auto", helper: "Uit"}, {**summer, "running": True, "hvac": "cool"})
        assert text.split("\n\n")[1].startswith({"nl": "koelt", "en": "cooling"}[lang]), text
        assert frame.evaluate("() => cvMode()") == "Uit"
        frame.page.evaluate("() => { window.calls.length = 0; }")
        frame.evaluate("() => setCvMode('Auto')")
        assert {c[2]["entity_id"]: c[2]["option"] for c in frame.page.evaluate("() => window.calls")} == {own: "Auto", helper: "Auto"}
        box, text = card({own: "Auto"}, {**summer, "active": False, "hvac": "heat", "reason": None, "summer": False})
        assert text.split("\n\n")[1].startswith({"nl": "verwarmt", "en": "heating"}[lang]), text
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_scan_house_shows_what_it_found(browser, lang):
    """The button calls the action with an answer: what Home Assistant has and HeatMind does not. It used to send a
    command that HeatMind does not know, and nothing happened."""
    ctx, srv, root, frame, problems = _open(browser, PROFILES[-1], "mpc.html", lang)
    try:
        frame.wait_for_selector("#views button.tab")
        next(t for t in frame.locator("#views button.tab").all() if t.inner_text() in ("Leren", "Learning")).click()
        frame.wait_for_timeout(500)
        frame.evaluate("""() => {
          const p = parent; p.ws = []; p.answer = [];
          p.document.querySelector("home-assistant").hass.callWS = m => { p.ws.push(m); const a = p.answer.shift(); return a.error ? Promise.reject(a.error) : Promise.resolve(a); };
        }""")
        def scan(answer):
            frame.evaluate("a => { parent.answer.push(a); document.querySelector('#cmdScan').click(); }", answer)
            frame.wait_for_function("() => !document.querySelector('#cmdScan').dataset.busy")
            frame.wait_for_timeout(250)
            return frame.locator("#ctlStatus").text_content()
        rooms = {"response": {"entry": {"new_rooms": [{"name": "Attic <b>"}, {"name": "Hobby"}], "skipped": [], "notes": []}}}
        said = scan(rooms)
        assert "Attic <b>, Hobby" in said and {"nl": "Configureren → Kamers", "en": "Configure → Rooms"}[lang] in said, said
        assert frame.page.evaluate("() => window.ws")[0] == {"type": "call_service", "domain": "mpc_heating", "service": "discover_house",
                                                             "service_data": {}, "return_response": True}
        assert {"nl": "alle ruimtes", "en": "every area"}[lang] in scan({"response": {"entry": {"new_rooms": []}}})
        assert scan({}) == {"nl": "Huisscan klaar.", "en": "House scan done."}[lang]
        assert scan({"error": {"code": "x", "message": "no registry"}}) == {"nl": "Huisscan mislukt: no registry", "en": "House scan failed: no registry"}[lang]
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_page_as_a_real_house_fills_it(browser, lang):
    """Seen with the data of a real house: "neighbours 0" for rooms the model does link, seven rows for the seven days
    of one forecast, an incident below its own time, and a table wider than a phone."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    try:
        frame.wait_for_selector("#views button.tab")
        near = frame.evaluate("""() => {
          const u = { id: "attic", name: "Attic", neighbours: [] };
          D.uncontrolled = [...(D.uncontrolled || []), u];
          D.network = { nodes: [{ id: 0, zid: D.zones[0].id }, { id: 1, zid: "attic" }, { id: 2, zid: "mass0" }],
                        edges: [{ a: 1, b: "out" }, { a: 0, b: 1 }, { a: 1, b: 0 }, { a: 1, b: 2 }] };
          return [besides(u), [D.zones[0].name], besides({ id: "x", neighbours: ["Hall", "Hall"] }), besides({ id: "x" })];
        }""")
        assert near[0] == near[1] and near[2] == ["Hall"] and near[3] == [], near
        frame.evaluate("""() => {
          const day = i => ({ role: "PV-verwachting", entity: "sensor.day_" + i, status: i === 3 ? "unavailable" : "ok", level: null });
          D.level = { ...D.level, entities: [1, 2, 3, 4].map(day) };
          D.incidents = { open: [], recent: [{ kind: "comfort_hold", start: 1.8e9, end: 1.8e9 + 900, text: "a long reason ".repeat(12) }] };
          renderIncidents();
        }""")
        next(t for t in frame.locator("#views button.tab").all() if t.inner_text() in ("Gezondheid", "Health")).click()
        frame.wait_for_timeout(500)
        rows = [r for r in frame.locator("tr.entrow").all() if r.inner_text().startswith(("PV-verwachting", "PV forecast"))]
        assert len(rows) == 1 and "×4" in rows[0].inner_text() and "unavailable" in rows[0].inner_text(), [r.inner_text() for r in rows]
        frame.evaluate("() => renderIncidents()")
        at, said = (frame.locator(f"#incidentList li:first-child > {q}").bounding_box() for q in ("time", "span"))
        assert abs(at["y"] - said["y"]) < 6 and said["x"] > at["x"] + 40, (at, said)
        # as wide as a phone: nothing sticks out of any tab
        frame.page.evaluate("() => { const f = document.querySelector('iframe'); f.style.width = '390px'; }")
        frame.wait_for_timeout(500)
        for tab in frame.locator("#views button.tab").all():
            tab.click()
            frame.wait_for_timeout(400)
            wide = frame.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert wide[0] <= wide[1] + 1, (tab.inner_text(), wide)
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


def _electric(browser, lang):
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    frame.wait_for_selector("#views button.tab")
    tabs = frame.locator("#views button.tab")
    names = [tabs.nth(i).inner_text() for i in range(tabs.count())]
    i = next(k for k, n in enumerate(names) if n in ("Electric goals", "Doelen stroom"))
    tabs.nth(i).click()
    frame.wait_for_timeout(700)
    return ctx, srv, root, frame, problems


def test_electric_goals_tab_shows_plan_why_and_tradeoff(browser):
    """The all-electric fixture (HeatMind harness L5): the Electric goals tab shows the battery now,
    the reasons, the 7-day charts and the trade-off chart, in English and Dutch, without bad text.
    The slot planning is the one section for the next 24 h: power-axis blocks and the what/why table;
    the old separate why/flex blocks are gone and the flexible appliances are series in the
    energy-per-hour chart, next to the always-visible EV series."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, words in (("en", ["Battery control", "Battery use", "Decision this hour", "Trade-off"]),
                        ("nl", ["Batterijsturing", "Gebruik van de batterij", "Besluit dit uur", "Afweging"])):
        ctx, srv, root, frame, problems = _electric(browser, lang)
        try:
            txt = frame.locator("#electric").inner_text()
            for w in words:
                assert w in txt, (lang, w)
            assert frame.locator("#eleccharts section").count() >= 3
            # the slot planning section: 24 h power-axis blocks (current plan + previous plans
            # overlaid) and the what/why step table, with a legend that names every bar color
            assert frame.locator("#slotchart svg rect").count() >= 4
            assert "kW" in frame.locator("#slotchart").inner_text()
            assert frame.locator("#slotsec #slottab tr").count() >= 2
            legend = frame.locator("#slotsec h2").inner_text()
            assert ("laden (net)" if lang == "nl" else "charging (grid)") in legend, legend
            # the old why/flex blocks are gone, no dead references left
            assert frame.locator("#elecwhy").count() == 0
            assert frame.locator("#elecflex").count() == 0
            assert frame.locator("#flextab").count() == 0
            # flexible appliances and EV are series in the energy-per-hour chart
            etxt = frame.locator("#eleccharts section",
                                 has_text="Energie per uur" if lang == "nl" else "Energy per hour").inner_text()
            for w in ("washer", "dryer", "dishwasher", "auto" if lang == "nl" else "car"):
                assert w in etxt, (lang, w, etxt[:400])
            with open(os.path.join(FIX, "L5_battery", "mpc.json"), encoding="utf-8") as fh:
                choices = json.load(fh)["battery"]["tradeoff"]["points"]
            assert frame.locator(".topt").count() == len(choices) >= 15
            m = BAD_TEXT.search(txt)
            assert not m, txt[max(0, m.start() - 80):m.end() + 40]
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def test_electric_goals_controls_send_calls_home_assistant_accepts(browser):
    """The trading presets and a click on a trade-off point set the HeatMind numbers with
    number.set_value {entity_id, value}; the control switch uses switch.turn_on."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _electric(browser, "en")
    try:
        frame.locator("#elecset button.chip", has_text="Arbitrage").click()
        frame.wait_for_timeout(200)
        frame.locator(".topt").nth(0).click()
        frame.wait_for_timeout(200)
        calls = frame.page.evaluate("() => window.calls")
        nums = [c for c in calls if c[0] == "number" and c[1] == "set_value"]
        assert ["number", "set_value", {"entity_id": "number.mpc_heating_battery_trading", "value": 1}] in nums, calls
        ents = {c[2]["entity_id"] for c in nums}
        assert {"number.mpc_heating_battery_trading", "number.mpc_heating_battery_safety"} <= ents
        assert all(set(c[2]) == {"entity_id", "value"} for c in nums)
        frame.locator("#elecset .goalrow", has_text="Battery control").locator("button, input, .sw").first.click()
        frame.wait_for_timeout(200)
        calls = frame.page.evaluate("() => window.calls")
        assert any(c[0] == "switch" and c[2].get("entity_id") == "switch.mpc_heating_battery_control" for c in calls), calls
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


def test_overview_battery_card_and_energy_timeline(browser):
    """L5: the overview starts with the battery card (ring, decision, next changes, backup time) that
    opens Electric goals; the Electric tab has the one energy timeline."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", "en")
    try:
        frame.wait_for_selector("#overview .batcard", timeout=10000)
        txt = frame.locator("#overview .batcard").inner_text()
        for w in ("Home battery", "Backup now", "Today"):
            assert w in txt, (w, txt)
        # next changes as compact chips with the reason on hover, the numbers in a small table
        assert frame.locator("#overview .batcard .steps span").count() >= 1
        assert frame.locator("#overview .batcard .kvt").count() == 1
        assert frame.locator("#overview .batcard svg").count() >= 2       # ring + 24 h line
        # the overview is grouped: electric first (1.41.3), then thermal; electric starts with the battery
        groups = frame.locator("#overview .ovgrp")
        assert groups.count() == 2 and groups.nth(0).inner_text().lower() == "electric" \
            and groups.nth(1).inner_text().lower() == "thermal"
        assert frame.evaluate("() => { const g = [...document.querySelectorAll('#overview .ovgrp')][0];"
                              " return g.nextElementSibling.classList.contains('batcard'); }")
        frame.locator("#overview .batcard").click()
        frame.wait_for_timeout(600)
        assert frame.locator("#electric").is_visible()
        assert "Energy per hour: solar, use, battery and grid" in frame.locator("#eleccharts").inner_text()
        m = BAD_TEXT.search(txt)
        assert not m and not problems, (txt, problems)
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


BOUGHT = {"24": {"hours": 24, "price": .222, "uses": {
    "heat_pump": {"kwh": 16.9, "bought_kwh": 16.1, "solar_kwh": .8, "battery_kwh": 9, "paid": .2, "ratio": .901, "moment": 1.08},
    "car": {"kwh": 20, "bought_kwh": 20, "solar_kwh": 0, "battery_kwh": 0, "paid": .178, "ratio": .802, "moment": .802},
    "rest": {"kwh": 1.2, "bought_kwh": 0, "solar_kwh": 1.2, "battery_kwh": 0, "paid": None, "ratio": None, "moment": 1.2},
    "total": {"kwh": 38.1, "bought_kwh": 36.1, "solar_kwh": 2, "battery_kwh": 9, "paid": .188, "ratio": .847, "moment": .94}}}}
BOUGHT["48"] = {**BOUGHT["24"], "hours": 48, "price": .25}


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_what_each_use_paid_against_the_average(browser, lang):
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    try:
        frame.wait_for_selector("#overview .flowcard", timeout=10000)
        check = {"id": "price_timing", "status": "ok", "title": "Stroom ingekocht tegen 0.85× de gemiddelde prijs", "advice": "",
                 "detail": "afgelopen 24 u, gemiddelde prijs € 0.222/kWh: warmtepomp 0.90×, auto 0.80×; 48 u: 0.88×"}
        frame.evaluate("([b, c]) => { D.energy.bought = b; D.health = [...(D.health || []), c]; }", [BOUGHT, check])
        for view, box in (("electric", "#elecflow .bought"), ("health", "#checks .bought")):
            frame.evaluate("v => { ui.view = v; header(); render(); }", view)
            table = frame.locator(box)
            table.wait_for(timeout=5000)
            rows = [r.inner_text().replace(",", ".") for r in table.locator("tbody tr").all()]
            assert len(rows) == 4 and "0.90×" in rows[0] and "1.08×" in rows[0] and "–" in rows[2] and "0.85×" in rows[3], rows
            assert frame.evaluate("s => { const w = document.querySelector(s + ' .tblwrap'); return w.scrollWidth <= w.clientWidth + 1; }", box)
            assert ("household" if lang == "en" else "huishouden") in rows[2]
            table.locator("button.chip").nth(1).click()
            assert "250" in table.inner_text()
            table.locator("button.chip").nth(0).click()
        text = frame.locator("#checks li").last.inner_text()
        assert ("average price € 0.222/kWh: heat pump 0.90×, car 0.80×; 48 h: 0.88×" if lang == "en" else check["detail"]) in text, text
        assert not problems, problems
    finally:
        ctx.close(); srv.shutdown()


def test_energy_flows_sankey_and_battery_plan_vs_done(browser):
    """L5 (HeatMind 1.40): the overview has a 'Power now' card with a Sankey right after the battery
    card; the Electric tab has the Sankey with now / today and the 48 h battery plan against what it
    did."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", "en")
    try:
        frame.wait_for_selector("#overview .flowcard svg.sankey", timeout=10000)
        assert frame.evaluate("() => document.querySelector('#overview .batcard').nextElementSibling.classList.contains('flowcard')")
        assert "Power now" in frame.locator("#overview .flowcard").inner_text()
        frame.locator("#overview .flowcard").click()
        frame.wait_for_timeout(600)
        fl = frame.locator("#elecflow")
        assert fl.is_visible() and fl.locator("svg.sankey").count() == 1
        txt = fl.inner_text()
        for w in ("Where the power goes", "grid", "heat pump", "Last 48 hours: power and battery", "battery planned",
                  "charge (right axis)"):
            assert w in txt, (w, txt)
        # one combined chart with a shared time axis; hovering shows every value at that moment
        svg = fl.locator(".combo svg")
        assert svg.count() == 1
        box = svg.bounding_box()
        svg.hover(position={"x": box["width"] * 0.6, "y": box["height"] * 0.5})
        frame.wait_for_timeout(150)
        tip = fl.locator(".combo .ctip")
        assert tip.is_visible() and "battery planned" not in tip.inner_text() and "planned" in tip.inner_text(), tip.inner_text()
        fl.locator("button.chip").nth(1).click()          # today, in kWh
        frame.wait_for_timeout(200)
        assert "kWh" in fl.locator("svg.sankey").inner_html()
        m = BAD_TEXT.search(txt)
        assert not m and not problems, (txt, problems)
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


def test_haeo_hafo_comparison_and_level_five_ladder(browser):
    """L5 has HAEO and HAFO next to HeatMind: the Electric tab shows the comparison (en/nl) with
    the purple overlay series; the health ladder goes to level 5 and marks it."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, title, row in (("en", "Next to HAEO and HAFO", "HAFO: use next 24 h"),
                             ("nl", "Naast HAEO en HAFO", "HAFO: verbruik komende 24 u")):
        ctx, srv, root, frame, problems = _electric(browser, lang)
        try:
            txt = frame.locator("#eleccharts").inner_text()
            assert title in txt and row in txt and "HAEO" in txt, txt[-800:]
            tabs = frame.locator("#views button.tab")
            for i in range(tabs.count()):
                if tabs.nth(i).inner_text() in ("Health", "Gezondheid"):
                    tabs.nth(i).click()
            frame.wait_for_timeout(400)
            lad = frame.locator("#ladder .step")
            assert lad.count() == 6
            assert "5" in lad.nth(5).inner_text()
            m = BAD_TEXT.search(txt)
            assert not m and not problems, (txt, problems)
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def test_incident_banner_and_timeline(browser):
    """HeatMind harness L5_island: the grid-status entity says 'no grid' while the meter imports 600 W
    (Cende 2026-12-12). The banner above the tabs names it, the health tab lists it, in both languages."""
    if "L5_island" not in PROFILES:
        pytest.skip("no L5_island fixture")
    for lang, words in (("en", ["Grid status doubtful", "600 W", "since"]),
                        ("nl", ["Stroomstoring twijfelachtig", "600 W", "sinds"])):
        ctx, srv, root, frame, problems = _open(browser, "L5_island", "mpc.html", lang)
        try:
            frame.wait_for_selector("#incidents .incident")
            txt = frame.locator("#incidents").inner_text()
            for w in words:
                assert w in txt, (lang, w, txt)
            assert "binary_sensor" not in txt
            lst = frame.locator("#incidentList").inner_text()
            assert words[0] in lst and ("still open" in lst if lang == "en" else "loopt nog" in lst)
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", "en")
    try:
        frame.wait_for_selector("#views button.tab")
        assert frame.locator("#incidents .incident").count() == 0
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


DUTCH_WORDS = re.compile(r"\b(de|het|een|niet|geen|voor|wordt|worden|naar|bij|zonder|alleen|ruimte|kamer|kamers|"
                         r"verwarming|warmtepomp|stroom|leeg|tussen|boven|onder|uur|dagen|zolder|verdieping|buren|"
                         r"sensoren|thermostaat|gemeten|verwacht|vandaag|morgen|nog|wel|ook|als|maar|dan|nu|zijn|"
                         r"heeft|kan|moet|graden|batterij|zon|kosten|meer|minder)\b", re.I)


def _room_names(profile):
    import json
    d = json.load(open(os.path.join(FIX, profile, "mpc.json")))
    names = {z.get("name") for z in d.get("zones") or []} | {r.get("name") for r in d.get("layout") or []}
    for z in (d.get("network") or {}).get("nodes") or []:
        names.add(z.get("name") if isinstance(z, dict) else None)
    return {n for n in names if n}


@pytest.mark.parametrize("profile", [p for p in ("L5_battery", "L2", "L4plus_showers", "L2_gas", "L5_district") if p in PROFILES])
def test_no_untranslated_dutch_in_the_english_pages(browser, profile):
    """Every tab of both pages in English: no line with Dutch words left (room names are user data;
    the test house uses Dutch ones)."""
    rooms = _room_names(profile) | {"Badkamer", "Slaapkamer", "Zolder", "Woonkamer", "Keuken", "zolder"}
    bad = {}
    for page in ("mpc.html", "house_overview.html"):
        ctx, srv, root, frame, problems = _open(browser, profile, page, "en")
        try:
            frame.wait_for_timeout(1200)
            tabs = frame.locator("#views button.tab")
            n = tabs.count() if page == "mpc.html" else 1
            for i in range(n):
                if page == "mpc.html":
                    tabs.nth(i).click()
                    frame.wait_for_timeout(500)
                for line in frame.locator("body").inner_text().split("\n"):
                    line = line.strip()
                    rest = line
                    for r in sorted(rooms, key=len, reverse=True):
                        rest = rest.replace(r, "")
                    if rest and DUTCH_WORDS.search(rest):
                        bad.setdefault(line[:140], f"{page}#{i}")
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)
    assert not bad, bad


def test_ev_charging_section(browser):
    """HeatMind harness L5: a wallbox and a car HeatMind charges itself. The Electric goals tab shows
    the EV section with control, mode, ready-by days, the status and the 36 h plan, in both languages;
    the controls send calls Home Assistant accepts."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, words in (("en", ["EV charging", "Charging control", "Cheapest", "Ready on", "Mon", "Charging plan next 36 hours",
                                "Charging speed", "62 % → 90 %"]),
                        ("nl", ["Auto laden", "Laadsturing", "Goedkoopst", "Klaar op", "ma", "Laadplan komende 36 uur",
                                "Laadsnelheid", "62 % → 90 %"])):
        ctx, srv, root, frame, problems = _electric(browser, lang)
        try:
            txt = frame.locator("#evcharge").inner_text()
            for w in words:
                assert w in txt, (lang, w, txt[:400])
            assert frame.locator("#evcharge svg.evplan").count() == 1
            m = BAD_TEXT.search(txt)
            assert not m, txt[max(0, m.start() - 80):m.end() + 40]
            if lang == "en":
                frame.locator("#evcharge button.chip", has_text="Solar first").click()
                frame.locator("#evcharge button.chip", has_text="Sat").click()
                frame.wait_for_timeout(300)
                calls = frame.page.evaluate("() => window.calls")
                assert ["select", "select_option", {"entity_id": "select.mpc_heating_ev_mode", "option": "solar"}] in calls, calls
                assert ["switch", "turn_on", {"entity_id": "switch.mpc_heating_ev_day_sat"}] in calls, calls
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def test_battery_stage3_rows(browser):
    """L5: main fuse and the export cap at negative prices on the Electric goals tab, both languages."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, words in (("en", ["Main fuse", "15.8 kW", "Cap the export at negative prices", "Not capped now"]),
                        ("nl", ["Hoofdzekering", "15,8 kW", "Teruglevering begrenzen bij negatieve prijs", "Nu niet begrensd"])):
        ctx, srv, root, frame, problems = _electric(browser, lang)
        try:
            txt = frame.locator("#electric").inner_text()
            for w in words:
                assert w in txt, (lang, w)
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def _tab(browser, profile, lang, names):
    ctx, srv, root, frame, problems = _open(browser, profile, "mpc.html", lang)
    frame.wait_for_selector("#views button.tab")
    tabs = frame.locator("#views button.tab")
    labels = [tabs.nth(i).inner_text() for i in range(tabs.count())]
    i = next(k for k, n in enumerate(labels) if n in names)
    tabs.nth(i).click()
    frame.wait_for_timeout(700)
    return ctx, srv, root, frame, problems


def test_heating_goals_supply_felt_and_comfort_cost(browser):
    """L5 (felt weight 0.5, a learned room need): the heating goals tab shows the lowest supply with
    its leading room, the felt-comfort slider and table, and the comfort-versus-cost table."""
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, names, words in (("en", ("Thermal goals",), ["Lowest supply temperature", "Leading room", "Felt temperature",
                                                        "feels vs. air", "What comfort costs", "evenings only",
                                                        "Usual control (to compare)", "This month: 2.0 of 6 days · planned: 14 Jan, 15 Jan"]),
                               ("nl", ("Doelen warmte",), ["Laagste aanvoertemperatuur", "Leidende kamer", "Gevoelstemperatuur",
                                                          "voelt t.o.v. lucht", "Wat comfort kost", "alleen 's avonds",
                                                          "Gewone regeling (om te vergelijken)", "Deze maand: 2,0 van 6 dagen · gepland: 14 jan, 15 jan"])):
        ctx, srv, root, frame, problems = _tab(browser, "L5_battery", lang, names)
        try:
            txt = frame.locator("#heatextra").inner_text()
            for w in words:
                assert w in txt, (lang, w, txt[:500])
            m = BAD_TEXT.search(txt)
            assert not m, txt[max(0, m.start() - 80):m.end() + 40]
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def test_overview_quick_settings_and_savings(browser):
    if "L5_battery" not in PROFILES:
        pytest.skip("no L5 fixture")
    for lang, words in (("en", ["Quick settings", "Comfort ↔ cost", "Trading level", "Car charge target", "Savings", "heating", "7 days", "4 weeks", "3 months", "total"]),
                        ("nl", ["Snel instellen", "Comfort ↔ kosten", "Mate van handel", "Laaddoel auto", "Besparing", "verwarming", "7 dagen", "4 weken", "3 maanden", "totaal"])):
        ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
        try:
            frame.wait_for_selector("#quick .hbox")
            txt = frame.locator("#quick").inner_text()
            for w in words:
                assert w in txt, (lang, w, txt[:500])
            assert frame.locator("#quick .schart svg").count() == 3
            tot = "totaal" if lang == "nl" else "total"
            for i in range(3):   # chart + table share one SVG: the total row lives in it
                assert tot in (frame.locator("#quick .schart svg").nth(i).text_content() or "")
            assert not BAD_TEXT.search(txt)
            assert not problems, problems
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)


def test_health_next_level_links_to_the_settings(browser):
    if "L2" not in PROFILES:
        pytest.skip("no L2 fixture")
    ctx, srv, root, frame, problems = _tab(browser, "L2", "en", ("Health",))
    try:
        links = frame.locator("#ladder a.setlink")
        assert links.count() >= 1
        assert links.first.get_attribute("href") == "/config/integrations/integration/mpc_heating"
        assert "Configure" in links.first.inner_text()
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_reports_to_copy_with_and_without_names(browser, lang):
    """Health: two reports for the clipboard and one box that takes the names out of both."""
    ctx, srv, root, frame, problems = _tab(browser, "L5_battery", lang, ("Gezondheid", "Health"))
    try:
        frame.evaluate("""() => {
          const p = parent; p.ws = []; p.got = null; p.fail = null;
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async t => { p.got = t; } } });
          p.document.querySelector("home-assistant").hass.callWS = m => { p.ws.push(m); return p.fail ? Promise.reject(p.fail) : Promise.resolve({ response: { a: { text: "the log" } } }); };
        }""")
        def copied(button):
            frame.evaluate("() => { parent.got = null; }")
            frame.locator(button).click()
            frame.wait_for_function("b => !document.querySelector(b).dataset.busy", arg=button)
            frame.wait_for_timeout(200)
            return frame.page.evaluate("() => window.got"), frame.locator("#copied").text_content()
        with open(os.path.join(FIX, "L5_battery", "mpc.json"), encoding="utf-8") as fh:
            data = json.load(fh)
        rooms = [r["name"] for r in data["zones"] + data["uncontrolled"]]
        ids = {e["entity"] for e in data["report"]["entities"] if e.get("entity") and "mpc_heating" not in e["entity"]}
        assert frame.locator("#anonReport").is_checked(), "safe to share unless you say otherwise"
        text, said = copied("#copyReport")
        assert not [n for n in rooms if n.lower() in text.lower()] and not [e for e in ids if e in text] and "Room 1" in text
        assert said == {"nl": f"gekopieerd ({len(text)} tekens)", "en": f"copied ({len(text)} characters)"}[lang]
        assert copied("#copyDebug")[0] == "the log"
        frame.locator("label.tick").click()
        assert {"nl": "Namen van kamers", "en": "Names of rooms"}[lang] in frame.locator("#anonNote").text_content()
        text, _ = copied("#copyReport")
        assert [n for n in rooms if n in text] and [e for e in ids if e in text]
        copied("#copyDebug")
        assert frame.page.evaluate("() => window.ws") == [
            {"type": "call_service", "domain": "mpc_heating", "service": "debug_report", "service_data": {"anonymise": a}, "return_response": True} for a in (True, False)]
        frame.evaluate("() => { parent.fail = { code: 'not_found', message: 'Service mpc_heating.debug_report not found.' }; }")
        assert "HeatMind 1.56" in copied("#copyDebug")[1]
        # without a clipboard (Home Assistant over http) the text is shown, and it can be closed again
        frame.evaluate("""() => { parent.fail = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); document.execCommand = () => false; }""")
        copied("#copyDebug")
        assert frame.locator("#copyBox textarea").input_value() == "the log"
        frame.locator("#copyBox button").click()
        assert frame.locator("#copyBox").count() == 0
        assert not problems, problems
    finally:
        ctx.close()
        srv.shutdown()
        shutil.rmtree(root, ignore_errors=True)


OTHER_SOURCE = re.compile(r"warmtepomp|heat.?pump|compressor|\bCOP\b|carnot|monoblock", re.I)
SOURCES = {"L2_gas": {"nl": "cv-ketel", "en": "gas boiler"}, "L5_district": {"nl": "stadsverwarming", "en": "district heating"}}


@pytest.mark.parametrize("lang", ["nl", "en"])
@pytest.mark.parametrize("profile", SOURCES)
def test_a_house_without_a_heat_pump_never_shows_one(browser, profile, lang):
    """HeatMind issue 181 and issue 99 here: every page of a house on gas or district heat names that source, and shows no
    COP and no compressor. Every tab of the Control page, the overview and the house page."""
    bad, seen = set(), ""
    for page in ("mpc.html", "house_overview.html", "house_gen.html"):
        ctx, srv, root, frame, problems = _open(browser, profile, page, lang)
        try:
            tabs = frame.locator("#views button.tab")
            for i in range(tabs.count() if page == "mpc.html" else 1):
                if page == "mpc.html":
                    tabs.nth(i).click()
                    frame.wait_for_timeout(250)
                text = _visible_text(frame)
                seen += text.lower() if page != "house_gen.html" else ""      # the labels of that drawing are English
                bad |= {f"{page}#{i}: {line.strip()[:150]}" for line in text.split("\n") if OTHER_SOURCE.search(line)}
        finally:
            ctx.close()
            srv.shutdown()
            shutil.rmtree(root, ignore_errors=True)
    assert not bad, "\n".join(sorted(bad))
    assert SOURCES[profile][lang] in seen
    assert not re.search({"nl": r"\bburner\b|gas boiler|district heating", "en": r"\bbrander\b|cv-ketel|stadsverwarming"}[lang], seen), "the other language"


def test_the_names_of_another_heat_source(browser):
    """The word layer: whole words, capitals kept, and never inside the name of an entity."""
    pg = browser.new_page()
    try:
        pg.goto("about:blank")
        pg.add_script_tag(path=os.path.join(ROOT, "www", "house", "huis_data.js"))
        swap = lambda s: pg.evaluate("s => HM_DATA.swap(s)", s)
        assert swap("De warmtepomp draait") == "De warmtepomp draait", "a heat pump house reads what was written"
        pg.evaluate("HM_DATA.set({ type: 'gas_boiler' })")
        assert swap("De warmtepomp draait. Warmtepomp elektrisch") == "De cv-ketel draait. Gasverbruik cv-ketel"
        assert swap("Heat pump: the compressor starts") == "Gas boiler: the starts"
        pg.evaluate("document.documentElement.lang = 'nl'")
        assert swap("De compressor start") == "De brander start"
        assert swap("sensor.warmtepomp_vermogen en heat_pump>battery") == "sensor.warmtepomp_vermogen en heat_pump>battery"
        nv = pg.evaluate("HM_DATA.live({ hp_power_w: 60, P: 60, cop: 1, source: { in_w: 5400, heat_w: 5000 } })")
        assert (nv["P"], nv["P_el"], nv["cop"]) == (5400, 60, None)
        pg.evaluate("HM_DATA.set({ type: 'heat_pump' })")
        assert swap("De warmtepomp draait") == "De warmtepomp draait"
    finally:
        pg.close()
