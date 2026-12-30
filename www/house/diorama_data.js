// Diorama: from HeatMind's published data (mpc.json, live.json) to the model the 3D views draw.
// Nothing is made up here: a value HeatMind does not have stays unknown (known = 0) and is drawn as empty.
// Units: °C, kW, kWh, currency. The window is 48 hours; index NOW is the current clock hour, the 13th of them.
// With "window": { t0, hours, measured } in mpc.json it is another one, that stays where it is while NOW moves through it (the game:
// a whole mission). measured: it is over, nothing in it is a plan. Its length is that of the first picture and does not change.
(function () {
  const X = window.HM_DIO = window.HM_DIO || {}, HR = 3600; let H = 48, NOW = 12, W = null;
  X.H = H; X.NOW = NOW; X.W = null;
  X.shade = (h, v) => (W ? h > NOW && !W.measured : h < NOW) ? v : 1;      // the plan is in the light; in a window of its own that is what was measured
  X.C = { grid: 0, pv: 1, bat: 2, ev: 3, hp: 4, tank: 5, rest: 6, price: 7 };
  const num = v => typeof v === "number" && isFinite(v);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // unknown hours take the nearest known value (so shapes stay whole) but are marked as unknown
  function fill(a) {
    const k = Uint8Array.from(a, v => num(v) ? 1 : 0); if (!k.some(Boolean)) return null;
    const v = new Array(a.length); let last = null;
    for (let i = 0; i < a.length; i++) { if (k[i]) last = a[i]; v[i] = last; }
    for (let i = a.length - 1, nx = null; i >= 0; i--) { if (k[i]) nx = a[i]; if (v[i] === null) v[i] = nx; }
    return { v, k };
  }
  const flat = (x, n = H + 1) => ({ v: new Array(n).fill(x), k: new Uint8Array(n) });

  // ---------- the house: rooms per floor, divided over the floor plan so that neighbours touch where possible
  const KINDS = [["living", /woon|living|zit|lounge|kamer en suite|salon|eet|dining/i], ["kitchen", /keuk|kitchen|bijkeuk/i], ["bath", /bad|bath|douch|shower|toilet|wc|was/i],
    ["hall", /hal\b|gang|overloop|entree|hall|landing|trap|berg|storage|kelder|garage|cellar/i], ["office", /werk|office|studeer|study|kantoor|hobby|atelier/i], ["bed", /slaap|bed|kind|child|baby|logeer|guest|zolder|attic/i]];
  X.kind = (name, fl) => (KINDS.find(k => k[1].test(name)) || [fl > 0 ? "bed" : "living"])[0];
  const WEIGHT = { living: 1.6, kitchen: 1.05, bath: .8, hall: .75, office: 1, bed: 1.05 };
  function split(list, x0, x1, z0, z1) {
    if (!list.length) return;
    if (list.length === 1) { Object.assign(list[0], { x0, x1, z0, z1 }); return; }
    const tot = list.reduce((s, r) => s + r.w, 0); let best = 1, bd = 9e9, acc = 0;
    for (let i = 1; i < list.length; i++) { acc += list[i - 1].w; const d = Math.abs(acc / tot - .5); if (d < bd) { bd = d; best = i; } }
    const f = list.slice(0, best).reduce((s, r) => s + r.w, 0) / tot;
    if (x1 - x0 >= (z1 - z0) * .95) { const m = x0 + (x1 - x0) * f; split(list.slice(0, best), x0, m, z0, z1); split(list.slice(best), m, x1, z0, z1); }
    else { const m = z1 - (z1 - z0) * f; split(list.slice(0, best), x0, x1, m, z1); split(list.slice(best), x0, x1, z0, m); }
  }
  function layout(rooms, edges) {
    const levels = [...new Set(rooms.map(r => r.level))].sort((a, b) => a - b);
    rooms.forEach(r => { r.fl = levels.indexOf(r.level); r.kind = X.kind(r.name, r.fl); r.w = WEIGHT[r.kind]; });
    levels.forEach((_, f) => {                          // walk from neighbour to neighbour, the living room first
      const left = rooms.filter(r => r.fl === f).sort((a, b) => b.w - a.w), out = []; let cur = left.shift();
      while (cur) { out.push(cur); const c = cur; left.sort((a, b) => link(b, c) - link(a, c) || b.w - a.w); cur = left.shift(); }
      split(out, -4.5, 4.5, -3.5, 3.5);
    });
    function link(a, b) { const e = edges.find(e => e.i === a.i && e.j === b.i || e.i === b.i && e.j === a.i); return e ? e.ua || 1 : 0; }
    return levels;
  }

  // ---------- the battery as a ledger: first in, first out. Every grain is a fixed amount of energy that knows
  // when and at what price it was loaded, and when and where it is used
  function ledger(g, avail) {
    const m = g.m, S = m.soc; if (!S) return null;
    const lots = [], cin = [0], cout = [0]; const e0 = Math.max(0, S[0]);
    for (let h = 0; h < H; h++) {
      const d = S[h + 1] - S[h], up = Math.max(0, d), dn = Math.max(0, -d); cin.push(cin[h] + up); cout.push(cout[h] + dn);
      const sur = m.pv && m.rest ? Math.max(0, m.pv[h] - m.rest[h] - (m.hpe ? m.hpe[h] : 0)) : m.pv ? m.pv[h] * .5 : 0, exp = m.grid ? Math.max(0, -m.grid[h]) : 0;
      lots.push({ up, dn, p: g.w.price ? g.w.price[h] : null, sell: g.w.sell ? g.w.sell[h] : null, sun: up > 0 ? clamp(sur / up, 0, 1) : 0, sold: dn > 0 ? clamp(exp / dn, 0, 1) : 0 });
    }
    const tot = e0 + cin[H]; if (tot < .05) return null;
    const q = [.005, .01, .02, .025, .05, .1, .2, .25, .5, 1].find(x => tot / x <= avail) || tot / avail, n = Math.floor(tot / q);
    const inv = (c, x) => { let h = 0; while (h < H && c[h + 1] < x) h++; return h >= H ? 99 : h + (x - c[h]) / Math.max(1e-9, c[h + 1] - c[h]); };
    const L = { q, n, e0, cin, cout, tin: new Float32Array(n), tout: new Float32Array(n), src: new Uint8Array(n), dst: new Uint8Array(n), pin: new Float32Array(n), pout: new Float32Array(n), rs: new Uint32Array(n), rd: new Uint32Array(n), cap: g.cap };
    const seen = [0, 0, 0], got = [0, 0], frac = j => { const x = Math.sin(j * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
    for (let j = 0; j < n; j++) {
      const e = (j + .5) * q;                         // the j-th grain to enter is also the j-th to leave
      if (e < e0) { L.tin[j] = -1; L.src[j] = frac(j) < (g.stored.sun || 0) ? 1 : 2; L.pin[j] = L.src[j] === 1 ? 0 : num(g.stored.avg) ? g.stored.avg : NaN; }
      else { const t = inv(cin, e - e0), o = lots[Math.min(H - 1, Math.floor(t))]; L.tin[j] = t; L.src[j] = frac(j) < o.sun ? 1 : 0; L.pin[j] = L.src[j] ? 0 : o.p ?? NaN; }
      const t = inv(cout, e), o = lots[Math.min(H - 1, Math.floor(t))]; L.tout[j] = t; L.dst[j] = t < 99 && frac(j + .37) < o.sold ? 1 : 0; L.pout[j] = t < 99 ? (L.dst[j] ? o.sell ?? o.p : o.p) ?? NaN : NaN;
      L.rs[j] = seen[L.src[j]]++; if (t < 99) L.rd[j] = got[L.dst[j]]++;
    }
    return L;
  }
  X.ledger = (g, n) => { g.led = g.m.soc ? ledger(g, n) : null; };
  X.cumAt = (c, t) => { const i = clamp(Math.floor(t), 0, H - 1); return c[i] + (c[i + 1] - c[i]) * clamp(t - i, 0, 1); };
  // what lies at a given height in the battery: the price paid, or sun
  X.layerAt = (L, t, kwh) => { const j = Math.floor((X.cumAt(L.cout, t) + kwh) / L.q); return j >= 0 && j < L.n ? { sun: L.src[j] === 1, p: L.pin[j], j } : null; };

  // ---------- mpc.json + live.json -> model
  X.build = function (D, live) {
    if (D.window && !W) H = X.H = Math.max(24, Math.min(168, Math.round(D.window.hours)));
    HM_DATA.use(D); if (live) HM_DATA.live(live.now_values);
    const step = D.step_s || 900, tn = D.t_now; W = X.W = D.window || W; if (W) NOW = X.NOW = clamp(Math.floor((tn - W.t0) / HR), 0, H - 1);
    const g = { D, live, src: HM_DATA.heat, pump: HM_DATA.pump, burns: HM_DATA.burns }, T0 = W ? W.t0 : Math.floor(tn / HR) * HR - NOW * HR, P = D.past || {}, F = D.future || {};
    g.T0 = T0; g.tn = Math.min(H - .01, NOW + (tn % HR) / HR); g.generated = D.generated;
    const pt = i => D.t_past0 + i * step, ft = j => tn + j * step, near = Math.max(step, 1200);
    // mean per hour of what is known in that hour; the past counts up to now, the plan from now on
    const mean = (past, fut, k = 1) => {
      const s = new Float64Array(H + 1), n = new Uint32Array(H + 1), add = (t, v) => { const h = Math.floor((t - T0) / HR); if (h >= 0 && h <= H && num(v)) { s[h] += v * k; n[h]++; } };
      (past || []).forEach((v, i) => add(pt(i), v)); const had = n[NOW]; (fut || []).forEach((v, j) => { if (!(had && Math.floor((ft(j) - T0) / HR) === NOW && ft(j) <= tn)) add(ft(j), v); });
      return fill(Array.from(s, (v, h) => n[h] ? v / n[h] : null));
    };
    // value at the start of each hour
    const sample = (past, fut) => {
      const v = new Array(H + 1).fill(null), d = new Array(H + 1).fill(9e9), add = (t, x) => { if (!num(x)) return; const h = Math.round((t - T0) / HR), e = Math.abs(T0 + h * HR - t); if (h >= 0 && h <= H && e < near && e < d[h]) { d[h] = e; v[h] = x; } };
      (past || []).forEach((x, i) => add(pt(i), x)); (fut || []).forEach((x, j) => add(ft(j), x)); return fill(v);
    };
    const hourly = (a, t0, off = 0, k = 1) => { const v = new Array(H + 1).fill(null); (a || []).forEach((x, i) => { const h = Math.round((t0 - T0) / HR) + i + off; if (h >= 0 && h <= H && num(x)) v[h] = x * k; }); return v; };
    const mix = (...L) => { const v = new Array(H + 1).fill(null); for (const a of L) if (a) for (let h = 0; h <= H; h++) if (v[h] === null && num(a[h])) v[h] = a[h]; return fill(v); };
    const known = s => s && s.v.map((x, h) => s.k[h] ? x : null);

    // rooms: controlled first, then the measured ones HeatMind does not control
    const net = D.network || {}, nodes = net.nodes || [], find = z => nodes.find(n => n.zid === z.id) || nodes.find(n => n.name === z.name) || {};
    const zs = [...(D.zones || []).map(z => ({ z, ctrl: 1 })), ...(D.uncontrolled || []).map(z => ({ z, ctrl: 0 }))];
    const nv = Object.assign({}, D.now_values, (live || {}).now_values), nz = nv.zones || {};
    // what the model could not place in a room, mean of the last 24 hours (half a day of it at least)
    const day = a => { const v = (a || []).slice(-Math.round(24 * HR / step)).filter(num); return v.length * step >= 12 * HR ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    g.rooms = zs.map(({ z, ctrl }, i) => { const n = find(z); return { i, id: z.id, name: z.name, ctrl, level: n.level ?? n.floor ?? z.level ?? 0, C: num(n.C) ? n.C : 1.2, tau: n.tau_h, node: n.id, inputs: n.inputs || {}, UA: 0, rmse1: z.rmse_1h, rmse6: z.rmse_6h, day: day(z.d_hist) }; });
    const NR = g.NR = g.rooms.length, byNode = id => g.rooms.findIndex(r => r.node === id);
    g.edges = []; g.out = g.rooms.map(() => ({ ua: 0, flow: null })); g.up = []; g.floor = []; g.ground = { ua: 0, flow: 0 };
    for (const e of net.edges || []) {
      const i = byNode(e.a), j = byNode(e.b), G = num(e.G) ? e.G : 0, f = num(e.flow) ? e.flow : null;
      if (i >= 0 && j >= 0) g.edges.push({ i, j, ua: G, flow: f });
      else if (i >= 0 || j >= 0) {
        const r = i >= 0 ? i : j, o = i >= 0 ? e.b : e.a, s = i >= 0 ? 1 : -1, fl = f === null ? null : f * s;
        if (o === "out") { g.out[r].ua += G; if (fl !== null) g.out[r].flow = (g.out[r].flow || 0) + fl; }
        else if (typeof o === "string") g.up.push({ r, to: o, ua: G, flow: fl });
        else g.floor.push({ r, m: o, ua: G, flow: fl });
      } else if (e.a === "out" || e.b === "out") { g.ground.ua += G; g.ground.flow += (f || 0) * (e.b === "out" ? 1 : -1); }      // through the ground floor
    }
    g.rooms.forEach((r, i) => { r.UA = g.out[i].ua; });
    g.mass = nodes.filter(n => String(n.zid || "").startsWith("mass")).map(n => ({ id: n.id, T: n.T, level: n.level ?? n.floor ?? 0, C: n.C, name: n.name }));
    g.levels = layout(g.rooms, g.edges); g.FL = Math.max(1, g.levels.length); g.mass.forEach(m => { m.fl = Math.max(0, g.levels.indexOf(m.level)); });
    g.attic = net.attic && num(net.T_attic) ? net.T_attic : null;

    // weather, price
    const To = sample(P.To, F.To) || flat(num(nv.t_out) ? nv.t_out : 10), price = mean(P.price, F.price), bp0 = D.battery || {}, ob = (D.outlook || {}).battery || {};
    const bp = (bp0.plan || {}).soc_kwh ? { ...bp0.plan, t0: bp0.plan_t0 ?? (D.outlook || {}).t0 } : ob.soc_kwh ? { ...ob, t0: (D.outlook || {}).t0 } : null;
    g.w = { To: To.v, kTo: To.k, price: price && price.v, kPrice: price && price.k, sell: null, sun: null };

    // rooms over time
    const m = g.m = { T: [], kT: [], P: [], lo: [], hi: [], dem: [] }, b = g.base = { T: [], kT: [], P: [], lo: [], hi: [], dem: [] };
    g.now = { T: [], sp: [] };
    zs.forEach(({ z, ctrl }, r) => {
      const live1 = nz[z.id] || nz[z.name] || {}, cur = num(live1.t) ? live1.t : ctrl && num((nv.T || [])[r]) ? nv.T[r] : [...(z.T || [])].reverse().find(num) ?? null;
      const T = sample(z.T, z.T_plan) || flat(cur ?? 20), B = sample(z.T, z.T_base) || T, sp = ctrl ? sample(z.sp, z.sp_plan) : null, sb = ctrl ? sample(z.sp, z.sp_base) : null, lo = ctrl ? sample(null, z.lower) : null, hi = ctrl ? sample(null, z.upper) : null;
      g.now.T.push(cur); g.now.sp.push(num(live1.sp) ? live1.sp : ctrl ? (nv.sp || [])[r] ?? null : null);
      m.T.push(T.v); m.kT.push(T.k); m.P.push(sp && sp.v); m.lo.push(lo && lo.v.map((x, h) => lo.k[h] ? x : null)); m.hi.push(hi && hi.v.map((x, h) => hi.k[h] ? x : null));
      b.T.push(B.v); b.kT.push(B.k); b.P.push(sb && sb.v); b.lo.push(null); b.hi.push(null);
      m.dem.push(T.v.map((t, h) => sp && T.k[h] ? clamp((sp.v[h] - t) / .8, 0, 1) : 0)); b.dem.push(B.v.map((t, h) => sb && B.k[h] ? clamp((sb.v[h] - t) / .8, 0, 1) : 0));
    });

    // devices, all per hour in kW (tank in °C, battery content in kWh)
    const eh = (D.energy || {}).hist || {}, hist = key => { if (!eh.t || !eh[key]) return null; const s = new Float64Array(H + 1), n = new Uint32Array(H + 1); eh.t.forEach((t, i) => { const h = Math.floor((t - T0) / HR); if (h >= 0 && (W ? h < H : h < NOW) && num(eh[key][i])) { s[h] += eh[key][i] / 1000; n[h]++; } }); return Array.from(s, (v, h) => n[h] ? v / n[h] : null); };
    const some = (s, min = .02) => s && s.v.some((x, h) => s.k[h] && Math.abs(x) > min) ? s : null;
    const caps = (D.level || {}).caps || {}, hp = mean(P.P, F.P, .001), hb = mean(P.P, F.P_base, .001), cop = mean(P.cop, F.cop), pv = caps.pv ? mix(known(mean(P.pv, F.pv, .001)), hist("solar")) : some(mean(P.pv, F.pv, .001));
    const evp = mean(P.ev, F.ev_plan, .001), ev = D.ev_charge || caps.ev ? evp : some(evp), tank = sample(P.tank, F.tank), K = { };
    const put = (key, s) => { m[key] = s ? s.v : null; K[key] = s ? s.k : null; };
    put("hp", hp); put("pv", pv); put("ev", ev); put("tank", tank); put("cop", cop);
    b.hp = hb ? hb.v : m.hp; 
    // hp: what the heat source takes in, whatever it runs on; hpe: the part of it that is electricity; heat: what it gives
    const give = (s, p) => s ? s.v : p && p.map((x, h) => x * (g.pump ? m.cop ? m.cop[h] : 1 : g.src.eta || 1)); m.heat = give(mean(P.Qh, F.Qh, .001), m.hp); b.heat = give(mean(P.Qh, F.Qh_base, .001), b.hp); m.hpe = g.burns ? null : m.hp;
    const obt = (D.outlook || {}).t0, hpH = !g.burns && ((D.outlook || {}).P || {}).p50 ? hourly(D.outlook.P.p50, obt, 0, .001) : null, loadH = ob.load_h ? hourly(ob.load_h, obt, 0, .001) : null, dhwH = ob.dhw_h ? hourly(ob.dhw_h, obt, 0, .001) : null, evH = ob.ev_h ? hourly(ob.ev_h, obt, 0, .001) : null, prof = ((D.house_load || {}).profile_w || []);
    const restF = loadH ? loadH.map((x, h) => h < NOW || x === null ? null : Math.max(0, x - (hpH ? hpH[h] || 0 : m.hpe ? m.hpe[h] : 0) - (dhwH ? dhwH[h] || 0 : 0) - (evH ? evH[h] || 0 : 0))) : prof.some(num) ? Array.from({ length: H + 1 }, (_, h) => h < NOW ? null : num(prof[new Date((T0 + h * HR) * 1000).getHours()]) ? prof[new Date((T0 + h * HR) * 1000).getHours()] / 1000 : null) : null;
    put("rest", mix(hist("rest"), W && W.measured ? null : restF));
    g.cap = num(bp0.cap_kwh) ? bp0.cap_kwh : num(ob.cap_kwh) ? ob.cap_kwh : num(D.battery_kwh) && D.battery_kwh > 0 ? D.battery_kwh : 0;
    if (g.cap > 0 && (bp || (P.bat_soc || []).some(num))) {
      const socP = known(sample((P.bat_soc || []).map(x => num(x) ? x / 100 * g.cap : null), null)) || [], cur = num(nv.bat_soc) ? nv.bat_soc / 100 * g.cap : num(bp0.soc_kwh) ? bp0.soc_kwh : null;
      const plan = bp ? hourly(bp.soc_kwh, bp.t0, 1) : []; for (let h = 0; h <= (W && W.measured ? H : NOW); h++) if (plan.length) plan[h] = null;      // soc_kwh[i] = content at the end of hour i
      const a = socP.length ? socP.map((x, h) => W || h <= NOW ? x : null) : new Array(H + 1).fill(null); if (!num(a[NOW])) a[NOW] = cur;
      put("soc", mix(a, plan)); g.now.soc = cur;
    } else put("soc", null);
    m.bat = m.soc && m.soc.map((x, h) => h < H ? m.soc[h + 1] - x : 0);
    g.w.sell = bp && bp.sell_h ? (mix(hourly(bp.sell_h, bp.t0)) || {}).v : null;
    const gridF = bp && bp.grid_w ? hourly(bp.grid_w, bp.t0, 0, .001).map((x, h) => h < NOW ? null : x === null && W && m.rest ? m.rest[h] + (m.hpe ? m.hpe[h] : 0) + (m.ev ? m.ev[h] : 0) - (m.pv ? m.pv[h] : 0) : x) : m.rest ? Array.from({ length: H + 1 }, (_, h) => h < NOW ? null : m.rest[h] + (m.hpe ? m.hpe[h] : 0) + (m.ev ? m.ev[h] : 0) - (m.pv ? m.pv[h] : 0)) : null;
    put("grid", mix(hist("grid"), W && W.measured ? null : gridF)); g.K = K; K.bat = K.soc; K.price = g.w.kPrice;
    const pvx = m.pv ? Math.max(...m.pv) : 0; g.w.sun = m.pv && pvx > .02 ? m.pv.map(x => clamp(x / pvx, 0, 1)) : null;

    // the sun through the windows: watts of heat per room for every kW the panels give (what HeatMind learned)
    const sg = (D.learning || {}).solar_g || {}, gr = n => { const i = (sg.rooms || []).indexOf(n); return i >= 0 && num((sg.g || [])[i]) ? sg.g[i] : null; }, pvNow = num((F.pv || [])[0]) ? F.pv[0] : m.pv ? m.pv[NOW] * 1000 : 0;
    g.sunAt = (r, h, kw) => { if (!(kw > 0)) return 0; const hr = new Date((T0 + h * HR) * 1000).getHours(), k = gr(g.rooms[r].name), z = g.rooms[r].inputs.zon; if (k !== null) return Math.max(0, k * kw * 1000 * ((sg.sol_ratio_h || [])[hr] ?? sg.sol_ratio ?? 1)); return num(z) && pvNow > 50 ? z / pvNow * kw * 1000 : 0; };
    g.dhw = mean(P.dhw, F.dhw); g.Qv = mean(P.Qv, F.Qv);

    // money for heating from now on, with HeatMind and with the normal schedule
    const paid = num(g.src.price_kwh) && g.burns ? g.src.price_kwh : null;      // gas and heat have one price, power has one per hour
    const cum = a => { const c = new Array(H + 1).fill(0); let s = 0, j = 0; for (let h = NOW; h <= H; h++) { while (a && j < a.length && ft(j) < T0 + h * HR) { if (num(a[j])) s += a[j] / 1000 * step / HR * (paid !== null ? paid : num((F.price || [])[j]) ? F.price[j] : num(nv.price) ? nv.price : 0); j++; } c[h] = s; } return c; };
    const whole = s => { const c = new Array(H + 1).fill(0); for (let h = 0; h < H; h++) c[h + 1] = c[h] + (s && s.k[h] && (paid !== null || g.w.price) ? s.v[h] * (paid ?? g.w.price[h]) : 0); return c; };      // a window of its own counts from its start
    if (W) { m.cum = whole(hp); b.cum = whole(mean(P.P_base, F.P_base, .001) || hp); } else { m.cum = cum(F.P); b.cum = cum((F.P_base || []).some(num) ? F.P_base : F.P); } g.hasBase = (F.P_base || []).some(num) || !!(W && (P.P_base || []).some(num));

    // which devices exist, and their scale
    const C = X.C; g.series = [m.grid, m.pv, m.bat, m.ev, m.hp, m.tank, m.rest, g.w.price]; g.known = [K.grid, K.pv, K.soc, K.ev, K.hp, K.tank, K.rest, K.price];
    g.cars = g.series.map((s, c) => s ? c : -1).filter(c => c >= 0);
    g.mx = g.series.map((s, c) => !s ? 1 : c === C.tank ? 60 : c === C.price ? Math.max(.05, ...s.slice(0, H)) : Math.max(.3, ...s.slice(0, H).map(Math.abs)));
    g.now.tank = nv.tank; g.now.price = nv.price_live ?? nv.price; g.now.To = nv.t_out; g.now.cop = nv.cop; g.now.flows = ((live || {}).energy || D.energy || {}).flows || null; g.now.hp = num(nv.hp_power_w) ? nv.hp_power_w / 1000 : null;
    const pr = g.w.price ? g.w.price.slice(0, H) : [.2]; let pl = Math.min(...pr), ph = Math.max(...pr); if (ph - pl < .06) { const c = (ph + pl) / 2; pl = c - .03; ph = c + .03; } g.pr = [pl, ph];
    const all = [...m.T, ...b.T].flat().filter(num); g.tr = [Math.min(13, Math.floor(Math.min(...all, 18)) - 1), Math.max(24, Math.ceil(Math.max(...all, 20)) + 1)];

    // the battery: ledger for 48 hours, plan for seven days
    g.stored = { avg: (bp0.value || {}).avg_cost_eur_kwh, sun: (bp0.value || {}).solar_share }; g.battery = bp0;
    if (bp && g.cap) { const n = Math.min(168, bp.soc_kwh.length); g.bw = { n, t0: bp.t0, soc: bp.soc_kwh, w: bp.plan_w || [], floor: bp.floor_kwh || [], why: bp.reasons || [], buy: bp.buy_h || ob.buy_h || [], sell: bp.sell_h || [], worth: ob.shadow_eur_kwh || [], mx: Math.max(500, ...(bp.plan_w || []).map(Math.abs)), off: Math.round((bp.t0 - T0) / HR) }; } else g.bw = null;
    g.led = null;

    // seven days
    const O = D.outlook || {}, op = O.price || {}, oT = O.T_o || {}, mid = o => o.p50 || o.central || null;
    g.week = null;
    if (num(O.t0) && mid(oT) && mid(oT).length >= 72) { const n = Math.min(168, mid(oT).length), pw = mid(op) || [], z = O.zones || [];
      g.week = Array.from({ length: n }, (_, h) => ({ t: O.t0 + h * HR, to: mid(oT)[h], lo: (oT.p10 || mid(oT))[h], hi: (oT.p90 || mid(oT))[h], price: num(pw[h]) ? pw[h] : null, pv: ((O.pv || {}).p50 || [])[h], heat: ((O.P || {}).p50 || [])[h], z: z.map(q => [q.name, (q.p50 || [])[h], (q.p10 || [])[h], (q.p90 || [])[h]]) }));
      const p = g.week.map(q => q.price).filter(num); g.wp = p.length ? [Math.min(...p), Math.max(...p)] : null; const t = g.week.flatMap(q => [q.lo, q.hi]).filter(num); g.wt = [Math.min(...t), Math.max(...t)]; }
    g.daily = O.daily || []; g.alerts = O.alerts || O.comfort_alerts || [];

    // choices HeatMind has worked out: heating profiles, and battery settings
    const rows = ((D.goals || {}).pareto || D.pareto || {}).rows || [], tp = ((bp0.tradeoff || ob.tradeoff || {}).points || []);
    g.opts = rows.filter(r => num(r.energie)).map(r => ({ set: "heat", id: r.profile, active: r.profile === (D.goals || {}).profile || r.active, x: r.energie, y: -((r.kh_onder || 0) + (r.kh_voorkeur || 0)), z: r.kwh || 0, r }));
    let bi = -1, bd = 9e9; tp.forEach((p, i) => { const d = Math.abs(p.trading - (bp0.trading ?? .5)) * 100 + Math.abs(p.safety_pct - (bp0.safety_pct ?? 10)); if (d < bd) { bd = d; bi = i; } });
    tp.forEach((p, i) => g.opts.push({ set: "bat", id: "b" + i, active: i === bi, x: p.saving_eur || 0, y: p.backup_h || 0, z: p.cycles || 0, r: p }));

    // measured against what was predicted one hour earlier, per room
    g.learn = zs.map(({ z }) => { const a = z.T || [], p = z.pred1 || []; const L = a.map((x, i) => ({ t: pt(i), m: x, p: p[i], ok: num(x) && num(p[i]), err: num(x) && num(p[i]) ? Math.abs(x - p[i]) : null })); return { L, n: L.filter(q => q.ok).length }; });
    return g;
  };
  // ---------- where the heat in the house comes from and where it goes, in watts, per room.
  // Right now these are HeatMind's own numbers; at other hours the learned model with the planned temperatures.
  // What comes into a room and does not leave it stays in its air, floor and walls, so every room always closes.
  X.KINDS = ["rad", "buf", "sun", "int", "odd", "wall", "roof", "vent", "ground", "store"];
  X.heat = function (g, now, h, el) {                      // el: what the heat source takes in (kW)
    const m = g.m, HH = Math.min(H - 1, Math.floor(h)), pick = (a, r) => a[r][HH], T = r => m.kT[r][HH] ? now && num(g.now.T[r]) ? g.now.T[r] : pick(m.T, r) : null;
    const To = now && num(g.now.To) ? g.now.To : g.w.To[HH], flow = (e, a, b) => now && num(e.flow) ? e.flow : num(a) && num(b) ? (e.ua || 0) * (a - b) : 0;
    const pv = m.pv ? (now && g.now.flows && num(g.now.flows.solar) ? g.now.flows.solar / 1000 : m.pv[HH]) : 0, rest0 = m.rest && m.rest[NOW] > .02 ? clamp(m.rest[HH] / m.rest[NOW], .2, 5) : 1, low = Math.min(...g.rooms.map(r => r.fl)), T0r = g.rooms.map((_, r) => T(r));
    const mass = q => (g.mass.find(d => d.id === q) || {}).T, base = g.rooms.filter(r => r.fl === low).length || 1, attic = num(g.attic) ? g.attic + (To - (num(g.now.To) ? g.now.To : To)) : To, tm = g.mass[0] && num(g.mass[0].T) ? g.mass[0].T : 19;
    const R = g.rooms.map((q, r) => {
      const n = q.inputs, t = T0r[r], v = { rad: 0, buf: 0, sun: 0, int: 0, odd: 0, wall: 0, roof: 0, vent: 0, ground: 0, store: 0, near: 0 };
      v.sun = now && num(n.zon) ? Math.max(0, n.zon) : g.sunAt(r, HH, pv);
      const fix = num(n["constant (b)"]) ? n["constant (b)"] : 0, dev = num(n.intern) ? n.intern * rest0 : 0; v.int = Math.max(0, dev + fix); v.odd = Math.min(0, dev + fix);
      if (now && num(n["storing (Kalman)"])) { const u = v.odd + n["storing (Kalman)"], L = q.day === null ? 0 : v.odd + q.day; v.odd = u * L > 0 ? Math.sign(u) * Math.min(Math.abs(u), Math.abs(L)) : 0; }      // what is over now and comes back within a day went into the floors and walls: that is "store"
      if (now && num(n.verwarmingswater)) v.buf = Math.max(0, n.verwarmingswater);      // the water still gives heat while the heat pump stands still
      v.wall = -flow(g.out[r], t, To); v.roof = -g.up.filter(e => e.r === r).reduce((s, e) => s + flow(e, t, attic), 0);
      if (num(n.ventilatie)) { const dn = (num(g.now.To) ? g.now.To : To) - (num(g.now.T[r]) ? g.now.T[r] : 20); v.vent = now || Math.abs(dn) < 1 || t === null ? n.ventilatie : n.ventilatie / dn * (To - t) * (g.Qv && g.Qv.v[NOW] > 1 ? clamp(g.Qv.v[HH] / g.Qv.v[NOW], 0, 6) : 1); }
      if (q.fl === low) v.ground = -(now ? g.ground.flow : g.ground.ua * (tm - To)) / base;
      v.rad = now ? Math.max(0, n.radiator || 0) : 0;
      v.need = q.ctrl && t !== null ? Math.max(0, -(v.sun + v.int + v.wall + v.roof + v.vent + v.ground) + q.C * 1e6 * (m.T[r][Math.min(H, HH + 1)] - m.T[r][HH]) / HR) * (m.dem[r][HH] > .02 ? 1 : .35) : 0; return v; });
    // too much in one room and too little in another moved between them (an open door): only what the whole house has over is unexplained
    { const net = R.reduce((s, v) => s + v.odd, 0), same = R.reduce((s, v) => s + (v.odd * net > 0 ? Math.abs(v.odd) : 0), 0), f = same > 0 ? Math.abs(net) / same : 0; R.forEach(v => { v.odd = v.odd * net > 0 ? v.odd * f : 0; }); }
    // the heat source: what it takes in, what a heat pump takes from the outside air or a boiler loses, and what reaches the rooms
    const cop = !g.pump ? g.src.eta || 1 : now && num(g.now.cop) && g.now.cop > 1 ? g.now.cop : m.cop && g.K.cop[HH] ? m.cop[HH] : null, water = !!(g.dhw && g.dhw.k[HH] && g.dhw.v[HH] > .5), sum = k => R.reduce((s, v) => s + v[k], 0), hp = { el: Math.max(0, el || 0) * 1000, cop, water: 0, pipe: 0, air: 0, lost: 0, q: 0, any: !!m.hp };
    if (!now && hp.any) { const q = water ? 0 : hp.el > 60 ? hp.el * (cop || 3) : 0, n = sum("need"); R.forEach((v, r) => { v.rad = q * (n > 1 ? v.need / n : g.rooms[r].ctrl ? 1 / Math.max(1, g.rooms.filter(x => x.ctrl).length) : 0); }); }
    const given = sum("rad"); hp.q = hp.any && cop ? hp.el * cop : given;
    if (hp.any && cop) { if (hp.el < 60) hp.q = 0; if (given > hp.q) R.forEach(v => { const w = v.rad * (1 - hp.q / given); v.buf += w; v.rad -= w; }); else hp[water ? "water" : "pipe"] = hp.q - given;
      const left = sum("buf"), f = left > 0 ? Math.min(1, hp.pipe / left) : 0; if (f) { hp.pipe -= left * f; R.forEach(v => { v.rad += v.buf * f; v.buf *= 1 - f; }); } }      // radiators can give more than the heat pump makes: warm water from earlier
    if (hp.any) hp[g.pump ? "air" : "lost"] = Math.max(0, g.pump ? hp.q - hp.el : hp.el - hp.q);
    // between the rooms, and what stays behind
    const near = g.edges.map(e => { const w = flow(e, T0r[e.i], T0r[e.j]); R[e.i].near -= w; R[e.j].near += w; return { i: e.i, j: e.j, w }; });
    R.forEach(v => { v.store = -(v.rad + v.buf + v.sun + v.int + v.odd + v.wall + v.roof + v.vent + v.ground + v.near); });
    const tot = {}; for (const k of X.KINDS) tot[k] = { in: R.reduce((s, v) => s + Math.max(0, v[k]), 0), out: R.reduce((s, v) => s + Math.max(0, -v[k]), 0) };
    return { R, hp, near, tot, pv, sun: tot.sun.in };
  };
  // live.json: only what is true right now; the plan stays as it is
  X.live = function (g, live) { const nv = HM_DATA.live((live || {}).now_values) || {}, nz = nv.zones || {}; g.live = live;
    g.rooms.forEach((r, i) => { const q = nz[r.id] || nz[r.name]; if (q && num(q.t)) g.now.T[i] = q.t; if (q && num(q.sp)) g.now.sp[i] = q.sp; });
    if (num(nv.bat_soc) && g.cap) g.now.soc = nv.bat_soc / 100 * g.cap; if (num(nv.tank)) g.now.tank = nv.tank; if (num(nv.t_out)) g.now.To = nv.t_out; if (num(nv.cop)) g.now.cop = nv.cop; if (num(nv.hp_power_w)) g.now.hp = nv.hp_power_w / 1000; if (num(nv.price_live ?? nv.price)) g.now.price = nv.price_live ?? nv.price; if (live && live.energy) g.now.flows = live.energy.flows || g.now.flows; };
})();
