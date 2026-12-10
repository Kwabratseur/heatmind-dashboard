"""Checks for the HACS frontend plugin (heatmind-dashboard.js, built from src/ by tools/build.py):
every card is registered and listed in the card picker with a visual editor, the old card names
keep working, the build is up to date, and (when node is available) the bundle parses and the
dashboard strategy generates views from a fake hass.

Run: python3 -m pytest tests/test_plugin_cards.py
"""
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
JS = os.path.join(ROOT, "heatmind-dashboard.js")
sys.path.insert(0, os.path.join(ROOT, "tools"))

CARDS = ["heatmind-page", "heatmind-control-card", "heatmind-goals-card", "heatmind-plan-card",
         "heatmind-history-card", "heatmind-outlook-card", "heatmind-health-card", "heatmind-house-card",
         "heatmind-sankey-card", "heatmind-network-card"]
LEGACY = ["heatmind-card"]


def _js():
    with open(JS, encoding="utf-8") as f:
        return f.read()


def _code():
    return re.sub(r"\n;window\.__HEATMAMD_PAGES = \{.*\};\n?$", "\n", _js(), flags=re.S)


def test_all_cards_registered_and_listed():
    s = _code()
    for c in CARDS + LEGACY:
        assert re.search(rf'define\("{c}",', s), f"{c} not registered"
    for c in CARDS:
        assert f'["{c}",' in s, f"{c} not in the card picker list"
    assert 'define("ll-strategy-dashboard-heatmind"' in s


def test_every_card_has_an_editor_and_a_stub():
    s = _code()
    assert s.count("static getConfigForm()") >= 7
    assert s.count("static getStubConfig()") >= 7


def test_services_and_entities_used():
    s = _code()
    for svc in ("fit_now", "refresh", "outlook_now"):
        assert f'"mpc_heating", "{svc}"' in s, svc
    assert "mpc_heating.presence_control" in s
    for e in ("switch.mpc_heating_active", "select.mpc_heating_cv_modus", "select.mpc_heating_profiel",
              "number.mpc_heating_voorkeur_", "sensor.mpc_heating_status", "sensor.mpc_heating_plan"):
        assert e in s, e
    assert "mwc-button" not in s, "mwc-button no longer exists in Home Assistant"


def test_build_is_up_to_date():
    import build
    before = _js()
    build.main()
    assert _js() == before, "heatmind-dashboard.js is out of date: run python3 tools/build.py"


def test_pages_bundle_embedded():
    s = _js()
    assert "window.__HEATMAMD_PAGES" in s
    assert "Regelstrategie" in s and 'id=\\"section\\"' in s
    assert "window.HM_I18N" in s and "window.HM_VIEW" in s


NODE_SMOKE = r"""
global.window = global; global.localStorage = { getItem: () => null };
global.HTMLElement = class { attachShadow() { this.shadowRoot = { innerHTML: "", querySelectorAll: () => [], getElementById: () => null }; } };
const defs = {}; global.customElements = { define: (n, c) => { defs[n] = c; }, get: n => defs[n] };
global.requestAnimationFrame = f => f(); global.fetch = async () => ({ ok: false });
global.document = { querySelector: () => null, createElement: () => ({}) };
require(process.argv[1]);
const S = (state, attributes) => ({ state, attributes, last_updated: "1" });
const hass = { language: "en", states: {
  "sensor.mpc_heating_status": S("active", { layout: [], outlook: { cold_snap: {} }, health: { level: 4, level_text: { 4: "Niveau 4" },
     checks: [{ status: "warn", title: "Zone(s) tijdelijk op normaal (vangnet): bedroom", detail: { bedroom: { until: 1, reason: "x" } } }] } }),
  "sensor.mpc_heating_plan": S("ok", { zones: { a: { sp_now: 20 } }, measured: { a: 19 } }),
  "switch.mpc_heating_active": S("on", {}) } };
(async () => {
  const v = await defs["ll-strategy-dashboard-heatmind"].generate({}, hass);
  if (v.views.length !== 4) throw new Error("views " + v.views.length);
  for (const n of ["heatmind-plan-card", "heatmind-health-card", "heatmind-outlook-card", "heatmind-card"]) {
    const c = new defs[n](); c.setConfig({}); c.hass = hass;
    if (!/ha-card/.test(c.shadowRoot.innerHTML)) throw new Error(n + " did not render");
    if (/\[object Object\]/.test(c.shadowRoot.innerHTML)) throw new Error(n + " renders [object Object]");
  }
  console.log("ok");
})().catch(e => { console.error(e.stack || e); process.exit(1); });
"""


def test_node_smoke():
    node = shutil.which("node")
    if not node:
        return
    r = subprocess.run([node, "-e", NODE_SMOKE, JS], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "ok" in r.stdout, r.stderr[-2000:]


NODE_GOALS = r"""
global.window = global; global.localStorage = { getItem: () => null };
global.HTMLElement = class { attachShadow() { this.shadowRoot = { innerHTML: "", querySelectorAll: () => [], getElementById: () => null }; } };
const defs = {}; global.customElements = { define: (n, c) => { defs[n] = c; }, get: n => defs[n] };
global.requestAnimationFrame = f => f(); global.fetch = async () => ({ ok: false });
global.document = { querySelector: () => null, createElement: () => ({}) };
require(process.argv[1]);
const fx = require(process.argv[2]);
const S = (state, attributes) => ({ state: String(state), attributes: attributes || {}, last_updated: "1" });
for (const lang of ["en", "nl"]) for (const [name, f] of Object.entries(fx)) {
  const states = { "switch.mpc_heating_tapwater_plan": S("on"), "sensor.mpc_heating_tapwater": S(f.state, f.attributes),
                   "time.mpc_heating_tapwater_klaar": S("18:30:00"), "number.mpc_heating_tapwater_douches": S("0") };
  const c = new defs["heatmind-goals-card"](); c._config = {}; c._hass = { language: lang, states };
  const rows = c._rows().filter(Boolean);
  const text = rows.filter(r => r.type === "text");
  if (text.length < 2) throw new Error(name + ": expected the hot-water summary rows, got " + JSON.stringify(rows));
  const all = JSON.stringify(text);
  if (/undefined|NaN|\[object Object\]|null/.test(all)) throw new Error(name + "/" + lang + ": " + all);
  if (name === "busy_evening" && !/Boost/.test(all)) throw new Error("no boost row: " + all);
  console.log(lang, name, text.map(r => r.name + ": " + r.text).join(" | "));
}
console.log("ok");
"""


def test_goals_card_hot_water_rows_from_the_integration_payload():
    """Contract with HeatMind: tests/fixtures/tapwater_sensor.json is sensor.mpc_heating_tapwater as
    the integration's fixture harness produces it (an afternoon plan and a busy evening with boost)."""
    node = shutil.which("node")
    if not node:
        return
    fx = os.path.join(HERE, "fixtures", "tapwater_sensor.json")
    r = subprocess.run([node, "-e", NODE_GOALS, JS, fx], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "ok" in r.stdout, (r.stdout[-2000:], r.stderr[-2000:])


if __name__ == "__main__":
    for name, fn in sorted({k: v for k, v in globals().items() if k.startswith("test_")}.items()):
        fn()
        print(f"  ok {name}")


NODE_SPLIT = r"""
global.window = global; global.localStorage = { getItem: () => null };
global.HTMLElement = class { attachShadow() { this.shadowRoot = { innerHTML: "", querySelectorAll: () => [], getElementById: () => null }; } };
const defs = {}; global.customElements = { define: (n, c) => { defs[n] = c; }, get: n => defs[n] };
global.requestAnimationFrame = f => f(); global.fetch = async () => ({ ok: false });
global.document = { querySelector: () => null, createElement: () => ({}) };
require(process.argv[1]);
const S = (state, attributes) => ({ state: String(state), attributes: attributes || {}, last_updated: "1" });
function renderCard(splitAttr) {
  const c = new defs["heatmind-plan-card"]();
  c._config = { show_chart: false, show_rooms: false };
  c._hass = { language: "en", states: {
    "sensor.mpc_heating_status": S("active", { api: 2, live: {}, split: splitAttr }),
    "sensor.mpc_heating_plan": S("ok", { kpi: {} }),
    "switch.mpc_heating_active": S("on") } };
  c._render();
  return c.shadowRoot.innerHTML;
}
// with split units running: the row names the zones and says cooling
const withSplit = renderCard({ units: [{ zone: "living", climate: "climate.living" }], running: true, swaps_today: 2 });
if (!/living/.test(withSplit) || !/cooling now/i.test(withSplit)) throw new Error("split row missing: " + withSplit.slice(0, 400));
if (!/switches today 2|2/.test(withSplit)) throw new Error("swaps missing: " + withSplit.slice(0, 400));
// idle: no crash, row says idle
const idle = renderCard({ units: [{ zone: "living" }], running: false, swaps_today: 0 });
if (!/idle/i.test(idle)) throw new Error("idle row missing: " + idle.slice(0, 400));
// no split configured: no split row, no crash
const none = renderCard(null);
if (/split/i.test(none)) throw new Error("split row shown without config: " + none.slice(0, 400));
if (/undefined|NaN|\[object Object\]/.test(withSplit + idle + none)) throw new Error("bad text in card");
console.log("ok");
"""


def test_plan_card_renders_split_state():
    """The plan card shows the split units from sensor.mpc_heating_status' split attribute:
    zones + cooling/idle + swaps, and stays quiet when no split is configured."""
    node = shutil.which("node")
    if not node:
        return
    r = subprocess.run([node, "-e", NODE_SPLIT, JS], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "ok" in r.stdout, (r.stdout[-2000:], r.stderr[-2000:])
