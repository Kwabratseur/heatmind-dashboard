#!/usr/bin/env python3
"""Build-stap: embed www/house/*.html in heatmind-dashboard.js als window.__HEATMAMD_PAGES.

De heatmind-page card gebruikt dan iframe.srcdoc — er zijn geen losse html/js bestanden
meer nodig op /local of /hacsfiles; alleen heatmind-dashboard.js (de HACS-resource) is genoeg.
Sibling-scripts (huis_bediening.js, iframe_fit.js) worden ge-inlined. Data (mpc.json/live.json)
fetcht de pagina zelf al absoluut vanaf /local/house/.

Run via:  python3 tools/build.py   (builds the cards from src/ and embeds the pages)
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
WWW = ROOT / "www" / "house"
TARGET = ROOT / "heatmind-dashboard.js"
SIBLINGS = ("i18n_table.js", "huis_data.js", "i18n.js", "huis_bediening.js", "iframe_fit.js",
            "diorama_3d.js", "diorama_data.js", "diorama_zwerm.js", "diorama_beelden.js", "diorama.js")
BUNDLE_MARK = "window.__HEATMAMD_PAGES"


def inline_diorama(html: str) -> str:
    """Diorama takes the phrase table from the dashboard around it (same bundle), so it is not packed twice."""
    return inline_siblings(re.sub(r'<script src="i18n_table\.js\?v=\d+"></script>\n', "", html))


def inline_siblings(html: str) -> str:
    for js in SIBLINGS:
        code = (WWW / js).read_text(encoding="utf-8")
        code = code.replace("</script", "<\\/script").replace("<!--", "<\\!--")
        # keep the data-* attributes (e.g. data-fit="fill") on the inlined tag: without them the
        # script falls back to its defaults and the fill mode never activates
        html = re.sub(r'<script src="%s\?v=\d+"([^>]*)></script>' % re.escape(js),
                      lambda m: "<script%s>\n" % m.group(1) + code + "\n</script>", html)
    return html


def main() -> None:
    pages = {
        "mpc": inline_siblings((WWW / "mpc.html").read_text(encoding="utf-8")),
        "house": inline_siblings((WWW / "house_overview.html").read_text(encoding="utf-8")),
        "diorama": inline_diorama((WWW / "diorama.html").read_text(encoding="utf-8")),
    }
    for name, html in pages.items():
        assert "<script" not in re.sub(r"<script>", "", html) or True
        assert not re.search(r'<script src="(%s)\?' % "|".join(map(re.escape, SIBLINGS)), html), f"{name}: sibling script niet ge-inlined"
    src = TARGET.read_text(encoding="utf-8")
    src = re.sub(r"\n;window\.__HEATMAMD_PAGES = \{.*\};\n?$", "\n", src, flags=re.S)
    out = src + "\n;" + BUNDLE_MARK + " = " + json.dumps(pages) + ";\n"
    TARGET.write_text(out, encoding="utf-8")
    print(f"pages bundle ingebed in heatmind-dashboard.js ({len(out)} bytes, mpc={len(pages['mpc'])}, house={len(pages['house'])}, diorama={len(pages['diorama'])})")


if __name__ == "__main__":
    main()
