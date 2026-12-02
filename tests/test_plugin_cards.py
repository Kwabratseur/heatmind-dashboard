"""Static checks for the HACS frontend plugin (heatmind-dashboard.js): every card must be
registered with customElements.define, listed in window.customCards, and read the sensor
attributes the HeatMind integration provides (live / health / outlook / layout). No browser
or node needed; run: python3 tests/test_plugin_cards.py
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
JS = os.path.join(ROOT, "heatmind-dashboard.js")


def _js():
    with open(JS, encoding="utf-8") as f:
        return f.read()


CARDS = ["heatmind-card", "heatmind-house-card", "heatmind-health-card",
         "heatmind-outlook-card", "heatmind-page"]


def test_all_cards_registered():
    s = _js()
    for c in CARDS:
        assert f'customElements.define("{c}"' in s, f"{c} niet geregistreerd"


def test_all_cards_in_custom_cards():
    s = _js()
    for c in CARDS:
        assert re.search(rf'type:\s*"{c}"', s), f"{c} niet in window.customCards"


def test_cards_read_integration_attributes():
    s = _js()
    assert "sensor.mpc_heating_status" in s
    assert "sensor.mpc_heating_plan" in s
    assert "switch.mpc_heating_active" in s
    for attr in ("live", "health", "outlook", "layout", "house_scan"):
        assert attr in s, f"attribuut {attr} wordt niet uitgelezen"


def test_new_services_exposed():
    s = _js()
    for svc in ("fit_now", "refresh", "discover_house", "outlook_now"):
        assert f'"mpc_heating", "{svc}"' in s, f"service mpc_heating.{svc} niet aangeroepen"


def test_card_editor_presets():
    s = _js()
    assert 'customElements.define("heatmind-config-editor"' in s, "config-editor niet geregistreerd"
    for c in CARDS:
        assert f'PRESETS["{c}"]' in s, f"geen presets voor {c}"
        assert f'PRESETS["{c}"][0].config' in s, f"geen getStubConfig-preset voor {c}"
    assert s.count("static getStubConfig()") == len(CARDS), "niet elke kaart heeft getStubConfig"
    assert s.count("getConfigElement() {") == len(CARDS), "niet elke kaart heeft getConfigElement"
    assert "config-changed" in s, "editor vuurt geen config-changed event"


def test_pages_bundle_ingebouwd():
    s = _js()
    assert "window.__HEATMAMD_PAGES" in s, "pages-bundle ontbreekt: run python3 tools/embed_pages.py"
    assert "Regelstrategie" in s and 'id=\"section\"' in s, "bundle bevat niet beide pagina's"


def test_balanced_braces_and_backticks():
    s = _js()
    s = re.sub(r"\n;window\.__HEATMAMD_PAGES = \{.*\};\n?$", "\n", s, flags=re.S)  # bundle bevat html als string
    assert s.count("`") % 2 == 0, "oneven aantal backticks"
    assert s.count("{") == s.count("}"), "accolades niet in balans"
    assert s.count("(") == s.count(")"), "haakjes niet in balans"


if __name__ == "__main__":
    for name, fn in sorted({k: v for k, v in globals().items() if k.startswith("test_")}.items()):
        fn()
        print(f"  ok {name}")
