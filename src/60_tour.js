// Guided tours and "where do I find..." for every HeatMind page: a ring round the control it is about, a card beside it, and
// the page really does what the card says. One copy, here in the bundle; the page card (and HeatMind Lab) attach it to the
// page in their frame, so it also works on the house page that HeatMind generates itself.
//
//   HM_TOUR.attach(doc, page)     adds the ? button with the menu to a page ("diorama", "mpc" or "house")
//   HM_TOUR.menu(doc, def)        opens the menu of a definition; HM_TOUR.run(doc, def, steps) runs steps
//   doc.hmLang: the language of the reader, when the page itself is in another one
//   definition: { title, invite, tour: [steps], extra: [[name, fn]], asks: [[question, [steps]]], lists: [[title, [[name, more, fn]]]], place, start, end }
//   step: { at, t, x, run, leave, want, hint }     at = selector or function; run does it; want() is true once the user did it
(function () {
  const CSS = `:host{all:initial;position:absolute;left:0;top:0;width:0;height:0;z-index:2147483000;font:400 15px/1.45 Figtree,Roboto,"Segoe UI",system-ui,sans-serif;color:#f8f0e2;color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}
#ring{position:absolute;left:0;top:0;border:3px solid #ff8a5c;border-radius:14px;pointer-events:none;box-shadow:0 0 0 4px rgba(255,138,92,.28);transition:transform .25s,width .25s,height .25s;animation:hm-adem 1.6s ease-in-out infinite}
@keyframes hm-adem{50%{box-shadow:0 0 0 9px rgba(255,138,92,.12)}}
#kaart{position:absolute;left:0;top:0;background:#0f2b2d;border:1px solid rgba(246,236,220,.22);border-radius:16px;box-shadow:0 10px 36px rgba(4,14,16,.55);padding:14px 16px 12px;transition:transform .25s;overflow-y:auto;overscroll-behavior:contain}
#kaart:focus{outline:none}h2{margin:0 34px 4px 0;font-size:18px;line-height:1.25;font-weight:700;text-wrap:balance}h3{margin:14px 0 4px;font-size:14px;font-weight:700;color:#b9cbc6}p{margin:0;max-width:62ch}
#doe{margin-top:8px;color:#ffc874;font-weight:600;display:flex;gap:8px;align-items:flex-start}#doe svg{width:20px;height:20px;flex:none;margin-top:1px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}#doe.klaar{color:#9fe0b4}
#voet{display:flex;align-items:center;gap:8px;margin-top:12px}#voet span{color:#b9cbc6;font-size:14px;margin-right:auto;font-variant-numeric:tabular-nums}
button{font:inherit;color:inherit;border:0;border-radius:11px;min-height:44px;padding:0 14px;background:#214b4c;cursor:pointer;touch-action:manipulation}button.eerst{background:#ff8a5c;color:#2b120a;font-weight:700}button:focus-visible{outline:3px solid #ff8a5c;outline-offset:2px}button.eerst:focus-visible{outline-color:#f8f0e2}
#dicht{position:absolute;right:6px;top:6px;width:40px;min-height:40px;padding:0;background:none;display:grid;place-items:center}#dicht svg{width:18px;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;fill:none}
.keus{margin-top:8px;padding:8px 10px;border-radius:10px;background:#214b4c}ul{margin:8px 0 0;padding:0;list-style:none;display:grid;gap:5px;font-size:14px}.feit{margin-top:8px;color:#ffc874;font-variant-numeric:tabular-nums}.id{margin-top:2px;font-size:13px;color:#b9cbc6;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}
#zoek{font:inherit;font-size:16px;color:inherit;width:100%;min-height:44px;margin-top:8px;padding:0 14px;border:1px solid rgba(246,236,220,.3);border-radius:11px;background:#0a2224}#zoek::placeholder{color:#b9cbc6;opacity:1}#zoek:focus-visible{outline:3px solid #ff8a5c;outline-offset:1px}
.lijst{display:grid;gap:6px;margin-top:8px}.lijst button{text-align:left;padding:9px 14px;line-height:1.3}.lijst button small{display:block;color:#b9cbc6;font-size:14px;margin-top:2px}.lijst button.eerst small{color:#4a2415}.rij{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.rij button{flex:1 1 auto}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>', HAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const nl = d => String(d.hmLang || d.documentElement.lang || "").toLowerCase().startsWith("nl"), say = d => { const w = d.defaultView, H = w && w.HM_DATA || window.HM_DATA; return (a, b) => H ? H.swap(nl(d) ? a : b, nl(d) ? "nl" : "en") : nl(d) ? a : b; };
  const live = new WeakMap();      // document -> what is open there

  // the card: one per document, in its own shadow root so page styles and the page translator stay out
  function box(doc, def) {
    close(doc); const w = doc.defaultView, host = doc.createElement("div"); host.id = "hm-tour"; const R = host.attachShadow({ mode: "open" });
    R.innerHTML = `<style>${CSS}</style><div id="ring" hidden></div><div id="kaart" role="dialog" aria-live="polite" tabindex="-1"></div>`; doc.body.append(host);
    const card = R.getElementById("kaart"), ring = R.getElementById("ring"), me = { doc, def, card, ring, at: null, host, stopped: null, shut: () => shut(me) };
    R.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") close(doc); });
    me.esc = e => { if (e.key === "Escape") { e.stopPropagation(); close(doc); } }; w.addEventListener("keydown", me.esc, true);
    me.timer = w.setInterval(() => put(me), 160); w.addEventListener("resize", me.size = () => put(me)); live.set(doc, me); return me;
  }
  function close(doc) {
    const me = live.get(doc); if (!me) return; live.delete(doc); const w = doc.defaultView; if (w) { w.clearInterval(me.timer); w.removeEventListener("resize", me.size); w.removeEventListener("keydown", me.esc, true); }
    me.host.remove(); if (me.stopped) me.stopped();
  }
  const find = (doc, at) => { const e = typeof at === "function" ? at(doc) : at ? doc.querySelector(at) : null; if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? e : null; };
  function put(me) {                 // where the ring and the card go; again and again, because pages rebuild themselves
    const { doc, card, ring, def } = me, w = doc.defaultView, root = doc.documentElement; if (!w || !card.isConnected) return;
    const W = root.clientWidth, sx = w.scrollX, sy = w.scrollY, tall = Math.max(root.scrollHeight, doc.body.scrollHeight), still = tall <= w.innerHeight + 4, H = still ? w.innerHeight : tall;
    const e = find(doc, me.at), b = e && e.getBoundingClientRect(), r = b && { l: b.left + sx, t: b.top + sy, r: b.right + sx, b: b.bottom + sy, w: b.width, h: b.height };
    card.style.width = Math.min(W - 24, me.wide || 350) + "px"; card.style.maxHeight = Math.min(still ? H - 24 : 620, 720) + "px";
    card.style.visibility = me.hush ? "hidden" : ""; ring.hidden = !r || !!me.bare || !!me.hush; if (r) { const m = 5, L = Math.max(2, r.l - m), T = Math.max(2, r.t - m); ring.style.width = Math.min(W - 2, r.r + m) - L + "px"; ring.style.height = Math.min(H - 2, r.b + m) - T + "px"; ring.style.transform = `translate(${L}px,${T}px)`; }
    const cw = card.offsetWidth, ch = card.offsetHeight, own = def.place && !me.free && def.place(doc, { w: cw, h: ch, W, H, r, card: me }); let x, y;
    if (own) [x, y] = own;
    else if (!r) { x = (W - cw) / 2; y = still ? (H - ch) / 2 : sy + 16; }
    else {
      const big = r.h > Math.min(H, 900) * .5, room = r.b + 14 + ch <= H - 8;
      x = r.l + r.w / 2 - cw / 2; if (big) { const beside = r.r + 14 + cw < W ? r.r + 14 : r.l - 14 - cw >= 8 ? r.l - 14 - cw : r.r - cw - 14; x = beside; y = r.t + 14; } else if (room) y = r.b + 14; else if (r.t - 14 - ch >= 8) y = r.t - 14 - ch; else { y = r.t; x = r.r + 14 + cw < W ? r.r + 14 : r.l - 14 - cw; }
    }
    x = Math.max(12, Math.min(W - cw - 12, x)); y = Math.max(8, Math.min(H - ch - 8, y)); card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    if (me.watch) me.watch();
  }
  const make = (doc, tag, a = {}, ...kids) => { const n = doc.createElement(tag); for (const [k, v] of Object.entries(a)) if (k.startsWith("on")) n[k] = v; else if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else n.setAttribute(k, v); n.append(...kids.filter(Boolean)); return n; };
  const shut = me => make(me.doc, "button", { type: "button", id: "dicht", "aria-label": say(me.doc)("Sluiten", "Close"), html: CROSS, onclick: () => close(me.doc) });
  const longer = d => { try { const f = d.defaultView.frameElement; return !!f && f.getBoundingClientRect().height > f.ownerDocument.defaultView.innerHeight; } catch (e) { return false; } };      // a frame as long as its page: the window around it scrolls
  const show = (me, at, scroll) => { me.at = at; const e = find(me.doc, at); if (e && scroll) try { const r = e.getBoundingClientRect(), H = me.doc.defaultView.innerHeight, seen = r.top >= 0 && r.bottom <= H && !longer(me.doc); e.scrollIntoView({ block: seen ? "nearest" : r.height > 500 ? "start" : "center", inline: "nearest", behavior: "smooth" }); } catch (x) { /* old browser */ } put(me); me.card.scrollTop = 0; if (e && scroll) me.doc.defaultView.setTimeout(() => { if (me.at === at && me.card.isConnected) me.card.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 520); };

  // ---------- steps, one by one
  function run(doc, def, steps, from = 0) {
    const L = say(doc), me = box(doc, def), list = steps.filter(s => !s.if || s.if(doc)); let k = -1, done = false; if (def.start) def.start(doc);
    const leave = () => { const s = list[k]; if (s && s.leave) try { s.leave(doc); } catch (e) { /* the page changed meanwhile */ } };
    me.stopped = () => { leave(); if (def.end) def.end(doc); };
    const go = n => {
      if (n < 0) return; if (n >= list.length) return close(doc); leave(); k = n; done = false; const s = list[k]; me.step = s; if (s.run) try { s.run(doc); } catch (e) { /* the page changed meanwhile */ }
      const tip = typeof s.hint === "function" ? s.hint(doc) : s.hint, hint = tip ? make(doc, "p", { id: "doe", html: HAND }, make(doc, "span", { text: L(...tip) })) : null, last = k === list.length - 1;
      const next = make(doc, "button", { type: "button", id: "verder", class: "eerst", text: last ? L("Klaar", "Done") : s.want ? L("Overslaan", "Skip") : L("Volgende", "Next"), onclick: () => go(k + 1) });
      me.card.replaceChildren(shut(me), make(doc, "h2", { text: L(...s.t) }), make(doc, "p", { text: L(...s.x) }), hint || "", make(doc, "div", { id: "voet" }, list.length > 1 ? make(doc, "span", { text: L(`${k + 1} van ${list.length}`, `${k + 1} of ${list.length}`) }) : make(doc, "span"), k ? make(doc, "button", { type: "button", id: "terug", text: L("Terug", "Back"), onclick: () => go(k - 1) }) : null, next));
      me.card.setAttribute("aria-label", L(...s.t));
      const from = s.want && s.mark ? s.mark(doc) : null; me.watch = !s.want ? null : () => { let ok = false; try { ok = s.want(doc, from); } catch (e) { /* not there yet */ } if (ok && !done) { done = true; if (hint) { hint.className = "klaar"; hint.innerHTML = TICK; hint.append(make(doc, "span", { text: L(...(s.good || ["Precies zo.", "Exactly like that."])) })); } next.textContent = last ? L("Klaar", "Done") : L("Volgende", "Next"); } };
      show(me, s.at, true); next.focus({ preventScroll: true });
    };
    me.go = go; Object.defineProperty(me, "k", { get: () => k }); me.count = list.length; go(from); return me;
  }

  // ---------- the menu: the tour, and questions that jump to the answer
  function menu(doc, def, at) {
    const L = say(doc), me = box(doc, def), item = (name, more, f, c) => { const b = make(doc, "button", { type: "button", class: c || "", onclick: () => { close(doc); f(); } }, name); if (more) b.append(make(doc, "small", { text: more })); return b; };
    me.bare = true; me.menu = true; me.wide = def.wide || 380; me.card.setAttribute("aria-label", L("Uitleg", "Guide")); const parts = [shut(me), make(doc, "h2", { text: L("Uitleg", "Guide") })];
    const HM_HELP = (def.find || def.help) && window.HM_HELP, all = () => def.explain ? def.explain() : window.HM_TOUR.explain(doc, def), found = v => def.find ? def.find(v) : HM_HELP.search(doc, def.help, v).map(q => [L(...q.t), L(...q.x), () => window.HM_TOUR.explain(doc, def, { row: q })]), asked = make(doc, "div", { class: "lijst" }), field = HM_HELP ? make(doc, "input", { type: "search", id: "zoek", placeholder: L("Zoek een veld of instelling", "Find a field or setting"), "aria-label": L("Zoek een veld of instelling", "Find a field or setting"), oninput: () => { const l = found(field.value); rest.hidden = !!field.value.trim(); asked.replaceChildren(...(l.length ? l.map(([n, m, f]) => item(n, m.split(/(?<=[.!?]) /)[0], f)) : field.value.trim() ? [make(doc, "p", { text: L("Niets gevonden. Probeer een ander woord.", "Nothing found. Try another word.") })] : [])); } }) : null;
    parts.push(make(doc, "div", { class: "lijst" }, item(L("Rondleiding", "Take the tour"), L(...def.title), () => run(doc, def, def.tour), "eerst"), HM_HELP && item(L("Uitleg bij elk veld", "Explain every field"), L("Wijs iets aan en lees wat het is en wat het doet", "Point at anything and read what it is and does"), all), ...(def.extra || []).map(([n, m, f]) => item(L(...n), m && L(...m), () => f(doc)))));
    if (field) parts.push(field, asked); const rest = make(doc, "div"), asks = (def.asks || []).filter(q => !q[2] || q[2](doc)); parts.push(rest); if (asks.length) rest.append(make(doc, "h3", { text: L("Waar wil je antwoord op?", "What do you want to know?") }), make(doc, "div", { class: "lijst" }, ...asks.map(([q, steps]) => item(L(...q), "", () => run(doc, def, steps)))));
    for (const [t, more, rows] of def.lists ? def.lists(doc) : []) rest.append(make(doc, "h3", { text: t }), more ? make(doc, "p", { text: more }) : "", make(doc, "div", { class: "lijst" }, ...rows.map(([n, m, f]) => item(n, m, f))));
    me.card.replaceChildren(...parts); show(me, at); me.card.focus({ preventScroll: true }); return me;
  }
  function invite(doc, def, at) {      // once, and never again
    if (store.get("hm_tour_seen") || live.get(doc)) return; const L = say(doc), me = box(doc, def), bye = f => () => { store.set("hm_tour_seen", "1"); close(doc); if (f) f(); };
    me.bare = true; me.wide = 320; me.card.replaceChildren(make(doc, "h2", { text: L("Voor het eerst hier?", "New here?") }), make(doc, "p", { text: L(...def.invite) }), make(doc, "div", { class: "rij" }, make(doc, "button", { type: "button", id: "verder", class: "eerst", text: L("Leid me rond", "Show me around"), onclick: bye(() => run(doc, def, def.tour)) }), make(doc, "button", { type: "button", id: "later", text: L("Niet nu", "Not now"), onclick: bye() })));
    show(me, at); return me;
  }

  // ---------- Diorama
  const A = d => d.defaultView.HM_DIO.app, wide = d => d.defaultView.innerWidth > 900, touch = d => d.defaultView.matchMedia("(pointer:coarse)").matches || !wide(d);
  const see = (id, o) => d => { const a = A(d); if (a.VIEWS.some(v => v.id === id)) a.go(id); if (o) a.set(o); }, has = id => d => A(d).VIEWS.some(v => v.id === id), tab = id => d => { const v = A(d).VIEWS.find(q => q.id === id); return v && v.btn; };
  const view = (id, t, x, more) => ({ if: has(id), at: tab(id), t, x, run: see(id), ...more });
  const coldest = a => { const T = a.g.now.T, S = a.g.now.sp; let b = 0, w = -99; T.forEach((t, i) => { const q = (S[i] ?? t) - t; if (Number.isFinite(q) && q > w && a.g.rooms[i].ctrl) { w = q; b = i; } }); return b; };
  const reason = { at: "#reden", t: ["Deze zin zegt waarom", "This line says why"], x: ["Hij vertelt wat er dit uur gebeurt en om welke reden: een lage prijs, veel zon of een kamer die op tijd warm moet zijn.", "It tells what happens this hour and for what reason: a low price, plenty of sun or a room that has to be warm in time."], run: d => { see("huis")(d); d.body.classList.add("reden"); }, leave: d => d.body.classList.remove("reden") };
  const time = { at: "#tijdbalk", t: ["Schuif door de tijd", "Slide through time"], x: ["Links van ‘nu’ is gemeten, rechts is het plan. De balkjes zijn de stroomprijs. Een tik op de klok brengt je terug naar nu.", "Left of ‘now’ is measured, right is the plan. The bars are the power price. A tap on the clock takes you back to now."], hint: ["Sleep eens naar een duur uur.", "Drag to an expensive hour."], want: d => Math.abs(A(d).g.t - A(d).g.tn) > 1.5, leave: d => A(d).toNow() };
  const diorama = {
    title: ["In twee minuten draaien, lezen en bedienen", "Turn it, read it and control it in two minutes"], invite: ["In twee minuten zie je hoe je het huis draait, leest en bedient. Later kan ook, met het vraagteken bovenaan.", "In two minutes you see how to turn, read and control the house. Later is fine too, with the question mark at the top."],
    start: d => { d.body.classList.add("rond"); d.body.classList.remove("open", "lees"); }, end: d => { d.body.classList.remove("rond", "reden"); try { A(d).cover(0, 0); } catch (e) { /* page is gone */ } },
    place: (d, { w, h, W, H, r, card }) => {      // the house stays in view: the card goes to the top on a phone, to the left elsewhere
      const why = d.body.classList.contains("reden"), top = d.querySelector("header").getBoundingClientRect().bottom; if (!card.step) { return [W - w - 12, 66]; }
      if (W > 900) return [16, why ? top + 14 : 70]; const y = why ? top + 8 : r && r.b < 80 ? r.b + 12 : 10; if (W > H) { A(d).cover(0, Math.min(w + 20, W * .45)); return [12, y]; } A(d).cover(y + h, 0); return [12, y];
    },
    tour: [
      { t: ["Draai het huis", "Turn the house"], x: ["Kijk er van alle kanten naar; ook van boven.", "Look at it from every side; from above too."], run: see("huis", { e: .42, cut: 0 }), mark: d => A(d).stage.rig.g[0], want: (d, y) => Math.abs(A(d).stage.rig.g[0] - y) > .5 },
      { if: touch, at: "#draai-r", t: ["Of met één duim", "Or with one thumb"], x: ["Een tik is een kwartslag, vasthouden draait door. Met twee vingers zoom je, schuif je en draai je tegelijk.", "One tap is a quarter turn, holding keeps turning. Two fingers zoom, move and twist at once."] },
      { at: "#ruimknop", t: ["Meer ruimte voor het huis", "More room for the house"], x: ["Deze knop haalt alles eromheen weg en vult het scherm als dat kan. Nog een tik en alles is terug.", "This button removes everything around it and fills the screen where possible. Tap again and it all returns."] },
      { t: ["Zo lees je het huis", "How to read the house"], x: ["De kleur van een vloer is de temperatuur nu. Op de achterwand staan 48 uur, met wat je wilt als witte lijn. De ring in de tuin is de stroomprijs: hoe roder, hoe duurder.", "The colour of a floor is the temperature now. The back wall shows 48 hours, with what you want as a white line. The ring in the garden is the power price: the redder, the dearer."], run: see("huis", { e: .42, cut: 0 }) },
      { at: "#beeldregel", t: ["Kijk naar binnen", "Look inside"], x: ["Schuif het huis uit elkaar en je ziet de warmte die van kamer naar kamer gaat. Of snijd het door, aan de kant waar jij staat.", "Pull the house apart and you see the heat that moves from room to room. Or cut through it, on the side where you stand."], run: see("huis", { e: .8, cut: .45 }), leave: d => A(d).set({ e: .42, cut: 0 }) },
      { t: ["Tik een kamer aan", "Tap a room"], x: ["De kamer vouwt open: temperatuur, wens, verwarming, zon en de prijs, allemaal op dezelfde uren.", "The room unfolds: temperature, setpoint, heating, sun and the price, all on the same hours."], at: d => [...d.querySelectorAll(".lab.klik")].find(q => +q.style.opacity > 0), run: see("huis"), hint: ["Tik op een kamernaam.", "Tap a room name."], want: d => !!(A(d).g.sel && A(d).g.sel.g === "R") },
      time,
      view("energie", ["Waar komt het vandaan, waar gaat het heen", "Where it comes from, where it goes"], ["Links wat het huis verwarmt, rechts waar de warmte blijft; de breedte is het vermogen. De stroom komt van achteren en vouwt om tot warmte.", "On the left what heats the house, on the right where the heat goes; the width is the power. Electricity comes from behind and folds into heat."]),
      view("accu", ["Wat er in de accu zit", "What is inside the battery"], ["Goud is zon, de andere kleuren zijn de prijs die je betaalde. Zo zie je of ontladen op de piek echt iets oplevert.", "Gold is sun, the other colours are the price you paid. So you see whether discharging at the peak really pays."]),
      view("keuzes", ["Kan het goedkoper of warmer?", "Could it be cheaper or warmer?"], ["Elke bol is een instelling die al is doorgerekend. Bij de verwarming, links, kost verder naar rechts meer en zit hoger dichter bij je wens. Aantikken laat alleen kijken; pas met de knop stel je hem in.", "Every sphere is a setting that has been worked out already. For the heating, on the left, further right costs more and higher is closer to your wish. Tapping only looks; the button sets it."]),
      { at: d => find(d, wide(d) ? "#paneel" : "#paneelknop"), t: ["Hier verander je iets", "This is where you change things"], x: ["De stand, een half graadje erbij in één kamer, de auto, de accu. Na elke wijziging rekent HeatMind een nieuw plan uit en verandert het beeld mee.", "The mode, half a degree more in one room, the car, the battery. After every change HeatMind makes a new plan and the picture follows."], run: see("huis") },
      { at: "#hulpknop", t: ["Dat was het", "That was it"], x: ["Achter dit vraagteken staan vragen, zoals ‘Waarom doet HeatMind dit nu?’, en ‘Uitleg bij elk veld’: wijs iets aan en lees wat het is. Met een toetsenbord: 1 tot 9 kiest een beeld, spatie laat de tijd lopen.", "Behind this question mark are questions, such as ‘Why is HeatMind doing this now?’, and ‘Explain every field’: point at anything and read what it is. On a keyboard: 1 to 9 picks a view, space lets time run."] },
    ],
    extra: [[["Alle beelden vanzelf", "Play every view"], ["Leun achterover, ruim een minuut", "Sit back, just over a minute"], d => A(d).startTour()]],
    asks: [
      [["Waarom doet HeatMind dit nu?", "Why is HeatMind doing this now?"], [reason, { ...time, x: ["Sleep, en de zin bovenaan verandert mee. Zo zie je ook waarom er straks iets gebeurt.", "Drag, and the line at the top follows. So you also see why something happens later."], run: d => d.body.classList.add("reden"), leave: d => { d.body.classList.remove("reden"); A(d).toNow(); } }]],
      [["Wordt elke kamer warm genoeg?", "Does every room get warm enough?"], [
        view("tijd", ["Alle kamers naast elkaar", "All rooms side by side"], ["Elke straat is een kamer, elk blok een uur. Tik een straat aan om hem naar voren te halen.", "Every street is a room, every block an hour. Tap a street to bring it forward."]),
        { t: ["De kamer die het verst achterloopt", "The room furthest behind"], x: ["Wit is wat je wilt, de gekleurde wand is de temperatuur. Blijft de wand onder wit, kijk dan of de verwarming al volop aanstaat: dan is de kamer op zijn maximum.", "White is what you want, the coloured wall is the temperature. If the wall stays below white, see whether the heating already runs flat out: then the room is at its maximum."], run: d => { const a = A(d); a.go("huis"); a.choose({ g: "R", a: coldest(a) }); }, leave: d => A(d).back() }]],
      [["Waar blijft de warmte?", "Where does the heat go?"], [view("energie", ["Van bron tot buiten", "From source to outside"], ["Rechts staan de verliezen: muren, ramen en ventilatie. Begin bij de dikste baan als je wilt isoleren of anders wilt ventileren.", "The losses are on the right: walls, windows and ventilation. Start with the thickest band when you want to insulate or ventilate differently."]), view("warmte", ["Wat de muren vasthouden", "What the walls hold"], ["De schijven zijn vloeren en muren. Die bufferen warmte: daarom mag er soms gestookt worden vóórdat het nodig is.", "The discs are floors and walls. They store heat: that is why heating sometimes starts before it is needed."])]],
      [["Wat levert de accu op?", "What does the battery earn?"], [view("accu", ["Van kopen tot leveren", "From buying to supplying"], ["De kleur van een korrel is wat hij kostte. Laat de tijd lopen: goedkope korrels gaan erin, op de piek komen ze eruit. De bedragen staan bij Bediening.", "The colour of a grain is what it cost. Let time run: cheap grains go in, at the peak they come out. The amounts are under Controls."], { run: d => { see("accu")(d); A(d).setT(A(d).g.tn); } })], has("accu")],
      [["Kan het goedkoper?", "Could it be cheaper?"], [view("keuzes", ["Wat elke stand kost", "What every mode costs"], ["Links staat de verwarming. Tik een bol aan voor de kosten en het comfort: staat er een veel verder naar links en nauwelijks lager, dan is dat je winst.", "The heating is on the left. Tap a sphere for its costs and comfort: if one is much further left and hardly lower, that is your gain."])], has("keuzes")],
      [["Wat bespaart HeatMind?", "What does HeatMind save?"], [view("tweeling", ["Twee keer hetzelfde huis", "The same house twice"], ["Links met HeatMind, rechts met het gewone schema. Laat de tijd lopen en vergelijk de stapels munten. Dit is het plan; wat er gemeten is staat op de pagina Regeling.", "On the left with HeatMind, on the right with the normal schedule. Let time run and compare the stacks of coins. This is the plan; what was measured is on the Control page."])], has("tweeling")],
      [["Klopt het model wel?", "Is the model right?"], [view("leren", ["Voorspeld tegen gemeten", "Predicted against measured"], ["Hoe dichter de strengen bij elkaar liggen, hoe beter. Kies bij Bediening een andere kamer. Blijft de fout van één kamer groot, kijk dan of zijn sensor en kraan nog meedoen.", "The closer the strands, the better. Pick another room under Controls. If one room keeps a large error, check whether its sensor and valve still take part."])], has("leren")],
    ],
  };
  diorama.tour[0].hint = d => touch(d) ? ["Veeg met één vinger over het huis.", "Swipe across the house with one finger."] : ["Sleep met de muis over het huis; scrollen is zoomen.", "Drag across the house with the mouse; scrolling zooms."];

  // ---------- Control page
  const page = id => d => { const b = d.querySelector(`#views [data-view="${id}"]`); if (b && b.getAttribute("aria-selected") !== "true") b.click(); }, there = id => d => !!d.querySelector(`#views [data-view="${id}"]`), part = (id, t, x, at) => ({ if: there(id), at: at || `#views [data-view="${id}"]`, run: page(id), t, x });
  const mpc = {
    title: ["Elk tabblad, en wanneer je het nodig hebt", "Every tab, and when you need it"], invite: ["Een korte rondleiding laat zien waar alles staat. Later kan ook, met het vraagteken bovenaan.", "A short tour shows where everything is. Later is fine too, with the question mark at the top."],
    tour: [
      { at: "#ctl", run: page("overview"), t: ["Hier stuur je", "This is where you steer"], x: ["Slim regelen aan of uit, de stand van comfort tot zuinig, het hele huis iets warmer of koeler, en of er iemand thuis is. Na elke wijziging volgt een nieuw plan.", "Smart control on or off, the mode from comfort to frugal, the whole house a bit warmer or cooler, and whether someone is home. Every change gives a new plan."] },
      { at: "#quick>.quick", t: ["Je belangrijkste afwegingen", "Your main trade-offs"], x: ["Comfort tegen kosten, hoe actief de accu handelt, hoeveel lading er voor een stroomstoring blijft en tot hoever de auto laadt.", "Comfort against cost, how actively the battery trades, how much charge stays for a power cut and how full the car gets."], if: d => !!find(d, "#quick>.quick") },
      part("detail", ["Eén kamer van dichtbij", "One room up close"], ["Kies een kamer. Wit is gemeten, oranje het plan, geel je wens en grijs wat het normale schema zou doen. Hier zie je of een kamer op tijd warm wordt.", "Pick a room. White is measured, orange the plan, yellow your setpoint and grey what the normal schedule would do. Here you see whether a room gets warm in time."]),
      part("outlook", ["De komende week", "The week ahead"], ["Prijs, weer en verwacht verbruik per dag, met de beste momenten voor de auto en de accu.", "Price, weather and expected use per day, with the best moments for the car and the battery."]),
      part("goals", ["Wat elk profiel kost", "What every profile costs"], ["Alle standen zijn al doorgerekend. Klik op een rij om hem te kiezen.", "Every mode has been worked out already. Click a row to choose it."]),
      part("electric", ["Accu en auto", "Battery and car"], ["Per uur wanneer er wordt geladen, geleverd of verkocht, met de reden erbij.", "Per hour when it charges, supplies or sells, with the reason."]),
      part("learn", ["Wat HeatMind leert", "What HeatMind learns"], ["Hoe goed het model elke kamer kent en wat het nog uitzoekt. De eerste weken zie je de fout kleiner worden.", "How well the model knows every room and what it is still working out. In the first weeks you see the error shrink."]),
      part("health", ["Klopt er iets niet? Begin hier", "Something wrong? Start here"], ["Controles, incidenten en per sensor of er gegevens binnenkomen. Bij de meeste meldingen staat wat je eraan doet.", "Checks, incidents and per sensor whether data comes in. Most messages say what to do about them."]),
    ],
    asks: [
      [["Waarom is een kamer te koud?", "Why is a room too cold?"], [part("detail", ["Kies de kamer", "Pick the room"], ["Loopt de oranje lijn straks naar de gele wens? Dan wacht HeatMind op een beter uur. Blijft hij eronder, kijk dan bij de warmte eronder of de verwarming al op zijn maximum staat.", "Does the orange line reach the yellow setpoint later? Then HeatMind waits for a better hour. If it stays below, see in the heat chart underneath whether the heating is already at its maximum."], "#zones"), part("health", ["Doet alles mee?", "Is everything taking part?"], ["Een kraan of sensor zonder gegevens staat hier bovenaan.", "A valve or sensor without data is at the top here."])]],
      [["Hoe krijg ik een lagere rekening?", "How do I get a lower bill?"], [part("goals", ["Vergelijk de profielen", "Compare the profiles"], ["Zoek een rij die goedkoper is en nauwelijks meer uren onder de band heeft. Klik erop om hem te kiezen.", "Look for a row that is cheaper with hardly more hours below the band. Click it to choose it."]), { at: "#quick>.quick", run: page("overview"), t: ["Of schuif zelf", "Or slide it yourself"], x: ["Comfort tegen kosten naar rechts is zuiniger. Mate van handel hoger laat de accu meer verdienen.", "Comfort against cost to the right is more frugal. More trading lets the battery earn more."] }]],
      [["Wat heeft het echt opgeleverd?", "What did it really save?"], [{ at: d => d.querySelector("#quick>section") || d.querySelector("#kpis"), run: page("overview"), t: ["Besparing per week en maand", "Savings per week and month"], x: ["De accu is gemeten, de auto vergeleken met meteen laden, de verwarming met het normale schema.", "The battery is measured, the car compared with charging at once, the heating with the normal schedule."] }]],
    ],
  };

  // ---------- House page
  const press = (sel, on) => d => { const b = d.querySelector(sel); if (b && (b.getAttribute("aria-pressed") === "true") !== on) b.click(); };
  const sankey = { at: "#knop-sankey", if: d => !!find(d, "#knop-sankey"), run: press("#knop-sankey", true), leave: press("#knop-sankey", false), t: ["Waar de warmte heen gaat", "Where the heat goes"], x: ["Links alles wat het huis verwarmt, rechts alles wat eruit gaat, live. De breedte van een baan is het vermogen.", "On the left everything that heats the house, on the right everything that leaves it, live. The width of a band is the power."] };
  const house = {
    title: ["Het huis zoals het nu is", "The house as it is now"], invite: mpc.invite,
    tour: [
      { at: "#ctl", t: ["Hier stuur je", "This is where you steer"], x: mpc.tour[0].x },
      { at: "#zone", t: ["Elke kamer, live", "Every room, live"], x: ["De kleur is de temperatuur, een radiator gloeit als hij warmte geeft. Klik op een kamer of een getal voor de geschiedenis.", "The colour is the temperature, a radiator glows when it gives heat. Click a room or a number for its history."] },
      { at: "nav .zoom", if: d => !!find(d, "nav .zoom"), t: ["Zoom in op een verdieping", "Zoom in on a floor"], x: ["Op een telefoon het handigst: één verdieping tegelijk.", "Handy on a phone: one floor at a time."] }, sankey],
    asks: [[["Waar blijft de warmte?", "Where does the heat go?"], [sankey]]],
  };

  for (const [name, def] of Object.entries({ diorama, mpc, house })) Object.assign(def, { help: name, mark: d => d.getElementById("hulpknop") || d.getElementById("hm-vraag") }); mpc.view = page;
  Object.assign(diorama, { view: id => see(id), canvas: "#doek", asking: (d, on) => { A(d).asking = on; d.body.classList.toggle("vraag", on); }, what: (d, x, y, ask) => {
    const l = [...d.querySelectorAll("#labels .lab")].find(e => { const r = e.getBoundingClientRect(); return +e.style.opacity > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }), f = l && ask(l); if (f) return f;
    const q = A(d).what(x, y), k = q.kind ? q.kind.g + (q.kind.g === "C" ? q.kind.a : "") : ""; return (["huis", "plat", "tijd", "kamer", "stroom"].includes(q.view) && ask(null, k)) || ask(null, "view:" + q.view);
  } });
  const PAGES = { diorama, mpc, house };
  function corner(doc, def) {      // one drawing in a card of its own: no tour, only what everything in it means
    if (doc.getElementById("hm-vraag") || !window.HM_TOUR.explain) return; const L = say(doc), b = make(doc, "button", { type: "button", id: "hm-vraag", text: "?", "aria-label": L("Uitleg bij dit beeld", "Explain this picture"), onclick: () => { const me = live.get(doc); if (me) close(doc); else window.HM_TOUR.explain(doc, def); } });
    b.title = b.getAttribute("aria-label"); b.style.cssText = "position:absolute;right:8px;top:8px;z-index:9;width:36px;height:36px;border-radius:50%;border:1px solid currentColor;background:none;color:inherit;font:700 16px/1 inherit;opacity:.75;cursor:pointer"; doc.body.append(b);
  }
  function attach(doc, name, o = {}) {
    const def = PAGES[name]; if (!def || !doc || !doc.body || doc.getElementById("hm-help")) return; const L = say(doc); let b = doc.getElementById("hulpknop"); if (doc.defaultView.HM_VIEW) return corner(doc, def);
    if (b) b.hidden = false; else if (name !== "diorama") {
      const lang = doc.getElementById("hmLang"); if (!lang) return; b = doc.createElement("button"); b.type = "button"; b.className = lang.className; b.textContent = "?"; b.id = "hm-vraag"; b.style.cssText = "margin-left:8px;font-weight:700;min-width:36px"; lang.after(b);
    } else return;
    b.setAttribute("aria-label", L("Uitleg en rondleiding", "Guide and tour")); b.title = b.getAttribute("aria-label"); const mark = doc.createElement("i"); mark.id = "hm-help"; mark.hidden = true; doc.body.append(mark);
    const at = () => b; b.addEventListener("click", () => { const me = live.get(doc); store.set("hm_tour_seen", "1"); if (me && me.menu) close(doc); else menu(doc, def, at); });
    if (o.invite !== false) doc.defaultView.setTimeout(() => { if (doc.defaultView) invite(doc, def, at); }, o.wait ?? 2500);
  }
  window.HM_TOUR = { attach, menu, run, invite, close, open: d => live.get(d), PAGES, parts: { box, close, make, say, live, show, put, HAND } };
})();
