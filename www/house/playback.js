"use strict";
// ---------- helpers (zelfde aanpak als mpc.html) ----------
const $ = s => document.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
const css = getComputedStyle(document.documentElement);
const C = k => css.getPropertyValue("--" + k).trim();
const num = (v, d = 1) => { const n = Number(v); return v == null || isNaN(n) ? "–" : (n + 0).toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }); };   // n+0 normaliseert -0 naar 0
const el = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const params = new URLSearchParams(location.search);
const POLL_MS = Math.max(250, Number(params.get("poll")) || 5000);          // runs/status-poll (?poll= voor tests)
const LIVE_POLL_MS = Math.max(200, Number(params.get("livepoll")) || 2000); // live.jsonl-poll (?livepoll= voor tests)

// ---------- contract v1 constanten ----------
const BAND_LO = -1, BAND_HI = 3;        // comfortband rond sp (bench-conventie boptest_env._step_cost)
const ZONE_COLORS = ["#4FB3D9", "#8CCB9B", "#D98CB3", "#B79CE0", "#CFAE57", "#5AA9E6", "#E2675A"];
const STEP_MS = 500;                    // 1x = één tijdstap per 500 ms; speed (1/2/4/8x) deelt dit
const SPEEDS = [1, 2, 4, 8];

// ---------- staat ----------
let cases = [];          // bronnen: case-objecten met kind "file" | "run" | "live" (zie initCase/parseCase)
let active = 0;
let playing = false, speed = 1, sync = false;
let userPaused = false;  // de gebruiker heeft zelf gepauzeerd: dan geen autoplay bij nieuwe live-data
let raf = null, lastTs = 0, renderedIdx = -1;
let playheads = [];      // per chart: playhead-lijn + label voor soepele updates per frame
let apiAvailable = false;
let apiStatus = { running: false, workers: 0, cycle: 0, mode: "idle" };
let pollTimer = null, liveTimer = null, liveBound = false;
let goalsDraft = null, goalsBaseline = null, modeBtns = {}, zoneControls = {};

// sim-tijd (seconden sinds start) als "dag d · hh:mm"
function fmtSim(t) {
  const min = Math.round(t / 60);
  const d = Math.floor(min / 1440) + 1;
  const hh = Math.floor((min % 1440) / 60), mm = ((min % 60) + 60) % 60;
  return `dag ${d} · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
// fractie-index -> sim-tijd (lineair tussen stappen)
function tAt(c, t, n) {
  const i = Math.min(n - 1, Math.max(0, Math.floor(c)));
  if (i >= n - 1) return t[n - 1];
  return t[i] + (t[i + 1] - t[i]) * (c - i);
}
// sim-tijd -> fractie-index in een andere case (voor de sync-toggle)
function indexAtTime(cs, t) {
  const T = cs.t;
  if (t <= T[0]) return 0;
  if (t >= T[cs.n - 1]) return cs.n - 1;
  for (let i = 0; i < cs.n - 1; i++)
    if (T[i + 1] >= t) return i + (t - T[i]) / ((T[i + 1] - T[i]) || 1);
  return cs.n - 1;
}
const bandFromSp = sp => sp == null ? null : [sp + BAND_LO, sp + BAND_HI];
function identical(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
// laatste niet-null waarde op of vóór index ci (ontbrekende velden mogen weggelaten zijn)
function lastVal(arr, ci) {
  for (let i = Math.min(ci, arr.length - 1); i >= 0; i--) if (arr[i] != null) return arr[i];
  return null;
}

// ---------- case-model (contract v1 + live) ----------
function blankSeries() {
  return { T: {}, sp: {}, band: {}, P: [], q: [], price: [], sup: [], stored_j: [], cost_cum: [] };
}
function initCase(meta, name, zones) {
  const zs = (zones || meta.zones || []).slice();
  const cs = { meta, name, n: 0, t: [], zones: zs, s: { base: blankSeries(), mpc: blankSeries() },
               cursor: 0, step_s: Number(meta.step_s) || 3600, seen: false, kind: "file" };
  for (const side of ["base", "mpc"])
    for (const z of zs) { cs.s[side].T[z] = []; cs.s[side].sp[z] = []; cs.s[side].band[z] = []; }
  return cs;
}
// voeg één tijdstap toe; grow=true laat de zones-lijst meegroeien (live-feed)
function pushRow(cs, row, grow) {
  const i = cs.n;
  if (grow) {
    const zs = new Set([...Object.keys((row.mpc || {}).T || {}), ...Object.keys((row.base || {}).T || {}),
                        ...Object.keys((row.mpc || {}).sp || {}), ...Object.keys((row.base || {}).sp || {})]);
    for (const z of zs) if (!cs.zones.includes(z)) {
      cs.zones.push(z);
      for (const side of ["base", "mpc"]) {
        cs.s[side].T[z] = Array(i).fill(null);
        cs.s[side].sp[z] = Array(i).fill(null);
        cs.s[side].band[z] = Array(i).fill(null);
      }
    }
  }
  cs.t.push(Number(row.t) || 0);
  for (const side of ["base", "mpc"]) {
    const S = cs.s[side], ser = row[side] || {};
    for (const z of cs.zones) {
      S.T[z].push(ser.T && ser.T[z] != null ? Number(ser.T[z]) : null);
      S.sp[z].push(ser.sp && ser.sp[z] != null ? Number(ser.sp[z]) : null);
      const b = ser.band && ser.band[z];
      S.band[z].push(Array.isArray(b) && b.length === 2 ? b.map(Number) : null);
    }
    for (const k of ["P", "q", "price", "sup", "stored_j", "cost_cum"])
      S[k].push(ser[k] != null ? Number(ser[k]) : null);
  }
  cs.n++;
}

// ---------- laden en parsen (contract v1) ----------
function parseCase(text, name, kind) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw new Error("leeg bestand");
  let meta = null;
  const rows = [];
  lines.forEach((l, i) => {
    let o;
    try { o = JSON.parse(l); } catch (e) { throw new Error(`regel ${i + 1} is geen JSON`); }
    if (i === 0) {
      if (!o.meta || !o.meta.case) throw new Error("regel 1 mist meta.case");
      meta = o.meta;
    } else rows.push(o);
  });
  if (!rows.length) throw new Error("geen tijdstappen na de meta-regel");
  // zones: uit meta, anders afgeleid uit de T-velden
  const zones = (meta.zones && meta.zones.length ? meta.zones : [...new Set(rows.flatMap(r =>
    Object.keys(((r.mpc || r.base || {}).T) || {})))]);
  const cs = initCase(meta, name, zones);
  cs.kind = kind || "file";
  for (const r of rows) pushRow(cs, r, false);
  return cs;
}

// ---------- live-feed (raw replay rec-regels -> contract-vorm) ----------
function liveEntry() { return cases.find(c => c.kind === "live"); }
function ensureLiveEntry() {
  let cs = liveEntry();
  if (!cs) {
    cs = initCase({ case: "Live synthetisch jaar", source: "replay", step_s: 3600, zones: [] }, "live.jsonl");
    cs.kind = "live"; cs.live = true; cs.loaded = true; cs.present = false;
    cs.seenKeys = new Set();
    cases.push(cs);
  }
  return cs;
}
function resetLiveEntry() {
  const cs = liveEntry();
  if (!cs) return;
  const wasActive = cases[active] === cs;
  const fresh = initCase({ case: "Live synthetisch jaar", source: "replay", step_s: 3600, zones: [] }, "live.jsonl");
  fresh.kind = "live"; fresh.live = true; fresh.loaded = true; fresh.present = cs.present;
  fresh.seenKeys = new Set();
  Object.assign(cs, fresh);          // identiteit blijft; tabs verwijzen naar de index
  if (wasActive) render();
}
// één rec-regel -> {t, base, mpc} in contract-vorm. Mapping gelijk aan de canonieke adapter
// bench/replay_to_contract.py (increment 2a): zones = setpoints-sleutels (fallback measured),
// mpc.P = grid_w (fallback hp_el_w), base.P = grid_base_w (fallback hp_base_w), base deelt T en
// sp met mpc (één gemeten werkelijkheid), cost_cum = cost_plan/cost_base (al cumulatief).
function liveRecToStep(rec) {
  const step_s = Number(rec.step_s) || 3600;
  const t = rec.k != null ? rec.k * step_s : (Number(rec.t) || 0);
  let zones = (rec.setpoints && typeof rec.setpoints === "object") ? Object.keys(rec.setpoints) : null;
  if (!zones || !zones.length)
    zones = (rec.measured && typeof rec.measured === "object") ? Object.keys(rec.measured) : [];
  const pick = d => {
    const out = {};
    if (d && typeof d === "object") for (const z of zones) if (d[z] != null) out[z] = Number(d[z]);
    return out;
  };
  const mpc = {}, base = {};
  const T = pick(rec.measured);
  if (Object.keys(T).length) { mpc.T = T; base.T = Object.assign({}, T); }
  const sp = pick(rec.setpoints);
  if (Object.keys(sp).length) { mpc.sp = sp; base.sp = Object.assign({}, sp); }
  const pM = rec.grid_w != null ? rec.grid_w : rec.hp_el_w;
  if (pM != null) mpc.P = Number(pM);
  const pB = rec.grid_base_w != null ? rec.grid_base_w : rec.hp_base_w;
  if (pB != null) base.P = Number(pB);
  if (rec.hp_th_w != null) mpc.q = Number(rec.hp_th_w);
  if (rec.sup_plan != null) mpc.sup = Number(rec.sup_plan);
  if (rec.price != null) { mpc.price = Number(rec.price); base.price = Number(rec.price); }
  if (rec.cost_plan != null) mpc.cost_cum = Number(rec.cost_plan);
  if (rec.cost_base != null) base.cost_cum = Number(rec.cost_base);
  if (!Object.keys(mpc).length && !Object.keys(base).length) return null;
  return { t, base, mpc };
}
// verwerk de (volledig opgehaalde) live.jsonl; dedup op cyclus-k want de parallelle merge
// herschrijft het bestand (byte-offsets zijn daar onbetrouwbaar)
function absorbLiveText(cs, text) {
  let added = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch (e) { continue; }
    if (rec.done) { cs.done = true; continue; }
    if (rec.error) continue;
    const key = rec.k != null ? "k" + rec.k : "t" + rec.t;
    if (cs.seenKeys.has(key)) continue;
    cs.seenKeys.add(key);
    const step = liveRecToStep(rec);
    if (!step) continue;
    if (!cs.n && rec.step_s) cs.step_s = Number(rec.step_s) || cs.step_s;
    pushRow(cs, step, true);
    added++;
  }
  return added;
}

// ---------- API-detectie en polls ----------
async function detectApi() {
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch("/api/status", { cache: "no-store", signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) return false;
    const j = await r.json();
    return !!j && typeof j.running === "boolean" && typeof j.cycle === "number";
  } catch (e) { return false; }
}

function updateLiveTab() {
  const cs = liveEntry();
  if (!cs) return;
  const tab = [...$("#caseTabs").children].find(b => b.dataset.kind === "live");
  if (tab) tab.title = `live.jsonl · ${cs.n} cycli ontvangen${cs.present ? "" : " · nog geen live-bestand"}`;
}

// neem de lijst uit /api/runs over in de tabs; nieuwe runs verschijnen zonder herladen
function syncRuns(runs) {
  if (!apiAvailable) return;
  const liveRun = runs.find(r => r && r.kind === "live");
  const cs = ensureLiveEntry();
  if (liveRun) {
    cs.present = true;
    if (typeof liveRun.steps === "number" && liveRun.steps < cs.n) resetLiveEntry();  // nieuwe run heeft het bestand vervangen
  } else if (cs.present || cs.n > 0) {
    cs.present = false;
    if (cs.n > 0) resetLiveEntry();
  }
  let structural = false;
  for (const r of runs) {
    if (!r || r.kind === "live" || !r.file) continue;
    let e = cases.find(c => (c.kind === "run" || c.kind === "file") && (c.file === r.file || c.name === r.file));
    if (!e) {
      e = { kind: "run", file: r.file, loaded: false, loading: false, n: 0, cursor: 0, seen: false,
            meta: { case: r.case || r.file, source: r.source || "?", step_s: 0, zones: [] },
            name: r.file, runMeta: r, t: [], zones: [], s: null, step_s: 3600 };
      cases.push(e);
      structural = true;
    } else if (e.kind === "run") e.runMeta = r;
  }
  for (let i = cases.length - 1; i >= 0; i--) {
    const c = cases[i];
    if (c.kind === "run" && !runs.some(r => r && r.kind !== "live" && r.file === c.file) && i !== active) {
      cases.splice(i, 1);
      if (i < active) active--;
      structural = true;
    }
  }
  if (structural) buildCaseTabs();
  updateLiveTab();
}

async function slowPollOnce() {
  if (!apiAvailable) return;
  try {
    const [rs, rr] = await Promise.all([
      fetch("/api/status", { cache: "no-store" }),
      fetch("/api/runs", { cache: "no-store" }),
    ]);
    if (rs.ok) {
      const j = await rs.json();
      if (j && typeof j.running === "boolean") apiStatus = j;
    }
    if (rr.ok) {
      const runs = await rr.json();
      if (Array.isArray(runs)) syncRuns(runs);
    }
  } catch (e) { /* server even weg: volgende poll weer */ }
  updateLiveStatusUI();
  updateGoalsEnabled();
}
function scheduleSlow() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => { await slowPollOnce(); scheduleSlow(); }, POLL_MS);
}

async function pollLive() {
  const cs = liveEntry();
  if (cs && cs.present) {
    try {
      const r = await fetch(new URL("live.jsonl", location.origin + "/"), { cache: "no-store" });
      if (r.ok) {
        const text = await r.text();
        const wasEdge = cs.n > 0 && cs.cursor >= cs.n - 1.001;
        const added = absorbLiveText(cs, text);
        if (added) {
          if (cases[active] === cs) {
            if (playing && wasEdge) cs.cursor = cs.n - 1;   // de cursor volgt de sim-tijd (live-rand)
            render();
            if (playing && !raf) raf = requestAnimationFrame(tick);   // herstart na rand-wacht
            // autoplay: zolang de gebruiker niet zelf gepauzeerd heeft, start de reveal bij nieuwe
            // live-data — ook als de pagina opende vóór de eerste cyclus binnen was
            if (!playing && !userPaused && cs.n >= 2) play();
          }
          updateLiveTab();
        }
      }
    } catch (e) { /* volgende poll weer */ }
  }
  scheduleLive();
}
function scheduleLive() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(pollLive, LIVE_POLL_MS);
}

function updateLiveStatusUI() {
  const st = apiStatus || {};
  const lbl = $("#liveStatus");
  if (lbl) lbl.textContent = st.running
    ? `● live · cyclus ${st.cycle} · ${st.workers} worker${st.workers === 1 ? "" : "s"}`
    : (st.cycle ? `idle · laatste run: ${st.cycle} cycli` : "idle");
  const stop = $("#btnStop");
  if (stop) stop.disabled = !st.running;
  const tab = [...$("#caseTabs").children].find(b => b.dataset.kind === "live");
  if (tab) tab.dataset.running = String(!!st.running);
  updateLiveTab();
}

// ---------- live-besturing (POST /api/control) ----------
function bindLiveControls() {
  if (liveBound) return;
  liveBound = true;
  $("#btnStart").onclick = () => liveControl("start");
  $("#btnStop").onclick = () => liveControl("stop");
  $("#gApply").onclick = applyGoals;
}
async function liveControl(action) {
  const hint = $("#liveHint");
  const body = { action };
  if (action === "start") {
    body.workers = Math.max(1, Math.min(64, Number($("#inWorkers").value) || 4));
    body.days = Math.max(0.02, Math.min(366, Number($("#inDays").value) || 7));
  }
  hint.className = "small-mute";
  hint.textContent = action === "start" ? "starten…" : "stoppen…";
  try {
    const r = await fetch("/api/control", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    if (action === "start") {
      hint.textContent = `gestart · workers=${j.workers} · days=${j.days}`;
      const cs = ensureLiveEntry();
      resetLiveEntry();
      activate(cases.indexOf(cs));
      let tries = 0;                                   // snel oppikken zodra live.jsonl bestaat
      const t = setInterval(() => { slowPollOnce(); if (++tries >= 10) clearInterval(t); }, 500);
    } else {
      hint.textContent = "gestopt";
      slowPollOnce();
    }
  } catch (e) {
    hint.className = "small-mute warn";
    hint.textContent = "fout: " + (e.message || e);
  }
}

// ---------- goals-paneel (HA-stijl) ----------
function goalsEnabled() {
  const cs = cases[active];
  return apiAvailable && !!cs && cs.kind === "live";
}
function updateGoalsEnabled() {
  const sec = $("#goals");
  if (!sec || sec.hidden) return;
  const en = goalsEnabled();
  sec.classList.toggle("disabled", !en);
  sec.title = en ? "" : "goals zijn alleen live instelbaar";
  $("#gFields").disabled = !en;
  $("#gApply").disabled = !en;
  $("#goalsMode").textContent = en ? "· live" : "· alleen live instelbaar";
}
function gRow(labelText, controlEl, unitText) {
  const row = document.createElement("div");
  row.className = "goal-row";
  const lab = document.createElement("span");
  lab.className = "goal-label";
  lab.textContent = labelText;
  row.append(lab, controlEl);
  if (unitText) {
    const u = document.createElement("span");
    u.className = "small-mute";
    u.textContent = unitText;
    row.append(u);
  }
  return row;
}
function ctlNumber(key, opts) {
  const n = document.createElement("input");
  n.type = "number"; n.min = opts.min; n.max = opts.max; n.step = opts.step ?? 1;
  n.value = goalsDraft[key]; n.className = "g-num";
  n.addEventListener("input", () => { const v = Number(n.value); if (isFinite(v)) goalsDraft[key] = v; });
  return n;
}
function ctlRangeNum(key, opts) {
  const wrap = document.createElement("span");
  wrap.className = "g-rangenum";
  const r = document.createElement("input");
  r.type = "range"; r.min = opts.min; r.max = opts.max; r.step = opts.step ?? 1; r.value = goalsDraft[key];
  const n = ctlNumber(key, opts);
  r.addEventListener("input", () => { goalsDraft[key] = Number(r.value); n.value = r.value; });
  n.addEventListener("input", () => { r.value = n.value; });
  wrap.append(r, n);
  return wrap;
}
function ctlChips(key, options) {
  const box = document.createElement("span");
  box.className = "bar";
  for (const [v, label] of options) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = label;
    b.setAttribute("aria-pressed", String(goalsDraft[key] === v));
    b.addEventListener("click", () => {
      goalsDraft[key] = v;
      [...box.children].forEach(c => c.setAttribute("aria-pressed", String(c === b)));
    });
    box.append(b);
  }
  return box;
}
function ctlSwitch(key) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "switch"; b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", String(!!goalsDraft[key]));
  const t = document.createElement("span");
  t.className = "track";
  b.append(t);
  b.addEventListener("click", () => {
    goalsDraft[key] = !goalsDraft[key];
    b.setAttribute("aria-checked", String(goalsDraft[key]));
  });
  return b;
}
function ctlSelect(key, options) {
  const s = document.createElement("select");
  for (const v of options) {
    const o = document.createElement("option");
    o.value = v; o.textContent = v;
    s.append(o);
  }
  s.value = goalsDraft[key];
  s.addEventListener("change", () => { goalsDraft[key] = s.value; });
  return s;
}
function ctlTime(key) {
  const t = document.createElement("input");
  t.type = "time";
  t.value = String(goalsDraft[key] || "07:30:00").slice(0, 5);
  t.addEventListener("input", () => { goalsDraft[key] = t.value.length === 5 ? t.value + ":00" : t.value; });
  return t;
}
function applyMode(delta) {
  for (const z of Object.keys(goalsDraft.setpoints || {})) {
    const base = goalsBaseline[z] != null ? goalsBaseline[z] : 21;
    goalsDraft.setpoints[z] = Math.round((base + delta) * 10) / 10;
  }
  refreshZoneCards();
  markMode();
}
function refreshZoneCards() {
  for (const z of Object.keys(zoneControls)) {
    const c = zoneControls[z], v = goalsDraft.setpoints[z];
    c.r.value = v; c.n.value = v;
    c.val.textContent = num(v, 1) + " °C";
  }
}
function markMode() {
  if (!goalsDraft || !goalsBaseline) return;
  const zones = Object.keys(goalsDraft.setpoints || {});
  for (const [id, delta] of [["eco", -1], ["comfort", 0], ["boost", 0.5]]) {
    const b = modeBtns[id];
    if (!b) continue;
    const match = zones.length > 0 && zones.every(z => {
      const base = goalsBaseline[z] != null ? goalsBaseline[z] : 21;
      return Math.abs(Number(goalsDraft.setpoints[z]) - (base + delta)) < 0.051;
    });
    b.setAttribute("aria-pressed", String(match));
  }
}
function buildThermal() {
  const box = $("#gThermal");
  box.innerHTML = "";
  modeBtns = {};
  const modeBox = document.createElement("span");
  modeBox.className = "bar";
  for (const [id, label, delta] of [["eco", "eco −1°", -1], ["comfort", "comfort", 0], ["boost", "boost +0.5°", 0.5]]) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = label;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => applyMode(delta));
    modeBox.append(b);
    modeBtns[id] = b;
  }
  box.append(gRow("Modus", modeBox));
  box.append(gRow("Presence", ctlChips("presence", [["home", "home"], ["away", "away"]])));
  box.append(gRow("Away −K", ctlNumber("away_k", { min: 0, max: 6, step: 0.5 }), "K"));
  box.append(gRow("Away uren", ctlNumber("away_hours", { min: 0, max: 24, step: 1 }), "u"));
  box.append(gRow("Preheat", ctlSwitch("preheat")));
  box.append(gRow("Precool", ctlSwitch("precool")));
  const zwrap = document.createElement("div");
  zwrap.className = "zone-cards";
  zoneControls = {};
  for (const z of Object.keys(goalsDraft.setpoints || {})) {
    const card = document.createElement("div");
    card.className = "zone-card";
    const nm = document.createElement("div");
    nm.className = "zone-name"; nm.textContent = z;
    const r = document.createElement("input");
    r.type = "range"; r.min = 14; r.max = 26; r.step = 0.1; r.value = goalsDraft.setpoints[z];
    r.setAttribute("aria-label", `setpoint ${z}`);
    const n = document.createElement("input");
    n.type = "number"; n.min = 14; n.max = 26; n.step = 0.1; n.value = goalsDraft.setpoints[z];
    n.className = "g-num"; n.setAttribute("aria-label", `setpoint ${z} numeriek`);
    const val = document.createElement("span");
    val.className = "goal-value small-mute";
    const sync2 = () => { val.textContent = num(goalsDraft.setpoints[z], 1) + " °C"; markMode(); };
    r.addEventListener("input", () => { goalsDraft.setpoints[z] = Number(r.value); n.value = r.value; sync2(); });
    n.addEventListener("input", () => {
      const v = Number(n.value);
      if (isFinite(v)) { goalsDraft.setpoints[z] = v; r.value = v; sync2(); }
    });
    card.append(nm, r, n, val);
    zwrap.append(card);
    zoneControls[z] = { r, n, val };
    sync2();
  }
  box.append(zwrap);
  markMode();
}
function buildElectric() {
  const box = $("#gElectric");
  box.innerHTML = "";
  box.append(gRow("EV target", ctlRangeNum("ev_target", { min: 50, max: 100, step: 5 }), "%"));
  box.append(gRow("EV min", ctlRangeNum("ev_min", { min: 0, max: 60, step: 5 }), "%"));
  box.append(gRow("EV ready", ctlTime("ev_ready")));
  box.append(gRow("Battery mode", ctlSelect("battery_mode", ["own_use", "bill", "arbitrage"])));
  box.append(gRow("Battery safety", ctlRangeNum("battery_safety", { min: 0, max: 40, step: 5 }), "%"));
  box.append(gRow("HP supply", ctlRangeNum("hp_supply", { min: 20, max: 60, step: 1 }), "°C"));
}
function buildGoals(g) {
  goalsDraft = JSON.parse(JSON.stringify(g));
  goalsBaseline = Object.assign({}, g.setpoints || {});   // comfort-referentie voor eco/boost
  buildThermal();
  buildElectric();
  updateGoalsEnabled();
}
async function refreshGoals() {
  try {
    const r = await fetch("/api/goals", { cache: "no-store" });
    if (r.ok) buildGoals(await r.json());
  } catch (e) { /* goals-paneel blijft leeg tot de volgende poging */ }
}
async function applyGoals() {
  const fb = $("#gFeedback");
  if (!goalsEnabled() || !goalsDraft) return;
  fb.className = "small-mute";
  fb.textContent = "bezig…";
  try {
    const r = await fetch("/api/goals", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(goalsDraft) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    fb.className = "small-mute good";
    fb.textContent = "✓ opgeslagen — actief vanaf de volgende cyclus";
  } catch (e) {
    fb.className = "small-mute warn";
    fb.textContent = "fout bij opslaan: " + (e.message || e);
  }
}

// ---------- hoofdload ----------
async function load() {
  const files = params.getAll("file");
  const apiPromise = detectApi();
  const out = [];
  for (const f of files) {
    try {
      const r = await fetch(new URL(f, location.origin + "/"), { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      out.push(parseCase(await r.text(), f, "file"));
    } catch (e) {
      fail(`Kan <b>${esc(f)}</b> niet laden: ${esc(e.message)}`);
      return;
    }
  }
  apiAvailable = await apiPromise;
  cases = out;
  active = 0;
  if (apiAvailable) {
    ensureLiveEntry();
    $("#livebar").hidden = false;
    $("#goals").hidden = false;
    bindLiveControls();
    refreshGoals();
    await slowPollOnce();
    scheduleSlow();
    scheduleLive();
    if (!files.length) {
      const live = liveEntry();
      const firstRun = cases.find(c => c.kind === "run");
      const pick = (live && live.present) ? live : (firstRun || live);
      active = Math.max(0, cases.indexOf(pick));
    }
  }
  if (!cases.length) {
    fail("Geen bestanden meegegeven. Gebruik ?file=&lt;pad&gt;&amp;file=&lt;pad&gt; (paden relatief aan de server-root).");
    return;
  }
  cases[active].seen = true;
  buildCaseTabs();
  buildSpeeds();
  bindControls();
  $("#help").textContent =
    "Contract v1: regel 1 is meta ({case, source, step_s, zones}); elke volgende regel is één tijdstap " +
    "{t, base, mpc} met per kant T (°C per zone), P (W elektrisch), q (W thermisch), sp (°C setpoint per zone), " +
    "sup (°C aanvoer), price (EUR/kWh), stored_j (J) en cost_cum (EUR cumulatief sinds start). Ontbrekende velden " +
    "worden overgeslagen; temperaturen zijn altijd °C (de adapter rekent K om). Comfortband: rond sp, van " +
    `sp${BAND_LO} tot sp+${BAND_HI} K (bench-conventie), tenzij het bestand een expliciet band-veld mee geeft. ` +
    `1× = één stap per ${STEP_MS} ms. Spatie = play/pause, ←/→ = één stap terug/vooruit. ` +
    "Sync zet de cursors van alle cases op dezelfde sim-tijd. Ontwikkelscherm: geen Home Assistant nodig. " +
    (apiAvailable
      ? "Bron-tabs: ?file=-bestanden, «Live synthetisch jaar» (live.jsonl) en alle runs uit /api/runs — nieuwe " +
        "BOPTEST-runs verschijnen automatisch terwijl je speelt (een run-tab laadt bij de eerste klik). Live: " +
        "start/stop de replay met workers en dagen; play/pause/speed sturen alleen de reveal, de simulatie draait " +
        "op de server door. Doelen zijn alleen in de live-bron instelbaar en worden de volgende cyclus actief."
      : "");
  render();
  updateGoalsEnabled();
  updateLiveStatusUI();
  const cs = cases[active];
  if (cs && cs.n >= 2) play();   // de afspeelpagina start meteen met de progressieve opbouw
}

function fail(msg) {
  $("#statusText").textContent = "fout bij laden";
  $("#status").dataset.mode = "fallback";
  $("#controls").hidden = true;
  $("#charts").innerHTML = `<section><p class="err">${msg}</p></section>`;
}

// ---------- tabs, speeds, bediening ----------
function buildCaseTabs() {
  const box = $("#caseTabs");
  box.hidden = cases.length < 2;
  box.innerHTML = "";
  cases.forEach((cs, i) => {
    const b = document.createElement("button");
    b.className = "tab";
    b.dataset.kind = cs.kind || "file";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", i === active);
    if (cs.kind === "live") {
      b.append(document.createTextNode("Live synthetisch jaar"));
      const dot = document.createElement("span");
      dot.className = "live-dot";
      b.append(dot);
      b.dataset.running = String(!!(apiStatus && apiStatus.running));
      b.title = `live.jsonl · ${cs.n} cycli ontvangen${cs.present ? "" : " · nog geen live-bestand"}`;
    } else {
      b.textContent = (cs.meta && cs.meta.case) || cs.file || cs.name;
      b.title = cs.kind === "run"
        ? `${cs.file} · ${cs.loaded ? cs.n + " stappen" : "laadt bij eerste klik"}`
        : `${cs.name} · ${cs.zones.length} zone(s) · ${cs.n} stappen`;
    }
    b.onclick = () => activate(i);
    box.append(b);
  });
}

async function activate(i) {
  if (i < 0 || i >= cases.length) return;
  const prev = cases[active];
  active = i;
  let cs = cases[i];
  if (cs.kind === "run" && !cs.loaded && !cs.loading) {
    cs.loading = true;
    render();
    try {
      const r = await fetch(new URL(encodeURIComponent(cs.file), location.origin + "/"), { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const parsed = parseCase(await r.text(), cs.file, "run");
      parsed.file = cs.file;
      parsed.runMeta = cs.runMeta;
      parsed.loaded = true;
      cases[i] = parsed;
      cs = parsed;
    } catch (e) {
      cs.loading = false;
      cs.loadError = String((e && e.message) || e);
      buildCaseTabs();
      render();
      return;
    }
  }
  cs = cases[active];
  // een case die nog nooit gezien is, start bij eerste bezoek op de sim-tijd van de vorige case
  // (eenmalige inhaalslag; daarna blijft elke case zijn eigen cursor houden zolang sync uit staat)
  if (!sync && !cs.seen && prev && prev !== cs && prev.cursor > 0 && cs.n > 0 && prev.n > 0)
    cs.cursor = indexAtTime(cs, tAt(prev.cursor, prev.t, prev.n));
  cs.seen = true;
  lastTs = 0;
  buildCaseTabs();
  render();
  updateGoalsEnabled();
}

function buildSpeeds() {
  const box = $("#speeds");
  box.innerHTML = "";
  for (const v of SPEEDS) {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = v + "×";
    b.setAttribute("aria-pressed", v === speed);
    b.onclick = () => { speed = v; buildSpeeds(); };
    box.append(b);
  }
}

function bindControls() {
  $("#play").onclick = () => { if (playing) { userPaused = true; pause(); } else play(); };
  $("#scrub").addEventListener("input", e => {
    const cs = cases[active];
    if (!cs || !cs.n) return;
    cs.cursor = Math.max(0, Math.min(cs.n - 1, Number(e.target.value)));
    if (sync) syncCursors(cs);
    render();
  });
  const sw = $("#sync");
  sw.hidden = cases.length < 2;
  sw.onclick = () => {
    sync = !sync;
    sw.setAttribute("aria-checked", sync);
    if (sync) syncCursors(cases[active]);
    render();
  };
  document.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea, select")) return;
    if (e.code === "Space") { e.preventDefault(); if (playing) { userPaused = true; pause(); } else play(); }
    else if (e.code === "ArrowRight" || e.code === "ArrowLeft") {
      e.preventDefault();
      const cs = cases[active];
      if (!cs || !cs.n) return;
      cs.cursor = Math.max(0, Math.min(cs.n - 1, Math.floor(cs.cursor) + (e.code === "ArrowRight" ? 1 : -1)));
      if (sync) syncCursors(cs);
      render();
    }
  });
  let rsT = null;
  addEventListener("resize", () => { clearTimeout(rsT); rsT = setTimeout(render, 200); });
}

// zet de cursors van alle cases gelijk aan die van de actieve case (op sim-tijd, niet op index)
function syncCursors(src) {
  if (!src || !src.n) return;
  const t = tAt(src.cursor, src.t, src.n);
  for (const cs of cases)
    if (cs !== src && cs.n > 0 && !(cs.kind === "run" && !cs.loaded)) cs.cursor = indexAtTime(cs, t);
}

// ---------- afspeel-engine ----------
function play() {
  const cs = cases[active];
  if (!cs || cs.n < 2) return;
  if (cs.cursor >= cs.n - 1 && cs.kind !== "live") {  // aan het eind: opnieuw vanaf het begin
    cs.cursor = 0;                                       // (een live-bron volgt juist de rand)
    if (sync) syncCursors(cs);
    render();
  }
  userPaused = false;
  playing = true;
  lastTs = 0;
  if (!raf) raf = requestAnimationFrame(tick);
  updatePlayBtn();
}
function pause() {
  playing = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  updatePlayBtn();
}
function tick(ts) {
  raf = null;
  if (!playing) return;
  const cs = cases[active];
  if (!cs || cs.n < 2) { playing = false; updatePlayBtn(); return; }
  const dt = lastTs ? Math.min(250, ts - lastTs) : 0;   // clamp na tab-wissel/hiccup
  lastTs = ts;
  cs.cursor = Math.min(cs.n - 1, cs.cursor + dt / STEP_MS * speed);
  if (sync) syncCursors(cs);
  if (cs.cursor >= cs.n - 1) {
    if (cs.kind !== "live") playing = false;
    else { updatePlayBtn(); return; }   // live aan de rand: wacht op nieuwe data (pollLive herstart de raf)
  }
  const ci = Math.floor(cs.cursor);
  if (ci !== renderedIdx) render();
  else { movePlayheads(cs); updateScrub(cs); }
  updatePlayBtn();
  if (playing) raf = requestAnimationFrame(tick);
}
function updatePlayBtn() {
  const cs = cases[active];
  const b = $("#play");
  if (!cs || cs.n < 2) { b.textContent = "▶ Afspelen"; b.disabled = true; return; }
  b.disabled = false;
  b.textContent = playing ? "⏸ Pauze"
    : cs.cursor >= cs.n - 1 ? (cs.kind === "live" ? "▶ Volgen" : "↻ Opnieuw") : "▶ Afspelen";
}
function updateScrub(cs) {
  const s = $("#scrub");
  if (document.activeElement !== s) s.value = String(Math.floor(cs.cursor));
  $("#timeLabel").textContent = `${fmtSim(tAt(cs.cursor, cs.t, cs.n))} / ${fmtSim(cs.t[cs.n - 1])} · stap ${Math.floor(cs.cursor) + 1}/${cs.n}`;
}
function movePlayheads(cs) {
  for (const ph of playheads) {
    const x = ph.x(cs.cursor);
    ph.line.setAttribute("x1", x);
    ph.line.setAttribute("x2", x);
    const nearRight = x > ph.W - 90;
    ph.label.setAttribute("x", nearRight ? x - 4 : x + 4);
    ph.label.setAttribute("text-anchor", nearRight ? "end" : "start");
    ph.label.textContent = fmtSim(tAt(cs.cursor, cs.t, cs.n));
  }
}

// ---------- render ----------
function render() {
  const cs = cases[active];
  if (!cs) return;
  [...$("#caseTabs").children].forEach((b, i) => b.setAttribute("aria-selected", i === active));
  if (cs.kind === "run" && !cs.loaded) {
    renderedIdx = -1;
    playheads = [];
    $("#statusText").textContent = cs.loadError ? `fout bij laden van ${cs.file}` : `laden: ${cs.meta.case || cs.file}…`;
    $("#status").dataset.mode = cs.loadError ? "fallback" : "active";
    $("#fileinfo").textContent = cs.file;
    $("#kpis").innerHTML = "";
    $("#charts").innerHTML = `<section><p class="${cs.loadError ? "err" : "note"}">${cs.loadError ? esc(cs.loadError) : "Bestand laden…"}</p></section>`;
    const scrub = $("#scrub");
    scrub.max = "0"; scrub.value = "0";
    $("#timeLabel").textContent = "";
    updatePlayBtn();
    return;
  }
  if (!cs.n) {
    renderedIdx = -1;
    playheads = [];
    const live = cs.kind === "live";
    $("#statusText").textContent = live ? "Live synthetisch jaar · wacht op data" : `${cs.meta.case} · geen data`;
    $("#status").dataset.mode = "active";
    $("#fileinfo").textContent = cs.name || "";
    $("#kpis").innerHTML = "";
    $("#charts").innerHTML = `<section><p class="note">${live
      ? "Nog geen live-data ontvangen. Start een replay met de Live-bediening hierboven; de lijnen groeien automatisch mee terwijl de simulatie draait."
      : "Dit bestand heeft geen tijdstappen."}</p></section>`;
    const scrub = $("#scrub");
    scrub.max = "0"; scrub.value = "0";
    $("#timeLabel").textContent = live ? "wacht op de eerste cyclus…" : "";
    updatePlayBtn();
    return;
  }
  const ci = Math.min(cs.n - 1, Math.floor(cs.cursor));
  renderedIdx = ci;
  playheads = [];
  // status + tabs
  $("#statusText").textContent =
    `${cs.meta.case} · ${cs.meta.source || "?"} · ${cs.step_s} s/stap · ${cs.n} stappen · ${cs.zones.length} zone${cs.zones.length === 1 ? "" : "s"}` +
    (cs.kind === "live" ? (apiStatus.running ? " · ● LIVE" : " · live (replay gestopt)") : "");
  $("#fileinfo").textContent = cs.name;
  // KPI-header
  renderKpis(cs, ci);
  // grafieken (progressief: alleen t/m de cursor)
  $("#charts").innerHTML = "";
  renderCharts(cs, ci);
  // bediening
  const scrub = $("#scrub");
  scrub.max = String(cs.n - 1);
  updateScrub(cs);
  updatePlayBtn();
  $("#sync").setAttribute("aria-checked", sync);
}

function renderKpis(cs, ci) {
  const t = tAt(cs.cursor, cs.t, cs.n);
  const cb = lastVal(cs.s.base.cost_cum, ci), cm = lastVal(cs.s.mpc.cost_cum, ci);
  const pb = lastVal(cs.s.base.P, ci), pm = lastVal(cs.s.mpc.P, ci);
  const st = lastVal(cs.s.mpc.stored_j, ci), sup = lastVal(cs.s.mpc.sup, ci);
  const pct = (cb != null && cm != null && cb !== 0) ? (cm - cb) / cb * 100 : null;
  const cells = [
    [fmtSim(t), `sim-tijd · stap ${ci + 1} van ${cs.n}`, ""],
    [`€ ${num(cb, 2)}`, "kosten base (cumulatief)", ""],
    [`€ ${num(cm, 2)}`, "kosten mpc (cumulatief)", ""],
    [pct == null ? "–" : pct === 0 ? "0,0 %" : `${pct > 0 ? "+" : "−"}${num(Math.abs(pct), 1)} %`, "kosten mpc t.o.v. base",
     pct == null ? "" : pct <= 0 ? "good" : "warn"],
    [`${num(pm, 0)} W`, `elektrisch vermogen nu (base ${num(pb, 0)} W)`, ""],
  ];
  if (st != null) cells.push([`${num(st / 1e6, 1)} MJ`, "opgeslagen warmte aan horizon-einde (mpc)", ""]);
  else if (sup != null) cells.push([`${num(sup, 1)} °C`, "aanvoertemperatuur (mpc)", ""]);
  $("#kpis").innerHTML = cells.map(([v, s, c]) =>
    `<div class="kpi"><b class="${c}">${v}</b><span>${s}</span></div>`).join("");
}

function renderCharts(cs, ci) {
  const n = cs.n, t = cs.t, cur = cs.cursor;
  const common = { n, t, ci, cursor: cur };
  const zones = cs.zones;
  const zcol = i => ZONE_COLORS[i % ZONE_COLORS.length];
  const anyVal = a => a.some(v => v != null);

  // (a) zone-temperaturen: T per zone (mpc solide, base gestreept) + setpoint als streepjes + comfortband
  const sa = [];
  let bandLegend = true;
  zones.forEach((z, zi) => {
    const c = zcol(zi);
    const lo = [], hi = [];
    let any = false;
    for (let i = 0; i < n; i++) {
      const b = cs.s.mpc.band[z][i] || bandFromSp(cs.s.mpc.sp[z][i]) || bandFromSp(cs.s.base.sp[z][i]);
      lo.push(b ? b[0] : null);
      hi.push(b ? b[1] : null);
      if (b) any = true;
    }
    if (any) {
      sa.push({ name: bandLegend ? "comfortband" : `comfortband ${z}`, band: [lo, hi], color: C("price"),
                opacity: .09, legend: bandLegend });
      bandLegend = false;
    }
    sa.push({ name: `T ${z} (mpc)`, data: cs.s.mpc.T[z], color: c, width: 2.2 });
    sa.push({ name: `T ${z} (base)`, data: cs.s.base.T[z], color: c, width: 1.3, opacity: .45, dash: true });
  });
  // setpoints: één legenda-item als alle zones hetzelfde setpoint hebben, anders per zone
  const spMpc = zones.map(z => cs.s.mpc.sp[z]);
  const spBase = zones.map(z => cs.s.base.sp[z]);
  const sameMpc = spMpc.every(a => identical(a, spMpc[0]));
  const baseDiffers = spBase.some((a, i) => !identical(a, spMpc[i]));
  zones.forEach((z, zi) => {
    sa.push({ name: sameMpc ? "setpoint (mpc)" : `setpoint ${z} (mpc)`, data: cs.s.mpc.sp[z], color: C("sp"),
              step: true, dash: true, width: 1.4, legend: sameMpc ? zi === 0 : true });
    if (baseDiffers)
      sa.push({ name: sameMpc ? "setpoint (base)" : `setpoint ${z} (base)`, data: cs.s.base.sp[z], color: C("sp"),
                step: true, dash: "dot", width: 1.2, opacity: .55, legend: sameMpc ? zi === 0 : true });
  });
  // aanvoertemperatuur alleen in de tooltip (een hidden series telt niet mee voor de y-as)
  if (anyVal(cs.s.mpc.sup))
    sa.push({ name: "aanvoer (mpc)", data: cs.s.mpc.sup, color: C("water"), hidden: true, legend: false });
  chart({ ...common, title: "Zone-temperaturen", unit: " °C", fmt: v => num(v, 1), series: sa });

  // (b) elektrisch vermogen P en thermisch q, base (grijs) vs mpc (oranje) over elkaar
  chart({ ...common, title: "Vermogen: elektrisch P en thermisch q", unit: " W", zero: true,
    fmt: v => num(v, 0), series: [
      { name: "P base", data: cs.s.base.P, color: C("base"), width: 1.6 },
      { name: "P mpc", data: cs.s.mpc.P, color: C("plan"), width: 2.2, area: true, fillOpacity: .10 },
      { name: "q base", data: cs.s.base.q, color: C("base"), width: 1.4, dash: true, opacity: .8 },
      { name: "q mpc", data: cs.s.mpc.q, color: C("plan"), width: 1.8, dash: true },
    ]});

  // (c) prijs als trap
  const sp = [];
  const hasM = anyVal(cs.s.mpc.price), hasB = anyVal(cs.s.base.price);
  if (hasM) sp.push({ name: "prijs", data: cs.s.mpc.price, color: C("price"), step: true, width: 1.8 });
  if (hasB && (!hasM || !identical(cs.s.base.price, cs.s.mpc.price)))
    sp.push({ name: hasM ? "prijs base" : "prijs", data: cs.s.base.price, color: C("base"), step: true,
              dash: true, width: 1.3, opacity: .8 });
  chart({ ...common, title: "Elektriciteitsprijs", unit: " €/kWh", fmt: v => num(v, 2), series: sp });

  // (d) cumulatieve kost base vs mpc + stored_j als aparte kleine chart
  const sc = [];
  if (anyVal(cs.s.base.cost_cum)) sc.push({ name: "kosten base", data: cs.s.base.cost_cum, color: C("base"), width: 1.8 });
  if (anyVal(cs.s.mpc.cost_cum)) sc.push({ name: "kosten mpc", data: cs.s.mpc.cost_cum, color: C("plan"),
    width: 2.2, area: true, fillOpacity: .10 });
  chart({ ...common, title: "Cumulatieve kosten sinds start", unit: " €", zero: true, fmt: v => num(v, 2), series: sc });
  const st = [];
  if (anyVal(cs.s.mpc.stored_j)) st.push({ name: "opgeslagen (mpc)", color: C("water"), width: 1.8, area: true,
    fillOpacity: .12, data: cs.s.mpc.stored_j.map(v => v == null ? null : v / 1e6) });
  if (anyVal(cs.s.base.stored_j)) st.push({ name: "opgeslagen (base)", color: C("base"), width: 1.3, dash: true,
    data: cs.s.base.stored_j.map(v => v == null ? null : v / 1e6) });
  if (st.length) chart({ ...common, title: "Opgeslagen warmte aan horizon-einde", unit: " MJ", height: 96,
    zero: true, fmt: v => num(v, 1), series: st });
}

// ---------- chart: zelfde SVG-aanpak als mpc.html, maar met vaste as en progressieve opbouw ----------
// spec: {title, unit, height, zero, fmt, n, t, ci (cursor-index), cursor (fractie), series[]}
// series: {name, color, data[], dash, step, width, opacity, area, fillOpacity, band:[lo,hi], hidden, legend, tip}
function chart(spec) {
  const box = document.createElement("section");
  const h = document.createElement("h2");
  h.textContent = spec.title;
  const lg = document.createElement("span");
  lg.className = "legend";
  for (const s of spec.series.filter(s => s.legend !== false)) {
    const it = document.createElement("span");
    const sw = document.createElement("i");
    sw.style.borderTopColor = s.color;
    if (s.dash) sw.style.borderTopStyle = s.dash === "dot" ? "dotted" : "dashed";
    if (s.area || s.band) { sw.style.borderTop = "0"; sw.style.height = "8px"; sw.style.background = s.color; sw.style.opacity = .5; }
    it.append(sw, s.name);
    lg.append(it);
  }
  h.append(lg);
  box.append(h);
  const wrap = document.createElement("div");
  wrap.className = "chart";
  box.append(wrap);
  $("#charts").append(box);

  const W = wrap.clientWidth || 600, H = spec.height || (innerWidth < 700 ? 150 : 180);
  const m = { l: 46, r: 10, t: 8, b: 22 };
  const svg = el("svg", { class: "c", viewBox: `0 0 ${W} ${H}`, height: H }, wrap);
  const n = spec.n, i0 = 0, i1 = Math.max(1, n - 1);
  const x = i => m.l + (i - i0) / (i1 - i0) * (W - m.l - m.r);
  // y-domein over de HELE reeks (ook nog niet afgespeelde stappen): stabiele as terwijl de lijnen groeien.
  // hidden series (alleen tooltip) en lege series tellen niet mee.
  let lo = Infinity, hi = -Infinity;
  for (const s of spec.series) {
    if (s.hidden) continue;
    for (const arr of s.band ? s.band : [s.data]) for (let i = 0; i < n; i++) {
      const v = arr[i];
      if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
  }
  if (!isFinite(hi)) {
    el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "ax" }, svg).textContent = "geen data in dit bestand";
    return;
  }
  if (spec.zero) lo = Math.min(lo, 0);
  const pad = (hi - lo) * .08 || 1;
  if (!spec.zero) lo -= pad;
  hi += pad;
  const y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  // grid + y-labels
  const ticks = 4;
  for (let k = 0; k <= ticks; k++) {
    const v = lo + (hi - lo) * k / ticks;
    el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: C("grid") }, svg);
    el("text", { x: m.l - 5, y: y(v) + 3.5, "text-anchor": "end", class: "ax" }, svg).textContent =
      spec.fmt ? spec.fmt(v) : num(v, hi - lo < 5 ? 1 : 0);
  }
  // x-grid: elke 6/12/24... sim-uur een lijntje; een dagwissel krijgt het label "dag N"
  const totalH = (spec.t[n - 1] - spec.t[0]) / 3600;
  const everyH = [6, 12, 24, 48, 96, 168].find(hh => totalH / hh <= 10) || 168;
  for (let i = 0; i < n; i++) {
    const th = spec.t[i] / 3600;
    if (!Number.isInteger(th) || (((th % everyH) + everyH) % everyH) !== 0) continue;
    const hour = ((th % 24) + 24) % 24;
    const day = hour === 0;
    const lx = x(i);
    // labels aan de randen niet laten afsnijden
    const anchor = lx < m.l + 15 ? "start" : lx > W - m.r - 15 ? "end" : "middle";
    el("line", { x1: lx, x2: lx, y1: m.t, y2: H - m.b, stroke: C("grid"), "stroke-dasharray": day ? "" : "2 4" }, svg);
    el("text", { x: lx, y: H - 6, "text-anchor": anchor, class: "ax" }, svg).textContent =
      day ? `dag ${Math.floor(th / 24) + 1}` : `${String(hour).padStart(2, "0")}:00`;
  }
  // series, progressief: alleen de stappen t/m de cursor (ci)
  const ci = spec.ci;
  for (const s of spec.series) {
    if (s.hidden) continue;
    if (s.band) {
      const [L, U] = s.band;
      let a = "", run = [];
      const flush = () => {
        if (run.length > 1) a += "M" + run.map(i => `${x(i)},${y(U[i])}`).join("L") +
          "L" + run.slice().reverse().map(i => `${x(i)},${y(L[i])}`).join("L") + "Z";
        run = [];
      };
      for (let i = 0; i <= ci; i++) { if (L[i] == null || U[i] == null) flush(); else run.push(i); }
      flush();
      if (a) el("path", { d: a, fill: s.color, "fill-opacity": s.opacity || .22, stroke: "none" }, svg);
      continue;
    }
    let d = "", pen = false;
    for (let i = 0; i <= ci; i++) {
      const v = s.data[i];
      if (v == null) { pen = false; continue; }
      if (s.step) {
        d += pen ? `L${x(i)},${y(v)}` : `M${x(i)},${y(v)}`;
        d += `L${x(Math.min(i + 1, ci))},${y(v)}`;
      } else d += (pen ? "L" : "M") + x(i) + "," + y(v);
      pen = true;
    }
    if (!d) continue;
    if (s.area) {
      const base = y(Math.max(lo, 0));
      let a = "", run = [];
      const flush = () => {
        if (run.length) a += `M${x(run[0])},${base}` + run.map(i => `L${x(i)},${y(s.data[i])}`).join("") +
          `L${x(run[run.length - 1])},${base}Z`;
        run = [];
      };
      for (let i = 0; i <= ci; i++) { if (s.data[i] == null) flush(); else run.push(i); }
      flush();
      if (a) el("path", { d: a, fill: s.color, "fill-opacity": s.fillOpacity || .3, stroke: "none" }, svg);
    }
    if (!s.noLine) el("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 1.8,
      "stroke-opacity": s.opacity || 1,
      "stroke-dasharray": s.dash === "dot" ? "1.5 3" : s.dash ? "5 4" : "",
      "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);
  }
  // playhead op de (fractie-)cursor, met sim-tijd label; per frame verplaatsbaar zonder herrender
  // (label clipt niet aan de rechterrand: daar volgt de tekst links van de lijn, met halo)
  const px = x(spec.cursor);
  const ph = el("line", { x1: px, x2: px, y1: m.t - 4, y2: H - m.b, stroke: C("txt"),
    "stroke-width": 1, "stroke-opacity": .5 }, svg);
  const nearRight = px > W - 90;
  const phl = el("text", { x: nearRight ? px - 4 : px + 4, y: m.t + 9, class: "ax",
    "text-anchor": nearRight ? "end" : "start",
    style: `fill:${C("txt")};paint-order:stroke;stroke:${C("panel")};stroke-width:3px;stroke-linejoin:round` }, svg);
  phl.textContent = fmtSim(tAt(spec.cursor, spec.t, n));
  playheads.push({ line: ph, label: phl, x, W });
  addHover(svg, wrap, { x, i0, i1, W, H, m, t: spec.t, ci, series: spec.series, fmt: spec.fmt, unit: spec.unit });
}

// crosshair + tooltip (naar mpc.html); alleen afgespeelde stappen (<= cursor) zijn hoverbaar
function addHover(svg, wrap, o) {
  const cross = el("line", { y1: o.m.t, y2: o.H - o.m.b, stroke: C("txt"), "stroke-opacity": .35, visibility: "hidden" }, svg);
  const tip = document.createElement("div");
  tip.className = "tip";
  wrap.append(tip);
  const hide = () => { tip.style.display = "none"; cross.setAttribute("visibility", "hidden"); };
  const show = ev => {
    const r = svg.getBoundingClientRect();
    const px = (ev.clientX - r.left) / r.width * o.W;
    const i = Math.round(o.i0 + (px - o.m.l) / (o.W - o.m.l - o.m.r) * (o.i1 - o.i0));
    if (i < o.i0 || i > o.ci) return hide();
    cross.setAttribute("x1", o.x(i));
    cross.setAttribute("x2", o.x(i));
    cross.setAttribute("visibility", "visible");
    tip.innerHTML = `<div><em>${fmtSim(o.t[i])}</em><em>stap ${i + 1}</em></div>` +
      o.series.filter(s => s.data && s.data[i] != null && s.tip !== false)
        .map(s => `<div><span style="color:${s.color}">${s.name || "●"}</span><b>${s.tipFmt ? s.tipFmt(i) : (o.fmt ? o.fmt(s.data[i]) : num(s.data[i])) + (o.unit || "")}</b></div>`).join("");
    tip.style.display = "block";
    const left = ev.clientX - r.left;
    tip.style.top = "4px";
    tip.style.left = Math.min(Math.max(0, left + 12), Math.max(0, r.width - tip.offsetWidth)) + "px";
    if (left + 12 + tip.offsetWidth > r.width) tip.style.left = Math.max(0, left - tip.offsetWidth - 12) + "px";
  };
  svg.addEventListener("pointermove", show);
  svg.addEventListener("pointerdown", show);
  svg.addEventListener("pointerleave", hide);
}

load();
