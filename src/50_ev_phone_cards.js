  /* ================================================================== car charging & phone cards
   * heatmind-ev-card: the car HeatMind charges - charge level to target, plugged in / charging, ready
   *   by, what is still needed and the latest start, the reason this quarter, charging control, mode
   *   and ready days as buttons, and the 36 h plan as bars.
   * heatmind-phone-card: one glance on a phone - inside and outside, the plan for the next hours,
   *   battery and car, and one warning line (the first open incident). */
  const EVE = {
    control: "switch.mpc_heating_ev_control", mode: "select.mpc_heating_ev_mode", ready: "time.mpc_heating_ev_ready",
    target: "number.mpc_heating_ev_target", min: "number.mpc_heating_ev_min",
    days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map(d => `switch.mpc_heating_ev_day_${d}`),
  };
  const evAttr = h => (((HM.attr(h, HM.STATUS).plan || {}).extras || {}).ev) || null;
  const EV_WHY_NL = {
    "solar surplus": "zonne-overschot", "cheapest quarters": "goedkoopste kwartieren", "solar not enough": "zon niet genoeg",
    "not connected": "niet aangesloten", "charge level unknown": "laadniveau onbekend", "EV charging off": "laden staat uit",
    "mode now": "stand nu laden", "charge now (mode now)": "stand nu laden", "at target": "op het doel", "hold": "wachten",
    "late: charging to make the ready-by time": "laat: laden om op tijd klaar te zijn", "ready-by time is now: charging": "klaar-om-tijd is nu: laden",
  };
  const evWhy = (h, r) => {
    if (!r) return "–";
    const nl = HM.lang(h) === "nl";
    let m = String(r).match(/^ready by (\d\d:\d\d): (.+)$/);
    if (m) return nl ? `klaar om ${m[1]}: ${EV_WHY_NL[m[2]] || m[2]}` : r;
    m = String(r).match(/^below the minimum (\d+) %$/);
    if (m) return nl ? `onder het minimum van ${m[1]} %` : r;
    m = String(r).match(/^cheap \(([-\d.]+) /);
    if (m) return `${nl ? "goedkoop" : "cheap"} (${HM.money(h, +m[1], 2)}/kWh)`;
    return nl ? (EV_WHY_NL[r] || r) : r;
  };

  class HeatmindEVCard extends HM.HMCard {
    static getStubConfig() { return {}; }
    static getConfigForm() { return { schema: [{ name: "title", selector: { text: {} } }], computeLabel: () => "Title" }; }
    _watch() { return [HM.STATUS, EVE.control, EVE.mode, EVE.ready, EVE.target, EVE.min, ...EVE.days]; }
    getCardSize() { return 5; }
    _css() {
      return `.ev{display:flex;gap:14px;align-items:center}.ev .big{font-size:1.6em;font-weight:600}
        .btns{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.btns button{border:1px solid var(--divider-color,#555);background:none;
        color:var(--primary-text-color);border-radius:14px;padding:3px 10px;cursor:pointer;font:inherit}
        .btns button[aria-pressed=true]{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:var(--primary-color)}
        svg.plan{width:100%;height:56px;display:block}.kv{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;font-size:.92em}
        .kv span:nth-child(odd){color:var(--secondary-text-color)}
        .set{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center;margin:8px 0;font-size:.92em}
        .set span:first-child,.set .lab{color:var(--secondary-text-color)}.set input[type=range]{width:100%;accent-color:var(--primary-color)}
        .set input[type=time]{background:none;color:var(--primary-text-color);border:1px solid var(--divider-color,#555);border-radius:6px;padding:2px 6px;font:inherit}
        .set b{font-variant-numeric:tabular-nums;min-width:3.2em;text-align:right}
        .now{display:flex;align-items:center;gap:8px;margin:8px 0}.now button{flex:1;border:none;border-radius:18px;padding:8px 12px;font:inherit;font-weight:600;cursor:pointer;
        background:var(--primary-color);color:var(--text-primary-color,#fff)}.now button.on{background:var(--warning-color,#ffa600)}`;
    }
    _render() {
      const h = this._hass, c = this._config, T = this.T.bind(this);
      const title = c.title != null ? c.title : T("Car charging", "Auto laden");
      if (!HM.st(h, HM.STATUS)) return this._missing(title);
      const ev = evAttr(h);
      if (!ev || !ev.charge) return this._shell(title, "", "", `<div class="empty">${T("HeatMind does not charge a car yet (Configure → Devices → Electric car: the charger's current entity).",
        "HeatMind laadt nog geen auto (Configureren → Apparaten → Elektrische auto: de stroom-entiteit van de laadpaal).")}</div>`);
      const ch = ev.charge, st = e => (HM.st(h, e) || {}).state;
      const ctl = st(EVE.control) === "on", mode = st(EVE.mode) || ev.mode || "cheapest";
      const chips = this._chip(ev.connected ? (ch.amps_now > 0 ? T("charging", "laden") : T("plugged in", "ingeplugd")) : T("not plugged in", "niet ingeplugd"),
        ev.connected ? (ch.amps_now > 0 ? "var(--success-color,#43a047)" : "var(--info-color,#039be5)") : "var(--secondary-text-color)") +
        this._chip(ctl ? T("HeatMind controls", "HeatMind stuurt") : T("plan only", "alleen plan"),
          ctl ? "var(--success-color,#43a047)" : "var(--secondary-text-color)") +
        (ev.fuse_limited ? this._chip(T("fuse limit", "zekering"), "var(--warning-color,#ffa600)") : "");
      const soc = ev.soc, tgt = ev.target_pct;
      const R = 26, C = 2 * Math.PI * R, f = v => Math.max(0, Math.min(1, (v || 0) / 100));
      const ring = `<svg viewBox="0 0 64 64" width="68" height="68"><circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--divider-color,#444)" stroke-width="7"/>` +
        `<circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--primary-color)" stroke-width="7" stroke-dasharray="${f(soc) * C} ${C}" transform="rotate(-90 32 32)"/>` +
        (tgt != null ? `<line x1="32" y1="2" x2="32" y2="10" stroke="var(--success-color,#43a047)" stroke-width="3" transform="rotate(${f(tgt) * 360} 32 32)"/>` : "") +
        `<text x="32" y="36" text-anchor="middle" font-size="13" fill="currentColor">${soc != null ? Math.round(soc) + "%" : "–"}</text></svg>`;
      const tm = t => t ? HM.time(h, t, true) : "–";
      const sp = ch.speed || {};
      let body = `<div class="ev">${ring}<div><div class="big">${soc != null ? `${this.n(soc, 0)} % → ${this.n(tgt, 0)} %` : "–"}</div>` +
        `<div>${ch.amps_now > 0 ? `${this.n(ch.amps_now, 0)} A · ${this.n(ch.w_now / 1000, 1)} kW` : T("not charging", "niet laden")} — ${HM.esc(evWhy(h, ch.reason))}</div></div></div>`;
      body += `<div class="kv" style="margin-top:8px"><span>${T("Ready by", "Klaar om")}</span><span>${tm(ch.ready_t)}</span>` +
        `<span>${T("Still needed", "Nog nodig")}</span><span>${ch.need_kwh ? this.n(ch.need_kwh, 1) + " kWh" : "–"}</span>` +
        `<span>${T("Latest start", "Uiterlijk beginnen")}</span><span>${tm(ch.start_t)}</span>` +
        `<span>${T("Charging speed", "Laadsnelheid")}</span><span>${this.n((sp.full_w || 0) / 1000, 1)} kW${sp.learned ? " · " + T("learned", "geleerd") : ""}</span></div>`;
      // charge now: a one-off (HeatMind >= 1.41 goes back to the previous mode at the target or on unplugging)
      const prevMode = ((HM.st(h, EVE.mode) || {}).attributes || {}).previous || "cheapest";
      body += `<div class="now"><button data-ev="now:${mode === "now" ? "stop" : "go"}" class="${mode === "now" ? "on" : ""}">` +
        (mode === "now" ? T("Stop charging now", "Stop met nu laden") : T("Start charging now", "Nu laden tot het doel")) + `</button></div>`;
      // the three settings that matter most, right on the card: ready by, target, minimum
      const numSt = e => { const x = HM.st(h, e); return x ? { v: parseFloat(x.state), a: x.attributes || {} } : null; };
      const tg = numSt(EVE.target), mn = numSt(EVE.min), rd = HM.st(h, EVE.ready);
      const slider = (k, e, o, lab) => o ? `<span>${lab}</span><input type="range" data-set="${k}" min="${o.a.min ?? 0}" max="${o.a.max ?? 100}" step="${o.a.step ?? 5}" value="${isNaN(o.v) ? 0 : o.v}" aria-label="${HM.esc(lab)}"><b data-out="${k}">${isNaN(o.v) ? "–" : this.n(o.v, 0) + " %"}</b>` : "";
      body += `<div class="set">` +
        (rd ? `<span>${T("Ready by", "Klaar om")}</span><input type="time" data-set="ready" value="${String(rd.state || "").slice(0, 5)}" aria-label="${T("Ready by", "Klaar om")}"><b></b>` : "") +
        slider("target", EVE.target, tg, T("Target", "Doel")) + slider("min", EVE.min, mn, T("Minimum", "Minimum")) + `</div>`;
      const MODES = { cheapest: T("Cheapest", "Goedkoopst"), solar: T("Solar first", "Zon eerst"), now: T("Now", "Nu"), off: T("Off", "Uit") };
      body += `<div class="btns">` + Object.keys(MODES).map(m => `<button data-ev="mode:${m}" aria-pressed="${m === mode}">${HM.esc(MODES[m])}</button>`).join("") + `</div>`;
      const DAYS = HM.lang(h) === "nl" ? ["ma", "di", "wo", "do", "vr", "za", "zo"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      body += `<div class="btns">` + EVE.days.map((e, i) => `<button data-ev="day:${i}" aria-pressed="${st(e) === "on"}">${DAYS[i]}</button>`).join("") + `</div>`;
      const steps = ev.steps || [];
      if (steps.length) {
        const W = 360, H = 50, mx = Math.max(16, ...steps.map(s => s.a || 0)), bw = W / steps.length;
        body += `<svg class="plan" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${T("Charging plan next 36 hours", "Laadplan komende 36 uur")}">` +
          steps.map((s, i) => s.a > 0 ? `<rect x="${(i * bw).toFixed(1)}" y="${(H - (H - 4) * s.a / mx).toFixed(1)}" width="${Math.max(bw - .4, .4).toFixed(1)}" height="${((H - 4) * s.a / mx).toFixed(1)}" fill="var(--primary-color)"/>` : "").join("") +
          `<line x1="0" x2="${W}" y1="${H - .5}" y2="${H - .5}" stroke="var(--divider-color,#555)"/></svg>` +
          `<div class="det" style="font-size:.8em;color:var(--secondary-text-color)">${T("charging plan, next 36 h", "laadplan, komende 36 u")}</div>`;
      }
      this._shell(title, chips, "", body, [
        { id: "ctl", label: ctl ? T("Stop controlling", "Sturen uit") : T("Let HeatMind charge", "HeatMind laat laden"), icon: "mdi:ev-station",
          run: () => HM.service(this, h, "switch", ctl ? "turn_off" : "turn_on", { entity_id: EVE.control }) },
      ]);
      this.shadowRoot.querySelectorAll("[data-ev]").forEach(b => b.addEventListener("click", ev2 => {
        ev2.stopPropagation();
        const [k, v] = b.dataset.ev.split(":");
        if (k === "mode") HM.service(this, h, "select", "select_option", { entity_id: EVE.mode, option: v });
        else if (k === "now") HM.service(this, h, "select", "select_option", { entity_id: EVE.mode, option: v === "go" ? "now" : (prevMode === "now" ? "cheapest" : prevMode) });
        else { const e = EVE.days[+v]; HM.service(this, h, "switch", st(e) === "on" ? "turn_off" : "turn_on", { entity_id: e }); }
      }));
      // settings: the value shows while dragging, the entity is set on release
      this.shadowRoot.querySelectorAll("[data-set]").forEach(inp => {
        const k = inp.dataset.set, out = this.shadowRoot.querySelector(`[data-out="${k}"]`);
        inp.addEventListener("click", e => e.stopPropagation());
        inp.addEventListener("input", () => { if (out) out.textContent = this.n(+inp.value, 0) + " %"; });
        inp.addEventListener("change", () => {
          if (k === "ready") { if (inp.value) HM.service(this, h, "time", "set_value", { entity_id: EVE.ready, time: inp.value + ":00" }); }
          else HM.service(this, h, "number", "set_value", { entity_id: EVE[k], value: +inp.value });
        });
      });
    }
  }

  class HeatmindPhoneCard extends HM.HMCard {
    static getStubConfig() { return {}; }
    static getConfigForm() { return { schema: [{ name: "title", selector: { text: {} } }], computeLabel: () => "Title" }; }
    getCardSize() { return 3; }
    getGridOptions() { return { columns: 6, min_columns: 3 }; }
    _css() {
      return `.ph{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}.ph b{display:block;font-size:1.35em}
        .ph span{font-size:.8em;color:var(--secondary-text-color)}.warn{margin-top:8px;color:var(--warning-color,#ffa600);font-size:.9em}
        svg.sp{width:100%;height:34px;display:block;margin-top:6px}`;
    }
    _render() {
      const h = this._hass, c = this._config, T = this.T.bind(this);
      const title = c.title != null ? c.title : "HeatMind";
      if (!HM.st(h, HM.STATUS)) return this._missing(title);
      const a = HM.attr(h, HM.STATUS), P = a.plan || {};
      const meas = Object.values(P.measured || {}).filter(v => v != null);
      const inside = meas.length ? meas.reduce((s, v) => s + v, 0) / meas.length : null;
      const b = P.battery || a.battery || null, ev = (P.extras || {}).ev || null;
      const cell = (val, lab) => `<div><b>${val}</b><span>${HM.esc(lab)}</span></div>`;
      let body = `<div class="ph">` + cell(inside != null ? this.n(inside, 1) + "°" : "–", T("inside", "binnen")) +
        cell(P.t_out != null ? this.n(P.t_out, 1) + "°" : "–", T("outside", "buiten")) +
        (b && b.soc_pct != null ? cell(this.n(b.soc_pct, 0) + "%", T("battery", "batterij"))
          : ev && ev.soc != null ? cell(this.n(ev.soc, 0) + "%", T("car", "auto"))
          : cell(P.price != null ? HM.money(h, P.price, 2) : "–", T("price now", "prijs nu"))) + `</div>`;
      // the next hours: planned supply (or the price) as a sparkline
      const ser = ((P.series || {}).sup || []).slice(0, 48);
      const pr = ser.length ? ser : ((P.inp_series || {}).price || []).slice(0, 48);
      if (pr.length > 2) {
        const mn = Math.min(...pr), mx = Math.max(...pr), W = 200, H = 30;
        const pts = pr.map((v, i) => `${(i * W / (pr.length - 1)).toFixed(1)},${(H - 2 - (H - 4) * (v - mn) / ((mx - mn) || 1)).toFixed(1)}`).join(" ");
        body += `<svg class="sp" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--accent-color,#ff9800)" stroke-width="2"/></svg>` +
          `<div style="font-size:.75em;color:var(--secondary-text-color)">${ser.length ? T("planned supply, next 12 h", "geplande aanvoer, komende 12 u") : T("price, next 12 h", "prijs, komende 12 u")}</div>`;
      }
      if (ev && ev.charge && ev.connected)
        body += `<div style="margin-top:6px;font-size:.9em">🚗 ${this.n(ev.soc, 0)} % → ${this.n(ev.target_pct, 0)} % · ${HM.esc(evWhy(h, ev.charge.reason))}</div>`;
      const inc = ((P.incidents || {}).open || [])[0];
      const INC = { backup: T("Power cut (backup mode)", "Stroomstoring (noodstand)"), grid_doubt: T("Grid status doubtful", "Stroomstoring twijfelachtig"),
        safety_net: T("Comfort safety net", "Comfort-vangnet"), fallback: T("No optimised plan", "Geen geoptimaliseerd plan") };
      if (inc) body += `<div class="warn">⚠ ${HM.esc(INC[inc.kind] || inc.kind)}${inc.v && inc.v.zones ? ": " + HM.esc(inc.v.zones) : ""}</div>`;
      this._shell(title, "", "", body);
    }
  }
