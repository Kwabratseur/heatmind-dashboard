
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
        return { title: "HeatMind", views: [{ title: "HeatMind", cards: [{ type: "markdown", content:
          T("**HeatMind (mpc_heating) is not set up yet.** Add the integration under Settings → Devices & services, then reload this dashboard.",
            "**HeatMind (mpc_heating) is nog niet ingesteld.** Voeg de integratie toe onder Instellingen → Apparaten & diensten en laad dit dashboard opnieuw.") }] }] };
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
      ];
      const pageViews = config.pages === false ? [] : [
        { title: T("Control (MPC)", "Regeling (MPC)"), path: "mpc", icon: "mdi:chart-timeline-variant", panel: true,
          cards: [{ type: "custom:heatmind-page", page: "mpc" }] },
        { title: T("House", "Huis"), path: "house", icon: "mdi:home-floor-1", panel: true,
          cards: [{ type: "custom:heatmind-page", page: "house" }] },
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
  // the old card names keep working; each name needs its own class
  class HeatmindCardLegacy extends HeatmindPlanCard {}
  define("heatmind-page", HeatmindPageCard);
  define("heatmind-control-card", HeatmindControlCard);
  define("heatmind-goals-card", HeatmindGoalsCard);
  define("heatmind-plan-card", HeatmindPlanCard);
  define("heatmind-card", HeatmindCardLegacy);
  define("heatmind-history-card", HeatmindHistoryCard);
  define("heatmind-outlook-card", HeatmindOutlookCard);
  define("heatmind-health-card", HeatmindHealthCard);
  define("heatmind-house-card", HeatmindHouseViewCard);
  define("heatmind-sankey-card", HeatmindSankeyCard);
  define("heatmind-network-card", HeatmindNetworkCard);
  define("ll-strategy-dashboard-heatmind", HeatmindDashboardStrategy);
  window.customCards = window.customCards || [];
  // offered in "Add dashboard" by Home Assistant versions that list custom strategies
  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some(x => x.type === "heatmind"))
    window.customStrategies.push({ type: "heatmind", strategyType: "dashboard", name: "HeatMind",
                                   description: "MPC page, house view and all HeatMind cards, built from your setup" });
  const cards = [
    ["heatmind-page", "HeatMind — full page (house / control)", "The complete house view or control (MPC) page"],
    ["heatmind-control-card", "HeatMind — control", "HeatMind on/off, heating mode, presence, warmer/cooler, night setback, I'm away"],
    ["heatmind-goals-card", "HeatMind — comfort goals", "Profile, comfort class, air quality and the preference per room"],
    ["heatmind-plan-card", "HeatMind — plan", "What HeatMind does now: per room, cost and the next 36 h"],
    ["heatmind-history-card", "HeatMind — room history", "Measured vs predicted vs setpoint per room"],
    ["heatmind-outlook-card", "HeatMind — next 7 days", "Cold snaps, comfort risks, charging times, power-cut outlook"],
    ["heatmind-health-card", "HeatMind — health", "Level 0–4 and what to do about each check"],
    ["heatmind-house-card", "HeatMind — house view", "The house picture with rooms, radiators and heat flows"],
    ["heatmind-sankey-card", "HeatMind — heat balance", "Where the heat comes from and where it goes (Sankey)"],
    ["heatmind-network-card", "HeatMind — RC network", "The thermal model of the house as a network"],
  ];
  for (const [type, name, description] of cards)
    if (!window.customCards.some(c => c.type === type)) window.customCards.push({ type, name, description, preview: false,
      documentationURL: "https://github.com/Kwabratseur/heatmind-dashboard" });
})();
