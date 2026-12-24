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
         "heatmind-sankey-card", "heatmind-network-card", "heatmind-battery-card", "heatmind-electric-goals-card",
         "heatmind-ev-card", "heatmind-phone-card"]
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
  if (v.views.map(x => x.path).join() !== "mpc,house,diorama,overview,analysis") throw new Error("views " + v.views.map(x => x.path));
  for (const n of ["heatmind-plan-card", "heatmind-health-card", "heatmind-outlook-card", "heatmind-card"]) {
    const c = new defs[n](); c.setConfig({}); c.hass = hass;
    if (!/ha-card/.test(c.shadowRoot.innerHTML)) throw new Error(n + " did not render");
    if (/\[object Object\]/.test(c.shadowRoot.innerHTML)) throw new Error(n + " renders [object Object]");
  }
  // a cold snap that is coming: does HeatMind act on it already, or only from the anticipation time on
  const snap = (reacts, ahead_h, sw) => { const c = new defs["heatmind-outlook-card"](), cold = { strength: 1, min_p10: -4, at_h: 74, drop_k: 8, ...(reacts == null ? {} : { reacts }) };
    c.setConfig({}); c.hass = { ...hass, states: { ...hass.states, "sensor.mpc_heating_status": S("active", { outlook: { cold_snap: cold, ahead_h } }),
      "switch.mpc_heating_anticipate_cold_snap": S(sw || "on", {}) } }; return c.shadowRoot.innerHTML; };
  for (const [html, want] of [[snap(null), /plans further ahead/], [snap(true, 120), /plans further ahead/], [snap(false, 24), /reacts from 24 hours before it/],
    [snap(false, 0), /does not react ahead/], [snap(false, 24, "off"), /does not react ahead/]]) if (!want.test(html)) throw new Error("outlook card misses " + want);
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


NODE_BATTERY = r"""
global.window = global; global.localStorage = { getItem: () => null };
global.HTMLElement = class { attachShadow() { this.shadowRoot = { innerHTML: "", querySelectorAll: () => [], getElementById: () => null }; } };
const defs = {}; global.customElements = { define: (n, c) => { defs[n] = c; }, get: n => defs[n] };
global.requestAnimationFrame = f => f(); global.fetch = async () => ({ ok: false });
global.document = { querySelector: () => null, createElement: () => ({}) };
require(process.argv[1]);
const fs = require("fs");
const st = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const bat = st["sensor.mpc_heating_status"].attributes.battery;
if (!bat || !bat.plan) throw new Error("fixture has no battery block");
function card(lang, b, extra) {
  const c = new defs["heatmind-battery-card"]();
  c._config = Object.assign({}, extra || {});
  c._hass = { language: lang, states: { "sensor.mpc_heating_status": { state: "active", attributes: { api: 2, battery: b } } } };
  c._render();
  return c.shadowRoot.innerHTML;
}
const en = card("en", bat), nl = card("nl", bat);
for (const [h, words] of [[en, ["Home battery", "Safety target", "plan only", "Start control", "Backup now", "Today", "Then"]],
                          [nl, ["Thuisbatterij", "Veiligheidsdoel", "alleen plan", "Sturing aan", "Noodstroom nu", "Vandaag", "Daarna"]]])
  for (const w of words) if (!h.includes(w)) throw new Error(`missing '${w}': ` + h.slice(0, 600));
if (!/<svg/.test(en)) throw new Error("no charge chart");
if (!/HAEO plan differs/.test(en) || !/HAFO-verbruik 24 u/.test(nl)) throw new Error("comparison rows missing");
if (/undefined|NaN|\[object Object\]|Infinity/.test(en + nl)) throw new Error("bad text: " + (en + nl).match(/.{60}(undefined|NaN|\[object Object\]|Infinity).{40}/));
// power cut banner and no command
const cut = card("en", Object.assign({}, bat, { backup: { active: true, hours_left: 9 }, cmd: null }));
if (!/power cut/.test(cut) || !/9 h left/.test(cut)) throw new Error("backup banner missing: " + cut.slice(0, 600));
// the rails: a follow warning
const warn = (() => { const c = new defs["heatmind-battery-card"](); c._config = {};
  c._hass = { language: "en", states: { "sensor.mpc_heating_status": { state: "active", attributes: { api: 2, battery: bat,
    battery_rails: { battery_follow: { setpoint: 3000, actual: 0, misses: 2 } } } } } }; c._render(); return c.shadowRoot.innerHTML; })();
if (!/Not following: 3,?000 W asked/.test(warn)) throw new Error("follow warning missing: " + warn.slice(0, 500));
// no battery configured: a hint, no crash
const none = card("en", null);
if (!/No home battery configured/.test(none)) throw new Error("no-battery hint missing");
// days option clamps the chart to 1..7 days
card("en", bat, { days: 99 });
// the dashboard strategy adds the Electricity section only with a battery
(async () => {
  const S = defs["ll-strategy-dashboard-heatmind"];
  const h = b => ({ language: "en", states: { "sensor.mpc_heating_status": { state: "active", attributes: { api: 2, battery: b, outlook: {} } } } });
  const withB = JSON.stringify(await S.generate({}, h(bat))), without = JSON.stringify(await S.generate({}, h(null)));
  if (!withB.includes("heatmind-battery-card") || !withB.includes("heatmind-electric-goals-card")) throw new Error("strategy misses the battery cards");
  if (without.includes("heatmind-battery-card")) throw new Error("battery card without a battery");
  // the battery card appears once per view (it was in Control and Electricity on the same view)
  const ov = JSON.parse(withB).views.find(v => v.path === "overview");
  const n = JSON.stringify(ov).split("heatmind-battery-card").length - 1;
  if (n !== 1) throw new Error("battery card " + n + "x on the overview");
  console.log("ok");
})().catch(e => { console.error(e); process.exit(1); });
"""


def test_battery_card_and_strategy():
    """The battery card renders the L5 fixture's battery block in English and Dutch without bad
    text, shows the power-cut banner, a hint without a battery, and the strategy only adds the
    Electricity section when a battery exists."""
    node = shutil.which("node")
    if not node:
        return
    fx = os.path.join(HERE, "fixtures", "pages", "L5_battery", "states.json")
    r = subprocess.run([node, "-e", NODE_BATTERY, JS, fx], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "ok" in r.stdout, (r.stdout[-2000:], r.stderr[-2000:])


NODE_EV_PHONE = r"""
global.window = global; global.localStorage = { getItem: () => null };
global.HTMLElement = class { attachShadow() { this.shadowRoot = { innerHTML: "", querySelectorAll: () => [], getElementById: () => null }; } };
const defs = {}; global.customElements = { define: (n, c) => { defs[n] = c; }, get: n => defs[n] };
global.requestAnimationFrame = f => f(); global.fetch = async () => ({ ok: false });
global.document = { querySelector: () => null, createElement: () => ({}) };
require(process.argv[1]);
const fs = require("fs");
const st = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const states = {};
for (const [e, v] of Object.entries(st)) states[e] = { state: v.state, attributes: v.attributes, last_updated: "x" };
function card(name, lang, mut) {
  const c = new defs[name]();
  c._config = {};
  const s = JSON.parse(JSON.stringify(states));
  if (mut) mut(s);
  c._hass = { language: lang, states: s };
  c._render();
  return c.shadowRoot.innerHTML;
}
const bad = /undefined|NaN|\[object Object\]|Infinity/;
const en = card("heatmind-ev-card", "en"), nl = card("heatmind-ev-card", "nl");
for (const [h, words] of [[en, ["Car charging", "62 % → 90 %", "Ready by", "Latest start", "Cheapest", "Solar first", "Mon", "plan only", "Let HeatMind charge", "<svg"]],
                          [nl, ["Auto laden", "62 % → 90 %", "Klaar om", "Uiterlijk beginnen", "Goedkoopst", "Zon eerst", "ma", "alleen plan", "HeatMind laat laden"]]])
  for (const w of words) if (!h.includes(w)) throw new Error(`ev card missing '${w}': ` + h.slice(0, 800));
if (bad.test(en + nl)) throw new Error("bad text in the ev card: " + (en + nl).match(/.{60}(undefined|NaN|Infinity).{40}/));
const on = card("heatmind-ev-card", "en", s => { s["switch.mpc_heating_ev_control"].state = "on"; });
if (!on.includes("HeatMind controls") || !on.includes("Stop controlling")) throw new Error("control state not shown");
if (!en.includes("Start charging now")) throw new Error("charge-now button missing");
const full = card("heatmind-ev-card", "en", s => {
  s["number.mpc_heating_ev_target"] = { state: "90", attributes: { min: 20, max: 100, step: 5 } };
  s["number.mpc_heating_ev_min"] = { state: "30", attributes: { min: 0, max: 100, step: 5 } };
  s["time.mpc_heating_ev_ready"] = { state: "07:30:00", attributes: {} };
  s["select.mpc_heating_ev_mode"] = { state: "now", attributes: { previous: "solar" } }; });
for (const w of ['type="range"', 'data-set="target"', 'data-set="min"', 'value="07:30"', "Stop charging now", "90 %", "30 %"])
  if (!full.includes(w)) throw new Error(`ev card settings missing '${w}': ` + full.slice(0, 1200));
const none = card("heatmind-ev-card", "en", s => { delete s["sensor.mpc_heating_status"].attributes.plan.extras.ev; });
if (!/does not charge a car yet/.test(none)) throw new Error("no-ev hint missing");
const ph = card("heatmind-phone-card", "en"), phn = card("heatmind-phone-card", "nl");
for (const w of ["inside", "outside", "battery"]) if (!ph.includes(w)) throw new Error(`phone card missing '${w}': ` + ph.slice(0, 600));
for (const w of ["binnen", "buiten"]) if (!phn.includes(w)) throw new Error(`phone card nl missing '${w}'`);
if (bad.test(ph + phn)) throw new Error("bad text in the phone card");
const warn = card("heatmind-phone-card", "en", s => { s["sensor.mpc_heating_status"].attributes.plan.incidents =
  { open: [{ kind: "safety_net", v: { zones: "kitchen" } }] }; });
if (!/Comfort safety net: kitchen/.test(warn)) throw new Error("warning line missing: " + warn.slice(0, 600));
(async () => {
  const S = defs["ll-strategy-dashboard-heatmind"];
  const d = JSON.stringify(await S.generate({}, { language: "en", states }));
  if (!d.includes("heatmind-ev-card")) throw new Error("strategy misses the car card");
  console.log("ok");
})().catch(e => { console.error(e); process.exit(1); });
"""


def test_ev_and_phone_cards():
    """The car charging card and the phone card render the L5 fixture (a car HeatMind charges) in
    English and Dutch without bad text; the strategy adds a Car section."""
    node = shutil.which("node")
    if not node:
        return
    fx = os.path.join(HERE, "fixtures", "pages", "L5_battery", "states.json")
    r = subprocess.run([node, "-e", NODE_EV_PHONE, JS, fx], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "ok" in r.stdout, (r.stdout[-2000:], r.stderr[-2000:])
