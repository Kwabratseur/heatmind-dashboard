// Elk beeld is een functie die voor alle korrels een doel schrijft. De korrels houden hun betekenis:
//   R(r,h,k): kamer r, uur h      C(c,h,k): apparaat of prijs c, uur h
//   D: bouwwerk, grond of tafelblad      F: stromen      W: sneeuw en zon
import { ROOMS, NR, EDGES, CARRIERS, H, NOW, hod } from './sim.js';
import { lin, hash } from './zwerm.js';

const HX = ['#eef0ea', '#f2b632', '#00a888', '#9887ef', '#e76624', '#e24d8b', '#338ced', '#f3dcae'];   // vaste kleur per apparaat
export const CHEX = HX, CC = HX.map(lin);
const box = ([a, b, c, d, e, f]) => [a, b].flatMap(x => [c, d].flatMap(y => [e, f].map(z => [x, y, z]))), circle = (R, y) => Array.from({ length: 16 }, (_, k) => [Math.sin(k / 16 * 6.283) * R, y, Math.cos(k / 16 * 6.283) * R]);
const CREAM = lin('#f6ecdc'), PLASTER = lin('#e9dcc8'), INK = lin('#12302f'), PLATE = lin('#2d5a5c'), PLATE2 = lin('#26504f'), WHITE = lin('#ffffff'), WARM = lin('#ffc874'),
  GRASS = lin('#86a37c'), GRASS2 = lin('#7b9973'), SNOW = lin('#eef4f6'), ROOF = lin('#5c6f74'), WOOD = lin('#a9784f'), DARK = lin('#2a3438'), PATH = lin('#c9bda9'), LEAF = lin('#4f7a5b'), DIM = lin('#5f8583');
const STOPS = [[13, '#2f7fd0'], [16, '#74b1e2'], [18.6, '#f2e8d8'], [20.6, '#f4a274'], [22.5, '#e2502d']], TL = [];
export const tempHex = T => { let k = 1; while (k < STOPS.length - 1 && T > STOPS[k][0]) k++; const [a, ca] = STOPS[k - 1], [b, cb] = STOPS[k], f = Math.max(0, Math.min(1, (T - a) / (b - a))); const p = s => [1, 3, 5].map(j => parseInt(s.slice(j, j + 2), 16)), x = p(ca), y = p(cb); return '#' + x.map((v, j) => Math.round(v + (y[j] - v) * f).toString(16).padStart(2, '0')).join(''); };
for (let k = 0; k <= 100; k++) TL.push(lin(tempHex(12 + k * .12)));
const tc = T => TL[Math.max(0, Math.min(100, Math.round((T - 12) / .12)))];
const OL = []; for (let k = 0; k <= 60; k++) OL.push(lin(tempHex(13 + k / 60 * 9.5))); const oc = T => OL[Math.max(0, Math.min(60, Math.round((T + 12) / 24 * 60)))];   // buitenlucht: -12 tot 12
const PS = [['#f6e6bd', '#f0b45f', .5], ['#f0b45f', '#dc5a34', .5]], PL = [];
export const priceHex = p => { const f = Math.max(0, Math.min(.999, (p - .13) / .34)), [a, b] = f < .5 ? PS[0] : PS[1], g = f * 2 % 1; return '#' + [1, 3, 5].map(j => Math.round(parseInt(a.slice(j, j + 2), 16) * (1 - g) + parseInt(b.slice(j, j + 2), 16) * g).toString(16).padStart(2, '0')).join(''); };
for (let k = 0; k <= 60; k++) PL.push(lin(priceHex(.13 + k / 60 * .34))); const pc = p => PL[Math.max(0, Math.min(60, Math.round((p - .13) / .34 * 60)))];

export const at = (a, t) => { const i = Math.max(0, Math.min(a.length - 1, Math.floor(t))), j = Math.min(a.length - 1, i + 1), f = t - i; return a[i] + (a[j] - a[i]) * Math.max(0, Math.min(1, f)); };
export const nl = (x, d = 1) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
export const eur = x => (x < -.004 ? '−' : '') + '€' + nl(Math.abs(x), 2);
export const watt = k => Math.abs(k) >= 1 ? nl(k, 1) + '\u00a0kW' : Math.round(k * 1000) + '\u00a0W';
export const clock = h => String(hod(Math.floor(h))).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0');

export let KR, KC, ND, NF, NW, BC, BD, BF, BW, N;
export function setup(small) {
  KR = small ? 12 : 22; KC = small ? 8 : 16; ND = small ? 2700 : 5300; NF = small ? 1100 : 2600; NW = small ? 260 : 520;
  BC = NR * H * KR; BD = BC + 8 * H * KC; BF = BD + ND; BW = BF + NF; N = BW + NW;
  buildHouse(); buildThings(); return N;
}
const iR = (r, h, k) => (r * H + h) * KR + k, iC = (c, h, k) => BC + (c * H + h) * KC + k;
export function meaning(i) {
  if (i < BC) { const q = (i / KR) | 0; return { g: 'R', a: (q / H) | 0, h: q % H, k: i % KR, lo: q * KR, hi: (q + 1) * KR }; }
  if (i < BD) { const m = i - BC, q = (m / KC) | 0; return { g: 'C', a: (q / H) | 0, h: q % H, k: m % KC, lo: BC + q * KC, hi: BC + (q + 1) * KC }; }
  return i < BF ? { g: 'D', a: i - BD } : { g: i < BW ? 'F' : 'W', a: i - BF };
}
// in het huis is een apparaat één ding van nu, en hoort een meubelstuk bij zijn kamer
export function thing(q, now) {
  if (q.g === 'C' && q.a === 6 && FUR[q.h * KC + q.k]) return { g: 'R', a: FUR[q.h * KC + q.k].t, h: now, k: KR };
  if (q.g === 'C' && q.a < 7) return { ...q, h: now, lo: BC + q.a * H * KC, hi: BC + (q.a + 1) * H * KC };
  return q.g === 'R' && q.k >= Math.round(KR * .5) ? { ...q, h: now } : q;
}
const series = (m, w, c) => [m.grid, m.pv, m.soc, m.ev, m.hp, m.boil, m.rest, w.price][c];
export const carrierText = (m, w, c, h) => {
  const v = series(m, w, c)[Math.min(H - 1, h)];
  return c === 7 ? eur(v) + ' per kWh' : c === 2 ? `${nl(m.soc[h], 1)} kWh in de accu, ${m.bat[h] > .01 ? 'laadt ' + watt(m.bat[h]) : m.bat[h] < -.01 ? 'levert ' + watt(-m.bat[h]) : 'rust'}`
    : c === 0 ? (v >= 0 ? 'koopt ' : 'levert terug ') + watt(Math.abs(v)) : c === 5 ? `${watt(v)}, water ${nl(m.tank[h], 0)} °C` : watt(v);
};

// ---------- bouwwerk
let brick = [], ground = [], trees = [];
const WIN = { f: [[-3.7, -.6, .5, 2.2], [2.1, 3.1, 0, 2.2], [-3.4, -1.1, 3.4, 4.6], [1, 3.5, 3.4, 4.6]], b: [[1.8, 3.6, 1, 2.1], [-3.4, -1.4, 3.5, 4.6]], r: [[-2.7, -1, 1, 2.1], [.8, 2.5, 3.4, 4.6]], l: [[-1.7, 1.7, .5, 2.2], [-2.7, -1, 3.4, 4.6], [1.2, 2.7, 3.4, 4.6]] };
function buildHouse() {
  brick = []; ground = []; trees = [];
  const s = Math.sqrt(5300 / ND), bw = .37 * s, bh = .28 * s, rows = Math.round(5.35 / bh), hh = 5.35 / rows;
  for (const f of 'fbrl') {
    const L = f === 'f' || f === 'b' ? 4.5 : 3.5, n = Math.round(2 * L / bw), w = 2 * L / n;
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const u = -L + (k + .5) * w, y = (j + .5) * hh; brick.push({ f, u, y, w, h: hh, k, win: WIN[f].some(q => u > q[0] && u < q[1] && y > q[2] && y < q[3]) }); }
    if (f === 'r' || f === 'l') { const gr = Math.round(2.5 / hh); for (let j = 0; j < gr; j++) { const L2 = 3.5 * (1 - (j + .5) / gr), m = Math.max(1, Math.round(2 * L2 / bw)); for (let k = 0; k < m; k++) brick.push({ f: 'g' + f, k, u: -L2 + (k + .5) * 2 * L2 / m, y: 5.35 + (j + .5) * 2.5 / gr, w: 2 * L2 / m, h: 2.5 / gr, win: Math.abs(-L2 + (k + .5) * 2 * L2 / m) < .5 && j > 1 && j < gr * .5 }); } }
  }
  const rn = Math.round(9.7 / (.38 * s)), rm = Math.round(3.9 / (.36 * s));
  for (const f of ['rf', 'rb']) for (let j = 0; j < rm; j++) for (let k = 0; k < rn; k++) brick.push({ f, k, u: -4.85 + (k + .5) * 9.7 / rn, v: (j + .5) / rm, w: 9.7 / rn, h: 3.9 / rm });
  for (const [x, z, q] of [[-8.6, 5.4, 1], [-6.8, 7.6, .7], [8.8, 7.8, .8]]) { const n = Math.round(80 / s / s); for (let k = 0; k < n; k++) { const t = k / n, a = k * 2.4, rr = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 1.05 * q * Math.sqrt(hash(k + x)); trees.push(k < n * .1 ? { x, y: (.1 + k / n * 9) * q, z, s: .22, c: 1 } : { x: x + Math.cos(a) * rr, y: (1 + t * 2.5) * q, z: z + Math.sin(a) * rr, s: .42 * q * s }); } }
  let left = ND - brick.length - trees.length, g = Math.sqrt(Math.PI * 14 * 14 / left);
  for (let guard = 0; guard < 40; guard++) { ground = []; for (let x = -14; x <= 14; x += g) for (let z = -14; z <= 14; z += g) if (x * x + z * z < 196) ground.push({ x, z, s: g }); if (ground.length <= left) break; g *= 1.01; }
}
// blokken vullen met korrels: zoekt de celmaat waarbij precies genoeg korrels nodig zijn
function vox(boxes, n) {
  for (let s = .9; s > .02; s *= .97) {
    const c = boxes.map(b => [Math.max(1, Math.round(b[3] / s)), Math.max(1, Math.round(b[4] / s)), Math.max(1, Math.round(b[5] / s))]);
    if (c.reduce((a, q) => a + q[0] * q[1] * q[2], 0) > n * .97 || s < .025) {
      const o = []; boxes.forEach((b, m) => { const [nx, ny, nz] = c[m]; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) o.push({ x: b[0] - b[3] / 2 + (x + .5) * b[3] / nx, y: b[1] - b[4] / 2 + (y + .5) * b[4] / ny, z: b[2] - b[5] / 2 + (z + .5) * b[5] / nz, a: b[3] / nx, b: b[4] / ny, c: b[5] / nz, t: b[6] }); });
      return o.slice(0, n);
    }
  }
}
let CAR, PYL, HPU, FUR;
function buildThings() {
  const n = H * KC, wh = (x, z) => [x, .3, z, .62, .6, .22, 'w'];
  CAR = vox([[0, .62, 0, 4.1, .55, 1.75, 'b'], [-.2, 1.13, 0, 2.2, .5, 1.5, 'g'], wh(-1.3, .8), wh(1.3, .8), wh(-1.3, -.8), wh(1.3, -.8)], n);
  PYL = vox([[-.55, 2, -.55, .16, 4, .16], [.55, 2, -.55, .16, 4, .16], [-.55, 2, .55, .16, 4, .16], [.55, 2, .55, .16, 4, .16], [0, 5.4, 0, .5, 3, .5], [0, 4.7, 0, 4, .16, .2], [0, 6, 0, 3, .16, .2], [0, 3.4, 0, 1.3, .14, 1.3], [0, 1.6, 0, 1.4, .14, 1.4]], n);
  HPU = vox([[0, .1, 0, 1.7, .2, .7], [0, .85, -.12, 1.7, 1.3, .45]], Math.round(n * .7));
  FUR = vox([[-3.4, .35, 2.2, 1.1, .55, 2.1, 0], [-3.85, .7, 2.2, .3, .5, 2.1, 0], [-1.7, .35, 2.1, 1.1, .12, .8, 0], [-2.4, .6, -1.5, 2.1, .12, 1, 0], [3.6, .5, -2.2, 1.2, .9, .6, 1], [3.1, .5, -.4, 1.9, .9, .55, 1], [-3.3, .4, -1.9, 1.8, .45, 1.7, 3], [-2.2, .7, 2.5, 1.7, .1, .8, 4], [3.3, .35, -2.5, 1.7, .55, .8, 5], [3.4, .35, 2.3, 1.7, .45, 1, 6], [1.2, .5, 2.7, .7, 1, .6, 6]], n);
}
export const rc = (r, e) => { const q = ROOMS[r], x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; return [x * (1 + e * .85), .1 + q.fl * (2.7 + e * 2.4), z * (1 + e * .95)]; };
const HUB = [5.4, .5, .3], DEV = { 0: [-9.6, 4.6, -7.4], 1: [0, 7.2, 2], 2: [6.7, 1, -1], 3: [7.6, .8, 5.6], 4: [8.7, .9, -3.4], 5: [6.6, 1, 1.4], 6: [3, 1, -1.6] };

// ---------- kamers als vloer (temperatuur nu) en achterwand (48 uur temperatuur)
function rooms(Z, g, m, o = {}) {
  const { S = 1, ox = 0, oy = 0, oz = 0, e = 0, cut = 99, half = -1, wall = 1 } = o, n = half < 0 ? KR : KR >> 1, nw = Math.round(n * .5), nf = n - nw, hh = Math.min(H - 1, g.t | 0);
  for (let r = 0; r < NR; r++) {
    const q = ROOMS[r], [cx, cy, cz] = rc(r, e), w = q.x1 - q.x0 - .2, d = q.z1 - q.z0 - .2, T = at(m.T[r], g.t), u = q.q ? m.U[r][hh] / q.q : 0;
    const nx = Math.round(Math.sqrt(nf * H * w / d)), nz = Math.floor(nf * H / nx), wz = q.fl === 2 ? 0 : -d / 2, wh = (q.fl === 2 ? 1.7 : 1.45) * wall, z0 = (q.z0 + q.z1) / 2;
    const lit = g.sel && g.sel.g === 'R' && g.sel.a === r ? .1 : 0;
    for (let h = 0; h < H; h++) {
      const th = m.T[r][h], wish = m.P[r][h], now = h === hh;
      for (let j = 0; j < n; j++) {
        const i = iR(r, h, half < 0 ? j : j * 2 + half);
        if (j < nw) {
          const lev = 12 + (j + .5) * 12 / nw, on = th >= lev - 6 / nw, ws = Math.abs(lev - wish) <= 6 / nw && q.ctrl;
          const x = cx - w / 2 + (h + .5) / H * w, y = cy + .12 + (j + .5) / nw * wh, z = cz + wz + (now ? .14 : .05), k = on ? .9 : ws ? .5 : .22;
          if (z0 + wz > cut) Z.hide(i, x * S + ox, y * S + oy, z * S + oz);
          else Z.set(i, x * S + ox, y * S + oy, z * S + oz, w / H * k * S, wh / nw * (on ? .9 : k) * S, (now ? .26 : on ? .1 : .05) * S, on ? tc(th) : ws ? WHITE : DIM, on ? (now ? .5 : lit) : ws ? .25 : 0, h < NOW && on ? .62 : 1);
        } else {
          const f = (j - nw) * H + h, ix = f % nx, iz = (f / nx) | 0, x = cx - w / 2 + (ix + .5) * w / nx, z = cz - d / 2 + (iz + .5) * d / nz, pipe = iz % 3 === 1 && u > .03;
          if (iz >= nz || z0 - d / 2 + (iz + .5) * d / nz > cut) Z.hide(i, x * S + ox, cy * S + oy, z * S + oz);
          else Z.set(i, x * S + ox, (cy + .03) * S + oy, z * S + oz, w / nx * .95 * S, .14 * S, d / nz * .95 * S, tc(T + (pipe ? 1.6 * u : 0)), pipe ? .5 * u : lit, .93 + .07 * hash(f));
        }
      }
    }
  }
}
function shell(Z, g, o = {}) {
  const { S = 1, ox = 0, oy = 0, oz = 0, e = 0, cut = 99, half = -1 } = o, a = Math.min(1, e * 3.2) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), sink = Math.min(1, e * 3) * 5.7, lift = e * 8.5, night = g.night, big = half < 0 ? 1 : 1.95;
  brick.forEach((b, n) => {
    const i = BD + n; if (half >= 0 && b.k % 2 !== half) return;      // twee huizen: elk krijgt om en om een steen, dubbel zo breed
    const u = half < 0 ? b.u : b.u + (half ? -.5 : .5) * b.w; let x = u, y = b.y, z = 0, sx = b.w * .95 * big, sy = b.h * .94, sz = .16, col = PLASTER, gl = 0, dim = .9 + .12 * hash(n), zz = 0, hid = false;
    if (b.win) { col = night > .3 ? WARM : lin0; gl = night * .9; dim = 1; }
    switch (b.f) {
      case 'f': zz = 3.55; z = 3.6 + b.y * sa; y = .05 + b.y * ca; { const t = sy; sy = t * ca + .16 * sa; sz = .16 * ca + t * sa; } break;
      case 'b': zz = -3.55; z = -3.62 * (1 + e * .95) - e * .5; x = u * (1 + e * .1); break;
      case 'r': case 'l': x = (b.f === 'r' ? 4.6 : -4.6); zz = z = u; sz = sx; sx = .16; y = b.y - sink; hid = y < -.1; break;
      case 'gr': case 'gl': x = (b.f === 'gr' ? 4.6 : -4.6) * (1 + e * .5); zz = z = u; sz = sx; sx = .16; y = b.y + lift; col = b.win ? col : WOOD; break;
      default: zz = z = (b.f === 'rf' ? 1 : -1) * (3.95 - b.v * 3.95); y = 5.35 + b.v * 2.62 + lift; sy = .2; sz = b.h * .98; col = ROOF;
    }
    if (hid || zz > cut) Z.hide(i, x * S + ox, Math.max(0, y) * S + oy, (z + (zz > cut ? 2 : 0)) * S + oz);
    else Z.set(i, x * S + ox, y * S + oy, z * S + oz, sx * S, sy * S, sz * S, col, gl, dim);
  });
}
const lin0 = lin('#a9c8cf');
function garden(Z, g, S = 1) {
  const cold = at(g.w.To, g.t) < 0, G = BD + brick.length;
  ground.forEach((q, n) => { const k = hash(n * 3.1), road = Math.abs(q.x) < 4.5 && Math.abs(q.z) < 3.5 || Math.abs(q.x - 7.6) < 1.7 && q.z > 3.4 || Math.abs(q.x - 2.6) < .7 && q.z > 3.4;
    Z.set(G + n, q.x * S, -.12 + (road ? 0 : k * .04), q.z * S, q.s * .97 * S, .22, q.s * .97 * S, road ? PATH : cold ? SNOW : k > .5 ? GRASS : GRASS2, 0, .85 + k * .2); });
  trees.forEach((q, n) => Z.set(G + ground.length + n, q.x * S, q.y, q.z * S, q.s, q.s, q.s, q.c ? WOOD : cold && n % 3 === 0 ? SNOW : LEAF, 0, .8 + .35 * hash(n), n));
  for (let n = G + ground.length + trees.length; n < BF; n++) Z.hide(n, 0, -1, 0);
}
// tafelblad van dezelfde korrels die net nog muur en gras waren; banen per zes uur
function plate(Z, x0, x1, z0, z1, y, tone, vertical) {
  const w = x1 - x0, d = z1 - z0, nx = Math.max(1, Math.floor(Math.sqrt(ND * w / d))), nz = Math.floor(ND / nx);
  for (let n = 0; n < ND; n++) { const ix = n % nx, iz = (n / nx) | 0, u = (ix + .5) / nx, v = (iz + .5) / nz, i = BD + n; if (iz >= nz) { Z.hide(i, 0, y, 0); continue; }
    const t = tone ? tone(u, v) : 0; if (vertical) Z.set(i, x0 + u * w, z0 + v * d, y, w / nx * .98, d / nz * .98, .12, t ? PLATE : PLATE2, 0, 1); else Z.set(i, x0 + u * w, y, z0 + v * d, w / nx * .98, .14, d / nz * .98, t ? PLATE : PLATE2, 0, 1); }
}
const bands = u => Math.floor((u * H + 4) / 6) % 2;
const ring = (Z, R, y, th, colf) => { for (let n = 0; n < ND; n++) { const k = n % 3, m = (n / 3) | 0, a = m / (ND / 3) * 6.28318; Z.set(BD + n, Math.sin(a) * (R + k * .16), y + (k - 1) * .05, Math.cos(a) * (R + k * .16), .16, th, R * 6.28 / (ND / 3) * 1.05, colf(m / (ND / 3)), 0, 1, a + Math.PI / 2); } };

function devices(Z, g, m) {
  const n = H * KC, t = g.t, hh = Math.min(H - 1, t | 0), away = t < NOW + 2 || t > NOW + 15.5, evc = Math.min(1, .35 + m.ev.slice(0, hh + 1).reduce((a, b) => a + b, 0) / 30);
  const put = (c, list, p, f) => { for (let k = 0; k < n; k++) { const i = BC + c * n + k, b = list[k]; if (!b) Z.hide(i, p[0], p[1], p[2]); else f(i, b, k); } };
  put(3, CAR, DEV[3], (i, b) => { const fill = (b.x + 2.05) / 4.1 < evc; if (away) Z.hide(i, 7.6, .3, 13); else Z.set(i, 7.6 + b.z, b.y - .02, 5.9 + b.x, b.c * .96, b.b * .96, b.a * .96, b.t === 'w' ? DARK : b.t === 'g' ? lin0 : CC[3], b.t === 'b' && fill ? (m.ev[hh] > .1 ? .55 : .15) : 0, b.t === 'b' && !fill ? .45 : 1); });
  put(0, PYL, [-9.6, 0, -7.4], (i, b) => Z.set(i, -9.6 + b.x, b.y, -7.4 + b.z, b.a, b.b, b.c, CC[0], Math.min(.6, Math.abs(m.grid[hh]) * .06), .9));
  put(6, FUR, [3, 0, 0], (i, b, k) => { const c = rc(b.t, g.e), o = rc(b.t, 0); if (b.z > g.cutz) Z.hide(i, c[0], c[1], c[2]); else Z.set(i, b.x + c[0] - o[0], b.y + c[1] - .06, b.z + c[2] - o[2], b.a * .97, b.b * .97, b.c * .97, b.t === 1 ? CC[6] : FURN[b.t], b.t === 1 ? .1 + Math.min(.6, m.rest[hh] * .5) : 0, .85 + .15 * hash(k)); });
  for (let k = 0; k < n; k++) {
    let i = BC + 2 * n + k; { const per = n / 16, l = (k / per) | 0, q = k % per, nx = per === 48 ? 8 : 6, ix = q % nx, iz = (q / nx) | 0, soc = at(m.soc, t), on = l + .5 < soc; Z.set(i, 6.1 + (ix + .5) * 1.4 / nx, .14 + l * .15, -1.6 + (iz + .5) * 1.1 / (per / nx), 1.4 / nx * .93, .12, 1.1 / (per / nx) * .93, CC[2], on ? .22 + Math.min(.5, Math.abs(m.bat[hh]) * .1) : 0, on ? 1 : .28); }
    i = BC + 5 * n + k; { const l = (k / 32) | 0, L = n / 32, a = (k % 32) / 32 * 6.283, T = at(m.tank, t) - 9 + 14 * (l / L); Z.set(i, 6.7 + Math.cos(a) * .48, .15 + l * 2 / L, 1.4 + Math.sin(a) * .48, .11, 2 / L * .93, .1, tc(13 + (T - 25) / 40 * 9.5), m.boil[hh] > .1 && l < L * .4 ? .5 : 0, 1, -a); }
    i = BC + 4 * n + k; { const b = HPU[k]; if (b) Z.set(i, 8.7 + b.x, b.y, -3.4 + b.z, b.a * .97, b.b * .97, b.c * .97, PLASTER, 0, .95); }
    i = BC + n + k; { const nx = 32, ny = n / nx, ix = k % nx, iy = (k / nx) | 0, v = .1 + (iy + .5) / ny * .8, lit = (ix % 8 + .5) / 8 < at(g.w.sun, t); if (g.cutz < 3.95 - v * 3.95) Z.hide(i, 0, 9, 6); else Z.set(i, -3.9 + (ix + .5 + Math.floor(ix / 8) * .5) * 7.8 / 33.5, 5.5 + v * 2.62 + g.e * 8.5, 3.95 - v * 3.95 + .06, .22, .13, 3.1 / ny * .96, lit ? CC[1] : lin1, lit ? .5 : 0); }
  }
}
// de korrels die niet in de kast zitten vormen het ventilatorblad; toerental volgt het vermogen
export function fan(Z, g, dt) {
  const n = H * KC, a = HPU.length, m = n - a, p = g.m.hp[Math.min(H - 1, g.t | 0)]; g.turn = (g.turn || 0) + (g.calm ? 0 : dt * (p > .02 ? 1.5 + p * 7 : 0));
  for (let k = a; k < n; k++) { const f = k - a, rim = f % 2, u = (f >> 1) / (m / 2), an = rim ? u * 6.283 : (f >> 1) % 4 * 1.5708 + g.turn, R = rim ? .52 : .08 + u * .4; Z.set(BC + 4 * n + k, 8.7 + Math.cos(an) * R, .87 + Math.sin(an) * R, -3.24, rim ? .06 : .11, rim ? .06 : .11, .06, rim ? DARK : CC[4], rim ? 0 : Math.min(.7, p * .45)); }
}
const lin1 = lin('#274a72'), FURN = [lin('#c98b72'), CREAM, WOOD, lin('#d9cfc0'), WOOD, lin('#e8eeee'), lin('#b7a3c9')];
export const ringAt = h => { const a = -2.6 + (h + .5) / H * 5.9; return [Math.sin(a) * 11.4, a, Math.cos(a) * 11.4]; };
function timeRing(Z, g, R = 11.4) {
  const hh = Math.min(H - 1, g.t | 0), L = KC / 2;
  for (let h = 0; h < H; h++) { const [x, a, z] = ringAt(h), p = g.w.price[h], ht = p * 4.6, now = h === hh; for (let k = 0; k < KC; k++) { const l = (k / 2) | 0, s = (k % 2 - .5) * .56; Z.set(iC(7, h, k), (x + Math.cos(a) * s) * R / 11.4, .02 + (l + .5) * ht / L, (z - Math.sin(a) * s) * R / 11.4, .54, ht / L * .96, now ? .75 : .42, pc(p), now ? .7 : 0, h < NOW ? .5 : 1, a); } }
}
function weatherGrains(Z, g, time, on) {
  const n1 = Math.round(NW * .3), el = (hod(g.t | 0) + g.t % 1 - 8.4) / 8.2, day = el > 0 && el < 1, a = day ? el : ((hod(g.t | 0) + g.t % 1 + 24 - 16.6) % 24) / 15.8, sx = -13 + 26 * a, sy = 3 + Math.sin(Math.PI * a) * 11, snow = on && at(g.w.To, g.t) < 0;
  for (let k = 0; k < n1; k++) { const i = BW + k, y = 1 - 2 * (k + .5) / n1, r = Math.sqrt(1 - y * y), f = k * 2.39996, R = day ? 1.1 : .75; if (on) Z.set(i, sx + Math.cos(f) * r * R, sy + y * R, -12 + Math.sin(f) * r * R, .3, .3, .3, day ? WARM : SNOW, day ? 1.6 : .7); else Z.hide(i, sx, sy, -12); }
  for (let k = n1; k < NW; k++) { const i = BW + k, q = (hash(k) + time * .09 * (.7 + .6 * hash(k + .2))) % 1, x = (hash(k + .7) - .5) * 27 + Math.sin(time * .5 + k) * .5, z = (hash(k + .4) - .5) * 27, o = i * 11; if (!snow || g.calm) { Z.hide(i, x, 12, z); continue; }
    const y = 13 - q * 13; if (y > Z.X[o + 1] + 6) { Z.set(i, x, y, z, 0, 0, 0, SNOW); Z.jump(i); } Z.set(i, x, y, z, .09, .09, .09, SNOW, .3, 1, time + k); }
}
// stromen: per pad een vaste groep korrels; het aantal zichtbare korrels en de snelheid volgen het vermogen
export function streams(Z, paths, time, calm) {
  const P = paths.length || 1, S = Math.floor(NF / P), settled = Z.age > 1.1;
  for (let n = 0; n < NF; n++) {
    const p = (n / S) | 0, i = BF + n, q = paths[p]; if (!q || p >= P) { Z.hide(i, (hash(n) - .5) * 24, hash(n + .3) * 9, (hash(n + .6) - .5) * 18); continue; }
    const j = n % S, u = (j * .61803 + (calm ? 0 : time * q.v)) % 1, a = q.a, b = q.b, s = (hash(n) - .5) * q.w, s2 = (hash(n + .5) - .5) * q.w;
    const y = a[1] + (b[1] - a[1]) * u + 4 * q.up * u * (1 - u) + s2, o = i * 11, x = a[0] + (b[0] - a[0]) * u + s, z = a[2] + (b[2] - a[2]) * u + s;
    if (j >= Math.min(S, q.n)) { Z.hide(i, x, y, z); continue; }
    const edge = Math.min(1, Math.min(u, 1 - u) * 9), sz = q.s * edge;
    if (settled && u < .1 && Math.hypot(Z.X[o] - x, Z.X[o + 1] - y, Z.X[o + 2] - z) > 1.2) { Z.set(i, x, y, z, 0, 0, 0, q.c); Z.jump(i); }
    Z.set(i, x, y, z, sz, sz, sz, q.c, q.g ?? .5, 1, time * 1.5 + n);
  }
}
const path = (a, b, n, c, o = {}) => ({ a, b, n: Math.round(n), c, up: .6, v: .22, w: .22, s: .13, ...o });
const swap = (a, b, x, n, c, o) => x >= 0 ? path(a, b, n, c, o) : path(b, a, n, c, o);
function heatPaths(g, m, pos, out, src, k = 1, o = {}) {
  const hh = Math.min(H - 1, g.t | 0), P = [];
  for (const e of EDGES) { const Ta = at(m.T[e.i], g.t), Tb = at(m.T[e.j], g.t), W = e.ua * (Ta - Tb), A = pos(e.i), B = pos(e.j); P.push(swap(A, B, W, 2 + Math.abs(W) / 1.6 * k, tc(Math.max(Ta, Tb) + .6), { s: .12, ...o })); }
  for (let r = 0; r < NR; r++) { const W = ROOMS[r].UA * (at(m.T[r], g.t) - at(g.w.To, g.t)) * (g.s.window === r && hh >= NOW && hh < NOW + 3 ? 5 : 1); P.push(path(pos(r), out(r), W / 11 * k, oc(at(g.w.To, g.t)), { s: .1, v: .16, ...o })); }
  for (let r = 0; r < NR; r++) if (ROOMS[r].ctrl) P.push(path(src, pos(r), m.U[r][hh] * 34 * k, CC[4], { up: .9, s: .14, v: .3, g: .8, ...o }));
  return P;
}
function elecPaths(g, m, at0, hub, k = 1, o = {}) {
  const hh = Math.min(H - 1, g.t | 0), v = [m.grid[hh], m.pv[hh], -m.bat[hh], -m.ev[hh], -m.hp[hh], -m.boil[hh], -m.rest[hh]];
  return v.map((x, c) => swap(at0(c), hub, x, Math.abs(x) < .02 ? 0 : (3 + Math.abs(x) * 15) * k, CC[c], { up: 1.1, v: .34, g: .9, s: .15, ...o }));
}
const roomLabel = (g, m, r, p, big) => ({ id: 'r' + r, p, a: ROOMS[r].name, b: nl(at(m.T[r], g.t)) + '°', pick: { g: 'R', a: r }, big });
const hourMarks = (x, y, z) => [0, 8, 12, 20, 32, 44].map(h => ({ id: 'h' + h, p: [x(h), y, z], a: h === 12 ? 'nu' : clock(h), soft: h !== 12 }));
const defTip = (g, q) => {
  if (q.g === 'R') { const m = g.m, r = ROOMS[q.a]; return [`${r.name}, ${clock(q.h)}`, `${nl(m.T[q.a][q.h])} °C` + (r.ctrl ? `, wens ${nl(m.P[q.a][q.h])} °C` : ', niet geregeld'), r.ctrl ? (m.U[q.a][q.h] > .02 ? `verwarmt met ${watt(m.U[q.a][q.h])}` : 'verwarming uit') : '']; }
  if (q.g === 'C') return [`${CARRIERS[q.a]}, ${clock(q.h)}`, carrierText(g.m, g.w, q.a, q.h), q.h < NOW ? 'gemeten' : 'gepland'];
};

// ---------- de beelden
export const VIEWS = [
  {
    id: 'plat', name: 'Plat', sky: ['#2b6165', '#17393c'], text: 'Het gewone dashboard: zestien grafieken naast elkaar. Alles wat hierna komt is met dezelfde korrels gebouwd.',
    grid: g => g.tall ? [2, 8] : [4, 4],
    cell(g, n) { const [c, r] = this.grid(g), w = 6, h = 3.1; return [(n % c - (c - 1) / 2) * (w + .5), ((r - 1) / 2 - ((n / c) | 0)) * (h + .75)]; },
    top: 226, cam(g) { const [c, r] = this.grid(g), w = c * 3.25, h = r * 1.925; return { yaw: 0, pitch: 0, pts: box([-w, w, -h + .3, h + .1, 0, 0]) }; },
    lay(g, Z) {
      const hh = g.t | 0, m = g.m;
      for (let n = 0; n < 16; n++) {
        const [cx, cy] = this.cell(g, n), room = n < 8, K = room ? KR : KC, sr = room ? null : series(m, g.w, n - 8), mx = room ? 0 : [16, 4, 16, 8, 3, 2.4, 1.6, .5][n - 8];
        for (let h = 0; h < H; h++) for (let k = 0; k < K; k++) {
          const x = cx - 2.8 + (h + .5) / H * 5.6, y = cy - 1.4 + (k + .5) / K * 2.8, now = h === hh; let on, col, ws = 0;
          if (room) { const T = m.T[n][h], l = 12 + (k + .5) * 12 / K; on = T >= l - 6 / K; ws = ROOMS[n].ctrl && Math.abs(l - m.P[n][h]) <= 6 / K; col = tc(T); } else { on = Math.abs(sr[h]) / mx * K >= k + .5; col = n === 15 ? pc(sr[h]) : CC[n - 8]; }
          const i = room ? iR(n, h, k) : iC(n - 8, h, k); Z.set(i, x, y, .12 + (now && on ? .1 : 0), 5.6 / H * (on ? .92 : .25), 2.8 / K * (on ? .94 : .25), on ? .22 : .05, on ? col : ws ? WHITE : DIM, on ? (now ? .45 : .05) : ws ? .3 : 0, on && h < NOW ? .6 : !room && on && sr[h] < 0 ? .55 : 1);
        }
        const per = Math.floor(ND / 16), nx = Math.round(Math.sqrt(per * 2)), nz = Math.floor(per / nx);
        for (let k = 0; k < per; k++) { const ix = k % nx, iz = (k / nx) | 0, i = BD + n * per + k; if (iz >= nz) Z.hide(i, cx, cy, 0); else Z.set(i, cx - 3 + (ix + .5) * 6 / nx, cy - 1.55 + (iz + .5) * 3.1 / nz, -.1, 6 / nx, 3.1 / nz, .16, PLATE2, 0, .8); }
      }
      for (let i = BD + Math.floor(ND / 16) * 16; i < BF; i++) Z.hide(i, 0, 0, 0);
    },
    labels(g) { return Array.from({ length: 16 }, (_, n) => { const [x, y] = this.cell(g, n), room = n < 8; return { id: 'p' + n, p: [x - 3, y + 1.75, .3], a: room ? ROOMS[n].name : CARRIERS[n - 8], b: g.tall ? '' : room ? nl(at(g.m.T[n], g.t)) + '°' : carrierText(g.m, g.w, n - 8, Math.min(47, g.t | 0)).split(', ')[0], left: 1, pick: { g: room ? 'R' : 'C', a: n % 8 } }; }); },
  },
  {
    id: 'huis', name: 'Huis', house: 1, text: 'Vloer: temperatuur nu. Achterwand: de grafiek van 48 uur. Ring: de stroomprijs per uur. Tik een kamer aan om hem uit te vouwen.',
    cam: g => ({ yaw: .52, pitch: .5, pts: [...circle(12, 0), ...box([-5, 5, 5, 8.2 + g.e * 8.5, -3, 3])] }),
    lay(g, Z) { rooms(Z, g, g.m, { e: g.e, cut: g.cutz }); shell(Z, g, { e: g.e, cut: g.cutz }); garden(Z, g); devices(Z, g, g.m); timeRing(Z, g); },
    glass: g => ROOMS.map((q, r) => { const c = rc(r, g.e), h = q.fl === 2 ? 1.9 : 2.5; return { p: [c[0], c[1] + h / 2, c[2]], s: [q.x1 - q.x0 - .06, h, q.z1 - q.z0 - .06], o: Math.min(1, g.e * 4) * (g.cut < .02 ? 1 : .25), c: tempHex(at(g.m.T[r], g.t)) }; }),
    paths(g) { const e = g.e, pos = r => { const c = rc(r, e); return [c[0], c[1] + 1, c[2]]; }, out = r => { const c = rc(r, e), s = c[0] < 0 ? -1 : 1; return [c[0] + s * (4.6 + e), c[1] + 2.1, c[2] - .5]; };
      return [...heatPaths(g, g.m, pos, out, [8.7, 1, -3.4], Math.min(1, .15 + e * 2.4)), ...elecPaths(g, g.m, c => c === 1 ? [2.6, 6.6 + e * 8.5, 2.4] : c === 6 ? pos(1) : DEV[c], HUB)]; },
    labels(g) { const m = g.m, h = Math.min(47, g.t | 0), L = ROOMS.map((q, r) => { const c = rc(r, g.e); return roomLabel(g, m, r, [c[0], c[1] + .25, c[2] + (q.z1 - q.z0) / 2 - .1]); }); if (g.e < .1 && g.cut < .02) L.length = 0;
      const d = (c, p, t) => L.push({ id: 'd' + c, p, a: CARRIERS[c], b: t, pick: { g: 'C', a: c }, soft: 1 });
      d(2, [6.8, 2.9, -1], nl(at(m.soc, g.t), 1) + ' kWh'); d(4, [8.7, 2, -3.4], watt(m.heat[h]) + ' warmte'); d(5, [6.7, 2.6, 1.4], nl(at(m.tank, g.t), 0) + '°'); d(0, [-9.6, 7.4, -7.4], (m.grid[h] < 0 ? 'levert ' : 'koopt ') + watt(Math.abs(m.grid[h]))); d(1, [0, 8.6 + g.e * 8.5, 0], watt(m.pv[h])); d(3, [7.6, 1.8, 6], g.t < NOW + 2 ? '18:00 thuis' : g.t > NOW + 15.5 ? 'onderweg' : watt(m.ev[h]));
      for (const q of [4, 20, 32, 44]) { const p = ringAt(q); L.push({ id: 'q' + q, p: [p[0] * 1.06, g.w.price[q] * 4.6 + .5, p[2] * 1.06], a: clock(q), soft: 1 }); } { const p = ringAt(h); L.push({ id: 'qn', p: [p[0], g.w.price[h] * 4.6 + .6, p[2]], a: 'Stroomprijs', b: eur(g.w.price[h]), pick: { g: 'C', a: 7 } }); }
      return L; },
  },
  {
    id: 'tijd', name: 'Tijd', sky: ['#2e6a6b', '#183c3e'], text: 'Het hele plan als stad: elke straat is een kamer of apparaat, elk blok een uur. Tik een straat aan om hem naar voren te halen.',
    row: a => a < 8 ? -10.4 + a * 1.28 : 1 + (a - 8) * 1.28,
    top: 96, cam: g => g.sel ? { yaw: 0, pitch: .2, pts: box([-14, 14, -.6, 7.4, 8, 10.6]) } : { yaw: -.42, pitch: .68, pts: box([-14.6, 14.6, 0, 1, -11, 10.4]) },
    lay(g, Z) {
      const m = g.m, hh = g.t | 0, sel = g.sel ? (g.sel.g === 'R' ? g.sel.a : 8 + g.sel.a) : -1;
      for (let a = 0; a < 16; a++) {
        const room = a < 8, K = room ? KR : KC, L = K / 2, on = sel < 0 || sel === a, big = sel === a, z = big ? 9.6 : this.row(a), sr = room ? m.T[a] : series(m, g.w, a - 8), sc = room ? .24 : [.2, .5, .14, .28, .75, .9, 1.4, 4.2][a - 8];
        for (let h = 0; h < H; h++) { const v = room ? Math.max(.2, sr[h] - 11) : Math.abs(sr[h]), ht = Math.max(.03, v * sc * (big ? (room ? 2.3 : 2.6) : on ? 1 : .06)), now = h === hh, heat = room && ROOMS[a].q ? m.U[a][h] / ROOMS[a].q : 0, wy = room && ROOMS[a].ctrl ? (m.P[a][h] - 11) * sc * 2.3 : -1;
          for (let k = 0; k < K; k++) { const l = (k / 2) | 0, i = room ? iR(a, h, k) : iC(a - 8, h, k), top = l === L - 1;
            if (big && wy > 0 && top) { Z.set(i, (h - 23.5) * .52, wy + .02, z + (k % 2 - .5) * .4 + .1, .5, .05, .34, WHITE, .35); continue; }
            const LL = big && wy > 0 ? L - 1 : L; Z.set(i, (h - 23.5) * .52, .05 + (l + .5) * ht / LL, z + (k % 2 - .5) * .44, big ? .52 : .47, ht / LL * .96, .42, room ? tc(sr[h]) : a === 15 ? pc(sr[h]) : CC[a - 8], (now ? .4 : 0) + (heat > .05 && l >= LL - 3 ? heat * .5 : 0), (h < NOW ? .62 : 1) * (!room && sr[h] < 0 ? .55 : 1) * (on ? 1 : .55)); } }
      }
      plate(Z, -13, 13, -11.3, sel < 0 ? 10.8 : 11.2, -.08, u => bands((u * 26 - .52) / 24.96));
    },
    sheet: g => ({ p: [(g.t - 23.5 - .5) * .52, 1.8, g.sel ? 9.6 : -.2], s: [.05, 3.6, g.sel ? 1.4 : 21.6], o: .14 }),
    labels(g) { if (g.sel) { const r = g.sel.g === 'R', sc = r ? .24 * 2.3 : 0; return [{ id: 'st', p: [-13, 7, 9.6], left: 1, big: 1, a: r ? ROOMS[g.sel.a].name : CARRIERS[g.sel.a], b: r ? nl(at(g.m.T[g.sel.a], g.t)) + '°' : carrierText(g.m, g.w, g.sel.a, g.t | 0) }, ...hourMarks(h => (h - 23.5) * .52, -.5, 10.3), ...(r ? [14, 16, 18, 20, 22].map(T => ({ id: 'y' + T, p: [-13.1, (T - 11) * sc, 9.6], a: T + '°', soft: 1 })) : [])]; }
      return [...Array.from({ length: 16 }, (_, a) => ({ id: 's' + a, p: [a % 2 ? -13.2 : 13.1, .2, this.row(a)], left: 1 - a % 2, right: a % 2, a: a < 8 ? ROOMS[a].name : CARRIERS[a - 8], pick: { g: a < 8 ? 'R' : 'C', a: a % 8 } })), ...hourMarks(h => (h - 23.5) * .52, .2, 11.4)]; },
  },
  {
    id: 'stroom', name: 'Stroom', sky: ['#28595f', '#143338'], text: 'Elk apparaat draagt zijn eigen klok: één ronde is een etmaal, de binnenste kroon is vandaag, de buitenste morgen. In het midden loopt alles door de meter.',
    pos: c => { const a = -2.3 + c * .9; return [Math.sin(a) * 9.2, 0, Math.cos(a) * 9.2]; },
    cam: g => g.sel && g.sel.g === 'C' && g.sel.a < 7 ? { yaw: -2.3 + g.sel.a * .9, pitch: .72, pts: box([-2.7, 2.7, 0, 2, -2.7, 2.7]).map(p => p.map((v, j) => v + VIEWS[3].pos(g.sel.a)[j])) } : { yaw: .25, pitch: .85, pts: circle(11.6, .4) },
    lay(g, Z) {
      rooms(Z, g, g.m, { S: .34, oy: .1 }); const m = g.m, hh = g.t | 0, L = KC / 2;
      for (let c = 0; c < 8; c++) { const [px, , pz] = c === 7 ? [0, 0, 0] : this.pos(c), sr = c === 2 ? m.bat : series(m, g.w, c), sc = c === 7 ? 3.4 : [.24, .8, .4, .3, 1, 1, 1.7][c];
        for (let h = 0; h < H; h++) { const d = (hod(h) + .5) / 24 * 6.28318, lap = h < 20 ? 0 : h < 44 ? 1 : 0, R = c === 7 ? (lap ? 4.9 : 4) : lap ? 2.3 : 1.55, v = Math.abs(sr[h]), ht = Math.max(.04, v * sc), now = h === hh, w = R * 6.283 / 24 * .9, gone = h >= 44;
          for (let k = 0; k < KC; k++) { const l = (k / 2) | 0, i = iC(c, h, k); if (gone) { Z.hide(i, px, 0, pz); continue; } const rr = R + (k % 2 - .5) * .3; Z.set(i, px + Math.sin(d) * rr, .05 + (l + .5) * ht / L, pz - Math.cos(d) * rr, w, ht / L * .96, .28, c === 7 ? pc(sr[h]) : CC[c], now ? .7 : .04, (h < NOW ? .55 : 1) * (sr[h] < 0 ? .6 : 1), -d); } } }
      const n1 = Math.floor(ND / 9); for (let q = 0; q < 9; q++) for (let k = 0; k < n1; k++) { const [px, , pz] = q < 7 ? this.pos(q) : [0, 0, 0], a = k * 2.39996, f = Math.sqrt((k + .5) / n1), R = q < 7 ? 2.75 * f : 5.5 * Math.sqrt((q - 7 + (k + .5) / n1) / 2); Z.set(BD + q * n1 + k, px + Math.sin(a) * R, -.08, pz + Math.cos(a) * R, q < 7 ? .22 : .3, .14, q < 7 ? .22 : .3, q < 7 ? PLATE : PLATE2, 0, .9, a); }
      for (let i = BD + n1 * 9; i < BF; i++) Z.hide(i, 0, 0, 0);
    },
    paths: g => elecPaths(g, g.m, c => { const p = VIEWS[3].pos(c); return [p[0], .7, p[2]]; }, [0, 1.2, 0], 5, { up: 1.4, w: .5, s: .17 }),
    labels(g) { const h = Math.min(47, g.t | 0); return [...Array.from({ length: 7 }, (_, c) => { const p = this.pos(c); return { id: 'e' + c, p: [p[0], 1.6, p[2]], a: CARRIERS[c], b: c === 2 ? carrierText(g.m, g.w, 2, h).split(', ')[1] : carrierText(g.m, g.w, c, h).split(', ')[0], pick: { g: 'C', a: c }, big: 1 }; }), { id: 'em', p: [0, 2.9, 0], a: 'Stroomprijs', b: eur(g.w.price[h]) }, { id: 'e0', p: [0, 0, -5.9], a: '00:00', soft: 1 }, { id: 'e6', p: [5.9, 0, 0], a: '06:00', soft: 1 }, { id: 'e12', p: [0, 0, 5.9], a: '12:00', soft: 1 }, { id: 'e18', p: [-5.9, 0, 0], a: '18:00', soft: 1 }]; },
  },
  {
    id: 'warmte', name: 'Warmte', sky: ['#31585f', '#1b3237'], text: 'Zo ziet het rekenmodel het huis: kamers als planeten, groter als ze meer warmte vasthouden. Elke planeet draagt zijn 48 uur rondom; de baan eromheen is de buitenlucht.',
    pos(r) { const c = rc(r, 0); return [c[0] * 2.5, c[1] * 1.75 + (r === 7 ? .3 : 1.2) + (r % 2) * .5, c[2] * 2.3]; }, rad: r => .62 * Math.cbrt(ROOMS[r].C),
    cam: () => ({ yaw: .35, pitch: .3, pts: [...circle(12.4, 1), ...box([-2, 2, 11.5, 12.6, -1, 1])] }),
    lay(g, Z) {
      const m = g.m, hh = g.t | 0, spin = g.t / H * 6.283;
      for (let r = 0; r < NR; r++) { const [x, y, z] = this.pos(r), R = this.rad(r); for (let h = 0; h < H; h++) { const lo = (h + .5) / H * 6.283 - spin + .35, u = ROOMS[r].q ? m.U[r][h] / ROOMS[r].q : 0, now = h === hh; for (let k = 0; k < KR; k++) { const la = Math.asin(-1 + 2 * (k + .5) / KR), q = R * (1 + u * .22 * Math.cos(la)), w = q * Math.cos(la) * 6.283 / H; Z.set(iR(r, h, k), x + Math.sin(lo) * Math.cos(la) * q, y + Math.sin(la) * q, z + Math.cos(lo) * Math.cos(la) * q, Math.max(.05, w), R * 2.9 / KR, .16, tc(m.T[r][h]), now ? .55 : u * .25, h < NOW ? .6 : 1, lo); } } }
      const n = H * KC, per = Math.floor(7 * n / EDGES.length), e0 = (i) => i < 4 * n ? BC + i : BC + i + n;   // alles behalve de warmtepomp vormt de leidingen tussen planeten
      EDGES.forEach((e, q) => { const A = this.pos(e.i), B = this.pos(e.j), th = .05 + e.ua / 22 * .22; for (let k = 0; k < per; k++) { const u = (Math.floor(k / 3) + .5) / (per / 3), a = k % 3 / 3 * 6.283 + u * 7; Z.set(e0(q * per + k), A[0] + (B[0] - A[0]) * u + Math.cos(a) * th, A[1] + (B[1] - A[1]) * u + Math.sin(a) * th, A[2] + (B[2] - A[2]) * u, .06, .06, .06, CREAM, 0, .55); } });
      for (let k = EDGES.length * per; k < 7 * n; k++) Z.hide(e0(k), 0, 4, 0);
      for (let k = 0; k < n; k++) { const y = 1 - 2 * (k + .5) / n, r = Math.sqrt(1 - y * y), f = k * 2.39996, q = m.heat[hh] / 6.2; Z.set(BC + 4 * n + k, Math.cos(f) * r * .8, -.6 + y * .8, 7.4 + Math.sin(f) * r * .8, .15, .15, .15, CC[4], .15 + q * .9); }
      ring(Z, 12.2, 1, .5, u => oc(g.w.To[Math.min(47, Math.floor(u * H))]));
    },
    // de zolder staat precies in het midden, dus daar is geen richting 'naar buiten'
    paths: g => { const v = VIEWS[4]; return heatPaths(g, g.m, r => v.pos(r), r => { const p = v.pos(r), d = Math.hypot(p[0], p[2]); return d < .1 ? [0, 1, -11.8] : [p[0] * 11.8 / d, 1, p[2] * 11.8 / d]; }, [0, -.6, 7.4], 1.25, { w: .3, up: .35 }); },
    labels(g) { return [...ROOMS.map((q, r) => { const p = this.pos(r); return roomLabel(g, g.m, r, [p[0], p[1] + this.rad(r) + .45, p[2]]); }), { id: 'whp', p: [0, .7, 7.4], a: 'Warmtepomp', b: watt(g.m.heat[Math.min(47, g.t | 0)]) }, { id: 'wto', p: [-11.6, 1.9, 3], a: 'Buiten', b: nl(at(g.w.To, g.t)) + '°' }]; },
  },
  {
    id: 'week', name: 'Week', top: 120, sky: ['#33636b', '#1a3a40'], text: 'Zeven dagen als bergketens: de hoogte is de stroomprijs. Daarboven zweeft de verwachte buitentemperatuur; de dikte is de onzekerheid en die groeit met de dagen.',
    p: (d, h) => [(h - 11.5) * .92, (3 - d) * 2.15],
    cam: () => ({ yaw: -.4, pitch: .4, pts: box([-13, 13, 0, 7.6, -7.6, 8.4]) }),
    lay(g, Z) {
      const W = g.week, n = Math.floor(BC / 168), nx = small() ? 3 : 5, nz = Math.floor(n / nx), mm = Math.floor((BD - BC) / 168);
      const price = x => { const i = Math.max(0, Math.min(167, x)), a = Math.floor(i), b = Math.min(167, a + 1); return W[a].price + (W[b].price - W[a].price) * (i - a); };
      for (let c = 0; c < 168; c++) { const w = W[c], d = (c / 24) | 0, h = c % 24, [x, z] = this.p(d, h);
        for (let k = 0; k < n; k++) { const ix = k % nx, iz = (k / nx) | 0, i = c * n + k; if (iz >= nz) { Z.hide(i, x, 0, z); continue; } const u = (ix + .5) / nx - .5, v = (iz + .5) / nz * 2 - 1, p = price(c + u), y = (p - .1) * 8.5 * Math.pow(Math.cos(v * 1.45), .8); Z.set(i, x + u * .92, y / 2, z + v * .92, .92 / nx * .98, Math.max(.05, y), 1.84 / nz * .98, pc(p), 0, .82 + .18 * (1 - Math.abs(v))); }
        for (let k = 0; k < mm; k++) { const q = (k + .5) / mm, i = BC + c * mm + k, T = w.lo + (w.hi - w.lo) * q, mid = Math.abs(q - .5) < .6 / mm * 2; Z.set(i, x + (k % 2 - .5) * .42, 6.4 + T * .16, z, .4, (w.hi - w.lo) * .16 / mm * 2.1, mid ? .3 : .16, oc(T), mid ? .45 : .06, mid ? 1.05 : .8); } }
      for (let i = 168 * n; i < BC; i++) Z.hide(i, 0, 0, 0); for (let i = BC + 168 * mm; i < BD; i++) Z.hide(i, 0, 5, 0);
      plate(Z, -11.4, 11.4, -7.8, 7.8, -.08, u => Math.floor((u * 24 + 4) / 6) % 2);
    },
    tip(g, q, i) { const n = i < BC ? Math.floor(i / Math.floor(BC / 168)) : i < BD ? Math.floor((i - BC) / Math.floor((BD - BC) / 168)) : -1, w = g.week[n]; return w && [`${dayName(1 + Math.floor((16 + n) / 24) - 1)} ${String(w.d).padStart(2, '0')}:00`, `stroom ${eur(w.price)}, buiten ${nl(w.lo, 0)} tot ${nl(w.hi, 0)} °C`, `binnen verwacht ${nl(w.ti)} ± ${nl(w.ts, 1)} °C`]; },
    labels(g) { return [...Array.from({ length: 7 }, (_, d) => { const [, z] = this.p(d, 0), s = g.week.slice(d * 24, d * 24 + 24); return { id: 'w' + d, p: [d % 2 ? -11.7 : 11.7, .3, z], left: 1 - d % 2, right: d % 2, a: d ? `+${d} dagen` : 'Komend etmaal', b: `${nl(Math.min(...s.map(q => q.to)), 0)} tot ${nl(Math.max(...s.map(q => q.to)), 0)}°` }; }), ...[0, 8, 14, 20].map(h => ({ id: 'wh' + h, p: [(h - 11.5) * .92, .1, 8.3], a: String((16 + h) % 24).padStart(2, '0') + ':00', soft: 1 }))]; },
  },
  {
    id: 'keuzes', name: 'Keuzes', sky: ['#335f58', '#1b3a36'], text: 'Achtenveertig mogelijke plannen voor dit huis, elk echt doorgerekend. Rechts kost meer, hoger is warmer. Tik een bol aan en het huis neemt dat plan over.',
    p(g, a) { const A = g.alts, f = k => { const v = A.map(x => x[k]), lo = Math.min(...v), hi = Math.max(...v); return (a[k] - lo) / (hi - lo || 1); }; return [-9 + 18 * f('cost'), .9 + 7 * (1 - f('under')), -4.5 + 9 * (1 - f('heat'))]; },
    cam: () => ({ yaw: -.25, pitch: .24, pts: box([-11.2, 11.2, 0, 9, -6, 6]) }),
    lay(g, Z) {
      const A = g.alts, n = Math.floor(BC / 48), mm = Math.floor((BD - BC) / 48), best = g.altBest;
      for (let q = 0; q < 48; q++) { const a = A[q], [x, y, z] = a ? this.p(g, a) : [(q % 8 - 3.5) * 2, 1, ((q / 8 | 0) - 2.5) * 2], me = q === best, R = me ? .82 : a && a.front ? .5 : .36, col = !a ? DIM : tc(18.6 + (.75 - a.under) * 3.4);
        for (let k = 0; k < n; k++) { const v = 1 - 2 * (k + .5) / n, r = Math.sqrt(1 - v * v), f = k * 2.39996, s = R * 3.3 / Math.sqrt(n); Z.set(q * n + k, x + Math.cos(f) * r * R, y + v * R, z + Math.sin(f) * r * R, s, s, s, col, me ? .55 : a && a.front ? .12 : 0, a && !a.front && !me ? .75 : 1, f); }
        for (let k = 0; k < mm; k++) { const i = BC + q * mm + k; if (k % 2 && !me) { Z.hide(i, x, 0, z); continue; } const u = (k + .5) / mm; Z.set(i, x, u * Math.max(.1, y - R), z, me ? .12 : .045, y / mm * 1.3, me ? .12 : .045, me ? WHITE : CREAM, me ? .4 : 0, me ? 1 : .5); } }
      for (let i = 48 * n; i < BC; i++) Z.hide(i, 0, 0, 0); for (let i = BC + 48 * mm; i < BD; i++) Z.hide(i, 0, 0, 0);
      plate(Z, -11, 11, -6, 6, -.08, (u, v) => (Math.floor(u * 11) + Math.floor(v * 6)) % 2);
    },
    alt: i => i < BC ? Math.floor(i / Math.floor(BC / 48)) : i < BD ? Math.floor((i - BC) / Math.floor((BD - BC) / 48)) : -1,
    tip(g, q, i) { const a = g.alts[this.alt(i)]; return a && [`${eur(a.cost)} tot morgennacht`, a.under < .02 ? 'overal op temperatuur' : `gemiddeld ${nl(a.under, 1)} °C onder de wens`, `prijs telt ${nl(a.price, 1)}×, wens ${a.offset > 0 ? '+' : ''}${nl(a.offset)}°`]; },
    labels(g) { const A = g.alts; if (A.length < 48) return [{ id: 'k0', p: [0, 6, 0], a: 'Plannen doorrekenen', b: A.length + ' van 48', big: 1 }]; const me = A[g.altBest], p = this.p(g, me), c = A.map(a => a.cost); return [{ id: 'k1', p: [p[0], p[1] + 1.3, p[2]], a: 'Dit plan', b: eur(me.cost), big: 1 }, { id: 'k2', p: [-9.8, -.3, 6.4], a: 'goedkoper', b: eur(Math.min(...c)), soft: 1 }, { id: 'k3', p: [9.8, -.3, 6.4], a: 'duurder', b: eur(Math.max(...c)), soft: 1 }, { id: 'k4', p: [-10.6, 7.9, 0], a: 'warm genoeg', soft: 1 }, { id: 'k5', p: [-10.6, .9, 0], a: 'te koud', b: nl(Math.max(...A.map(a => a.under)), 1) + '° onder de wens', soft: 1 }]; },
  },
  {
    id: 'tweeling', name: 'Tweeling', house: 1, text: 'Hetzelfde huis, hetzelfde weer. Links stuurt HeatMind, rechts een gewone thermostaat. Elke munt is een cent, elke laag een euro. Laat de tijd lopen.',
    top: 226, cam: () => ({ yaw: 0, pitch: .36, pts: [...box([-11, 11, 0, 8, -4, -1]), ...box([-12, 12, 0, .2, 0, 7])] }),
    lay(g, Z) {
      g.e2 = .3; [[g.m, -6.6, 0], [g.base, 6.6, 1]].forEach(([m, ox, half]) => { rooms(Z, g, m, { S: .74, ox, oz: -1.5, half, e: .22, wall: 1 }); shell(Z, g, { S: .74, ox, oz: -1.5, half, e: .3 }); });
      const G = BD + brick.length, R = BF - G; for (let k = 0; k < R; k++) { const s = Math.sqrt(26 * 15 / R) * 1.01, nx = Math.floor(26 / s), full = ((k / nx) | 0) < Math.floor(R / nx), x = -13 + (k % nx + .5) * s, z = -6.5 + (((k / nx) | 0) + .5) * s; Z.set(G + k, x, -.12, z, full ? s * .97 : 0, .16, full ? s * .97 : 0, Math.abs(x) < 1.9 ? PLATE : at(g.w.To, g.t) < 0 ? SNOW : hash(k) > .5 ? GRASS : GRASS2, 0, .9 + .15 * hash(k + .1)); }
      const half = (BD - BC) >> 1, cum = m => (at(m.cum, Math.max(NOW, g.t)) - m.cum[NOW]) * 100;
      [[g.m, -1.35], [g.base, 1.35]].forEach(([m, x], q) => { const c = cum(m), n = Math.min(half, Math.round(Math.abs(c))); for (let k = 0; k < half; k++) { const i = BC + q * half + k, l = (k / 100) | 0, j = k % 100, px = x + (j % 10 - 4.5) * .17, pz = 4 + (((j / 10) | 0) - 4.5) * .17; if (k >= n) Z.hide(i, px, 6, pz); else Z.set(i, px, .04 + l * .24, pz, .15, .19, .15, c < 0 ? CC[2] : WARM, l === Math.floor(n / 100) ? .35 : .05, .8 + .25 * hash(k)); } });
    },
    tip(g, q) { const l = g.hx < 0, m = l ? g.m : g.base, h = Math.min(47, g.t | 0), wie = l ? 'HeatMind' : 'Thermostaat'; if (q.g === 'C') return [wie, `${eur(at(m.cum, Math.max(NOW, g.t)) - m.cum[NOW])} sinds 16:00`, 'een munt is een cent']; if (q.g === 'R') return [`${ROOMS[q.a].name}, ${wie}`, `${nl(m.T[q.a][q.h])} °C om ${clock(q.h)}`, m.U[q.a][q.h] > .02 ? `verwarmt met ${watt(m.U[q.a][q.h])}` : 'verwarming uit']; },
    labels(g) { const c = m => eur(at(m.cum, Math.max(NOW, g.t)) - m.cum[NOW]), h = Math.min(47, g.t | 0), top = m => .7 + Math.abs(at(m.cum, Math.max(NOW, g.t)) - m.cum[NOW]) * .24; return [{ id: 't1', p: [-6.6, 8.6, -1.5], a: 'HeatMind', b: watt(g.m.heat[h]) + ' warmte', big: 1 }, { id: 't2', p: [6.6, 8.6, -1.5], a: 'Gewone thermostaat', b: watt(g.base.heat[h]) + ' warmte', big: 1 }, { id: 't3', p: [-1.35, top(g.m), 4], a: '', b: c(g.m), big: 1 }, { id: 't4', p: [1.35, top(g.base), 4], a: '', b: c(g.base), big: 1 }]; },
  },
  {
    id: 'leren', name: 'Leren', sky: ['#3a5d66', '#1c353c'], text: 'Tien dagen voorspeld en gemeten als twee strengen. In het begin zitten ze ver uit elkaar; elke sport is de fout van dat uur. Hoe meer het model leert, hoe dichter ze naar elkaar trekken.',
    top: 60, cam: () => ({ yaw: -.3, pitch: .2, pts: box([-12.6, 12.6, 0, 6.6, -3, 3.8]) }),
    lay(g, Z) {
      const L = g.learn, n = Math.floor(BC / 480), mm = Math.floor((BD - BC) / 240), ph = g.calm ? 0 : g.time * .12;
      const P = (h, s) => { const a = h / 240 * 6.283 * 3 + ph, R = .55 + Math.min(2.6, L[h].err * 2.6); return [(h - 119.5) * .1, 3.7 + Math.cos(a) * R * s, Math.sin(a) * R * s]; };
      for (let h = 0; h < 240; h++) for (let s = 0; s < 2; s++) { const [x, y, z] = P(h, s ? 1 : -1); for (let k = 0; k < n; k++) { const f = k / n * 6.283, r = .17; Z.set((h * 2 + s) * n + k, x, y + Math.cos(f) * r, z + Math.sin(f) * r, .105, .11, .11, s ? CREAM : tc(L[h].m), s ? .1 : .16, 1); } }
      for (let i = 480 * n; i < BC; i++) Z.hide(i, 0, 3.7, 0);
      for (let h = 0; h < 240; h++) { const a = P(h, -1), b = P(h, 1); for (let k = 0; k < mm; k++) { const i = BC + h * mm + k, u = (k + .5) / mm; if (h % 2) { Z.hide(i, a[0], 3.7, 0); continue; } Z.set(i, a[0], a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, .05, .07, .07, tc(18.6 + L[h].err * 4), L[h].err > .5 ? .25 : 0, .9); } }
      for (let i = BC + 240 * mm; i < BD; i++) Z.hide(i, 0, 3.7, 0);
      plate(Z, -12.6, 12.6, -3.4, 3.4, -.08, u => Math.floor(u * 10) % 2);
    },
    live: 1,
    tip(g, q, i) { const n = Math.floor(BC / 480), mm = Math.floor((BD - BC) / 240), h = i < BC ? Math.floor(i / n / 2) : i < BD ? Math.floor((i - BC) / mm) : -1, l = g.learn[h]; return l && [`Dag ${1 + Math.floor(h / 24)}, ${String(h % 24).padStart(2, '0')}:00`, `gemeten ${nl(l.m)} °C, voorspeld ${nl(l.p)} °C`, `fout ${nl(l.err, 2)} °C`]; },
    labels: g => { const er = d => g.learn.slice(d * 24, d * 24 + 24).reduce((a, l) => a + l.err, 0) / 24; return [0, 3, 6, 9].map(d => ({ id: 'l' + d, p: [-12 + d * 2.4 + 1.2, .5, 3.6], a: 'dag ' + (d + 1), b: `${nl(er(d), 2)}° fout`, soft: d !== 9 })).concat([{ id: 'lm', p: [-12.6, 5.6, 0], a: 'gemeten (kleur is temperatuur) en voorspeld (crème)', left: 1, soft: 1 }]); },
  },
];
export const dayName = d => ['Vandaag', 'Morgen', 'Overmorgen'][d] || `Over ${d} dagen,`;
const small = () => KR < 20;

// één kamer uitgevouwen: de achterwand wordt een grote grafiek, de vloer rolt uit in drie banen
export const KAMER = {
  id: 'kamer', sky: ['#2f6263', '#19393b'], text: 'De wand is de temperatuur, met je wens als witte lijn. Op de vloer liggen warmte, zon en stroomprijs. De buurkamers staan ernaast.',
  top: 128, cam: g => g.tall ? { yaw: 0, pitch: .42, pts: box([-8.6, 8.6, 0, 12.2, -2.6, -2.6]).concat(box([-8.4, 8.4, 0, 0, 0, 5])) } : ({ yaw: 0, pitch: .36, pts: [...box([-11.8, 11.8, .2, 7, -2.6, -2]), ...box([-8.4, 11, 0, 0, 0, 5])] }),
  why(g, h) { const r = g.sel.a, m = g.m, q = ROOMS[r], open = g.s.window === r && h >= NOW && h < NOW + 3, los = q.UA * (open ? 5 : 1) * (at(m.T[r], g.t) - at(g.w.To, g.t)) / 1000; return `${open ? 'raam open, ' : ''}${watt(los)} gaat naar buiten. ${q.ctrl ? `De vloer geeft ${watt(m.U[r][h])}` : 'Hier zit geen verwarming'}, zon en bewoners ${watt(m.g[r][h])}.`; },
  nb(g, r) { const l = ROOMS.map((_, i) => i).filter(i => i !== g.sel.a), k = l.indexOf(r), s = k % 2 ? 1 : -1; if (g.tall) return k < 4 ? [(k - 1.5) * 4.6, 11.2, -2.6] : [(k - 5) * 4.6, 8.7, -2.6]; return [s * 10.6, .7 + ((k / 2) | 0) * 1.72, -1.2 + ((k / 2) | 0) * .2]; },
  lay(g, Z) {
    const m = g.m, r = g.sel.a, q = ROOMS[r], hh = g.t | 0, W = 16, lo = 12, hi = 24, HT = 5.6;
    for (let a = 0; a < NR; a++) for (let h = 0; h < H; h++) for (let k = 0; k < KR; k++) {
      const i = iR(a, h, k);
      if (a !== r) { const [x, y, z] = this.nb(g, a), v = 1 - 2 * (h * KR + k + .5) / (H * KR), s = Math.sqrt(1 - v * v), f = (h * KR + k) * 2.39996, R = .3 * Math.cbrt(ROOMS[a].C) + .14; Z.set(i, x + Math.cos(f) * s * R, y + v * R, z + Math.sin(f) * s * R, .085, .085, .085, tc(at(m.T[a], g.t)), .06); continue; }
      const T = m.T[r][h], l = lo + (k + .5) * (hi - lo) / KR, on = T >= l - 6 / KR, ws = q.ctrl && Math.abs(l - m.P[r][h]) <= 6 / KR, now = h === hh;
      Z.set(i, (h - 23.5) * W / H, .2 + (k + .5) / KR * HT, -2.6 + (now ? .14 : 0) + (ws ? .16 : 0), W / H * (on || ws ? .93 : .16), HT / KR * (ws ? .3 : on ? .95 : .16), on ? .3 : .06, ws ? WHITE : on ? tc(T) : DIM, ws ? .4 : on ? (now ? .5 : .04) : 0, on && !ws && h < NOW ? .6 : 1);
    }
    const lanes = [[4, h => m.U[r][h], q.q || 1, 'U'], [1, h => m.g[r][h], 2.2], [7, h => g.w.price[h], .5]];
    for (let c = 0; c < 8; c++) { const L = lanes.findIndex(l => l[0] === c); for (let h = 0; h < H; h++) for (let k = 0; k < KC; k++) { const i = iC(c, h, k), x = (h - 23.5) * W / H; if (L < 0) { Z.hide(i, x, .1, 5); continue; } const v = lanes[L][1](h) / lanes[L][2], ht = Math.max(.03, v * 1.5), j = (k / 2) | 0; Z.set(i, x, .04 + (j + .5) * ht / (KC / 2), -.6 + L * 1.9 + (k % 2 - .5) * .5, W / H * .92, ht / (KC / 2) * .96, .47, c === 7 ? pc(g.w.price[h]) : CC[c], h === hh ? .55 : .04, h < NOW ? .55 : 1); } }
    plate(Z, -W / 2 - .3, W / 2 + .3, -3, 4.4, -.08, u => bands((u * (W + .6) - .3) / W));
  },
  paths(g) { const r = g.sel.a, m = g.m, P = [], T = at(m.T[r], g.t); for (const e of EDGES) if (e.i === r || e.j === r) { const o = e.i === r ? e.j : e.i, x = e.ua * (at(m.T[o], g.t) - T), p = this.nb(g, o), s = Math.sign(p[0]); P.push(swap(p, g.tall ? [p[0] * .8, 5.6, -2.3] : [s * 7.6, 1.2, -2.2], x, 12 + Math.abs(x) * 6, tc(Math.max(T, at(m.T[o], g.t)) + .5), { up: .7, w: .25, s: .15 })); } return P; },
  sheet: g => ({ p: [(g.t - 24) * 16 / H, 1.1, .9], s: [.05, 2.2, 6.6], o: .2 }),
  labels(g) { const r = g.sel.a, m = g.m, h = Math.min(47, g.t | 0), T = at(m.T[r], g.t), W = 16; return [{ id: 'kt', p: g.tall ? [-8.1, 6.4, -2.6] : [-8.1, 6.7, -2.6], left: 1, big: 1, a: ROOMS[r].name, b: nl(T) + ' °C' }, ...ROOMS.map((q, o) => o === r ? null : { id: 'kn' + o, p: this.nb(g, o).map((v, i) => i === 1 ? v - .75 : v), a: q.name, b: g.tall ? '' : (() => { const e = EDGES.find(e => e.i === o && e.j === r || e.j === o && e.i === r), x = e ? e.ua * (at(m.T[o], g.t) - T) : 0; return e ? (x >= 0 ? 'geeft ' : 'krijgt ') + watt(Math.abs(x) / 1000) : nl(at(m.T[o], g.t)) + '°'; })(), pick: { g: 'R', a: o }, soft: 1 }).filter(Boolean),
    { id: 'k1', p: [g.tall ? 4 : 8.6, g.tall ? .9 : .3, -.6], left: 1, a: 'Warmte', b: watt(m.U[r][h]) }, { id: 'k2', p: [g.tall ? 4 : 8.6, g.tall ? .9 : .3, 1.3], left: 1, a: 'Zon en bewoners', b: watt(m.g[r][h]) }, { id: 'k3', p: [g.tall ? 4 : 8.6, g.tall ? .9 : .3, 3.2], left: 1, a: 'Stroomprijs', b: eur(g.w.price[h]) },
    ...[14, 18, 22].map(q => ({ id: 'ky' + q, p: [-8.5, .2 + (q - 12) / 12 * 5.6, -2.6], a: q + '°', soft: 1 })), ...hourMarks(q => (q - 23.5) * W / H, -.1, 4.9)]; },
};
export function cube(Z) { const s = Math.ceil(Math.cbrt(N)); for (let i = 0; i < N; i++) { const x = i % s, z = ((i / s) | 0) % s, y = (i / s / s) | 0, q = 7 / s; Z.set(i, (x - s / 2 + .5) * q, (y - s / 2 + .5) * q + 1, (z - s / 2 + .5) * q, q * .94, q * .94, q * .94, i < BC ? tc(16 + 6 * hash((i / KR / H) | 0)) : CREAM, 0, .9); } }
export { defTip, weatherGrains, devices };
