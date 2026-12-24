import { solve, defaults, weather, alternatives, week, learning, PROFILES, ROOMS, CARRIERS, H, NOW, hod } from './sim.js';
import { Swarm, Stage, THREE, hash } from './zwerm.js';
import { VIEWS, KAMER, fan, thing, setup, meaning, streams, weatherGrains, cube, defTip, at, nl, eur, watt, clock, tempHex, priceHex, rc, ringAt } from './beelden.js';

const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 560 || (navigator.hardwareConcurrency || 8) < 4;
let stage;
try { stage = new Stage($('doek'), small); } catch (e) { document.body.insertAdjacentHTML('beforeend', '<p class="web">Deze pagina tekent in 3D en heeft WebGL nodig. Zet hardwareversnelling aan in je browser, of open de pagina op een ander apparaat.</p>'); throw e; }
const N = setup(small), Z = new Swarm(N); stage.scene.add(Z.mesh);

// ---------- toestand
let s = defaults(), view = VIEWS[0], playing = false, dirty = true, tour = 0;
const g = { s, t: NOW, e: .42, cut: 0, cutz: 99, sel: null, alts: [], altBest: -1, learn: learning(), week: week(s), calm, time: 0, night: 0, hx: 0, tall: false };
Object.assign(g, { ...solve(s, 260) }); g.m = g.mpc;
const cur = () => view.id !== 'tijd' && view.id !== 'stroom' && view.id !== 'plat' && g.sel && g.sel.g === 'R' && g.kamer ? KAMER : view;

// ---------- glazen kamers en het tijdblad
const glass = ROOMS.map(() => {
  const o = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const f = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })), l = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#fff6e6', transparent: true, opacity: 0 }));
  o.add(f, l); o.userData = { f, l, o: 0 }; stage.scene.add(o); return o;
});
const sheet = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0, depthWrite: false })); stage.scene.add(sheet);

// ---------- labels
const pool = new Map(); let labs = [];
function setLabels(list) {
  labs = list; const seen = new Set();
  for (const l of list) {
    seen.add(l.id); let q = pool.get(l.id);
    if (!q) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); d.append(a, b); d.className = 'lab'; $('labels').append(d); q = { d, a, b, p: [...l.p], w: 0, on: false }; pool.set(l.id, q); d.addEventListener('click', () => q.l.pick && choose(q.l.pick)); }
    q.l = l; const txt = l.a + '|' + (l.b || '');
    if (q.txt !== txt) { q.txt = txt; q.a.textContent = l.a; q.b.textContent = l.b || ''; q.b.style.display = l.b ? '' : 'none'; q.b.style.marginLeft = l.a ? '' : 0; q.w = 0; }
    const c = 'lab' + (l.big ? ' groot' : '') + (l.soft ? ' zacht' : '') + (l.pick ? ' klik' : ''); if (q.c !== c) { q.c = c; q.d.className = c; q.w = 0; }
  }
  for (const [id, q] of pool) if (!seen.has(id)) { q.l = null; if (!q.on) { q.d.remove(); pool.delete(id); } }
}
const v3 = new THREE.Vector3();
function placeLabels(W, Hh, dt) {
  const boxes = [], k = 1 - Math.exp(-9 * dt), show = Z.age > .75 || calm, top = $('uitleg').parentElement.getBoundingClientRect(), under = $('onder').getBoundingClientRect(), R = W - stage.rig.pad.r;
  if (Z.age > .6) boxes.push([top.left, top.top, top.right, top.bottom]);
  for (const [id, q] of [...pool].sort((a, b) => (b[1].l?.big ? 1 : 0) - (a[1].l?.big ? 1 : 0) || (a[1].l?.soft ? 1 : 0) - (b[1].l?.soft ? 1 : 0))) {
    const l = q.l; let on = !!l && show;
    if (l) {
      for (let j = 0; j < 3; j++) q.p[j] += (l.p[j] - q.p[j]) * (Z.age < .8 ? 1 : k);
      if (!q.w) { q.w = q.d.offsetWidth; q.h = q.d.offsetHeight; }
      v3.set(...q.p).project(stage.rig.cam); let x = (v3.x * .5 + .5) * W - (l.left ? 0 : l.right ? q.w : q.w / 2); if (x < 6 && x > 6 - q.w * .55) x = 6; else if (x + q.w > R - 6 && x < R - q.w * .5) x = R - 6 - q.w; const y = (-v3.y * .5 + .5) * Hh - q.h / 2, r = [x - 3, y - 2, x + q.w + 3, y + q.h + 2];
      if (v3.z > 1 || x < 2 || x + q.w > R - 2 || y < 2 || y + q.h > under.top - 2) on = false;
      if (on) for (const b of boxes) if (r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]) { on = false; break; }
      if (on) boxes.push(r);
      q.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    if (on !== q.on) { q.on = on; q.d.style.opacity = on ? 1 : 0; q.d.style.pointerEvents = on && l.pick ? 'auto' : 'none'; if (!l && !on) setTimeout(() => { if (!q.l) { q.d.remove(); if (pool.get(id) === q) pool.delete(id); } }, 300); }
  }
}

// ---------- een beeld opbouwen
function layout() {
  const v = cur(); g.cutz = g.cut < .02 ? 99 : 3.95 - g.cut * 7.2; const h = hod(g.t | 0) + g.t % 1; g.night = Math.max(0, Math.min(1, h > 12 ? (h - 15.6) / 1.6 : (9 - h) / 1.2));
  v.lay(g, Z); setLabels(v.labels(g)); dirty = false;
}
function go(v, o = {}) {
  view = v; g.kamer = !!o.kamer; if (!o.kamer && !o.keep) g.sel = null;
  if (v.id === 'keuzes') startAlts();
  Z.release(calm); dirty = true; layout(); ui(); aim(); if (!o.quiet && location.hash !== '#' + v.id) history.replaceState(null, '', '#' + v.id);
}
const aim = () => { if (stage.W) free(), stage.rig.aim(cur().cam(g), stage.W, stage.H); };
function choose(p) {
  stopTour();
  if (p.g === 'R') { if (view.id === 'tijd') { g.sel = g.sel && g.sel.a === p.a && g.sel.g === 'R' ? null : p; go(view, { keep: 1 }); } else { g.sel = p; go(view.id === 'plat' ? VIEWS[1] : view, { kamer: 1, keep: 1 }); } }
  else if (p.g === 'C') { if (view.id === 'stroom' && p.a < 7) { g.sel = g.sel && g.sel.a === p.a ? null : p; dirty = true; aim(); ui(); } else { g.sel = view.id === 'tijd' && g.sel && g.sel.g === 'C' && g.sel.a === p.a ? null : p; go(VIEWS[2], { keep: 1 }); } }
}
function back() { stopTour(); if (g.sel) { g.sel = null; go(view); } else { aim(); } }

// ---------- opnieuw plannen
let quick = 0;
function plan(final) {
  Object.assign(g, solve(s, final ? 200 : 70)); g.m = g.mpc; g.week = week(s); dirty = true; numbers(); timeline(); clearTimeout(quick); if (!final) quick = setTimeout(() => plan(true), 160); else if (view.id === 'keuzes') startAlts();
}
let gen = null;
function startAlts() { const key = JSON.stringify({ ...s, price: 0, offset: 0, profile: 0 }); if (g.altKey !== key) { g.altKey = key; g.alts = []; gen = alternatives(s); } nearest(); }
function nearest() { let b = 1e9; g.altBest = -1; g.alts.forEach((a, i) => { const d = Math.abs(Math.log((a.price + .2) / (s.price + .2))) + Math.abs(a.offset - s.offset) * 1.2; if (d < b) { b = d; g.altBest = i; } }); }
function stepAlts() {
  if (!gen) return; for (let k = 0; k < 3; k++) { const r = gen.next(); if (r.done) { gen = null; for (const a of g.alts) a.front = !g.alts.some(b => b.cost <= a.cost - .005 && b.under <= a.under + .001); break; } g.alts.push(r.value); }
  nearest(); dirty = true;
}

// ---------- waarom doet de planner dit
function reason() {
  const h = Math.min(H - 1, g.t | 0), m = g.m, p = g.w.price, ah = p.slice(h + 1, h + 11), mx = Math.max(p[h], ...ah), mn = Math.min(...ah, 9), hx = h + 1 + ah.indexOf(mx), hn = h + 1 + ah.indexOf(mn), pre = h === NOW ? 'Nu' : clock(h); if (cur() === KAMER) return `${pre}: ${KAMER.why(g, h)}`;
  if (s.outage && h >= NOW + 2 && h < NOW + 7) return `${pre}: het net is weg. De accu draagt het huis en heeft nog ${nl(at(m.soc, g.t), 1)} kWh.`;
  if (m.ev[h] > 1) return `${pre}: de auto laadt met ${watt(m.ev[h])}, want stroom kost maar ${eur(p[h])}.`;
  if (m.heat[h] > 3 && p[h] < mx * .72) return `${pre}: extra warmte de vloeren in voor ${eur(p[h])}, want om ${clock(hx)} kost stroom ${eur(mx)}.`;
  if (m.bat[h] < -2) return `${pre}: de accu levert ${watt(-m.bat[h])}, want stroom is ${eur(p[h])} waard.`;
  if (m.heat[h] < .25 && p[h] > mn * 1.3) return `${pre}: de verwarming wacht en het huis teert op warme vloeren. Om ${clock(hn)} zakt de prijs naar ${eur(mn)}.`;
  if (m.boil[h] > .3) return `${pre}: het warme water wordt opgewarmd voor de volgende douchebeurten.`;
  if (g.w.sun[h] > .3) return `${pre}: de zon levert ${watt(m.pv[h])} en warmt de woonkamer mee op.`;
  return `${pre}: ${watt(m.heat[h])} warmte is genoeg om alle kamers op temperatuur te houden.`;
}

// ---------- bediening
const press = (el, list, on, act) => { el.replaceChildren(...list.map(([id, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.id = 'k-' + id; b.setAttribute('aria-pressed', on(id)); b.onclick = () => { act(id); }; return b; })); };
const sld = [['comfort', v => nl(v) + '×'], ['price', v => nl(v) + '×'], ['offset', v => (v > 0 ? '+' : '') + nl(v) + '°'], ['ev', v => nl(v, 0) + ' kWh'], ['showers', v => nl(v, 0)]];
for (const [k, f] of sld) { const el = $('s-' + k); el.addEventListener('input', () => { s[k] = +el.value; $('o-' + k).textContent = f(s[k]); if (k === 'comfort' || k === 'price') { s.profile = ''; profiles(); } plan(); }); }
const IF = [['cold', 'Koude golf'], ['spike', 'Prijspiek'], ['outage', 'Stroom valt uit'], ['guests', 'Bezoek'], ['away', 'Niemand thuis'], ['window', 'Raam open']], SW = [['battery', 'Accu doet mee'], ['night', 'Nachtverlaging']];
const profiles = () => press($('profielen'), Object.keys(PROFILES).map(p => [p, p]), id => s.profile === id, id => { Object.assign(s, { sun: 0 }, PROFILES[id], { profile: id }); plan(); controls(); });
function controls() {
  for (const [k, f] of sld) { $('s-' + k).value = s[k]; $('o-' + k).textContent = f(s[k]); } profiles();
  press($('watals'), IF, id => id === 'window' ? s.window >= 0 : s[id], id => { if (id === 'window') s.window = s.window >= 0 ? -1 : g.sel && g.sel.g === 'R' ? g.sel.a : 0; else s[id] = !s[id]; plan(); controls(); if (view.id === 'huis') aim(); });
  press($('schakel'), SW, id => s[id], id => { s[id] = !s[id]; plan(); controls(); });
}
$('kamers').append(...ROOMS.map((r, i) => {
  const d = document.createElement('div'); d.className = 'kamer'; d.innerHTML = `<i></i><button type="button">${r.name}</button><b></b>` + (r.ctrl ? `<div class="stap"><button type="button" aria-label="${r.name} kouder">−</button><span></span><button type="button" aria-label="${r.name} warmer">+</button></div>` : '<div class="stap vast">niet geregeld</div>');
  const b = d.querySelectorAll('button'); b[0].onclick = () => choose({ g: 'R', a: i }); if (r.ctrl) { b[1].onclick = () => bump(i, -.5); b[2].onclick = () => bump(i, .5); } return d;
}));
function bump(i, x) { s.pref[i] = Math.max(14, Math.min(24, s.pref[i] + x)); plan(); numbers(); bar(); }
function numbers() {
  $('c-kost').textContent = eur(g.cost); $('c-spaar').textContent = eur(g.saved);
  [...$('kamers').children].forEach((d, i) => { const T = at(g.m.T[i], g.t); d.querySelector('i').style.background = tempHex(T); d.querySelector('b').textContent = nl(T) + '°'; const q = d.querySelector('.stap span'); if (q) q.textContent = nl(s.pref[i]) + '°'; });
}
$('beelden').append(...VIEWS.map(v => { const b = document.createElement('button'); b.type = 'button'; b.textContent = v.name; b.onclick = () => { stopTour(); go(v); }; v.btn = b; return b; }));
function slider(id, name, val, f, min = 0, max = 1, step = .01) { const l = document.createElement('label'); l.htmlFor = id; l.textContent = name; const i = document.createElement('input'); Object.assign(i, { type: 'range', id, min, max, step, value: val }); i.oninput = () => f(+i.value); l.append(i); return l; }
const btn = (name, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = f; return b; };
let barKey = '';
function bar() {
  const v = cur(), key = v.id + (g.sel ? g.sel.g + g.sel.a : ''), R = $('beeldregel'); if (key === barKey && v.id !== 'kamer') return; barKey = key;
  if (v.id === 'huis') R.replaceChildren(slider('s-uiteen', 'Uit elkaar', g.e, x => { g.e = x; dirty = true; aimSoft(); }), slider('s-snij', 'Doorsnijden', g.cut, x => { g.cut = x; dirty = true; }), btn('Rondleiding', startTour));
  else if (v.id === 'kamer') { const a = g.sel.a, r = ROOMS[a], l = slider('s-wens', `Wens ${nl(s.pref[a])}°`, s.pref[a], x => { s.pref[a] = x; l.firstChild.textContent = `Wens ${nl(x)}°`; plan(); }, 14, 24, .5); if (document.activeElement?.id === 's-wens') return; R.replaceChildren(btn('Terug', back), ...(r.ctrl ? [l] : [Object.assign(document.createElement('span'), { textContent: 'Deze kamer wordt niet geregeld' })]), btn(s.window === a ? 'Raam dicht' : 'Raam open', () => { s.window = s.window === a ? -1 : a; plan(); controls(); bar(); })); }
  else if (g.sel) R.replaceChildren(btn('Terug', back)); else R.replaceChildren();
}
const aimSoft = () => { const c = view.cam(g), y = stage.rig.g[0], p = stage.rig.g[1]; stage.rig.aim({ ...c, yaw: y, pitch: p }, stage.W, stage.H); };
const LEARN = [['Warmte vasthouden, woonkamer', '4,1', '5,6 kWh/°C', 38, 62], ['Warmteverlies hele huis', '265', '219 W/°C', 70, 52], ['Zon door de ramen', '1,0', '0,62', 80, 50], ['Rendement warmtepomp', '4,2', '3,8', 72, 58]], CHECK = ['Alle voelers geven waarden', 'Warmtepomp volgt het plan', 'Accu volgt het plan', 'Prijzen bekend tot morgen 24:00', 'Fout binnen de verwachte band'];
$('leerpaneel').innerHTML = '<h2>Wat het model leerde</h2>' + LEARN.map(([a, b, c, x, y]) => `<div class="meter" style="--a:${x}%;--b:${y}%"><span>${a}</span><b>${c}</b><div title="begon op ${b}"></div></div>`).join('') + '<p class="klein" style="border:0;padding:0">Grijs is de beginwaarde, koraal de geleerde.</p><h2 style="margin-top:14px">Controles</h2>' + CHECK.map(c => `<p class="toets"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>${c}</p>`).join('');
function ui() { const v = cur(); $('uitleg').textContent = v.text; VIEWS.forEach(q => q.btn.setAttribute('aria-current', q === view)); view.btn.scrollIntoView({ block: 'nearest', inline: 'center' }); $('leerpaneel').hidden = view.id !== 'leren'; bar(); numbers(); }

// ---------- tijdlijn
function timeline() {
  const c = $('lijndoek'), w = c.clientWidth, h = c.clientHeight, r = devicePixelRatio || 1; if (!w) return; c.width = w * r; c.height = h * r; const x = c.getContext('2d'); x.scale(r, r); x.clearRect(0, 0, w, h); const b = w / H, mx = Math.max(.5, ...g.w.price);
  for (let i = 0; i < H; i++) { const p = g.w.price[i] / mx * (h - 17); x.globalAlpha = i < NOW ? .45 : 1; x.fillStyle = priceHex(g.w.price[i]); x.beginPath(); x.roundRect(i * b + 1, h - 15 - p, Math.max(1, b - 2), p, 2); x.fill(); }
  x.globalAlpha = 1; x.fillStyle = '#b9cbc6'; x.font = '500 13px Figtree,system-ui,sans-serif'; x.textAlign = 'center'; for (const i of w < 420 ? [12, 20, 32, 44] : [2, 8, 12, 20, 26, 32, 38, 44]) x.fillText(i === 12 ? 'nu' : clock(i).slice(0, 2) + (w < 420 ? '' : ':00'), i * b + (i === 12 ? 0 : 0), h - 1);
  const tx = g.t * b; x.fillStyle = '#f8f0e2'; x.fillRect(tx - 1.5, 0, 3, h - 14); x.beginPath(); x.arc(tx, 5, 5, 0, 7); x.fill();
}
const setT = t => { g.t = Math.max(0, Math.min(H - .01, t)); dirty = true; $('s-tijd').value = g.t; $('klok').textContent = clock(g.t); $('s-tijd').setAttribute('aria-valuetext', clock(g.t)); timeline(); };
$('s-tijd').addEventListener('input', e => { play(false); setT(+e.target.value); });
function play(on) { playing = on; $('speelvorm').setAttribute('d', on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'); $('speel').setAttribute('aria-label', on ? 'Tijd stilzetten' : 'Tijd afspelen'); }
$('speel').onclick = () => { stopTour(); if (!playing && g.t > H - 1) setT(NOW); play(!playing); };
$('terug').onclick = () => { const d = defaults(); for (const k in s) delete s[k]; Object.assign(s, d); plan(true); controls(); ui(); };
$('paneelknop').onclick = () => { const o = document.body.classList.toggle('open'); $('paneelknop').textContent = o ? 'Sluiten' : 'Bediening'; $('paneelknop').setAttribute('aria-expanded', o); resize(); };

// ---------- rondleiding: alle beelden achter elkaar terwijl de tijd loopt
const TOUR = [['huis', .0, 0], ['huis', .75, 0], ['huis', .35, .55], ['tijd'], ['stroom'], ['warmte'], ['week'], ['keuzes'], ['tweeling'], ['leren'], ['plat'], ['huis', .42, 0]];
function startTour() { if (tour) return stopTour(); setT(NOW); play(true); let k = 0; const nxt = () => { const [id, e, c] = TOUR[k++]; if (e !== undefined) { g.e = e; g.cut = c; } const v = VIEWS.find(q => q.id === id); if (v === view && !g.sel) { dirty = true; barKey = ''; bar(); aim(); } else go(v); if (k === TOUR.length) { tour = 0; play(false); } else tour = setTimeout(nxt, 6500); }; nxt(); }
function stopTour() { if (tour) { clearTimeout(tour); tour = 0; play(false); } if (intro) { clearTimeout(intro); intro = 0; } }

// ---------- aanwijzen, slepen, knijpen
const cv = $('doek'), pts = new Map(); let moved = 0, pin = null, ray = new THREE.Raycaster(), last = null;
function target(x, y) {
  const c = new THREE.Vector2(x / stage.W * 2 - 1, 1 - y / stage.H * 2); ray.setFromCamera(c, stage.rig.cam); const r = Z.pick(ray.ray.origin, ray.ray.direction); let q = r.id >= 0 ? meaning(r.id) : null; g.hx = ray.ray.origin.x + ray.ray.direction.x * r.dist;
  if (cur().glass && g.e > .1 && (!q || q.g === 'D' || q.g === 'F' || q.g === 'W')) { const hit = ray.intersectObjects(glass.map(o => o.userData.f), false)[0]; if (hit && (r.id < 0 || q.g !== 'D' || hit.distance < r.dist)) q = { g: 'R', a: glass.findIndex(o => o.userData.f === hit.object), h: Math.min(47, g.t | 0), soft: 1 }; }
  if (q && !q.soft && cur().id === 'huis') q = thing(q, Math.min(47, g.t | 0));
  return { q, i: r.id };
}
function tipAt(x, y) {
  const { q, i } = target(x, y), v = cur(), T = $('tip'); last = { q, i }; let t = q && ((v.tip && v.tip(g, q, i)) || (!v.tip && defTip(g, q)));
  cv.classList.toggle('wijs', !!t); Z.hiA = Z.hiB = -1; if (t && q.lo !== undefined && !v.tip) { Z.hiA = q.lo; Z.hiB = q.hi; }
  if (!t) { T.hidden = true; return; }
  T.replaceChildren(...t.filter(Boolean).map((w, k) => { const e = document.createElement(k ? 'div' : 'b'); e.textContent = w; return e; })); T.hidden = false;
  const w = T.offsetWidth, h = T.offsetHeight; T.style.transform = `translate(${Math.max(8, Math.min(stage.W - w - 8, x + 16))}px,${y + h + 26 > stage.H ? y - h - 12 : y + 18}px)`;
}
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; $('tip').hidden = true; cv.classList.add('sleep'); idle = 0; });
cv.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) { hover = [e.clientX, e.clientY]; return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); idle = 0;
  if (pts.size === 1) (e.buttons & 2 || e.shiftKey ? stage.rig.pan(dx, dy) : stage.rig.drag(dx, dy));
  else { const o = [...pts.entries()].find(q => q[0] !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); stage.rig.zoom(a / Math.max(1, b)); stage.rig.pan(dx / 2, dy / 2); }
  pts.set(e.pointerId, [e.clientX, e.clientY]);
});
const up = e => { const had = pts.delete(e.pointerId); if (!pts.size) cv.classList.remove('sleep'); if (had && e.type === 'pointerup' && moved < 8) click(e); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { hover = null; $('tip').hidden = true; Z.hiA = Z.hiB = -1; }); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); idle = 0; stage.rig.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
let hover = null, idle = 0;
function click(e) {
  const { q, i } = target(e.clientX, e.clientY), v = cur(); if (e.pointerType !== 'mouse') tipAt(e.clientX, e.clientY); if (!q) return;
  if (v.id === 'keuzes') { const a = g.alts[v.alt(i)]; if (a) { stopTour(); s.price = a.price; s.offset = a.offset; s.profile = ''; nearest(); plan(true); controls(); ui(); } return; }
  if (v.id === 'huis' && q.g === 'C' && q.a === 7) { stopTour(); return setT(q.h + .01); }
  if (['week', 'leren', 'tweeling'].includes(v.id)) return; if (v.id === 'kamer') { if (q.g === 'R' && q.a !== g.sel.a) choose(q); else if (q.h !== undefined) setT(q.h + .01); return; }
  if (q.g === 'R' || q.g === 'C') choose({ g: q.g, a: q.a });
}
addEventListener('keydown', e => {
  if (e.target.matches('input') && e.key !== 'Escape') return; const k = e.key;
  if (k >= '1' && k <= '9') { stopTour(); go(VIEWS[+k - 1]); } else if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); $('speel').click(); } else if (k === 'Escape') back(); else if (k === 'ArrowRight') setT(Math.floor(g.t) + 1); else if (k === 'ArrowLeft') setT(Math.ceil(g.t) - 1);
});
addEventListener('hashchange', () => { const v = VIEWS.find(q => '#' + q.id === location.hash); if (v && v !== view) { stopTour(); go(v); } });

// ---------- licht en lucht
const K = [[0, '#173b42', '#0f2527', 1.15, '#b4d0dc', 1], [6.5, '#173b42', '#0f2527', 1.15, '#b4d0dc', 1], [8.6, '#b07a66', '#38525f', 1.5, '#ffc69a', 1.8], [11, '#6da3b2', '#38656f', 1.35, '#fff1dc', 2.7], [14, '#78a4ab', '#3a656c', 1.35, '#ffeccf', 2.7], [16.2, '#bd7a5e', '#33505c', 1.45, '#ffb27c', 2.4], [17.6, '#6b5a68', '#1f3b46', 1, '#c2b6cc', .9], [19.5, '#173b42', '#0f2527', 1.15, '#b4d0dc', 1], [24, '#173b42', '#0f2527', 1.15, '#b4d0dc', 1]].map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), k[3], new THREE.Color(k[4]), k[5]]);
const A = new THREE.Color(), B = new THREE.Color(), Cc = new THREE.Color(), kp = new THREE.Vector3(-9, 20, 14), kt = new THREE.Vector3();
function light(dt) {
  const v = cur(), k = 1 - Math.exp(-2.6 * dt); let hi, ki;
  if (v.house) { const h = hod(g.t | 0) + g.t % 1; let j = 1; while (h > K[j][0]) j++; const a = K[j - 1], b = K[j], f = (h - a[0]) / (b[0] - a[0]); A.lerpColors(a[1], b[1], f); B.lerpColors(a[2], b[2], f); Cc.lerpColors(a[4], b[4], f); hi = a[3] + (b[3] - a[3]) * f; ki = a[5] + (b[5] - a[5]) * f; const e = (h - 8.4) / 8.2, d = e > 0 && e < 1; kt.set(d ? -20 + 40 * e : 10, d ? 7 + Math.sin(Math.PI * e) * 13 : 20, 16); }
  else { A.set(v.sky[0]); B.set(v.sky[1]); Cc.set('#fff0dc'); hi = 1.45; ki = 2.3; kt.set(v.id === 'plat' ? -5 : -9, v.id === 'plat' ? 9 : 20, v.id === 'plat' ? 26 : 14); }
  const u = stage.sky.material.uniforms; u.a.value.lerp(A, k); u.b.value.lerp(B, k); stage.key.color.lerp(Cc, k); stage.hemi.intensity += (hi - stage.hemi.intensity) * k; stage.key.intensity += (ki - stage.key.intensity) * k; kp.lerp(kt, k); stage.key.position.copy(kp); stage.key.target.position.set(0, 2, 0);
}
function extras(dt) {
  const v = cur(), k = 1 - Math.exp(-7 * dt), G = v.glass ? v.glass(g) : null, S = v.sheet ? v.sheet(g) : null;
  glass.forEach((o, r) => { const q = G && G[r], u = o.userData, on = q && Z.age > .5 ? q.o : 0; u.o += (on - u.o) * k; if (q) { o.position.lerp(v3.set(...q.p), k); o.scale.set(...q.s); u.f.material.color.set(q.c); } o.visible = u.o > .01; u.f.material.opacity = u.o * .07; u.l.material.opacity = u.o * .5; });
  sheet.visible = sheet.material.opacity > .01 || !!S; if (S) { sheet.position.lerp(v3.set(...S.p), Math.min(1, k * 2)); sheet.scale.lerp(v3.set(...S.s), k); } sheet.material.opacity += ((S && Z.age > .7 ? S.o : 0) - sheet.material.opacity) * k;
}

// ---------- lus
const free = () => { const W = innerWidth, Hh = innerHeight, wide = W > 900, open = document.body.classList.contains('open') && !wide, hd = document.querySelector('header').getBoundingClientRect();
  stage.rig.pad = { r: wide ? 348 : 0, b: open ? Math.min(Hh * .56, 460) + 6 : Hh - $('onder').getBoundingClientRect().top + 8, t: wide ? cur().top || 24 : open ? 60 : hd.bottom + 10 }; };
function resize() { const W = innerWidth, Hh = innerHeight, tall = W / Hh < .8; stage.size(W, Hh); if (g.tall !== tall) { g.tall = tall; dirty = true; } aim(); timeline(); }
addEventListener('resize', resize);
let prev = performance.now(), why = '', wt = 0, raf = 0;
function tick(now, fixed) {
  const real = now - prev, dt = fixed || Math.min(.05, real / 1000); prev = now; g.time += dt; idle += dt; const v = cur();
  if (playing) { const t = g.t + dt * 1.9; if (t >= H - .02) { setT(H - .01); if (!tour) play(false); else setT(NOW); } else setT(t); }
  if (view.id === 'keuzes') stepAlts();
  if (dirty || (v.live && !calm)) layout();
  streams(Z, v.paths ? v.paths(g) : [], g.time, calm); weatherGrains(Z, g, g.time, !!v.house); if (v.id === 'huis') fan(Z, g, dt);
  const stiff = calm ? 40 : 1 + Math.min(1.5, Math.max(0, Z.age - .9) * 1.4); Z.step(dt, stiff);
  if (!calm && idle > 4 && v.house && !pts.size) stage.rig.g[0] += Math.sin(g.time * .12) * dt * .025;
  stage.rig.step(dt, stage.W, stage.H, calm ? 40 : 1); light(dt); extras(dt);
  wt -= dt; if (wt < 0) { wt = .25; const r = Z.age < .4 || v.id === 'leren' || v.id === 'keuzes' || v.id === 'week' ? '' : reason(); if (r !== why) { why = r; $('reden').textContent = r; } numbers(); }
  if (hover && !pts.size && Z.age > 1) tipAt(...hover); else if (Z.age < .3) $('tip').hidden = true;
}
function frame(now) { raf = requestAnimationFrame(frame); const real = now - prev; tick(now); placeLabels(stage.W, stage.H, Math.min(.05, real / 1000)); stage.draw(); if (!document.hidden && real < 400 && Z.age > 1) stage.watch(real); }

// ---------- start: één blok, dan het platte dashboard, dan het huis
let intro = 0;
function start(state) {
  if (state && state.s) { Object.assign(s, state.s); Object.assign(g, { e: state.e, cut: state.cut }); setT(state.t); plan(true); }
  controls(); resize(); cube(Z); Z.jumpAll(); stage.rig.x = [-.7, .45, 34, 0, 1, 0]; light(9); setT(g.t);
  const want = VIEWS.find(q => '#' + q.id === (state && state.v ? '#' + state.v : location.hash));
  if (calm) { go(want || VIEWS[1], { quiet: 1 }); }
  else if (want) intro = setTimeout(() => { intro = 0; go(want, { quiet: 1 }); }, 500);
  else { ui(); intro = setTimeout(() => { go(VIEWS[0], { quiet: 1 }); intro = setTimeout(() => { intro = 0; go(VIEWS[1], { quiet: 1 }); }, 3400); }, 900); }
  dirty = false; raf = requestAnimationFrame(frame);
}
window.korrel = { g, s, Z, stage, go: id => { stopTour(); go(VIEWS.find(v => v.id === id)); }, choose, setT, startTour, tick: (n, dt = .033) => { for (let i = 0; i < n; i++) tick(prev + 33, dt); }, stop: () => cancelAnimationFrame(raf), show: () => { placeLabels(stage.W, stage.H, .5); stage.draw(); } };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ s, t: g.t, e: g.e, cut: g.cut, v: view.id }));
hot?.ready ? hot.ready(start) : start(hot?.data);
