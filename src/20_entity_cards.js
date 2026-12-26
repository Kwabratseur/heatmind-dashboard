
  /* ================================================================== control & goals cards
   * Built on Home Assistant's own entities card (loadCardHelpers), filled with the integration's
   * entities: native rows, native controls, native styling. Rows whose entity does not exist are
   * left out, so the card adapts to what the integration provides. */
  class HeatmindEntitiesWrap extends HTMLElement {
    setConfig(cfg) { this._config = Object.assign({}, cfg || {}); this._sig = null; this._build(); }
    set hass(h) {
      this._hass = h;
      const sig = this._signature();
      if (sig !== this._sig) this._build();
      else if (this._card) this._card.hass = h;
    }
    _signature() { return (this._rows() || []).map(r => JSON.stringify(r)).join("|") + HM.lang(this._hass) + JSON.stringify(this._config); }
    T(en, nl) { return HM.t(this._hass, en, nl); }
    _has(eid) { return !!HM.st(this._hass, eid); }
    _row(eid, name, extra) { return this._has(eid) ? Object.assign({ entity: eid, name }, extra || {}) : null; }
    _service(name, label, service, data, icon) {
      return { type: "button", name, icon, action_name: label,
               tap_action: { action: "perform-action", perform_action: service, data: data || {} } };
    }
    async _build() {
      if (!this._hass || !this._config) return;
      this._sig = this._signature();
      const rows = this._rows().filter(Boolean);
      const cfg = { type: "entities", title: this._config.title != null ? this._config.title : this._title(),
                    state_color: true, show_header_toggle: false, entities: rows };
      if (!cfg.title) delete cfg.title;
      let el;
      try {
        const helpers = await window.loadCardHelpers();
        el = helpers.createCardElement(rows.length ? cfg : { type: "markdown", content: this.T(
          "HeatMind (mpc_heating) entities not found.", "HeatMind (mpc_heating) entiteiten niet gevonden.") });
      } catch (e) {
        el = document.createElement("ha-card");
        el.innerHTML = `<div style="padding:16px">${HM.esc(String(e))}</div>`;
      }
      el.hass = this._hass;
      this.innerHTML = "";
      this.appendChild(el);
      this._card = el;
      if (!cfg.title || !rows.length) return;                 // the ? sits in the free corner beside the title
      this.style.cssText += ";display:block;position:relative"; this.insertAdjacentHTML("beforeend", HM.ask(this._hass)); const b = this.lastElementChild;
      b.style.cssText = "position:absolute;right:12px;top:18px;width:32px;height:32px;padding:0;border-radius:50%;border:1px solid var(--divider-color);background:none;color:var(--secondary-text-color);font:700 15px/1 inherit;cursor:pointer";
      b.addEventListener("click", ev => { ev.stopPropagation(); window.HM_TOUR.card(this, () => b); });
    }
    getCardSize() { return Math.max(3, Math.ceil(this._rows().filter(Boolean).length * 0.9) + 1); }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }
  }

  class HeatmindControlCard extends HeatmindEntitiesWrap {
    static getStubConfig() { return { show_night: true, show_boiler: true, show_actions: true }; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
        { name: "show_night", selector: { boolean: {} } },
        { name: "show_boiler", selector: { boolean: {} } },
        { name: "show_learning", selector: { boolean: {} } },
        { name: "show_actions", selector: { boolean: {} } },
      ], computeLabel: s => ({ title: "Title", show_night: "Night setback", show_boiler: "Boiler (hot water)",
                               show_learning: "Learning mode", show_actions: "Buttons (I'm away, plan again)" }[s.name]) };
    }
    _title() { return this.T("Heating", "Verwarming"); }
    _rows() {
      if (!this._hass) return [];
      const c = this._config || {}, T = this.T.bind(this);
      const pres = HM.attr(this._hass, HM.PLAN).presence || {};
      const away = !!pres.away_active;
      const rows = [
        this._row("switch.mpc_heating_active", T("HeatMind controls the heating", "HeatMind regelt de verwarming")),
        this._row("select.mpc_heating_cv_modus", T("Heating mode", "CV-modus")),
        this._row("number.mpc_heating_offset", T("Warmer / cooler (whole house)", "Warmer / koeler (hele huis)")),
        this._row(this._has(pres.override_entity) ? pres.override_entity : "switch.mpc_heating_presence_override", T("Somebody is home (by hand)", "Iemand thuis (handmatig)")),
        this._row("number.mpc_heating_bezoekers", T("Visitors", "Bezoekers")),
      ];
      if (c.show_night !== false) {
        const n = [this._row("switch.mpc_heating_nachtverlaging", T("Night setback", "Nachtverlaging")),
                   this._row("time.mpc_heating_nacht_start", T("Night from", "Nacht vanaf")),
                   this._row("time.mpc_heating_nacht_end", T("Night until", "Nacht tot")),
                   this._row("number.mpc_heating_nacht_min", T("Not colder at night than", "'s Nachts niet kouder dan"))].filter(Boolean);
        if (n.length) rows.push({ type: "section", label: T("Night", "Nacht") }, ...n);
      }
      if (c.show_boiler !== false && this._has("switch.mpc_heating_boiler_actief"))
        rows.push({ type: "section", label: T("Hot water", "Tapwater") },
                  this._row("switch.mpc_heating_boiler_actief", T("HeatMind sets the boiler temperature", "HeatMind stuurt de boilertemperatuur")),
                  ...[this._row("switch.mpc_heating_tapwater_plan", T("Hot water ready for the showers", "Warm water klaar voor het douchen"))].filter(Boolean));
      if (c.show_learning) {
        const l = [this._row("switch.mpc_heating_leermodus_auto", T("Learn while running", "Automatisch leren")),
                   this._row("number.mpc_heating_leermodus_schaal", T("Learning amplitude", "Leer-amplitude")),
                   this._row("number.mpc_heating_leermodus_budget", T("Learning budget per day", "Leerbudget per dag"))].filter(Boolean);
        if (l.length) rows.push({ type: "section", label: T("Learning", "Leren") }, ...l);
      }
      if (c.show_actions !== false && this._has(HM.STATUS)) {
        rows.push({ type: "section", label: "" });
        rows.push(away
          ? this._service(T(`Away until ${HM.time(this._hass, pres.away_until, true)}`, `Weg tot ${HM.time(this._hass, pres.away_until, true)}`),
                          T("I'm back", "Ik ben terug"), "mpc_heating.presence_control", { away: false }, "mdi:home-account")
          : this._service(T("Leaving for a while", "Even weg"), T("I'm away", "Ik ben weg"), "mpc_heating.presence_control", { away: true }, "mdi:home-export-outline"));
        rows.push(this._service(T("Make a new plan now", "Nu opnieuw plannen"), T("Plan", "Plannen"), "mpc_heating.refresh", {}, "mdi:refresh"));
      }
      return rows;
    }
  }

  class HeatmindGoalsCard extends HeatmindEntitiesWrap {
    static getStubConfig() { return { show_rooms: true }; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
        { name: "show_rooms", selector: { boolean: {} } },
        { name: "show_weights", selector: { boolean: {} } },
        { name: "show_hot_water", selector: { boolean: {} } },
      ], computeLabel: s => ({ title: "Title", show_rooms: "Preference per room",
                               show_weights: "Weights of the own profile (only shown with profile 'Eigen')",
                               show_hot_water: "Hot water for the showers" }[s.name]) };
    }
    _title() { return this.T("Comfort goals", "Comfortdoelen"); }
    /* Text rows from sensor.mpc_heating_tapwater: what the plan does tonight and what was learned. */
    _hotWaterSummary() {
      const h = this._hass, T = this.T.bind(this), n = (v, d = 0) => HM.num(h, v, d), tm = v => HM.time(h, v);
      const a = HM.attr(h, "sensor.mpc_heating_tapwater");
      const p = a.plan || null, sh = a.showers || null, b = a.boost || null, out = [];
      if (p) {
        let txt = p.in_window
          ? T(`Shower window until ${tm(p.t_until)}: reheating to ${n(p.window_c)} °C`, `Douchevenster tot ${tm(p.t_until)}: bijwarmen tot ${n(p.window_c)} °C`)
          : T(`~${n(p.tank_at_ready)} °C at ${tm(p.t_ready)}`, `~${n(p.tank_at_ready)} °C om ${tm(p.t_ready)}`);
        if (!p.in_window && p.load_from && p.preload_c)
          txt += T(` · preload to ${n(p.preload_c)} °C ${tm(p.load_from)}–${tm(p.load_to)}`, ` · voorladen tot ${n(p.preload_c)} °C ${tm(p.load_from)}–${tm(p.load_to)}`);
        if (p.reheat_kwh > 0.05)
          txt += T(` · ${n(p.reheat_kwh, 1)} kWh reheating in the evening`, ` · ${n(p.reheat_kwh, 1)} kWh bijwarmen in de avond`);
        out.push({ type: "text", icon: "mdi:water-boiler", name: T("Tonight", "Vanavond"), text: txt });
        if (p.boost_needed)
          out.push({ type: "text", icon: "mdi:alert-outline", name: T("Not enough", "Niet genoeg"),
                     text: T(`a busy evening can run ${n(p.shortfall_k, 0)} K short: boost will help`,
                             `een drukke avond komt ${n(p.shortfall_k, 0)} K tekort: de boost helpt`) });
      }
      if (sh) {
        const busy = sh.n_evening_hi > sh.n_evening ? T(` (busy evening: ${n(sh.n_evening_hi)})`, ` (drukke avond: ${n(sh.n_evening_hi)})`) : "";
        const src = sh.learned ? T(`measured, ${sh.events} showers`, `gemeten, ${sh.events} douches`)
                               : T(`estimate until 5 showers are measured (${sh.events} so far)`, `schatting tot er 5 douches gemeten zijn (nu ${sh.events})`);
        out.push({ type: "text", icon: "mdi:shower", name: T("Showers", "Douches"),
                   text: T(`${n(sh.minutes)} min each, ${n(sh.n_evening)} per evening${busy} · ${src}`,
                           `${n(sh.minutes)} min per stuk, ${n(sh.n_evening)} per avond${busy} · ${src}`) });
      }
      if (b && b.entity)
        out.push({ type: "text", icon: "mdi:rocket-launch-outline", name: T("Boost", "Boost"),
                   text: (b.on ? T("on", "aan") : T("off", "uit")) + " · " + HM.tr(h, b.reason || "") });
      return out;
    }
    _rows() {
      if (!this._hass) return [];
      const c = this._config || {}, T = this.T.bind(this);
      const rows = [
        this._row("select.mpc_heating_profiel", T("Profile", "Profiel")),
        this._row("select.mpc_heating_comfortklasse", T("Comfort class", "Comfortklasse")),
        this._row("number.mpc_heating_band", T("Comfort band (own profile)", "Comfortband (eigen profiel)")),
        this._row("select.mpc_heating_lucht", T("Air quality", "Luchtkwaliteit")),
        this._row("number.mpc_heating_away_k", T("Lower when away", "Verlagen bij afwezigheid")),
        this._row("number.mpc_heating_away_hours", T("'I'm away' lasts", "'Ik ben weg' duurt")),
      ];
      if (c.show_rooms !== false) {
        const layout = HM.attr(this._hass, HM.STATUS).layout || [];
        const rooms = HM.entities(this._hass, "number").filter(e => e.startsWith("number.mpc_heating_voorkeur_"));
        if (rooms.length) {
          rows.push({ type: "section", label: T("Preference per room", "Voorkeur per ruimte") });
          for (const e of rooms) {
            const id = e.slice("number.mpc_heating_voorkeur_".length);
            const r = layout.find(x => x.id === id || HM.slug(x.name) === id);
            rows.push(this._row(e, r ? r.name : (HM.st(this._hass, e).attributes.friendly_name || id).replace(/^HeatMind\s+Voorkeur\s+/i, "")));
          }
        }
      }
      if (c.show_hot_water !== false && this._has("switch.mpc_heating_tapwater_plan")) {
        const on = (HM.st(this._hass, "switch.mpc_heating_tapwater_plan") || {}).state === "on";
        const hw = [this._row("switch.mpc_heating_tapwater_plan", T("Hot water ready for the showers", "Warm water klaar voor het douchen"))];
        if (on) {
          hw.push(this._row("time.mpc_heating_tapwater_klaar", T("Ready at", "Klaar om")),
                  this._row("time.mpc_heating_tapwater_tot", T("Enough until", "Genoeg tot")),
                  this._row("time.mpc_heating_tapwater_klaar_weekend", T("Ready at (weekend)", "Klaar om (weekend)")),
                  this._row("time.mpc_heating_tapwater_tot_weekend", T("Enough until (weekend)", "Genoeg tot (weekend)")),
                  this._row("number.mpc_heating_tapwater_douches", T("Showers per evening (0 = learn)", "Douches per avond (0 = leren)")),
                  this._row("number.mpc_heating_tapwater_minuten", T("Minutes per shower (0 = learn)", "Minuten per douche (0 = leren)")),
                  this._row("number.mpc_heating_tapwater_max", T("Boiler at most", "Boiler maximaal")),
                  this._row("number.mpc_heating_tapwater_grens", T("Shower turns lukewarm below", "Douchen lauw onder")),
                  ...this._hotWaterSummary());
        }
        rows.push({ type: "section", label: T("Hot water", "Warm water") }, ...hw.filter(Boolean));
      }
      if (c.show_weights) {
        const w = [["number.mpc_heating_w_comfort", T("Weight comfort", "Gewicht comfort")], ["number.mpc_heating_w_price", T("Weight price", "Gewicht prijs")],
                   ["number.mpc_heating_w_air", T("Weight air quality", "Gewicht luchtkwaliteit")], ["number.mpc_heating_w_calm", T("Weight calm operation", "Gewicht rustig draaien")],
                   ["number.mpc_heating_w_sun", T("Use own solar", "Eigen zon benutten")]].map(([e, n]) => this._row(e, n)).filter(Boolean);
        if (w.length) rows.push({ type: "section", label: T("Own profile", "Eigen profiel") },
          ...w.map(r => ({ type: "conditional", conditions: [{ entity: "select.mpc_heating_profiel", state: "Eigen" }], row: r })));
      }
      return rows;
    }
  }
  HM.slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
