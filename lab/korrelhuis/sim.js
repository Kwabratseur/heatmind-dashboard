// Een klein huis dat echt rekent: warmtemodel van acht ruimten, een planner voor de verwarming
// (projected gradient met adjoint), een batterijplanner (dynamisch programmeren) en vuistregels voor
// auto en boiler. Fictief huis, fictief weer, fictieve prijzen. Eenheden: kW, kWh, °C, €.
export const H = 48, NOW = 12, H0 = 4;              // 48 uur; index 12 is "nu" (16:00); index 0 is 04:00
export const hod = h => (((H0 + h) % 24) + 24) % 24;

// maten in meters; de vloeroppervlakken bepalen ook hoeveel warmte er tussen ruimten stroomt
export const ROOMS = [
  { id: 'woon', name: 'Woonkamer', fl: 0, x0: -4.5, x1: 1, z0: -3.5, z1: 3.5, C: 5.6, UA: 44, q: 2.2, pref: 21, gain: .16, sun: 2.6, ctrl: 1 },
  { id: 'keuk', name: 'Keuken', fl: 0, x0: 1, x1: 4.5, z0: -3.5, z1: .4, C: 2.5, UA: 21, q: 1.0, pref: 20, gain: .12, sun: .5, ctrl: 1 },
  { id: 'hal', name: 'Hal', fl: 0, x0: 1, x1: 4.5, z0: .4, z1: 3.5, C: 1.9, UA: 18, q: 0, pref: 18, gain: .02, sun: .4, ctrl: 0 },
  { id: 'slaap', name: 'Slaapkamer', fl: 1, x0: -4.5, x1: 0, z0: -3.5, z1: .4, C: 3.0, UA: 21, q: .9, pref: 18.5, gain: .04, sun: .4, ctrl: 1 },
  { id: 'werk', name: 'Werkkamer', fl: 1, x0: -4.5, x1: 0, z0: .4, z1: 3.5, C: 2.3, UA: 18, q: .9, pref: 20, gain: .10, sun: 1.3, ctrl: 1 },
  { id: 'bad', name: 'Badkamer', fl: 1, x0: 0, x1: 4.5, z0: -3.5, z1: -.6, C: 1.9, UA: 15, q: 1.0, pref: 21.5, gain: .05, sun: .2, ctrl: 1 },
  { id: 'kind', name: 'Kinderkamer', fl: 1, x0: 0, x1: 4.5, z0: -.6, z1: 3.5, C: 2.8, UA: 20, q: .9, pref: 20, gain: .06, sun: 1.5, ctrl: 1 },
  { id: 'zolder', name: 'Zolder', fl: 2, x0: -4.5, x1: 4.5, z0: -3.5, z1: 3.5, C: 3.6, UA: 62, q: 0, pref: 15, gain: .05, sun: 1.0, ctrl: 0 },
];
export const NR = ROOMS.length;
export const CARRIERS = ['Net', 'Zon', 'Accu', 'Auto', 'Warmtepomp', 'Boiler', 'Huishouden', 'Stroomprijs'];

const over = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
export const EDGES = [];                            // warmtegeleiding tussen ruimten, W/K
for (let i = 0; i < NR; i++) for (let j = i + 1; j < NR; j++) {
  const a = ROOMS[i], b = ROOMS[j]; let ua = 0;
  if (a.fl === b.fl) {
    if (a.x1 === b.x0 || a.x0 === b.x1) ua = over(a.z0, a.z1, b.z0, b.z1) * 2.6 * 1.9;
    else if (a.z1 === b.z0 || a.z0 === b.z1) ua = over(a.x0, a.x1, b.x0, b.x1) * 2.6 * 1.9;
  } else if (Math.abs(a.fl - b.fl) === 1) ua = over(a.x0, a.x1, b.x0, b.x1) * over(a.z0, a.z1, b.z0, b.z1) * (b.fl === 2 ? .75 : 1.2);
  if (ua > 1) EDGES.push({ i, j, ua });
}

export const PROFILES = {
  Comfort: { comfort: 2.4, price: .5 }, Balans: { comfort: 1, price: 1 }, Zuinig: { comfort: .55, price: 1.5 },
  Goedkoop: { comfort: .3, price: 2.4 }, Zon: { comfort: .8, price: 1.2, sun: 1 },
};
export const defaults = () => ({
  profile: 'Balans', comfort: 1, price: 1, sun: 0, offset: 0, night: false, away: false, battery: true, ev: 18, showers: 2,
  pref: ROOMS.map(r => r.pref), cold: false, spike: false, outage: false, guests: false, window: -1,
});

const PRICE = [.21, .19, .18, .17, .17, .19, .25, .32, .35, .30, .25, .21, .19, .18, .19, .24, .32, .39, .42, .36, .30, .27, .25, .23];
export function weather(s) {
  const To = [], sun = [], price = [];
  for (let h = 0; h <= H; h++) {
    const d = hod(h), late = Math.max(0, h - NOW);
    let t = 3 + 3.2 * Math.cos((d - 14.5) / 24 * 2 * Math.PI) - .03 * h;
    if (s.cold) t -= 10 * Math.min(1, late / 10);
    To.push(t);
    const el = Math.sin(Math.PI * (d - 8.4) / 8.2);
    sun.push(d > 8.4 && d < 16.6 ? Math.pow(Math.max(0, el), .8) * (h < 24 ? .8 : .5) : 0);
    let p = PRICE[d] * (h >= 20 && h < 44 ? (d < 7 ? .82 : 1.06) : 1);
    if (s.spike && h > NOW && h < NOW + 6) p *= 2.1;
    price.push(p);
  }
  return { To, sun, price };
}
export const cop = (to, tw = 35) => Math.max(1.9, Math.min(5.2, 3.75 + .1 * (to - 3) - .045 * (tw - 35)));
const isOut = (s, h) => s.outage && h >= NOW + 2 && h < NOW + 7;

function wishes(s) {
  return ROOMS.map((r, i) => Array.from({ length: H + 1 }, (_, h) => {
    const d = hod(h); let p = s.pref[i] + (r.ctrl ? s.offset : 0);
    if (s.night && r.ctrl && (d >= 23 || d < 6)) p -= 2;
    if (s.away && h >= NOW && h < NOW + 20) p -= 3;
    return p;
  }));
}
const gains = (s, w) => ROOMS.map((r, i) => Array.from({ length: H }, (_, h) => {
  const d = hod(h);
  let g = r.sun * w.sun[h] * .62 + r.gain * (d >= 7 && d < 23 ? 1.4 : .5);
  if (s.guests && i === 0 && h >= NOW + 2 && h < NOW + 8) g += .7;
  return g;
}));

const X0 = [20.6, 19.4, 17.6, 18.6, 19.5, 20.2, 19.6, 13.5];
function step(T, u, g, to, s, h, dT) {                                // dT = temperatuurverandering in dit uur
  for (let i = 0; i < NR; i++) {
    const ua = ROOMS[i].UA * (s.window === i && h >= NOW && h < NOW + 3 ? 5 : 1);
    dT[i] = ua * (to - T[i]) / 1000 + u[i] + g[i];
  }
  for (const e of EDGES) { const f = e.ua * (T[e.j] - T[e.i]) / 1000; dT[e.i] += f; dT[e.j] -= f; }
  for (let i = 0; i < NR; i++) dT[i] /= ROOMS[i].C;
}
export function simulate(U, s, w, g) {
  const T = [X0.slice()], d = new Array(NR);
  for (let h = 0; h < H; h++) { step(T[h], U.map(r => r[h]), g.map(r => r[h]), w.To[h], s, h, d); T.push(T[h].map((t, i) => t + d[i])); }
  return ROOMS.map((_, i) => T.map(r => r[i]));
}

const QMAX = 6.2;                                                      // kW warmte, hele huis
export function planHeat(s, w, prev, its = 130) {
  const P = wishes(s), g = gains(s, w), h1 = prev ? NOW : 0;
  const U = ROOMS.map((r, i) => Array.from({ length: H }, (_, h) => prev ? prev[i][h] : (r.ctrl ? r.q * .4 : 0)));
  const M = U.map(() => new Float64Array(H)), V = U.map(() => new Float64Array(H)), G = U.map(() => new Float64Array(H));
  const lam = Array.from({ length: H + 1 }, () => new Float64Array(NR));
  const wc = .075 * s.comfort, wo = wc * .3, wr = .004;
  for (let it = 1; it <= its; it++) {
    const T = simulate(U, s, w, g);
    for (let i = 0; i < NR; i++) {
      const r = ROOMS[i], e = T[i][H] - P[i][H];
      lam[H][i] = r.ctrl ? (e < 0 ? 2 * wc * 5 * e : 2 * wo * e) - .055 * r.C : -.02 * r.C;   // opgeslagen warmte is iets waard
    }
    for (let h = H - 1; h >= 0; h--) {
      const l1 = lam[h + 1], l = lam[h];
      for (let i = 0; i < NR; i++) {
        const r = ROOMS[i], e = T[i][h] - P[i][h];
        const ua = r.UA * (s.window === i && h >= NOW && h < NOW + 3 ? 5 : 1);
        l[i] = l1[i] * (1 - ua / 1000 / r.C) + (r.ctrl ? (e < 0 ? 2 * wc * e : 2 * wo * e) : 0);
      }
      for (const e of EDGES) {
        const a = e.ua / 1000, ci = ROOMS[e.i].C, cj = ROOMS[e.j].C, d = l1[e.j] / cj - l1[e.i] / ci;
        l[e.i] += a * d; l[e.j] -= a * d;
      }
    }
    const lr = .12 * (1 - .8 * it / its);
    for (let h = h1; h < H; h++) {
      let tot = 0; for (let i = 0; i < NR; i++) tot += U[i][h];
      const cap = isOut(s, h) ? 1.6 : QMAX, pen = tot > cap ? .8 * (tot - cap) : 0;
      const pp = s.price * w.price[h] / cop(w.To[h]) * (s.sun && w.sun[h] > .1 ? .45 : 1);
      for (let i = 0; i < NR; i++) if (ROOMS[i].ctrl) {
        const u = U[i], gr = pp + lam[h + 1][i] / ROOMS[i].C + pen
          + wr * 2 * ((h > 0 ? u[h] - u[h - 1] : 0) - (h < H - 1 ? u[h + 1] - u[h] : 0));
        M[i][h] = .85 * M[i][h] + .15 * gr; V[i][h] = .97 * V[i][h] + .03 * gr * gr;
        const mh = M[i][h] / (1 - Math.pow(.85, it)), vh = V[i][h] / (1 - Math.pow(.97, it));
        G[i][h] = lr * mh / (Math.sqrt(vh) + 1e-4);
      }
    }
    for (let i = 0; i < NR; i++) if (ROOMS[i].ctrl) for (let h = h1; h < H; h++) U[i][h] = Math.max(0, Math.min(ROOMS[i].q, U[i][h] - G[i][h]));
  }
  for (let h = h1; h < H; h++) {                                        // samen nooit meer dan de warmtepomp kan
    let tot = 0; for (let i = 0; i < NR; i++) tot += U[i][h];
    const cap = isOut(s, h) ? 1.6 : QMAX; if (tot > cap) for (let i = 0; i < NR; i++) U[i][h] *= cap / tot;
  }
  return { U, T: simulate(U, s, w, g), P, g };
}
function thermostat(s, w) {                                             // gewone thermostaat: kijkt niet vooruit, kent geen prijs
  const P = wishes({ ...s, night: true }), g = gains(s, w), U = ROOMS.map(() => new Array(H).fill(0)), T = [X0.slice()], d = new Array(NR);
  for (let h = 0; h < H; h++) {
    let tot = 0;
    for (let i = 0; i < NR; i++) if (ROOMS[i].ctrl) { U[i][h] = Math.max(0, Math.min(ROOMS[i].q, 1.15 * (P[i][h] + .35 - T[h][i]) + ROOMS[i].UA * (P[i][h] - w.To[h]) / 1700)); tot += U[i][h]; }
    const cap = isOut(s, h) ? 0 : QMAX; if (tot > cap) for (let i = 0; i < NR; i++) U[i][h] *= cap / tot;
    step(T[h], U.map(r => r[h]), g.map(r => r[h]), w.To[h], s, h, d); T.push(T[h].map((t, i) => t + d[i]));
  }
  return { U, T: ROOMS.map((_, i) => T.map(r => r[i])), P, g };
}

export const BAT = { cap: 16, p: 5, eta: .94 }, EVMAX = 7.4, PVKWP = 5.2, SELL = .55;
const showerK = (s, h) => { const d = hod(h); return d === 20 ? 8 * s.showers * .6 : d === 21 ? 8 * s.showers * .4 : d === 7 ? 7 : 0; };
function boiler(s, w, smart, prev) {
  const el = [], tank = [prev ? prev.tank[0] : 51];
  const ok = h => !isOut(s, h);
  for (let h = 0; h < H; h++) {
    let t = tank[h], e = 0;
    if (prev && h < NOW) { el.push(prev.el[h]); tank.push(prev.tank[h + 1]); continue; }
    let need = 0; for (let k = h; k < Math.min(H, h + 9); k++) need += showerK(s, k);
    const goal = smart ? Math.min(62, 42 + need) : 55, near = w.price.slice(h, h + 7);
    const cheap = near.every(p => w.price[h] <= p + .012);
    if (ok(h) && (smart ? (t < goal - 2 && cheap) || t < 42 : t < 49)) e = Math.min(2.2, (goal - t) * .29 / 2.6);
    el.push(e); tank.push(Math.max(16, t + e * 2.6 / .29 - .35 - showerK(s, h)));
  }
  return { el, tank };
}
function evPlan(s, w, smart, prev) {
  const e = new Array(H).fill(0), from = NOW + 2, to = NOW + 15;        // thuis 18:00, klaar 07:00
  if (prev) for (let h = 0; h < NOW; h++) e[h] = prev[h];
  const hrs = []; for (let h = from; h < to; h++) if (!isOut(s, h)) hrs.push(h);
  if (smart) hrs.sort((a, b) => w.price[a] - w.price[b]);
  let need = s.ev; for (const h of hrs) { const k = Math.min(EVMAX, need); e[h] = k; need -= k; if (need <= 0) break; }
  return e;
}
function battery(net, w, s, prev, smart) {
  const n = BAT.cap * 2 + 1, soc = [9], p = new Array(H).fill(0), h0 = prev ? NOW : 0;
  if (prev) for (let h = 0; h < NOW; h++) { p[h] = prev.p[h]; soc.push(prev.soc[h + 1]); }
  if (!smart || !s.battery) {                                           // alleen eigen zon opslaan
    for (let h = h0; h < H; h++) {
      const b = Math.max(-Math.min(BAT.p, soc[h] - 1), Math.min(BAT.p, BAT.cap - soc[h], -net[h])); p[h] = b; soc.push(soc[h] + b);
    }
    return { p, soc };
  }
  const val = new Float64Array(n), act = [];
  for (let k = 0; k < n; k++) val[k] = -k / 2 * .2;
  for (let h = H - 1; h >= h0; h--) {
    const nv = new Float64Array(n), a = new Int8Array(n);
    for (let k = 0; k < n; k++) {
      let best = 1e9, ba = 0;
      for (let d = -BAT.p * 2; d <= BAT.p * 2; d++) {
        const k2 = k + d; if (k2 < 2 && d < 0 || k2 < 0 || k2 >= n) continue;
        const dc = d / 2, gr = net[h] + (dc > 0 ? dc / BAT.eta : dc * BAT.eta);
        const c = (isOut(s, h) ? (gr > 0 ? 6 * gr : 0) : gr > 0 ? gr * w.price[h] : gr * w.price[h] * SELL) + Math.abs(dc) * .012 + val[k2];
        if (c < best) { best = c; ba = d; }
      }
      nv[k] = best; a[k] = ba;
    }
    val.set(nv); act[h] = a;
  }
  for (let h = h0; h < H; h++) { const d = act[h][Math.round(soc[h] * 2)] / 2; p[h] = d; soc.push(soc[h] + d); }
  return { p, soc };
}

function assemble(s, w, heat, smart, prev) {
  const boil = boiler(s, w, smart, prev && { el: prev.boil, tank: prev.tank }), ev = evPlan(s, w, smart, prev && prev.ev);
  const hp = [], pv = [], rest = [], net = [], heatTot = [], cp = [];
  for (let h = 0; h < H; h++) {
    const d = hod(h), q = heat.U.reduce((a, u) => a + u[h], 0), c = cop(w.To[h]);
    cp.push(c); heatTot.push(q); hp.push(q / c); pv.push(PVKWP * w.sun[h] * .55);
    rest.push((d >= 17 && d < 23 ? .75 : d >= 7 && d < 9 ? .55 : d < 6 ? .18 : .32) + (s.guests && h >= NOW + 2 && h < NOW + 8 ? .5 : 0));
    net.push(hp[h] + boil.el[h] + ev[h] + rest[h] - pv[h]);
  }
  const bat = battery(net, w, s, prev && { p: prev.bat, soc: prev.soc }, smart);
  const grid = net.map((n, h) => { const b = bat.p[h], g = n + (b > 0 ? b / BAT.eta : b * BAT.eta); return isOut(s, h) ? 0 : g; });
  const cost = grid.map((g, h) => g > 0 ? g * w.price[h] : g * w.price[h] * SELL), cum = [0]; cost.forEach(c => cum.push(cum[cum.length - 1] + c));
  let under = 0; for (let i = 0; i < NR; i++) if (ROOMS[i].ctrl) for (let h = NOW; h < H; h++) under += Math.max(0, heat.P[i][h] - .5 - heat.T[i][h]);
  return { ...heat, hp, pv, rest, boil: boil.el, tank: boil.tank, ev, bat: bat.p, soc: bat.soc, grid, cost, cum, heat: heatTot, cop: cp, under, kwh: grid.reduce((a, g, h) => a + (h >= NOW ? Math.max(0, g) : 0), 0) };
}

let past = null;
export function solve(s, its) {
  if (!past) { const d = defaults(), w = weather(d), a = assemble(d, w, planHeat(d, w, null, 260), true, null), b = assemble(d, w, thermostat(d, w), false, null); past = { a, b }; }
  const w = weather(s);
  const mpc = assemble(s, w, planHeat(s, w, past.a.U, its), true, past.a), base = assemble(s, w, thermostat(s, w), false, past.b);
  // eerlijk vergelijken: wat er aan het eind nog in de accu zit telt mee, voor 20 cent per kWh
  const net = m => m.cum[H] - m.cum[NOW] - .2 * (m.soc[H] - m.soc[NOW]);
  return { w, mpc, base, cost: net(mpc), costBase: net(base), saved: net(base) - net(mpc) };
}
// 48 mogelijke plannen: acht prijsgewichten bij zes temperatuurwensen
export function* alternatives(s) {
  for (let o = 0; o < 6; o++) for (let p = 0; p < 8; p++) {
    const t = { ...s, price: [.2, .5, .8, 1, 1.5, 2.2, 3.2, 5][p], offset: [-1.5, -1, -.5, 0, .5, 1][o] };
    const w = weather(t), m = assemble(t, w, planHeat(t, w, past.a.U, 45), true, past.a);
    let und = 0; for (let i = 0; i < NR; i++) if (ROOMS[i].ctrl) for (let h = NOW; h < H; h++) und += Math.max(0, s.pref[i] - m.T[i][h]);
    yield { price: t.price, offset: t.offset, cost: m.cum[H] - m.cum[NOW] - .2 * (m.soc[H] - m.soc[NOW]), under: und / 6 / 36, heat: m.heat.slice(NOW).reduce((a, b) => a + b, 0) };
  }
}
// week vooruit: midden en spreiding, per uur
export function week(s) {
  const out = [], n = k => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  for (let h = 0; h < 168; h++) {
    const d = (16 + h) % 24, day = (16 + h) / 24, trend = [3, 2.2, .4, -3.5, -5.2, -1, 2.4, 4][Math.floor(day)] * (1 - day % 1) + [3, 2.2, .4, -3.5, -5.2, -1, 2.4, 4, 4][Math.ceil(day)] * (day % 1);
    const to = trend + 2.8 * Math.cos((d - 14.5) / 24 * 6.283) - (s.cold ? 5 * Math.min(1, h / 10) : 0), sg = .4 + .023 * h;
    const wind = [1, .95, 1.1, 1.3, 1.35, 1.05, .8, .85][Math.floor(day)], price = PRICE[d] * wind * (1 + .08 * (n(h) - .5));
    const sun = d > 8.4 && d < 16.6 ? Math.sin(Math.PI * (d - 8.4) / 8.2) * [.6, .5, .9, 1, .95, .4, .3, .6][Math.floor(day)] : 0;
    out.push({ h, d, day: Math.floor(day), to, lo: to - 1.3 * sg, hi: to + 1.3 * sg, price, sun, ti: 20.3 + .35 * Math.sin(h / 24 * 6.283) - .1 * Math.max(0, -to - 4), ts: .12 + .004 * h });
  }
  return out;
}

// tien dagen voorspeld en gemeten; de fout krimpt terwijl het model leert
export function learning() {
  const n = k => { const x = Math.sin(k * 78.233 + 1.3) * 43758.5453; return x - Math.floor(x) - .5; }, out = [];
  let slow = 0;
  for (let h = 0; h < 240; h++) {
    slow = .93 * slow + .3 * n(h); const amp = 1.15 * Math.exp(-h / 75) + .16;
    const m = 20.6 + .55 * Math.sin((h - 9) / 24 * 6.283) + .25 * Math.sin(h / 61);
    out.push({ h, m, p: m + amp * slow * 1.5, err: Math.abs(amp * slow * 1.5) });
  }
  return out;
}
