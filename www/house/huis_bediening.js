// Bedieningsbalk voor bewoners, gedeeld door het huisoverzicht (house.html) en de Regeling-pagina (mpc.html).
// Eén component, zodat beide pagina's dezelfde knoppen, dezelfde uitleg en dezelfde toestand laten zien.
//   <div id="ctl"></div>
//   <script src="huis_bediening.js" data-page="huis" data-other="regeling" data-other-label="Regeling"></script>
// data-other is het pad van de andere dashboard-view (zelfde dashboard); de knop rechts gaat erheen.
// Pas de entiteiten hieronder aan als jouw helpers anders heten; een ontbrekende entiteit wordt overgeslagen.
(function () {
  const script = document.currentScript || { dataset: {} };
  // Each control: the HeatMind integration's own entity first, the AppDaemon helper as fallback.
  // The integration only reads its own entities, so they must win when both exist.
  const CAND = {
    status: ["sensor.mpc_heating_status", "sensor.mpc_status"],
    mpc: ["switch.mpc_heating_active", "input_boolean.mpc_active"],
    profile: ["select.mpc_heating_profiel", "input_select.mpc_profiel"],
    cv: ["select.mpc_heating_cv_modus", "input_select.mpc_cv_modus"],   // Auto / Verwarmen / Koelen / Uit
    night: ["switch.mpc_heating_nachtverlaging", "input_boolean.mpc_nachtverlaging"],
    visitors: ["number.mpc_heating_bezoekers", "input_number.visitors"],
    offset: ["number.mpc_heating_offset", "input_number.mpc_voorkeur_offset"],
    presence: ["switch.mpc_heating_presence_override", "input_boolean.mpc_presence"],
  };
  const E = Object.fromEntries(Object.entries(CAND).map(([k, v]) => [k, v[0]]));
  const resolve = h => { for (const [k, v] of Object.entries(CAND)) E[k] = v.find(e => h.states[e]) || v[0]; };
  const prefPrefix = () => {
    const p = ((window.D && window.D.goals && window.D.goals.entities) || {}).zone_pref_prefix;
    if (p) return p;
    const h = hass();
    return h && Object.keys(h.states).some(e => e.startsWith("number.mpc_heating_voorkeur_"))
      ? "number.mpc_heating_voorkeur_" : "input_number.mpc_voorkeur_";
  };
  E.zonePref = id => prefPrefix() + id;   // 0 = no fixed preference
  // service per domain: toggle a switch/input_boolean, select an option, set a number
  const svc = { toggle: e => [e.split(".")[0], "toggle"], select: e => [e.split(".")[0], "select_option"],
                set: e => [e.split(".")[0], "set_value"] };
  const T = window.T || (v => v);   // page language (i18n.js); option values stay Dutch
  const MAIN = ["Comfort", "Balans", "Zuinig"];             // als knop; de rest in het keuzemenu
  const HINT = {
    Comfort: "Zo dicht mogelijk bij je voorkeurstemperatuur",
    Balans: "Een beetje ruimte rond je voorkeur, voor lagere kosten",
    Zuinig: "Meer ruimte rond je voorkeur, zo weinig mogelijk energie",
    Goedkoop: "Stookt als stroom goedkoop is",
    "Gezonde lucht": "Ventileert meer, ook als dat wat warmte kost",
    Zon: "Gebruikt eigen zonnestroom om warmte op te slaan",
    Eigen: "Eigen instellingen (Regeling > Doelen)",
  };

  const css = `
  #ctl{font-size:var(--fs-md,13px);color:var(--txt,#EAF0F4);padding:10px 12px 4px}
  #ctl[data-page=regeling]{padding:12px 0 2px}
  #ctl .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
  #ctl .row.controls{gap:8px;align-items:stretch}
  /* each control is one tidy group: a small label above, the buttons joined below */
  #ctl .row.controls>.grp,#ctl .row.controls>button.sw{background:var(--panel,var(--bg,var(--bg,#1C2630)));border:1px solid var(--grid,#2B3944);border-radius:var(--r,10px);
    padding:6px 8px;gap:6px}
  #ctl .row.controls>.grp{flex-direction:column;align-items:flex-start;flex-wrap:nowrap}
  #ctl .row.controls>.grp>.lab{font-size:var(--fs-xs,11px);letter-spacing:.04em;text-transform:uppercase;line-height:1}
  #ctl .seg{display:inline-flex;align-items:center;gap:0}
  #ctl .seg>button{border-radius:0;margin-left:-1px}
  #ctl .seg>button:first-child{border-radius:14px 0 0 14px;margin-left:0}
  #ctl .seg>button:last-child,#ctl .seg>select:last-child{border-radius:0 14px 14px 0}
  #ctl .seg>select{border-radius:0;margin-left:-1px}
  #ctl .row.controls>button.sw{align-self:stretch}
  #ctl .row.controls>button.more{align-self:center}
  #ctl .msg{display:flex;align-items:center;gap:8px;flex:1 1 320px;min-width:0;line-height:1.35}
  #ctl .dot{flex:none;width:9px;height:9px;border-radius:50%;background:var(--mute,#8FA5B4)}
  #ctl .dot[data-s=on]{background:var(--plan,#FF8A3D);box-shadow:0 0 0 3px rgba(255,138,61,.18)}
  #ctl .dot[data-s=off]{background:var(--price,#8CCB9B)}
  #ctl .grp{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  #ctl .lab{color:var(--mute,var(--mute,#8FA5B4))}
  #ctl button,#ctl select{font:inherit;font-size:var(--fs-md,13px);color:var(--mute,var(--mute,#8FA5B4));background:var(--bg,var(--bg,#1C2630));border:1px solid var(--track,#3B4955);
    border-radius:var(--r-pill,999px);padding:5px 12px;cursor:pointer}
  #ctl select{padding:5px 8px}
  #ctl button:hover,#ctl select:hover{border-color:var(--mute,#8FA5B4)}
  #ctl button[aria-pressed=true]{color:var(--bg,#1C2630);background:var(--txt,#EAF0F4);border-color:var(--txt,#EAF0F4)}
  #ctl button.sw{display:inline-flex;align-items:center;gap:8px}
  #ctl button.sw .tr{width:30px;height:16px;border-radius:8px;background:var(--track,#3B4955);position:relative;flex:none}
  #ctl button.sw .tr::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;
    background:var(--mute,var(--mute,#8FA5B4));transition:left .15s}
  #ctl button.sw[aria-checked=true]{color:var(--txt,#EAF0F4)}
  #ctl button.sw[aria-checked=true] .tr{background:var(--plan,#FF8A3D)}
  #ctl button.sw[aria-checked=true] .tr::after{left:16px;background:var(--bg,#1C2630)}
  #ctl button.step{width:28px;padding:5px 0;text-align:center}
  #ctl .num{min-width:3.6em;text-align:center;font-variant-numeric:tabular-nums}
  #ctl button.go{margin-left:auto;color:var(--txt,#EAF0F4)}
  #ctl button.more[aria-expanded=true]{color:var(--txt,#EAF0F4);border-color:var(--mute,#8FA5B4)}
  #ctl .rooms{margin-top:10px;border-top:1px solid var(--track,#3B4955);padding-top:8px;display:grid;
    grid-template-columns:minmax(90px,auto) minmax(64px,auto) auto 1fr;gap:6px 14px;align-items:center}
  #ctl .rooms .nm{font-weight:600}
  #ctl .rooms .t{color:var(--mute,var(--mute,#8FA5B4));font-variant-numeric:tabular-nums}
  #ctl .rooms .note{color:var(--plan,#FF8A3D);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  #ctl .rooms .note.pat{color:var(--mute,var(--mute,#8FA5B4))}
  #ctl .rooms .help{grid-column:1/-1;color:var(--mute,var(--mute,#8FA5B4));font-size:var(--fs-sm,12px);margin:2px 0 0}
  #ctl :focus-visible{outline:2px solid var(--plan,#FF8A3D);outline-offset:2px}
  #ctl [hidden]{display:none!important}
  @media (max-width:560px){#ctl{padding:8px 8px 4px}#ctl .row.controls>.grp,#ctl .row.controls>button.sw{flex:1 1 100%;max-width:100%}
    #ctl .seg{flex-wrap:wrap;row-gap:4px}#ctl .seg>select{max-width:9.5em}#ctl button,#ctl select{padding:5px 9px}
    #ctl .msg{flex-basis:100%}}
  @media (max-width:560px){#ctl .rooms{grid-template-columns:1fr auto}#ctl .rooms .t{text-align:right}
    #ctl .rooms .note{grid-column:1/-1}}
  @media (prefers-reduced-motion:reduce){#ctl button.sw .tr::after{transition:none}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const root = document.getElementById("ctl");
  if (!root) return;
  root.dataset.page = script.dataset.page || "huis";
  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) k === "text" ? (n.textContent = v) : n.setAttribute(k, v);
    kids.forEach(c => n.append(c)); return n;
  };
  const hass = () => { try { return parent.document.querySelector("home-assistant").hass; } catch (e) { return null; } };
  const call = (domain, service, data) => { const h = hass(); if (h) h.callService(domain, service, data); };
  const cmd = data => { const h = hass(); if (h) h.callWS({ type: "fire_event", event_type: "mpc_command", event_data: data }); };
  const nl = (v, d = 1) => Number(v).toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = v => (v > 0 ? "+" : v < 0 ? "−" : "±") + nl(Math.abs(v)) + " K";
  const hhmm = t => new Date(t * 1000).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  const store = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const switchBtn = (label, title) => el("button", { class: "sw", role: "switch", "aria-checked": "false", title },
                                         [el("span", { class: "tr" }), el("span", { text: label })]);

  // --- first row: status sentence + link to the other page
  const dot = el("span", { class: "dot" }), msg = el("span", { text: "Verwarming laden…" });
  const msgBox = el("div", { class: "msg", role: "status" }, [dot, msg]);
  const other = script.dataset.other;
  const goBtn = el("button", { class: "go", text: (script.dataset.otherLabel || other || "") + " ›",
                               title: "Naar de andere pagina van dit dashboard" });
  // inside the custom:heatmind-page card the card header already has the House / MPC buttons:
  // this one is only shown when the page is opened on its own
  goBtn.hidden = !other || window.top !== window.self;
  goBtn.onclick = () => {
    // In een iframe (bijv. de custom:heatmind-page card) togglet de knop binnen de pagina zelf
    // tussen huisoverzicht en MPC — geen navigatie van het parent-dashboard naar een andere view.
    if (window.top !== window.self) {
      const otherFile = other === "huis" ? "house_overview.html" : "mpc.html";
      location.href = new URL(otherFile, location.href).href;
      return;
    }
    try {
      const p = parent.location.pathname.split("/"); p[p.length - 1] = other;
      parent.history.pushState(null, "", p.join("/"));
      parent.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    } catch (e) {}
  };
  // --- second row: the controls
  const mpcBtn = switchBtn("Slim regelen", "Uit: de gewone thermostaatregeling stuurt. Aan: MPC plant vooruit op weer, zon en prijs.");
  mpcBtn.onclick = () => call(...svc.toggle(E.mpc), { entity_id: E.mpc });

  const offNum = el("span", { class: "num", "aria-live": "polite", text: "±0,0 K" });
  const offMinus = el("button", { class: "step", "aria-label": "Hele huis koeler", text: "−" });
  const offPlus = el("button", { class: "step", "aria-label": "Hele huis warmer", text: "+" });
  const offGrp = el("div", { class: "grp", title: "Verschuift de voorkeur van alle ruimtes tegelijk" },
                    [el("span", { class: "lab", text: "Hele huis" }), el("span", { class: "seg" }, [offMinus, offNum, offPlus])]);
  // + / − respond at once: the new value shows immediately (optimistic), quick clicks add up, and the service
  // call goes out 350 ms after the last click. The local value is dropped once HA reports it (or after 8 s).
  const pending = {}, timers = {};
  const numVal = ent => {
    const h = hass(), s = h && h.states[ent], p = pending[ent];
    if (p) {
      if ((!timers[ent] && s && Math.abs(Number(s.state) - p.v) < 1e-6) || Date.now() - p.t > 8000) delete pending[ent];
      else return p.v;
    }
    return s ? Number(s.state) : null;
  };
  const setNum = (ent, v) => {
    pending[ent] = { v, t: Date.now() };
    clearTimeout(timers[ent]);
    timers[ent] = setTimeout(() => { timers[ent] = null; pending[ent].t = Date.now();
      call(...svc.set(ent), { entity_id: ent, value: v }); }, 350);
    render();
  };
  const stepNum = (ent, d) => { const h = hass(), s = h && h.states[ent]; if (!s) return;
    const a = s.attributes, step = Number(a.step || 0.5);
    const v = Math.min(Number(a.max ?? 2), Math.max(Number(a.min ?? -2), Math.round((numVal(ent) + d * step) / step) * step));
    setNum(ent, v); };
  offMinus.onclick = () => stepNum(E.offset, -1); offPlus.onclick = () => stepNum(E.offset, 1);

  const profSeg = el("span", { class: "seg" });
  const profGrp = el("div", { class: "grp", role: "group", "aria-label": "Stand" }, [el("span", { class: "lab", text: "Stand" }), profSeg]);
  const profBtns = MAIN.map(o => { const b = el("button", { "aria-pressed": "false", title: T(HINT[o] || ""), text: T(o) });
    b.dataset.opt = o;
    b.onclick = () => call(...svc.select(E.profile), { entity_id: E.profile, option: o }); profSeg.append(b); return b; });
  const more = el("select", { "aria-label": "Andere stand" });
  more.onchange = () => { if (more.value) call(...svc.select(E.profile), { entity_id: E.profile, option: more.value }); };
  profSeg.append(more);

  // CV-modus (fase 3): Auto / Verwarmen / Koelen / Uit, dezelfde chips als Regeling > Doelen
  const CV = ["Auto", "Verwarmen", "Koelen", "Uit"];
  const CVHINT = {
    Auto: "MPC kiest zelf: verwarmen of zomerbeheersing, op seizoen en dauwpunt",
    Verwarmen: "Altijd verwarmen, ook als het buiten warm is",
    Koelen: "Zomerbeheersing: koelvloer, geen verwarmplan",
    Uit: "Geen kleppen en geen koelen, de warmtepomp maakt alleen nog tapwater",
  };
  const cvSeg = el("span", { class: "seg" });
  const cvGrp = el("div", { class: "grp", role: "group", "aria-label": "CV-modus" }, [el("span", { class: "lab", text: "CV-modus" }), cvSeg]);
  const cvBtns = CV.map(o => { const b = el("button", { "aria-pressed": "false", title: T(CVHINT[o] || ""), text: T(o) });
    b.dataset.opt = o;
    b.onclick = () => call(...svc.select(E.cv), { entity_id: E.cv, option: o }); cvSeg.append(b); return b; });

  const nightBtn = switchBtn("Nacht koeler", "'s Nachts mag het koeler worden (tijden en ondergrens: Regeling > Doelen)");
  nightBtn.onclick = () => call(...svc.toggle(E.night), { entity_id: E.night });

  const vNum = el("span", { class: "num", "aria-live": "polite", text: "0" });
  vNum.style.minWidth = "1.5em";
  const vMinus = el("button", { class: "step", "aria-label": "Eén bezoeker minder", text: "−" });
  const vPlus = el("button", { class: "step", "aria-label": "Eén bezoeker meer", text: "+" });
  const visGrp = el("div", { class: "grp", title: "Extra mensen in huis: MPC ventileert daarop" },
                    [el("span", { class: "lab", text: "Bezoek" }), el("span", { class: "seg" }, [vMinus, vNum, vPlus])]);
  vMinus.onclick = () => stepNum(E.visitors, -1); vPlus.onclick = () => stepNum(E.visitors, 1);

  // Who is home: any person or device, OR the switch (moprecont.presence), read from the live states so that a click
  // shows at once. {entity: the switch that counts, on, home: true/false/null (unknown), who: the entities that can tell}
  const says = (e, s) => s == null || ["", "unknown", "unavailable"].includes(s) ? null
    : /^(person|device_tracker)\./.test(e) ? s === "home" : !["not_home", "off", "away"].includes(s);
  const homeNow = window.HM_HOME = () => {
    const h = hass(); if (!h) return null;
    resolve(h);
    const P = (window.D && window.D.presence) || ((h.states[E.status] || {}).attributes || {}).presence || {};
    const entity = P.override_entity && h.states[P.override_entity] ? P.override_entity : E.presence, sw = h.states[entity];
    const on = !!sw && sw.state === "on", who = P.detectors || [];
    const seen = who.map(e => says(e, (h.states[e] || {}).state)).filter(v => v != null);
    const gone = P.away_active || (P.holiday && P.holiday.active);
    const home = gone ? false : on ? true : seen.length ? seen.includes(true) : who.length || !sw ? P.present ?? null : false;
    const k = P.away_k ?? 2;
    return { P, entity, sw, on, who, home,
      text: home ? (who.length ? (on ? "Aanwezig · handmatig" : "Aanwezig · gezien") : "Aanwezig") : home === false ? "Afwezig" : "Onbekend",
      title: on ? "Handmatig op aanwezig: het huis telt als thuis, ook als niemand is gezien. Klik om dit los te laten."
        : home && who.length ? "Een telefoon of sensor ziet iemand thuis. Klik om het huis op aanwezig te houden, ook als die weg is."
        : home === false ? `Niemand thuis: alle kamers mogen ${k} graden zakken. Klik als er toch iemand is.`
        : "Klik om het huis op aanwezig te zetten." };
  };
  // 'Aanwezig' toggles that switch; 'Ik ben weg' starts/stops the away timer (mpc_heating.presence_control)
  const presBtn = el("button", { "aria-pressed": "false", text: "Aanwezig" });
  const awayBtn = el("button", { "aria-pressed": "false", text: "Ik ben weg" });
  const presGrp = el("div", { class: "grp", role: "group", "aria-label": "Thuis" },
                     [el("span", { class: "lab", text: "Thuis" }), el("span", { class: "seg" }, [presBtn, awayBtn])]);
  presBtn.onclick = () => { const e = (homeNow() || {}).entity; if (e) call(...svc.toggle(e), { entity_id: e }); };
  awayBtn.onclick = () => {
    const PR = (window.D && window.D.presence) || {};
    const hrs = Number(store.get("mpc_away_hours") || PR.away_hours || 8);
    call("mpc_heating", "presence_control", PR.away_active ? { away: false } : { away: true, away_hours: hrs });
  };

  const roomsBtn = el("button", { class: "more", "aria-expanded": "false", text: "Voorkeur per ruimte" });
  const rooms = el("div", { class: "rooms", id: "ctl-rooms" });
  roomsBtn.setAttribute("aria-controls", "ctl-rooms");
  let open = store.get("mpc_rooms_open") === "1";
  roomsBtn.onclick = () => { open = !open; store.set("mpc_rooms_open", open ? "1" : "0"); render(); };

  root.append(el("div", { class: "row" }, [msgBox, goBtn]),
              el("div", { class: "row controls" }, [mpcBtn, profGrp, cvGrp, offGrp, presGrp, nightBtn, visGrp, roomsBtn]), rooms);

  // --- per-room rows (built once per set of zones, updated every render)
  let roomRows = null, roomKey = "";
  function buildRooms(zones) {
    rooms.replaceChildren();
    roomRows = zones.map(z => {
      const nm = el("span", { class: "nm", text: z.name });
      const t = el("span", { class: "t" });
      const val = el("span", { class: "num", "aria-live": "polite" });
      const minus = el("button", { class: "step", "aria-label": `${z.name} voorkeur lager`, text: "−" });
      const plus = el("button", { class: "step", "aria-label": `${z.name} voorkeur hoger`, text: "+" });
      const note = el("span", { class: "note" });
      const setFixed = d => { const cur = roomRows.find(r => r.id === z.id).z, f = fixedOf(z.id);
        const base = f != null ? f : Math.round((cur.pattern ?? 20) * 2) / 2;
        setNum(E.zonePref(z.id), Math.min(25, Math.max(10, base + d * 0.5))); };
      minus.onclick = () => setFixed(-1); plus.onclick = () => setFixed(1);
      rooms.append(nm, t, el("span", { class: "grp", "data-e": E.zonePref(z.id) }, [minus, val, plus]), note);
      return { id: z.id, z, t, val, note, minus, plus };
    });
    rooms.append(el("p", { class: "help", text:
      "Voorkeur = de temperatuur waar MPC omheen regelt. Zonder vaste waarde volgt een ruimte het weekpatroon " +
      "(wat er vorige week op dit tijdstip gold). Een thermostaat met de hand verstellen geldt tot de volgende " +
      "wijziging in het patroon en telt niet mee voor volgende week." }));
  }
  const fixedOf = id => { const v = numVal(E.zonePref(id)); return v != null && v >= 5 ? v : null; };
  function renderRooms(zones, off, h) {
    const key = zones.map(z => z.id).join("|");
    if (key !== roomKey) { buildRooms(zones); roomKey = key; }
    zones.forEach((z, i) => {
      const r = roomRows[i]; r.z = z;
      const hasEnt = !!h.states[E.zonePref(z.id)];
      r.t.textContent = z.T != null ? `nu ${nl(z.T)} °C` : "nu –";
      const fx = hasEnt ? fixedOf(z.id) : z.fixed;   // the helper itself, not the 15-minute status sensor
      const base = fx != null ? fx : z.pattern;
      r.val.textContent = base != null ? `${nl(base)} °C` : "–";
      r.minus.disabled = r.plus.disabled = !hasEnt;
      r.note.replaceChildren();
      r.note.className = "note";
      if (z.override) {
        r.note.append(`met de hand ${nl(z.override.value)} °C tot ${hhmm(z.override.until)}`);
        const back = el("button", { text: "Terug naar voorkeur" });
        back.onclick = () => cmd({ cmd: "clear_override", zone: z.id });
        r.note.append(back);
      } else if (fx != null) {
        r.note.append("vaste voorkeur" + (off ? `, ${signed(off)} huisbreed` : ""));
        const back = el("button", { text: "Volg weekpatroon" });
        back.onclick = () => setNum(E.zonePref(z.id), 0);
        r.note.append(back);
      } else {
        r.note.classList.add("pat");
        r.note.append("weekpatroon" + (off ? `, ${signed(off)} huisbreed` : ""));
        if (!hasEnt) r.note.append(" (helper ontbreekt, zie configuration_mpc.yaml)");
      }
    });
  }

  // zones for the per-room panel: the AppDaemon status sensor's 'zones', else (HeatMind integration)
  // built from the page data mpc.json: current temperature, the normal setpoint, a running override
  function zonesFromPage() {
    const D = window.D;
    if (!D || !Array.isArray(D.zones)) return [];
    const last = a => { for (let i = (a || []).length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
    const ovs = Object.fromEntries((D.overrides || []).map(o => [o.zone, o]));
    return D.zones.map(z => ({ id: z.id, name: z.name, T: last(z.T),
                                pattern: (z.sp_base || [])[0] ?? last(z.sp), fixed: null,
                                override: ovs[z.id] ? { value: ovs[z.id].value, until: ovs[z.id].until } : null }));
  }

  function render() {
    const h = hass();
    if (!h) { msg.textContent = "Bediening werkt alleen binnen het Home Assistant-dashboard."; return; }
    resolve(h);
    for (const [n, e] of [[mpcBtn, E.mpc], [profGrp, E.profile], [cvGrp, E.cv], [offGrp, E.offset], [presBtn, E.presence], [nightBtn, E.night], [visGrp, E.visitors]]) n.dataset.e = e;   // for the explanation of every field
    const S = id => h.states[id];
    const stat = S(E.status), mpc = S(E.mpc), prof = S(E.profile), night = S(E.night), vis = S(E.visitors), offS = S(E.offset);
    const cvm = S(E.cv);
    const a = (stat && stat.attributes) || {};
    const gate = (a.wrote || {}).gate;
    msg.textContent = a.uitleg || (mpc && mpc.state === "on"
      ? "MPC regelt de verwarming" + (gate === "on" ? " · warmtepomp vrijgegeven." : gate === "off" ? " · warmtepomp geblokkeerd." : ".")
      : "Gewone regeling.");
    dot.dataset.s = a.heat_pump === "vrij" || gate === "on" ? "on" : a.heat_pump === "geblokkeerd" || gate === "off" ? "off" : "";
    mpcBtn.hidden = !mpc; if (mpc) mpcBtn.setAttribute("aria-checked", mpc.state === "on");
    const on = !!mpc && mpc.state === "on";
    const off = offS ? numVal(E.offset) || 0 : 0;
    offGrp.hidden = !offS || !on; offNum.textContent = signed(off);
    profGrp.hidden = !prof || !on;
    if (prof) {
      profBtns.forEach(b => b.setAttribute("aria-pressed", b.dataset.opt === prof.state));
      const rest = (prof.attributes.options || []).filter(o => !MAIN.includes(o));
      if (more.dataset.opts !== rest.join("|")) {
        more.replaceChildren(el("option", { value: "", text: T("Meer…") }),
                             ...rest.map(o => el("option", { value: o, text: T(o), title: T(HINT[o] || "") })));
        more.dataset.opts = rest.join("|");
      }
      more.value = rest.includes(prof.state) ? prof.state : "";
      more.hidden = !rest.length;
    }
    cvGrp.hidden = !cvm || !on;
    if (cvm) cvBtns.forEach(b => b.setAttribute("aria-pressed", b.dataset.opt === cvm.state));
    nightBtn.hidden = !night || !on; if (night) nightBtn.setAttribute("aria-checked", night.state === "on");
    visGrp.hidden = !vis; if (vis) vNum.textContent = Math.round(numVal(E.visitors) || 0);
    // presence + away timer
    const now = homeNow(), PR = now.P;
    presGrp.hidden = !now.sw && !window.D;
    presBtn.setAttribute("aria-pressed", now.on ? "true" : "false");
    presBtn.textContent = now.text; presBtn.title = now.title;
    const awayH = Number(store.get("mpc_away_hours") || PR.away_hours || 8);
    const left = PR.away_until ? Math.max(0, (PR.away_until * 1000 - Date.now()) / 3600000) : 0;
    awayBtn.setAttribute("aria-pressed", PR.away_active ? "true" : "false");
    awayBtn.textContent = PR.away_active ? `Weg · nog ${left < 1 ? Math.round(left * 60) + " min" : nl(left, 1) + " u"}`
                                         : `Ik ben weg (${nl(awayH, 0)} u)`;
    awayBtn.title = "Start de weg-timer; nogmaals klikken stopt hem. Duur: Regeling > Doelen.";
    const zones = Array.isArray(a.zones) && a.zones.length ? a.zones : zonesFromPage();
    roomsBtn.hidden = !on || !zones.length;
    roomsBtn.setAttribute("aria-expanded", open && !roomsBtn.hidden);
    rooms.hidden = !open || roomsBtn.hidden;
    if (!rooms.hidden) renderRooms(zones, off, h);
  }
  render(); setInterval(render, 2000);
})();
