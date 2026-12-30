// "Explain every field": behind the same question mark as the tour. Point at a field, a button or a card (mouse), tap it
// (phone) or reach it with Tab (keyboard) and a card tells what it is, what it changes and what a sensible value is. While
// this is on, nothing on the page can be changed by accident. The texts live in one table, HM_HELP, filled by
// 62_help_texts.js for the pages and cards here and by HeatMind Lab for its own pages.
//
//   HM_HELP.add({ pages, area, view }, [[match, [title nl, en], [text nl, en], more], ...])
//     match, alternatives separated by " | ":
//       =              the label on the page is the title, in either language      =Label   the label on the page is this
//       @entity        a control of this entity (an * at the end: every entity that starts so)
//       ~regex         the label matches; for labels with a number or a name in them
//       %key           something in a drawing (Diorama)                            anything else is a CSS selector
//     more: { o: [[option nl, en, text nl, en], ...], go: 1 (it opens something), wide: 1 (only says what the area is), last: 1
//       (its selector counts only when the label is unknown), d: default }
//   HM_HELP.borrow(page, from)           on this page the controls (@entity) are explained as on that one
//   HM_HELP.lookup(doc, page, element)   what explains this element, or null
//   HM_HELP.find(doc, pages, text)       the rows of these pages that match, best first: [{ row, page }]
//   HM_TOUR.explain(doc, def, o)         turns it on; o.row shows one row at once, o.root keeps it to one card
//   HM_TOUR.together([[doc, def, o], ...])  a page inside a page: one card, in the page you point at, and they stop together
//   HM_TOUR.join(me, doc, def)           adds a page that opens while it is on
(function () {
  const { box, close, make, say, live, show, put, HAND } = window.HM_TOUR.parts, ROWS = [], cache = new WeakMap(); let added = 0;
  const flat = s => String(s || "").replace(/\s+/g, " ").replace(/[\s:●›…]+$/, "").trim().toLowerCase();
  function add({ pages, area, view }, rows) {
    added++; const P = pages ? [].concat(pages) : null;
    for (const [match, t, x, more] of rows) {
      const r = { P, area, view, t, x, css: [], ents: [], names: [], re: [], keys: [], ...more };
      for (const m of match.split(" | ")) { const c = m[0], v = m.slice(1); if (m === "=") r.names.push(...t); else if (c === "=") r.names.push(...(t.includes(v) ? t : [v])); else if (c === "@") r.ents.push(v); else if (c === "~") r.re.push(new RegExp(v, "i")); else if (c === "%") r.keys.push(v); else r.css.push(m); }
      ROWS.push(r);
    }
  }
  const lent1 = new Map(), copy = (r, page) => { const k = lent1.get(r) || lent1.set(r, {}).get(r); return k[page] = k[page] || { ...r, P: [page], area: null, view: null, css: [], names: [], re: [], keys: [], wide: 0 }; };
  const loans = {};                        // borrow("lab-research", "mpc"): there the controls of Home Assistant are explained as on the Control page
  const borrow = (page, from) => { (loans[page] = loans[page] || []).push(from); added++; };
  const T = doc => { const w = doc.defaultView, f = w && w.T; return typeof f === "function" ? f : v => v; };      // the page's own translator, so one Dutch label is enough
  function table(doc, page) {      // the rows of one page, ready to look things up
    const H = (doc.defaultView || window).HM_DATA || window.HM_DATA, heat = H && H.heat.type;      // the page knows best what heats this house
    const lang = doc.documentElement.lang, mine = cache.get(doc) || cache.set(doc, {}).get(doc), old = mine[page]; if (old && old.lang === lang && old.added === added && old.heat === heat) return old;
    const lent = (loans[page] || []).flatMap(f => ROWS.filter(r => r.ents.length && (!r.P || r.P.includes(f)))).map(r => copy(r, page)), rows = ROWS.filter(r => loans[page] ? r.P && r.P.includes(page) : !r.P || r.P.includes(page)).concat(lent).sort((a, b) => (a.area ? 0 : 1) - (b.area ? 0 : 1)), names = new Map(), ents = new Map(), keys = new Map(), t = T(doc), sw = H ? H.swap : v => v, put1 = (m, k, r) => { const l = m.get(k); if (!l) m.set(k, [r]); else if (!l.includes(r)) l.push(r); };
    for (const r of rows) { for (const n of r.names) for (const l of [n, t(n), sw(n), sw(t(n))]) put1(names, flat(l), r);      // what the page says instead of "heat pump" too
      const src = r.re0 = r.re0 || r.re; r.re = src.flatMap(x => { const other = sw(x.source); return other === x.source ? [x] : [x, new RegExp(other, "i")]; });
      for (const e of r.ents) put1(ents, e, r); for (const k of r.keys) put1(keys, k, r); }
    const me = { page, lang, added, heat, rows, names, ents, keys, css: rows.filter(r => r.css.length), re: rows.filter(r => r.re.length), stars: rows.filter(r => r.ents.some(e => e.endsWith("*"))) }; return mine[page] = me;
  }

  // ---------- what is this element about?
  const own = e => { let s = ""; for (const c of e.childNodes) if (c.nodeType === 3) s += c.nodeValue; return s; };
  const asked = e => e._config || (e.config && typeof e.config === "object" && e.config) || null;      // a row of Home Assistant's own cards: what it was asked to show
  const entity = e => { const c = asked(e), a = c && c.tap_action; return (e.dataset && e.dataset.e) || (c && typeof c.entity === "string" && c.entity) || (a && typeof a.perform_action === "string" && a.perform_action) || ""; };
  const BYROW = /^(ptabK|phist)$/;      // in these tables the row says what a number is, in the others the column does
  const HEADS = ":scope>h1,:scope>h2,:scope>h3,:scope>h4,:scope>label,:scope>time,:scope>.lab,:scope>.nm,:scope>.top>h3,:scope>.head>.title,:scope>dt,:scope>th:first-child,:scope>summary,:scope>span:first-child,:scope>b:first-child";
  function names(e) {
    const out = [], say1 = s => { const f = flat(s); if (f && !out.includes(f)) out.push(f.slice(0, 160)); }, tag = e.tagName, up = e.parentElement, before = e.previousElementSibling;
    if (tag === "TD") { const row = e.parentElement, tab = e.closest("table"), i = [...row.children].indexOf(e); if (i === 0 || (tab && (BYROW.test(tab.id) || !tab.querySelector("th")))) { const c = row.children[0]; say1(own(c) || c.textContent); } if (i === 0) say1(own(e) || e.textContent); const h = tab && tab.querySelector("tr"), th = h && h.children[i]; if (th && th.tagName === "TH") say1(own(th) || th.textContent); return out; }
    if (tag === "DD") { let q = before; while (q && q.tagName !== "DT") q = q.previousElementSibling; if (q) say1(q.textContent); return out; }
    if (before && up && (up.classList.contains("kvt") || up.classList.contains("kv")) && [...up.children].indexOf(e) % 2) { say1(own(before) || before.textContent); return out; }
    if (before && up && up.id === "terms" && tag !== "SPAN") { let q = before; while (q && q.tagName !== "SPAN") q = q.previousElementSibling; if (q) say1(q.textContent); return out; }
    const tile = up && up.matches(".cijfers,#feiten") && e.querySelector(":scope>span"); if (tile) say1(own(tile));      // a large number with its name below
    const c = asked(e); if (c) { say1(c.name); say1(c.label); }
    say1(own(e)); if (e.childElementCount < 6) say1(e.textContent); if (e.getAttribute) say1(e.getAttribute("aria-label")); const h = e.querySelector(HEADS); if (h) { say1(own(h)); say1(h.textContent); } return out;
  }
  const inside = (r, e) => !r.area || !!e.closest(r.area);
  const entRow = (tb, n, e) => { const l = tb.ents.get(n); return l ? l.find(q => inside(q, e)) || l[0] : tb.stars.find(q => q.ents.some(s => s.endsWith("*") && n.startsWith(s.slice(0, -1)))) || null; };
  function hit(tb, e) {      // [row, how]: by entity, by selector or by what it says
    const n = entity(e), en = n && entRow(tb, n, e); if (en) return [en, "entity"]; const css = last => tb.css.find(r => !!r.last === last && inside(r, e) && r.css.some(s => e.matches(s))), c = css(false); if (c) return [c, "css"];
    for (const s of names(e)) { const r = (tb.names.get(s) || []).find(q => inside(q, e)) || tb.re.find(q => inside(q, e) && q.re.some(x => x.test(s))); if (r) return [r, "name"]; }
    const d = css(true); return d ? [d, "css"] : null;
  }
  const parent = e => e.parentElement || (e.getRootNode && e.getRootNode().host) || null;
  const option = (doc, row, opt) => { const f = flat(opt), t = T(doc); return row.o && f ? row.o.find(q => [q[0], q[1], t(q[0])].some(n => flat(n) === f)) || null : null; };
  function lookup(doc, page, from) {      // the closest thing around it that the table knows
    const tb = table(doc, page), first = from && from.nodeType === 3 ? from.parentElement : from; let opt = "", ctl = null, near = null; const go = e => e && e.nodeType === 1 && e !== doc.body;
    for (let e = first; go(e) && !near; e = parent(e)) if (entity(e) && entRow(tb, entity(e), e)) near = e;
    for (let e = first, within = !!near; go(e); e = parent(e)) {
      if (e === near) within = false; if (!ctl && /^(BUTTON|SELECT|OPTION)$/.test(e.tagName)) { ctl = e; opt = e.tagName === "SELECT" ? "" : e.dataset.opt || e.dataset.o || own(e).trim() || e.textContent.trim(); }
      const h = hit(tb, e); if (!h || (within && h[1] === "name")) continue;      // inside a control its entity knows best: "Ready at" is said of the car and of the water
      if (e === ctl && h[1] === "name") for (let u = parent(e), i = 0; go(u) && i < 5; u = parent(u), i++) { const q = hit(tb, u), o = q && option(doc, q[0], opt); if (o) return { row: q[0], el: u, opt: o, from }; if (q) break; }      // one of several choices
      return { row: h[0], el: e, opt: option(doc, h[0], opt), from };
    }
    return null;
  }
  const viewOf = (r, page) => r.view && typeof r.view === "object" ? r.view[page] : r.view;      // which tab shows it
  const seen = e => { const r = e.getBoundingClientRect(), s = e.ownerDocument.defaultView.getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"; };
  function locate(doc, page, row, root) {  // where the page (or the card) shows this row, or null
    const tb = table(doc, page), base = root ? root.shadowRoot || root : doc, scope = row.area ? [...base.querySelectorAll(row.area)] : [root ? base : doc.body], pick = sel => scope.flatMap(a => [...a.querySelectorAll(sel)]), is = e => { const h = hit(tb, e); return !!h && h[0] === row; }, good = l => l.find(e => seen(e) && is(e)) || null;
    if (row.ents.length) { const e = good(pick("[data-e]")); if (e) return e; }
    for (const s of row.css) { const e = [...base.querySelectorAll(s)].find(q => seen(q) && inside(row, q)); if (e) return e; }
    return row.names.length || row.re.length ? good(pick("h1,h2,h3,h4,label,time,dt,th,summary,button,.goalrow,.card,section,span,b,td,p" + (root ? ",div" : ""))) : null;
  }
  const unfold = (doc, page, row) => { const tb = table(doc, page), f = e => { const h = hit(tb, e); return h && h[0] === row; }; for (const e of doc.querySelectorAll("details:not([open]) :is(label,th,h3,summary,input,select)")) if (f(e)) for (let d = e.closest("details:not([open])"); d; d = d.parentElement.closest("details:not([open])")) d.open = true; };      // a folded part opens when you look something up in it
  const words = s => flat(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const search = (doc, page, q) => find(doc, page, q).map(f => f.row);
  function find(doc, pages, q) {           // the title counts more than the text, and the start of a word more than the middle
    const L = say(doc), list = words(q).split(" ").filter(Boolean); if (!list.length) return [];
    return [].concat(pages).flatMap(page => table(doc, page).rows.filter(r => !r.wide && !r.keys.length).map(row => ({ r: row, page }))).map(({ r, page }) => { const t = words(L(...r.t)), x = words(L(...r.x) + " " + (r.o || []).map(o => L(o[0], o[1])).join(" ")); let n = 0; for (const w of list) { const s = (` ${t}`.includes(` ${w}`) ? 6 : t.includes(w) ? 4 : 0) + (` ${x}`.includes(` ${w}`) ? 2 : x.includes(w) ? 1 : 0); if (!s) return null; n += s; } return { r, page, n: n - t.length / 100 }; }).filter(Boolean).sort((a, b) => b.n - a.n).filter((q, i, l) => l.findIndex(p => L(...p.r.t) === L(...q.r.t)) === i).slice(0, 8).map(q => ({ row: q.r, page: q.page }));
  }

  // ---------- the live value of a control, from Home Assistant itself
  const hass = doc => { for (let w = doc.defaultView, i = 0; w && i < 4; i++) { try { const h = w.document.querySelector("home-assistant"); if (h && h.hass) return h.hass; } catch (e) { return null; } if (w === w.parent) break; w = w.parent; } return null; };
  function facts(doc, found) {
    const L = say(doc), id = entity(found.el) || found.row.ents.find(e => !e.endsWith("*")); if (!id) return null; const h = doc.hmPlain ? null : hass(doc), s = h && h.states && h.states[id], a = (s && s.attributes) || {}, u = a.unit_of_measurement ? " " + a.unit_of_measurement : "", d = found.row.d, bits = [], dom = id.split(".")[0];
    const nr = v => Number(v).toLocaleString(L("nl-NL", "en-GB"), { maximumFractionDigits: 3 }), val = v => dom === "number" ? nr(v) + u : v === "on" ? L("aan", "on") : v === "off" ? L("uit", "off") : dom === "time" ? String(v).slice(0, 5) : (o => o ? L(o[0], o[1]) : String(v))((found.row.o || []).find(q => q[4] === v || q[0] === v));
    if (s && !["unknown", "unavailable"].includes(s.state)) bits.push(`${L("Nu", "Now")} ${val(s.state)}`); if (dom === "number" && a.min != null && a.max != null) bits.push(`${L("van", "from")} ${nr(a.min)} ${L("tot", "to")} ${nr(a.max)}${u}`); if (d !== undefined) bits.push(`${L("begint op", "starts at")} ${val(d)}`);
    return [bits.join(" · "), id];
  }

  const firm = s => s.replace(/(\d) (%|°C|kWh|kW|W|ppm)(?![a-z])/g, "$1\u00a0$2");      // a number stays with its unit

  // ---------- the mode
  function explain(doc, def, o = {}) {
    const L = say(doc), w = doc.defaultView, me = box(doc, def), page = def.help, root = o.root || null, touch = w.matchMedia("(pointer:coarse)").matches, tips = []; let cur = null, timer = 0, last = null, pass = false, down = null;
    me.explain = true; me.root = root; me.free = true; me.wide = 350; doc.documentElement.classList.add("hm-wat"); const css = make(doc, "style", { text: "html.hm-wat,html.hm-wat *{cursor:help!important}" }); if (!root) doc.head.append(css); if (def.asking) def.asking(doc, true);
    const ours = e => { const p = e.composedPath(); return p.includes(me.host) || pass || (root && !p.includes(root)); }, mark = def.mark || (() => null);
    const quiet = e => { for (let q = e; q && q.nodeType === 1; q = parent(q)) if (q.title) { tips.push([q, q.title]); q.removeAttribute("title"); } };      // the browser's own yellow tip would lie over the card
    const back = () => { for (const [e, t] of tips.splice(0)) if (!e.title) e.title = t; };
    const at = () => { const c = cur; if (!c) return null; if (c.rect) return { getBoundingClientRect: () => c.rect }; if (!c.el.isConnected || !seen(c.el)) { const e = locate(doc, page, c.row, root); if (e) c.el = e; } const f = /^(INPUT|SELECT)$/.test(c.el.tagName) && c.el.closest("label"); return f && f.getBoundingClientRect().width < 560 ? f : c.el.isConnected || !root ? c.el : root; };      // the ring goes round a field with its label
    function tell(found, how) {
      if (!found) return; if (cur && !me.hush && found.row === cur.row && found.opt === cur.opt && found.el === cur.el) return; cur = found; const r = found.row, f = facts(doc, found), open = r.go && found.el && (found.el.matches("button,a,summary,[role=button],[role=tab]") ? found.el : found.el.querySelector("button,a,summary"));
      const kids = [me.shut(), make(doc, "h2", { text: L(...r.t) }), make(doc, "p", { text: firm(L(...r.x)) })];
      if (found.opt) kids.push(make(doc, "p", { class: "keus" }, make(doc, "b", { text: L(found.opt[0], found.opt[1]) + ": " }), firm(L(found.opt[2], found.opt[3]))));
      else if (r.o) kids.push(make(doc, "ul", {}, ...r.o.map(q => make(doc, "li", {}, make(doc, "b", { text: L(q[0], q[1]) + ": " }), firm(L(q[2], q[3]))))));
      if (f && f[0]) kids.push(make(doc, "p", { class: "feit", text: f[0] })); if (f) kids.push(make(doc, "p", { class: "id", text: f[1] })); if (found.gone) kids.push(make(doc, "p", { class: "feit", text: r.view && typeof r.view === "object" && !r.view[page] ? L("Je vindt dit op de pagina Regeling.", "You find this on the Control page.") : L("Dit staat nu niet op de pagina: het hoort bij iets wat dit huis niet heeft, of het staat uit.", "This is not on the page now: it belongs to something this house does not have, or it is switched off.") }));
      if (open) kids.push(make(doc, "div", { class: "rij" }, make(doc, "button", { type: "button", class: "eerst", text: L("Ga erheen", "Go there"), onclick: () => { me.pinned = false; pass = true; try { open.click(); } finally { pass = false; } } })));
      me.bare = me.hush = false; for (const p of me.peers || []) { p.pinned = false; hush(p); } me.card.replaceChildren(...kids); me.card.setAttribute("aria-label", L(...r.t)); me.at = at; put(me); me.card.scrollTop = 0; if (how !== "hover") me.card.scrollIntoView({ block: "nearest" });
    }
    const find = (x, y, e) => { if (def.what && e && e.matches && e.matches(def.canvas)) { const q = def.what(doc, x, y, (from, key) => from ? lookup(doc, page, from) : (r => r && { row: r })((table(doc, page).keys.get(key) || [])[0])); if (q) return q.el ? q : { ...q, el: e, rect: { left: x - 14, top: y - 14, right: x + 14, bottom: y + 14, width: 28, height: 28 } }; } return lookup(doc, page, e); };
    const target = e => e.composedPath()[0];
    const on = {
      pointermove: e => { if (e.pointerType !== "mouse" || ours(e) || me.pinned || (me.peers || []).some(p => p.pinned) || e.buttons) return; const t = target(e); if (t === last && !(t.matches && def.canvas && t.matches(def.canvas))) return; last = t; quiet(t); w.clearTimeout(timer); timer = w.setTimeout(() => { if (live.get(doc) === me) tell(find(e.clientX, e.clientY, t), "hover"); }, cur ? 130 : 0); },
      pointerdown: e => { if (ours(e)) return; down = [e.clientX, e.clientY]; hold(e); },
      pointerup: e => { if (ours(e)) return; hold(e); if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; if (mark(doc) && e.composedPath().includes(mark(doc))) return; const f = find(e.clientX, e.clientY, target(e)); w.clearTimeout(timer); if (f) { me.pinned = e.pointerType === "mouse" && !(me.pinned && cur && f.row === cur.row); tell(f, "tap"); } },
      touchstart: e => { if (!ours(e) && target(e).matches && target(e).matches("input,select,textarea")) { e.preventDefault(); e.stopImmediatePropagation(); } },
      focusin: e => { if (!ours(e)) { me.pinned = false; tell(lookup(doc, page, target(e)), "key"); } },
      keydown: e => { if (ours(e) || ["Escape", "Tab", "Shift"].includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return; if ((e.key === "Enter" || e.key === " ") && cur && cur.row.go) { const b = me.card.querySelector(".eerst"); if (b) b.click(); } if (!/^(Arrow|Page|Home|End)/.test(e.key) || /^(INPUT|SELECT)$/.test(target(e).tagName) || def.canvas) { e.preventDefault(); e.stopImmediatePropagation(); } },
    };
    const hold = e => { if (ours(e) || (def.canvas && target(e).matches && target(e).matches(def.canvas))) return; e.stopImmediatePropagation(); if (e.type !== "pointerdown" && e.type !== "pointerup" && e.cancelable) e.preventDefault(); };
    const stop = e => { if (ours(e)) return; const b = mark(doc); if (e.type === "click" && b && e.composedPath().includes(b)) { e.preventDefault(); e.stopImmediatePropagation(); return close(doc); } hold(e); };
    for (const t of ["click", "dblclick", "mousedown", "mouseup", "change", "input"]) on[t] = stop;
    const where = root || w; for (const [t, f] of Object.entries(on)) where.addEventListener(t, f, { capture: true, passive: false });
    me.stopped = () => { w.clearTimeout(timer); for (const [t, f] of Object.entries(on)) where.removeEventListener(t, f, { capture: true }); css.remove(); for (const p of me.peers || []) if (live.get(p.doc) === p) { p.peers = null; try { close(p.doc); } catch (e) { /* that page is gone */ } } doc.documentElement.classList.remove("hm-wat"); back(); if (def.asking) def.asking(doc, false); };
    const start = () => { me.bare = true; me.at = () => mark(doc); me.card.replaceChildren(me.shut(), make(doc, "h2", { text: touch ? L("Tik iets aan", "Tap anything") : L("Wijs iets aan", "Point at anything") }), make(doc, "p", { text: L("Een veld, een knop, een lijn in een grafiek: hier lees je wat het is, wat het verandert en wat een goede waarde is.", "A field, a button, a line in a chart: this card tells what it is, what it changes and what a sensible value is.") }), make(doc, "p", { id: "doe", html: HAND }, make(doc, "span", { text: L("Knoppen doen nu even niets. Sluit de uitleg en alles werkt weer.", "Buttons do nothing for now. Close this and everything works again.") }))); put(me); me.card.focus({ preventScroll: true }); };
    if (o.row) { tell({ row: o.row, el: doc.body }, "find"); me.at = () => mark(doc); me.bare = true; put(me); const go = n => { const e = locate(doc, page, o.row); if (!e && n) return w.setTimeout(() => go(n - 1), 350); if (e) { show(me, () => e, true); me.pinned = !touch; tell({ row: o.row, el: e }, "find"); } else { tell({ row: o.row, el: doc.body, gone: true }, "find"); me.at = () => mark(doc); me.bare = true; put(me); } }; const to = viewOf(o.row, page); if (to && def.view) { pass = true; try { def.view(to)(doc); } finally { pass = false; } } unfold(doc, page, o.row); go(2); } else start(); if (o.quiet) hush(me);
    return me;
  }
  const hush = me => { me.hush = true; try { put(me); } catch (e) { /* that page is gone */ } };
  function join(me, doc, def) { const all = [me, ...(me.peers || [])], m = explain(doc, def, { quiet: true }); for (const x of all) x.peers = [...(x.peers || []), m]; m.peers = all; return m; }
  function together([[doc, def, o], ...rest]) { const me = explain(doc, def, o); for (const [d, f] of rest) join(me, d, f); return me; }
  // the cards on your own dashboard have their own small ?, which explains that card alone
  function card(root, button) { const doc = root.ownerDocument, me = window.HM_TOUR.open(doc); if (me && me.root === root) close(doc); else explain(doc, { help: "cards", mark: button }, { root }); }
  window.HM_HELP = { add, borrow, lookup, locate, search, find, rows: page => ROWS.filter(r => !page || !r.P || r.P.includes(page)), names };
  Object.assign(window.HM_TOUR, { explain, together, join, card });
})();
