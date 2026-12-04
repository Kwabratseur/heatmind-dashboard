// HeatMind dashboard language (nl / en).
//
// The pages are written in Dutch. In English this script translates every rendered text node and the
// title / aria-label / placeholder attributes in place, also after each re-render (MutationObserver),
// with the phrase table below: whole phrases first (longest first), then single words on word
// boundaries, so dynamic texts with numbers ("17 starts/dag") are covered by their fixed parts.
//
// Language: the user's Home Assistant profile language (hass.language), "nl*" -> Dutch, anything else
// -> English; a manual choice (the NL/EN button in the header) is remembered per browser.
(function () {
  const KEY = "heatmind_lang";
  function haLang() {
    try { return parent.document.querySelector("home-assistant").hass.language || ""; } catch (e) { return ""; }
  }
  function pick() {
    let v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    if (v === "nl" || v === "en") return v;
    const l = (haLang() || navigator.language || "nl").toLowerCase();
    return l.startsWith("nl") ? "nl" : "en";
  }
  const LANG = pick();
  window.HM_LANG = LANG;
  document.documentElement.lang = LANG;

  // phrase table: Dutch -> English (fixed parts of the page texts)
  const P = window.HM_I18N.P, TPL = window.HM_I18N.TPL;

  // NL / EN switch in the page header (or the control bar), remembered per browser
  function addSwitch() {
    const host = document.querySelector("header") || document.querySelector("#ctl .row") || document.body;
    if (!host || document.getElementById("hmLang")) return;
    const b = document.createElement("button");
    b.id = "hmLang"; b.className = "chip"; b.type = "button";
    b.textContent = LANG === "nl" ? "EN" : "NL";
    b.title = LANG === "nl" ? "Switch to English" : "Schakel naar Nederlands";
    b.style.marginLeft = "auto";
    b.addEventListener("click", () => window.HM_setLang(LANG === "nl" ? "en" : "nl"));
    host.appendChild(b);
  }
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", addSwitch) : addSwitch();
  if (LANG === "nl") { window.T = s => s; return; }
  const tr = window.HM_makeTr(P, TPL);
  window.T = tr;
  const ATTRS = ["title", "aria-label", "placeholder"];
  const done = new WeakMap();
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      const v = root.nodeValue;
      if (done.get(root) === v) return;
      const t = tr(v);
      if (t !== v) root.nodeValue = t;
      done.set(root, root.nodeValue);
      return;
    }
    if (root.nodeType !== 1 || root.tagName === "SCRIPT" || root.tagName === "STYLE") return;
    for (const a of ATTRS) if (root.hasAttribute && root.hasAttribute(a)) {
      const v = root.getAttribute(a), t = tr(v);
      if (t !== v) root.setAttribute(a, t);
    }
    for (const c of root.childNodes) walk(c);
  }
  let busy = false;
  const mo = new MutationObserver(muts => {
    if (busy) return;
    busy = true;
    try { for (const m of muts) { if (m.type === "characterData") walk(m.target); else m.addedNodes.forEach(walk); } }
    finally { busy = false; }
  });
  function start() {
    walk(document.body);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.title = tr(document.title);
  }
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();

// NL / EN switch (header button): remembered per browser, reloads the page
window.HM_setLang = function (l) {
  try { localStorage.setItem("heatmind_lang", l); } catch (e) {}
  location.reload();
};
