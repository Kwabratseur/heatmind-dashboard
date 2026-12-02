/* HeatMind Dashboard — HACS frontend plugin (cards for the mpc_heating integration).
 *
 * Cards (all registered by this one file):
 *   - custom:heatmind-card         status + live strip + shadow plan + marker/fit/refresh buttons
 *   - custom:heatmind-house-card   generated house cross-section from the integration's
 *                                  layout attribute (floors, rooms, temps, controlled)
 *   - custom:heatmind-health-card  health/level report (health attribute) + house scan button
 *   - custom:heatmind-outlook-card 7-day outlook (cold snap, EV windows, battery, island,
 *                                  comfort alerts) + outlook_now button
 *
 * Data source: sensor.mpc_heating_status / sensor.mpc_heating_plan / switch.mpc_heating_active
 * (provided by the HeatMind custom integration, repo Kwabratseur/HeatMind).
 */
(function () {
  "use strict";
  window.__heatmindDashV = "1.3.9";   // per release ophogen: bust de iframe-cache van mpc.html/house_overview.html

  function st(hass, eid) { return (hass && hass.states[eid]) || {}; }

  /* ---------------- card-editor presets ----------------
   * getStubConfig() on each card gives the Lovelace card picker a working default;
   * getConfigElement() opens a small visual editor (preset dropdown + title, and for
   * heatmind-page also page/url) that fires the standard config-changed event. */
  const PRESETS = {
    "heatmind-card": [
      { name: "Status + live + plan", config: { title: "HeatMind" } },
      { name: "Compacte status", config: { title: "MPC status" } },
    ],
    "heatmind-house-card": [
      { name: "Huisoverzicht (verdiepingen)", config: { title: "Huis" } },
    ],
    "heatmind-health-card": [
      { name: "Gezondheid + checks", config: { title: "Gezondheid" } },
    ],
    "heatmind-outlook-card": [
      { name: "Vooruitblik 7 dagen", config: { title: "Vooruitblik 7 dagen" } },
    ],
    "heatmind-page": [
      { name: "Huisoverzicht (pagina)", config: { page: "house", title: "Huisoverzicht" } },
      { name: "Regeling / MPC (pagina)", config: { page: "mpc", title: "Regeling (MPC)" } },
    ],
  };

  class HeatmindConfigEditor extends HTMLElement {
    set hass(h) { this._hass = h; }
    set config(cfg) { this._config = Object.assign({}, cfg); this._render(); }
    _render() {
      if (!this._config) return;
      const type = (this._config.type || "").replace(/^custom:/, "");
      const presets = PRESETS[type] || [];
      const opts = presets.map((p, i) => `<option value="${i}">${p.name}</option>`).join("");
      const pageBits = type === "heatmind-page"
        ? `<label style="font-size:12px">Pagina<select id="page" style="font:inherit;width:100%">` +
          `<option value="house"${this._config.page === "house" ? " selected" : ""}>Huisoverzicht</option>` +
          `<option value="mpc"${this._config.page !== "house" ? " selected" : ""}>Regeling (MPC)</option></select></label>` +
          `<label style="font-size:12px">Eigen URL (optioneel)<input id="url" type="text" style="font:inherit;width:100%"` +
          ` value="${this._config.url || ""}" placeholder="/local/house/mpc.html"></label>`
        : "";
      this.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;padding:4px 0">` +
        (opts ? `<label style="font-size:12px">Preset<select id="preset" style="font:inherit;width:100%">${opts}</select></label>` : "") +
        `<label style="font-size:12px">Titel<input id="title" type="text" style="font:inherit;width:100%" value="${this._config.title || ""}"></label>` +
        pageBits + `</div>`;
      const fire = () => {
        const cfg = Object.assign({}, this._config);
        const t = this.querySelector("#title");
        if (t) cfg.title = t.value;
        const pg = this.querySelector("#page");
        if (pg && (pg.value === "house" || pg.value === "mpc")) cfg.page = pg.value;
        const u = this.querySelector("#url");
        if (u) { if (u.value) cfg.url = u.value; else delete cfg.url; }
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
      };
      const sel = this.querySelector("#preset");
      if (sel) sel.onchange = () => {
        const p = presets[Number(sel.value)];
        if (p) { this._config = Object.assign({}, this._config, p.config); this._render(); fire(); }
      };
      this.querySelector("#title").oninput = fire;
      const pg = this.querySelector("#page"); if (pg) pg.onchange = fire;
      const u = this.querySelector("#url"); if (u) u.oninput = fire;
    }
  }

  /* ---------------- status / plan card ---------------- */
  class HeatmindCard extends HTMLElement {
    set hass(h) { this._hass = h; this._render(); }
    setConfig(cfg) { this._title = cfg.title || "HeatMind"; }
    static getStubConfig() { return Object.assign({}, PRESETS["heatmind-card"][0].config); }
    getConfigElement() { return document.createElement("heatmind-config-editor"); }
    getCardSize() { return 4; }
    _call(d, s, data) { this._hass.callService(d, s, data); }
    _render() {
      const h = this._hass; if (!h) return;
      const status = st(h, "sensor.mpc_heating_status");
      const plan = st(h, "sensor.mpc_heating_plan");
      const marker = st(h, "switch.mpc_heating_active");
      const markerOn = marker.state === "on";
      const p = plan.attributes || {};
      const live = (status.attributes || {}).live || {};
      const zones = Object.entries(p.zones || {}).map(([n, z]) =>
        `<tr><td>${n}</td><td>${(p.measured && p.measured[n] != null) ? p.measured[n] + " °C" : "—"}</td>` +
        `<td>${z.sp_now != null ? z.sp_now + " °C" : "—"}</td></tr>`).join("");
      const liveBits = [
        live.t_out != null ? `buiten ${live.t_out} °C` : null,
        live.price != null ? `prijs €${Number(live.price).toFixed(3)}` : null,
        live.hp_power_w != null ? `WP ${Math.round(live.hp_power_w)} W` : null,
        live.battery_soc != null ? `accu ${live.battery_soc}%` : null,
        live.next_cycle_in_s != null ? `volgende cyclus over ${Math.round(live.next_cycle_in_s / 60)} min` : null,
      ].filter(Boolean).join(" · ");
      this.innerHTML = `<ha-card><div style="padding:12px">
        <div style="font-weight:600">${this._title || "HeatMind"} — ${markerOn ? "active (HACS)" : "shadow (AppDaemon in control)"}</div>
        ${liveBits ? `<div style="font-size:11px;opacity:.75;margin-top:2px">live: ${liveBits}</div>` : ""}
        <table style="border-collapse:collapse;font-size:13px;margin-top:6px">
          <tr><th align="left">zone</th><th align="left">measured</th><th align="left">plan sp</th></tr>${zones}
        </table>
        <div style="margin-top:6px;font-size:12px;opacity:.8">plan: ${plan.state || "—"} ·
          ${p.kwh != null ? p.kwh.toFixed(1) + " kWh" : ""} · ${p.cost != null ? "€" + Number(p.cost).toFixed(2) : ""} ·
          sup ${p.sup_now ?? "—"} °C · need ${p.need_w ?? "—"} W${p.error ? " · error: " + p.error : ""}</div>
        <div style="margin-top:8px;display:flex;gap:6px">
          <mwc-button id="mk">${markerOn ? "Marker off (AppDaemon takes over)" : "Marker on (HACS takes over)"}</mwc-button>
          <mwc-button id="fit">fit_now</mwc-button>
          <mwc-button id="ref">refresh</mwc-button>
        </div></div></ha-card>`;
      this.querySelector("#mk").onclick = () =>
        this._call("switch", markerOn ? "turn_off" : "turn_on", { entity_id: "switch.mpc_heating_active" });
      this.querySelector("#fit").onclick = () => this._call("mpc_heating", "fit_now", {});
      this.querySelector("#ref").onclick = () => this._call("mpc_heating", "refresh", {});
    }
  }

  /* ---------------- house cross-section card ---------------- */
  class HeatmindHouseCard extends HTMLElement {
    set hass(h) { this._hass = h; this._render(); }
    setConfig(cfg) { this._title = cfg.title || "House"; }
    static getStubConfig() { return Object.assign({}, PRESETS["heatmind-house-card"][0].config); }
    getConfigElement() { return document.createElement("heatmind-config-editor"); }
    getCardSize() { return 6; }
    _render() {
      const h = this._hass; if (!h) return;
      const a = st(h, "sensor.mpc_heating_status").attributes || {};
      const layout = a.layout || [];
      const floors = {};
      for (const r of layout) (floors[r.floor] = floors[r.floor] || []).push(r);
      const keys = Object.keys(floors).map(Number).sort((x, y) => y - x); // top floor first
      const W = 100, rowH = 26, pad = 6;
      const width = 320, height = keys.length * (rowH + pad) + 20;
      const cols = Math.max(...keys.map(k => floors[k].length), 1);
      const cellW = (width - 20) / cols;
      let svg = `<svg viewBox="0 0 ${width} ${height}" style="width:100%">`;
      keys.forEach((fl, fi) => {
        const y = 10 + fi * (rowH + pad);
        floors[fl].forEach((r, ci) => {
          const x = 10 + ci * cellW;
          const t = r.temp != null ? r.temp : 20;
          const hue = Math.max(0, Math.min(210, 210 - (t - 15) * 18)); // cold blue -> warm red-ish
          const fill = r.controlled ? `hsl(${hue} 60% 32%)` : `hsl(${hue} 25% 22%)`;
          const ent = r.entity ? ` data-ent="${r.entity}" style="cursor:pointer"` : "";
          svg += `<g${ent}><rect x="${x}" y="${y}" width="${cellW - 4}" height="${rowH}" rx="4" fill="${fill}" stroke="#0008"/>` +
                 `<text x="${x + 5}" y="${y + 12}" font-size="9" fill="#fff">${r.name}</text>` +
                 `<text x="${x + 5}" y="${y + 22}" font-size="8" fill="#fffc">${r.temp != null ? r.temp + "°" : ""}</text></g>`;
        });
        svg += `<text x="${width - 4}" y="${y + 12}" font-size="8" fill="#aaa" text-anchor="end">floor ${fl}</text>`;
      });
      svg += "</svg>";
      this.innerHTML = `<ha-card><div style="padding:10px"><div style="font-weight:600">${this._title}</div>${svg}</div></ha-card>`;
      this.querySelectorAll("[data-ent]").forEach(el => {
        el.addEventListener("click", () =>
          this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: el.dataset.ent }, bubbles: true, composed: true })));
      });
    }
  }

  /* ---------------- full-page card: serves the rich HTML pages straight from HACS ----------------
   * HACS serves every file of this repo at /hacsfiles/heatmind-dashboard/, so the dynamic
   * pages need no manual copy to /config/www. The pages self-fit their iframe height
   * (iframe_fit.js) and open native more-info popups for pills/rooms when embedded in HA. */
  class HeatmindPageCard extends HTMLElement {
    set hass(h) { this._hass = h; }
    setConfig(cfg) {
      this._page = cfg.page === "mpc" ? "mpc" : "house";
      this._url = cfg.url || null;
      this._title = cfg.title || (this._page === "mpc" ? "Regeling (MPC)" : "Huisoverzicht");
    }
    static getStubConfig() { return Object.assign({}, PRESETS["heatmind-page"][0].config); }
    getConfigElement() { return document.createElement("heatmind-config-editor"); }
    getCardSize() { return 12; }
    _file(page) { return page === "mpc" ? "mpc.html" : "house_overview.html"; }
    _marker(page) { return page === "mpc" ? "Regelstrategie" : 'id="section"'; }
    _candidates(page) {
      if (this._url) return [this._url];
      const f = this._file(page);
      const out = [];
      // 1 - leid het pad af van onze eigen script-URL: waar HACS de JS serveert, serveert het ook www/
      const self = document.querySelector('script[src*="heatmind-dashboard"]');
      if (self && self.src) out.push(self.src.replace(/heatmind-dashboard\.js.*$/, "") + "www/house/" + f);
      out.push(
        `/hacsfiles/heatmind-dashboard/www/house/${f}`,
        `/local/community/heatmind-dashboard/www/house/${f}`,
        `/local/hacsfiles/heatmind-dashboard/www/house/${f}`,
        `/local/heatmind-dashboard/www/house/${f}`,
        `/local/house/${f}`,
      );
      return [...new Set(out)];
    }
    async _resolve(page) {
      const bust = s => s + (s.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1");
      this._probe = [];
      for (const c of this._candidates(page)) {
        try {
          const r = await fetch(bust(c), { cache: "no-store" });
          const txt = await r.text();
          const looksHtml = /<\s*(!doctype|html)/i.test(txt);
          this._probe.push(`${c} -> HTTP ${r.status}` + (r.ok && txt.includes(this._marker(page)) ? " (marker ok)" : (r.ok && looksHtml ? " (html, geen marker)" : "")));
          if (r.ok && (txt.includes(this._marker(page)) || looksHtml)) return c;
        } catch (e) {
          this._probe.push(`${c} -> fout: ${e.message}`);
        }
      }
      return null;
    }
    async _show(page) {
      this._page = page;
      const frame = this.querySelector("iframe");
      const src = await this._resolve(page);
      if (!src) {
        this.querySelector(".hm-body").innerHTML =
          `<div style="padding:12px;color:#E2675A"><b>${this._title}</b> kon niet geladen worden ` +
          `(geprobeerd: <code>${this._candidates(page).join("</code>, <code>")}</code>).<br>` +
          `HACS → <b>Update</b> op <code>heatmind-dashboard</code>, ververs daarna het dashboard (app-cache legen).</div>` +
          `<div style="font-size:11px;margin-top:4px">De pagina&#39;s staan in de repo onder <code>www/house/</code>. Staat alleen de JS in <code>/config/www/community/heatmind-dashboard/</code>? Kopieer dan www/house daarheen (SSH/File editor, vanuit de repo-clone).</div>` + (this._probe && this._probe.length ? `<div style="font-size:10px;opacity:.7;margin-top:6px">${this._probe.join("<br>")}</div>` : "");
        return;
      }
      this._base = src.slice(0, src.lastIndexOf("/") + 1);   // directory of the working URL
      const label = this.querySelectorAll(".hm-toggle button");
      label.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.page === page)));
      if (frame) frame.src = src + (src.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1");
      const cap = this.querySelector(".hm-src");
      if (cap) cap.textContent = `bron: ${src} · v${window.__heatmindDashV || "?"}` +
        (src.includes("/local/house") ? "  ⚠ verouderde kopie uit /local/house — HACS-update + cache legen" : "");
    }
    async _render() {
      this.innerHTML = `<ha-card>
        <div style="padding:10px;display:flex;align-items:center;gap:8px">
          <img src="/hacsfiles/heatmind-dashboard/logo.png" alt="" width="24" height="24" style="border-radius:6px">
          <span style="font-weight:600">${this._title}</span>
          <span class="hm-src" style="font-size:10px;opacity:.55"></span>
          <span class="hm-toggle" style="margin-left:auto;display:flex;gap:4px">
            <button data-page="house" aria-pressed="${this._page !== "mpc"}" style="font:inherit;font-size:12px;padding:3px 10px;border-radius:12px;border:1px solid #3B4955;background:#22303B;color:#9DB0BF;cursor:pointer">Huis</button>
            <button data-page="mpc" aria-pressed="${this._page === "mpc"}" style="font:inherit;font-size:12px;padding:3px 10px;border-radius:12px;border:1px solid #3B4955;background:#22303B;color:#9DB0BF;cursor:pointer">MPC</button>
          </span>
        </div>
        <div class="hm-body"><iframe style="width:100%;border:0;min-height:70vh" title="${this._title}"></iframe></div>
      </ha-card>`;
      this.querySelectorAll(".hm-toggle button").forEach(b =>
        b.addEventListener("click", () => this._show(b.dataset.page)));
      await this._show(this._page);
    }
    connectedCallback() { this._render(); }
  }

  /* ---------------- health card: level + checks + entities + house scan ----------------
   * Reads the `health` attribute of sensor.mpc_heating_status (integration v1.1+):
   * level 0-4 with level_text, the checks (ok/info/warn/fail) and the entity list. */
  class HeatmindHealthCard extends HTMLElement {
    set hass(h) { this._hass = h; this._render(); }
    setConfig(cfg) { this._title = cfg.title || "Gezondheid"; }
    static getStubConfig() { return Object.assign({}, PRESETS["heatmind-health-card"][0].config); }
    getConfigElement() { return document.createElement("heatmind-config-editor"); }
    getCardSize() { return 4; }
    _render() {
      const h = this._hass; if (!h) return;
      const a = st(h, "sensor.mpc_heating_status").attributes || {};
      const hl = a.health || {};
      const scan = a.house_scan || null;
      const badge = { ok: "#4CAF50", info: "#5B9BD5", warn: "#E2A93B", fail: "#E2675A" };
      const checks = (hl.checks || []).map(c =>
        `<div style="margin-top:4px"><span style="display:inline-block;min-width:44px;padding:1px 6px;border-radius:8px;` +
        `background:${badge[c.status] || "#888"};color:#fff;font-size:11px;text-align:center">${c.status}</span> ` +
        `<b style="font-size:12px">${c.title || c.id}</b>` +
        (c.detail ? `<div style="font-size:11px;opacity:.8">${c.detail}</div>` : "") +
        (c.advice ? `<div style="font-size:11px;opacity:.65;font-style:italic">${c.advice}</div>` : "") + `</div>`).join("");
      const ents = (hl.entities || []).filter(e => e.entity).map(e =>
        `<tr style="${e.critical && e.status !== "ok" ? "color:#E2675A" : ""}">` +
        `<td style="font-size:11px">${e.role}</td><td style="font-size:11px;opacity:.7">${e.entity}</td>` +
        `<td style="font-size:11px">${e.status}</td></tr>`).join("");
      this.innerHTML = `<ha-card><div style="padding:12px">
        <div style="font-weight:600">${this._title} — niveau ${hl.level != null ? hl.level : "?"}` +
          (hl.level_text ? ` <span style="font-weight:400;opacity:.8">(${hl.level_text})</span>` : "") + ` <span style="font-size:10px;padding:1px 6px;border-radius:8px;background:#2E7D32;color:#fff">HACS</span></div>
        <div style="font-size:10px;opacity:.6;margin-top:2px">bron: sensor.mpc_heating_status${a.source ? " · " + a.source : ""}</div>
        ${checks || '<div style="font-size:12px;opacity:.7;margin-top:4px">nog geen health-rapport (integratie < v1.1?)</div>'}
        ${ents ? `<details style="margin-top:6px"><summary style="font-size:12px;cursor:pointer">entiteiten (${(hl.entities || []).filter(e => e.entity).length})</summary>
          <table style="border-collapse:collapse;margin-top:4px"><tr><th align="left">rol</th><th align="left">entiteit</th><th align="left">status</th></tr>${ents}</table></details>` : ""}
        <div style="margin-top:8px;display:flex;gap:6px;align-items:center">
          <mwc-button id="scan">Huis scannen</mwc-button>
          ${scan ? `<span style="font-size:11px;opacity:.8">scan: ${scan.kamers} kamers${scan.nieuw && scan.nieuw.length ? ", nieuw: " + scan.nieuw.join(", ") : ""}</span>` : ""}
        </div></div></ha-card>`;
      this.querySelector("#scan").onclick = () => this._hass.callService("mpc_heating", "discover_house", {});
    }
  }

  /* ---------------- outlook card: 7-day outlook (cold snap, EV, battery, island, alerts) ----
   * Reads the `outlook` attribute of sensor.mpc_heating_status (integration v1.1+, hourly). */
  class HeatmindOutlookCard extends HTMLElement {
    set hass(h) { this._hass = h; this._render(); }
    setConfig(cfg) { this._title = cfg.title || "Vooruitblik 7 dagen"; }
    static getStubConfig() { return Object.assign({}, PRESETS["heatmind-outlook-card"][0].config); }
    getConfigElement() { return document.createElement("heatmind-config-editor"); }
    getCardSize() { return 4; }
    _render() {
      const h = this._hass; if (!h) return;
      const a = st(h, "sensor.mpc_heating_status").attributes || {};
      const o = a.outlook || null;
      if (!o) {
        this.innerHTML = `<ha-card><div style="padding:12px"><div style="font-weight:600">${this._title}</div>
          <div style="font-size:12px;opacity:.7;margin-top:4px">nog geen vooruitblik berechnet</div>
          <div style="margin-top:8px"><mwc-button id="now">outlook_now</mwc-button></div></div></ha-card>`;
        this.querySelector("#now").onclick = () => this._hass.callService("mpc_heating", "outlook_now", {});
        return;
      }
      const cs = o.cold_snap || {};
      const csTxt = cs.strength > 0
        ? `koufront: p10 zakt naar ${cs.min_p10} °C over ${cs.at_h} u (sterkte ${cs.strength})`
        : "geen koufront binnen 5 dagen (p10)";
      const ev = (o.ev_windows || []).slice(0, 3).map(d =>
        `<div style="font-size:11px"><b>${d.date}</b> ${d.kwh} kWh: ` +
        (d.windows || []).map(w => `${w.start.slice(11, 16)} (+${w.hours} u, ${w.kwh} kWh)`).join(", ") + `</div>`).join("");
      const bat = o.battery || null;
      const batTxt = bat ? `accu ${bat.cap_kwh} kWh: besparing €${bat.week_saving_eur}/week, eind-SoC ${bat.end_soc_kwh} kWh`
        : "geen thuisbatterij geconfigureerd";
      const isl = (o.island || []).slice(0, 3).map(r =>
        `<tr><td style="font-size:11px">${r.date}</td><td style="font-size:11px">${r.hours_p50 != null ? r.hours_p50 + " u" : "—"}</td>` +
        `<td style="font-size:11px">${r.hours_p10 != null ? r.hours_p10 + " u" : "—"}</td>` +
        `<td style="font-size:11px">${r.coast_h_p50 != null ? r.coast_h_p50 + " u" : "—"}</td></tr>`).join("");
      const alerts = (o.comfort_alerts || []).map(al =>
        `<div style="font-size:11px;color:#E2A93B">${al.zone}: p10 zakt naar ${al.min_p10} °C (setpoint ${al.sp} °C) over ${al.at_h} u</div>`).join("");
      this.innerHTML = `<ha-card><div style="padding:12px">
        <div style="font-weight:600">${this._title}</div>
        <div style="font-size:12px;margin-top:4px">${csTxt}</div>
        ${ev ? `<div style="margin-top:6px"><b style="font-size:12px">EV-laadvensters</b>${ev}</div>` : ""}
        <div style="font-size:12px;margin-top:6px;opacity:.85">${batTxt}</div>
        ${isl ? `<table style="border-collapse:collapse;margin-top:6px"><tr><th align="left">dag</th><th align="left">uren p50</th><th align="left">uren p10</th><th align="left">zonder verwarming</th></tr>${isl}</table>
          <div style="font-size:10px;opacity:.6">eilandbedrijf bij stroomuitval aan begin van de dag</div>` : ""}
        ${alerts ? `<div style="margin-top:6px"><b style="font-size:12px">comfortrisico's</b>${alerts}</div>` : ""}
        <div style="margin-top:8px"><mwc-button id="now">outlook_now</mwc-button></div></div></ha-card>`;
      this.querySelector("#now").onclick = () => this._hass.callService("mpc_heating", "outlook_now", {});
    }
  }

  customElements.define("heatmind-config-editor", HeatmindConfigEditor);
  customElements.define("heatmind-card", HeatmindCard);
  customElements.define("heatmind-house-card", HeatmindHouseCard);
  customElements.define("heatmind-health-card", HeatmindHealthCard);
  customElements.define("heatmind-outlook-card", HeatmindOutlookCard);
  customElements.define("heatmind-page", HeatmindPageCard);
  window.customCards = window.customCards || [];
  window.customCards.push(
    { type: "heatmind-card", name: "HeatMind — MPC status/plan", description: "Live strip, shadow plan, marker switch, fit_now" },
    { type: "heatmind-house-card", name: "HeatMind — house overview", description: "Generated cross-section from the integration layout" },
    { type: "heatmind-health-card", name: "HeatMind — gezondheid", description: "Niveau 0-4, health-checks, entiteiten, huis scannen" },
    { type: "heatmind-outlook-card", name: "HeatMind — vooruitblik 7 dagen", description: "Koufront, EV-vensters, accuplan, eilandbedrijf, comfortrisico's" },
    { type: "heatmind-page", name: "HeatMind — full page (house / MPC)", description: "Serves house_overview.html or mpc.html automatically via /hacsfiles (page: house|mpc)" });
})();
