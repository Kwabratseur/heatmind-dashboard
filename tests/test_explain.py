"""Explain mode (src/61_explain.js, 62_help_texts.js): every field and control says what it is.

The coverage test walks every tab of every page, in Dutch and English, and asks for every visible label and control what
explains it. A new field without a text fails here: add a row to src/62_help_texts.js (HeatMind Lab has its own test and table).
"""
import json
import os
import re
import shutil

import pytest
from test_diorama import PROFILES, _Page, browser, rich  # noqa: F401  (fixtures)
from test_pages import FIX, ROOT
from test_tour import DUTCH, _Touch

SRC = [os.path.join(ROOT, "src", f) for f in ("60_tour.js", "61_explain.js", "62_help_texts.js")]
# everything that can be operated and everything that carries words of its own -> [what, label, explanation]
SCAN = r"""([page, root]) => { const doc = root ? document : document.querySelector('iframe').contentDocument, w = doc.defaultView, out = [];
  const vis = e => { const r = e.getBoundingClientRect(), s = w.getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const own = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue.trim()).join(' ').trim();
  const walk = e => { if (/^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || e.id === 'hm-tour' || e.id === 'hm-vraag' || e.id === 'hulpknop' || (e.classList && e.classList.contains('vraag'))) return;
    if (vis(e)) { const act = e.matches('button,input,select,textarea,a[href],[role=button],summary,[tabindex],[data-e],[data-entity]'), t = own(e); if (act || t) { const f = HM_HELP.lookup(doc, page, e); out.push([(act ? 'control ' : 'text ') + e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''), (e.getAttribute('aria-label') || t || e.textContent || '').trim().slice(0, 80), f && !f.row.wide ? f.row.t[1] + (f.opt ? ' / ' + f.opt[1] : '') : null]); } }
    for (const c of (e.shadowRoot || e).children) walk(c); };
  walk(root ? document.querySelector(root) : doc.body); return out; }"""
CARD = "body => { const me = HM_TOUR.open(window.FD || document); return new Function('me', body)(me); }"


def _open(browser, page, lang, extra=None, profile=PROFILES[-1], size=(1280, 900)):  # noqa: F811
    p = _Page(browser, profile, lang, extra=extra, page=page, size=size)
    p.pg.goto(p.url + "/host.html")
    p.pg.wait_for_timeout(1500)
    p.frame = next(f for f in p.pg.frames if page in f.url)
    for s in SRC:
        p.pg.add_script_tag(path=s)
    p.pg.evaluate("() => { window.FD = document.querySelector('iframe').contentDocument; localStorage.setItem('hm_tour_seen', '1'); }")
    return p


def _gaps(seen):
    return sorted({f"{tab}: {what} | {label}" for tab, rows in seen.items() for what, label, text in rows if not text})


def _said(seen, label):
    return {text for rows in seen.values() for _, name, text in rows if name == label}


@pytest.mark.parametrize("lang,house", [("nl", "rich"), ("en", "rich"), ("en", PROFILES[0]), ("nl", PROFILES[-1])])
def test_the_control_page_explains_itself(browser, rich, lang, house):  # noqa: F811
    p = _open(browser, "mpc.html", lang, rich if house == "rich" else None, PROFILES[-1] if house == "rich" else house)
    try:
        seen, tabs = {}, p.frame.locator("#views button")
        for i in range(tabs.count()):
            tabs.nth(i).click()
            p.pg.wait_for_timeout(400)
            p.frame.evaluate("""() => { document.querySelectorAll('details').forEach(d => { d.open = true; });
              const m = document.querySelector('#ctl .more'); if (m && !document.querySelector('#ctl-rooms .grp')) m.click(); }""")
            seen[tabs.nth(i).get_attribute("data-view")] = p.pg.evaluate(SCAN, ["mpc", None])
        assert len(seen) >= 8 and sum(map(len, seen.values())) > 1500
        assert not _gaps(seen)
        if house == "rich":            # and the right one: the same word means something else in another place
            L = (lambda nl, en: nl) if lang == "nl" else (lambda nl, en: en)
            assert _said({"g": seen["goals"]}, L("Zuinig", "Economy")) == {"Profile / Economy", "A profile", "Cost against comfort"}
            assert _said({"e": seen["electric"]}, L("Klaar om", "Ready at")) == {"Car ready by"}, "not the hot water"
            assert _said({"p": seen["params"]}, L("Vloeroppervlak", "Floor area")) == {"Floor area"}
        assert not [x for x in p.problems if "404" not in x]
    finally:
        p.close()


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_house_page_explains_itself(browser, lang):  # noqa: F811
    from test_house_render import HUIS, INST, SLOTS, SNAP, ZONES, build_overview, doorsnede, sankey_data
    p = _Page(browser, PROFILES[-1], lang, page="house_overview.html", size=(1280, 1600))
    try:                               # the page as HeatMind generates it, with the drawing of the example house
        with open(os.path.join(p.root, "local", "house", "house_overview.html"), "w", encoding="utf-8") as fh:
            fh.write(build_overview.build_html(doorsnede(HUIS, INST, SNAP), SNAP, sankey_data(SNAP), ha_url="", slots=SLOTS, zones=ZONES))
        p.pg.goto(p.url + "/host.html")
        p.pg.wait_for_timeout(2000)
        for s in SRC:
            p.pg.add_script_tag(path=s)
        seen = {"house": p.pg.evaluate(SCAN, ["house", None])}
        assert len(seen["house"]) > 150
        assert not _gaps(seen)
    finally:
        p.close()


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_diorama_explains_itself(browser, rich, lang):  # noqa: F811
    p = _open(browser, "diorama.html", lang, rich)
    try:
        p.ready()
        seen = {}
        for v in p.frame.evaluate("() => HM_DIO.app.VIEWS.map(v => v.id)"):
            p.frame.evaluate("v => { HM_DIO.app.go(v); if (v === 'huis') HM_DIO.app.g.cut = .3; HM_DIO.app.tick(20); HM_DIO.app.show(); }", v)
            seen[v] = p.pg.evaluate(SCAN, ["diorama", None])
        p.frame.evaluate("() => { HM_DIO.app.go('huis'); HM_DIO.app.choose({ g: 'R', a: 0 }); HM_DIO.app.tick(20); HM_DIO.app.show(); }")
        seen["kamer"] = p.pg.evaluate(SCAN, ["diorama", None])
        assert len(seen) == 12
        assert not _gaps(seen)
        # every view and every kind of grain has a text of its own
        keys = p.pg.evaluate("() => HM_HELP.rows('diorama').flatMap(r => r.keys)")
        assert {f"view:{v}" for v in seen} | {f"C{c}" for c in range(8)} | {"R", "D", "F", "W"} == set(keys)
    finally:
        p.close()


CARDS = ["heatmind-plan-card", "heatmind-health-card", "heatmind-outlook-card", "heatmind-history-card", "heatmind-battery-card", "heatmind-ev-card", "heatmind-phone-card"]
HOST = """<!doctype html><html lang="LANG"><meta charset="utf-8"><body style="margin:0;background:#fff"><script>
customElements.define('ha-card', class extends HTMLElement {}); customElements.define('ha-icon', class extends HTMLElement {});
const st = STATES; window.calls = [];
window.hass = { language: 'LANG', locale: { language: 'LANG' }, states: st, config: { currency: 'EUR' }, callService: (...a) => { calls.push(a); return Promise.resolve(); } };
// the rows of Home Assistant's own entities card, as deep in shadow roots as the real ones
customElements.define('x-row', class extends HTMLElement { setConfig(c) { this._config = c; this.attachShadow({ mode: 'open' }).innerHTML = `<div style="padding:8px"><span>${c.name || c.label || c.entity || ''}</span>${c.type === 'section' || c.type === 'text' ? '' : ' <button>x</button>'}</div>`; } });
window.loadCardHelpers = async () => ({ createCardElement: c => { const e = document.createElement('ha-card'); e.innerHTML = `<h1 style="padding:16px;margin:0">${c.title}</h1>`; for (const r of c.entities) { const q = document.createElement('x-row'); q.setConfig(r); e.append(q); } return e; } });
</script><script src="cards.js"></script></body></html>"""


def _cards(browser, lang, house=None, size=(700, 900)):  # noqa: F811
    p = _Page(browser, PROFILES[-1], lang, size=size)
    fx = os.path.join(FIX, "L5_battery")
    with open(os.path.join(fx, "states.json"), encoding="utf-8") as fh:
        states = json.load(fh)
    states = {**states, "number.mpc_heating_ev_target": {"state": "90", "attributes": {"min": 20, "max": 100, "step": 5}}, "number.mpc_heating_ev_min": {"state": "30", "attributes": {"min": 0, "max": 100, "step": 5}},
              "time.mpc_heating_ev_ready": {"state": "07:30:00", "attributes": {}}, "select.mpc_heating_profiel": {"state": "Balans", "attributes": {"options": ["Comfort", "Balans"]}},
              "number.mpc_heating_offset": {"state": "0", "attributes": {"min": -3, "max": 3, "step": .5}}, "switch.mpc_heating_nachtverlaging": {"state": "off", "attributes": {}}, "switch.mpc_heating_active": {"state": "on", "attributes": {}}}
    if house:                          # the outlook as the integration puts it on its status sensor
        with open(os.path.join(house, "mpc.json"), encoding="utf-8") as fh:
            house = json.load(fh)
        o = {**house["outlook"], "comfort_alerts": [{"zone": "Room", "min_p10": 18.4, "sp": 20, "at_h": 30}], "t": house["outlook"]["t"],
             "solar": {"policy": "auto", "days": [{"date": d["date"], "surplus_kwh": 3, "self_kwh": 1, "battery_kwh": 1, "export_kwh": 1} for d in house["outlook"]["daily"]]}}
        states["sensor.mpc_heating_status"]["attributes"]["outlook"] = o
    shutil.copy(os.path.join(ROOT, "heatmind-dashboard.js"), os.path.join(p.root, "cards.js"))
    shutil.copy(os.path.join(fx, "mpc.json"), os.path.join(p.root, "local", "house", "mpc.json"))
    with open(os.path.join(p.root, "host.html"), "w", encoding="utf-8") as fh:
        fh.write(HOST.replace("STATES", json.dumps(states)).replace("LANG", lang))
    p.pg.goto(p.url + "/host.html")
    return p


def _put(p, tag):
    p.pg.evaluate("t => { document.querySelectorAll('#c').forEach(e => e.remove()); const e = document.createElement(t); e.id = 'c'; e.setConfig({}); e.hass = hass; document.body.prepend(e); e.hass = hass; }", tag)
    p.pg.wait_for_timeout(350)


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_the_dashboard_cards_explain_themselves(browser, rich, lang):  # noqa: F811
    p = _cards(browser, lang, rich)
    try:
        seen = {}
        for tag in [*CARDS, "heatmind-control-card", "heatmind-goals-card", "heatmind-electric-goals-card"]:
            _put(p, tag)
            seen[tag] = p.pg.evaluate(SCAN, ["cards", "#c"])
            assert len(seen[tag]) > 4 and (tag not in CARDS[:6] or len(seen[tag]) > 15), tag
            assert p.pg.locator("#c .vraag").count() == 1, tag
        assert not _gaps(seen)
        assert not [x for x in p.problems if "404" not in x]
    finally:
        p.close()


def test_the_question_mark_of_a_card(browser):  # noqa: F811
    """It explains that card alone; nothing in it can be pressed meanwhile, and the rest of the dashboard just works"""
    p = _cards(browser, "en")
    try:
        _put(p, "heatmind-ev-card")
        p.pg.evaluate("() => { const b = document.createElement('button'); b.id = 'other'; b.textContent = 'other'; b.onclick = () => calls.push('other'); document.body.append(b); }")
        p.pg.click("#c .vraag")
        assert "Point at anything" in p.pg.evaluate(CARD, "return me.card.innerText")
        p.pg.hover("#c >> text=Latest start")
        p.pg.wait_for_function("() => HM_TOUR.open(document).card.querySelector('h2').textContent === 'Latest start'")
        p.pg.click("#c >> text=Let HeatMind charge")
        assert "Turn control on or off" in p.pg.evaluate(CARD, "return me.card.innerText") and p.pg.evaluate("() => calls.length") == 0
        p.pg.evaluate("() => { document.getElementById('c')._render(); }")      # Home Assistant draws the card again: the ring finds the button back
        p.pg.wait_for_timeout(400)
        assert p.pg.evaluate(CARD, "return !me.ring.hidden && me.ring.getBoundingClientRect().height < 90")
        p.pg.click("#other")
        assert p.pg.evaluate("() => calls") == ["other"]
        p.pg.click("#c .vraag")
        assert p.pg.evaluate("() => !HM_TOUR.open(document)"), "the same button closes it"
        p.pg.click("#c >> text=Let HeatMind charge")
        assert p.pg.evaluate("() => calls.length") == 2
    finally:
        p.close()


def test_point_read_and_nothing_moves(browser, rich):  # noqa: F811
    """The mode on the Control page: hover, click to keep, Tab, Esc; no button does anything; the search finds a setting"""
    p = _open(browser, "mpc.html", "en", rich)
    title, text = "return me.card.querySelector('h2').textContent", "return me.card.innerText"
    try:
        p.pg.evaluate("() => HM_TOUR.attach(FD, 'mpc', { invite: false })")
        start = lambda: (p.frame.click("#hm-vraag"), p.pg.evaluate(CARD, "[...me.card.querySelectorAll('.lijst button')].find(b => b.textContent.startsWith('Explain every')).click()"))  # noqa: E731
        start()
        p.frame.hover("#ctl >> text=Whole house")
        p.pg.wait_for_function("() => HM_TOUR.open(FD).card.innerText.includes('Whole house warmer')")
        assert "number.mpc_heating_offset" in p.pg.evaluate(CARD, text) and "from " in p.pg.evaluate(CARD, text), "the live value and its limits"
        p.frame.click("#views [data-view=goals]", no_wait_after=True)
        assert p.pg.evaluate(CARD, title) == "Thermal goals"
        assert p.frame.evaluate("() => document.querySelector('#goals').hidden"), "a click explains, it does not open"
        p.frame.hover("#ctl >> text=Whole house")
        p.pg.wait_for_timeout(400)
        assert p.pg.evaluate(CARD, title) == "Thermal goals", "a click keeps the card"
        p.pg.evaluate(CARD, "me.card.querySelector('.eerst').click()")          # 'Go there'
        p.pg.wait_for_timeout(300)
        assert not p.frame.evaluate("() => document.querySelector('#goals').hidden")
        p.frame.click("#goalset .chip >> text=Cheap")
        assert "Cheap:" in p.pg.evaluate(CARD, text) and not p.pg.evaluate("() => (window.calls || []).length"), "one of the choices, and it is not set"
        p.pg.keyboard.press("Tab")
        p.pg.keyboard.press("Escape")
        assert p.pg.evaluate("() => !HM_TOUR.open(FD)")
        assert p.frame.evaluate("() => !document.documentElement.classList.contains('hm-wat')")
        # the search in the menu: another tab, and the ring round the right row
        p.frame.click("#hm-vraag")
        p.pg.evaluate(CARD, "const z = me.card.querySelector('#zoek'); z.value = 'not colder'; z.oninput(); [...me.card.querySelectorAll('.lijst button')].find(b => b.textContent.startsWith('Not colder')).click()")
        p.pg.wait_for_function("() => HM_TOUR.open(FD).card.querySelector('h2').textContent === 'Not colder than'")
        assert "Below 16\u00a0°C" in p.pg.evaluate(CARD, text), "a number stays with its unit"
        assert not p.problems
    finally:
        p.close()


def test_a_tap_explains_on_a_phone(browser, rich):  # noqa: F811
    p = _Touch(browser, "nl", rich)
    try:
        for s in SRC:
            p.pg.add_script_tag(path=s)
        p.frame.evaluate("() => HM_DIO.app.go('huis')")
        p.tick(80)
        p.pg.evaluate("() => { window.FD = document.querySelector('iframe').contentDocument; HM_TOUR.explain(FD, HM_TOUR.PAGES.diorama); }")
        x, y = p.label()
        p.pg.touchscreen.tap(x, y)
        p.pg.wait_for_function("() => HM_TOUR.open(FD).card.querySelector('h2').textContent !== 'Tik iets aan'")
        assert p.frame.evaluate("() => HM_DIO.app.g.sel") is None and p.frame.evaluate("() => HM_DIO.app.VIEWS && document.querySelector('#beelden [aria-current=true]').textContent") == "Huis", "a tap explains, it does not open the room"
        card = p.pg.evaluate(CARD, "const c = me.card.getBoundingClientRect(); return [c.left, c.top, c.right, c.bottom, me.card.scrollWidth - me.card.clientWidth]")
        assert card[0] >= 0 and card[1] >= 0 and card[2] <= 390 and card[3] <= 700 and card[4] <= 0
        a = p.rig()
        p.fingers([(100, 400)], [(220, 404)])
        assert abs(p.rig()["goal"] - a["goal"]) > .5, "the house still turns"
        p.pg.evaluate("() => HM_TOUR.close(FD)")
        assert not p.frame.evaluate("() => HM_DIO.app.asking")
        assert not p.problems
    finally:
        p.close()


def test_the_help_table(browser):  # noqa: F811
    """Every row says something in both languages, short enough for a card, and no two rows say the same on one page"""
    ctx = browser.new_context()
    pg = ctx.new_page()
    try:
        for s in SRC:
            pg.add_script_tag(path=s)
        rows = pg.evaluate("() => HM_HELP.rows().map(r => ({ pages: r.P, t: r.t, x: r.x, o: r.o || [], area: r.area || '' }))")
        assert len(rows) > 500
        for r in rows:
            for nl, en in [r["t"], r["x"], *[q[:2] for q in r["o"]], *[q[2:4] for q in r["o"]]]:
                assert nl and en, r
                assert not DUTCH.search(re.sub("[‘'][^’']*[’']", "", en)), en
                assert "—" not in nl + en and ("MPC" not in re.sub("‘[^’]*’", "", nl + en) or nl == "MPC"), (nl, en)      # no jargon, except a label quoted from the page
            assert len(r["t"][0]) <= 60 and max(map(len, r["x"])) <= 420, r["t"]
            assert r["x"][0] != r["x"][1], r["x"]
    finally:
        ctx.close()
