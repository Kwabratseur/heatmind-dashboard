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
