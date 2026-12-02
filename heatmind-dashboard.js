/* HeatMind Dashboard — HACS frontend plugin (cards for the mpc_heating integration).
 *
 * Cards (both registered by this one file):
 *   - custom:heatmind-card        status + shadow plan + marker/fit/refresh buttons
 *   - custom:heatmind-house-card  generated house cross-section from the integration's
 *                                 layout attribute (floors, rooms, temps, controlled)
 *
 * Data source: sensor.mpc_heating_status / sensor.mpc_heating_plan / switch.mpc_heating_active
 * (provided by the HeatMind custom integration, repo Kwabratseur/HeatMind).
 */
(function () {
  "use strict";

  function st(hass, eid) { return (hass && hass.states[eid]) || {}; }

  /* ---------------- status / plan card ---------------- */
  class HeatmindCard extends HTMLElement {
    set hass(h) { this._hass = h; this._render(); }
    setConfig(cfg) { this._title = cfg.title || "HeatMind"; }
    getCardSize() { return 4; }
    _call(d, s, data) { this._hass.callService(d, s, data); }
    _render() {
      const h = this._hass; if (!h) return;
      const status = st(h, "sensor.mpc_heating_status");
      const plan = st(h, "sensor.mpc_heating_plan");
      const marker = st(h, "switch.mpc_heating_active");
      const markerOn = marker.state === "on";
      const p = plan.attributes || {};
      const zones = Object.entries(p.zones || {}).map(([n, z]) =>
        `<tr><td>${n}</td><td>${(p.measured && p.measured[n] != null) ? p.measured[n] + " °C" : "—"}</td>` +
        `<td>${z.sp_now != null ? z.sp_now + " °C" : "—"}</td></tr>`).join("");
      this.innerHTML = `<ha-card><div style="padding:12px">
        <div style="font-weight:600">${this._title || "HeatMind"} — ${markerOn ? "active (HACS)" : "shadow (AppDaemon in control)"}</div>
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
    getCardSize() { return 12; }
    _file(page) { return page === "mpc" ? "mpc.html" : "house_overview.html"; }
    _marker(page) { return page === "mpc" ? "Regelstrategie" : 'id="section"'; }
    _candidates(page) {
      if (this._url) return [this._url];
      return [
        `/hacsfiles/heatmind-dashboard/www/house/${this._file(page)}`,
        `/local/community/heatmind-dashboard/www/house/${this._file(page)}`,
        `/local/house/${this._file(page)}`,
      ];
    }
    async _resolve(page) {
      const bust = s => s + (s.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1");
      for (const c of this._candidates(page)) {
        try {
          const r = await fetch(bust(c), { cache: "no-store" });
          const txt = await r.text();
          if (r.ok && txt.includes(this._marker(page))) return c;
        } catch (e) { /* probeer volgende candidate */ }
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
          `HACS → <b>Update</b> op <code>heatmind-dashboard</code>, ververs daarna het dashboard (app-cache legen).</div>`;
        return;
      }
      this._base = src.slice(0, src.lastIndexOf("/") + 1);   // directory of the working URL
      const label = this.querySelectorAll(".hm-toggle button");
      label.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.page === page)));
      if (frame) frame.src = src + (src.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1");
    }
    async _render() {
      this.innerHTML = `<ha-card>
        <div style="padding:10px;display:flex;align-items:center;gap:8px">
          <img src="/hacsfiles/heatmind-dashboard/logo.png" alt="" width="24" height="24" style="border-radius:6px">
          <span style="font-weight:600">${this._title}</span>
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

  customElements.define("heatmind-card", HeatmindCard);
  customElements.define("heatmind-house-card", HeatmindHouseCard);
  customElements.define("heatmind-page", HeatmindPageCard);
  window.customCards = window.customCards || [];
  window.customCards.push(
    { type: "heatmind-card", name: "HeatMind — MPC status/plan", description: "Shadow plan, marker switch, fit_now" },
    { type: "heatmind-house-card", name: "HeatMind — house overview", description: "Generated cross-section from the integration layout" },
    { type: "heatmind-page", name: "HeatMind — full page (house / MPC)", description: "Serves house_overview.html or mpc.html automatically via /hacsfiles (page: house|mpc)" });
})();
