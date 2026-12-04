
  /* ================================================================== Sankey / house / RC-network cards
   * One implementation with the pages: the page is loaded exactly as in heatmind-page, with
   * window.HM_VIEW set and the page chrome hidden, so the drawing code is shared, not copied. */
  const VIEW_CSS = {
    house: "#ctl,.kop,nav,#sankop,#sankeywrap,#coolstrip,.voet,#hmLang{display:none!important}",
    sankey: "#ctl,.kop,nav,#secwrap,#coolstrip,.voet,#hmLang{display:none!important}#sankop{border-top:0!important;margin-top:0!important}",
    network: "header,#ctl,#views,#kpis,#toasts,#hmLang,.wrap>.cols:has(#events){display:none!important}.wrap{padding-top:4px!important}",
  };
  class HeatmindViewCard extends HeatmindPageCard {
    static getStubConfig() { return {}; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
      ], computeLabel: () => "Title" };
    }
    get _view() { return "house"; }
    get _defaultHeight() { return 560; }
    setConfig(cfg) {
      this._cfgView = Object.assign({}, cfg || {});
      super.setConfig({ page: this._view === "network" ? "mpc" : "house", title: cfg && cfg.title, url: cfg && cfg.url });
    }
    _prefix() {
      return super._prefix() + `<script>window.HM_VIEW=${JSON.stringify(this._view)};</script>` +
        `<style>${VIEW_CSS[this._view]}html,body{height:auto!important;min-height:0!important}</style>`;
    }
    getCardSize() { return Math.round(this._defaultHeight / 50); }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }
    async _render() {
      const title = this._cfgView.title != null ? this._cfgView.title : this._viewTitle();
      const h = this._defaultHeight;   // first paint; the page then sizes the card to its content
      this.innerHTML = `<ha-card${title ? ` header="${HM.esc(title)}"` : ""}>` +
        `<div class="hm-body" style="display:flex"><iframe allow="clipboard-write" style="width:100%;border:0;height:${h}px" title="${HM.esc(title || this._view)}"></iframe></div>` +
        `<span class="hm-src" hidden></span></ha-card>`;
      await this._show(this._page);
    }
    _viewTitle() { return ""; }
    set hass(hh) { this._hass = hh; }
  }
  class HeatmindHouseViewCard extends HeatmindViewCard {
    get _view() { return "house"; }
    get _defaultHeight() { return 640; }
    _viewTitle() { return HM.t(this._hass, "House", "Huis"); }
  }
  class HeatmindSankeyCard extends HeatmindViewCard {
    get _view() { return "sankey"; }
    get _defaultHeight() { return 600; }
    _viewTitle() { return HM.t(this._hass, "Heat balance", "Warmtebalans"); }
  }
  class HeatmindNetworkCard extends HeatmindViewCard {
    get _view() { return "network"; }
    get _defaultHeight() { return 620; }
    _viewTitle() { return HM.t(this._hass, "RC network", "RC-netwerk"); }
  }
