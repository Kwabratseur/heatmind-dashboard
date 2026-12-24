"""The Diorama under a finger, and the guided tour on every page.

A phone: a swipe turns the house wherever it starts (also on a room name), the picture stays under the finger, two fingers
zoom and twist, a tap opens a room, the thumb buttons turn a quarter, and "only the house" clears the screen.
The tour (src/60_tour.js): every step points at something that is there, does what it says and leaves the page as it was.
"""
import json
import math
import os
import re

import pytest
from test_diorama import PROFILES, _Page, browser, rich  # noqa: F401  (fixtures)
from test_pages import ROOT

DUTCH = re.compile(r"\b(het|een|voor|niet|kamer|kamers|waar|naar|wordt|terug|volgende|klaar)\b", re.I)


class _Touch(_Page):
    """The page on a phone: touch, and laid out as wide as the screen."""

    def __init__(self, browser, lang, extra, size=(390, 700)):
        class Phone:
            @staticmethod
            def new_context(**k):
                return browser.new_context(**{**k, "has_touch": True, "is_mobile": True})
        super().__init__(Phone, PROFILES[-1], lang, extra=extra, size=size)
        host = os.path.join(self.root, "host.html")
        with open(host) as fh:
            h = fh.read().replace("<html>", '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>')
        with open(host, "w") as fh:
            fh.write(h)
        self.open()
        self.cdp = self.ctx.new_cdp_session(self.pg)

    def tick(self, n=60):
        self.frame.evaluate("n => { HM_DIO.app.tick(n); HM_DIO.app.show(); }", n)

    def rig(self):
        """[goal, picture] of the turn, and the distance"""
        return self.frame.evaluate("() => { const r = HM_DIO.app.stage.rig; return { goal: r.g[0], seen: r.x[0], tilt: r.g[1], far: r.g[2], spin: r.spin }; }")

    def fingers(self, frm, to, n=8, lift=True):
        """moves one or more fingers in straight lines; frm and to are lists of (x, y)"""
        ev = lambda t, p: self.cdp.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(p)]})  # noqa: E731
        ev("touchStart", frm)
        for k in range(1, n + 1):
            ev("touchMove", [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for a, b in zip(frm, to)])
        if lift:
            ev("touchEnd", [])

    def label(self):
        return self.frame.evaluate("""() => { const l = [...document.querySelectorAll('.lab.klik')].find(x => +x.style.opacity > 0), r = l.getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2]; }""")


@pytest.fixture
def phone(browser, rich):  # noqa: F811
    p = _Touch(browser, "nl", rich)
    p.frame.evaluate("() => HM_DIO.app.go('huis')")
    p.tick(80)
    yield p
    p.close()


def test_a_swipe_turns_the_house_also_from_a_room_name(phone):
    x, y = phone.label()
    a = phone.rig()
    phone.fingers([(x, y)], [(x + 120, y + 6)], lift=False)
    b = phone.rig()
    assert abs(b["goal"] - a["goal"]) > .8, "120 pixels is well over a quarter turn of the way"
    assert abs(b["goal"] - b["seen"]) < .02, "the house stays under the finger, it does not trail behind"
    assert abs(b["tilt"] - a["tilt"]) < .03, "a sideways swipe does not tilt"
    phone.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    phone.tick(5)
    assert phone.frame.evaluate("() => HM_DIO.app.g.sel") is None, "a swipe is not a tap"
    far = phone.rig()
    phone.tick(120)
    assert abs(phone.rig()["goal"] - far["goal"]) < 2.5 and phone.rig()["spin"] == 0, "it comes to rest by itself"
    assert not phone.problems


def test_two_fingers_zoom_and_twist(phone):
    a, c = phone.rig(), (195, 330)
    phone.fingers([(c[0] - 50, c[1]), (c[0] + 50, c[1])], [(c[0] - 100, c[1]), (c[0] + 100, c[1])])
    b = phone.rig()
    assert .4 < b["far"] / a["far"] < .7, "twice as far apart: about twice as close"
    assert abs(b["goal"] - a["goal"]) < .05, "zooming alone does not turn"
    way = [(c[0] - 60 * math.cos(t), c[1] - 60 * math.sin(t)) for t in (0, 1)]
    back = [(c[0] + 60 * math.cos(t), c[1] + 60 * math.sin(t)) for t in (0, 1)]
    phone.fingers([way[0], back[0]], [way[1], back[1]], n=12)
    assert abs(phone.rig()["goal"] - b["goal"]) > .6


def test_tap_thumb_buttons_and_only_the_house(phone):
    a = phone.rig()["goal"]
    phone.frame.tap("#draai-r")
    phone.tick()
    assert abs(phone.rig()["goal"] - a - math.pi / 2) < .1
    phone.frame.tap("#draai-l")
    phone.tick()
    assert abs(phone.rig()["goal"] - a) < .1
    phone.frame.tap("#ruimknop")
    phone.pg.wait_for_timeout(250)
    hidden = "() => ['header','#beelden','#paneelknop','#hulpknop'].filter(s => document.querySelector(s).getBoundingClientRect().height > 0)"
    assert phone.frame.evaluate(hidden) == []
    phone.frame.tap("#ruimknop")
    phone.pg.wait_for_timeout(250)
    assert "#beelden" in phone.frame.evaluate(hidden)
    phone.tick(80)
    phone.pg.touchscreen.tap(*phone.label())
    assert phone.frame.evaluate("() => HM_DIO.app.g.sel.g") == "R", "a tap on a room name opens the room"
    assert not phone.problems


# ---------- the tour
OPEN = "s => { const me = HM_TOUR.open(FD); return me ? (new Function('me', s))(me) : null; }"


def _tour(p, page):
    """The tour as the card attaches it, on the page in the frame"""
    p.pg.add_script_tag(path=os.path.join(ROOT, "src", "60_tour.js"))
    p.pg.evaluate("n => { window.FD = document.querySelector('iframe').contentDocument; localStorage.removeItem('hm_tour_seen'); HM_TOUR.attach(FD, n, { wait: 1 }); }", page)
    p.pg.wait_for_function("() => HM_TOUR.open(FD)")


def _steps(p, draw):
    """Walks through the open tour; returns [title, everything said, ring, card, wants]"""
    out = []
    for _ in range(p.pg.evaluate(OPEN, "return me.count")):
        draw()
        p.pg.wait_for_timeout(200)
        out.append(p.pg.evaluate(OPEN, """const c = me.card.getBoundingClientRect(), s = me.step, root = me.doc.documentElement, e = typeof s.at === 'function' ? s.at(me.doc) : s.at ? me.doc.querySelector(s.at) : null;
          return { title: me.card.querySelector('h2').textContent, text: me.card.innerText, at: !!s.at, found: !!e, ring: !me.ring.hidden, card: [c.left, c.top + me.doc.defaultView.scrollY, c.right, c.bottom + me.doc.defaultView.scrollY],
                   page: [root.clientWidth, Math.max(root.scrollHeight, me.doc.body.scrollHeight, me.doc.defaultView.innerHeight)], over: me.card.scrollWidth - me.card.clientWidth };"""))
        p.pg.evaluate(OPEN, "me.go(me.k + 1)")
    assert p.pg.evaluate("() => !HM_TOUR.open(FD)"), "it closes after the last step"
    return out


def _fits(steps, lang):
    for s in steps:
        assert s["found"] == s["at"] and s["ring"] == s["at"], s
        x0, y0, x1, y1 = s["card"]
        assert x0 >= 0 and y0 >= 0 and x1 <= s["page"][0] + 1 and y1 <= s["page"][1] + 1 and s["over"] <= 0, s
        assert lang == "nl" or not DUTCH.search(s["text"]), s["text"]


@pytest.mark.parametrize("lang,size", [("nl", (390, 700)), ("en", (844, 390)), ("en", (1280, 800))])
def test_the_tour_of_the_diorama(browser, rich, lang, size):  # noqa: F811
    p = _Touch(browser, lang, rich, size) if min(size) < 700 else _Page(browser, PROFILES[-1], lang, extra=rich, size=size).open()
    draw = lambda: p.frame.evaluate("() => { HM_DIO.app.tick(40); HM_DIO.app.show(); }")  # noqa: E731
    try:
        draw()
        _tour(p, "diorama")
        p.pg.evaluate(OPEN, "me.card.querySelector('#later').click()")
        assert p.pg.evaluate("() => localStorage.getItem('hm_tour_seen')") == "1", "asked once"
        before = p.frame.evaluate("() => { const g = HM_DIO.app.g; return [g.cut, Math.round(g.t - g.tn)]; }")
        p.frame.click("#hulpknop")
        p.pg.evaluate(OPEN, "me.card.querySelector('.lijst button').click()")
        steps = _steps(p, draw)
        assert len(steps) >= 10
        _fits(steps, lang)
        asks = p.pg.evaluate("() => HM_TOUR.PAGES.diorama.asks.length")
        assert asks >= 7
        for i in range(asks):
            p.frame.click("#hulpknop")
            p.pg.evaluate(OPEN, f"me.card.querySelectorAll('.lijst')[1].children[{i}].click()")
            _fits(_steps(p, draw), lang)
        assert p.frame.evaluate("() => { const g = HM_DIO.app.g; return [g.cut, Math.round(g.t - g.tn)]; }") == before
        assert p.frame.evaluate("() => document.body.className.match(/rond|reden/)") is None
        assert not p.problems
    finally:
        p.close()


def test_the_tour_notices_what_you_did(phone):
    """Step 1 asks to turn the house: a swipe is seen, and the button changes from skip to next"""
    _tour(phone, "diorama")
    phone.pg.evaluate(OPEN, "me.card.querySelector('#verder').click()")
    phone.tick()
    button = "return me.card.querySelector('#verder').textContent"
    assert phone.pg.evaluate(OPEN, button) == "Overslaan"
    phone.fingers([(120, 380)], [(300, 384)])
    phone.pg.wait_for_function("() => HM_TOUR.open(FD).card.querySelector('#verder').textContent === 'Volgende'")
    phone.pg.evaluate(OPEN, "me.go(5)")
    phone.tick(80)
    phone.pg.touchscreen.tap(*phone.label())
    phone.pg.wait_for_function("() => HM_TOUR.open(FD).card.querySelector('#verder').textContent === 'Volgende'")
    assert not phone.problems


@pytest.mark.parametrize("page,name", [("mpc.html", "mpc"), ("house_overview.html", "house")])
@pytest.mark.parametrize("lang,size", [("nl", (1200, 900)), ("en", (390, 700))])
def test_the_tour_of_the_other_pages(browser, page, name, lang, size):  # noqa: F811
    p = _Page(browser, PROFILES[-1], lang, size=size, page=page)
    try:
        p.pg.goto(p.url + "/host.html")
        frame = next(f for f in p.pg.frames if page in f.url)
        frame.wait_for_selector("#hmLang")
        if name == "mpc":
            frame.wait_for_selector("#views button")
        p.pg.wait_for_timeout(500)
        _tour(p, name)
        p.pg.evaluate(OPEN, "me.card.querySelector('#verder').click()")
        steps = _steps(p, lambda: None)
        assert len(steps) >= (7 if name == "mpc" else 3)
        _fits(steps, lang)
        for i in range(p.pg.evaluate("n => HM_TOUR.PAGES[n].asks.length", name)):
            frame.click("button[aria-label^='Uitleg'],button[aria-label^='Guide']")
            p.pg.evaluate(OPEN, f"me.card.querySelectorAll('.lijst')[1].children[{i}].click()")
            _fits(_steps(p, lambda: None), lang)
        assert not [x for x in p.problems if "HTTP" not in x and "404" not in x]
    finally:
        p.close()


def test_the_texts_come_in_two_languages():
    """Every text of the tour is a pair, Dutch and English, and says something in both"""
    with open(os.path.join(ROOT, "src", "60_tour.js"), encoding="utf-8") as f:
        s = f.read()
    pairs = re.findall(r'\b(?:t|x|hint|title|invite): (\[(?:"(?:[^"\\]|\\.)*"(?:, )?)+\])', s)
    assert len(pairs) > 30
    for p in pairs:
        nl, en = json.loads(p)
        assert nl and en and nl != en and not DUTCH.search(en), p
