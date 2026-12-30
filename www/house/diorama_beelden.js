// Diorama views: every view is a function that writes a target for all grains. The grains keep their meaning:
//   R(r,h,k): room r, hour h      C(c,h,k): device or price c, hour h (in the battery view: a piece of energy)
//   D: building, ground or table top      F: flows      W: sun, moon, rain and snow
(function () {
  const X = window.HM_DIO = window.HM_DIO || {};
  X.views = function (E, g0, small, L, TR) {
    const { lin, hash } = E, { H, shade } = X, { rooms: ROOMS, NR, FL } = g0, num = v => typeof v === 'number' && isFinite(v), PI2 = Math.PI * 2;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const HX = ['#eef0ea', '#f2b632', '#00a888', '#9887ef', '#e76624', '#e24d8b', '#338ced', '#f3dcae'], CC = HX.map(lin);   // one fixed colour per device
    const CAR = [L('Net', 'Grid'), L('Zon', 'Sun'), L('Accu', 'Battery'), L('Auto', 'Car'), L('Warmtepomp', 'Heat pump'), L('Boiler', 'Hot water'), L('Huishouden', 'Household'), L('Stroomprijs', 'Power price')];
    const box = ([a, b, c, d, e, f]) => [a, b].flatMap(x => [c, d].flatMap(y => [e, f].map(z => [x, y, z]))), circle = (R, y) => Array.from({ length: 16 }, (_, k) => [Math.sin(k / 16 * PI2) * R, y, Math.cos(k / 16 * PI2) * R]);
    const CREAM = lin('#f6ecdc'), PLASTER = lin('#e9dcc8'), PLATE = lin('#2d5a5c'), PLATE2 = lin('#26504f'), WHITE = lin('#ffffff'), WARM = lin('#ffc874'), CORAL = lin('#ff7a4a'), AMBER = lin('#e0a84e'),
      GRASS = lin('#86a37c'), GRASS2 = lin('#7b9973'), SNOW = lin('#eef4f6'), ROOF = lin('#5c6f74'), WOOD = lin('#a9784f'), DARK = lin('#2a3438'), PATH = lin('#c9bda9'), LEAF = lin('#4f7a5b'), DIM = lin('#5f8583'), SKYB = lin('#a9c8cf'), PANEL = lin('#274a72'), RAIN = lin('#9cc6dd');

    // ---------- colours and words
    const hexmix = (a, b, f) => '#' + [1, 3, 5].map(j => Math.round(parseInt(a.slice(j, j + 2), 16) * (1 - f) + parseInt(b.slice(j, j + 2), 16) * f).toString(16).padStart(2, '0')).join('');
    const STOPS = [[13, '#2f7fd0'], [16, '#74b1e2'], [18.6, '#f2e8d8'], [20.6, '#f4a274'], [22.5, '#e2502d'], [27, '#a52222']], TL = [];
    const tempHex = T => { if (!num(T)) return '#5f8583'; let k = 1; while (k < STOPS.length - 1 && T > STOPS[k][0]) k++; const [a, ca] = STOPS[k - 1], [b, cb] = STOPS[k]; return hexmix(ca, cb, clamp((T - a) / (b - a), 0, 1)); };
    for (let k = 0; k <= 160; k++) TL.push(lin(tempHex(10 + k * .12)));
    const tc = T => !num(T) ? DIM : TL[clamp(Math.round((T - 10) / .12), 0, 160)] || TL[0];
    const OL = []; for (let k = 0; k <= 60; k++) OL.push(lin(tempHex(13 + k / 60 * 10.5))); const oc = T => OL[clamp(Math.round((T + 10) / 38 * 60), 0, 60)] || OL[0];   // outdoor air: -10 to 28
    const PH = ['#8fd3c0', '#f6e6bd', '#f0b45f', '#dc5a34'], PL = []; let pr = g0.pr;
    const pf = p => clamp((p - pr[0]) / (pr[1] - pr[0]), 0, 1), priceHex = p => { const f = p <= 0 ? 0 : 1 + pf(p) * 1.999, k = Math.min(2, Math.floor(f)); return hexmix(PH[k], PH[k + 1], p <= 0 ? 0 : f - k); };
    const setPrices = r => { pr = r; PL.length = 0; for (let k = 0; k <= 60; k++) PL.push(lin(priceHex(pr[0] + k / 60 * (pr[1] - pr[0])))); PL.neg = lin(PH[0]); }; setPrices(pr);
    const pc = p => !num(p) ? CREAM : p <= 0 ? PL.neg : PL[Math.round(pf(p) * 60)], pH = (g, p) => Math.max(.04, p / g.mx[7]);   // at or below zero: green, no height
    const at = (a, t) => { const i = clamp(Math.floor(t), 0, a.length - 1), j = Math.min(a.length - 1, i + 1); return a[i] + (a[j] - a[i]) * clamp(t - i, 0, 1); };
    const LOC = L('nl-NL', 'en-GB'), nl = (x, d = 1) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
    const eur = (x, d = 2) => (x < -.5 * 10 ** -d ? '−' : '') + X.cur() + nl(Math.abs(x), d), watt = k => Math.abs(k) >= 1 ? nl(k, 1) + '\u00a0kW' : nl(k * 1000, 0) + '\u00a0W', deg = (T, d = 1) => num(T) ? nl(T, d) + '°' : '–';
    const date = (g, h) => new Date((g.T0 + h * 3600) * 1000), hod = (g, h) => date(g, Math.floor(h)).getHours(), clock = (g, h) => { const d = date(g, h); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const day0 = d => { const q = new Date(d); q.setHours(12, 0, 0, 0); return Math.round(q / 864e5); }, dayWord = (g, d) => { const n = day0(d) - day0(date(g, g.tn)); return n === 0 ? L('vandaag', 'today') : n === 1 ? L('morgen', 'tomorrow') : n === -1 ? L('gisteren', 'yesterday') : d.toLocaleDateString(LOC, { weekday: 'long' }); };
    const when = (g, h) => `${dayWord(g, date(g, h))} ${clock(g, h)}`, isNow = g => Math.abs(g.t - g.tn) < .03, hour = g => Math.min(H - 1, Math.floor(g.t));
    // a room without a reading (and without a plan) has no temperature: no number, no colour, no heat flow
    const tempIn = (g, m, r) => m.kT[r][hour(g)] ? at(m.T[r], g.t) : null, temp = (g, r) => isNow(g) && num(g.now.T[r]) ? g.now.T[r] : tempIn(g, g.m, r), socOf = g => isNow(g) && num(g.now.soc) ? g.now.soc : at(g.m.soc, g.t);
    // power per device: + goes into the house, - is used; right now from the meters, otherwise from the plan
    const power = g => { const f = g.now.flows, h = hour(g), m = g.m, k = x => x == null ? 0 : x / 1000; if (f && isNow(g)) return [k(f.grid), k(f.solar), -k(f.battery), -k(f.car), g.pump || !g.burns ? -k(f.heat_pump) : -(num(g.now.hp) ? g.now.hp : m.hp ? m.hp[h] : 0), 0, -k(f.rest)]; return [m.grid ? m.grid[h] : 0, m.pv ? m.pv[h] : 0, m.bat ? -m.bat[h] : 0, m.ev ? -m.ev[h] : 0, g.burns && isNow(g) && num(g.now.hp) ? -g.now.hp : m.hp ? -m.hp[h] : 0, 0, m.rest ? -m.rest[h] : 0]; };
    const evPct = g => { const e = g.D.ev_charge || {}, s = num((g.D.now_values || {}).ev_soc) ? g.D.now_values.ev_soc : e.soc; if (!num(s)) return null; const k = (e.speed || {}).kwh_per_pct || .7; let q = s; if (g.m.ev) for (let h = X.NOW; h < Math.floor(g.t); h++) q += Math.max(0, g.m.ev[h]) * .9 / k; return Math.min(e.target_pct || 100, Math.max(s, q)); };
    const carrierText = (g, c, h) => {
      const s = g.series[c], K = g.known[c]; h = clamp(h, 0, H - 1); if (!s || K && !K[h]) return L('niet gemeten', 'not measured'); const now = isNow(g) && h === hour(g) ? power(g) : null, v = c === 5 ? (now && num(g.now.tank) ? g.now.tank : s[h]) : now && c < 7 && g.now.flows ? Math.abs(now[c]) * (c === 0 ? Math.sign(now[0]) : 1) : s[h];
      const b = c === 2 ? (now ? -now[2] : s[h]) : 0;
      return c === 7 ? eur(now && num(g.now.price) ? g.now.price : v) + L(' per kWh', ' per kWh') : c === 2 ? `${nl(now ? socOf(g) : g.m.soc[h], 1)} kWh ${L('in de accu', 'in the battery')}, ${b > .03 ? L('laadt ', 'charging ') + watt(b) : b < -.03 ? L('levert ', 'supplying ') + watt(-b) : L('rust', 'resting')}`
        : c === 0 ? (Math.abs(v) < .005 ? '' : v >= 0 ? L('koopt ', 'buying ') : L('levert terug ', 'exporting ')) + watt(Math.abs(v)) : c === 5 ? `${L('water', 'water')} ${nl(v, 0)} °C` : watt(v);
    };
    const reasonNl = r => { if (!r) return ''; r = String(r).replace(/(\d+(?:\.\d+)?) €\/kWh/g, (_, x) => X.cur() + x + L(' per kWh', ' per kWh')).replace(/up to (\d)/, (_, x) => 'up to ' + X.cur() + x); if (LOC !== 'nl-NL') return r.replace(/^charge/, 'charging').replace(/^discharge/, 'discharging').replace(/^sell/, 'selling').replace(/^hold/, 'holding'); return r.replace(/^charge/, 'laden').replace(/^discharge/, 'ontladen').replace(/^sell/, 'verkopen').replace(/^hold/, 'vasthouden').replace(/^backup/, 'noodstroom').replace('solar surplus', 'zonne-overschot').replace(/now, up to (\S+) later/, 'nu, later tot $1').replace('covers the house at', 'dekt het huis bij').replace('back up to the safety/reserve floor', 'terug tot de veiligheidsgrens').replace('at the safety/reserve floor', 'op de veiligheidsgrens').replace('no price gain after losses', 'geen winst na verlies').replace('no surplus to store', 'geen overschot om op te slaan').replace('peak shaving', 'piekbegrenzing').replace('the inverter runs the house, HeatMind writes nothing', 'de omvormer draait het huis, HeatMind schrijft niets').replace(/(\d)\.(\d)/g, '$1,$2'); };

    // where the sun stands at an hour of the window (latitude and longitude from Home Assistant, used only here)
    const sky = (g, t) => { const d = date(g, t), { lat, lon } = X.place(), N = (d - new Date(d.getFullYear(), 0, 1)) / 864e5, dec = -.4091 * Math.cos(PI2 * (N + 10) / 365), ph = lat * Math.PI / 180, cw = -Math.tan(ph) * Math.tan(dec), hw = Math.abs(cw) >= 1 ? (cw < 0 ? Math.PI : .01) : Math.acos(cw), utc = d.getUTCHours() + d.getUTCMinutes() / 60; let w = ((utc + lon / 15 - 12) / 24 * PI2) % PI2; if (w > Math.PI) w -= PI2; if (w < -Math.PI) w += PI2;
      const el = Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(w)) * 180 / Math.PI, day = Math.abs(w) < hw; return { el, day, pm: w > 0, f: day ? (w + hw) / (2 * hw) : ((w > 0 ? w - hw : w + PI2 - hw) / (PI2 - 2 * hw)) }; };

    // ---------- the grains
    const KR = clamp(2 * Math.round((small ? 4600 : 9000) / (NR * H) / 2), small ? 8 : 10, small ? 30 : 60), KC = small ? 8 : 16, ND = small ? 2700 : 5300, NF = small ? 1100 : 2600, NW = small ? 260 : 520;
    const BC = NR * H * KR, BD = BC + 8 * H * KC, BF = BD + ND, BW = BF + NF, N = BW + NW, NC = H * KC;
    const iR = (r, h, k) => (r * H + h) * KR + k, iC = (c, h, k) => BC + (c * H + h) * KC + k;
    function meaning(i) {
      if (i < BC) { const q = (i / KR) | 0; return { g: 'R', a: (q / H) | 0, h: q % H, k: i % KR, lo: q * KR, hi: (q + 1) * KR }; }
      if (i < BD) { const m = i - BC, q = (m / KC) | 0; return { g: 'C', a: (q / H) | 0, h: q % H, k: m % KC, lo: BC + q * KC, hi: BC + (q + 1) * KC }; }
      return i < BF ? { g: 'D', a: i - BD } : { g: i < BW ? 'F' : 'W', a: i - BF };
    }
    // in the house a device is one thing of now, and furniture belongs to its room
    function thing(q, now) {
      if (q.g === 'C' && q.a === 6 && FUR[q.h * KC + q.k]) return { g: 'R', a: FUR[q.h * KC + q.k].t, h: now, k: KR };
      if (q.g === 'C' && q.a < 7) return { ...q, h: now, lo: BC + q.a * NC, hi: BC + (q.a + 1) * NC };
      return q.g === 'R' && q.k >= Math.round(KR * .5) ? { ...q, h: now } : q;
    }
    const hideC = (Z, c, x, y, z) => { for (let k = 0; k < NC; k++) Z.hide(BC + c * NC + k, x, y, z); };

    // ---------- the building: as many storeys as the house has
    const WH = 2.7 * FL - .05, LIFT = 2.9 * FL + 2.9, TOP = WH + 2.7;
    let brick = [], ground = [], trees = [];
    const winAt = (f, u, y) => { const s = Math.floor(y / 2.7), v = y - s * 2.7, on = (a, b, c = .7, d = 1.95) => u > a && u < b && v > c && v < d;
      return f === 'f' ? (s ? on(-3.4, -1.1) || on(1, 3.5) : on(-3.7, -.6, .5, 2.1) || on(2.1, 3.1, 0, 2.1)) : f === 'b' ? on(1.8, 3.6, .9) || on(-3.4, -1.4) : f === 'r' ? (s % 2 ? on(.8, 2.5) : on(-2.7, -1)) : s % 2 ? on(-2.7, -1) || on(1.2, 2.7) : on(-1.7, 1.7, .5, 2.1); };
    function buildHouse() {
      let s = Math.sqrt(5300 / ND);
      for (;; s *= 1.05) {
        brick = []; const bw = .37 * s, bh = .28 * s, rows = Math.max(3, Math.round(WH / bh)), hh = WH / rows;
        for (const f of 'fbrl') {
          const W = f === 'f' || f === 'b' ? 4.5 : 3.5, n = Math.round(2 * W / bw), w = 2 * W / n;
          for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const u = -W + (k + .5) * w, y = (j + .5) * hh; brick.push({ f, u, y, w, h: hh, k, win: winAt(f, u, y) }); }
          if (f === 'r' || f === 'l') { const gr = Math.max(3, Math.round(2.5 / hh)); for (let j = 0; j < gr; j++) { const L2 = 3.5 * (1 - (j + .5) / gr), m = Math.max(1, Math.round(2 * L2 / bw)); for (let k = 0; k < m; k++) brick.push({ f: 'g' + f, k, u: -L2 + (k + .5) * 2 * L2 / m, y: WH + (j + .5) * 2.5 / gr, w: 2 * L2 / m, h: 2.5 / gr, win: Math.abs(-L2 + (k + .5) * 2 * L2 / m) < .5 && j > 1 && j < gr * .5 }); } }
        }
        const rn = Math.round(9.7 / (.38 * s)), rm = Math.round(3.9 / (.36 * s));
        for (const f of ['rf', 'rb']) for (let j = 0; j < rm; j++) for (let k = 0; k < rn; k++) brick.push({ f, k, u: -4.85 + (k + .5) * 9.7 / rn, v: (j + .5) / rm, w: 9.7 / rn, h: 3.9 / rm });
        if (brick.length < ND * .62) break;
      }
      trees = []; const ts = Math.sqrt(5300 / ND);
      for (const [x, z, q] of [[-8.6, 5.4, 1], [-6.8, 7.6, .7], [8.8, 7.8, .8]]) { const n = Math.round(80 / ts / ts); for (let k = 0; k < n; k++) { const t = k / n, a = k * 2.4, rr = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 1.05 * q * Math.sqrt(hash(k + x)); trees.push(k < n * .1 ? { x, y: (.1 + k / n * 9) * q, z, s: .22, c: 1 } : { x: x + Math.cos(a) * rr, y: (1 + t * 2.5) * q, z: z + Math.sin(a) * rr, s: .42 * q * ts }); } }
      const left = ND - brick.length - trees.length; let gg = Math.sqrt(Math.PI * 14 * 14 / left);
      for (let i = 0; i < 60; i++) { ground = []; for (let x = -14; x <= 14; x += gg) for (let z = -14; z <= 14; z += gg) if (x * x + z * z < 196) ground.push({ x, z, s: gg }); if (ground.length <= left) break; gg *= 1.01; }
    }
    // fill blocks with grains: finds the cell size that needs just enough of them
    function vox(boxes, n) {
      for (let s = .9; s > .02; s *= .97) {
        const c = boxes.map(b => [Math.max(1, Math.round(b[3] / s)), Math.max(1, Math.round(b[4] / s)), Math.max(1, Math.round(b[5] / s))]);
        if (c.reduce((a, q) => a + q[0] * q[1] * q[2], 0) > n * .97 || s < .025) {
          const o = []; boxes.forEach((b, m) => { const [nx, ny, nz] = c[m]; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) o.push({ x: b[0] - b[3] / 2 + (x + .5) * b[3] / nx, y: b[1] - b[4] / 2 + (y + .5) * b[4] / ny, z: b[2] - b[5] / 2 + (z + .5) * b[5] / nz, a: b[3] / nx, b: b[4] / ny, c: b[5] / nz, t: b[6] }); });
          return o.slice(0, n);
        }
      }
    }
    // furniture by kind of room; place as a fraction of the room, height above its floor
    const FDEF = { living: [[-.62, .3, .3, 1, .5, 2], [-.86, .3, .62, .28, .5, 2], [-.12, .3, .3, .9, .12, .8], [.5, -.55, .6, 1.7, .12, .9]], kitchen: [[.1, -.72, .48, 2.2, .9, .6], [0, .2, .48, 1.6, .9, .55]], bath: [[.35, -.6, .32, 1.7, .55, .8], [-.55, .5, .42, .55, .8, .45]],
      hall: [[.55, .55, .5, .7, 1, .55]], office: [[-.3, .55, .7, 1.6, .1, .75], [-.3, .1, .32, .5, .6, .5]], bed: [[-.3, -.25, .36, 1.7, .45, 1.8], [-.3, -.68, .62, 1.7, .5, .18]] };
    const FCOL = { living: lin('#c98b72'), kitchen: CC[6], bath: lin('#e8eeee'), hall: WOOD, office: WOOD, bed: lin('#d9cfc0') };
    let CARV, PYL, HPU, FUR, FLAME = null;
    function buildThings() {
      const wh = (x, z) => [x, .3, z, .62, .6, .22, 'w'];
      CARV = vox([[0, .62, 0, 4.1, .55, 1.75, 'b'], [-.2, 1.13, 0, 2.2, .5, 1.5, 'g'], wh(-1.3, .8), wh(1.3, .8), wh(-1.3, -.8), wh(1.3, -.8)], NC);
      PYL = vox([[-.55, 2, -.55, .16, 4, .16], [.55, 2, -.55, .16, 4, .16], [-.55, 2, .55, .16, 4, .16], [.55, 2, .55, .16, 4, .16], [0, 5.4, 0, .5, 3, .5], [0, 4.7, 0, 4, .16, .2], [0, 6, 0, 3, .16, .2], [0, 3.4, 0, 1.3, .14, 1.3], [0, 1.6, 0, 1.4, .14, 1.4]], NC);
      // outside a heat pump with a fan; otherwise a cabinet on two pipes, for gas with a flue
      HPU = vox(g0.src.outdoor ? [[0, .1, 0, 1.7, .2, .7], [0, .85, -.12, 1.7, 1.3, .45]] : [[0, 1.35, -.12, 1.15, 1.5, .55], [-.3, .3, -.12, .12, .6, .12], [.3, .3, -.12, .12, .6, .12], ...(g0.src.type === 'gas_boiler' ? [[0, 2.7, -.12, .24, 1.2, .24]] : [])], Math.round(NC * .7));
      FLAME = g0.src.outdoor ? null : g0.src.type;
      FUR = vox(ROOMS.flatMap((q, r) => { const w = q.x1 - q.x0, d = q.z1 - q.z0, k = Math.min(1, w / 3.4, d / 2.9), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2; return FDEF[q.kind].map(p => { const a = p[3] * k, c = p[5] * k; return [cx + clamp(p[0] * w / 2, -(w - a) / 2 + .15, (w - a) / 2 - .15), p[2] * k + .08, cz + clamp(p[1] * d / 2, -(d - c) / 2 + .25, (d - c) / 2 - .1), a, p[4] * k, c, r]; }); }), NC);
    }
    buildHouse(); buildThings();
    const rc = (r, e) => { const q = ROOMS[r], x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; return [x * (1 + e * 1.15), .1 + e * 2.2 + q.fl * (2.7 + e * 2.9), z * (1 + e * 1.5)]; };
    const aside = g => g.e, far = (g, p) => [p[0] + aside(g), p[1], p[2]];      // the devices make room when the house comes apart
    const HUB = [5.4, .5, .3], DEV = { 0: [-9.6, 4.6, -7.4], 1: [2.6, WH + 1.3, 2.4], 2: [6.7, 1, -1], 3: [7.6, .8, 5.6], 4: [8.7, .9, -3.4], 5: [6.6, 1, 1.4] };

    // ---------- cutting: from the side you look from, from above, or every room by the same amount.
    // Answers whether a point of the closed house has been cut away; r is the room it belongs to
    const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    function cutter(g) {
      if (g.cut < .02) return null; const f = g.cut, [nx, nz] = SIDES[g.side || 0], S = nz ? 3.97 : 4.87, plane = k => S + .02 - k * 2 * S * .96;
      if (g.how === 'boven') { const y1 = TOP + .1 - f * (TOP - .3); return (x, y) => y > y1; }
      const lim = plane(f), roof = plane(Math.min(1, f * 2.2)); if (g.how !== 'kamer') return (x, y, z) => x * nx + z * nz > lim;
      const own1 = (x, y, z) => { const fl = clamp(Math.floor(y / 2.7), 0, FL - 1), a = clamp(x, -4.4, 4.4), b = clamp(z, -3.4, 3.4); return ROOMS.findIndex(q => q.fl === fl && a >= q.x0 && a <= q.x1 && b >= q.z0 && b <= q.z1); };
      return (x, y, z, r) => { const at1 = x * nx + z * nz; if (y > WH) return at1 > roof; const q = ROOMS[r ?? own1(x, y, z)]; if (!q) return at1 > lim; const h = (nx ? q.x1 - q.x0 : q.z1 - q.z0) / 2, c = nx ? (q.x0 + q.x1) / 2 * nx : (q.z0 + q.z1) / 2 * nz; return at1 - c > h - f * 2 * h * .86; };
    }
    // the side the camera looks from; it changes a little past the corner, so it does not flicker there
    function facing(g, yaw) { const t = Math.PI / 2, a = yaw / t, d = ((a - (g.side || 0)) % 4 + 6) % 4 - 2; if (Math.abs(d) < .62) return false; g.side = ((Math.round(a) % 4) + 4) % 4; return true; }
    const patchGone = (g, r, p) => { const q = ROOMS[r]; return g.gone && g.gone((q.x0 + q.x1) / 2 + p.x, .1 + q.fl * 2.7, (q.z0 + q.z1) / 2 + p.z, r); }, roofGone = g => g.gone && g.gone(0, WH + 1.3, 2);

    // ---------- the sun: one place in the sky, light through the windows onto the floors and on the panels
    const SUNLIT = lin('#ffe9ae'), mixc = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    const balance = g => { const n = isNow(g), h = n ? g.tn : g.t, el = Math.max(0, -power(g)[4]), key = [n, Math.floor(h), Math.round(el * 1000), Math.round(power(g)[1] * 1000), g.generated, g.now.T.join()].join('|'); if (g.hkey !== key) { g.hkey = key; g.heat = X.heat(g, n, h, el); } return g.heat; };
    const disc = g => { const q = sky(g, g.t), f = clamp(q.f, 0, 1), up = Math.sin(Math.PI * f); return q.day ? [-13.5 + 27 * f, 5 + (TOP + g.e * LIFT * .9 - 2.6) * up, 1 + 2.4 * up] : [-13 + 26 * f, 4 + 8 * up, -12]; };      // in the south, where the panels look
    // per room: the lit part of the floor. It lies away from the sun: in the morning to the west, in the evening to the east
    function patches(g) {
      const q = sky(g, g.t), B = balance(g); if (!q.day || !(B.sun > 5)) return null; const low = 1 - Math.sin(Math.PI * clamp(q.f, 0, 1));
      return ROOMS.map((c, r) => { const W = B.R[r].sun; if (W < 5) return null; const w = c.x1 - c.x0 - .2, d = c.z1 - c.z0 - .2; return { W, I: clamp(Math.sqrt(W / 700), .15, 1), x: (.5 - q.f) * w * .55, z: -d * .08, a: w * .2, b: d * (.24 + .12 * low), k: (q.f - .5) * .9 }; });
    }
    const inPatch = (p, x, z) => Math.abs(z - p.z) < p.b && Math.abs(x - p.x - (z - p.z) * p.k) < p.a && Math.abs(x - p.x - (z - p.z) * p.k) > .06;      // with the shadow of a glazing bar
    const sunny = g => g.m.pv ? clamp(power(g)[1] / g.mx[1], 0, 1) : 0;

    // ---------- rooms as a floor (temperature now) and a back wall (48 hours of temperature)
    const tl = (g, k, n) => g.tr[0] + (k + .5) * (g.tr[1] - g.tr[0]) / n;
    function rooms(Z, g, m, o = {}) {
      const { S = 1, ox = 0, oy = 0, oz = 0, e = 0, cut = null, half = -1, sun = null } = o, n = half < 0 ? KR : KR >> 1, nw = Math.round(n * .5), nf = n - nw, hh = hour(g), sp = (g.tr[1] - g.tr[0]) / nw, on1 = m.hp && m.hp[hh] > .06;
      for (let r = 0; r < NR; r++) {
        const q = ROOMS[r], [cx, cy, cz] = rc(r, e), w = q.x1 - q.x0 - .2, d = q.z1 - q.z0 - .2, T = m === g.m ? temp(g, r) : tempIn(g, m, r), u = on1 ? m.dem[r][hh] : 0;
        const nx = Math.max(1, Math.round(Math.sqrt(nf * H * w / d))), nz = Math.max(1, Math.floor(nf * H / nx)), wz = -d / 2, wh = 1.45, z0 = (q.z0 + q.z1) / 2, x0 = (q.x0 + q.x1) / 2, y0 = .1 + q.fl * 2.7, lit = g.sel && g.sel.g === 'R' && g.sel.a === r ? .1 : 0, sp1 = sun && sun[r];
        for (let h = 0; h < H; h++) {
          const th = m.T[r][h], wish = m.P[r] ? m.P[r][h] : null, now = h === hh, kn = m.kT[r][h];
          for (let j = 0; j < n; j++) {
            const i = iR(r, h, half < 0 ? j : j * 2 + half);
            if (j < nw) {
              const lev = tl(g, j, nw), on = kn && th >= lev - sp / 2, ws = wish !== null && Math.abs(lev - wish) <= sp / 2;
              const x = cx - w / 2 + (h + .5) / H * w, y = cy + .12 + (j + .5) / nw * wh, z = cz + wz + (now ? .14 : .05), k = on ? .9 : ws ? .5 : .22;
              if (cut && cut(x - cx + x0, y - cy + y0, z0 + wz, r)) Z.hide(i, x * S + ox, y * S + oy, z * S + oz);
              else Z.set(i, x * S + ox, y * S + oy, z * S + oz, w / H * k * S, wh / nw * (on ? .9 : k) * S, (now ? .26 : on ? .1 : .05) * S, on ? tc(th) : ws ? WHITE : DIM, on ? (now ? .5 : lit) : ws ? .25 : 0, on ? shade(h, .62) : 1);
            } else {
              const f = (j - nw) * H + h, ix = f % nx, iz = (f / nx) | 0, x = cx - w / 2 + (ix + .5) * w / nx, z = cz - d / 2 + (iz + .5) * d / nz, pipe = iz % 3 === 1 && u > .05;
              if (iz >= nz || cut && cut(x - cx + x0, y0, z - cz + z0, r)) Z.hide(i, x * S + ox, cy * S + oy, z * S + oz);
              else { const lap = sp1 && inPatch(sp1, x - cx, z - cz); Z.set(i, x * S + ox, (cy + .03) * S + oy, z * S + oz, w / nx * .95 * S, .14 * S, d / nz * .95 * S, lap ? mixc(tc(T), SUNLIT, .45 + .5 * sp1.I) : tc(T + (pipe ? 1.6 * u : 0)), lap ? .25 + .75 * sp1.I : pipe ? .5 * u : lit, .93 + .07 * hash(f)); }
            }
          }
        }
      }
    }
    function shell(Z, g, o = {}) {
      const { S = 1, ox = 0, oy = 0, oz = 0, e = 0, cut = null, half = -1 } = o, a = Math.min(1, e * 3.2) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), sink = Math.min(1, e * 3) * (WH + .4), lift = e * LIFT, night = g.night, big = half < 0 ? 1 : 1.95;
      brick.forEach((b, n) => {
        const i = BD + n; if (half >= 0 && b.k % 2 !== half) return;      // two houses: each gets every other brick, twice as wide
        const u = half < 0 ? b.u : b.u + (half ? -.5 : .5) * b.w; let x = u, y = b.y, z = 0, sx = b.w * .95 * big, sy = b.h * .94, sz = .16, col = PLASTER, gl = 0, dim = .9 + .12 * hash(n), zz = 0, hid = false;
        if (b.win) { col = night > .3 ? WARM : SKYB; gl = night * .9; dim = 1; }
        switch (b.f) {
          case 'f': zz = 3.55; z = 3.6 + b.y * sa; y = .05 + b.y * ca; { const t = sy; sy = t * ca + .16 * sa; sz = .16 * ca + t * sa; } break;
          case 'b': zz = -3.55; z = -3.62 * (1 + e * .95) - e * .5; x = u * (1 + e * .1); break;
          case 'r': case 'l': x = (b.f === 'r' ? 4.6 : -4.6); zz = z = u; sz = sx; sx = .16; y = b.y - sink; hid = y < -.1; break;
          case 'gr': case 'gl': x = (b.f === 'gr' ? 4.6 : -4.6) * (1 + e * .5); zz = z = u; sz = sx; sx = .16; y = b.y + lift; col = b.win ? col : WOOD; break;
          default: zz = z = (b.f === 'rf' ? 1 : -1) * (3.95 - b.v * 3.95); y = WH + b.v * 2.62 + lift; sy = .2; sz = b.h * .98; col = ROOF;
        }
        const gone = cut && (b.f === 'f' || b.f === 'b' || b.f[0] === 'r' && b.f[1] ? cut(u, b.f[0] === 'r' && b.f[1] ? WH + .1 + b.v * 2.62 : b.y, zz) : cut(b.f[b.f.length - 1] === 'r' ? 4.6 : -4.6, b.y, u));
        if (hid || gone) Z.hide(i, x * S + ox, Math.max(0, y) * S + oy, z * S + oz);
        else Z.set(i, x * S + ox, y * S + oy, z * S + oz, sx * S, sy * S, sz * S, col, gl, dim);
      });
    }
    function garden(Z, g) {
      const cold = at(g.w.To, g.t) < 0, G = BD + brick.length, drive = g.m.ev;
      ground.forEach((q, n) => { const k = hash(n * 3.1), road = Math.abs(q.x) < 4.5 && Math.abs(q.z) < 3.5 || drive && Math.abs(q.x - 7.6) < 1.7 && q.z > 3.4 || Math.abs(q.x - 2.6) < .7 && q.z > 3.4;
        Z.set(G + n, q.x, -.12 + (road ? 0 : k * .04), q.z, q.s * .97, .22, q.s * .97, road ? PATH : cold ? SNOW : k > .5 ? GRASS : GRASS2, 0, .85 + k * .2); });
      trees.forEach((q, n) => Z.set(G + ground.length + n, q.x, q.y, q.z, q.s, q.s, q.s, q.c ? WOOD : cold && n % 3 === 0 ? SNOW : LEAF, 0, .8 + .35 * hash(n), n));
      for (let n = G + ground.length + trees.length; n < BF; n++) Z.hide(n, 0, -1, 0);
    }
    // a table top of the same grains that were wall and grass a moment ago
    function plate(Z, x0, x1, z0, z1, y, tone) {
      const w = x1 - x0, d = z1 - z0, nx = Math.max(1, Math.floor(Math.sqrt(ND * w / d))), nz = Math.floor(ND / nx);
      for (let n = 0; n < ND; n++) { const ix = n % nx, iz = (n / nx) | 0, u = (ix + .5) / nx, v = (iz + .5) / nz, i = BD + n; if (iz >= nz) { Z.hide(i, 0, y, 0); continue; } Z.set(i, x0 + u * w, y, z0 + v * d, w / nx * .98, .14, d / nz * .98, tone && tone(u, v) ? PLATE : PLATE2, 0, 1); }
    }
    const bands = (g, h) => Math.floor(hod(g, clamp(h, 0, H - 1)) / 6) % 2;
    const ring = (Z, R, y, th, colf) => { for (let n = 0; n < ND; n++) { const k = n % 3, m = (n / 3) | 0, a = m / (ND / 3) * PI2; Z.set(BD + n, Math.sin(a) * (R + k * .16), y + (k - 1) * .05, Math.cos(a) * (R + k * .16), .16, th, R * PI2 / (ND / 3) * 1.05, colf(m / (ND / 3)), 0, 1, a + Math.PI / 2); } };
    const layerCol = (g, kwh) => { const q = g.led && X.layerAt(g.led, g.t, kwh); return !q ? CC[2] : q.sun ? CC[1] : pc(q.p); };

    function devices(Z, g, m) {
      const n = NC, t = g.t, hh = hour(g), P = power(g), ax = aside(g), e = g.D.ev_charge || {}, away = m.ev && e.connected === false && !(m.ev[hh] > .1), pct = evPct(g);
      const put = (c, list, p, f) => { for (let k = 0; k < n; k++) { const i = BC + c * n + k, b = list[k]; if (!b || !g.series[c] && c !== 6) Z.hide(i, p[0], p[1], p[2]); else f(i, b, k); } };
      put(3, CARV, DEV[3], (i, b) => { const fl = pct !== null && (b.x + 2.05) / 4.1 < pct / 100; if (away) Z.hide(i, 7.6, .3, 13); else Z.set(i, 7.6 + ax * .6 + b.z, b.y - .02, 5.9 + b.x, b.c * .96, b.b * .96, b.a * .96, b.t === 'w' ? DARK : b.t === 'g' ? SKYB : CC[3], b.t === 'b' && fl ? (P[3] < -.1 ? .55 : .15) : 0, b.t === 'b' && !fl ? .45 : 1); });
      put(0, PYL, [-9.6, 0, -7.4], (i, b) => Z.set(i, -9.6 + b.x, b.y, -7.4 + b.z, b.a, b.b, b.c, CC[0], Math.min(.6, Math.abs(P[0]) * .06), .9));
      put(6, FUR, [3, 0, 0], (i, b, k) => { const c = rc(b.t, g.e), o = rc(b.t, 0), K = ROOMS[b.t].kind; if (g.gone && g.gone(b.x, b.y + .1 + ROOMS[b.t].fl * 2.7, b.z, b.t)) Z.hide(i, c[0], c[1], c[2]); else Z.set(i, b.x + c[0] - o[0], b.y + c[1], b.z + c[2] - o[2], b.a * .97, b.b * .97, b.c * .97, FCOL[K], K === 'kitchen' ? .08 + Math.min(.5, -P[6] * .4) : 0, .85 + .15 * hash(k)); });
      for (let k = 0; k < n; k++) {
        let i = BC + 2 * n + k;
        if (!m.soc) Z.hide(i, ...DEV[2]); else { const per = n / 16, l = (k / per) | 0, q = k % per, nx = per === 48 ? 8 : 6, ix = q % nx, iz = (q / nx) | 0, soc = socOf(g) / g.cap * 16, on = l + .5 < soc; Z.set(i, 6.1 + ax + (ix + .5) * 1.4 / nx, .14 + l * .15, -1.6 + (iz + .5) * 1.1 / (per / nx), 1.4 / nx * .93, .12, 1.1 / (per / nx) * .93, on ? layerCol(g, (l + .5) / 16 * g.cap) : DARK, on ? .16 + Math.min(.4, Math.abs(P[2]) * .12) : 0, on ? 1 : .8); }
        i = BC + 5 * n + k; if (!m.tank) Z.hide(i, ...DEV[5]); else { const l = (k / 32) | 0, LL = n / 32, a = (k % 32) / 32 * PI2, T = isNow(g) && num(g.now.tank) ? g.now.tank : at(m.tank, t); Z.set(i, 6.7 + ax + Math.cos(a) * .48, .15 + l * 2 / LL, 1.4 + Math.sin(a) * .48, .11, 2 / LL * .93, .1, tc(13 + (T - 25) / 40 * 9.5), .08, .92 + .08 * hash(k), -a); }
        i = BC + 4 * n + k; if (!m.hp) Z.hide(i, ...DEV[4]); else { const b = HPU[k]; if (b) Z.set(i, 8.7 + ax + b.x, b.y, -3.4 + b.z, b.a * .97, b.b * .97, b.c * .97, PLASTER, 0, .95); }
        i = BC + n + k; { const nx = 32, ny = n / nx, ix = k % nx, iy = (k / nx) | 0, v = .1 + (iy + .5) / ny * .8, lit = m.pv && (ix % 8 + .5) / 8 < P[1] / g.mx[1]; const px = -3.9 + (ix + .5 + Math.floor(ix / 8) * .5) * 7.8 / 33.5; if (!m.pv || g.gone && g.gone(px, WH + .15 + v * 2.62, 3.95 - v * 3.95)) Z.hide(i, px, TOP + 1 + g.e * LIFT, 4); else Z.set(i, px, WH + .15 + v * 2.62 + g.e * LIFT, 3.95 - v * 3.95 + .06, .22, .13, 3.1 / ny * .96, lit ? CC[1] : PANEL, lit ? .5 : 0); }
      }
    }
    // a boiler has no fan but a window: a flame for gas, a glowing element or exchanger for the others, brighter when it gives more
    function glow(Z, g, dt) {
      const a = HPU.length, m = NC - a, p = -power(g)[4], on = p > .06, gas = FLAME === 'gas_boiler', rows = Math.max(3, Math.round(Math.sqrt(m))), per = Math.ceil(m / rows); g.turn = (g.turn || 0) + (g.calm ? 0 : dt * 5);
      for (let k = 0; k < m; k++) { const r = (k / per) | 0, v = (r + .5) / rows, u = ((k % per) + .5) / per * 2 - 1, wide = gas ? .3 * Math.sin(Math.PI * Math.pow(1 - v, .7)) : .34, sway = gas && on ? Math.sin(g.turn + v * 5) * .05 * v : 0, y = gas ? 1 + v * (on ? .85 : .3) : 1.05 + v * .6, lit = gas ? on : on && (r % 2 === 0);
        Z.set(BC + 4 * NC + a + k, 8.7 + aside(g) + u * wide + sway, y, -3.27, .62 / per + .02, .85 / rows + .02, .05, lit ? gas ? v < .35 ? CC[1] : CC[4] : CC[4] : DARK, lit ? clamp(.45 + p * .06, .45, .95) : 0); }
    }
    // the grains that are not in the casing are the fan; its speed follows the power
    function fan(Z, g, dt) {
      if (!g.m.hp) return; if (FLAME) return glow(Z, g, dt); const a = HPU.length, m = NC - a, p = -power(g)[4]; g.turn = (g.turn || 0) + (g.calm ? 0 : dt * (p > .06 ? 1.5 + p * 7 : 0));
      for (let k = a; k < NC; k++) { const f = k - a, rim = f % 2, u = (f >> 1) / (m / 2), an = rim ? u * PI2 : (f >> 1) % 4 * 1.5708 + g.turn, R = rim ? .52 : .08 + u * .4; Z.set(BC + 4 * NC + k, 8.7 + aside(g) + Math.cos(an) * R, .87 + Math.sin(an) * R, -3.24, rim ? .06 : .11, rim ? .06 : .11, .06, rim ? DARK : CC[4], rim ? 0 : clamp(p * .45, 0, .7)); }
    }
    const ringAt = h => { const a = -2.6 + (h + .5) / H * 5.9; return [Math.sin(a) * 11.4, a, Math.cos(a) * 11.4]; };
    function timeRing(Z, g) {
      const hh = hour(g), LL = KC / 2; if (!g.w.price) return hideC(Z, 7, 0, 0, 0);
      for (let h = 0; h < H; h++) { const [x, a, z] = ringAt(h), p = g.w.price[h], ht = pH(g, p) * 1.95, now = h === hh, kn = g.known[7][h]; for (let k = 0; k < KC; k++) { const l = (k / 2) | 0, s = (k % 2 - .5) * .56, i = iC(7, h, k); if (!kn && l) { Z.hide(i, x, 0, z); continue; } Z.set(i, x + Math.cos(a) * s, .02 + (kn ? (l + .5) * ht / LL : 0), z - Math.sin(a) * s, .54, kn ? ht / LL * .96 : .06, now ? .75 : .42, kn ? pc(p) : DIM, now ? .7 : 0, shade(h, .5), a); } }
    }
    // sun or moon at its real place; rain and snow only when the weather entity says so, and only for now
    function weatherGrains(Z, g, time, on) {
      const n1 = Math.round(NW * .3), q = sky(g, g.t), [sx, top, sz] = disc(g), wet = on && isNow(g) && !g.calm ? /snow|hail/.test(g.sky || '') ? 1 : /rain|pour/.test(g.sky || '') ? 2 : 0 : 0;
      for (let k = 0; k < n1; k++) { const i = BW + k, y = 1 - 2 * (k + .5) / n1, r = Math.sqrt(1 - y * y), f = k * 2.39996, R = q.day ? 1.1 : .75; if (on) Z.set(i, sx + Math.cos(f) * r * R, top + y * R, sz + Math.sin(f) * r * R, .3, .3, .3, q.day ? WARM : SNOW, q.day ? 1.6 : .7); else Z.hide(i, sx, top, sz); }
      for (let k = n1; k < NW; k++) { const i = BW + k, f = (hash(k) + time * (wet === 2 ? .8 : .09) * (.7 + .6 * hash(k + .2))) % 1, x = (hash(k + .7) - .5) * 27 + (wet === 1 ? Math.sin(time * .5 + k) * .5 : 0), z = (hash(k + .4) - .5) * 27, o = i * 11; if (!wet) { Z.hide(i, x, 12, z); continue; }
        const y = 13 - f * 13; if (y > Z.X[o + 1] + 5) { Z.set(i, x, y, z, 0, 0, 0, SNOW); Z.jump(i); } if (wet === 2) Z.set(i, x, y, z, .035, .5, .035, RAIN, .25, 1); else Z.set(i, x, y, z, .09, .09, .09, SNOW, .3, 1, time + k); }
    }
    // flows: a fixed group of grains per path; how many show and how fast they go follows the power
    function streams(Z, paths, time, calm) {
      const P = paths.length || 1, S = Math.floor(NF / P), settled = Z.age > 1.1;
      for (let n = 0; n < NF; n++) {
        const p = (n / S) | 0, i = BF + n, q = paths[p]; if (!q || p >= P) { Z.hide(i, (hash(n) - .5) * 24, hash(n + .3) * 9, (hash(n + .6) - .5) * 18); continue; }
        const j = n % S, u = (j * .61803 + (calm ? 0 : time * q.v)) % 1, a = q.a, b = q.b, s = (hash(n) - .5) * q.w, s2 = (hash(n + .5) - .5) * q.w;
        const o = i * 11; let x, y, z; if (q.f) { [x, y, z] = q.f(u); if (q.side) { const c = q.side(u), v = s2 / .3 * q.h; x += c[0] * v; y += c[1] * v; z += c[2] * v; if (c[1] > .5) z += q.w * .5; else y += .14; } else { y += s2 * 2 * q.h; z += q.w * .5; } } else { y = a[1] + (b[1] - a[1]) * u + 4 * q.up * u * (1 - u) + s2; x = a[0] + (b[0] - a[0]) * u + s; z = a[2] + (b[2] - a[2]) * u + s; }
        if (j >= Math.min(S, q.n)) { Z.hide(i, x, y, z); continue; }
        const sz = q.s * Math.min(1, Math.min(u, 1 - u) * 9);
        if (settled && u < .1 && Math.hypot(Z.X[o] - x, Z.X[o + 1] - y, Z.X[o + 2] - z) > 1.2) { Z.set(i, x, y, z, 0, 0, 0, q.c); Z.jump(i); }
        Z.set(i, x, y, z, sz, sz, sz, q.c, q.g ?? .5, 1, time * 1.5 + n);
      }
    }
    const path = (a, b, n, c, o = {}) => ({ a, b, n: Math.max(0, Math.round(n)), c, up: .6, v: .22, w: .22, s: .13, ...o }), swap = (a, b, x, n, c, o) => x >= 0 ? path(a, b, n, c, o) : path(b, a, n, c, o);
    // heat between rooms and to outside: measured flow right now, otherwise the learned model (W/K times the difference)
    const dT = (ua, a, b) => num(a) && num(b) ? ua * (a - b) : 0, flowAB = (g, e) => isNow(g) && e.flow !== null ? e.flow : dT(e.ua, tempIn(g, g.m, e.i), tempIn(g, g.m, e.j)), flowOut = (g, r) => isNow(g) && g.out[r].flow !== null ? g.out[r].flow : dT(g.out[r].ua, tempIn(g, g.m, r), at(g.w.To, g.t));
    function heatPaths(g, pos, out, src, k = 1, o = {}) {
      const hh = hour(g), P = [], now = isNow(g), To = at(g.w.To, g.t);
      for (const e of g.edges) { const W = flowAB(g, e); P.push(swap(pos(e.i), pos(e.j), W, 2 + Math.abs(W) / 1.8 * k, tc(Math.max(temp(g, e.i), temp(g, e.j)) + .6), { s: .12, ...o })); }
      for (let r = 0; r < NR; r++) { const W = flowOut(g, r); P.push(swap(pos(r), out(r), W, Math.min(90, Math.abs(W) / 5) * k, oc(To), { s: .1, v: .16, ...o })); }
      for (let r = 0; r < NR; r++) if (ROOMS[r].ctrl) { const W = now && num(ROOMS[r].inputs.radiator) ? ROOMS[r].inputs.radiator : g.m.hp && g.m.hp[hh] > .06 ? g.m.dem[r][hh] * 700 : 0; P.push(path(src, pos(r), Math.min(90, W / 12) * k, CC[4], { up: .9, s: .14, v: .3, g: .8, ...o })); }
      return P;
    }
    const EL = [0, 1, 2, 3, 4, 6].filter(c => g0.series[c] && (c !== 4 || !g0.burns));                   // the devices electricity runs through
    // gas and heat from the street come in along the ground
    const FUEL = { gas: L('Gas', 'Gas'), heat: L('Warmte van buiten', 'Heat from the street') }[g0.src.carrier] || '', fuelPath = (g, to) => { const p = g.burns && g.m.hp ? -power(g)[4] : 0; return p > .06 ? [path([to[0] + 5, .1, to[2] - 1], [to[0], .5, to[2]], Math.min(90, 6 + p * 9), CC[4], { up: .05, v: .3, g: .8, s: .13 })] : []; };
    const elecPaths = (g, at0, hub, k = 1, o = {}) => { const v = power(g); return EL.map(c => swap(at0(c), hub, v[c], Math.abs(v[c]) < .02 ? 0 : Math.min(120, 3 + Math.abs(v[c]) * 15) * k, CC[c], { up: 1.1, v: .34, g: .9, s: .15, ...o })); };
    const roomLabel = (g, r, p, big) => ({ id: 'r' + r, p, a: ROOMS[r].name, b: deg(temp(g, r)), pick: { g: 'R', a: r }, big });
    const SPAN = X.W ? ['de hele missie', 'the whole mission'] : ['48 uur', '48 hours'];
    const MID = (H - 1) / 2, U = 24.96 / H;      // the middle of the window, and an hour in the city of the whole plan
    const hourMarks = (g, x, y, z) => (X.W ? Array.from({ length: Math.ceil(H / 12) }, (_, i) => i * 12).filter(h => X.W.measured || Math.abs(h - g.tn) > 2.5) : [0, 6, 18, 24, 30, 36, 42]).map(h => ({ id: 'h' + h, p: [x(h), y, z], a: clock(g, h), soft: 1 })).concat(X.W && X.W.measured ? [] : [{ id: 'hn', p: [x(g.tn - .5), y, z], a: L('nu', 'now') }]);
    const defTip = (g, q) => {
      if (q.g === 'R') { const m = g.m, r = ROOMS[q.a], T = m.T[q.a][q.h], now = isNow(g) && q.h === hour(g); if (!m.kT[q.a][q.h]) return [`${r.name}, ${when(g, q.h)}`, L('geen meting', 'no reading')]; const w = m.P[q.a] && m.P[q.a][q.h]; return [`${r.name}, ${now ? L('nu', 'now') : when(g, q.h)}`, `${nl(now ? temp(g, q.a) : T)} °C` + (r.ctrl ? w ? `, ${L('ingesteld', 'set to')} ${nl(w)} °C` : '' : L(', niet geregeld', ', not controlled')), r.ctrl ? (m.dem[q.a][q.h] > .05 ? L('vraagt warmte', 'asks for heat') : L('warm genoeg', 'warm enough')) : '']; }
      if (q.g === 'C' && g.series[q.a]) return [`${CAR[q.a]}, ${isNow(g) && q.h === hour(g) ? L('nu', 'now') : when(g, q.h)}`, carrierText(g, q.a, q.h), q.h < X.NOW || X.W && X.W.measured ? L('gemeten', 'measured') : q.h > X.NOW ? L('gepland', 'planned') : ''];
    };
    const PAN = g => [...ROOMS.map((_, r) => ['R', r]), ...g.cars.map(c => ['C', c])];
    const norm = (g, c, h) => { const v = g.series[c][h]; return c === 5 ? clamp((v - 15) / 50, 0, 1) : c === 7 ? pH(g, v) : Math.abs(v) / g.mx[c]; };
    const cLit = (g, c, h) => c === 7 ? pc(g.w.price[h]) : c === 5 ? tc(13 + (g.m.tank[h] - 25) / 40 * 9.5) : CC[c];

    // ---------- the views
    const plat = {
      id: 'plat', name: L('Plat', 'Flat'), sky: ['#2b6165', '#17393c'], text: L(`Het gewone dashboard: elke kamer en elk apparaat als grafiek van ${SPAN[0]}. Alles wat hierna komt is met dezelfde korrels gebouwd.`, `The ordinary dashboard: every room and device as a chart of ${SPAN[1]}. Everything after this is built from the same grains.`),
      grid(g) { const n = PAN(g).length; const c = g.tall ? 2 : n < 4 ? n : Math.max(2, Math.ceil(Math.sqrt(n * .95))); return [c, Math.ceil(n / c)]; },
      cell(g, n) { const [c, r] = this.grid(g); return [(n % c - (c - 1) / 2) * 6.5, ((r - 1) / 2 - ((n / c) | 0)) * 3.85]; },
      top: 206, cam(g) { const [c, r] = this.grid(g), w = c * 3.25, h = r * 1.925; return { yaw: 0, pitch: 0, pts: box([-w, w, -h + .3, h + .1, 0, 0]) }; },
      lay(g, Z) {
        const hh = hour(g), m = g.m, L1 = PAN(g), per = Math.floor(ND / L1.length); for (let c = 0; c < 8; c++) if (!g.series[c]) hideC(Z, c, 0, 0, -1);
        L1.forEach(([kind, a], n) => {
          const [cx, cy] = this.cell(g, n), room = kind === 'R', K = room ? KR : KC, sp = (g.tr[1] - g.tr[0]) / K;
          for (let h = 0; h < H; h++) for (let k = 0; k < K; k++) {
            const x = cx - 2.8 + (h + .5) / H * 5.6, y = cy - 1.4 + (k + .5) / K * 2.8, now = h === hh; let on, col, ws = 0, neg = 0;
            if (room) { const T = m.T[a][h], l = tl(g, k, K); on = m.kT[a][h] && T >= l - sp / 2; ws = m.P[a] && Math.abs(l - m.P[a][h]) <= sp / 2; col = tc(T); } else { on = g.known[a][h] && norm(g, a, h) * K >= k + .5; col = cLit(g, a, h); neg = g.series[a][h] < 0; }
            Z.set(room ? iR(a, h, k) : iC(a, h, k), x, y, .12 + (now && on ? .1 : 0), 5.6 / H * (on ? .92 : .25), 2.8 / K * (on ? .94 : .25), on ? .22 : .05, on ? col : ws ? WHITE : DIM, on ? (now ? .45 : .05) : ws ? .3 : 0, on ? Math.min(shade(h, .6), neg ? .55 : 1) : 1);
          }
          const nx = Math.max(1, Math.round(Math.sqrt(per * 2))), nz = Math.floor(per / nx);
          for (let k = 0; k < per; k++) { const ix = k % nx, iz = (k / nx) | 0, i = BD + n * per + k; if (iz >= nz) Z.hide(i, cx, cy, 0); else Z.set(i, cx - 3 + (ix + .5) * 6 / nx, cy - 1.55 + (iz + .5) * 3.1 / nz, -.1, 6 / nx, 3.1 / nz, .16, PLATE2, 0, .8); }
        });
        for (let i = BD + per * L1.length; i < BF; i++) Z.hide(i, 0, 0, 0);
      },
      labels(g) { return PAN(g).map(([k, a], n) => { const [x, y] = this.cell(g, n), room = k === 'R'; return { id: 'p' + n, p: [x - 3, y + 1.75, .3], a: room ? ROOMS[a].name : CAR[a], b: g.tall ? '' : room ? deg(temp(g, a)) : carrierText(g, a, hour(g)).split(', ')[0], left: 1, pick: { g: k, a } }; }); },
    };
    const huis = {
      id: 'huis', name: L('Huis', 'House'), house: 1, left: 170, text: L('Vloer: temperatuur nu. Achterwand: 48 uur temperatuur met de wens als witte lijn. Ring: de stroomprijs per uur. Schijnt de zon, dan zie je haar stroom op het dak en haar warmte in elke kamer. Tik een kamer aan om hem uit te vouwen.', 'Floor: temperature now. Back wall: 48 hours of temperature with the setpoint as a white line. Ring: the power price per hour. When the sun shines you see its power on the roof and its heat in every room. Tap a room to unfold it.'),
      cam: g => ({ yaw: .52, pitch: .5, pts: [...circle(12, 0), ...box([-5, 5, 5, TOP + .1 + g.e * LIFT, -3, 3])] }),
      open: g => clamp(Math.max(g.e * 5 - .4, g.cut * 6 - .1), 0, 1),
      // the light itself: from the sun to the roof and, once the house is open, to the lit part of every floor
      beams(g) {
        const P = patches(g), s = sunny(g), A = disc(g), out = [], q = sky(g, g.t); if (!q.day) return out;
        if (g.m.pv && s > .01 && !roofGone(g)) { const y = v => WH + .22 + v * 2.62 + g.e * LIFT, z = v => 3.95 - v * 3.95; out.push({ a: A, r: .8, q: [[-3.9, y(.12), z(.12)], [3.9, y(.12), z(.12)], [3.9, y(.88), z(.88)], [-3.9, y(.88), z(.88)]], o: .05 + .16 * s }); }
        if (P) P.forEach((p, r) => { if (!p) return; const c = rc(r, g.e), at1 = (x, z) => [c[0] + p.x + x + z * p.k, c[1] + .12, c[2] + p.z + z]; if (patchGone(g, r, p)) return; out.push({ a: A, r: .5, q: [at1(-p.a, p.b), at1(p.a, p.b), at1(p.a, -p.b), at1(-p.a, -p.b)], o: this.open(g) * (.05 + .13 * p.I) }); });
        return out; },
      sunPaths(g) {
        const P = patches(g), s = power(g)[1], A = disc(g), out = []; if (!sky(g, g.t).day) return out;
        if (g.m.pv && s > .02 && !roofGone(g)) out.push(path(A, [0, WH + 1.7 + g.e * LIFT, 1.9], Math.min(110, 4 + s * 26), SUNLIT, { up: 0, w: 1.6, s: .12, v: .42, g: 1 }));
        if (P && this.open(g) > .5) P.forEach((p, r) => { if (!p || patchGone(g, r, p)) return; const c = rc(r, g.e), f = [c[0] + p.x, c[1] + .15, c[2] + p.z], n = Math.min(70, 3 + p.W / 9);
          out.push(path(A, f, n, SUNLIT, { up: 0, w: p.a * .9, s: .1, v: .42, g: 1 }), path(f, [c[0] + p.x * .4, c[1] + 2.1, c[2]], n * .8, tc(24.5), { up: 0, w: p.a * 1.7, s: .13, v: .3, g: .75 })); });      // light in, warmth up
        return out; },
      lay(g, Z) { g.gone = cutter(g); rooms(Z, g, g.m, { e: g.e, cut: g.gone, sun: patches(g) }); shell(Z, g, { e: g.e, cut: g.gone }); garden(Z, g); devices(Z, g, g.m); timeRing(Z, g); },
      glass: g => ROOMS.map((q, r) => { const c = rc(r, g.e), h = 2.5; return { p: [c[0], c[1] + h / 2, c[2]], s: [q.x1 - q.x0 - .06, h, q.z1 - q.z0 - .06], o: Math.min(1, g.e * 4) * (g.cut < .02 ? 1 : .25), c: tempHex(temp(g, r)) }; }),
      paths(g) { const e = g.e, pos = r => { const c = rc(r, e); return [c[0], c[1] + 1, c[2]]; }, out = r => { const c = rc(r, e), s = c[0] < 0 ? -1 : 1; return [c[0] + s * (4.6 + e), c[1] + 2.1, c[2] - .5]; }, kit = Math.max(0, ROOMS.findIndex(q => q.kind === 'kitchen'));
        const big = 1 + clamp((e - .3) * 1.3, 0, .8), heat = heatPaths(g, pos, out, far(g, [8.7, 1, -3.4]), Math.min(1, .15 + e * 2.4)); heat.forEach(q => { q.n = Math.round(q.n * big); q.s *= .8 + .25 * big; });
        return [...this.sunPaths(g), ...heat, ...fuelPath(g, far(g, DEV[4])), ...this.around(g), ...elecPaths(g, c => c === 1 ? [2.6, WH + 1.3 + e * LIFT, 2.4] : c === 6 ? pos(kit) : c ? far(g, DEV[c]) : DEV[c], far(g, HUB))]; },
      // with the rooms apart you see what goes through roof, ground and fresh air too
      around(g) {
        const e = g.e; if (e < .25) return []; const B = balance(g), out = [], k = Math.min(1, (e - .2) * 2.2), To = at(g.w.To, g.t), n = W => Math.min(70, 1 + Math.abs(W) / 4) * k;
        ROOMS.forEach((q, r) => { const c = rc(r, e), v = B.R[r], d = (q.z1 - q.z0) / 2, T = tc(temp(g, r)), side = c[0] < 0 ? -1 : 1;
          if (Math.abs(v.roof) > 3) out.push(swap([c[0], c[1] + 1.9, c[2]], [c[0] * .8, WH + .5 + e * LIFT, c[2] * .55], -v.roof, n(v.roof), T, { up: 0, w: (q.x1 - q.x0) * .7, s: .12, v: .28 }));
          if (Math.abs(v.ground) > 3) out.push(swap([c[0], c[1] - .1, c[2]], [c[0], 0, c[2]], -v.ground, n(v.ground), T, { up: 0, w: (q.x1 - q.x0) * .7, s: .11, v: .3 }));
          if (Math.abs(v.vent) > 3) out.push(swap([c[0] + side * .6, c[1] + 1.7, c[2] - d * .6], [c[0] + side * 1.6, c[1] + 3.1, c[2] - d - 2.6], -v.vent, n(v.vent), v.vent < 0 ? T : oc(To), { up: .35, w: .5, s: .1, v: .26 })); });
        return out; },
      // the exchange in watts, between rooms and through roof and ground
      between(g) {
        if (g.e < .5) return []; const B = balance(g), Q = [], pos = r => { const c = rc(r, g.e); return [c[0], c[1] + 1, c[2]]; }, mid = (a, b) => a.map((v, i) => (v + b[i]) / 2 + (i === 1 ? .75 : 0));
        [...B.near].filter(q => Math.abs(q.w) >= 12).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, g.tall ? 3 : 7).forEach(q => Q.push({ id: 'tu' + q.i + '_' + q.j, p: mid(pos(q.i), pos(q.j)), a: '', b: watt(Math.abs(q.w) / 1000), soft: .5 }));
        const s = k => B.tot[k].out - B.tot[k].in, top = Math.max(...ROOMS.map((_, r) => rc(r, g.e)[1])), one = (k, p, a, b) => { if (Math.abs(s(k)) >= 12) Q.push({ id: 'to' + k, p, a: s(k) > 0 ? a : b, b: watt(Math.abs(s(k)) / 1000), soft: .6 }); };
        one('roof', [-1.4, (top + 2 + WH + g.e * LIFT) / 2, 1], L('naar het dak', 'to the roof'), L('van het dak', 'from the roof')); one('ground', [-1.4, .5, 1], L('naar de grond', 'to the ground'), L('uit de grond', 'from the ground')); return Q; },
      labels(g) { const m = g.m, h = hour(g), P = power(g), Q = ROOMS.map((q, r) => { const c = rc(r, g.e), [nx, nz] = SIDES[g.side || 0]; return roomLabel(g, r, [c[0] + nx * ((q.x1 - q.x0) / 2 - .1), c[1] + .25, c[2] + nz * ((q.z1 - q.z0) / 2 - .1)]); }); if (g.e < .1 && g.cut < .02) Q.length = 0;
        const d = (c, p, t, a = CAR[c]) => g.series[c] && Q.push({ id: 'd' + c, p, a, b: t, pick: { g: 'C', a: c }, soft: 1 });
        const F = p => far(g, p); d(2, F([6.8, 2.9, -1]), m.soc ? `${nl(socOf(g) / g.cap * 100, 0)}%` : ''); d(4, F([8.7, 2, -3.4]), watt(-P[4])); d(5, F([6.7, 2.6, 1.4]), m.tank ? deg(isNow(g) && num(g.now.tank) ? g.now.tank : at(m.tank, g.t), 0) : ''); d(0, [-9.6, 7.4, -7.4], watt(Math.abs(P[0])), P[0] < -.005 ? L('Net, levert terug', 'Grid, exporting') : P[0] > .005 ? L('Net, koopt', 'Grid, buying') : CAR[0]); d(1, [0, TOP + .5 + g.e * LIFT, 0], watt(P[1]), P[1] > .005 ? L('Zon op het dak, stroom', 'Sun on the roof, power') : CAR[1]);
        const S = patches(g); if (S && this.open(g) > .5) { const A = disc(g), tot = S.reduce((s, p) => s + (p ? p.W : 0), 0); Q.push({ id: 'zon', p: [A[0], A[1] - 1.7, A[2]], a: L('Zon door de ramen, warmte', 'Sun through the windows, heat'), b: watt(tot / 1000), soft: 1 });
          S.forEach((p, r) => { if (!p || p.W < 25 || patchGone(g, r, p)) return; const c = rc(r, g.e); Q.push({ id: 'zr' + r, p: [c[0] + p.x, c[1] + .9, c[2] + p.z], a: L('zon', 'sun'), b: watt(p.W / 1000), soft: 1 }); }); }
        const pct = evPct(g); d(3, [7.6 + g.e * .6, 1.8, 6], P[3] < -.05 ? L('laadt ', 'charging ') + watt(-P[3]) : pct !== null ? nl(pct, 0) + '%' : '');
        if (g.attic !== null && isNow(g) && g.e > .1) Q.push({ id: 'da', p: [-3, WH + 1.2 + g.e * LIFT, 3], a: L('Zolder', 'Attic'), b: deg(g.attic), soft: 1 });
        if (g.w.price) { for (const q of [4, 20, 30, 42]) { const p = ringAt(q); Q.push({ id: 'q' + q, p: [p[0] * 1.06, pH(g, g.w.price[q]) * 1.95 + .5, p[2] * 1.06], a: clock(g, q), soft: 1 }); } const p = ringAt(h); Q.push({ id: 'qn', p: [p[0], pH(g, g.w.price[h]) * 1.95 + .6, p[2]], a: CAR[7], b: eur(g.w.price[h]), pick: { g: 'C', a: 7 } }); }
        Q.push(...this.between(g)); return Q; },
    };
    const tijd = {
      id: 'tijd', name: L('Tijd', 'Time'), sky: ['#2e6a6b', '#183c3e'], text: L('Het hele plan als stad: elke straat is een kamer of apparaat, elk blok een uur. Tik een straat aan om hem naar voren te halen.', 'The whole plan as a city: every street is a room or device, every block an hour. Tap a street to bring it forward.'),
      row(g, n) { const T = PAN(g).length, gap = .9, s = Math.min(1.28, (20.8 - gap) / Math.max(1, T - 1)); return -(s * (T - 1) + gap) / 2 + n * s + (n >= NR ? gap : 0); },
      top: 150, cam(g) { const z = Math.max(5, -this.row(g, 0) + .6); return g.sel ? { yaw: 0, pitch: .2, pts: box([-14, 14, -.6, 7.4, 8, 10.6]) } : { yaw: -.42, pitch: .68, pts: box([-14.6, 14.6, 0, 1, -z, z]) }; },
      lay(g, Z) {
        const m = g.m, hh = hour(g), any = !!g.sel; for (let c = 0; c < 8; c++) if (!g.series[c]) hideC(Z, c, 0, 0, 0);
        PAN(g).forEach(([kind, a], n) => {
          const room = kind === 'R', K = room ? KR : KC, LL0 = K / 2, big = any && g.sel.g === kind && g.sel.a === a, on = !any || big, z = big ? 9.6 : this.row(g, n), sc = 6.6 / (g.tr[1] - g.tr[0]);
          for (let h = 0; h < H; h++) { const kn = room ? m.kT[a][h] : g.known[a][h], v = room ? (m.T[a][h] - g.tr[0]) * sc : norm(g, a, h) * 6, ht = kn ? Math.max(.03, v * (big ? 1 : on ? (room ? .42 : .38) : .03)) : .03, now = h === hh, heat = room ? m.dem[a][h] * (m.hp && m.hp[h] > .06 ? 1 : 0) : 0, wy = room && m.P[a] ? (m.P[a][h] - g.tr[0]) * sc : -1, neg = !room && g.series[a][h] < 0;
            for (let k = 0; k < K; k++) { const l = (k / 2) | 0, i = room ? iR(a, h, k) : iC(a, h, k), top = l === LL0 - 1;
              if (big && wy > 0 && top) { Z.set(i, (h - MID) * U, wy + .02, z + (k % 2 - .5) * .4 + .1, U * .96, .05, .34, WHITE, .35); continue; }
              const LL = big && wy > 0 ? LL0 - 1 : LL0; if (!kn && l) { Z.hide(i, (h - MID) * U, 0, z); continue; } Z.set(i, (h - MID) * U, .05 + (l + .5) * ht / (kn ? LL : 1), z + (k % 2 - .5) * .44, big ? U : U * .9, ht / (kn ? LL : 1) * .96, .42, !kn ? DIM : room ? tc(m.T[a][h]) : cLit(g, a, h), kn ? (now ? .4 : 0) + (heat > .05 && l >= LL - 3 ? heat * .5 : 0) : 0, shade(h, .62) * (neg ? .55 : 1) * (on ? 1 : .55)); } }
        });
        const e = Math.max(5, -this.row(g, 0) + .9); plate(Z, -13, 13, -e, any ? 11.2 : e, -.08, u => bands(g, (u * 26 - (26 - H * U) / 2) / U));
      },
      sheet(g) { const e = Math.max(5, -this.row(g, 0) + .9); return { p: [(g.t - H / 2) * U, 1.8, g.sel ? 9.6 : 0], s: [.05, 3.6, g.sel ? 1.4 : e * 2], o: .14 }; },
      labels(g) {
        if (g.sel) { const r = g.sel.g === 'R', sc = 6.6 / (g.tr[1] - g.tr[0]), ys = [14, 16, 18, 20, 22, 24, 26].filter(T => T > g.tr[0] && T < g.tr[1]); return [{ id: 'st', p: [-13, 7.1, 9.6], left: 1, big: 1, a: r ? ROOMS[g.sel.a].name : CAR[g.sel.a], b: r ? deg(temp(g, g.sel.a)) : carrierText(g, g.sel.a, hour(g)) }, ...hourMarks(g, h => (h - MID) * U, -.5, 10.3), ...(r ? ys.map(T => ({ id: 'y' + T, p: [-13.1, (T - g.tr[0]) * sc, 9.6], a: T + '°', soft: 1 })) : [])]; }
        return [...PAN(g).map(([k, a], n) => ({ id: 's' + n, p: [n % 2 ? -13.2 : 13.1, .2, this.row(g, n)], left: 1 - n % 2, right: n % 2, a: k === 'R' ? ROOMS[a].name : CAR[a], pick: { g: k, a } })), ...hourMarks(g, h => (h - MID) * U, .2, Math.max(5, -this.row(g, 0) + 1.5))]; },
    };
    const angle = c => -2.3 + EL.indexOf(c) / Math.max(1, EL.length) * PI2;
    const stroom = {
      id: 'stroom', name: L('Stroom', 'Power'), left: 250, need: () => EL.length > 1, sky: ['#28595f', '#143338'], text: L('Elk apparaat draagt zijn eigen klok van 24 uur. ' + (X.W ? 'De binnenste kroon is de eerste dag, elke volgende dag ligt eromheen.' : 'De binnenste kroon loopt van 12 uur terug tot 12 uur vooruit, de buitenste is de dag erna.') + ' In het midden komt alles samen, met de stroomprijs eromheen.', 'Every device wears its own 24-hour clock. ' + (X.W ? 'The inner crown is the first day, every next day lies around it.' : 'The inner crown runs from 12 hours ago to 12 hours ahead, the outer one is the day after.') + ' Everything meets in the middle, with the power price around it.'),
      pos: c => { const a = angle(c); return [Math.sin(a) * 9.2, 0, Math.cos(a) * 9.2]; },
      cam(g) { return g.sel && g.sel.g === 'C' && EL.includes(g.sel.a) ? { yaw: angle(g.sel.a), pitch: .72, pts: box([-2.7, 2.7, 0, 2, -2.7, 2.7]).map(p => p.map((v, j) => v + this.pos(g.sel.a)[j])) } : { yaw: .25, pitch: .85, pts: circle(11.6, .4) }; },
      lay(g, Z) {
        rooms(Z, g, g.m, { S: .34, oy: .1 }); const hh = hour(g), LL = KC / 2;
        for (let c = 0; c < 8; c++) { if (!g.series[c] || c === 5 || c < 7 && !EL.includes(c)) { hideC(Z, c, 0, 0, 0); continue; } const [px, , pz] = c === 7 ? [0, 0, 0] : this.pos(c);
          for (let h = 0; h < H; h++) { const d = (hod(g, h) + .5) / 24 * PI2, lap = Math.floor(h / 24), R = c === 7 ? (H > 48 ? 3.5 : 4) + lap * (H > 48 ? .85 : .9) : (H > 48 ? 1.2 : 1.55) + lap * (H > 48 ? .65 : .75), ht = Math.max(.04, norm(g, c, h) * (c === 7 ? 1.5 : 1.7)), now = h === hh, w = R * PI2 / 24 * .9, kn = g.known[c][h];
            for (let k = 0; k < KC; k++) { const l = (k / 2) | 0, i = iC(c, h, k), rr = R + (k % 2 - .5) * .3; if (!kn && l) { Z.hide(i, px, 0, pz); continue; } Z.set(i, px + Math.sin(d) * rr, .05 + (kn ? (l + .5) * ht / LL : 0), pz - Math.cos(d) * rr, w, kn ? ht / LL * .96 : .05, .28, !kn ? DIM : c === 7 ? pc(g.w.price[h]) : CC[c], now ? .7 : .04, shade(h, .55) * (g.series[c][h] < 0 ? .6 : 1), -d); } } }
        const M = EL.length + 2, n1 = Math.floor(ND / M); for (let q = 0; q < M; q++) for (let k = 0; k < n1; k++) { const dev = q < EL.length, [px, , pz] = dev ? this.pos(EL[q]) : [0, 0, 0], a = k * 2.39996, f = Math.sqrt((k + .5) / n1), R = dev ? 2.75 * f : 5.5 * Math.sqrt((q - EL.length + (k + .5) / n1) / 2); Z.set(BD + q * n1 + k, px + Math.sin(a) * R, -.08, pz + Math.cos(a) * R, dev ? .22 : .3, .14, dev ? .22 : .3, dev ? PLATE : PLATE2, 0, .9, a); }
        for (let i = BD + n1 * M; i < BF; i++) Z.hide(i, 0, 0, 0);
      },
      paths(g) { return elecPaths(g, c => { const p = this.pos(c); return [p[0], .7, p[2]]; }, [0, 1.2, 0], 5, { up: 1.4, w: .5, s: .17 }); },
      labels(g) { const h = hour(g); return [...EL.map(c => { const p = this.pos(c), t = carrierText(g, c, h).split(', '); return { id: 'e' + c, p: [p[0], 1.6, p[2]], a: CAR[c], b: c === 2 ? t[1] || t[0] : t[0], pick: { g: 'C', a: c }, big: 1 }; }), ...(g.w.price ? [{ id: 'em', p: [0, 2.9, 0], a: CAR[7], b: eur(g.w.price[h]) }] : []), { id: 'e0', p: [0, 0, -5.9], a: '00:00', soft: 1 }, { id: 'e6', p: [5.9, 0, 0], a: '06:00', soft: 1 }, { id: 'e12', p: [0, 0, 5.9], a: '12:00', soft: 1 }, { id: 'e18', p: [-5.9, 0, 0], a: '18:00', soft: 1 }]; },
    };

    // ---------- the battery: a silo where every grain is a piece of energy with its own price tag, and seven days around it
    const SI = { R: 2.15, H: 6.2, z: 2.2 }, AR = 13.2, ARC = 1.92, PILE = [[-7.9, 1.2], [-4.8, 5.9], [4.8, 5.9], [7.9, 1.2]];   // grid in, sun in, used at home, sold
    const arena = c => { const a = -ARC + (c + .5) / 168 * 2 * ARC; return [Math.sin(a) * AR, a, 3 - Math.cos(a) * AR]; };
    const accu = {
      id: 'accu', name: L('Accu', 'Battery'), need: g => !!g.led && !!g.bw, sky: ['#2a5f5a', '#12302f'], silo: SI,
      text: L('Elke korrel is een vast stukje energie. Goud kwam van de zon, de andere kleur is de prijs die je betaalde. Laden valt er bovenin, ontladen loopt er onderuit: wat het eerst kwam, gaat er het eerst uit. Eromheen staat de geplande lading van zeven dagen.', 'Every grain is a fixed piece of energy. Gold came from the sun, any other colour is the price you paid. Charging falls in at the top, discharging runs out at the bottom: first in, first out. Around it stands the planned charge for seven days.'),
      top: 170, cam: () => ({ yaw: 0, pitch: .4, pts: [...Array.from({ length: 12 }, (_, k) => { const p = arena(k / 11 * 167); return [p[0], 5.6, p[2]]; }), [-10.8, 0, 7], [10.8, 0, 7], [0, 0, 7.4]] }),
      cell(g) { const s = Math.cbrt(SI.H * Math.PI * SI.R ** 2 * .92 * g.led.q / Math.max(g.cap, X.cumAt(g.m.soc, g.t))); return { s, n: Math.max(6, Math.floor(Math.PI * SI.R ** 2 * .92 / s / s)), np: Math.max(5, Math.floor(Math.PI * 1.8 ** 2 / s / s)) }; },
      lay(g, Z) {
        const D = g.led, t = g.t, { s, n, np } = this.cell(g), out = (X.cumAt(D.cout, t)) / D.q, come = [0, 0, 0], y0 = .12; g.pile = [0, 0, 0, 0]; g.worth = 0;
        for (let j = 0; j < D.n; j++) if (D.tin[j] <= t) come[D.src[j]]++;
        for (let j = 0; j < D.n; j++) {
          const i = BC + j, inn = D.tin[j] <= t, gone = D.tout[j] <= t, fresh = Math.min(Math.abs(t - D.tin[j]), Math.abs(t - D.tout[j])) < .5 ? .55 : 0; let x, y, z, col, dim = 1, R, k, nn;
          if (inn && !gone) { R = SI.R * .96; nn = n; k = j % n; y = y0 + Math.max(0, j + .5 - out) / n * s; [x, z] = [0, SI.z]; col = D.src[j] === 1 ? CC[1] : pc(D.pin[j]); }
          else { const w = inn ? 2 + D.dst[j] : D.src[j] === 1 ? 1 : 0, rk = inn ? D.rd[j] : D.rs[j] - come[D.src[j]]; [x, z] = PILE[w]; R = 1.8; nn = np; k = (inn ? D.rd[j] : D.rs[j]) % np; y = y0 + rk / np * s; col = inn ? pc(D.pout[j]) : w ? CC[1] : pc(D.pin[j]); dim = inn ? 1 : .72; g.pile[w] += D.q; if (inn && D.tout[j] >= X.NOW && num(D.pout[j])) g.worth += D.pout[j] * D.q; }
          const a = k * 2.39996, f = Math.sqrt((k + .5) / nn) * R; Z.set(i, x + Math.sin(a) * f, y, z + Math.cos(a) * f, s * .86, s * .8, s * .86, col, fresh, dim * (.9 + .14 * hash(j)), a);
        }
        for (let i = BC + D.n; i < BD; i++) Z.hide(i, 0, .2, SI.z);
        // seven days on an arc: height is the content, colour the price of that hour, white the safety floor, the bars on the ground are charging and discharging
        const B = g.bw, per = Math.floor(BC / 168), ks = Math.max(3, Math.round(per * .6)), kp = per - ks - 1, sc = 5.4 / g.cap, nowI = Math.floor(t) - B.off, wd = AR * 2 * ARC / 168 * .84;
        for (let c = 0; c < 168; c++) { const [x, a, z] = arena(c), has = c < B.n && num(B.soc[c]), ht = has ? Math.max(.05, B.soc[c] * sc) : .05, me = c === nowI, ux = -Math.sin(a), uz = Math.cos(a), W = B.w[c] || 0, len = Math.abs(W) / B.mx * 2.6;
          for (let k = 0; k < per; k++) { const i = c * per + k;
            if (k < ks) { if (!has) { Z.hide(i, x, 0, z); continue; } Z.set(i, x, .05 + (k + .5) * ht / ks, z, wd, ht / ks * .97, me ? .7 : .36, pc(B.buy[c]), me ? .6 : .03, me ? 1 : .72 + .28 * (k / ks), -a); }
            else if (k === ks) { if (num(B.floor[c])) Z.set(i, x + ux * .24, .05 + B.floor[c] * sc, z + uz * .24, wd * 1.1, .07, .1, WHITE, .45, 1, -a); else Z.hide(i, x, 0, z); }
            else { const q = k - ks - 1, d = .75 + (q + .5) / kp * len; if (Math.abs(W) < 40) Z.hide(i, x + ux * .7, 0, z + uz * .7); else Z.set(i, x + ux * d, .1, z + uz * d, wd * .9, .2, len / kp * .95, W > 0 ? CC[2] : CORAL, me ? .8 : .18, 1, -a); } } }
        for (let i = 168 * per; i < BC; i++) Z.hide(i, 0, 0, 0);
        // rings of the silo at every quarter, one bright ring at the safety floor, posts in between, and a round floor
        const nr = 64, fl = this.floor(g); let o = BD; const R1 = SI.R + .16, cy = f => y0 + f * SI.H;
        for (let q = 0; q < 5; q++) for (let k = 0; k < nr; k++) { const a = k / nr * PI2; Z.set(o++, Math.sin(a) * R1, cy(q / 4), SI.z + Math.cos(a) * R1, .09, .06, R1 * PI2 / nr, CREAM, .12, .8, a + Math.PI / 2); }
        for (let k = 0; k < nr; k++) { const a = k / nr * PI2; if (fl === null) Z.hide(o++, 0, 0, SI.z); else Z.set(o++, Math.sin(a) * (R1 + .1), cy(fl / g.cap), SI.z + Math.cos(a) * (R1 + .1), .16, .13, R1 * PI2 / nr * 1.1, WHITE, .7, 1, a + Math.PI / 2); }
        for (let p = 0; p < 6; p++) for (let k = 0; k < 24; k++) { const a = p / 6 * PI2 + .4; Z.set(o++, Math.sin(a) * R1, cy((k + .5) / 24), SI.z + Math.cos(a) * R1, .07, SI.H / 24, .07, CREAM, .05, .7, a); }
        const left = BF - o, R = AR + .8, sz = Math.sqrt(Math.PI * R * R / left) * 1.02; for (let k = 0; k < left; k++) { const a = k * 2.39996, f = Math.sqrt((k + .5) / left), x = Math.sin(a) * f * R, z = 3 + Math.cos(a) * f * R, spot = Math.hypot(x, z - SI.z) < 2.9 || PILE.some(p => Math.hypot(x - p[0], z - p[1]) < 2.15); Z.set(o++, x, -.09, z, sz, .14, sz, spot ? PLATE : PLATE2, 0, .9, a); }
      },
      floor(g) { const c = Math.floor(g.t) - g.bw.off, v = g.bw.floor[clamp(c, 0, g.bw.n - 1)]; return num(v) ? v : null; },
      why(g, h) { return reasonNl(g.bw.why[h - g.bw.off]); },
      paths(g) { const h = hour(g), b = -power(g)[2], top = [0, SI.H + .6, SI.z], low = [0, .4, SI.z + 2], D = g.led; if (Math.abs(b) < .03) return []; const j = D.tin.findIndex(t => t >= g.t), sun = b > 0 && j >= 0 && D.src[j] === 1, k = D.tout.findIndex(t => t >= g.t), sold = b < 0 && k >= 0 && D.dst[k] === 1;
        return b > 0 ? [path([PILE[sun ? 1 : 0][0], 1.2, PILE[sun ? 1 : 0][1]], top, 60 + b * 40, sun ? CC[1] : pc(g.w.price ? g.w.price[h] : 0), { up: 2.4, v: .4, w: .5, s: .16, g: .9 })] : [path(low, [PILE[sold ? 3 : 2][0], 1, PILE[sold ? 3 : 2][1]], 60 - b * 40, pc(g.w.price ? g.w.price[h] : 0), { up: 1.4, v: .4, w: .5, s: .16, g: .9 })]; },
      hourOf(g, i) { const per = Math.floor(BC / 168), c = Math.floor(i / per); return i < per * 168 && c < g.bw.n ? c : -1; },
      tip(g, q, i) {
        const D = g.led, B = g.bw;
        if (i >= BC && i < BC + D.n) { const j = i - BC, p = D.pin[j], v = D.pout[j], a = D.src[j] === 1 ? D.tin[j] < 0 ? L('zonnestroom die er al in zat', 'solar energy that was already in') : `${L('zonnestroom van', 'solar energy from')} ${when(g, D.tin[j])}` : D.src[j] === 2 ? `${L('zat er al in', 'was already in')}${num(p) ? `, ${L('gemiddeld betaald', 'paid on average')} ${eur(p)}` : ''}` : `${D.tin[j] <= g.t ? L('geladen', 'charged') : L('wordt geladen', 'will be charged')} ${when(g, D.tin[j])}${num(p) ? `, ${eur(p)} ${L('per kWh', 'per kWh')}` : ''}`;
          const b = D.tout[j] >= 99 ? L('blijft erin, ook na deze 48 uur', 'stays in, also after these 48 hours') : `${D.dst[j] ? L('verkocht', 'sold') : L('gebruikt in huis', 'used at home')} ${when(g, D.tout[j])}${num(v) ? `, ${eur(v)}` : ''}`, w = num(p) && num(v) && D.tout[j] < 99 ? v - p : null;
          return [`${nl(D.q * 1000, 0)} Wh`, a, b, w !== null ? `${w >= 0 ? L('levert', 'earns') : L('kost', 'costs')} ${eur(Math.abs(w))} ${L('per kWh, vóór laadverlies', 'per kWh, before charging losses')}` : '']; }
        const c = i >= 0 && i < BC ? this.hourOf(g, i) : -1; if (c < 0) return null; const d = new Date((B.t0 + c * 3600) * 1000), W = (B.w[c] || 0) / 1000;
        return [`${dayWord(g, d)} ${String(d.getHours()).padStart(2, '0')}:00`, `${nl(B.soc[c])} kWh (${nl(B.soc[c] / g.cap * 100, 0)}%)${num(B.floor[c]) ? `, ${L('ondergrens', 'floor')} ${nl(B.floor[c])} kWh` : ''}`, reasonNl(B.why[c]) + (Math.abs(W) > .04 ? ` (${watt(Math.abs(W))})` : ''), num(B.worth[c]) ? `${L('een kWh in de accu is dan', 'a kWh in the battery is worth')} ${eur(B.worth[c])}${L(' waard', ' then')}` : '']; },
      labels(g) {
        const { s, np } = this.cell(g), top = w => .5 + g.pile[w] / g.led.q / np * s, soc = socOf(g), fl = this.floor(g), Q = [{ id: 'a0', p: [0, SI.H + 1.1, SI.z], a: `${nl(soc / g.cap * 100, 0)}%`, b: `${nl(soc)} kWh`, big: 1 }], P = (w, a, extra) => g.pile[w] > g.led.q * 4 && Q.push({ id: 'ap' + w, p: [PILE[w][0], top(w) + .35, PILE[w][1]], a, b: `${nl(g.pile[w])} kWh${extra || ''}` });
        P(0, L('Nog te kopen', 'Still to buy')); P(1, L('Nog van de zon', 'Still from the sun')); P(2, L('Gebruikt in huis', 'Used at home')); P(3, L('Verkocht', 'Sold'));
        if (fl !== null) Q.push({ id: 'af', p: [SI.R + .5, .12 + fl / g.cap * SI.H, SI.z + .6], left: 1, a: L('ondergrens', 'floor'), b: `${nl(fl)} kWh`, soft: 1 });
        let last = -1; for (let c = 0; c < g.bw.n; c++) { const d = new Date((g.bw.t0 + c * 3600) * 1000); if (d.getHours() === 12 && d.getDate() !== last) { last = d.getDate(); const p = arena(c), y = 5.4 * (g.bw.soc[c] || 0) / g.cap; Q.push({ id: 'ad' + c, p: [p[0] * 1.03, Math.max(1.2, y) + .8, p[2]], a: dayWord(g, d), soft: 1 }); } }
        return Q; },
    };
    // ---------- the model: rooms as planets, floors as slabs, the outside air as an orbit
    const LV = 4.1, Y0 = FL > 1 ? 1.3 : 3;
    const warmte = {
      id: 'warmte', name: L('Warmte', 'Heat'), left: 170, sky: ['#31585f', '#1b3237'], text: L('Zo ziet het rekenmodel het huis. Kamers zijn planeten met hun 48 uur rondom, de schijven zijn de vloeren en muren die warmte vasthouden, de baan eromheen is de buitenlucht. De stroompjes zijn watts volgens het model.', 'How the model sees the house. Rooms are planets carrying their 48 hours, the discs are the floors and walls that hold heat, the orbit is the outside air. The streams are watts according to the model.'),
      pos(r) { const c = rc(r, 0), one = ROOMS.filter(q => q.fl === ROOMS[r].fl).length === 1; return [one ? 0 : c[0] * 2.5, Y0 + 1.5 + ROOMS[r].fl * LV + (r % 2) * .5, one ? 0 : c[2] * 2.3]; }, rad: r => clamp(.95 * Math.cbrt(ROOMS[r].C / 1.2), .7, 1.5),
      disc: m => [0, Y0 - .35 + m.fl * LV, 0], topY: () => Y0 + FL * LV + 1,
      sunAt(g) { return [-9 + 18 * clamp(sky(g, g.t).f, 0, 1), this.topY() + 1.2, -4]; },
      cam() { return { yaw: .35, pitch: .3, pts: [...circle(12.4, 1), ...box([-2, 2, this.topY() + 1, this.topY() + 1.6, -1, 1])] }; },
      lay(g, Z) {
        const m = g.m, hh = hour(g), spin = g.t / H * PI2;
        for (let r = 0; r < NR; r++) { const [x, y, z] = this.pos(r), R = this.rad(r); for (let h = 0; h < H; h++) { const lo = (h + .5) / H * PI2 - spin + .35, u = m.hp && m.hp[h] > .06 ? m.dem[r][h] : 0, now = h === hh, kn = m.kT[r][h]; for (let k = 0; k < KR; k++) { const la = Math.asin(-1 + 2 * (k + .5) / KR), q = R * (1 + u * .2 * Math.cos(la)), w = q * Math.cos(la) * PI2 / H; Z.set(iR(r, h, k), x + Math.sin(lo) * Math.cos(la) * q, y + Math.sin(la) * q, z + Math.cos(lo) * Math.cos(la) * q, Math.max(.05, w), R * 2.9 / KR, .16, kn ? tc(m.T[r][h]) : DIM, now ? .55 : u * .25, h < X.NOW ? .6 : 1, lo); } } }
        const e0 = i => i < 4 * NC ? BC + i : BC + i + NC, E1 = g.edges, tot = 7 * NC, per = E1.length ? Math.min(210, Math.floor(tot * .4 / E1.length / 3) * 3) : 0;   // everything but the heat pump: pipes and slabs
        E1.forEach((e, q) => { const A = this.pos(e.i), B = this.pos(e.j), th = .05 + Math.min(.25, e.ua / 120); for (let k = 0; k < per; k++) { const u = (Math.floor(k / 3) + .5) / (per / 3), a = k % 3 / 3 * PI2 + u * 7; Z.set(e0(q * per + k), A[0] + (B[0] - A[0]) * u + Math.cos(a) * th, A[1] + (B[1] - A[1]) * u + Math.sin(a) * th, A[2] + (B[2] - A[2]) * u, .06, .06, .06, CREAM, 0, .55); } });
        let o = E1.length * per; const nm = g.mass.length ? Math.floor((tot - o) / g.mass.length) : 0;
        for (const d of g.mass) { const p = this.disc(d); for (let k = 0; k < nm; k++) { const a = k * 2.39996, f = Math.sqrt((k + .5) / nm) * 6.2, s = 6.2 * Math.sqrt(Math.PI / nm) * .9; Z.set(e0(o++), p[0] + Math.sin(a) * f, p[1], p[2] + Math.cos(a) * f, s, .3, s, num(d.T) ? tc(d.T) : DIM, .03, .62 + .1 * hash(k), a); } }
        for (; o < tot; o++) Z.hide(e0(o), 0, 4, 0);
        const p = -power(g)[4]; for (let k = 0; k < NC; k++) { const y = 1 - 2 * (k + .5) / NC, r = Math.sqrt(1 - y * y), f = k * 2.39996; if (m.hp) Z.set(BC + 4 * NC + k, Math.cos(f) * r * .8, -.6 + y * .8, 7.4 + Math.sin(f) * r * .8, .15, .15, .15, CC[4], .1 + clamp(p / g.mx[4], 0, 1) * .8); else Z.hide(BC + 4 * NC + k, 0, 0, 7.4); }
        ring(Z, 12.2, 1, .5, u => oc(g.w.To[Math.min(H - 1, Math.floor(u * H))]));
      },
      paths(g) {
        const o = { w: .3, up: .35 }, now = isNow(g), P = heatPaths(g, r => this.pos(r), r => { const p = this.pos(r), d = Math.hypot(p[0], p[2]); return d < .1 ? [r % 2 ? 11.8 : -11.8, 1, 0] : [p[0] * 11.8 / d, 1, p[2] * 11.8 / d]; }, [0, -.6, 7.4], 1.25, o);
        const B = balance(g); if (B.sun > 5) for (let r = 0; r < NR; r++) if (B.R[r].sun > 5) P.push(path(this.sunAt(g), this.pos(r), 3 + B.R[r].sun / 6, CC[1], { ...o, up: .2, v: .3, s: .13, g: 1 }));
        if (now) { for (const e of g.floor) { const d = g.mass.find(q => q.id === e.m), p = this.pos(e.r); if (d && e.flow) P.push(swap(p, [p[0] * .8, this.disc(d)[1], p[2] * .8], e.flow, 4 + Math.abs(e.flow) / 5, tc(temp(g, e.r)), { ...o, up: 0, s: .12 })); }
          for (const e of g.up) if (e.flow) P.push(swap(this.pos(e.r), e.to === 'attic' ? [0, this.topY(), 0] : [0, -1.5, 0], e.flow, 4 + Math.abs(e.flow) / 6, oc(num(g.attic) ? g.attic : 8), { ...o, s: .1 })); }
        return P; },
      labels(g) { return [...ROOMS.map((q, r) => { const p = this.pos(r); return roomLabel(g, r, [p[0], p[1] + this.rad(r) + .45, p[2]]); }), ...(g.m.hp ? [{ id: 'whp', p: [0, .7, 7.4], a: CAR[4], b: watt(-power(g)[4]), pick: { g: 'C', a: 4 } }] : []), ...(balance(g).sun > 5 ? [{ id: 'wzo', p: this.sunAt(g), a: L('Zon door de ramen', 'Sun through the windows'), b: watt(g.heat.sun / 1000) }] : []), { id: 'wto', p: [-11.6, 1.9, 3], a: L('Buiten', 'Outside'), b: deg(isNow(g) && num(g.now.To) ? g.now.To : at(g.w.To, g.t)) }, ...(isNow(g) ? g.mass.map(d => ({ id: 'wm' + d.id, p: [6.2, this.disc(d)[1], 1.5], left: 1, a: TR(d.name || L('Vloer', 'Floor')), b: deg(d.T), soft: 1 })) : []), ...(isNow(g) && g.attic !== null ? [{ id: 'wat', p: [0, this.topY() + .5, 0], a: L('Zolder', 'Attic'), b: deg(g.attic), soft: 1 }] : [])]; },
    };
    // ---------- power and heat as one Sankey: one scale, and the third dimension joins the two. Every band is as wide as its watts;
    // where it turns, climbs or folds, power becomes heat: in the heat pump, in the panels and windows, in the devices
    const KN = { rad: [L('Verwarming', 'Heating'), 0], buf: [L('Warm water in de leidingen', 'Warm water in the pipes'), 0], sun: [L('Zon door de ramen', 'Sun through the windows'), 0], int: [L('Mensen en apparaten', 'People and devices'), 0], odd: [L('Onverklaard', 'Unexplained'), L('Onverklaard', 'Unexplained')], wall: [L('Van buiten', 'From outside'), L('Gevel en ramen', 'Walls and windows')], roof: [L('Van het dak', 'From the roof'), L('Dak', 'Roof')],
      vent: [L('Warme buitenlucht', 'Warm fresh air'), L('Ventilatie', 'Ventilation')], ground: [L('Uit de grond', 'From the ground'), L('Grond', 'Ground')], store: [L('Uit vloeren en muren', 'From floors and walls'), L('In vloeren en muren', 'Into floors and walls')] };
    const KC1 = { rad: CC[4], buf: lin('#c9764f'), sun: CC[1], int: CC[6], odd: DIM, wall: lin('#8fb6c9'), roof: lin('#7f9aa8'), vent: lin('#bcd3d6'), ground: lin('#a08a6a'), store: lin('#c9a98a') };
    const SRC = { 1: L('Zon op het dak', 'Sun on the roof'), 0: L('Net in, inkoop', 'Grid in, buying'), 2: L('Accu ontlaadt', 'Battery discharging') }, USE = { 0: L('Net uit, verkoop', 'Grid out, selling'), 2: L('Accu laadt', 'Battery charging'), 3: L('Auto laadt', 'Car charging'), 4: CAR[4], 6: CAR[6] };
    const own = new Int16Array(N).fill(-1), STEPS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48], MIN = 6, UP = [0, 1, 0], XX = [1, 0, 0], ZZ = [0, 0, 1], add = (a, b, f = 1) => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f];
    // the numbers of this moment
    function watts(g) {
      const B = balance(g), P = power(g).map((x, c) => c === 4 && g.burns ? 0 : x * 1000), src = { 1: Math.max(0, P[1]), 0: Math.max(0, P[0]), 2: Math.max(0, P[2]) }, use = { 4: Math.max(0, -P[4]), 3: Math.max(0, -P[3]), 2: Math.max(0, -P[2]), 0: Math.max(0, -P[0]), 6: 0 };
      use[6] = src[0] + src[1] + src[2] - use[4] - use[3] - use[2] - use[0]; if (use[6] < 0) { src[0] -= use[6]; use[6] = 0; }      // the household takes what is left over
      const eT = src[0] + src[1] + src[2], hT = X.KINDS.reduce((s, k) => s + B.tot[k].in, 0) + B.hp.pipe + B.hp.water, step = STEPS.find(q => q * 1000 >= Math.max(eT, hT)) || Math.ceil(Math.max(eT, hT) / 1000);
      const extra = [['pipe', B.hp.pipe, L('Leidingen', 'Pipes'), DIM], ['water', B.hp.water, L('Warm water', 'Hot water'), tc(24)]].filter(e => e[1] > MIN), rad = B.tot.rad.in + B.hp.pipe + B.hp.water;
      // what the house has keeps its place, also when nothing flows: buying and selling, charging and discharging stay apart
      const m = g.m, have = { 0: !!(m.grid || (g.now.flows || {}).grid != null), 1: !!m.pv, 2: !!m.bat, 3: !!m.ev, 4: !!m.hp && !g.burns, 6: true };
      return { B, src, use, eT, step, extra, have, heatIn(k) { return k === 'rad' ? rad : this.B.tot[k].in; }, day: sky(g, g.t).day };
    }
    // a board: stacks of nodes, each with a place, the direction its bands run in and the direction they are stacked in
    function board(g, W, sc) {
      const M = { ...W, sc, nodes: {}, bands: [], near: [], plates: [], disc: null };
      M.stack = (list, p, o = {}) => { let q = p; const up = o.up || UP; for (const n of list) { Object.assign(n, { h: Math.max(n.W > MIN ? .05 : .1, n.W * sc), p: q, up, dir: o.dir || XX, th: o.th || .9, i: 0, o: 0, back: 0, col: n.col || CREAM }); q = add(q, up, n.h + (n.gap ?? o.gap ?? .42)); M.nodes[n.id] = n; } return M; };
      M.end = (n, side, w) => { const at1 = n[side] + w / 2; n[side] += w; return add(add(side === 'o' && n.po || n.p, n.up, at1), n.dir, side === 'o' ? .16 : -.16); };
      M.band = (a, b, w0, col, o = {}) => { const A = M.nodes[a], C = M.nodes[b]; if (!C || !(w0 > 2) || !A && !o.from) return; const w = w0 * sc, side = o.side || 'i', p = A ? M.end(A, 'o', w) : o.from, q = M.end(C, side, w);
        M.bands.push({ a, b, W: w0, w: Math.max(.035, w), p, q, up0: A ? A.up : o.up || C.up, up1: C.up, d0: A ? A.dir : o.dir || C.dir, d1: C.dir, col, own: o.own, fade: o.fade }); };
      return M;
    }
    const elec1 = (M, t, order, W, names) => order.filter(c => M.have[c] || W[c] > MIN).map(c => ({ id: t + c, W: W[c], name: names[c], col: W[c] > MIN ? CC[c] : DIM, c })), elecIn = M => elec1(M, 's', [1, 0, 2], M.src, SRC), elecOut = (M, order) => elec1(M, 'u', order, M.use, USE), fuse = M => [{ id: 'bus', W: M.eT, name: L('Meterkast', 'Fuse box'), col: CREAM }];
    const heatIn = (M, order) => order.filter(k => M.heatIn(k) > MIN).map(k => ({ id: 'l' + k, W: M.heatIn(k), name: k === 'rad' && M.B.hp.any ? L('Warmte uit de warmtepomp', 'Heat from the heat pump') : KN[k][0], col: KC1[k], k })), heatOut = (M, order) => [...M.extra.map(e => ({ id: 'o' + e[0], W: e[1], name: e[2], col: e[3], k: e[0] })), ...order.filter(k => M.B.tot[k].out > MIN).map(k => ({ id: 'o' + k, W: M.B.tot[k].out, name: KN[k][1], col: KC1[k], k }))];
    const roomNodes = (g, M, gaps) => { const l = ROOMS.map((_, r) => { const v = M.B.R[r]; let i = 0, o = 0; for (const k of X.KINDS) { if (v[k] > 0) i += v[k]; else o -= v[k]; } for (const e of M.B.near) { const w = e.i === r ? -e.w : e.j === r ? e.w : 0; if (w > 0) i += w; else o -= w; } return { id: 'r' + r, W: Math.max(i, o), name: ROOMS[r].name, col: tc(temp(g, r)), r }; }).sort((a, b) => ROOMS[a.r].fl - ROOMS[b.r].fl || a.r - b.r), rest = gaps - l.reduce((s, n) => s + Math.max(.05, n.W * M.sc), 0); l.forEach(n => { n.gap = clamp(rest / Math.max(1, NR - 1), .14, .9); }); return l; };
    // the bands every layout shares; o: where the outside air comes from, which grains the rooms may use, one house or separate rooms
    function connect(g, M, o) {
      const { B, nodes } = M, mine = o.own || ((k, r) => ['R', r]);
      for (const c of [1, 0, 2]) M.band('s' + c, 'bus', M.src[c], CC[c], { own: ['C', c] });
      for (const c of o.order) M.band('bus', 'u' + c, M.use[c], CC[c], { own: ['C', c] });
      if (M.disc) { M.band('zon', 's1', M.src[1], SUNLIT, { from: M.disc, own: ['C', 7], side: 'i' }); M.band('zon', 'lsun', B.tot.sun.in, CC[1], { from: M.disc, own: ['C', 1] }); }
      const hp = nodes.lrad; if (B.hp.any && hp) { if (g.burns) M.band('brandstof', 'lrad', Math.min(B.hp.el, hp.W), CC[4], { from: o.air, dir: o.airDir, own: ['C', 4] }); else M.band('u4', 'lrad', Math.min(B.hp.el, hp.W), CC[4], { own: ['C', 4] }); if (B.hp.air > MIN) M.band('lucht', 'lrad', Math.min(B.hp.air, hp.W), oc(at(g.w.To, g.t)), { from: o.air, dir: o.airDir, own: ['C', 5] }); }
      if (nodes.lint) M.band('u6', 'lint', Math.min(M.use[6], B.tot.int.in), CC[6], { own: ['C', 6] });
      for (const e of M.extra) M.band('lrad', 'o' + e[0], e[1], e[3], { own: ['D'] });
      const L1 = Object.values(nodes).filter(n => n.id[0] === 'l').map(n => n.k), O1 = Object.values(nodes).filter(n => n.id[0] === 'o' && B.tot[n.k]).map(n => n.k), Rr = Object.values(nodes).filter(n => n.r !== undefined).map(n => n.r);
      if (nodes.huis) { for (const k of L1) M.band('l' + k, 'huis', nodes['l' + k].W - (k === 'rad' ? B.hp.pipe + B.hp.water : 0), KC1[k], { own: ['C', { rad: 3, sun: 7, int: 0 }[k] ?? 6], fade: .5 }); for (const k of O1) M.band('huis', 'o' + k, nodes['o' + k].W, KC1[k], { own: ['R', O1.indexOf(k) % NR], fade: .5 }); return M; }
      for (const k of L1) for (const r of Rr) if (B.R[r][k] > 2) M.band('l' + k, 'r' + r, B.R[r][k], KC1[k], { own: mine(k, r) });
      for (const k of O1) for (const r of Rr) if (B.R[r][k] < -2) M.band('r' + r, 'o' + k, -B.R[r][k], mixc(tc(temp(g, r)), KC1[k], .45), { own: mine(k, r) });
      for (const r of Rr) { const n = nodes['r' + r], h = Math.min(n.i, n.o); if (n.po && h > .02) M.bands.push({ a: n.id, b: n.id, W: n.W, w: h, p: add(n.p, n.up, h / 2), q: add(n.po, n.up, h / 2), up0: n.up, up1: n.up, d0: n.dir, d1: n.dir, col: mixc(tc(temp(g, r)), WHITE, .18), own: mine('floor', r) }); }
      M.near = B.near.filter(e => Math.abs(e.w) > 8).map(e => ({ a: e.w > 0 ? e.i : e.j, b: e.w > 0 ? e.j : e.i, W: Math.abs(e.w) })); return M;
    }
    const IN = ['store', 'odd', 'ground', 'vent', 'roof', 'wall', 'int', 'buf', 'rad', 'sun'], OUT = ['ground', 'store', 'odd', 'vent', 'wall', 'roof'], sunOn = (M, p) => { M.disc = M.day && (M.src[1] > MIN || M.B.sun > MIN) ? p : null; };
    const middle = M => (l, gap) => -(l.reduce((s, n) => s + Math.max(.05, n.W * M.sc) + (n.gap ?? gap), 0) - (l[l.length - 1]?.gap ?? gap)) / 2;
    const KINDS1 = {
      // D: the Sankey of the house page, with the power behind it: it comes towards you and folds into the heat
      klassiek: { name: L('Origineel', 'Original'), text: L('De Sankey van de huispagina: links wat het huis verwarmt, rechts waar het heen gaat. De stroom komt van achteren en vouwt om tot warmte.', 'The Sankey of the house page: on the left what heats the house, on the right where it goes. Power comes from behind and folds into heat.'),
        cam: t => t ? { yaw: -.12, pitch: .66, pts: [...box([-7.2, 7.2, 0, 6.2, 0, 1]), ...box([-6, 4, 0, .6, -17, -16])] } : { yaw: -.62, pitch: .3, pts: [...box([-5.5, 13.8, 0, 6.4, -.5, .5]), ...box([-9, -8, 0, 5, -12.6, -12]), [-3.4, 8.4, -4.5]] },
        make(g, W) { const t = g.tall, M = board(g, W, 4.4 / W.step / 1000), order = [4, 6, 3, 2, 0], net1 = k => M.B.tot[k].in - M.B.tot[k].out; M.B = { ...M.B, tot: { ...M.B.tot } }; for (const k of ['store', 'odd', 'wall', 'roof', 'vent', 'ground']) { const w = net1(k); M.B.tot[k] = { in: Math.max(0, w), out: Math.max(0, -w) }; }      // one house: only what is left after exchange between rooms
          const S = heatIn(M, IN), O = heatOut(M, OUT), by = (a, b) => (a.k === 'store' ? 1 : 0) - (b.k === 'store' ? 1 : 0) || a.W - b.W; S.sort((a, b) => -by(a, b)).sort((a, b) => (a.k === 'store' ? 1 : 0) - (b.k === 'store' ? 1 : 0)); S.reverse(); O.sort(by); O.sort((a, b) => (b.k === 'store' ? 1 : 0) - (a.k === 'store' ? 1 : 0));
          const inn = S.reduce((s, n) => s + n.W, 0) - M.B.hp.pipe - M.B.hp.water, el = t ? { up: XX, dir: ZZ, th: .34 } : { dir: ZZ, gap: .95 }, X1 = t ? -5 : -4.6, x = t ? -5 : -8;
          M.stack(elecIn(M), [x, .3, t ? -16.5 : -12.6], el).stack(fuse(M), [x, .3, t ? -12 : -8.8], el).stack(elecOut(M, order), [x, .3, t ? -7 : -4.6], el).stack(S, [X1, .3, 0], { gap: .5 }).stack([{ id: 'huis', W: inn, name: L('Huis', 'House'), col: CC[4] }], [t ? .3 : 2.6, .7, 0]).stack(O, [t ? 5.2 : 9.4, .3, 0], { gap: .4 });
          M.plates = [[X1 - .7, (t ? 5.2 : 9.4) + .7, .18, 0, 1.7]]; M.plates.push(t ? [-5.6, 2.6, .1, -11.7, 11] : [x - .85, x + .85, .18, -8.6, 9.4]); sunOn(M, t ? [2.6, 3.4, -13] : [-3.4, 7.7, -4.5]); M.rule = t ? [6, .3, 0] : [11.4, .3, 0];
          return connect(g, M, { order, air: t ? [-6.9, 1.6, -5] : [-9.4, 5.6, 3.4], airDir: t ? ZZ : XX }); } },
      // B: power stands, heat lies: each band turns a quarter where it becomes heat
      kwart: { name: L('Kwartslag', 'Quarter turn'), text: L('Stroom staat rechtop, warmte ligt plat. Wordt stroom warmte, dan draait de band een kwartslag.', 'Power stands upright, heat lies flat. Where power becomes heat, the band turns a quarter.'),
        cam: t => t ? { yaw: -1.46, pitch: .9, pts: box([-9.9, 9, 0, 1, -4.9, 4.9]) } : { yaw: .16, pitch: .6, pts: [...box([-13, 14, 0, .6, -4.6, 4.8]), [-12.5, 5.4, 0], [-4, 6, -4]] },
        make(g, W) { const t = g.tall, M = board(g, W, 4.4 / W.step / 1000), order = [4, 6, 3, 2, 0], y = .32, lie = { up: ZZ, th: .34, gap: .5 }, el = t ? { up: ZZ, th: .34 } : { gap: .95 }, mid = middle(M);
          const A = elecIn(M), U = elecOut(M, order), S = heatIn(M, ['sun', 'rad', 'buf', 'int', 'wall', 'roof', 'vent', 'ground', 'odd', 'store']), R1 = roomNodes(g, M, 8), O = heatOut(M, ['roof', 'wall', 'vent', 'store', 'odd', 'ground']);
          M.stack(A, t ? [-9.2, y, mid(A, .42)] : [-12.4, .25, .4], el).stack(fuse(M), t ? [-6.6, y, -M.eT * M.sc / 2] : [-8.4, .25, .4], el).stack(U, t ? [-3.9, y, mid(U, .42)] : [-4.4, .25, .4], el).stack(S, [t ? .2 : .8, y, mid(S, .5)], lie).stack(R1, [t ? 4.1 : 6.2, y, mid(R1, .5)], lie).stack(O, [t ? 7.8 : 11.6, y, mid(O, .5)], lie);
          M.plates = t ? [[-9.8, -3.3, .08, 0, 7], [-.4, 8.4, .08, 0, 9]] : [[-14, -3.8, .13, .4, 1.7], [.2, 12.2, .08, 0, 9.4]]; sunOn(M, t ? [-5.6, 1.6, -4.4] : [-4.6, 5.6, -6]); M.rule = t ? [-9.4, .2, 3] : [-13.7, .25, .4];
          return connect(g, M, { order, air: t ? [-3.6, 1, 4.6] : [-3, 2.4, -9.5], airDir: XX }); } },
      // the same quarter turn, and the heat runs over the floors of the rooms where they really are
      huis: { name: L('Kamers', 'Rooms'), text: L('Stroom staat rechtop; warmte ligt plat en stroomt over de vloer van elke kamer, op zijn echte plek in huis.', 'Power stands upright; heat lies flat and runs over the floor of every room, at its real place in the house.'),
        cam: t => t ? { yaw: -1.3, pitch: .72, pts: [...box([-9.9, -3, 0, .6, -4, 4]), ...box([-1, 10.4, 0, 5.4, -4.2, 4.2])] } : { yaw: .2, pitch: .5, pts: [...box([-14.2, -5, 0, 4.6, 3.4, 4.2]), ...box([-3, 15.6, .4, 7.4, -3.6, 3.6]), [-6, 8, -2]] },
        house: t => t ? { S: .62, e: .44, ox: 4.2, oy: -.2, oz: 0 } : { S: .76, e: .46, ox: 4.6, oy: -.3, oz: 0 },
        make(g, W) { const t = g.tall, M = board(g, W, (t ? 3.8 : 4.2) / W.step / 1000), order = [4, 6, 3, 2, 0], Q = this.house(t), lie = { up: ZZ, th: .3 }, el = t ? lie : { gap: .95 }, y = .3, mid = middle(M);
          const A = elecIn(M), U = elecOut(M, order), S = heatIn(M, ['sun', 'rad', 'buf', 'int', 'wall', 'roof', 'vent', 'ground', 'odd', 'store']), ye = t ? y : .25, z = 2.6;
          M.stack(A, [t ? -9.2 : -13.4, ye, t ? mid(A, .42) : z], el).stack(fuse(M), [t ? -6.8 : -10.2, ye, t ? -M.eT * M.sc / 2 : z], el).stack(U, [t ? -4.4 : -6.8, ye, t ? mid(U, .42) : z], el).stack(S, [t ? -1.2 : -2.6, t ? 1.4 : 2.2, mid(S, .5)], { ...lie, gap: .5 });
          roomNodes(g, M, 6).forEach(n => { const q = ROOMS[n.r], c = rc(n.r, Q.e), w = (q.x1 - q.x0 - .2) / 2, d = (q.z1 - q.z0 - .2) * Q.S, h = Math.min(n.W * M.sc, d); M.stack([n], [(c[0] - w) * Q.S + Q.ox, (c[1] + .32) * Q.S + Q.oy, c[2] * Q.S + Q.oz - h / 2 + d * .06], { up: ZZ, th: .22 }); n.po = [(c[0] + w) * Q.S + Q.ox, n.p[1], n.p[2]]; });
          const O = heatOut(M, ['roof', 'wall', 'vent', 'odd', 'store', 'ground']), top = t ? 5 : 7, x = t ? 10 : 12.6; O.sort((a, b) => 'roof wall vent odd store pipe water ground'.indexOf(a.k) - 'roof wall vent odd store pipe water ground'.indexOf(b.k)).forEach((n, i) => M.stack([n], [x, top - i * (top - .4) / Math.max(1, O.length - 1), -n.W * M.sc / 2], lie));
          M.plates = t ? [[-9.8, -3.8, .06, 0, 7]] : [[-14.8, -6.2, .13, z, 1.7]]; sunOn(M, t ? [-5.6, 2.4, -4.2] : [-4.6, 7, -1.6]); M.rule = t ? [-9.4, .2, 3] : [-14.6, .25, z];
          return connect(g, M, { order, air: t ? [-3.6, 2.4, 4.6] : [-5.4, 3.6, -8], airDir: XX, own: k => ({ rad: ['C', 4], sun: ['C', 1], int: ['C', 6], buf: ['C', 5], roof: ['C', 3], vent: ['C', 7], ground: ['C', 0], odd: ['C', 0] })[k] || ['D'] }); } },
    };
    const energie = {
      id: 'energie', name: L('Energie', 'Energy'), kind: 'klassiek', KINDS: KINDS1, need: g => g.rooms.some(r => Object.keys(r.inputs).length) && EL.length > (g.burns ? 0 : 1), sky: ['#2c5a62', '#16343a'], top: 176,
      get text() { return L('Stroom en warmte in één beeld, op dezelfde schaal. ', 'Power and heat in one picture, on the same scale. ') + KINDS1[this.kind].text; },
      cam(g) { return KINDS1[this.kind].cam(g.tall); },
      build(g) { balance(g); const key = g.hkey + g.tall + this.kind; if (this.key !== key) { this.key = key; this.net = KINDS1[this.kind].make(g, watts(g)); } return this.net; },
      // a smooth line that leaves and arrives in the direction of its nodes
      line(b) { const k = Math.hypot(b.q[0] - b.p[0], b.q[1] - b.p[1], b.q[2] - b.p[2]) * .5, A = b.p, D1 = b.q, B1 = add(A, b.d0, k), C1 = add(D1, b.d1, -k); return u => { const v = 1 - u, a = v * v * v, c = 3 * v * v * u, d = 3 * v * u * u, e = u * u * u; return [0, 1, 2].map(j => a * A[j] + c * B1[j] + d * C1[j] + e * D1[j]); }; },
      side(b, u) { const s = u * u * (3 - 2 * u), c = [0, 1, 2].map(j => b.up0[j] * (1 - s) + b.up1[j] * s), n = Math.hypot(...c) || 1; return c.map(v => v / n); },
      lay(g, Z) {
        const M = this.build(g), V1 = KINDS1[this.kind], pools = {}, ids = Object.keys(M.nodes), put = (k, w, f) => (pools[k] = pools[k] || []).push([w, f]); own.fill(-1);
        M.bands.forEach((b, n) => { const f = this.line(b); let len = 0, a = f(0); for (let j = 1; j <= 12; j++) { const c = f(j / 12); len += Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]); a = c; } b.L = len;
          put(b.own.join(''), len * Math.max(.09, b.w), (i0, c) => { const rows = clamp(Math.round(Math.sqrt(c * b.w / len * .8)), 1, 40), cols = Math.max(2, Math.floor(c / rows)), t1 = b.w / rows;
            for (let k = 0; k < cols; k++) { const p = f(k / cols), q = f((k + 1) / cols), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], u = (k + .5) / cols, s = this.side(b, u), yaw = Math.atan2(-dz, dx), hor = Math.hypot(dx, dz), flat = Math.hypot(s[0], s[2]), dim = b.fade ? 1 - (1 - b.fade) * (b.a === 'huis' ? u : .5 * u) : 1;
              for (let r = 0; r < rows; r++) { const i = i0 + k * rows + r, v = ((r + .5) / rows - .5) * b.w; own[i] = n; Z.set(i, (p[0] + q[0]) / 2 + s[0] * v, (p[1] + q[1]) / 2 + s[1] * v, (p[2] + q[2]) / 2 + s[2] * v, hor * 1.05 + .02, t1 * .95 * Math.abs(s[1]) + .15 * flat + Math.min(Math.abs(dy) * .9, .35) * (rows < 4 ? 1 : .5), t1 * .95 * flat + .15 * Math.abs(s[1]), b.col, .06, (.78 + .16 * hash(i)) * dim, yaw); } }
            for (let j = cols * rows; j < c; j++) { const e = f(1); Z.hide(i0 + j, e[0], e[1], e[2]); } }); });
        // the nodes: a bar across the bands, with the lying ones on their side
        const bar = (n, o) => put(o, Math.max(.25, n.h * .5), (i0, c) => { const rows = Math.max(1, Math.min(c >> 1, Math.round(Math.sqrt(c * n.h / .7)))), per = Math.max(1, Math.floor(c / rows)), id = 1000 + ids.indexOf(n.id), yaw = Math.atan2(-n.dir[2], n.dir[0]), lie = n.up[1] < .5, cr = lie ? UP : [-n.dir[2], 0, n.dir[0]];
          for (let j = 0; j < c; j++) { const r = (j / per) | 0, q = j % per; if (r >= rows) { Z.hide(i0 + j, ...n.p); continue; } own[i0 + j] = n.id ? id : -1; const p = add(add(n.po && r % 2 ? n.po : n.p, n.up, (r + .5) * n.h / rows), cr, ((q + .5) / per - .5) * n.th); Z.set(i0 + j, p[0], p[1], p[2], .3, lie ? n.th / per * .97 : n.h / rows * .97 * (n.po ? 1.9 : 1), lie ? n.h / rows * .97 : n.th / per * .97, n.col, .3, 1, yaw); } });
        const inHouse = !!V1.house; for (const n of Object.values(M.nodes)) bar(n, n.r !== undefined && !inHouse ? 'R' + n.r : 'D');
        for (const [x0, x1, y, z, d] of M.plates) put('D', 10, (i0, c) => { const nx = Math.max(1, Math.round(Math.sqrt(c * (x1 - x0) / d))), nz = Math.max(1, Math.floor(c / nx)); for (let j = 0; j < c; j++) { const a = j % nx, b = (j / nx) | 0; if (b >= nz) { Z.hide(i0 + j, x0, y, z); continue; } Z.set(i0 + j, x0 + (a + .5) * (x1 - x0) / nx, y - .06, z + ((b + .5) / nz - .5) * d, (x1 - x0) / nx * .98, .12, d / nz * .98, (a + b) % 2 ? PLATE : PLATE2, 0, .9); } });
        const kw = this.unit(M); bar({ id: '', p: M.rule, up: UP, dir: XX, th: .5, h: M.sc * 1000 * kw, col: WHITE }, 'D');
        if (M.disc) put('C7', .8, (i0, c) => { for (let k = 0; k < c; k++) { const y = 1 - 2 * (k + .5) / c, r = Math.sqrt(1 - y * y), f = k * 2.39996; Z.set(i0 + k, M.disc[0] + Math.cos(f) * r * .85, M.disc[1] + y * .85, M.disc[2] + Math.sin(f) * r * .85, .24, .24, .24, WARM, 1.5); } });
        if (inHouse) rooms(Z, g, g.m, V1.house(g.tall));
        const groups = [...(inHouse ? [] : ROOMS.map((_, r) => ['R' + r, iR(r, 0, 0), H * KR])), ...[0, 1, 2, 3, 4, 5, 6, 7].map(c => ['C' + c, BC + c * NC, NC]), ['D', BD, ND]];
        for (const [k, i0, n] of groups) { const list = pools[k] || [], tot = list.reduce((s, q) => s + q[0], 0), end = i0 + n; let i = i0; list.forEach(([w, f], j) => { const c = Math.min(end - i, j === list.length - 1 ? end - i : Math.max(4, Math.floor(n * w / tot))); if (c > 0) f(i, c); i += c; }); for (; i < end; i++) Z.hide(i, 0, 1, 0); }
      },
      unit: M => M.step >= 24 ? 10 : M.step >= 12 ? 5 : M.step >= 3 ? 1 : .5,
      paths(g) {
        const M = this.build(g), out = [], big = [...M.bands].sort((a, b) => b.W - a.W).slice(0, small ? 26 : 56);
        for (const b of big) { const f = this.line(b), lie = b.up1[1] < .5; out.push({ f, a: b.p, b: b.q, up: 0, n: Math.round(clamp(5 + b.W * M.sc * 24, 5, 110)), c: mixc(b.col, CREAM, .55), v: clamp(.12 + b.W / 9000, .12, .5) * 9 / Math.max(4, b.L || 6), w: lie ? .1 : .34, h: Math.max(.02, b.w * .42), side: u => this.side(b, u), s: clamp(b.w * .35, .04, .075), g: .5 }); }
        for (const e of M.near) { const A = M.nodes['r' + e.a], C = M.nodes['r' + e.b]; if (!A || !C) continue; const p = add(A.p, A.up, A.h / 2), q = add(C.p, C.up, C.h / 2), lie = A.up[1] < .5; out.push({ f: u => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u + (lie ? 3.4 * u * (1 - u) : 0), p[2] + (q[2] - p[2]) * u - (lie ? 0 : .5 + 5 * u * (1 - u))], a: p, b: q, up: 0, n: Math.round(clamp(4 + e.W / 8, 4, 40)), c: tc(Math.max(temp(g, e.a), temp(g, e.b)) + .6), v: .25, w: 0, h: .05, s: .1, g: .7 }); }
        return out; },
      why(g) {
        const M = this.build(g), h = M.B.hp, p = [], w = x => watt(x / 1000), pct = g.cap ? ` (${nl(socOf(g) / g.cap * 100, 0)}%)` : '';
        if (M.src[0] > MIN) p.push(L(`van het net komt ${w(M.src[0])}`, `${w(M.src[0])} comes from the grid`)); else if (M.use[0] > MIN) p.push(L(`naar het net gaat ${w(M.use[0])}`, `${w(M.use[0])} goes to the grid`)); else if (M.have[0]) p.push(L('er gaat niets van of naar het net', 'nothing goes to or from the grid'));
        if (M.use[2] > MIN) p.push(L(`de accu laadt met ${w(M.use[2])}`, `the battery is charging at ${w(M.use[2])}`) + pct); else if (M.src[2] > MIN) p.push(L(`de accu levert ${w(M.src[2])}`, `the battery supplies ${w(M.src[2])}`) + pct); else if (M.have[2]) p.push(L('de accu rust', 'the battery is resting') + pct);
        if (h.any && h.el > 60 && !g.pump) p.push(g.src.carrier === 'heat' ? L(`de warmtepomp levert ${w(h.q)} warmte`, `the heat pump supplies ${w(h.q)} of heat`) : L(`de warmtepomp maakt van ${w(h.el)} ${HM_DATA.word(2, 'nl')} ${w(h.q)} warmte`, `the heat pump turns ${w(h.el)} of ${HM_DATA.word(2, 'en')} into ${w(h.q)} of heat`));
        else if (h.any && h.el > 60 && h.q > h.el) p.push(L(`de warmtepomp maakt van ${w(h.el)} stroom ${w(h.q)} warmte`, `the heat pump turns ${w(h.el)} of power into ${w(h.q)} of heat`)); else if (h.any) p.push(L('de warmtepomp staat stil', 'the heat pump is idle'));
        if (M.B.sun > 20) p.push(M.src[1] > 20 ? L(`de zon geeft ${w(M.src[1])} stroom en ${w(M.B.sun)} warmte`, `the sun gives ${w(M.src[1])} of power and ${w(M.B.sun)} of heat`) : L(`de zon geeft ${w(M.B.sun)} warmte`, `the sun gives ${w(M.B.sun)} of heat`));
        return p.join(', '); },
      name1(M, id) { const n = M.nodes[id]; return n ? n.name : id === 'zon' ? CAR[1] : id === 'brandstof' ? FUEL : L('Buitenlucht', 'Outside air'); },
      tip(g, q, i) { const o = own[i], M = this.net; if (o < 0 || !M || o < 1000 && !M.bands[o]) return; const w = isNow(g) ? L('nu', 'now') : L('volgens het plan en het model', 'according to the plan and the model'); if (o >= 1000) { const n = Object.values(M.nodes)[o - 1000]; return n && (n.r !== undefined ? [`${n.name}, ${deg(temp(g, n.r))}`, `${L('erin en eruit', 'in and out')} ${watt(n.W / 1000)}`, w] : [n.name, watt(n.W / 1000), w]); }
        const b = M.bands[o]; return [b.a === b.b ? this.name1(M, b.a) : `${this.name1(M, b.a)} → ${this.name1(M, b.b)}`, watt(b.W / 1000), w]; },
      span(i) { const o = own[i]; if (o < 0) return [-1, -1]; let a = i, b = i + 1; while (a > 0 && own[a - 1] === o) a--; while (b < N && own[b] === o) b++; return [a, b]; },
      labels(g) {
        const M = this.build(g), Q = [], big = n => n.W > M.step * 90 && !g.tall; const kw = this.unit(M);
        for (const n of Object.values(M.nodes)) { const lie = n.up[1] < .5, top = add(n.p, n.up, lie ? n.h / 2 : n.h), t = n.id[0], b = watt(n.W / 1000), over = add(top, UP, lie ? .45 : .14), l = { id: 'n' + n.id, p: over, a: n.name, b, big: big(n), rank: n.W, slip: n.W > MIN };
          if (n.id === 'bus' || n.id === 'huis') { l.p = add(over, UP, .3); l.soft = n.id === 'bus' ? 1 : 0; } else if (t === 'u' || t === 's') { l.pick = { g: 'C', a: n.c }; if (t === 'u' && n.c !== 4 && n.c !== 6 && !lie) { l.p = add(add(n.p, n.up, n.h / 2), n.dir, .3); l.left = 1; l.big = 0; } if (n.W <= MIN) { l.soft = 1; l.big = 0; } if (n.c === 2 && n.W > MIN && g.cap) l.a += `, ${nl(socOf(g) / g.cap * 100, 0)}%`; } else if (t === 'r') { l.p = lie ? over : add(add(n.p, n.up, n.h / 2), [.1, 0, .5]); l.b = deg(temp(g, n.r)); l.big = 0; l.pick = { g: 'R', a: n.r }; } else if (t === 'o') { l.p = add(add(n.p, n.up, n.h / 2), n.dir, .3); l.left = 1; l.big = 0; }
          Q.push(l); }
        const air = M.bands.find(b => b.a === 'lucht'); if (air) Q.push({ id: 'nair', p: add(air.p, UP, .5), a: L('Buitenlucht', 'Outside air'), b: watt(air.W / 1000) });
        const fuel = M.bands.find(b => b.a === 'brandstof'); if (fuel) Q.push({ id: 'ngas', p: add(fuel.p, UP, .5), a: FUEL, b: watt(M.B.hp.el / 1000) });
        if (M.disc) Q.push({ id: 'nzon', p: add(M.disc, UP, 1.2), a: CAR[1], b: '' });
        Q.push({ id: 'nmaat', p: add(M.rule, UP, M.sc * 1000 * kw + .25), a: `${L('schaal', 'scale')} ${watt(kw)}`, soft: 1 });
        return Q; },
    };
    // ---------- seven days as mountain ranges
    const wk = g => g.wp && g.wp[1] - g.wp[0] > .012 ? 'price' : 'heat';
    const week = {
      id: 'week', name: L('Week', 'Week'), need: g => !!g.week, top: 120, sky: ['#33636b', '#1a3a40'],
      get text() { return wk(g0) === 'price' ? L('Zeven dagen als bergketens: de hoogte is de verwachte stroomprijs. Daarboven zweeft de buitentemperatuur; de dikte is de onzekerheid en die groeit met de dagen.', 'Seven days as mountain ranges: the height is the expected power price. The outside temperature floats above; its thickness is the uncertainty, which grows with the days.') : L('Zeven dagen als bergketens: de hoogte is het verwachte verbruik van de verwarming. Daarboven zweeft de buitentemperatuur; de dikte is de onzekerheid en die groeit met de dagen.', 'Seven days as mountain ranges: the height is the expected use of the heating. The outside temperature floats above; its thickness is the uncertainty, which grows with the days.'); },
      p: (d, h) => [(h - 11.5) * .92, (3 - d) * 2.15], cam: () => ({ yaw: -.4, pitch: .4, pts: box([-13, 13, 0, 7.9, -7.6, 8.4]) }),
      ty(g, T) { return 5.3 + (T - g.wt[0]) / Math.max(4, g.wt[1] - g.wt[0]) * 2.2; },
      lay(g, Z) {
        const W = g.week, WN = W.length, n = Math.floor(BC / 168), nx = n < 30 ? 3 : 5, nz = Math.max(1, Math.floor(n / nx)), mm = Math.floor((BD - BC) / 168), k0 = wk(g), hx = Math.max(.1, ...W.map(q => q.heat || 0)), mxp = g.wp ? Math.max(.01, g.wp[1]) : 1;
        const val = x => { const i = clamp(x, 0, WN - 1), a = Math.floor(i), b = Math.min(WN - 1, a + 1), v = q => k0 === 'price' ? q.price ?? 0 : q.heat || 0; return v(W[a]) + (v(W[b]) - v(W[a])) * (i - a); };
        for (let c = 0; c < 168; c++) { const w = W[c], [x, z] = this.p((c / 24) | 0, c % 24);
          for (let k = 0; k < n; k++) { const ix = k % nx, iz = (k / nx) | 0, i = c * n + k; if (!w || iz >= nz) { Z.hide(i, x, 0, z); continue; } const u = (ix + .5) / nx - .5, v = (iz + .5) / nz * 2 - 1, p = val(c + u), y = clamp(p / (k0 === 'price' ? mxp : hx), .03, 1) * 3 * Math.pow(Math.cos(v * 1.45), .8); Z.set(i, x + u * .92, y / 2, z + v * .92, .92 / nx * .98, Math.max(.05, y), 1.84 / nz * .98, k0 === 'price' ? pc(p) : CC[4], 0, (.82 + .18 * (1 - Math.abs(v))) * (k0 === 'price' ? 1 : .6 + .4 * p / hx)); }
          for (let k = 0; k < mm; k++) { const i = BC + c * mm + k; if (!w) { Z.hide(i, x, 6, z); continue; } const q = (k + .5) / mm, T = w.lo + (w.hi - w.lo) * q, y1 = this.ty(g, w.lo), y2 = this.ty(g, w.hi), mid = Math.abs(q - .5) < .6 / mm * 2; Z.set(i, x + (k % 2 - .5) * .42, y1 + (y2 - y1) * q, z, .4, Math.max(.05, (y2 - y1) / mm * 2.1), mid ? .3 : .16, oc(T), mid ? .45 : .06, mid ? 1.05 : .8); } }
        for (let i = 168 * n; i < BC; i++) Z.hide(i, 0, 0, 0); for (let i = BC + 168 * mm; i < BD; i++) Z.hide(i, 0, 5, 0);
        plate(Z, -11.4, 11.4, -7.8, 7.8, -.08, u => Math.floor(new Date((W[0].t + clamp(Math.floor(u * 24.8 - .4), 0, 23) * 3600) * 1000).getHours() / 6) % 2);
      },
      tip(g, q, i) { const n = i < 0 ? -1 : i < BC ? Math.floor(i / Math.floor(BC / 168)) : i < BD ? Math.floor((i - BC) / Math.floor((BD - BC) / 168)) : -1, w = g.week[n]; if (!w) return null; const d = new Date(w.t * 1000), z = w.z.filter(r => num(r[1])).slice(0, 3); return [`${dayWord(g, d)} ${String(d.getHours()).padStart(2, '0')}:00`, [num(w.price) ? `${L('stroom', 'power')} ${eur(w.price)}` : '', `${L('buiten', 'outside')} ${nl(w.lo, 0)} ${L('tot', 'to')} ${nl(w.hi, 0)} °C`].filter(Boolean).join(', '), num(w.heat) ? `${L('verwarming', 'heating')} ${watt(w.heat / 1000)}${w.pv > 20 ? `, ${L('zon', 'sun')} ${watt(w.pv / 1000)}` : ''}` : '', ...z.map(r => `${r[0]} ${nl(r[1])} °C (${nl(r[2], 0)}–${nl(r[3], 0)})`)]; },
      labels(g) { const W = g.week, D = Math.floor(W.length / 24); return [...Array.from({ length: D }, (_, d) => { const [, z] = this.p(d, 0), s = W.slice(d * 24, d * 24 + 24).map(q => q.to); return { id: 'w' + d, p: [d % 2 ? -11.7 : 11.7, .3, z], left: 1 - d % 2, right: d % 2, a: d ? dayWord(g, new Date(W[d * 24].t * 1000)) : L('komend etmaal', 'next 24 hours'), b: `${nl(Math.min(...s), 0)} ${L('tot', 'to')} ${nl(Math.max(...s), 0)}°` }; }), ...[0, 6, 12, 18].map(h => ({ id: 'wh' + h, p: [(h - 11.5) * .92, .1, 8.3], a: String(new Date((W[0].t + h * 3600) * 1000).getHours()).padStart(2, '0') + ':00', soft: 1 }))]; },
    };
    // ---------- choices that HeatMind has worked out
    const PROF = n => TR(n);
    const keuzes = {
      id: 'keuzes', name: L('Keuzes', 'Choices'), left: 150, top: 60, need: g => g.opts.length > 1, sky: ['#335f58', '#1b3a36'],
      get text() { return g0.opts.some(o => o.set === 'bat') ? L('Wat HeatMind al voor je doorrekende. Links de verwarmingsprofielen: rechts kost meer, hoger zit dichter bij je wens. Rechts de accu: rechts bespaart meer, hoger houdt langer vol bij stroomuitval. Tik een bol aan om hem te bekijken.', 'What HeatMind has already worked out for you. On the left the heating profiles: further right costs more, higher is closer to your wish. On the right the battery: further right saves more, higher lasts longer in a power cut. Tap a sphere to look at it.') : L('Wat HeatMind al voor je doorrekende: elk profiel als bol. Rechts kost meer, hoger zit dichter bij je wens. Tik een bol aan om hem te bekijken.', 'What HeatMind has already worked out for you: every profile as a sphere. Further right costs more, higher is closer to your wish. Tap a sphere to look at it.'); },
      both: g => g.opts.some(o => o.set === 'bat') && g.opts.some(o => o.set === 'heat'),
      p(g, o) { const S = g.opts.filter(q => q.set === o.set), f = k => { const v = S.map(q => q[k]), a = Math.min(...v), b = Math.max(...v); return b - a < 1e-6 ? .5 : (o[k] - a) / (b - a); }, two = this.both(g), w = two ? 8 : 17, cx = two ? (o.set === 'heat' ? -6 : 6) : 0; return [cx + (f('x') - .5) * w, 1.2 + 6.2 * f('y'), (f('z') - .5) * 6 + (hash(g.opts.indexOf(o) + .2) - .5) * .8]; },
      cam: () => ({ yaw: -.2, pitch: .24, pts: box([-11.4, 11.4, 0, 9, -4.5, 4.5]) }),
      lay(g, Z) {
        const A = g.opts, Q = A.length, n = Math.floor(BC / Q), mm = Math.floor((BD - BC) / Q);
        A.forEach((a, q) => { const [x, y, z] = this.p(g, a), me = a.active, pick = g.pick === q, R = (a.set === 'heat' ? .85 : .5) * (me ? 1.2 : 1) * (pick ? 1.15 : 1), col = a.set === 'heat' ? tc(21.4 + a.y * .35) : CC[2];
          for (let k = 0; k < n; k++) { const v = 1 - 2 * (k + .5) / n, r = Math.sqrt(1 - v * v), f = k * 2.39996, s = R * 3.3 / Math.sqrt(n); Z.set(q * n + k, x + Math.cos(f) * r * R, y + v * R, z + Math.sin(f) * r * R, s, s, s, col, pick ? .6 : me ? .45 : .05, me || pick ? 1 : .8, f); }
          for (let k = 0; k < mm; k++) { const i = BC + q * mm + k, u = (k + .5) / mm; if (k > 90 && !me) { Z.hide(i, x, 0, z); continue; } const c = me ? mm : Math.min(mm, 91), v = (k + .5) / c; Z.set(i, x, v * Math.max(.1, y - R), z, me ? .12 : .045, y / c * 1.2, me ? .12 : .045, me ? WHITE : CREAM, me ? .4 : 0, me ? 1 : .5); } });
        for (let i = Q * n; i < BC; i++) Z.hide(i, 0, 0, 0); for (let i = BC + Q * mm; i < BD; i++) Z.hide(i, 0, 0, 0);
        const two = this.both(g); plate(Z, -11.2, 11.2, -4.6, 4.6, -.08, (u, v) => two && Math.abs(u - .5) < .018 ? 0 : (Math.floor(u * 11) + Math.floor(v * 5)) % 2);
      },
      optOf: (g, i) => { const Q = g.opts.length, a = Math.floor(BC / Q), b = Math.floor((BD - BC) / Q), q = i < 0 ? -1 : i < BC ? Math.floor(i / a) : i < BD ? Math.floor((i - BC) / b) : -1; return q >= 0 && q < Q ? q : -1; },
      words(o) { const r = o.r; return o.set === 'heat' ? [PROF(r.profile), `${eur(r.energie)} ${L('voor', 'for')} ${nl(r.kwh, 0)} kWh`, r.kh_onder > .05 ? `${nl(r.kh_onder)} ${L('graaduren te koud', 'degree hours too cold')}` : L('nergens te koud', 'nowhere too cold'), `${nl(r.kh_voorkeur || 0)} ${L('graaduren naast je wens', 'degree hours off your wish')}`] : [`${L('Handel', 'Trading')} ${nl(r.trading, 1)}, ${L('ondergrens', 'floor')} ${nl(r.safety_pct, 0)}%`, `${L('bespaart', 'saves')} ${eur(r.saving_eur)} ${L('per week', 'per week')}`, `${nl(r.backup_h)} ${L('uur stroom bij uitval', 'hours of power in a cut')}`, `${nl(r.cycles)} ${L('laadcycli', 'charge cycles')}`]; },
      tip(g, q, i) { const o = g.opts[this.optOf(g, i)]; return o && this.words(o).concat(o.active ? [L('zo staat het nu', 'this is the current setting')] : []); },
      labels(g) { const two = this.both(g), Q = g.opts.map((o, q) => { if (o.set === 'bat' && !o.active && g.pick !== q) return null; const p = this.p(g, o), big = o.active || g.pick === q; return { id: 'o' + q, p: [p[0], p[1] + 1.25, p[2]], a: o.set === 'heat' ? PROF(o.id) : L('Accu nu', 'Battery now'), b: o.set === 'heat' ? eur(o.x) : eur(o.x), big, pickOpt: q }; }).filter(Boolean), ax = (id, x, a) => Q.push({ id, p: [x, -.4, 4.8], a, soft: 1 });
        if (two) { ax('x1', -9.6, L('goedkoper', 'cheaper')); ax('x2', -2.4, L('duurder', 'dearer')); ax('x3', 2.6, L('bespaart minder', 'saves less')); ax('x4', 9.4, L('bespaart meer', 'saves more')); } else { ax('x1', -9, L('goedkoper', 'cheaper')); ax('x2', 9, L('duurder', 'dearer')); } return Q; },
    };
    // ---------- the same house twice
    const past0 = (g, m) => at(m.cum, X.W ? g.t : Math.max(X.NOW, g.t));
    const tweeling = {
      id: 'tweeling', name: L('Tweeling', 'Twin'), need: g => g.hasBase, house: 1, text: L('Hetzelfde huis, hetzelfde weer. Links het plan van HeatMind, rechts wat het normale schema zou doen. ' + (X.W ? 'Elke munt is een cent aan verwarming sinds het begin, elke laag een euro.' : 'Elke munt is een cent aan verwarming vanaf nu, elke laag een euro. Laat de tijd lopen.') + '', 'The same house, the same weather. On the left HeatMind’s plan, on the right what the normal schedule would do. ' + (X.W ? 'Every coin is a cent of heating since the start, every layer a hundred.' : 'Every coin is a cent of heating from now on, every layer a hundred. Let time run.') + ''),
      top: 206, cam: () => ({ yaw: 0, pitch: .36, pts: [...box([-11, 11, 0, TOP * .74 + 2.4, -4, -1]), ...box([-12, 12, 0, .2, 0, 7])] }),
      lay(g, Z) {
        [[g.m, -6.6, 0], [g.base, 6.6, 1]].forEach(([m, ox, half]) => { rooms(Z, g, m, { S: .74, ox, oz: -1.5, half, e: .16 }); shell(Z, g, { S: .74, ox, oz: -1.5, half, e: .3 }); });
        const G = BD + brick.length, R = BF - G, cold = at(g.w.To, g.t) < 0; for (let k = 0; k < R; k++) { const s = Math.sqrt(24 * 12.6 / R) * 1.01, nx = Math.floor(24 / s), full = ((k / nx) | 0) < Math.floor(R / nx), x = -12 + (k % nx + .5) * s, z = -6.5 + (((k / nx) | 0) + .5) * s; Z.set(G + k, x, -.12, z, full ? s * .97 : 0, .16, full ? s * .97 : 0, Math.abs(x) < 1.9 ? PLATE : cold ? SNOW : hash(k) > .5 ? GRASS : GRASS2, 0, .9 + .15 * hash(k + .1)); }
        const half = (BD - BC) >> 1;
        [[g.m, -1.35], [g.base, 1.35]].forEach(([m, x], q) => { const c = past0(g, m) * 100, n = Math.min(half, Math.round(Math.abs(c))); for (let k = 0; k < half; k++) { const i = BC + q * half + k, l = (k / 100) | 0, j = k % 100, px = x + (j % 10 - 4.5) * .17, pz = 4 + (((j / 10) | 0) - 4.5) * .17; if (k >= n) Z.hide(i, px, 6, pz); else Z.set(i, px, .04 + l * .24, pz, .15, .19, .15, c < 0 ? CC[2] : WARM, l === Math.floor(n / 100) ? .35 : .05, .8 + .25 * hash(k)); } });
      },
      who: l => l ? 'HeatMind' : L('Normaal schema', 'Normal schedule'),
      tip(g, q) { const l = g.hx < 0, m = l ? g.m : g.base; if (q.g === 'C') return [this.who(l), `${eur(past0(g, m))} ${L('verwarming vanaf nu', 'of heating from now on')}`, L('een munt is een cent', 'a coin is a cent')]; if (q.g === 'R') return [`${ROOMS[q.a].name}, ${this.who(l)}`, m.kT[q.a][q.h] ? `${nl(m.T[q.a][q.h])} °C, ${when(g, q.h)}` : L('geen meting', 'no reading')]; },
      labels(g) { const h = hour(g), y = TOP * .74 + 2.6, top = m => .7 + Math.abs(past0(g, m)) * .24, lb = (id, m, x, l) => ({ id, p: [x, y, -1.5], a: this.who(l), b: m.hp ? watt(m.hp[h]) : '', big: 1 }); return [lb('t1', g.m, -6.6, 1), lb('t2', g.base, 6.6, 0), { id: 't3', p: [-1.35, top(g.m), 4], a: '', b: eur(past0(g, g.m)), big: 1 }, { id: 't4', p: [1.35, top(g.base), 4], a: '', b: eur(past0(g, g.base)), big: 1 }]; },
    };
    // ---------- predicted against measured, 48 hours, one room
    const LN = 192;
    const leren = {
      id: 'leren', name: L('Leren', 'Learning'), sky: ['#3a5d66', '#1c353c'],
      get text() { return X.W ? L('De gemeten uren van één kamer als twee strengen: gemeten, en wat het model een uur eerder voorspelde. Elke sport is de fout van dat moment. De rest vult zich terwijl de dagen gaan.', 'The measured hours of one room as two strands: measured, and what the model predicted an hour earlier. Every rung is the error of that moment. The rest fills up as the days go by.') : L('De laatste 48 uur van één kamer als twee strengen: gemeten, en wat het model een uur eerder voorspelde. Elke sport is de fout van dat moment. Hoe dichter de strengen bij elkaar, hoe beter het model je huis kent.', 'The last 48 hours of one room as two strands: measured, and what the model predicted an hour earlier. Every rung is the error of that moment. The closer the strands, the better the model knows your house.'); },
      top: 60, cam: () => ({ yaw: -.3, pitch: .2, pts: box([-12.6, 12.6, 0, 6.6, -3, 3.8]) }), edge(g, Q, i) { const d = new Date((Q.L[Math.max(0, Q.L.length - LN)].t + i * 900) * 1000); return `${dayWord(g, d)} ${String(d.getHours()).padStart(2, '0')}:00`; }, room: g => g.lr ?? Math.max(0, g.learn.reduce((b, l, i, A) => l.n > A[b].n ? i : b, 0)),
      lay(g, Z) {
        const Q = g.learn[this.room(g)] || { L: [], n: 0 }, q0 = Math.max(0, Q.L.length - LN), n = Math.floor(BC / LN / 2), mm = Math.floor((BD - BC) / LN), ph = g.calm ? 0 : g.time * .12, it = h => Q.L[q0 + h];
        const P = (h, s, err) => { const a = h / LN * PI2 * 3 + ph, R = .45 + Math.min(2.7, err * 2.6); return [(h - (LN - 1) / 2) * .125, 3.7 + Math.cos(a) * R * s, Math.sin(a) * R * s]; };
        for (let h = 0; h < LN; h++) { const l = it(h), ok = l && l.ok; for (let s = 0; s < 2; s++) { const [x, y, z] = P(h, s ? 1 : -1, ok ? l.err : 0); for (let k = 0; k < n; k++) { const i = (h * 2 + s) * n + k; if (!ok) { Z.hide(i, x, 3.7, 0); continue; } const f = k / n * PI2, r = .17; Z.set(i, x, y + Math.cos(f) * r, z + Math.sin(f) * r, .13, .11, .11, s ? CREAM : tc(l.m), s ? .1 : .16, 1); } }
          const a = P(h, -1, ok ? l.err : 0), b = P(h, 1, ok ? l.err : 0); for (let k = 0; k < mm; k++) { const i = BC + h * mm + k, u = (k + .5) / mm; if (h % 2 || !ok) { Z.hide(i, a[0], 3.7, 0); continue; } Z.set(i, a[0], a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, .05, .07, .07, tc(18.6 + l.err * 4), l.err > .5 ? .25 : 0, .9); } }
        for (let i = LN * 2 * n; i < BC; i++) Z.hide(i, 0, 3.7, 0); for (let i = BC + LN * mm; i < BD; i++) Z.hide(i, 0, 3.7, 0);
        plate(Z, -12.6, 12.6, -3.4, 3.4, -.08, u => { const l = it(Math.min(LN - 1, Math.floor(u * LN))); return l ? Math.floor(new Date(l.t * 1000).getHours() / 6) % 2 : 0; });
      },
      live: 1,
      tip(g, q, i) { const Q = g.learn[this.room(g)]; if (!Q) return null; const n = Math.floor(BC / LN / 2), mm = Math.floor((BD - BC) / LN), h = i < 0 ? -1 : i < BC ? Math.floor(i / n / 2) : i < BD ? Math.floor((i - BC) / mm) : -1, l = h < 0 ? null : Q.L[Math.max(0, Q.L.length - LN) + h]; if (!l || !l.ok) return null; const d = new Date(l.t * 1000); return [`${dayWord(g, d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, `${L('gemeten', 'measured')} ${nl(l.m)} °C, ${L('voorspeld', 'predicted')} ${nl(l.p)} °C`, `${L('fout', 'error')} ${nl(l.err, 2)} °C`]; },
      labels(g) { const r = this.room(g), Q = g.learn[r]; if (!Q || Q.n < 4) return [{ id: 'l0', p: [0, 3.7, 0], a: L('Nog geen voorspellingen om te vergelijken; dit vult zich vanzelf in de komende uren', 'No predictions to compare yet; this fills by itself in the coming hours') }]; const ok = Q.L.filter(l => l.ok), m = ok.reduce((s, l) => s + l.err, 0) / ok.length; return [{ id: 'l1', p: [-12.6, 6.2, 0], left: 1, big: 1, a: ROOMS[r].name, b: `${nl(m, 2)}° ${L('fout gemiddeld', 'average error')}` }, { id: 'l2', p: [-12.6, .4, 3.8], left: 1, a: X.W ? this.edge(g, Q, 0) : L('48 uur geleden', '48 hours ago'), soft: 1 }, { id: 'l3', p: [12.6, .4, 3.8], right: 1, a: X.W ? this.edge(g, Q, LN) : L('nu', 'now'), soft: 1 }, { id: 'l4', p: [12.6, 6.2, 0], right: 1, a: L('kleur: gemeten, crème: voorspeld', 'colour: measured, cream: predicted'), soft: 1 }]; },
    };
    // ---------- one room unfolded: the wall becomes a large chart, the floor rolls out in lanes
    const kamer = {
      id: 'kamer', sky: ['#2f6263', '#19393b'], text: L('De wand is de temperatuur: wit is wat er ingesteld staat, amber de ondergrens. Op de vloer liggen de apparaten en de stroomprijs op dezelfde uren.', 'The wall is the temperature: white is the setpoint, amber the lower limit. On the floor lie the devices and the power price at the same hours.') + (NR > 1 ? L(' De andere kamers staan ernaast.', ' The other rooms stand beside it.') : ''),
      top: 190, cam: g => g.tall ? { yaw: 0, pitch: .42, pts: box([-8.6, 8.6, 0, 12.2, -2.6, -2.6]).concat(box([-8.4, 8.4, 0, 0, 0, 5])) } : { yaw: 0, pitch: .36, pts: [...box([-11.8, 11.8, .2, 7, -2.6, -2]), ...box([-8.4, 11, 0, 0, 0, 5])] },
      lanes: g => [4, 1, 7, 0, 6].filter(c => g.series[c]).slice(0, 3),
      why(g) { const r = g.sel.a, q = ROOMS[r], n = q.inputs, W = flowOut(g, r); if (isNow(g) && Object.keys(n).length) { const p = [], a = (k, t) => { if (num(n[k]) && Math.abs(n[k]) > 15) p.push(`${t} ${watt(n[k] / 1000)}`); }; a('radiator', L('verwarming', 'heating')); a('zon', L('zon', 'sun')); a('intern', L('mensen en apparaten', 'people and devices')); a('ventilatie', L('ventilatie', 'ventilation')); return `${p.join(', ')}. ${L('Naar buiten gaat', 'To the outside goes')} ${watt(W / 1000)}.`; } return `${L('Volgens het model gaat', 'According to the model')} ${watt(W / 1000)} ${L('naar buiten.', 'goes outside.')}`; },
      nb(g, r) { const l = ROOMS.map((_, i) => i).filter(i => i !== g.sel.a), k = l.indexOf(r), s = k % 2 ? 1 : -1, rows = Math.ceil(l.length / 2); if (g.tall) { const c = Math.min(4, l.length); return [(k % c - (c - 1) / 2) * 4.6, 11.2 - Math.floor(k / c) * 2.5, -2.6]; } const st = Math.min(1.72, 6.2 / Math.max(1, rows)); return [s * 10.6, .7 + ((k / 2) | 0) * st, -1.2 + ((k / 2) | 0) * .2]; },
      lay(g, Z) {
        const m = g.m, r = g.sel.a, hh = hour(g), W = 16, [lo, hi] = g.tr, HT = 5.6, st = (hi - lo) / KR;
        for (let a = 0; a < NR; a++) for (let h = 0; h < H; h++) for (let k = 0; k < KR; k++) {
          const i = iR(a, h, k);
          if (a !== r) { const [x, y, z] = this.nb(g, a), v = 1 - 2 * (h * KR + k + .5) / (H * KR), s = Math.sqrt(1 - v * v), f = (h * KR + k) * 2.39996, R = .55; Z.set(i, x + Math.cos(f) * s * R, y + v * R, z + Math.sin(f) * s * R, .085, .085, .085, tc(temp(g, a)), .06); continue; }
          const T = m.T[r][h], l = tl(g, k, KR), on = m.kT[r][h] && T >= l - st / 2, ws = m.P[r] && Math.abs(l - m.P[r][h]) <= st / 2, bd = !ws && m.lo[r] && m.lo[r][h] !== null && Math.abs(l - m.lo[r][h]) <= st / 2, now = h === hh;
          Z.set(i, (h - MID) * W / H, .2 + (k + .5) / KR * HT, -2.6 + (now ? .14 : 0) + (ws || bd ? .16 : 0), W / H * (on || ws || bd ? .93 : .16), HT / KR * (ws || bd ? .3 : on ? .95 : .16), on ? .3 : .06, ws ? WHITE : bd ? AMBER : on ? tc(T) : DIM, ws ? .4 : bd ? .1 : on ? (now ? .5 : .04) : 0, on && !ws ? shade(h, .6) : 1);
        }
        const LN1 = this.lanes(g);
        for (let c = 0; c < 8; c++) { const q = LN1.indexOf(c); for (let h = 0; h < H; h++) for (let k = 0; k < KC; k++) { const i = iC(c, h, k), x = (h - MID) * W / H, j = (k / 2) | 0; if (q < 0 || !g.known[c][h] && j) { Z.hide(i, x, .1, 5); continue; } const kn = g.known[c][h], ht = kn ? Math.max(.03, norm(g, c, h) * 1.5) : .03, LL = KC / 2; Z.set(i, x, .04 + (kn ? (j + .5) * ht / LL : 0), -.6 + q * 1.9 + (k % 2 - .5) * .5, W / H * .92, kn ? ht / LL * .96 : .04, .47, kn ? cLit(g, c, h) : DIM, h === hh ? .55 : .04, h < X.NOW ? .55 : 1); } }
        plate(Z, -W / 2 - .3, W / 2 + .3, -3, 4.4, -.08, u => bands(g, (u * (W + .6) - .3) / W * H));
      },
      paths(g) { const r = g.sel.a, P = [], T = temp(g, r); for (const e of g.edges) if (e.i === r || e.j === r) { const o = e.i === r ? e.j : e.i, x = flowAB(g, e) * (e.i === o ? 1 : -1), p = this.nb(g, o), s = Math.sign(p[0]) || 1; P.push(swap(p, g.tall ? [p[0] * .8, 5.6, -2.3] : [s * 7.6, 1.2, -2.2], x, 8 + Math.min(90, Math.abs(x) * 1.2), tc(Math.max(T, temp(g, o)) + .5), { up: .7, w: .25, s: .15 })); } return P; },
      sheet: g => ({ p: [(g.t - H / 2) * 16 / H, 1.1, .9], s: [.05, 2.2, 6.6], o: .2 }),
      labels(g) { const r = g.sel.a, m = g.m, h = hour(g), W = 16, [lo, hi] = g.tr; return [{ id: 'kt', p: g.tall ? [-8.1, 6.4, -2.6] : [-8.1, 6.7, -2.6], left: 1, big: 1, a: ROOMS[r].name, b: deg(temp(g, r)) + 'C' }, ...ROOMS.map((q, o) => { if (o === r) return null; const e = g.edges.find(e => e.i === o && e.j === r || e.j === o && e.i === r), x = e ? flowAB(g, e) * (e.i === o ? 1 : -1) : 0; return { id: 'kn' + o, p: this.nb(g, o).map((v, i) => i === 1 ? v - .75 : v), a: q.name, b: g.tall ? '' : e && Math.abs(x) >= 1 ? (x >= 0 ? L('geeft ', 'gives ') : L('krijgt ', 'gets ')) + watt(Math.abs(x) / 1000) : deg(temp(g, o)), pick: { g: 'R', a: o }, soft: 1 }; }).filter(Boolean),
        ...this.lanes(g).map((c, q) => ({ id: 'k' + c, p: [g.tall ? 4 : 8.6, g.tall ? .9 : .3, -.6 + q * 1.9], left: 1, a: CAR[c], b: c === 7 ? eur(g.w.price[h]) : carrierText(g, c, h).split(', ')[0] })),
        ...[14, 18, 22, 26].filter(q => q > lo && q < hi).map(q => ({ id: 'ky' + q, p: [-8.5, .2 + (q - lo) / (hi - lo) * 5.6, -2.6], a: q + '°', soft: 1 })), ...hourMarks(g, q => (q - MID) * W / H, -.1, 4.9)]; },
    };
    function cube(Z) { const s = Math.ceil(Math.cbrt(N)); for (let i = 0; i < N; i++) { const x = i % s, z = ((i / s) | 0) % s, y = (i / s / s) | 0, q = 7 / s; Z.set(i, (x - s / 2 + .5) * q, (y - s / 2 + .5) * q + 1, (z - s / 2 + .5) * q, q * .94, q * .94, q * .94, i < BC ? tc(16 + 6 * hash((i / KR / H) | 0)) : CREAM, 0, .9); } }
    const ALL = [huis, plat, tijd, stroom, accu, warmte, energie, week, keuzes, tweeling, leren];
    return { N, NC: BD - BC, ALL, kamer, CAR, HX, KIND: { meaning, thing, defTip }, fan, streams, weatherGrains, cube, setPrices, sky, at, nl, eur, watt, deg, clock, when, hod, hour, isNow, temp, socOf, power, carrierText, reasonNl, tempHex, priceHex, evPct, num, accu, energie, balance, facing, ROOMS, WH };
  };
})();
