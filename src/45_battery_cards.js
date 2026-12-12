  /* ================================================================== electric goals & battery cards
   * heatmind-electric-goals-card: the Electric-goals entities as native rows (battery control, mode,
   *   safety target, backup hours, reserves, solar policy) plus what the battery does now and why.
   * heatmind-battery-card: charge now, the decision and its reason, the value of the stored energy,
   *   the 7-day charge with its safety/reserve floor, and a power-cut banner while on backup. */
  const batAttr = h => HM.attr(h, HM.STATUS).battery || null;
  const batReasonT = (h, r) => {
    if (!r) return "–";
    if (HM.lang(h) !== "nl") return r;
    return String(r).replace(/^charge/, "laden").replace(/^discharge/, "ontladen").replace(/^sell/, "verkopen")
      .replace(/^hold/, "vasthouden").replace(/^backup/, "noodstroom").replace("solar surplus", "zonne-overschot")
      .replace(/now, up to ([\d.]+) later/, "nu, later tot $1").replace("covers the house at", "dekt het huis bij")
      .replace("back up to the safety/reserve floor", "terug tot de veiligheids-/reservegrens").replace("at the safety/reserve floor", "op de veiligheids-/reservegrens").replace("no price gain after losses", "geen winst na verlies")
      .replace("no surplus to store", "geen overschot om op te slaan").replace("peak shaving", "piekbegrenzing")
      .replace("the inverter runs the house, HeatMind writes nothing", "de omvormer draait het huis, HeatMind schrijft niets");
  };

  class HeatmindElectricGoalsCard extends HeatmindEntitiesWrap {
    static getStubConfig() { return {}; }
    static getConfigForm() { return { schema: [{ name: "title", selector: { text: {} } }], computeLabel: () => "Title" }; }
    _title() { return this.T("Electric goals", "Stroomdoelen"); }
    _rows() {
      if (!this._hass) return [];
      const T = this.T.bind(this), b = batAttr(this._hass) || {};
      const rows = [
        this._row("switch.mpc_heating_battery_control", T("HeatMind controls the battery", "HeatMind stuurt de batterij")),
        this._row("select.mpc_heating_battery_mode", T("Battery use", "Gebruik van de batterij")),
        this._row("number.mpc_heating_battery_safety", T("Safety target (power cut)", "Veiligheidsdoel (stroomuitval)")),
        this._row("number.mpc_heating_battery_backup_hours", T("Backup hours (0 = use the %)", "Uren noodstroom (0 = het %)")),
        this._row("number.mpc_heating_battery_reserve_ev", T("Reserve for the car", "Reserve voor de auto")),
        this._row("number.mpc_heating_battery_reserve_flex", T("Reserve for flexible loads", "Reserve voor flexibele lasten")),
        this._row("select.mpc_heating_pv_policy", T("Solar surplus", "Zonne-overschot")),
      ].filter(Boolean);
      if (b.now) {
        const p = b.now.power_w || 0;
        rows.push({ type: "section", label: T("Now", "Nu") },
          { type: "text", icon: "mdi:battery-sync", name: T("Decision this hour", "Besluit dit uur"),
            text: (p > 50 ? T("charge", "laden") : p < -50 ? T("discharge", "ontladen") : T("hold", "vasthouden")) +
                  (Math.abs(p) > 50 ? ` ${this.n ? HM.num(this._hass, Math.abs(p) / 1000, 1) : (Math.abs(p) / 1000).toFixed(1)} kW` : "") },
          { type: "text", icon: "mdi:help-circle-outline", name: T("Why", "Waarom"), text: batReasonT(this._hass, b.now.reason) });
      }
      if (b.backup && b.backup.active)
        rows.push({ type: "text", icon: "mdi:transmission-tower-off", name: T("Power cut", "Stroomstoring"),
                    text: b.backup.hours_left != null ? T(`on the battery, about ${b.backup.hours_left} h left`, `op de batterij, nog ongeveer ${b.backup.hours_left} u`) : T("on the battery", "op de batterij") });
      return rows;
    }
  }

  class HeatmindBatteryCard extends HM.HMCard {
    static getStubConfig() { return {}; }
    static getConfigForm() {
      return { schema: [{ name: "title", selector: { text: {} } }, { name: "days", selector: { number: { min: 1, max: 7, mode: "box" } } }],
               computeLabel: s => ({ title: "Title", days: "Days in the chart (1-7)" }[s.name]) };
    }
    _render() {
      const h = this._hass, c = this._config;
      const title = c.title != null ? c.title : this.T("Home battery", "Thuisbatterij");
      if (!HM.st(h, HM.STATUS)) return this._missing(title);
      const b = batAttr(h);
      if (!b) return this._shell(title, "", "", `<div class="empty">${this.T("No home battery configured (Options → Energy: battery capacity and charge).",
        "Geen thuisbatterij ingesteld (Opties → Energie: capaciteit en laadtoestand).")}</div>`);
      const n = (v, d) => this.n(v, d), cur = HM.money;
      const MODE = { own_use: this.T("own use", "eigen verbruik"), bill: this.T("lower bill", "lagere rekening"), arbitrage: this.T("arbitrage", "handel") };
      const chips = this._chip(MODE[b.mode] || b.mode) + this._chip(b.control ? this.T("controlling", "stuurt") : this.T("plan only", "alleen plan"),
        b.control ? "var(--success-color,#43a047)" : "var(--secondary-text-color)") +
        (b.backup && b.backup.active ? this._chip(this.T("power cut", "stroomstoring"), "var(--error-color,#db4437)") : "");
      const p = (b.now || {}).power_w || 0, v = b.value || {}, P = b.plan || {};
      const row = (k, val) => `<tr><td>${HM.esc(k)}</td><td class="n">${val}</td></tr>`;
      let body = "";
      if (b.backup && b.backup.active)
        body += `<div class="row"><ha-icon icon="mdi:transmission-tower-off" style="color:var(--error-color,#db4437)"></ha-icon><div class="txt"><div class="ttl">${this.T("Running on the battery", "Op de batterij")}</div><div class="det">` +
          (b.backup.hours_left != null ? this.T(`about ${b.backup.hours_left} h left at the current use; rooms at the backup temperature`, `nog ongeveer ${b.backup.hours_left} u bij het huidige verbruik; kamers op de noodtemperatuur`) : "") + `</div></div></div>`;
      body += `<div class="row"><ha-icon icon="mdi:home-battery" style="color:var(--primary-color)"></ha-icon><div class="txt">` +
        `<div class="ttl">${b.soc_pct != null ? n(b.soc_pct, 0) + " %" : "–"} · ${n(b.soc_kwh, 1)} / ${n(b.cap_kwh, 0)} kWh</div>` +
        `<div class="det">${p > 50 ? this.T("charging", "laden") : p < -50 ? this.T("discharging", "ontladen") : this.T("holding", "vasthouden")}` +
        `${Math.abs(p) > 50 ? " " + n(Math.abs(p) / 1000, 1) + " kW" : ""} — ${HM.esc(batReasonT(h, (b.now || {}).reason))}</div></div></div>`;
      body += `<table class="t">` +
        row(this.T("Safety target", "Veiligheidsdoel"), `${n(b.safety_pct, 0)} %${b.backup_hours ? ` · ${n(b.backup_hours, 0)} ${this.T("h backup", "u noodstroom")}` : ""}`) +
        (b.reserve_ev_kwh ? row(this.T("Reserve car", "Reserve auto"), `${n(b.reserve_ev_kwh, 1)} kWh`) : "") +
        (b.reserve_flex_kwh ? row(this.T("Reserve flexible loads", "Reserve flexibele lasten"), `${n(b.reserve_flex_kwh, 1)} kWh`) : "") +
        row(this.T("Buy / sell now", "Koop / verkoop nu"), `${b.price_now != null ? cur(h, b.price_now, 3) : "–"} / ${b.sell_now != null ? cur(h, b.sell_now, 3) : "–"}`) +
        row(this.T("Stored energy cost", "Kostprijs opgeslagen"), v.avg_cost_eur_kwh != null ? `${cur(h, v.avg_cost_eur_kwh, 3)}/kWh${v.solar_share != null ? ` · ${n(100 * v.solar_share, 0)} % ${this.T("solar", "zon")}` : ""}` : "–") +
        row(this.T("Worth sold now / at the peak", "Waard verkocht / op de piek"), `${v.value_sell_eur != null ? cur(h, v.value_sell_eur, 2) : "–"} / ${v.value_peak_eur != null ? cur(h, v.value_peak_eur, 2) : "–"}`) +
        (P.week_saving_eur != null ? row(this.T("Plan saves this week", "Plan bespaart deze week"), cur(h, P.week_saving_eur, 2)) : "") + `</table>`;
      const days = Math.max(1, Math.min(7, Number(c.days) || 2));
      const soc = (P.soc_kwh || []).slice(0, 24 * days), fl = (P.floor_kwh || []).slice(0, 24 * days);
      if (soc.length) body += HM.chart({ height: 120, zero: true, fmt: x => n(x, 0), series: [
        { data: soc, color: "var(--primary-color)", width: 2, area: true },
        { data: fl, color: "var(--error-color,#db4437)", width: 1.2, dash: "4 3" }] }) +
        `<div class="det" style="font-size:11px;opacity:.75">${this.T(`charge over the next ${days} days (kWh); dashed = safety + reserves`, `lading komende ${days} dagen (kWh); gestreept = veiligheid + reserves`)}</div>`;
      this._shell(title, chips, "", body, [{ id: "ctl", label: b.control ? this.T("Stop control", "Sturing uit") : this.T("Start control", "Sturing aan"),
        icon: "mdi:battery-sync", run: () => HM.service(this, h, "switch", b.control ? "turn_off" : "turn_on", { entity_id: "switch.mpc_heating_battery_control" }) }]);
    }
  }
