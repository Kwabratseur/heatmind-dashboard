
  /* ================================================================== plan card
   * What HeatMind does now: in control or not, per room measured vs planned, the next 36 h. */
  class HeatmindPlanCard extends HM.HMCard {
    static getStubConfig() { return { show_chart: true }; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
        { name: "show_chart", selector: { boolean: {} } },
        { name: "show_rooms", selector: { boolean: {} } },
      ], computeLabel: s => ({ title: "Title", show_chart: "Show price and heat pump plan (next 36 h)",
                               show_rooms: "Show the rooms" }[s.name]) };
    }
    getCardSize() { return 5; }
    _render() {
      const h = this._hass, c = this._config;
      const title = c.title != null ? c.title : "HeatMind";
      const status = HM.st(h, HM.STATUS);
      if (!status) return this._missing(title);
      const p = HM.attr(h, HM.PLAN), plan = HM.st(h, HM.PLAN) || {};
      const live = (status.attributes || {}).live || {};
      const active = (HM.st(h, HM.ACTIVE) || {}).state === "on";
      const chips = this._chip(active ? this.T("In control", "Regelt") : this.T("Shadow", "Schaduw"),
                               active ? "var(--success-color, #43a047)" : "var(--secondary-text-color)") +
        (plan.state && plan.state !== "ok" ? this._chip({ waiting: this.T("waiting", "wacht"), error: this.T("error", "fout"),
          fallback: this.T("safety net", "vangnet"), baseline: this.T("normal schedule", "normaal schema") }[plan.state] || plan.state,
          plan.state === "error" ? "var(--error-color)" : "var(--warning-color)") : "");
      const used = window.HM_DATA.burns ? (live.source || {}).in_w : live.hp_power_w;
      const bits = [
        live.t_out != null ? `${this.T("outside", "buiten")} ${this.n(live.t_out, 1)} °C` : null,
        live.price != null ? `${HM.cur(h)} ${this.n(live.price, 3)}/kWh` : null,
        used != null ? `${this.T("heat pump", "warmtepomp")} ${Math.round(used)} W` : null,
        (status.attributes.split || {}).running ? this.T("airco cooling", "airco koelt") : null,
        live.next_cycle_in_s != null ? `${this.T("next plan in", "volgend plan over")} ${Math.max(0, Math.round(live.next_cycle_in_s / 60))} min` : null,
      ].filter(Boolean).join(" · ");
      // rooms
      const layout = (status.attributes || {}).layout || [];
      const ent = {}; layout.forEach(r => { ent[r.name] = r.entity; });
      const fb = p.fallback && typeof p.fallback === "object" ? p.fallback : {};
      const rows = Object.entries(p.zones || {}).map(([name, z]) => {
        const m = p.measured ? p.measured[name] : null;
        const f = fb[name];
        const warn = f ? ` <ha-icon icon="mdi:shield-alert-outline" class="warn" style="--mdc-icon-size:16px" title="${HM.esc(this.tr(f.reason || ""))}"></ha-icon>` : "";
        const trend = (z.sp_end != null && z.sp_now != null && Math.abs(z.sp_end - z.sp_now) >= 0.1)
          ? ` <span class="muted small">→ ${this.n(z.sp_end, 1)}</span>` : "";
        return `<tr class="click" data-more="${HM.esc(ent[name] || "")}"><td>${HM.esc(name)}${warn}</td>` +
          `<td class="n">${m != null ? this.n(m, 1) + " °C" : "—"}</td><td class="n">${z.sp_now != null ? this.n(z.sp_now, 1) + " °C" : "—"}${trend}</td></tr>`;
      }).join("");
      const k = p.kpi || {};
      const kv = [];
      if (p.kwh != null || k.kwh_plan != null) kv.push([`${this.n(k.kwh_plan != null ? k.kwh_plan : p.kwh, 1)} kWh`,
        k.kwh_base != null ? this.T(`next 36 h, normal ${this.n(k.kwh_base, 1)}`, `komende 36 u, normaal ${this.n(k.kwh_base, 1)}`) : this.T("next 36 h", "komende 36 u")]);
      if (p.cost != null || k.cost_plan != null) kv.push([HM.money(this._hass, k.cost_plan != null ? k.cost_plan : p.cost, 2),
        k.cost_base != null ? this.T(`cost, normal ${HM.money(this._hass, k.cost_base, 2)}`, `kosten, normaal ${HM.money(this._hass, k.cost_base, 2)}`) : this.T("cost", "kosten")]);
      if (p.sup_now != null) kv.push([`${this.n(p.sup_now, 1)} °C`, this.T("supply now", "aanvoer nu")]);
      if (p.need_w != null) kv.push([`${Math.round(p.need_w)} W`, this.T("heat needed now", "warmtevraag nu")]);
      const sp = status.attributes.split;
      if (sp && (sp.units || []).length) kv.push([
        sp.running ? this.T("split unit cooling now", "split-unit koelt nu") : this.T("split units idle", "split-units uit"),
        (sp.units || []).map(u => u.zone).join(", ") +
          (sp.swaps_today != null ? ` · ${this.T("switches today", "schakelingen vandaag")} ${sp.swaps_today}` : "")]);
      let body = (kv.length ? `<div class="kv">${kv.map(([b, s]) => `<div><b>${b}</b><span>${HM.esc(s)}</span></div>`).join("")}</div>` : "") +
        (c.show_rooms !== false && rows ? `<table class="t"><tr><th>${this.T("Room", "Ruimte")}</th><th class="n">${this.T("Now", "Nu")}</th>` +
          `<th class="n">${this.T("Setpoint", "Setpoint")}</th></tr>${rows}</table>` : "") +
        (p.error ? `<div class="warn small" style="margin-top:6px">${HM.esc(this.tr(p.error))}</div>` : "") +
        (c.show_chart !== false ? `<div id="chart"></div>` : "");
      this._shell(title, chips, HM.esc(bits), body, [
        { id: "refresh", label: this.T("Plan again", "Opnieuw plannen"), icon: "mdi:refresh",
          run: () => HM.service(this, h, "mpc_heating", "refresh", {}, this.T("New plan requested", "Nieuw plan aangevraagd")) },
      ]);
      if (c.show_chart !== false) HM.mpcJson().then(D => this._chartInto(D));
    }
    _chartInto(D) {
      const el = this.shadowRoot.getElementById("chart");
      if (!el || !D || !D.future) return;
      const F = D.future, n = (F.P || []).length;
      if (!n) return;
      const t0 = (D.t_now ? D.t_now * 1000 : Date.parse(D.generated)) || Date.now(), step = (D.step_s || 900) * 1000;
      const xl = []; for (let i = 0; i < n; i += 24) xl.push([i, HM.time(this._hass, (t0 + i * step) / 1000)]);
      el.innerHTML =
        HM.chart({ label: "price", height: 90, fmt: v => v.toFixed(2), xlabels: xl, series: [
          { name: this.T(`Price ${HM.cur(this._hass)}/kWh`, `Prijs ${HM.cur(this._hass)}/kWh`), data: (F.price_eff && F.price_eff.some(v => v != null) ? F.price_eff : F.price) || [], color: HM.COL.price, step: true },
        ] }) +
        HM.chart({ label: "heat pump", height: 100, zero: true, fmt: v => Math.round(v), xlabels: xl, series: [
          { name: this.T("Heat pump with HeatMind (W)", "Warmtepomp met HeatMind (W)"), data: F.P || [], color: HM.COL.plan, area: true },
          { name: this.T("Normal schedule", "Normaal schema"), data: F.P_base || [], color: HM.COL.base, dash: true, width: 1.2 },
        ] });
    }
  }

  /* ================================================================== health card */
  class HeatmindHealthCard extends HM.HMCard {
    static getStubConfig() { return {}; }
    static getConfigForm() {
      return { schema: [
        { name: "title", selector: { text: {} } },
        { name: "show_ok", selector: { boolean: {} } },
        { name: "show_entities", selector: { boolean: {} } },
      ], computeLabel: s => ({ title: "Title", show_ok: "Show the checks that are fine", show_entities: "Show the entity list" }[s.name]) };
    }
    _watch() { return [HM.STATUS]; }
    _fmt(v, depth = 0) {
      // the integration sometimes puts structured data in a detail: show it readable, not as JSON
      if (v == null) return "";
      if (typeof v !== "object") return this.tr(String(v));
      if (Array.isArray(v)) return v.map(x => this._fmt(x, depth + 1)).filter(Boolean).join(", ");
      return Object.entries(v).map(([k, x]) => {
        if (x && typeof x === "object" && !Array.isArray(x) && ("reason" in x || "until" in x))
          return `${k}: ${this.tr(x.reason || "")}${x.until ? ` (${this.T("until", "tot")} ${HM.time(this._hass, x.until)})` : ""}`;
        if (k === "until" || k === "t") return `${this.T("until", "tot")} ${HM.time(this._hass, x)}`;
        return `${k}: ${this._fmt(x, depth + 1)}`;
      }).join("; ");
    }
    _render() {
      const h = this._hass, c = this._config;
      const title = c.title != null ? c.title : this.T("Health", "Gezondheid");
      const status = HM.st(h, HM.STATUS);
      if (!status) return this._missing(title);
      const hl = (status.attributes || {}).health || {};
      const lvl = hl.level;
      const lt = hl.level_text;
      const levelText = lt && typeof lt === "object" ? (lt[lvl] || lt[String(lvl)] || "") : (lt || "");
      const color = lvl >= 5 ? "var(--success-color, #2e7d32)" : lvl >= 4 ? "var(--success-color, #43a047)" : lvl >= 2 ? "var(--info-color, #039be5)" : "var(--warning-color, #ffa600)";
      const chips = lvl != null ? this._chip(`${this.T("Level", "Niveau")} ${lvl}`, color) : "";
      const order = { fail: 0, warn: 1, info: 2, ok: 3 };
      const checks = (hl.checks || []).slice().sort((a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2));
      const row = ck => {
        const L = HM.LEVEL[ck.status] || HM.LEVEL.info;
        const det = this._fmt(ck.detail), adv = this._fmt(ck.advice);
        return `<div class="row"><ha-icon icon="${L.icon}" style="color:${L.color}"></ha-icon><div class="txt">` +
          `<div class="ttl">${HM.esc(this.tr(ck.title || ck.id))}</div>` +
          (det ? `<div class="det">${HM.esc(det)}</div>` : "") + (adv && ck.status !== "ok" ? `<div class="adv">${HM.esc(adv)}</div>` : "") +
          `</div></div>`;
      };
      const bad = checks.filter(x => x.status !== "ok"), good = checks.filter(x => x.status === "ok");
      const apiMsg = HM.apiNotice(h, (status.attributes || {}).api);
      let body = apiMsg ? `<div class="adv" style="color:var(--warning-color);margin-bottom:6px">${HM.esc(apiMsg)}</div>` : "";
      body += levelText ? `<div class="muted small" style="margin-bottom:4px">${HM.esc(this.tr(levelText))}</div>` : "";
      body += bad.map(row).join("");
      if (good.length) body += c.show_ok ? good.map(row).join("")
        : `<details><summary>${this.T(`${good.length} ${good.length === 1 ? "check is" : "checks are"} fine`, `${good.length} ${good.length === 1 ? "controle" : "controles"} in orde`)}</summary>${good.map(row).join("")}</details>`;
      if (!checks.length) body += `<div class="empty">${this.T("No health report yet.", "Nog geen gezondheidsrapport.")}</div>`;
      const ents = (hl.entities || []).filter(e => e.entity);
      if (ents.length && c.show_entities !== false) {
        body += `<details><summary>${this.T("Entities", "Entiteiten")} (${ents.length})</summary><table class="t">` +
          ents.map(e => `<tr class="click" data-more="${HM.esc(e.entity)}"><td>${HM.esc(this.tr(e.role || ""))}</td>` +
            `<td class="muted small">${HM.esc(e.entity)}</td><td style="color:${e.status === "ok" ? "inherit" : (e.critical ? "var(--error-color)" : "var(--warning-color)")}">${HM.esc(this.tr(e.status || ""))}</td></tr>`).join("") +
          `</table></details>`;
      }
      this._shell(title, chips, "", body, [
        { id: "fit", label: this.T("Fit the model now", "Model nu fitten"), icon: "mdi:brain",
          run: () => HM.service(this, h, "mpc_heating", "fit_now", {}, this.T("Fit started; this takes a few minutes", "Fit gestart; dit duurt een paar minuten")) },
        { id: "refresh", label: this.T("Check again", "Opnieuw controleren"), icon: "mdi:refresh",
          run: () => HM.service(this, h, "mpc_heating", "refresh", {}, this.T("Refreshing", "Wordt ververst")) },
      ]);
    }
  }

  /* ================================================================== outlook card */
  class HeatmindOutlookCard extends HM.HMCard {
    static getStubConfig() { return {}; }
    static getConfigForm() {
      return { schema: [{ name: "title", selector: { text: {} } }], computeLabel: () => "Title" };
    }
    _watch() { return [HM.STATUS]; }
    _render() {
      const h = this._hass, c = this._config;
      const title = c.title != null ? c.title : this.T("Next 7 days", "Komende 7 dagen");
      const status = HM.st(h, HM.STATUS);
      if (!status) return this._missing(title);
      const o = (status.attributes || {}).outlook;
      const act = [{ id: "now", label: this.T("Recalculate", "Opnieuw berekenen"), icon: "mdi:refresh",
        run: () => HM.service(this, h, "mpc_heating", "outlook_now", {}, this.T("Outlook is being recalculated", "Vooruitblik wordt herberekend")) }];
      if (!o) return this._shell(title, "", "", `<div class="empty">${this.T("No outlook yet; it is calculated every hour.", "Nog geen vooruitblik; die wordt elk uur berekend.")}</div>`, act);
      const at = hrs => HM.day(h, Date.now() + hrs * 3600e3);
      const parts = [];
      const cs = o.cold_snap || {};
      if (cs.strength > 0) {
        parts.push(`<div class="row"><ha-icon icon="mdi:snowflake-alert" style="color:var(--info-color,#039be5)"></ha-icon><div class="txt">` +
          `<div class="ttl">${this.T("Cold snap ahead", "Koufront op komst")}</div><div class="det">` +
          this.T(`Outside can drop to ${this.n(cs.min_p10, 1)} °C around ${at(cs.at_h)} (${this.n(cs.drop_k, 1)} K colder). `,
                 `Buiten kan het zakken tot ${this.n(cs.min_p10, 1)} °C rond ${at(cs.at_h)} (${this.n(cs.drop_k, 1)} K kouder). `) +
          (cs.reacts !== false ? this.T("HeatMind plans further ahead and preheats.", "HeatMind plant verder vooruit en verwarmt voor.")
            : o.ahead_h > 0 && (HM.st(h, "switch.mpc_heating_anticipate_cold_snap") || {}).state !== "off"
              ? this.T(`HeatMind reacts from ${this.n(o.ahead_h, 0)} hours before it.`, `HeatMind reageert vanaf ${this.n(o.ahead_h, 0)} uur van tevoren.`)
              : this.T("HeatMind does not react ahead of it.", "HeatMind reageert er niet van tevoren op.")) +
          `</div></div></div>`);
      } else {
        parts.push(`<div class="row"><ha-icon icon="mdi:weather-partly-cloudy" style="color:var(--success-color,#43a047)"></ha-icon><div class="txt">` +
          `<div class="ttl">${this.T("No cold snap in the next 5 days", "Geen koufront de komende 5 dagen")}</div></div></div>`);
      }
      const alerts = o.comfort_alerts || o.alerts || [];
      if (alerts.length) parts.push(`<div class="row"><ha-icon icon="mdi:thermometer-alert" style="color:var(--warning-color,#ffa600)"></ha-icon><div class="txt">` +
        `<div class="ttl">${this.T("Comfort risks", "Comfortrisico's")}</div>` +
        alerts.slice(0, 5).map(a => `<div class="det">${HM.esc(a.zone || "")}: ${this.T(`may drop to ${this.n(a.min_p10, 1)} °C (setpoint ${this.n(a.sp, 1)} °C) around ${at(a.at_h)}`,
          `kan zakken tot ${this.n(a.min_p10, 1)} °C (setpoint ${this.n(a.sp, 1)} °C) rond ${at(a.at_h)}`)}</div>`).join("") + `</div></div>`);
      const ev = (o.ev_windows || []).filter(d => (d.windows || []).length && d.kwh);
      if (ev.length) parts.push(`<div class="row"><ha-icon icon="mdi:ev-station" style="color:var(--primary-color)"></ha-icon><div class="txt">` +
        `<div class="ttl">${this.T("Best times to charge the car", "Beste laadmomenten auto")}</div>` +
        ev.slice(0, 3).map(d => `<div class="det">${HM.day(h, d.date)}: ` + (d.windows || []).map(w =>
          `${HM.time(h, w.start)} (${this.n(w.hours, 0)} ${this.T("h", "u")}, ${this.n(w.kwh, 1)} kWh)`).join(", ") + `</div>`).join("") + `</div></div>`);
      const bat = o.battery;
      if (bat && bat.cap_kwh) parts.push(`<div class="row"><ha-icon icon="mdi:home-battery" style="color:var(--primary-color)"></ha-icon><div class="txt">` +
        `<div class="ttl">${this.T("Home battery", "Thuisbatterij")} ${this.n(bat.cap_kwh, 1)} kWh</div><div class="det">` +
        this.T(`saves about ${HM.money(this._hass, bat.week_saving_eur, 2)} this week`, `bespaart deze week ongeveer ${HM.money(this._hass, bat.week_saving_eur, 2)}`) + `</div></div></div>`);
      const sol = o.solar || {}, sd = (sol.days || []).filter(d => d.surplus_kwh > 0.05);
      if (sd.length) {
        const pol = { auto: this.T("use it yourself when exporting pays less", "zelf gebruiken als terugleveren minder oplevert"),
          self_consume: this.T("always use it yourself first", "altijd eerst zelf gebruiken"), export_first: this.T("plan on the grid price only", "alleen op de netprijs plannen") }[sol.policy] || HM.esc(sol.policy || "");
        parts.push(`<div class="row"><ha-icon icon="mdi:solar-power-variant" style="color:var(--warning-color,#ffa600)"></ha-icon><div class="txt">` +
          `<div class="ttl">${this.T("Solar surplus", "Zonne-overschot")}</div><div class="det">${this.T("Policy", "Beleid")}: ${pol}</div>` +
          `<table class="t"><tr><th>${this.T("Day", "Dag")}</th><th class="n">${this.T("surplus", "over")}</th><th class="n">${this.T("own use", "zelf")}</th><th class="n">${this.T("battery", "accu")}</th><th class="n">${this.T("export", "terug")}</th></tr>` +
          sd.slice(0, 7).map(d => `<tr><td>${HM.day(h, d.date)}</td>` + ["surplus_kwh", "self_kwh", "battery_kwh", "export_kwh"].map(k => `<td class="n">${this.n(d[k], 1)}</td>`).join("") + `</tr>`).join("") +
          `</table><div class="det">kWh</div></div></div>`);
      }
      const isl = (o.island || []).filter(r => r.coast_h_p50 != null || r.hours_p50 != null);
      if (isl.length) {
        const hasBat = isl.some(r => r.hours_p50 != null);
        parts.push(`<div class="row"><ha-icon icon="mdi:transmission-tower-off" style="color:var(--secondary-text-color)"></ha-icon><div class="txt">` +
          `<div class="ttl">${this.T("In a power cut", "Bij een stroomuitval")}</div>` +
          `<table class="t"><tr><th>${this.T("Day", "Dag")}</th>${hasBat ? `<th class="n">${this.T("on battery", "op de accu")}</th>` : ""}<th class="n">${this.T("warm enough without heating", "warm genoeg zonder verwarming")}</th></tr>` +
          isl.slice(0, 7).map(r => `<tr><td>${HM.day(h, r.date)}</td>${hasBat ? `<td class="n">${r.hours_p50 != null ? this.n(r.hours_p50, 0) + " " + this.T("h", "u") : "—"}</td>` : ""}` +
            `<td class="n">${r.coast_h_p50 != null ? this.n(r.coast_h_p50, 1) + " " + this.T("h", "u") : "—"}</td></tr>`).join("") + `</table></div></div>`);
      }
      const made = o.t ? `${this.T("calculated", "berekend")} ${HM.time(h, o.t, true)}` : "";
      this._shell(title, "", HM.esc(made), parts.join(""), act);
    }
  }
