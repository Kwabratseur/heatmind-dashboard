
  /* ================================================================== dashboard strategy
   * Settings → Dashboards → Add dashboard → "New dashboard from scratch", then in the raw editor:
   *   strategy:
   *     type: custom:heatmind
   * (or with options: hide: [outlook, history, analysis], pages: false, first: overview). The dashboard is built from
   * what exists; "Take control" in the dashboard menu turns it into a normal, editable dashboard. */
  class HeatmindDashboardStrategy {
    static async generate(config, hass) {
      const T = (en, nl) => HM.t(hass, en, nl);
      const hide = new Set((config && config.hide) || []);
      const has = e => !!HM.st(hass, e);
      if (!has(HM.STATUS)) {
        // right after adding the integration (or a restart) the status sensor appears only after the
        // first planning cycle: wait for it and reload by itself, instead of claiming nothing is set up
        return { title: "HeatMind", views: [{ title: "HeatMind", cards: [{ type: "custom:heatmind-wait-card" }, { type: "markdown", content:
          T("If this stays for more than two minutes, HeatMind (mpc_heating) is not set up yet: add the integration under Settings → Devices & services.",
            "Blijft dit langer dan twee minuten staan, dan is HeatMind (mpc_heating) nog niet ingesteld: voeg de integratie toe onder Instellingen → Apparaten & diensten.") }] }] };
      }
      const a = HM.attr(hass, HM.STATUS);
      const apiMsg = HM.apiNotice(hass, a.api);
      const sec = (title, cards) => ({ type: "grid", cards: [{ type: "heading", heading: title }, ...cards] });
      // each card gets its own section: two cards side by side inside one narrow section left the
      // row names truncated on wide screens and unreadable on a phone
      const overview = [
        ...(apiMsg ? [{ type: "grid", cards: [{ type: "markdown", content: "⚠️ " + apiMsg }] }] : []),
        sec(T("Control", "Bediening"), [{ type: "custom:heatmind-control-card" }]),
        sec(T("Comfort goals", "Comfortdoelen"), [{ type: "custom:heatmind-goals-card" }]),
        sec(T("Plan", "Plan"), [{ type: "custom:heatmind-plan-card" }]
          .concat(hide.has("history") ? [] : [{ type: "custom:heatmind-history-card" }])),
        sec(T("Status", "Status"), [{ type: "custom:heatmind-health-card" }]
          .concat(a.outlook && !hide.has("outlook") ? [{ type: "custom:heatmind-outlook-card" }] : [])),
        ...(a.battery ? [sec(T("Electricity", "Stroom"), [{ type: "custom:heatmind-battery-card" }, { type: "custom:heatmind-electric-goals-card" }])] : []),
        ...(((a.plan || {}).extras || {}).ev && a.plan.extras.ev.charge ? [sec(T("Car", "Auto"), [{ type: "custom:heatmind-ev-card" }])] : []),
      ];
      const pageViews = config.pages === false ? [] : [
        { title: T("Control (MPC)", "Regeling (MPC)"), path: "mpc", icon: "mdi:chart-timeline-variant", panel: true,
          cards: [{ type: "custom:heatmind-page", page: "mpc" }] },
        { title: T("House", "Huis"), path: "house", icon: "mdi:home-floor-1", panel: true,
          cards: [{ type: "custom:heatmind-page", page: "house" }] },
        { title: "Diorama", path: "diorama", icon: "mdi:cube-scan", panel: true,
          cards: [{ type: "custom:heatmind-page", page: "diorama" }] },
      ];
      const ov = { title: T("Overview", "Overzicht"), path: "overview", icon: "mdi:home-thermometer", type: "sections", max_columns: 4, sections: overview };
      // default: the classic MPC page first, then the house, then the card overview; first: overview puts the cards first
      const views = config.first === "overview" ? [ov, ...pageViews] : [...pageViews, ov];
      if (!hide.has("analysis")) {
        views.push({ title: T("Analysis", "Analyse"), path: "analysis", icon: "mdi:chart-sankey", type: "sections", max_columns: 2, sections: [
          sec(T("Heat flows", "Warmtestromen"), [{ type: "custom:heatmind-sankey-card" }, { type: "custom:heatmind-house-card" }]),
          sec(T("Model", "Model"), [{ type: "custom:heatmind-network-card" }, { type: "custom:heatmind-history-card", hours: "48" }]),
        ] });
      }
      return { title: "HeatMind", views };
    }
  }

  /* ================================================================== registration */
  const define = (name, cls) => { if (!customElements.get(name)) customElements.define(name, cls); };
  // shown while the status sensor is missing: reloads the dashboard as soon as it appears (2 min max)
  class HeatmindWaitCard extends HTMLElement {
    setConfig() {}
    getCardSize() { return 1; }
    set hass(h) {
      if (!this._t0) {
        this._t0 = Date.now();
        this.innerHTML = `<ha-card style="padding:16px">${HM.esc(HM.t(h, "HeatMind is starting… this page reloads by itself when the first plan is ready.", "HeatMind start op… deze pagina laadt vanzelf opnieuw zodra het eerste plan klaar is."))}</ha-card>`;
      }
      if (!this._done && HM.st(h, HM.STATUS) && Date.now() - this._t0 < 120000) {
        this._done = true;
        setTimeout(() => location.reload(), 500);
      }
    }
  }
  // the old card names keep working; each name needs its own class
  class HeatmindCardLegacy extends HeatmindPlanCard {}
  define("heatmind-wait-card", HeatmindWaitCard);
  define("heatmind-page", HeatmindPageCard);
  define("heatmind-control-card", HeatmindControlCard);
  define("heatmind-goals-card", HeatmindGoalsCard);
  define("heatmind-plan-card", HeatmindPlanCard);
  define("heatmind-card", HeatmindCardLegacy);
  define("heatmind-history-card", HeatmindHistoryCard);
  define("heatmind-outlook-card", HeatmindOutlookCard);
  define("heatmind-electric-goals-card", HeatmindElectricGoalsCard);
  define("heatmind-battery-card", HeatmindBatteryCard);
  define("heatmind-health-card", HeatmindHealthCard);
  define("heatmind-house-card", HeatmindHouseViewCard);
  define("heatmind-sankey-card", HeatmindSankeyCard);
  define("heatmind-network-card", HeatmindNetworkCard);
  define("heatmind-ev-card", HeatmindEVCard);
  define("heatmind-phone-card", HeatmindPhoneCard);
  define("ll-strategy-dashboard-heatmind", HeatmindDashboardStrategy);
  window.customCards = window.customCards || [];
  // offered in "Add dashboard" by Home Assistant versions that list custom strategies
  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some(x => x.type === "heatmind"))
    window.customStrategies.push({ type: "heatmind", strategyType: "dashboard", name: "HeatMind",
                                   description: "MPC page, house view and all HeatMind cards, built from your setup" });
  const cards = [
    ["heatmind-page", "HeatMind — full page (house / control / Diorama)", "The complete house view, the control (MPC) page or the 3D Diorama"],
    ["heatmind-control-card", "HeatMind — control", "HeatMind on/off, heating mode, presence, warmer/cooler, night setback, I'm away"],
    ["heatmind-goals-card", "HeatMind — comfort goals", "Profile, comfort class, air quality and the preference per room"],
    ["heatmind-plan-card", "HeatMind — plan", "What HeatMind does now: per room, cost and the next 36 h"],
    ["heatmind-history-card", "HeatMind — room history", "Measured vs predicted vs setpoint per room"],
    ["heatmind-battery-card", "HeatMind — home battery", "Charge, decision and why, value of the stored energy, 7-day charge with safety floor, power cut"],
    ["heatmind-electric-goals-card", "HeatMind — electric goals", "Battery control, mode, safety target, backup hours, reserves, solar policy"],
    ["heatmind-outlook-card", "HeatMind — next 7 days", "Cold snaps, comfort risks, charging times, power-cut outlook"],
    ["heatmind-health-card", "HeatMind — health", "Level 0–5 and what to do about each check"],
    ["heatmind-house-card", "HeatMind — house view", "The house picture with rooms, radiators and heat flows"],
    ["heatmind-sankey-card", "HeatMind — heat balance", "Where the heat comes from and where it goes (Sankey)"],
    ["heatmind-network-card", "HeatMind — RC network", "The thermal model of the house as a network"],
    ["heatmind-ev-card", "HeatMind — car charging", "Charge level to target, ready by, the reason now, mode and days, the 36 h plan"],
    ["heatmind-phone-card", "HeatMind — phone", "One glance: inside, outside, battery or car, the next hours and one warning"],
  ];
  for (const [type, name, description] of cards)
    if (!window.customCards.some(c => c.type === type)) window.customCards.push({ type, name, description, preview: false,
      documentationURL: "https://github.com/Kwabratseur/heatmind-dashboard" });
})();
