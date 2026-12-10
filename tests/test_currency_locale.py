"""Issue heatmind-dashboard#53: amounts must use the user's currency (from the energy price
sensor's unit_of_measurement, else HA's configured currency) and numbers must follow the page
locale - no hardcoded € and no hardcoded "," decimal separator in the rendering code.

The functional part runs the built bundle in node (skipped when node is absent); the static part
checks the page sources directly.

Run:  python3 -m pytest -q tests/test_currency_locale.py
"""
import os
import re
import shutil
import subprocess

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BUNDLE = os.path.join(ROOT, "heatmind-dashboard.js")

NODE_TEST = r"""
const fs = require("fs"), vm = require("vm");
const sandbox = {
  document: { documentElement: { lang: "en" }, querySelector: () => null,
              createElement: () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){} }),
              addEventListener(){} },
  localStorage: { getItem: () => null, setItem(){} }, navigator: { language: "en-GB" },
  customElements: { define(){}, get(){ return undefined; } }, console,
  HTMLElement: class {},
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(process.argv[2], "utf8"), sandbox);
const HM = sandbox.HM;
const fail = m => { console.error("FAIL: " + m); process.exit(1); };
// currency from the price sensor's unit, for any currency/unit spelling
const unitCases = [["£/kWh", "£"], ["$/kWh", "$"], ["CA$/kWh", "CA$"], ["EUR/kWh", "EUR"],
                   ["kr/kWh", "kr"], ["zł/kWh", "zł"], ["¥/kWh", "¥"]];
for (const [unit, exp] of unitCases) {
  const h = { locale: { language: "en-GB" }, config: {}, states: {
    "sensor.energy_price_today": { attributes: { unit_of_measurement: unit } } } };
  if (HM.cur(h) !== exp) fail("unit " + unit + " -> expected " + exp + ", got " + HM.cur(h));
}
// fallback: HA's configured currency, any ISO code -> the symbol Intl itself uses for it
for (const code of ["EUR", "GBP", "USD", "CAD", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "JPY", "AUD"]) {
  const h = { locale: { language: "en-GB" }, config: { currency: code }, states: {} };
  const exp = new Intl.NumberFormat("en-GB", { style: "currency", currency: code }).format(0).replace(/[\d\s.,\-]/g, "");
  if (HM.cur(h) !== exp) fail("currency " + code + " -> expected " + exp + ", got " + HM.cur(h));
}
// sensor unit wins over the configured currency
const h1 = { locale: { language: "en-GB" }, config: { currency: "EUR" }, states: {
  "sensor.energy_price_today": { attributes: { unit_of_measurement: "£/kWh" } } } };
if (HM.cur(h1) !== "£") fail("price sensor unit should win, got " + HM.cur(h1));
if (HM.cur({ locale: { language: "nl" }, states: {} }) !== "€") fail("fallback should be €");
if (HM.num(h1, 1234.5, 1) !== "1,234.5") fail("en-GB decimal point, got " + HM.num(h1, 1234.5, 1));
const hnl = { locale: { language: "nl-NL" }, states: {} };
if (HM.num(hnl, 1234.5, 1) !== "1.234,5") fail("nl-NL decimal comma, got " + HM.num(hnl, 1234.5, 1));
if (HM.money(h1, 12.5, 2) !== "£ 12.50") fail("money format, got " + HM.money(h1, 12.5, 2));
console.log("ok");
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="node not available")
def test_currency_and_locale_helpers_in_built_bundle(tmp_path):
    f = tmp_path / "t.js"
    f.write_text(NODE_TEST, encoding="utf-8")
    r = subprocess.run(["node", str(f), BUNDLE], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout
    assert "ok" in r.stdout


def test_pages_have_no_hardcoded_euro_in_render_code():
    """mpc.html may only keep € in comments, the CUR() fallback and Dutch translation-source
    strings (translated by i18n_table.js); house_overview keeps one € as the slot fallback marker."""
    src = open(os.path.join(ROOT, "www", "house", "mpc.html"), encoding="utf-8").read()
    for i, line in enumerate(src.splitlines(), 1):
        if "€" in line:
            s = line.strip()
            assert s.startswith("//") or 'return "€"' in s or s.startswith('"'), (i, s)
    assert "toLocaleString(LOC()" in src, "num() must format with the page locale"
    assert 'replace(".", ",")' not in src, "hardcoded comma decimal separator must be gone"
    cards = open(os.path.join(ROOT, "src", "10_status_cards.js"), encoding="utf-8").read()
    assert "€" not in cards, "cards must use HM.cur/HM.money"
    core = open(os.path.join(ROOT, "src", "00_core.js"), encoding="utf-8").read()
    assert "HM.cur = " in core and "HM.money = " in core


@pytest.mark.skipif(shutil.which("node") is None, reason="node not available")
def test_page_scripts_parse():
    """Every inline <script> of the two pages must be valid JS (node --check)."""
    import re
    import subprocess
    import tempfile
    for page in ("www/house/mpc.html", "www/house/house_overview.html"):
        src = open(os.path.join(ROOT, page), encoding="utf-8").read()
        scripts = re.findall(r"<script(?![^>]*src=)[^>]*>(.*?)</script>", src, re.S)
        assert scripts, page
        for i, s in enumerate(scripts):
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
                f.write(s)
                path = f.name
            try:
                r = subprocess.run(["node", "--check", path], capture_output=True, text=True, timeout=60)
                assert r.returncode == 0, f"{page} script {i}: {r.stderr}"
            finally:
                os.unlink(path)


def test_control_bar_translates_option_labels():
    src = open(os.path.join(ROOT, "www", "house", "huis_bediening.js"), encoding="utf-8").read()
    assert "const T = window.T || (v => v);" in src
    assert "b.dataset.opt = o;" in src, "pressed state must compare the raw option, not the translated label"
    assert "text: T(o)" in src
    table = open(os.path.join(ROOT, "www", "house", "i18n_table.js"), encoding="utf-8").read()
    for opt in ("Comfort", "Balans", "Zuinig", "Verwarmen", "Koelen", "Uit", "Auto"):
        assert f'"{opt}"' in table, f"i18n table missing option label {opt}"
