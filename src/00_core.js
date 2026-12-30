/* HeatMind Dashboard — HACS frontend plugin for the HeatMind (mpc_heating) integration.
 *
 * BUILT FILE: edit src/*.js and www/house/*, then run  python3 tools/build.py
 *
 * Cards (all registered by this one file, all with a visual editor in the card picker):
 *   custom:heatmind-page          the full pages: house view / control (MPC)          (unchanged)
 *   custom:heatmind-control-card  MPC on/off, heating mode, presence, warmer/cooler, night setback
 *   custom:heatmind-goals-card    comfort profile, class, air quality, preference per room
 *   custom:heatmind-plan-card     status, per-room plan and the next 36 h (price / heat pump)
 *   custom:heatmind-history-card  measured vs predicted vs setpoint per room (12–48 h)
 *   custom:heatmind-outlook-card  7-day outlook: cold snaps, comfort risks, EV, battery, island mode
 *   custom:heatmind-health-card   level 0–5 and the checks with what to do
 *   custom:heatmind-sankey-card   heat balance (Sankey)          } the same drawing code as
 *   custom:heatmind-house-card    the house picture with flows    } the pages, in a card
 *   custom:heatmind-network-card  the RC network of the house     }
 *   custom:heatmind-card          old name of the plan card (kept so existing dashboards keep working)
 * Dashboard strategy:  strategy: { type: custom:heatmind }  builds a whole dashboard from what exists.
 *
 * Data: sensor.mpc_heating_status / sensor.mpc_heating_plan, the mpc_heating entities, and
 * /local/house/mpc.json (written by the integration every cycle) for the time series.
 */
(function () {
  "use strict";
  window.__heatmindDashV = "1.29.0";   // set by tools/release.sh; shown as "ingebed v…" and busts the iframe cache

  const HM = window.HM = window.HM || {};
  const STATUS = "sensor.mpc_heating_status", PLAN = "sensor.mpc_heating_plan", ACTIVE = "switch.mpc_heating_active";
  HM.STATUS = STATUS; HM.PLAN = PLAN; HM.ACTIVE = ACTIVE;

  // the status / plan / switch ids are fixed, but HA adds "_2" when an old entity from an earlier
  // install still holds the id: fall back to the suffixed id, then to any sensor with HeatMind's api attribute
  const FALLBACK = {};
  HM.st = (hass, eid) => {
    const S = hass && hass.states;
    if (!S) return null;
    if (S[eid]) return S[eid];
    if (eid !== STATUS && eid !== PLAN && eid !== ACTIVE) return null;
    if (FALLBACK[eid] && S[FALLBACK[eid]]) return S[FALLBACK[eid]];
    const base = eid.replace(/\./g, "\\.");
    let hit = Object.keys(S).find(k => new RegExp("^" + base + "_\\d+$").test(k));
    if (!hit && eid === STATUS) hit = Object.keys(S).find(k => k.startsWith("sensor.") && S[k].attributes && S[k].attributes.api != null && S[k].attributes.layout);
    if (hit) FALLBACK[eid] = hit;
    return hit ? S[hit] : null;
  };
  HM.attr = (hass, eid) => ((HM.st(hass, eid) || {}).attributes) || {};
  HM.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- language: the HA profile language, or the NL/EN choice made on the pages (same key)
  HM.lang = hass => {
    try { const v = localStorage.getItem("heatmind_lang"); if (v === "nl" || v === "en") return v; } catch (e) { /* private mode */ }
    return String((hass && (hass.locale && hass.locale.language || hass.language)) || "en").toLowerCase().startsWith("nl") ? "nl" : "en";
  };
  // data format of the integration (status attribute "api", mpc.json "api"). This dashboard reads
  // API_MIN..API_MAX; integrations before the version field count as 1.
  HM.API_MIN = 1; HM.API_MAX = 2;
  HM.apiNotice = (hass, api) => {
    const v = api == null ? 1 : Number(api);
    if (v > HM.API_MAX) return HM.t(hass, `The HeatMind integration sends data format ${v}; this dashboard understands up to ${HM.API_MAX}. Update heatmind-dashboard (HACS → Frontend).`,
      `De HeatMind-integratie stuurt dataformaat ${v}; dit dashboard begrijpt tot en met ${HM.API_MAX}. Werk heatmind-dashboard bij (HACS → Frontend).`);
    if (v < HM.API_MIN) return HM.t(hass, `The HeatMind integration is too old for this dashboard (data format ${v}, needs ${HM.API_MIN} or newer). Update the integration (HACS).`,
      `De HeatMind-integratie is te oud voor dit dashboard (dataformaat ${v}, nodig ${HM.API_MIN} of nieuwer). Werk de integratie bij (HACS).`);
    return null;
  };
  HM.t = (hass, en, nl) => window.HM_DATA.swap((HM.lang(hass) === "nl" && nl != null) ? nl : en, HM.lang(hass));
  // texts that come from the integration are Dutch: translated with the shared page table
  HM.tr = (hass, s) => {
    if (s == null) return "";
    if (HM.lang(hass) === "nl") return window.HM_DATA.swap(String(s), "nl");
    if (!HM._tr) HM._tr = (window.HM_makeTr && window.HM_I18N) ? window.HM_makeTr(window.HM_I18N.P, window.HM_I18N.TPL) : (x => x);
    return window.HM_DATA.swap(HM._tr(String(s)), "en");
  };
  HM.locale = hass => HM.lang(hass) === "nl" ? "nl-NL" : ((hass && hass.locale && hass.locale.language) || "en-GB");
  HM.num = (hass, v, d = 1) => (v == null || v === "" || isNaN(Number(v))) ? "—"
    : Number(v).toLocaleString(HM.locale(hass), { minimumFractionDigits: d, maximumFractionDigits: d });
  // currency symbol for amounts: from an energy price sensor's unit ("£/kWh" -> "£"), else from
  // HA's configured currency, else €. Never hardcoded: the user's currency is not always EUR.
  HM.cur = hass => {
    const S = hass && hass.states;
    if (S) {
      const unitOf = eid => { const s = S[eid]; return s && s.attributes && s.attributes.unit_of_measurement; };
      const curOf = u => { const m = typeof u === "string" && u.match(/^\s*([^\d\s\/]+)\s*\/\s*kwh\s*$/i); return m ? m[1] : null; };
      const keys = Object.keys(S);
      for (const eid of keys.filter(e => /price|prijs|tarief|tariff/i.test(e))) { const c = curOf(unitOf(eid)); if (c) return c; }
      for (const eid of keys) { const c = curOf(unitOf(eid)); if (c) return c; }
    }
    const code = hass && hass.config && hass.config.currency;
    if (code) {
      try { return new Intl.NumberFormat(HM.locale(hass), { style: "currency", currency: code }).format(0).replace(/[\d\s.,\-]/g, "") || code; }
      catch (e) { return code; }
    }
    return "€";
  };
  HM.money = (hass, v, d = 2) => `${HM.cur(hass)} ${HM.num(hass, v, d)}`;
  HM.time = (hass, epochOrIso, withDay) => {
    if (epochOrIso == null || epochOrIso === "") return "—";
    const d = typeof epochOrIso === "number" ? new Date(epochOrIso * (epochOrIso < 1e12 ? 1000 : 1)) : new Date(epochOrIso);
    if (isNaN(d)) return String(epochOrIso);
    const o = withDay ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
                      : { hour: "2-digit", minute: "2-digit" };
    return d.toLocaleString(HM.locale(hass), o);
  };
  HM.day = (hass, iso) => {
    const d = new Date(iso);
    return isNaN(d) ? String(iso) : d.toLocaleDateString(HM.locale(hass), { weekday: "short", day: "numeric", month: "short" });
  };

  // ---- actions
  HM.toast = (el, message) => el.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
  HM.moreInfo = (el, entityId) => entityId && el.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  HM.service = async (el, hass, domain, service, data, okText) => {
    try {
      await hass.callService(domain, service, data || {});
      if (okText) HM.toast(el, okText);
    } catch (e) {
      HM.toast(el, `${domain}.${service}: ${e && e.message ? e.message : e}`);
    }
  };

  // ---- the integration's entities (by platform when the registry is available, else by name)
  HM.entities = (hass, domain) => {
    const out = [];
    const reg = hass && hass.entities;
    for (const eid of Object.keys((hass && hass.states) || {})) {
      if (domain && !eid.startsWith(domain + ".")) continue;
      const r = reg && reg[eid];
      if (r ? r.platform === "mpc_heating" : /(^|\.)mpc_heating_/.test(eid)) out.push(eid);
    }
    return out.sort();
  };

  // ---- mpc.json (time series), shared by all cards, refreshed at most once a minute
  HM._mpc = { t: 0, data: null, p: null };
  HM.mpcJson = (force) => {
    const c = HM._mpc;
    if (!force && c.data && Date.now() - c.t < 60000) return Promise.resolve(c.data);
    if (c.p) return c.p;
    c.p = window.HM_DATA.get("mpc.json").then(window.HM_DATA.use).catch(() => null)
      .then(d => { c.p = null; if (d) { c.data = d; c.t = Date.now(); } return c.data; });
    return c.p;
  };

  // ---- status colours / icons (HA theme variables)
  HM.LEVEL = {
    ok: { icon: "mdi:check-circle", color: "var(--success-color, #43a047)" },
    info: { icon: "mdi:information", color: "var(--info-color, #039be5)" },
    warn: { icon: "mdi:alert", color: "var(--warning-color, #ffa600)" },
    fail: { icon: "mdi:alert-circle", color: "var(--error-color, #db4437)" },
  };

  HM.ask = h => { const t = HM.t(h, "Explain this card", "Uitleg bij deze kaart"); return `<button class="vraag" type="button" aria-label="${t}" title="${t}">?</button>`; };      // see 61_explain.js

  HM.CSS = `
    :host { display: block; }
    ha-card { overflow: hidden; height: 100%; display: flex; flex-direction: column; }
    .head { display: flex; align-items: center; gap: 8px; padding: 12px 16px 4px; }
    .head .title { font-size: var(--ha-card-header-font-size, 20px); font-weight: 400; color: var(--ha-card-header-color, var(--primary-text-color)); line-height: 1.6; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chip { font-size: 12px; line-height: 20px; padding: 0 8px; border-radius: 10px; white-space: nowrap;
            background: color-mix(in srgb, var(--chip-c, var(--primary-color)) 18%, transparent); color: var(--chip-c, var(--primary-color)); }
    .sub { padding: 0 16px; color: var(--secondary-text-color); font-size: 13px; }
    .body { padding: 8px 16px 12px; color: var(--primary-text-color); font-size: 14px; flex: 1; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; padding: 4px 8px 8px; border-top: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
    .btn { font: inherit; font-size: 14px; font-weight: 500; color: var(--primary-color); background: none; border: 0;
           padding: 6px 12px; border-radius: 18px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .vraag { flex: none; width: 32px; height: 32px; padding: 0; border-radius: 50%; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: none; color: var(--secondary-text-color); font: 700 15px/1 inherit; cursor: pointer; }
    .vraag:hover, .vraag:focus-visible { color: var(--primary-color); border-color: var(--primary-color); }
    @media (pointer: coarse) { .vraag { width: 40px; height: 40px; } }
    .btn:hover { background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
    .btn:disabled { opacity: .5; cursor: default; }
    .btn ha-icon { --mdc-icon-size: 18px; }
    .muted { color: var(--secondary-text-color); }
    .small { font-size: 12px; }
    table.t { width: 100%; border-collapse: collapse; font-size: 14px; }
    table.t th { text-align: left; font-weight: 500; color: var(--secondary-text-color); font-size: 12px; padding: 4px 6px 4px 0; }
    table.t td { padding: 6px 6px 6px 0; border-top: 1px solid var(--divider-color, rgba(127,127,127,.15)); }
    table.t td.n, table.t th.n { text-align: right; font-variant-numeric: tabular-nums; }
    tr.click { cursor: pointer; }
    tr.click:hover td { background: color-mix(in srgb, var(--primary-color) 6%, transparent); }
    .row { display: flex; align-items: flex-start; gap: 12px; padding: 6px 0; }
    .row ha-icon { flex: none; --mdc-icon-size: 22px; margin-top: 1px; }
    .row .txt { flex: 1; min-width: 0; }
    .row .ttl { font-weight: 500; }
    .row .det { color: var(--secondary-text-color); font-size: 13px; margin-top: 2px; overflow-wrap: anywhere; }
    .row .adv { color: var(--secondary-text-color); font-size: 13px; margin-top: 2px; font-style: italic; }
    details > summary { cursor: pointer; color: var(--secondary-text-color); font-size: 13px; padding: 6px 0; list-style-position: inside; }
    .empty { color: var(--secondary-text-color); padding: 8px 0; }
    .kv { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px 12px; margin: 4px 0 8px; }
    .kv b { display: block; font-size: 18px; font-weight: 500; font-variant-numeric: tabular-nums; }
    .kv span { color: var(--secondary-text-color); font-size: 12px; }
    svg.chart { width: 100%; height: auto; display: block; overflow: visible; }
    svg.chart text { fill: var(--secondary-text-color); font-size: 10px; }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--secondary-text-color); margin-top: 4px; }
    .legend i { display: inline-block; width: 14px; height: 0; border-top: 2px solid; vertical-align: middle; margin-right: 4px; }
    .warn { color: var(--warning-color, #ffa600); }
  `;

  /* Base class: shadow DOM, ha-card shell, re-render only when the watched entities change. */
  class HMCard extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._acts = {}; }
    setConfig(cfg) { this._config = Object.assign({}, cfg || {}); this._sig = null; this._soon(); }
    set hass(h) {
      this._hass = h;
      { const s = (((h && h.states[STATUS]) || {}).attributes || {}).live, t = s && s.source && s.source.type; if (t && t !== window.HM_DATA.heat.type) window.HM_DATA.set({ type: t }); }      // the names of the heat source before mpc.json is in
      const sig = this._watch().map(e => { const s = h && h.states[e]; return s ? s.last_updated + s.state : "-"; }).join("|") + HM.lang(h);
      if (sig !== this._sig) { this._sig = sig; this._soon(); }
    }
    get hass() { return this._hass; }
    _watch() { return [STATUS, PLAN, ACTIVE]; }
    _soon() {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => { this._raf = null; if (this._hass && this._config) this._render(); });
    }
    T(en, nl) { return HM.t(this._hass, en, nl); }
    tr(s) { return HM.tr(this._hass, s); }
    n(v, d) { return HM.num(this._hass, v, d); }
    getCardSize() { return 4; }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }
    /* shell(title, chips, body, actions:[{id,label,icon,run}]) */
    _shell(title, chips, sub, body, actions) {
      this._acts = {};
      const acts = (actions || []).map(a => { this._acts[a.id] = a.run; return `<button class="btn" data-act="${a.id}">${a.icon ? `<ha-icon icon="${a.icon}"></ha-icon>` : ""}${HM.esc(a.label)}</button>`; }).join("");
      const showTitle = this._config.title !== "" && title;
      this.shadowRoot.innerHTML = `<style>${HM.CSS}${this._css ? this._css() : ""}</style><ha-card>` +
        ((showTitle || chips) ? `<div class="head"><div class="title">${showTitle ? HM.esc(title) : ""}</div>${chips || ""}${HM.ask(this._hass)}</div>` : "") +
        (sub ? `<div class="sub">${sub}</div>` : "") +
        `<div class="body">${body}</div>` + (acts ? `<div class="actions">${acts}</div>` : "") + `</ha-card>`;
      this.shadowRoot.querySelectorAll(".vraag").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); window.HM_TOUR.card(this, () => this.shadowRoot.querySelector(".vraag")); }));
      this.shadowRoot.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", ev => {
        ev.stopPropagation(); const f = this._acts[b.dataset.act]; if (f) f(b);
      }));
      this.shadowRoot.querySelectorAll("[data-more]").forEach(r => r.addEventListener("click", () => HM.moreInfo(this, r.dataset.more)));
    }
    _chip(text, color) { return `<span class="chip" style="${color ? `--chip-c:${color}` : ""}">${HM.esc(text)}</span>`; }
    _missing(title) {
      this._shell(title, "", "", `<div class="empty">${this.T("HeatMind (mpc_heating) not found: sensor.mpc_heating_status is missing.",
        "HeatMind (mpc_heating) niet gevonden: sensor.mpc_heating_status ontbreekt.")}</div>`);
    }
  }
  HM.HMCard = HMCard;

  /* small SVG line chart: series [{data:[..], color, width, dash, step, area}], x = index */
  HM.chart = (opts) => {
    const W = 600, H = opts.height || 140, L = 34, R = 6, T = 8, B = 18;
    const all = opts.series.flatMap(s => s.data.filter(v => v != null && !isNaN(v)));
    if (!all.length) return "";
    let lo = Math.min(...all), hi = Math.max(...all);
    if (opts.zero) lo = Math.min(0, lo);
    if (hi - lo < (opts.minSpan || 1)) { const m = (hi + lo) / 2; lo = m - (opts.minSpan || 1) / 2; hi = m + (opts.minSpan || 1) / 2; }
    const pad = (hi - lo) * 0.08;
    const nonneg = all.every(v => v >= 0);
    lo = (opts.zero && lo === 0) ? 0 : (nonneg ? Math.max(0, lo - pad) : lo - pad); hi += pad;
    const n = Math.max(...opts.series.map(s => s.data.length), 2);
    const x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const path = s => {
      let d = "", pen = false;
      s.data.forEach((v, i) => {
        if (v == null || isNaN(v)) { pen = false; return; }
        if (!pen) { d += `M${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; }
        else if (s.step) { d += `H${x(i).toFixed(1)}V${y(v).toFixed(1)}`; }
        else d += `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      });
      return d;
    };
    const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
    let g = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--divider-color, rgba(127,127,127,.25))" stroke-width="1"/>` +
      `<text x="${L - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${opts.fmt ? opts.fmt(v) : v.toFixed(1)}</text>`).join("");
    if (opts.now != null) g += `<line x1="${x(opts.now).toFixed(1)}" x2="${x(opts.now).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="var(--secondary-text-color)" stroke-dasharray="3 3" stroke-width="1"/>` +
      `<text x="${(x(opts.now) + 3).toFixed(1)}" y="${T + 8}">${opts.nowLabel || ""}</text>`;
    (opts.xlabels || []).forEach(([i, t]) => { g += `<text x="${x(i).toFixed(1)}" y="${H - 4}" text-anchor="middle">${HM.esc(t)}</text>`; });
    for (const s of opts.series) {
      const d = path(s); if (!d) continue;
      if (s.area) {
        const base = y(Math.max(lo, 0));
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 1.5}" opacity="${s.opacity != null ? s.opacity : 1}"/>`;
        const pts = s.data.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
        if (pts.length > 1) g += `<path d="M${pts[0][0].toFixed(1)} ${base.toFixed(1)}${pts.map(p => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("")}L${pts[pts.length - 1][0].toFixed(1)} ${base.toFixed(1)}Z" fill="${s.color}" opacity=".18"/>`;
      } else {
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 1.8}" stroke-linejoin="round" stroke-linecap="round"` +
             `${s.dash ? ` stroke-dasharray="${s.dash === true ? "5 4" : s.dash}"` : ""} opacity="${s.opacity != null ? s.opacity : 1}"/>`;
      }
    }
    const legend = opts.series.filter(s => s.name && s.data.some(v => v != null)).map(s =>
      `<span><i style="border-top-color:${s.color};${s.dash ? "border-top-style:dashed" : ""}"></i>${HM.esc(s.name)}</span>`).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${HM.esc(opts.label || "")}">${g}</svg>` +
      (legend ? `<div class="legend">${legend}</div>` : "");
  };
  HM.COL = {
    meas: "var(--primary-text-color)", plan: "var(--accent-color, #ff9800)", base: "var(--secondary-text-color)",
    pred: "var(--info-color, #039be5)", price: "var(--success-color, #43a047)", sp: "var(--purple-color, #926bc7)",
    water: "var(--error-color, #db4437)",
  };
