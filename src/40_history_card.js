
  /* ================================================================== history card
   * Per room: measured temperature, what the model predicted 1 h / 6 h earlier, the setpoint
   * that was applied, and (optional) the plan ahead. Data: mpc.json (refreshed every minute). */
  class HeatmindHistoryCard extends HM.HMCard {
    static getStubConfig() { return { hours: 24, show_plan: true }; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
        { name: "room", selector: { text: {} } },
        { name: "hours", selector: { select: { options: ["12", "24", "48"], mode: "dropdown" } } },
        { name: "show_plan", selector: { boolean: {} } },
        { name: "show_predictions", selector: { boolean: {} } },
      ], computeLabel: s => ({ title: "Title", room: "Room (empty = choose in the card)", hours: "Hours back",
                               show_plan: "Also show the plan ahead", show_predictions: "Show what the model predicted" }[s.name]) };
    }
    getCardSize() { return 5; }
    _watch() { return [HM.PLAN]; }
    _render() {
      const c = this._config, title = c.title != null ? c.title : this.T("Room temperature", "Kamertemperatuur");
      if (!HM.st(this._hass, HM.STATUS)) return this._missing(title);
      HM.mpcJson().then(D => this._draw(D, title));
    }
    _draw(D, title) {
      const c = this._config, h = this._hass;
      if (!D || !D.zones) return this._shell(title, "", "", `<div class="empty">${this.T("No data yet (mpc.json).", "Nog geen data (mpc.json).")}</div>`);
      const rooms = [...(D.zones || []), ...(D.uncontrolled || [])];
      const pick = c.room ? rooms.findIndex(z => z.name === c.room || z.id === c.room) : (this._zone || 0);
      const zi = pick >= 0 ? pick : 0, z = rooms[zi];
      if (!z) return this._shell(title, "", "", `<div class="empty">${this.T("No rooms.", "Geen ruimtes.")}</div>`);
      const step = D.step_s || 900, nPast = D.n_past || (z.T || []).length;
      const hours = Number(c.hours || 24), keep = Math.min(nPast, Math.round(hours * 3600 / step));
      const nFut = c.show_plan === false ? 0 : Math.min(D.n_future || 0, Math.round(12 * 3600 / step));
      const cut = a => (a || []).slice(Math.max(0, nPast - keep), nPast);
      const fut = a => (a || []).slice(0, nFut);
      const pad = (a, n) => a.concat(Array(Math.max(0, n - a.length)).fill(null));
      const past = (a) => pad(cut(a), keep).concat(Array(nFut).fill(null));
      const ahead = (a) => Array(keep).fill(null).concat(pad(fut(a), nFut));
      const unc = zi >= (D.zones || []).length;
      const series = [
        { name: this.T("Measured", "Gemeten"), data: past(z.T), color: HM.COL.meas, width: 2 },
        !unc && { name: this.T("Setpoint applied", "Toegepast setpoint"), data: past(z.sp), color: HM.COL.sp, step: true, width: 1.4 },
        c.show_predictions !== false && { name: this.T("Predicted 1 h earlier", "1 u eerder voorspeld"), data: past(z.pred1), color: HM.COL.pred, dash: "2 3", width: 1.4 },
        c.show_predictions !== false && { name: this.T("Predicted 6 h earlier", "6 u eerder voorspeld"), data: past(z.pred6), color: HM.COL.pred, dash: true, width: 1.2, opacity: .7 },
        nFut && !unc && { name: this.T("Planned setpoint", "Gepland setpoint"), data: ahead(z.sp_plan), color: HM.COL.plan, step: true, width: 2 },
        nFut && { name: this.T("Expected", "Verwacht"), data: ahead(z.T_plan), color: HM.COL.plan, dash: true, width: 1.6 },
      ].filter(Boolean);
      const tNow = (D.t_now || Date.now() / 1000);
      const xl = [];
      const every = Math.round((hours >= 48 ? 12 : hours >= 24 ? 6 : 3) * 3600 / step);
      for (let i = keep; i >= 0; i -= every) xl.push([i, HM.time(h, tNow - (keep - i) * step)]);
      const chips = (c.room ? "" : rooms.map((r, i) => `<button class="btn${i === zi ? " on" : ""}" data-zone="${i}">${HM.esc(r.name)}</button>`).join(""));
      const err = [z.rmse_1h != null ? `${this.T("prediction error", "voorspelfout")} 1 ${this.T("h", "u")} ${this.n(z.rmse_1h, 2)} K` : "",
                   z.rmse_6h != null ? `6 ${this.T("h", "u")} ${this.n(z.rmse_6h, 2)} K` : ""].filter(Boolean).join(" · ");
      const body = (chips ? `<div class="zones">${chips}</div>` : "") +
        HM.chart({ label: z.name, height: 170, now: keep, nowLabel: this.T("now", "nu"), xlabels: xl, fmt: v => v.toFixed(1), minSpan: 1.5, series });
      this._shell(c.room ? (title + " · " + z.name) : title, "", HM.esc(err), body);
      this.shadowRoot.querySelectorAll("[data-zone]").forEach(b => b.addEventListener("click", () => { this._zone = Number(b.dataset.zone); this._draw(D, title); }));
    }
    _css() { return `.zones{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.zones .btn{font-size:13px;padding:2px 10px;border:1px solid var(--divider-color,rgba(127,127,127,.3))}
      .zones .btn.on{background:color-mix(in srgb,var(--primary-color) 16%,transparent);border-color:var(--primary-color)}`; }
  }
