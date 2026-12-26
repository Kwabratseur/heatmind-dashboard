"""Somebody is home when a person or device says so, OR when the switch is on: the Home button of Control and House, the
card with who is home, and the row on the dashboard card. The same rule as moprecont.presence, on the live states."""
import json
import re

import pytest
from test_explain import _cards
from test_pages import BAD_TEXT, _open, browser  # noqa: F401  (fixture)

A, B, OWN, YOURS = "person.resident_1", "person.resident_2", "switch.mpc_heating_presence_override", "input_boolean.home"
SET = """([said, states]) => {
  const all = parent.document.querySelector("home-assistant").hass.states;
  for (const [e, s] of Object.entries(states)) all[e] = { entity_id: e, state: s, attributes: {} };
  if (window.D) D.presence = { ...D.presence, ...said };
  else all["sensor.mpc_heating_status"].attributes.presence = said;
}"""
#      who can tell, their states, the switch, the words (nl, en), pressed
CASES = [
    ([A, B], {A: "not_home", B: "home"}, "off", ("Aanwezig · gezien", "Home · detected"), False),
    ([A, B], {A: "not_home", B: "not_home"}, "on", ("Aanwezig · handmatig", "Home · by hand"), True),
    ([A, B], {A: "Work", B: "not_home"}, "off", ("Afwezig", "Away"), False),
    ([A, B], {A: "unknown", B: "unavailable"}, "off", ("Onbekend", "Unknown"), False),
    ([], {}, "on", ("Aanwezig", "Home"), True),
    ([], {}, "off", ("Afwezig", "Away"), False),
]


@pytest.mark.parametrize("lang", ["nl", "en"])
@pytest.mark.parametrize("page", ["mpc.html", "house_overview.html"])
def test_the_home_button(browser, page, lang):  # noqa: F811
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", page, lang)
    i = ["nl", "en"].index(lang)
    try:
        frame.wait_for_selector("#ctl button.sw", state="attached")
        buttons = [frame.locator(f"#ctl button[data-e='{OWN}']")] + ([frame.locator("#knop-presence")] if page.startswith("house") else [])
        for own in (OWN, YOURS):             # HeatMind's own switch, or the one chosen in the settings
            for who, states, switch, words, pressed in CASES:
                said = {"detectors": who, "override_entity": own, "present": None, "away_k": 2, "away_active": False}
                frame.evaluate(SET, [said, {**states, own: switch, **({OWN: "on"} if own == YOURS else {})}])
                now = frame.evaluate("() => { const n = HM_HOME(); return [T(n.text), n.on, n.entity, T(n.title)]; }")
                assert now[:3] == [words[i], pressed, own], (who, states, switch)
                assert not BAD_TEXT.search(now[3]) and (lang == "nl" or not re.search(r"\b(het|een|huis|kamers|graden)\b", now[3])), now
        # away for a while beats everything; a page of an older HeatMind follows the switch
        for said, words in (({"detectors": [A], "away_active": True}, ("Afwezig", "Away")), ({"detectors": None}, ("Aanwezig", "Home"))):
            frame.evaluate(SET, [{"override_entity": YOURS, "away_active": False, **said}, {A: "home", YOURS: "on"}])
            assert frame.evaluate("() => T(HM_HOME().text)") == words[i]
        # on the page: the words, whether it is pressed, and a click goes to the switch that counts
        who, states, switch, words, pressed = CASES[0]
        frame.evaluate(SET, [{"detectors": who, "away_active": False}, {**states, YOURS: switch}] if page == "mpc.html" else
                       [{"detectors": who, "away_active": False, "override_entity": YOURS}, {**states, YOURS: switch}])
        frame.wait_for_timeout(5300 if len(buttons) > 1 else 2300)           # the pages look every 2 and 5 seconds
        for b in buttons:
            assert (b.inner_text(), b.get_attribute("aria-pressed")) == (words[i], "false")
            b.click()
            assert frame.page.evaluate("() => window.calls").pop() == ["input_boolean", "toggle", {"entity_id": YOURS}]
        assert not problems, problems
    finally:
        ctx.close(), srv.shutdown()


@pytest.mark.parametrize("lang", ["nl", "en"])
def test_who_is_home_on_the_goals_page(browser, lang):  # noqa: F811
    ctx, srv, root, frame, problems = _open(browser, "L5_battery", "mpc.html", lang)
    try:
        frame.wait_for_selector("#views button.tab")
        frame.locator("#views button.tab").nth(3).click()
        for said, states, words in [
            ({"detectors": [A, B], "present": True, "by": "detected"}, {A: "home", B: "not_home", OWN: "off"},
             {"nl": ("wie het ziet\nresident_1: home, resident_2: not_home", f"schakelaar\n{OWN}: uit", "aanwezig (iemand is gezien)"),
              "en": ("who can tell\nresident_1: home, resident_2: not_home", f"switch\n{OWN}: off", "home (somebody was detected)")}),
            ({"detectors": [], "present": False, "by": "switch"}, {OWN: "off"},
             {"nl": ("geen telefoon of sensor: alleen de schakelaar telt", "afwezig (de schakelaar staat uit)"),
              "en": ("no phone or sensor: only the switch counts", "away (the switch is off)")}),
            ({"detectors": [A], "present": False, "by": "pattern"}, {A: "unknown", OWN: "off"},
             {"nl": ("afwezig (gewoonlijk op dit uur)",), "en": ("away (usual at this hour)",)}),
        ]:
            frame.evaluate(SET, [{"override_entity": OWN, **said}, states])
            frame.evaluate("() => renderGoals()")
            frame.wait_for_timeout(200)
            text = frame.locator("#presenceCard").inner_text()
            for w in words[lang]:
                assert w in text, (w, text)
            assert not BAD_TEXT.search(text), text
        assert not problems, problems
    finally:
        ctx.close(), srv.shutdown()


def test_the_dashboard_card_shows_the_switch_that_counts(browser):  # noqa: F811
    p = _cards(browser, "en")
    try:
        for own in (OWN, YOURS):
            rows = p.pg.evaluate("""([own, all]) => {
              const states = { [all[0]]: { state: "off", attributes: {} }, [all[1]]: { state: "off", attributes: {} },
                "sensor.mpc_heating_plan": { state: "ok", attributes: { presence: { override_entity: own } } } };
              const c = document.createElement("heatmind-control-card"); c.setConfig({}); c._hass = { states, language: "en" };
              return c._rows().filter(Boolean).filter(r => all.includes(r.entity)); }""", [own, [OWN, YOURS]])
            assert rows == [{"entity": own, "name": "Somebody is home (by hand)"}], json.dumps(rows)
    finally:
        p.close()
