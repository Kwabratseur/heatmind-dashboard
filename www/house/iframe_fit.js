// Sizes the Home Assistant iframe card this page sits in (same origin, so the page can reach its own card).
//   data-fit="content"   the card grows and shrinks with the page: no scrolling inside the card, the dashboard scrolls
//   data-fit="fill"      like content, but never shorter than the visible page under the HA toolbar: the page's own
//                        background then fills the whole card, no empty block below it that varies with content
//   data-fit="viewport"  on desktop the card takes the drawing's natural height (data-ratio, plus the bars), capped
//                        at the visible height under the HA toolbar
// On phones (< 768 px) viewport mode uses bars + width × data-ratio-phone (the page scrolls). Outside HA this does nothing.
(function () {
  const script = document.currentScript || { dataset: {} };
  const mode = window.HM_VIEW ? "content" : (script.dataset.fit || "content");   // a single view in a card: as tall as its content
  const target = script.dataset.target;
  let last = 0, queued = false, shrinkSince = 0;
  function frame() { try { return window.frameElement; } catch (e) { return null; } }
  function measure(f) {
    if (mode === "viewport") {
      // a drawing that scales: as tall as its natural size (bars + width × ratio), but never taller than the
      // visible part of the screen under the HA toolbar, so it is neither letterboxed nor needs scrolling
      const phone = parent.innerWidth < 768;
      const ratio = parseFloat((phone ? script.dataset.ratioPhone : script.dataset.ratio) || (phone ? "1.2" : "0.6875"));
      const bars = [...document.querySelectorAll(script.dataset.bars || "#ctl, nav")]
        .reduce((s, e) => s + e.getBoundingClientRect().height, 0) + 16;
      if (phone) return Math.round(bars + f.clientWidth * ratio);   // phone: the page scrolls, drawing keeps its size
      const top = Math.min(Math.max(56, f.getBoundingClientRect().top), 120);
      const avail = parent.innerHeight - top - 16;
      return Math.round(Math.max(f.clientWidth * 0.4, Math.min(bars + f.clientWidth * ratio, avail)));
    }
    const el = (target && document.querySelector(target)) || document.body.firstElementChild || document.body;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const content = Math.ceil(r.height + parseFloat(cs.marginTop || 0) + parseFloat(cs.marginBottom || 0));
    if (mode === "fill") {
      // ALWAYS exactly the visible page height under the HA toolbar: the page background then fills the whole
      // card and the height never varies with content (profile switch, sliders, tab). Overflowing content
      // scrolls inside the iframe instead of growing the card and leaving a block below it.
      const top = Math.min(Math.max(56, f.getBoundingClientRect().top), 120);
      const avail = parent.innerHeight - top - 16;
      return Math.max(Math.round(avail), 320);
    }
    return content;
  }
  function fit() {
    queued = false;
    const f = frame();
    if (!f) return;
    const root = f.parentElement;                 // the card's wrapper that carries the aspect-ratio padding
    const h = measure(f);
    if (h < 0) {                                  // phone in viewport mode: back to the YAML aspect ratio
      if (last) { if (root) { root.style.paddingTop = root.dataset.fitPad || ""; root.style.height = ""; } f.style.height = ""; last = 0; }
      return;
    }
    if (!h || Math.abs(h - last) < 2) return;
    // grow at once, shrink only when the smaller height holds for a moment: a re-render briefly empties
    // a section (slider, tab switch, data refresh) and shrinking on that left a black block under the card
    if (h < last) {
      const now = Date.now();
      if (!shrinkSince) shrinkSince = now;
      if (now - shrinkSince < 1200) { setTimeout(soon, 400); return; }
    }
    shrinkSince = 0;
    last = h;
    if (root) {
      if (root.dataset.fitPad === undefined) root.dataset.fitPad = root.style.paddingTop;   // HA's aspect ratio
      root.style.paddingTop = "0"; root.style.height = h + "px";
    }
    f.style.height = h + "px";
  }
  function soon() { if (!queued) { queued = true; requestAnimationFrame(fit); } }
  addEventListener("load", soon);
  addEventListener("resize", soon);
  try { parent.addEventListener("resize", soon); } catch (e) {}
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(soon);
    const start = () => ro.observe((target && document.querySelector(target)) || document.body);
    document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
  }
  setInterval(soon, 2000);                         // cheap safety net (fonts, late data)
})();
