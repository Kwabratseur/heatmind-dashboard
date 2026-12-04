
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
        this._row("switch.mpc_heating_presence_override", T("Someone is home (override)", "Iemand thuis (handmatig)")),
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
                  this._row("switch.mpc_heating_boiler_actief", T("HeatMind sets the boiler temperature", "HeatMind stuurt de boilertemperatuur")));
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
      ], computeLabel: s => ({ title: "Title", show_rooms: "Preference per room",
                               show_weights: "Weights of the own profile (only shown with profile 'Eigen')" }[s.name]) };
    }
    _title() { return this.T("Comfort goals", "Comfortdoelen"); }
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
