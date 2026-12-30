#!/usr/bin/env python3
"""Build heatmind-dashboard.js (the one file HACS serves):

  www/house/i18n_table.js   the NL->EN table, shared by the pages and the cards
  www/house/huis_data.js    what the pages and the cards know about the house: fetching, the heat source, its name
  src/*.js                  the cards, in file-name order (00_core first, 90_register last)
  + the pages embedded as window.__HEATMAMD_PAGES (tools/embed_pages.py)

Run:  python3 tools/build.py      (after any change in src/ or www/house/)
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import embed_pages  # noqa: E402


def main() -> None:
    parts = [(ROOT / "www" / "house" / f).read_text(encoding="utf-8") for f in ("i18n_table.js", "huis_data.js")]
    parts += [p.read_text(encoding="utf-8") for p in sorted((ROOT / "src").glob("*.js"))]
    (ROOT / "heatmind-dashboard.js").write_text("\n".join(parts), encoding="utf-8")
    embed_pages.main()


if __name__ == "__main__":
    main()
