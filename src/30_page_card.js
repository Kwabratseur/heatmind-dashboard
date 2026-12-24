  class HeatmindPageCard extends HTMLElement {
    set hass(h) {
      const lang = h && (h.language || (h.locale && h.locale.language));
      const changed = this._hass && lang !== this._lang;
      this._hass = h; this._lang = lang;
      if (changed) this._relabel();
    }
    _relabel() {
      const t = this.querySelector('span[style*="font-weight:600"]'); if (t) t.textContent = this._title;
      const b = this.querySelector('button[data-page="house"]'); if (b) b.textContent = this.T("House", "Huis");
      if (this._capArgs) this._cap(...this._capArgs);
    }
    setConfig(cfg) {
      this._page = ["mpc", "diorama"].includes(cfg.page) ? cfg.page : "house";
      this._url = cfg.url || null;
      this._cfgTitle = cfg.title || null;
    }
    static getStubConfig() { return { page: "house" }; }
    static getConfigForm() {
      return { schema: [
        { name: "page", selector: { select: { options: [{ value: "house", label: "House view" }, { value: "mpc", label: "Control (MPC)" }, { value: "diorama", label: "Diorama (3D)" }], mode: "list" } } },
        { name: "title", selector: { text: {} } },
        { name: "url", selector: { text: {} } },
      ], computeLabel: s => ({ page: "Page", title: "Title", url: "Own URL (optional)" }[s.name]) };
    }
    get _title() { return this._cfgTitle || (this._page === "mpc" ? this.T("Control (MPC)", "Regeling (MPC)") : this._page === "diorama" ? "Diorama" : this.T("House overview", "Huisoverzicht")); }
    T(en, nl) { return HM.t(this._hass, en, nl); }
    _ver() { return "v" + (window.__heatmindDashV || "?"); }
    _cap(en, nl) { this._capArgs = [en, nl]; const c = this.querySelector(".hm-src"); if (c) c.textContent = this.T(en, nl) + " · " + this._ver(); }
    _prefix() { return '<base href="/local/house/"><!--v' + (window.__heatmindDashV || '?') + '-->'; }
    getCardSize() { return 12; }
    _file(page) { return page === "mpc" ? "mpc.html" : page === "diorama" ? "diorama.html" : "house_overview.html"; }
    _marker(page) { return page === "mpc" ? "Regelstrategie" : page === "diorama" ? 'id="diorama"' : 'id="section"'; }
    _candidates(page) {
      if (this._url) return [this._url];
      const f = this._file(page);
      const out = [];
      // huis: eerst de door de integratie gegenereerde pagina (config flow -> house_gen.js/.html)
      if (page === "house") out.push("/local/house/house_gen.js", "/local/house/house_gen.html");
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
      // 1 - pagina ingebed in deze JS-bundle? -> srcdoc, geen losse bestanden nodig
      // (bij page=house proberen we eerst de server-gegenereerde house_gen.html, zie _candidates)
      const bundle = window.__HEATMAMD_PAGES && window.__HEATMAMD_PAGES[page];
      if (bundle && frame && page !== "house") {
        frame.srcdoc = this._prefix() + bundle;
        const cap = this.querySelector(".hm-src");
        if (cap) cap.textContent = this.T(`source: embedded in heatmind-dashboard.js · v${window.__heatmindDashV || "?"}`,
          `bron: ingebed in heatmind-dashboard.js · v${window.__heatmindDashV || "?"}`);
        const label = this.querySelectorAll(".hm-toggle button");
        label.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.page === page)));
        return;
      }
      let src = await this._resolve(page);
      if (!src && page === "house" && bundle && frame) {
        frame.srcdoc = this._prefix() + bundle;
        const cap = this.querySelector(".hm-src");
        if (cap) cap.textContent = this.T(`source: embedded in heatmind-dashboard.js · v${window.__heatmindDashV || "?"} (no house_gen)`,
          `bron: ingebed in heatmind-dashboard.js · v${window.__heatmindDashV || "?"} (geen house_gen)`);
        return;
      }
      if (!src) {
        this.querySelector(".hm-body").innerHTML =
          `<div style="padding:12px;color:#E2675A"><b>${this._title}</b> ${this.T("could not be loaded", "kon niet geladen worden")} ` +
          `(${this.T("tried", "geprobeerd")}: <code>${this._candidates(page).join("</code>, <code>")}</code>).<br>` +
          `HACS → <b>Update</b> ${this.T("on", "op")} <code>heatmind-dashboard</code>, ${this.T("then refresh the dashboard (clear the app cache)", "ververs daarna het dashboard (app-cache legen)")}.</div>` +
          `<div style="font-size:11px;margin-top:4px">${this.T("The pages live in the repo under", "De pagina&#39;s staan in de repo onder")} <code>www/house/</code>. ${this.T("Is only the JS in", "Staat alleen de JS in")} <code>/config/www/community/heatmind-dashboard/</code>? ${this.T("Then copy www/house there (SSH/File editor, from the repo clone)", "Kopieer dan www/house daarheen (SSH/File editor, vanuit de repo-clone)")}.</div>` + (this._probe && this._probe.length ? `<div style="font-size:10px;opacity:.7;margin-top:6px">${this._probe.join("<br>")}</div>` : "");
        return;
      }
      this._base = src.slice(0, src.lastIndexOf("/") + 1);   // directory of the working URL
      const label = this.querySelectorAll(".hm-toggle button");
      label.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.page === page)));
      const cap = this.querySelector(".hm-src");
      if (frame && src.endsWith(".js")) {
        // server-gegenereerde pagina als JS (window.__HEATMIND_HOUSE_GEN): via srcdoc renderen
        try {
          const txt = await (await fetch(src + (src.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1"), { cache: "no-store" })).text();
          const html = new Function("window.__HEATMIND_HOUSE_GEN=undefined;" + txt + ";return window.__HEATMIND_HOUSE_GEN;")();
          if (html) {
            frame.srcdoc = this._prefix() + html;
            this._cap(`source: generated from the config flow (${src})`, `bron: gegenereerd uit config flow (${src})`);
            return;
          }
        } catch (e) { /* val door naar iframe-src */ }
      }
      if (frame) frame.src = src + (src.includes("?") ? "&" : "?") + "v=" + (window.__heatmindDashV || "1");
      this._cap(`source: ${src}`, `bron: ${src}`);
    }
    async _render() {
      this.innerHTML = `<ha-card><style>.hm-toggle button[aria-pressed=true]{background:#3B4955!important;color:#F2F6F8!important}</style>
        <div style="padding:10px;display:flex;align-items:center;gap:8px">
          <img src="data:image/png;base64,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" alt="" width="24" height="24" style="border-radius:6px">
          <span style="font-weight:600">${this._title}</span>
          <span class="hm-src" style="font-size:10px;opacity:.55">${this._ver()}</span>
          <span class="hm-toggle" style="margin-left:auto;display:flex;gap:4px">
            <button data-page="house" aria-pressed="${this._page === "house"}" style="font:inherit;font-size:12px;padding:3px 10px;border-radius:12px;border:1px solid #3B4955;background:#22303B;color:#9DB0BF;cursor:pointer">${this.T("House", "Huis")}</button>
            <button data-page="mpc" aria-pressed="${this._page === "mpc"}" style="font:inherit;font-size:12px;padding:3px 10px;border-radius:12px;border:1px solid #3B4955;background:#22303B;color:#9DB0BF;cursor:pointer">MPC</button>
            <button data-page="diorama" aria-pressed="${this._page === "diorama"}" style="font:inherit;font-size:12px;padding:3px 10px;border-radius:12px;border:1px solid #3B4955;background:#22303B;color:#9DB0BF;cursor:pointer">Diorama</button>
          </span>
        </div>
        <div class="hm-body" style="display:flex"><iframe allow="clipboard-write; fullscreen" allowfullscreen style="width:100%;border:0;height:calc(100dvh - 150px);min-height:70vh" title="${this._title}"></iframe></div>
      </ha-card>`;
      this.querySelectorAll(".hm-toggle button").forEach(b =>
        b.addEventListener("click", () => this._show(b.dataset.page)));
      const frame = this.querySelector("iframe");      // the ? button with the tour and the questions
      frame.addEventListener("load", () => { try { window.HM_TOUR.attach(frame.contentDocument, this._page); } catch (e) { /* another origin */ } });
      await this._show(this._page);
    }
    connectedCallback() { this._render(); }
  }
