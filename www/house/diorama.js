// Diorama: loads the data, draws the views, sends what you change to Home Assistant.
(async function () {
  const X = window.HM_DIO, $ = i => document.getElementById(i), num = v => typeof v === 'number' && isFinite(v), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- language: the choice made on the other pages, else the Home Assistant profile
  const hass = () => { try { return parent.document.querySelector('home-assistant').hass || null; } catch (e) { return null; } };
  const store = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  let lang = null; try { lang = localStorage.getItem('heatmind_lang'); } catch (e) { /* private mode */ }
  if (lang !== 'nl' && lang !== 'en') lang = ((hass() || {}).language || navigator.language || 'nl').toLowerCase().startsWith('nl') ? 'nl' : 'en';
  const L = (nl, en) => lang === 'nl' ? nl : en; document.documentElement.lang = lang;
  let I18 = window.HM_I18N, mk = window.HM_makeTr; try { I18 = I18 || parent.HM_I18N; mk = mk || parent.HM_makeTr; } catch (e) { /* other origin */ }
  // A page around the Diorama can use it as a board: window.HM_BOARD there says which views there are ({ views: [ids] }), what
  // the page is called ({ title }), says something else about a view ({ text(id) }) and fills the panel or the place of the time bar
  // itself ({ panel(element), time(element) }, once). Without it nothing changes.
  let BOARD = null; try { BOARD = parent !== window && parent.HM_BOARD || null; } catch (e) { /* other origin */ }
  const TR = lang === 'nl' || !I18 || !mk ? s => s : mk(I18.P, I18.TPL);        // texts that come from the integration
  X.cur = () => { const c = ((hass() || {}).config || {}).currency || 'EUR'; if (X._cc !== c) { X._cc = c; try { X._cs = new Intl.NumberFormat(L('nl-NL', 'en-GB'), { style: 'currency', currency: c }).format(0).replace(/[\d\s.,-]/g, '') || c; } catch (e) { X._cs = c + ' '; } } return X._cs; };
  X.place = () => { const c = (hass() || {}).config || {}; return { lat: num(c.latitude) ? clamp(c.latitude, -66, 66) : 52, lon: num(c.longitude) ? c.longitude : 5 }; };

  const say = t => { const m = $('melding'); m.hidden = !t; m.textContent = t || ''; };
  say(L('Diorama laden…', 'Loading Diorama…'));
  $('doek').setAttribute('aria-label', L('3D-weergave van het huis; sleep om te draaien, scroll of knijp om te zoomen', '3D view of the house; drag to turn, scroll or pinch to zoom')); $('paneel').setAttribute('aria-label', L('Bediening', 'Controls')); $('beelden').setAttribute('aria-label', L('Beelden', 'Views')); $('s-tijd').setAttribute('aria-label', L('Tijd', 'Time')); $('klok').title = L('Terug naar nu', 'Back to now');

  // ---------- data
  const get = async f => { for (const c of ['/local/house/' + f, f, '/hacsfiles/heatmind-dashboard/www/house/' + f]) { try { const r = await fetch(c + '?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { /* next place */ } } return null; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // three.js travels along compressed; the browser unpacks it
  async function unpack() {
    const P = window.HM_3D, raw = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
    try { const f = new FontFace('Figtree', raw(P.font).buffer, { weight: '300 900' }); document.fonts.add(await f.load()); } catch (e) { /* the system font does too */ }
    if (typeof DecompressionStream === 'undefined') throw new Error('old');
    const js = await new Response(new Blob([raw(P.js)]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); window.HM_3D = null;
    const u = URL.createObjectURL(new Blob([js + '\nwindow.HM_THREE=HM_THREE;'], { type: 'text/javascript' }));
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('3d')); document.head.append(s); }); URL.revokeObjectURL(u); return window.HM_THREE;
  }
  let THREE, D, live;
  try { [THREE, D, live] = await Promise.all([unpack(), get('mpc.json'), get('live.json')]); }
  catch (e) { say(L('Deze browser is te oud voor Diorama. Werk hem bij, of open de pagina op een ander apparaat.', 'This browser is too old for Diorama. Update it, or open the page on another device.')); return; }
  while (!D || !Array.isArray(D.zones) || !D.zones.length) { say(L('HeatMind heeft nog geen plan klaar. Deze pagina begint vanzelf zodra het er is.', 'HeatMind has no plan yet. This page starts by itself as soon as there is one.')); await wait(15000); D = await get('mpc.json'); live = await get('live.json'); }

  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, small = Math.min(innerWidth, innerHeight) < 560 || (navigator.hardwareConcurrency || 8) < 4;
  const E = X.engine(THREE); let stage;
  try { stage = new E.Stage($('doek'), small); } catch (e) { say(L('Diorama tekent in 3D en heeft WebGL nodig. Zet hardwareversnelling aan in je browser, of open de pagina op een ander apparaat.', 'Diorama draws in 3D and needs WebGL. Turn on hardware acceleration in your browser, or open the page on another device.')); return; }
  addEventListener('pagehide', () => stage.dispose());

  // ---------- state: g holds the plan plus where you are looking
  const g = { e: .42, cut: 0, how: 'kant', side: 0, sel: null, pick: -1, calm, time: 0, night: 0, hx: 0, tall: false, lr: null, sky: '' };
  const take = (d, l) => { D = d; Object.assign(g, X.build(d, l)); };
  take(D, live); g.t = g.tn; let follow = true;                      // follow: the clock stands on now and moves with it
  const shape = () => JSON.stringify(g.rooms.map(r => [r.id, r.name, r.fl])) + g.cars, shape0 = shape();
  const V = X.views(E, g, small, L, TR), { nl, eur, watt, deg, clock, when, hour, isNow, temp } = V, ROOMS = g.rooms, H = X.H, NOW = X.NOW; X.ledger(g, V.NC);
  { const k = store.get('hm_dio_energy'); if (V.energie.KINDS[k]) V.energie.kind = k; }
  const VIEWS = V.ALL.filter(v => (!v.need || v.need(g)) && (!BOARD || !BOARD.views || v.id === 'huis' || BOARD.views.includes(v.id))), HUIS = VIEWS.find(v => v.id === 'huis'), Z = new E.Swarm(V.N); stage.scene.add(Z.mesh);
  let view = HUIS, playing = false, dirty = true, tour = 0;
  const cur = () => g.kamer && g.sel && g.sel.g === 'R' ? V.kamer : view;

  // ---------- glass rooms, the sheet of time, the glass of the silo
  const glass = ROOMS.map(() => {
    const o = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), f = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })), l = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#fff6e6', transparent: true, opacity: 0 }));
    o.add(f, l); o.userData = { f, l, o: 0 }; stage.scene.add(o); return o;
  });
  // light: a bundle from the sun to a lit patch; its shape follows the sun, its strength the watts
  const beamPool = []; function beam(k) {
    if (beamPool[k]) return beamPool[k]; const o = new THREE.BoxGeometry(1, 1, 1), p = o.attributes.position, col = new Float32Array(p.count * 3), at = []; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0, x = p.getX(i) > 0 ? 1 : 0, z = p.getZ(i) > 0 ? 1 : 0, c = up ? 1 : .38; at.push([up, [0, 1, 3, 2][x + 2 * z]]); col.set([c, c * .86, c * .56], i * 3); }      // corners 0..3 go round
    o.setAttribute('color', new p.constructor(col, 3));      // the 3D file holds only the parts the page needs
    const m = new THREE.Mesh(o, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: 2 /* additive */, fog: false })); m.frustumCulled = false; m.userData = { set: false, at }; stage.scene.add(m); return beamPool[k] = m; }
  const veil = (geo, c) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false })); stage.scene.add(m); return m; };
  const sheet = veil(new THREE.BoxGeometry(1, 1, 1), '#fff3dc'), S0 = V.accu.silo, silo = veil(new THREE.CylinderGeometry(S0.R + .1, S0.R + .1, S0.H, 40, 1, true), '#d9fff2'); silo.position.set(0, .12 + S0.H / 2, S0.z);

  // ---------- labels
  const pool = new Map();
  function setLabels(list) {
    const seen = new Set();
    for (const l of list) {
      seen.add(l.id); let q = pool.get(l.id);
      if (!q) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); d.append(a, b); d.className = 'lab'; $('labels').append(d); q = { d, a, b, p: [...l.p], w: 0, on: false }; pool.set(l.id, q); } q.d.dataset.u = cur().id + ' ' + l.id;
      q.l = l; const txt = l.a + '|' + (l.b || '');
      if (q.txt !== txt) { q.txt = txt; q.a.textContent = l.a; q.b.textContent = l.b || ''; q.b.style.display = l.b ? '' : 'none'; q.b.style.marginLeft = l.a ? '' : 0; q.w = 0; }
      const c = 'lab' + (l.big ? ' groot' : '') + (l.soft ? ' zacht' : '') + (l.pick || l.pickOpt !== undefined ? ' klik' : ''); if (q.c !== c) { q.c = c; q.d.className = c; q.w = 0; }
    }
    for (const [id, q] of pool) if (!seen.has(id)) { q.l = null; if (!q.on) { q.d.remove(); pool.delete(id); } }
  }
  const v3 = new THREE.Vector3();
  function placeLabels(W, Hh, dt) {
    const boxes = [], k = 1 - Math.exp(-9 * dt), show = Z.age > .75 || calm, top = document.querySelector('header').getBoundingClientRect(), under = $('onder').getBoundingClientRect(), R = W - stage.rig.pad.r, bare = document.body.classList.contains('ruim');
    if (Z.age > .6 && !bare) boxes.push([top.left, top.top, top.right, top.bottom]); for (const id of ['draai-l', 'draai-r', 'ruimknop', 'hulpknop']) { const b = $(id).getBoundingClientRect(); if (b.width) boxes.push([b.left, b.top, b.right, b.bottom]); }
    for (const [id, q] of [...pool].sort((a, b) => (b[1].l?.big ? 1 : 0) - (a[1].l?.big ? 1 : 0) || (a[1].l?.soft || 0) - (b[1].l?.soft || 0) || (b[1].l?.rank || 0) - (a[1].l?.rank || 0))) {
      const l = q.l; let on = !!l && show;
      if (l) {
        for (let j = 0; j < 3; j++) q.p[j] += (l.p[j] - q.p[j]) * (Z.age < .8 ? 1 : k);
        if (!q.w) { q.w = q.d.offsetWidth; q.h = q.d.offsetHeight; }
        v3.set(...q.p).project(stage.rig.cam); let x = (v3.x * .5 + .5) * W - (l.left ? 0 : l.right ? q.w : q.w / 2); if (x < 6 && x > 6 - q.w * .55) x = 6; else if (x + q.w > R - 6 && x < R - q.w * .5) x = R - 6 - q.w; const y0 = (-v3.y * .5 + .5) * Hh - q.h / 2; let y = y0, r;
        // a label with "slip" may move one line up or down when its place is taken; it stays where it is as long as that is free
        const at = s => { y = y0 + s * (q.h + 5); r = [x - 3, y - 2, x + q.w + 3, y + q.h + 2]; return !(v3.z > 1 || x < 2 || x + q.w > R - 2 || y < 2 || y + q.h > under.top - 2) && !boxes.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]); };
        const s = on ? (l.slip ? [q.s || 0, 0, -1, 1] : [0]).find(at) : undefined; if (s === undefined) { on = false; at(0); } else { q.s = s; boxes.push(r); }
        q.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; q.r = r;
      }
      if (on !== q.on) { q.on = on; q.d.style.opacity = on ? 1 : 0; if (!l && !on) setTimeout(() => { if (!q.l) { q.d.remove(); if (pool.get(id) === q) pool.delete(id); } }, 300); }
    }
  }

  // labels never catch the pointer themselves (a swipe that starts on one has to turn the house); a click looks them up here
  function labelAt(x, y, m = 0) { for (const q of pool.values()) if (q.on && q.l && q.r && (q.l.pick || q.l.pickOpt !== undefined) && x >= q.r[0] - m && x <= q.r[2] + m && y >= q.r[1] - m && y <= q.r[3] + m) return q; return null; }
  let over = null; const mark = q => { if (over !== q) { if (over) over.d.classList.remove('op'); over = q; if (q) q.d.classList.add('op'); } };

  // ---------- building a view
  function layout() { const v = cur(), q = V.sky(g, g.t); g.el = q.el; g.pm = q.pm; g.night = clamp((5 - q.el) / 10, 0, 1); v.lay(g, Z); setLabels(v.labels(g)); dirty = false; }
  function go(v, o = {}) {
    view = v; g.kamer = !!o.kamer; if (!o.kamer && !o.keep) g.sel = null; if (v.id !== 'keuzes') g.pick = -1;
    Z.release(calm); dirty = true; layout(); ui(); aim(); store.set('hm_dio_view', v.id);
  }
  const aim = () => { if (stage.W) { free(); stage.rig.aim(cur().cam(g), stage.W, stage.H); } };
  function choose(p) {
    stopTour(); if (p.g === 'R' && view.id === 'leren') { g.lr = p.a; dirty = true; return ui(); }
    if (p.g === 'R') { if (view.id === 'tijd') { g.sel = g.sel && g.sel.a === p.a && g.sel.g === 'R' ? null : p; go(view, { keep: 1 }); } else { g.sel = p; go(['huis', 'warmte'].includes(view.id) ? view : HUIS, { kamer: 1, keep: 1 }); } }
    else if (p.g === 'C') { const st = VIEWS.find(v => v.id === 'tijd'); if (p.a === 2 && view.id !== 'tijd' && VIEWS.includes(V.accu)) return go(V.accu); if (view.id === 'stroom' && p.a < 7) { g.sel = g.sel && g.sel.a === p.a ? null : p; dirty = true; aim(); ui(); } else { g.sel = view.id === 'tijd' && g.sel && g.sel.g === 'C' && g.sel.a === p.a ? null : p; go(st, { keep: 1 }); } }
  }
  function look(q) { stopTour(); g.pick = g.pick === q ? -1 : q; dirty = true; barKey = ''; bar(); }
  function back() { stopTour(); if (g.sel || g.pick >= 0) { g.sel = null; g.pick = -1; go(view); } else aim(); }

  // ---------- what happens at this hour, and why: only from the plan and HeatMind's own reasons
  function reason() {
    const h = hour(g), m = g.m, now = isNow(g), P = V.power(g), p = g.w.price, pre = now ? L('Nu', 'Now') : when(g, h).replace(/^./, c => c.toUpperCase()), b = D.battery || {};
    if (cur() === V.kamer) return `${pre}: ${V.kamer.why(g, h)}`;
    if (now && b.backup && b.backup.active) return `${pre}: ${L('stroomstoring, het huis draait op de accu', 'power cut, the house runs on the battery')}${num(b.backup.hours_left) ? `, ${L('nog ongeveer', 'about')} ${nl(b.backup.hours_left, 0)} ${L('uur', 'hours left')}` : ''}.`;
    if (now && D.reason) return `${pre}: ${TR(String(D.reason))}`;
    const parts = [], bat = -P[2], why = g.bw && h >= NOW ? V.accu.why(g, h) : '';
    if (view.id === 'energie') { const w = V.energie.why(g); if (w) return `${pre}: ${w}.`; }
    if (view.id === 'accu') return `${pre}: ${why || (bat > .03 ? L('laadt ', 'charging ') + watt(bat) : bat < -.03 ? L('levert ', 'supplying ') + watt(-bat) : L('de accu rust', 'the battery rests'))}.`;
    if (P[3] < -.1) parts.push(`${L('de auto laadt met', 'the car charges at')} ${watt(-P[3])}`);
    if (Math.abs(bat) > .1) parts.push(`${L('de accu', 'the battery')} ${bat > 0 ? L('laadt met', 'charges at') : L('levert', 'supplies')} ${watt(Math.abs(bat))}`);
    if (m.hp) parts.push(-P[4] > .06 ? `${L('de warmtepomp gebruikt', 'the heat pump uses')} ${watt(-P[4])}` : L('de warmtepomp staat stil', 'the heat pump is idle'));
    if (P[1] > .1) parts.push(`${L('de zon levert', 'the sun supplies')} ${watt(P[1])}`);
    let s = `${pre}: ${parts.slice(0, 2).join(L(' en ', ' and '))}.`; if (why && Math.abs(bat) > .1) return `${s} ${L('Accu', 'Battery')} ${why}.`;
    if (p) { const ah = p.slice(h + 1, h + 11), mx = Math.max(...ah), mn = Math.min(...ah), c = p[h]; if (ah.length && mx > c * 1.25 && mx - c > .03) s += ` ${L('Stroom kost', 'Power costs')} ${eur(c)}, ${L('om', 'at')} ${clock(g, h + 1 + ah.indexOf(mx))} ${eur(mx)}.`; else if (ah.length && c > mn * 1.25 && c - mn > .03) s += ` ${L('Stroom kost', 'Power costs')} ${eur(c)}, ${L('om', 'at')} ${clock(g, h + 1 + ah.indexOf(mn))} ${L('nog maar', 'only')} ${eur(mn)}.`; }
    return s;
  }

  // ---------- sending changes to Home Assistant; the new value shows at once, the new plan follows
  const EN = (D.goals || {}).entities || {}, BE = (D.goals || {}).battery_entities || {}, EV = (D.ev_charge || {}).entities || {}, AHEAD = ((D.goals || {}).anticipation_entities || {}).hours || 'number.mpc_heating_anticipation_hours', pend = {}, timers = {}; let asked = 0, note = '';
  const ent = e => { const h = hass(); return e && h && h.states ? h.states[e] : null; };
  const val = e => { const p = pend[e], s = ent(e); if (p) { if (s && !timers[e] && String(s.state) === String(p.v) || Date.now() - p.t > 9000) delete pend[e]; else return p.v; } return s ? s.state : null; };
  const nval = e => { const v = parseFloat(val(e)); return isFinite(v) ? v : null; };
  function call(domain, service, data) {
    const h = hass(); if (!h) { note = L('Aanpassen werkt alleen binnen Home Assistant.', 'Changing things only works inside Home Assistant.'); return stand(); }
    note = L('Doorgegeven. Het nieuwe plan komt eraan…', 'Sent. The new plan is on its way…'); asked = Date.now(); stand();
    try { Promise.resolve(h.callService(domain, service, data)).then(() => { if (service !== 'refresh') { clearTimeout(timers.plan); timers.plan = setTimeout(() => { try { Promise.resolve(h.callService('mpc_heating', 'refresh', {})).catch(() => {}); } catch (e) { /* next quarter then */ } }, 1500); } }).catch(e => { note = L('Niet gelukt: ', 'Failed: ') + ((e && e.message) || e); asked = 0; stand(); panel(); }); } catch (e) { note = L('Niet gelukt: ', 'Failed: ') + e.message; asked = 0; stand(); }
  }
  const setOpt = (e, o) => { pend[e] = { v: o, t: Date.now() }; call(e.split('.')[0], 'select_option', { entity_id: e, option: o }); panel(); };
  const flip = e => { const v = val(e) === 'on' ? 'off' : 'on'; pend[e] = { v, t: Date.now() }; call(e.split('.')[0], v === 'on' ? 'turn_on' : 'turn_off', { entity_id: e }); panel(); };
  const setNum = (e, v) => { pend[e] = { v, t: Date.now() }; clearTimeout(timers[e]); timers[e] = setTimeout(() => { timers[e] = null; pend[e].t = Date.now(); call(e.split('.')[0], 'set_value', { entity_id: e, value: v }); }, 450); panel(); };
  const step = (e, d, base) => { const s = ent(e); if (!s) return; const a = s.attributes || {}, k = Number(a.step || .5), v = base ?? nval(e) ?? 0; setNum(e, clamp(Math.round((v + d * k) / k) * k, Number(a.min ?? -99), Number(a.max ?? 99))); };

  // ---------- panel
  const el = (t, a = {}, ...k) => { const n = document.createElement(t); for (const [q, v] of Object.entries(a)) if (q === 'text') n.textContent = v; else if (q.startsWith('on')) n[q] = v; else if (v === true) n.setAttribute(q, ''); else if (v !== false && v != null) n.setAttribute(q, v); n.append(...k.filter(x => x != null)); return n; };
  const chips = (e, opts, names) => { const c = val(e), off = !ent(e); return el('div', { class: 'keuze', role: 'group', 'data-e': e }, ...opts.map(o => el('button', { type: 'button', 'aria-pressed': String(o === c), disabled: off, text: names ? names(o) : TR(o), onclick: () => o !== val(e) && setOpt(e, o) }))); };
  const toggle = (e, name, title) => ent(e) ? el('div', { class: 'regel', title, 'data-e': e }, el('span', { text: name }), el('button', { type: 'button', class: 'aan', role: 'switch', 'aria-checked': String(val(e) === 'on'), 'aria-label': name, onclick: () => flip(e) })) : null;
  const stepper = (e, name, f, title) => { const v = nval(e); return ent(e) ? el('div', { class: 'regel', title, 'data-e': e }, el('span', { text: name }), el('div', { class: 'stap' }, el('button', { type: 'button', 'aria-label': `${name} ${L('lager', 'lower')}`, text: '−', onclick: () => step(e, -1) }), el('span', { text: f(v ?? 0) }), el('button', { type: 'button', 'aria-label': `${name} ${L('hoger', 'higher')}`, text: '+', onclick: () => step(e, 1) }))) : null; };
  const row = (a, b) => b == null ? null : el('div', { class: 'regel' }, el('span', { text: a }), el('span', { text: b })), sec = (t, ...k) => { const c = k.filter(Boolean); return c.length ? el('section', {}, el('h2', { text: t }), ...c) : null; };
  const pref = id => (EN.zone_pref_prefix || 'number.mpc_heating_voorkeur_') + id;
  function rooms1() {
    return ROOMS.map((r, i) => { const e = pref(r.id), fx = nval(e), fixed = fx !== null && fx >= 5, base = fixed ? fx : Math.round((g.now.sp[i] ?? 20) * 2) / 2, T = g.now.T[i], can = r.ctrl && ent(e);
      return el('div', { class: 'kamer', 'data-e': can ? e : null }, Object.assign(el('i'), { style: `background:${num(T) ? V.tempHex(T) : '#5f8583'}` }), el('button', { type: 'button', text: r.name, onclick: () => choose({ g: 'R', a: i }) }), el('b', { text: deg(T) }), can ? el('div', { class: 'stap', title: fixed ? L('Vaste voorkeur', 'Fixed preference') : L('Volgt het weekpatroon', 'Follows the weekly pattern') }, el('button', { type: 'button', 'aria-label': `${r.name} ${L('kouder', 'colder')}`, text: '−', onclick: () => setNum(e, clamp(base - .5, 10, 25)) }), el('span', { class: fixed ? 'vastgezet' : '', text: deg(base) }), el('button', { type: 'button', 'aria-label': `${r.name} ${L('warmer', 'warmer')}`, text: '+', onclick: () => setNum(e, clamp(base + .5, 10, 25)) })) : el('div', { class: 'stap vast', text: r.ctrl ? deg(g.now.sp[i]) : L('niet geregeld', 'not controlled') })); });
  }
  const MODE = { own_use: L('Eigen verbruik', 'Own use'), bill: L('Lagere rekening', 'Lower bill'), arbitrage: L('Handel', 'Arbitrage'), cheapest: L('Goedkoopst', 'Cheapest'), solar: L('Zon eerst', 'Solar first'), now: L('Nu laden', 'Charge now'), off: L('Uit', 'Off') }, mode = o => MODE[o] || TR(o);
  const opts = (e, d = []) => ((ent(e) || {}).attributes || {}).options || d;
  function stand() {
    const p = $('stand'); if (!p) return; const age = Math.max(0, Date.now() / 1000 - (D.t_now || 0)), on = D.mode === 'active';
    if (asked && Date.now() - asked > 9e5) { asked = 0; note = ''; }
    p.replaceChildren(el('b', { text: on ? L('HeatMind regelt.', 'HeatMind is in control.') : L('HeatMind kijkt mee, maar stuurt niet.', 'HeatMind is watching, not controlling.') }), ' ' + (note || `${L('Plan van', 'Plan of')} ${new Date(D.t_now * 1000).toLocaleTimeString(L('nl-NL', 'en-GB'), { hour: '2-digit', minute: '2-digit' })}${age > 3600 ? `, ${L('ouder dan een uur', 'more than an hour old')}` : ''}.`));
  }
  let panelKey = '';
  if (BOARD && BOARD.title) document.querySelector('h1').textContent = BOARD.title;
  if (BOARD && BOARD.time) { const own = el('div', { id: 'bordtijd' }); $('tijdbalk').style.display = 'none'; $('tijdbalk').after(own); BOARD.time(own); }
  function panel(force) {
    if (BOARD && BOARD.panel) { if (!panelKey) { panelKey = 'board'; $('paneel').replaceChildren(); BOARD.panel($('paneel')); } return; }
    const P = $('paneel'), b = (D.battery || {}).cap_kwh ? D.battery : null, k = D.kpi || {}, hrs = Math.round((D.n_future || 0) * (D.step_s || 900) / 3600), v = cur(), ev = D.ev_charge, bv = (b || {}).value || {}, L1 = D.learning || {};
    const key = JSON.stringify([v.id, g.generated, g.now.T, [D.toggle, EN.profile, EN.offset, AHEAD, EV.mode, EV.target, BE.mode, BE.control, BE.safety].map(val), ROOMS.map(r => val(pref(r.id))), g.lr]); if (!force && key === panelKey || P.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return; panelKey = key;
    const act = document.activeElement, fa = P.contains(act) ? act.getAttribute('aria-label') || act.textContent : null, sc = P.scrollTop, save = num(k.cost_base) && num(k.cost_plan) ? k.cost_base - k.cost_plan : null, out = [];
    if (num(k.cost_plan)) out.push(el('div', { id: 'cijfers' }, el('div', {}, el('b', { text: eur(k.cost_plan) }), el('span', { text: L(`verwarming, komende ${hrs} uur`, `heating, next ${hrs} hours`) })), save === null ? null : el('div', {}, el('b', { text: eur(Math.abs(save)) }), el('span', { text: save >= 0 ? L('goedkoper dan het normale schema', 'cheaper than the normal schedule') : L('duurder dan het normale schema', 'dearer than the normal schedule') }))));
    out.push(el('p', { id: 'stand' }));
    if (v.id === 'accu' && b) out.push(sec(L('Wat er in de accu zit', 'What is in the battery'), row(L('Betaald, gemiddeld', 'Paid, on average'), num(bv.avg_cost_eur_kwh) ? eur(bv.avg_cost_eur_kwh) + '/kWh' : null), row(L('Waard bij verkoop nu', 'Worth when sold now'), num(bv.value_sell_eur) ? eur(bv.value_sell_eur) : null), row(L('Waard op de piek', 'Worth at the peak'), num(bv.value_peak_eur) ? eur(bv.value_peak_eur) : null), row(L('Van de zon', 'From the sun'), num(bv.solar_share) ? nl(bv.solar_share * 100, 0) + '%' : null), row(L('Uren stroom bij uitval', 'Hours of power in a cut'), num(b.backup_hours_now) ? nl(b.backup_hours_now, 0) : null), row(L('Bespaart deze week', 'Saves this week'), num((b.plan || {}).week_saving_eur) ? eur(b.plan.week_saving_eur) : null), row(L('Vandaag bespaard', 'Saved today'), num((b.today || {}).saved_eur) ? eur(b.today.saved_eur) : null), row(L('Rendement per richting, geleerd', 'Efficiency per direction, learned'), num((b.learned || {}).eta) ? nl(b.learned.eta * 100, 0) + '%' : null)));
    if (v.id === 'leren') { const ls = (L1.learned || []).slice(0, 10), done = (D.health || []).filter(c => c.id !== 'level');
      out.push(sec(L('Kamer', 'Room'), el('select', { 'aria-label': L('Kamer', 'Room'), onchange: e => { g.lr = +e.target.value; dirty = true; e.target.blur(); panel(true); } }, ...ROOMS.map((r, i) => el('option', { value: i, selected: i === view.room(g), text: r.name + (num(r.rmse1) ? ` (${nl(r.rmse1, 2)}°)` : '') })))),
        sec(L('Wat het model leerde', 'What the model learned'), ...ls.map(q => el('p', { class: 'toets', title: TR(String(q.what || '')) }, el('span', {}, TR(String(q.module || '')), el('small', { text: q.value != null ? TR(String(q.value)) : L('leert nog', 'still learning') }))))),
        sec(L('Controles', 'Checks'), ...done.sort((a, b) => (a.status === 'ok') - (b.status === 'ok')).map(c => { const ok = c.status === 'ok' || c.status === 'info'; const i = document.createElement('span'); i.style.flex = 'none'; i.innerHTML = ok ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>' : '<svg class="let" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M12 18v2"/></svg>'; return el('p', { class: 'toets', title: TR(String(c.detail || '')) }, i, el('span', {}, TR(String(c.title || c.id)), !ok && c.advice ? el('small', { text: TR(String(c.advice)) }) : null)); }))); }
    out.push(sec(L('Zo moet het voelen', 'How it should feel'), EN.profile ? chips(EN.profile, (D.goals.profiles || []).filter(p => p !== 'Eigen' || val(EN.profile) === 'Eigen')) : null, stepper(EN.offset, L('Hele huis', 'Whole house'), x => (x > 0 ? '+' : '') + nl(x) + '°'), stepper(AHEAD, L('Vooruitzien', 'Anticipate'), x => x > 0 ? `${nl(x, 0)} ${L('uur', 'h')}` : L('niet', 'off'), L('Zoveel uur voordat het komt, reageert HeatMind op kou, hitte en dure dagen', 'This many hours before it comes, HeatMind reacts to cold, heat and expensive days')), toggle(D.toggle, L('HeatMind regelt', 'HeatMind in control'))));
    out.push(sec(L('Kamers', 'Rooms'), ...rooms1()));
    if (ev) out.push(sec(L('Auto', 'Car'), EV.mode ? chips(EV.mode, opts(EV.mode, ['cheapest', 'solar', 'now', 'off']), mode) : null, stepper(EV.target, L('Laden tot', 'Charge to'), x => nl(x, 0) + '%')));
    if (b) out.push(sec(L('Accu', 'Battery'), BE.mode && opts(BE.mode).length ? chips(BE.mode, opts(BE.mode), mode) : null, toggle(BE.control, L('HeatMind stuurt de accu', 'HeatMind controls the battery')), stepper(BE.safety, L('Ondergrens', 'Floor'), x => nl(x, 0) + '%')));
    out.push(el('p', { class: 'klein' }, L('Alle andere instellingen staan op de pagina Regeling.', 'All other settings are on the Control page.'), el('button', { type: 'button', text: L('Opnieuw plannen', 'Plan again'), onclick: () => call('mpc_heating', 'refresh', {}) })));
    P.replaceChildren(...out.filter(Boolean)); P.scrollTop = sc; stand(); if (fa) { const n = [...P.querySelectorAll('button')].find(q => (q.getAttribute('aria-label') || q.textContent) === fa); if (n) n.focus({ preventScroll: true }); }
  }

  // ---------- the bar above the views
  $('beelden').append(...VIEWS.map(v => { v.btn = el('button', { type: 'button', text: v.name, onclick: () => { stopTour(); go(v); } }); return v.btn; }));
  const slider = (name, x, f) => { const i = el('input', { type: 'range', min: 0, max: 1, step: .01, value: x }); i.oninput = () => f(+i.value); return el('label', {}, name, i); }, btn = (name, f, c) => el('button', { type: 'button', text: name, onclick: f, class: c });
  let barKey = '';
  function bar() {
    const v = cur(), key = v.id + (g.sel ? g.sel.g + g.sel.a : '') + g.pick, R = $('beeldregel'); if (key === barKey) return; barKey = key;
    // where the cut comes from: the side you look from (turn the house and it follows), from above, or every room alike
    const how = el('div', { class: 'keuze snij' }, ...[['kant', L('Mijn kant', 'My side'), L('Snijdt altijd aan de kant waar je kijkt', 'Always cuts on the side you look from')], ['boven', L('Van boven', 'From above'), ''], ['kamer', L('Elke kamer', 'Every room'), L('Snijdt van elke kamer evenveel weg', 'Cuts the same share off every room')]].map(([k, t, tip]) => { const b = btn(t, () => { g.how = k; dirty = true; how.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); }); b.title = tip; b.setAttribute('aria-pressed', g.how === k); return b; })); how.hidden = g.cut < .02;
    if (v.id === 'huis') R.replaceChildren(how, slider(L('Uit elkaar', 'Take apart'), g.e, x => { g.e = x; dirty = true; aimSoft(); }), slider(L('Doorsnijden', 'Cut through'), g.cut, x => { g.cut = x; dirty = true; how.hidden = x < .02; }));
    else if (v.id === 'keuzes' && g.pick >= 0) { const o = g.opts[g.pick], w = view.words(o), can = o.set === 'heat' ? ent(EN.profile) : ent(BE.trading) && ent(BE.safety);
      R.replaceChildren(el('p', {}, el('b', { text: w[0] }), ' ' + w.slice(1).join(', ')), o.active ? el('span', { text: L('Zo staat het nu', 'This is the current setting') }) : can ? btn(o.set === 'heat' ? L(`Zet op ${w[0]}`, `Switch to ${w[0]}`) : L('Stel de accu zo in', 'Set the battery like this'), () => adopt(o), 'neem') : el('span', { text: L('Instellen kan binnen Home Assistant', 'Can be set inside Home Assistant') }), btn(L('Sluiten', 'Close'), back)); }
    else if (v.id === 'energie') R.replaceChildren(el('div', { class: 'keuze' }, ...Object.entries(v.KINDS).map(([k, q]) => { const b = btn(q.name, () => { v.kind = k; store.set('hm_dio_energy', k); barKey = ''; dirty = true; ui(); aim(); }); b.setAttribute('aria-pressed', v.kind === k); return b; })));
    else if (g.sel) R.replaceChildren(btn(L('Terug', 'Back'), back)); else R.replaceChildren();
  }
  // a click in the scene only looks; a setting changes with this button
  function adopt(o) { if (o.set === 'heat') setOpt(EN.profile, o.id); else { setNum(BE.trading, o.r.trading); setNum(BE.safety, o.r.safety_pct); } g.opts.forEach(q => { if (q.set === o.set) q.active = q === o; }); dirty = true; barKey = ''; bar(); }
  const aimSoft = () => { const y = stage.rig.g[0], p = stage.rig.g[1]; free(); stage.rig.aim({ ...view.cam(g), yaw: y, pitch: p }, stage.W, stage.H); };
  function ui() { const v = cur(); $('uitleg').textContent = BOARD && BOARD.text && BOARD.text(v.id) || v.text; if (readV !== v.id) { readV = v.id; const k = 'hm_dio_read_' + v.id; read(!store.get(k)); store.set(k, '1'); } VIEWS.forEach(q => q.btn.setAttribute('aria-current', q === view)); const n = $('beelden'); const vb = view.btn.getBoundingClientRect(), nb = n.getBoundingClientRect(); n.scrollLeft += vb.left + vb.width / 2 - nb.left - nb.width / 2; bar(); panel(); }

  // ---------- timeline
  function timeline() {
    const c = $('lijndoek'), w = c.clientWidth, h = c.clientHeight, r = devicePixelRatio || 1; if (!w) return; c.width = w * r; c.height = h * r; const x = c.getContext('2d'); x.scale(r, r); x.clearRect(0, 0, w, h); const b = w / H, S = g.w.price || (g.m.hp && g.m.hp.slice(0, H)), mx = S ? Math.max(.05, ...S.slice(0, H)) : 1;
    if (S) for (let i = 0; i < H; i++) { const p = Math.max(1.5, S[i] / mx * (h - 17)); x.globalAlpha = i < NOW ? .45 : 1; x.fillStyle = g.w.price ? V.priceHex(S[i]) : V.HX[4]; if (g.w.price && !g.known[7][i]) { x.globalAlpha = .2; } x.beginPath(); x.roundRect(i * b + 1, h - 15 - p, Math.max(1, b - 2), p, 2); x.fill(); }
    x.globalAlpha = 1; x.fillStyle = '#b9cbc6'; x.font = '500 13px Figtree,system-ui,sans-serif'; x.textAlign = 'center'; const few = w < 420, nx = g.tn * b; for (const i of few ? [22, 32, 42] : [2, 6, 18, 24, 30, 36, 42]) if (Math.abs(i * b - nx) > 44) x.fillText(few ? clock(g, i).slice(0, 2) : clock(g, i), i * b, h - 1); x.fillText(L('nu', 'now'), nx, h - 1);
    const tx = g.t * b; x.fillStyle = '#f8f0e2'; x.fillRect(tx - 1.5, 0, 3, h - 14); x.beginPath(); x.arc(tx, 5, 5, 0, 7); x.fill();
  }
  const setT = (t, f) => { follow = !!f; g.t = clamp(t, 0, H - .01); dirty = true; $('s-tijd').value = g.t; $('klok').textContent = clock(g, g.t); $('s-tijd').setAttribute('aria-valuetext', when(g, g.t)); timeline(); }, toNow = () => { play(false); setT(g.tn, true); };
  $('s-tijd').addEventListener('input', e => { stopTour(); play(false); const t = +e.target.value; setT(t); if (Math.abs(t - g.tn) < .3) setT(g.tn, true); });
  $('klok').onclick = () => { stopTour(); toNow(); };
  function play(on) { playing = on; $('speelvorm').setAttribute('d', on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'); $('speel').setAttribute('aria-label', on ? L('Tijd stilzetten', 'Stop time') : L('Tijd afspelen', 'Let time run')); }
  $('speel').onclick = () => { stopTour(); if (!playing && g.t > H - 1) setT(g.tn, true); play(!playing); }; play(false);
  // only the house: everything around it goes, the whole screen when the browser allows it
  function wide(on) {
    document.body.classList.toggle('ruim', on); document.body.classList.remove('open'); $('ruimknop').setAttribute('aria-pressed', on); $('ruimknop').setAttribute('aria-label', on ? L('Alles weer tonen', 'Show everything again') : L('Alleen het huis', 'Only the house')); $('ruimknop').title = $('ruimknop').getAttribute('aria-label');
    try { if (on && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* not in this browser */ }
    resize();
  }
  $('ruimknop').onclick = () => wide(!document.body.classList.contains('ruim')); wide.off = () => { if (!document.fullscreenElement && document.body.classList.contains('ruim')) wide(false); }; document.addEventListener('fullscreenchange', () => wide.off());
  // on a small screen the explanation of a view makes room for the house after a while; the title brings it back
  let readT = 0, readV = ''; const read = on => { clearTimeout(readT); document.body.classList.toggle('lees', on); if (on) readT = setTimeout(() => read(false), 9000); if (innerWidth <= 900 && stage.W) setTimeout(resize, 30); };
  document.querySelector('h1').onclick = () => { if (innerWidth <= 900) read(!document.body.classList.contains('lees')); };
  const pk = $('paneelknop'); pk.textContent = L('Bediening', 'Controls'); pk.onclick = () => { const o = document.body.classList.toggle('open'); pk.textContent = o ? L('Sluiten', 'Close') : L('Bediening', 'Controls'); pk.setAttribute('aria-expanded', o); resize(); };

  // ---------- tour: every view in turn while time runs
  const TOUR = [['huis', 0, 0], ['huis', .75, 0], ['huis', .35, .55], ['tijd'], ['stroom'], ['accu'], ['warmte'], ['energie'], ['week'], ['keuzes'], ['tweeling'], ['leren'], ['huis', .42, 0]].filter(q => VIEWS.some(v => v.id === q[0]));
  function startTour() { if (tour) return stopTour(); setT(g.tn); play(true); let k = 0; const nxt = () => { const [id, e, c] = TOUR[k++]; if (e !== undefined) { g.e = e; g.cut = c; } const v = VIEWS.find(q => q.id === id); if (v === view && !g.sel) { dirty = true; barKey = ''; bar(); aim(); } else go(v); if (k === TOUR.length) { tour = 0; toNow(); } else tour = setTimeout(nxt, 6500); }; nxt(); }
  function stopTour() { if (tour) { clearTimeout(tour); tour = 0; play(false); } if (intro) { clearTimeout(intro); intro = 0; } }

  // ---------- pointing, dragging, pinching
  const cv = $('doek'), pts = new Map(), ray = new THREE.Raycaster(); let moved = 0, hover = null, idle = 0, turning = 0;
  function target(x, y) {
    ray.setFromCamera(new THREE.Vector2(x / stage.W * 2 - 1, 1 - y / stage.H * 2), stage.rig.cam); const r = Z.pick(ray.ray.origin, ray.ray.direction); let q = r.id >= 0 ? V.KIND.meaning(r.id) : null; g.hx = ray.ray.origin.x + ray.ray.direction.x * r.dist;
    if (cur().glass && g.e > .1 && (!q || 'DFW'.includes(q.g))) { const hit = ray.intersectObjects(glass.map(o => o.userData.f), false)[0]; if (hit && (r.id < 0 || q.g !== 'D' || hit.distance < r.dist)) q = { g: 'R', a: glass.findIndex(o => o.userData.f === hit.object), h: hour(g), soft: 1 }; }
    if (q && !q.soft && cur().id === 'huis') q = V.KIND.thing(q, hour(g));
    return { q, i: r.id };
  }
  function tipAt(x, y) {
    if (X.app.asking) { $('tip').hidden = true; return; }
    const l = labelAt(x, y); mark(l); if (l) { cv.classList.add('wijs'); $('tip').hidden = true; Z.hiA = Z.hiB = -1; return; }
    const { q, i } = target(x, y), v = cur(), T = $('tip'), t = q && (v.tip ? v.tip(g, q, i) : V.KIND.defTip(g, q));
    cv.classList.toggle('wijs', !!t); Z.hiA = Z.hiB = -1; if (t && q.lo !== undefined && !v.tip) { Z.hiA = q.lo; Z.hiB = q.hi; } else if (t && v.id === 'accu') { Z.hiA = i; Z.hiB = i + 1; } else if (t && v.span) [Z.hiA, Z.hiB] = v.span(i);
    if (!t) { T.hidden = true; return; }
    T.replaceChildren(...t.filter(Boolean).map((w, k) => el(k ? 'div' : 'b', { text: w }))); T.hidden = false;
    const w = T.offsetWidth, h = T.offsetHeight; T.style.transform = `translate(${Math.max(8, Math.min(stage.W - w - 8, x + 16))}px,${y + h + 26 > stage.H ? y - h - 12 : y + 18}px)`;
  }
  // one finger turns (a sideways swipe hardly tilts), two fingers zoom, move and twist; let go while moving and it turns on
  let from = null, trail = [], bend = 0; const touch = e => e.pointerType !== 'mouse', reach = e => touch(e) ? clamp(582 / stage.W, 1, 1.9) : 1;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { moved = 0; from = [e.clientX, e.clientY]; } else moved = 99; trail = []; bend = 0; stage.rig.spin = 0; $('tip').hidden = true; mark(null); cv.classList.add('sleep'); idle = 0; });
  cv.addEventListener('pointermove', e => {
    idle = 0; const p = pts.get(e.pointerId); if (!p) { hover = touch(e) ? null : [e.clientX, e.clientY]; return; }
    const x = e.clientX, y = e.clientY, dx = x - p[0], dy = y - p[1], rig = stage.rig;
    if (pts.size === 1) {
      const X = Math.abs(x - from[0]), Y = Math.abs(y - from[1]); moved = Math.max(moved, Math.hypot(X, Y));
      if (e.buttons & 2 || e.shiftKey) rig.pan(dx, dy); else { rig.drag(dx, touch(e) && X > 1.6 * Y ? dy * .2 : dy, reach(e)); trail.push([e.timeStamp, dx]); if (trail.length > 12) trail.shift(); }
    } else {
      const o = [...pts.entries()].find(q => q[0] !== e.pointerId)[1], was = [p[0] - o[0], p[1] - o[1]], is = [x - o[0], y - o[1]]; let t = Math.atan2(is[1], is[0]) - Math.atan2(was[1], was[0]); t -= Math.round(t / 6.28318) * 6.28318;
      rig.zoom(Math.hypot(...was) / Math.max(1, Math.hypot(...is)), true); rig.pan(dx / 2, dy / 2); bend += t; if (Math.abs(bend) > .12) rig.both(0, t);
    }
    pts.set(e.pointerId, [x, y]);
  });
  const up = e => {
    const had = pts.delete(e.pointerId); if (!pts.size) cv.classList.remove('sleep'); if (!had) return;
    if (pts.size) { from = [...pts.values()][0]; trail = []; return; }
    if (e.type !== 'pointerup') return; if (moved < (touch(e) ? 14 : 7)) return click(e);
    const now = trail.filter(q => e.timeStamp - q[0] < 110); if (!calm && now.length > 1) stage.rig.spin = clamp(-now.reduce((s, q) => s + q[1], 0) / Math.max(30, e.timeStamp - now[0][0]) * 6 * reach(e), -4.5, 4.5);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { hover = null; $('tip').hidden = true; mark(null); Z.hiA = Z.hiB = -1; }); cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); idle = 0; stage.rig.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
  function click(e) {
    if (X.app.asking) return;                                    // the explain mode only wants to know what is there
    const l = labelAt(e.clientX, e.clientY, touch(e) ? 8 : 0); if (l) return l.l.pick ? choose(l.l.pick) : look(l.l.pickOpt);
    const { q, i } = target(e.clientX, e.clientY), v = cur(); if (e.pointerType !== 'mouse') tipAt(e.clientX, e.clientY); if (!q) return;
    if (v.id === 'keuzes') { const o = v.optOf(g, i); if (o >= 0) look(o); return; }
    if (v.id === 'accu') { const c = v.hourOf(g, i); if (c >= 0) { stopTour(); const t = c + g.bw.off; if (t >= 0 && t < H) setT(t + .5); } return; }
    if (v.id === 'huis' && q.g === 'C' && q.a === 7) { stopTour(); return setT(q.h + .01); }
    if (['week', 'leren', 'tweeling'].includes(v.id)) return; if (v.id === 'kamer') { if (q.g === 'R' && q.a !== g.sel.a) choose(q); else if (q.h !== undefined) { stopTour(); setT(q.h + .01); } return; }
    if (q.g === 'R' || q.g === 'C') choose({ g: q.g, a: q.a });
  }
  // two buttons for the thumb: a tap is a quarter turn, holding keeps turning
  const turnTo = d => { idle = 0; stage.rig.quarter(d, cur().cam(g).yaw); };
  for (const [id, d, name] of [['draai-l', -1, L('Draai naar de linkerkant', 'Turn to the left side')], ['draai-r', 1, L('Draai naar de rechterkant', 'Turn to the right side')]]) {
    const b = $(id); let t = 0, on = false; b.setAttribute('aria-label', name); const stop = () => { clearTimeout(t); if (on) turning = 0; };
    b.addEventListener('pointerdown', () => { on = false; idle = 0; t = setTimeout(() => { on = true; turning = d; }, 300); }); for (const q of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(q, stop);
    b.addEventListener('contextmenu', e => e.preventDefault()); b.onclick = () => { if (!on) turnTo(d); on = false; };
  }
  addEventListener('keydown', e => {
    if (e.target.matches('input,select') && e.key !== 'Escape') return; const k = e.key; idle = 0;
    if (k >= '0' && k <= '9') { const v = VIEWS[(+k + 9) % 10]; if (v) { stopTour(); go(v); } } else if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); $('speel').click(); } else if (k === 'Escape') { if (document.body.classList.contains('ruim')) wide(false); else back(); } else if (e.shiftKey && (k === 'ArrowRight' || k === 'ArrowLeft')) turnTo(k === 'ArrowRight' ? 1 : -1); else if (k === 'ArrowRight') { stopTour(); setT(Math.floor(g.t) + 1); } else if (k === 'ArrowLeft') { stopTour(); setT(Math.ceil(g.t) - 1); }
  });

  // ---------- light: follows the height of the sun
  const K = [[-8, '#173b42', '#0f2527', 1.15, '#b4d0dc', 1], [-2, '#4f5566', '#1f3b46', 1.05, '#c2b6cc', .95], [4, '#bd7a5e', '#33505c', 1.45, '#ffb27c', 2.2], [14, '#78a4ab', '#3a656c', 1.35, '#ffeccf', 2.7], [60, '#6fa9ba', '#38656f', 1.4, '#fff6e6', 2.8]].map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), k[3], new THREE.Color(k[4]), k[5]]);
  const A = new THREE.Color(), B = new THREE.Color(), Cc = new THREE.Color(), kp = new THREE.Vector3(-9, 20, 14), kt = new THREE.Vector3();
  function light(dt) {
    const v = cur(), k = 1 - Math.exp(-2.6 * dt); let hi, ki;
    if (v.house) { const h = clamp(g.el ?? 20, -8, 59.9); let j = 1; while (h > K[j][0]) j++; const a = K[j - 1], b = K[j], f = (h - a[0]) / (b[0] - a[0]); A.lerpColors(a[1], b[1], f); B.lerpColors(a[2], b[2], f); Cc.lerpColors(a[4], b[4], f); hi = a[3] + (b[3] - a[3]) * f; ki = a[5] + (b[5] - a[5]) * f; const q = V.sky(g, g.t); kt.set(q.day ? -20 + 40 * q.f : 10, q.day ? 7 + Math.sin(Math.PI * q.f) * 13 : 20, 16); }
    else { A.set(v.sky[0]); B.set(v.sky[1]); Cc.set('#fff0dc'); hi = 1.45; ki = 2.3; kt.set(v.id === 'plat' ? -5 : -9, v.id === 'plat' ? 9 : 20, v.id === 'plat' ? 26 : 14); }
    const u = stage.sky.material.uniforms; u.a.value.lerp(A, k); u.b.value.lerp(B, k); stage.key.color.lerp(Cc, k); stage.hemi.intensity += (hi - stage.hemi.intensity) * k; stage.key.intensity += (ki - stage.key.intensity) * k; kp.lerp(kt, k); stage.key.position.copy(kp); stage.key.target.position.set(0, 2, 0);
  }
  function extras(dt) {
    const v = cur(), k = 1 - Math.exp(-7 * dt), G = v.glass ? v.glass(g) : null, S = v.sheet ? v.sheet(g) : null;
    glass.forEach((o, r) => { const q = G && G[r], u = o.userData, on = q && Z.age > .5 && !intro ? q.o : 0; u.o += (on - u.o) * k; if (q) { o.position.lerp(v3.set(...q.p), k); o.scale.set(...q.s); u.f.material.color.set(q.c); } o.visible = u.o > .01; u.f.material.opacity = u.o * .07; u.l.material.opacity = u.o * .5; });
    const L0 = v.beams && Z.age > .5 && !intro ? v.beams(g) : [];
    for (let j = 0; j < Math.max(L0.length, beamPool.length); j++) { const m = beam(j), q = L0[j]; if (q) { const p = m.geometry.attributes.position, a = p.array, k2 = m.userData.set ? Math.min(1, k * 1.5) : 1; m.userData.at.forEach(([up, c], i) => { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]][c], to = up ? [q.a[0] + e[0] * q.r * .7, q.a[1] - e[1] * q.r * .7, q.a[2]] : q.q[c]; for (let n = 0; n < 3; n++) a[i * 3 + n] += (to[n] - a[i * 3 + n]) * k2; }); m.userData.set = true; p.needsUpdate = true; } else if (m.material.opacity < .003) m.userData.set = false;
      m.material.opacity += ((q ? q.o : 0) - m.material.opacity) * k; m.visible = m.material.opacity > .003; }
    sheet.visible = sheet.material.opacity > .01 || !!S; if (S) { sheet.position.lerp(v3.set(...S.p), Math.min(1, k * 2)); sheet.scale.lerp(v3.set(...S.s), k); } sheet.material.opacity += ((S && Z.age > .7 ? S.o : 0) - sheet.material.opacity) * k;
    silo.material.opacity += ((v.id === 'accu' && Z.age > .7 ? .09 : 0) - silo.material.opacity) * k; silo.visible = silo.material.opacity > .004;
  }

  // ---------- loop
  let covT = 0, covL = 0;      // what the card of the guided tour covers on a small screen
  const free = () => { const W = innerWidth, Hh = innerHeight, bare = document.body.classList.contains('ruim'); if (bare) { stage.rig.pad = { l: 0, r: 0, t: 12, b: Hh - $('onder').getBoundingClientRect().top + 8 }; return; } const wide = W > 900, open = document.body.classList.contains('open') && !wide, hd = document.querySelector('header').getBoundingClientRect();
    stage.rig.pad = { l: wide && W > 1050 ? Math.min(cur().left || 0, W * .14) : covL, r: wide ? 348 : 0, b: open ? Math.min(Hh * .56, 460) + 6 : Hh - $('onder').getBoundingClientRect().top + 8, t: wide ? Math.min(cur().top || 24, Hh * .28) : open ? 60 : covL ? 14 : covT ? covT + 8 : hd.bottom + 10 }; };
  function resize() { const W = innerWidth, Hh = innerHeight, tall = W / Hh < .8; if (!W || !Hh) return; stage.size(W, Hh); if (g.tall !== tall) { g.tall = tall; dirty = true; } aim(); timeline(); }
  addEventListener('resize', resize);
  let prev = performance.now(), why = '', wt = 0, raf = 0, skip = 0;
  function tick(now, fixed) {
    const real = now - prev, dt = fixed || Math.min(.1, real / 1000); prev = now; g.time += dt; idle += fixed || Math.min(2, real / 1000); const v = cur();
    if (playing) { const t = g.t + dt * 1.9; if (t >= H - .02) { if (tour) setT(NOW); else toNow(); } else setT(t); }
    if (v.id === 'huis' && V.facing(g, stage.rig.x[0])) dirty = true;
    if (dirty || v.live && !calm) layout();
    V.streams(Z, v.paths ? v.paths(g) : [], g.time, calm); V.weatherGrains(Z, g, g.time, !!v.house); if (v.id === 'huis') V.fan(Z, g, dt);
    Z.step(dt, calm ? 40 : 1 + Math.min(1.5, Math.max(0, Z.age - .9) * 1.4));
    if (!calm && idle > 4 && v.house && !pts.size) stage.rig.g[0] += Math.sin(g.time * .12) * dt * .025;
    if (turning) stage.rig.spin = turning * 1.3; stage.r.shadowMap.autoUpdate = !pts.size && !stage.rig.spin;      // the hand comes first: shadows wait until it lets go
    stage.rig.step(dt, stage.W, stage.H, calm ? 40 : 1); light(dt); extras(dt);
    wt -= dt; if (wt < 0) { wt = .25; const r = Z.age < .4 || ['leren', 'keuzes', 'week'].includes(v.id) ? '' : reason(); if (r !== why) { why = r; $('reden').textContent = r; } }
    if (hover && !pts.size && Z.age > 1) tipAt(...hover); else if (Z.age < .3) $('tip').hidden = true;
  }
  // after two minutes without a touch the picture calms down to a few frames per second, for tablets on the wall
  const unseen = () => { if (document.hidden) return true; try { return !!frameElement && getComputedStyle(frameElement).visibility === 'hidden'; } catch (e) { return false; } };      // also on another tab of HeatMind Lab
  let rest = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame); if (unseen()) { prev = now; return; }
    if (idle > 120 && !playing && Z.age > 3 && (skip = (skip + 1) % 5)) return;
    if (now < rest && !pts.size) return;
    const real = now - prev, cost = now - Math.max(prev, rest); tick(now); placeLabels(stage.W, stage.H, Math.min(.05, real / 1000)); stage.draw();
    if (idle < 120 && (Z.age > 1 || cost >= 400)) stage.watch(cost);
    rest = stage.q > 3 && cost > 120 ? now + cost + Math.min(3000, 2 * cost) : 0;        // too heavy even so: leave the rest of the page as much time as the picture takes
  }

  // ---------- keeping up: live.json every 20 s, a new plan flows into place
  const weather = () => { const h = hass(), w = h && h.states && Object.keys(h.states).find(k => k.startsWith('weather.')); g.sky = w ? h.states[w].state : ''; };
  async function poll() {
    if (document.hidden) return; const l = await get('live.json'); if (l) { live = l; X.live(g, l); }
    const before = g.tn; g.tn = clamp((Date.now() / 1000 - g.T0) / 3600, NOW, NOW + .999); weather();
    if (l && (l.t || 0) >= (D.t_now || 0) + 840 || asked || ++polls % 6 === 0) { const d = await get('mpc.json'); if (d && d.generated !== D.generated && d.zones && d.zones.length) { const p = g.pick; take(d, live); g.pick = -1; if (shape() !== shape0) return location.reload(); V.setPrices(g.pr); X.ledger(g, V.NC); note = asked ? L('Het nieuwe plan is binnen.', 'The new plan is in.') : ''; if (asked) setTimeout(() => { note = ''; stand(); }, 8000); asked = 0; if (p >= 0) { barKey = ''; bar(); } if (follow) g.t = g.tn; timeline(); } }
    if (follow && !playing) { g.t = g.tn; $('klok').textContent = clock(g, g.t); if (Math.abs(before - g.tn) > .01) timeline(); } dirty = true; panel(); stand();
  }
  let polls = 0, intro = 0; if (!X.test) setInterval(() => { poll().catch(() => {}); }, 20000);
  setInterval(() => panel(), 2000);                                  // settings changed elsewhere in Home Assistant

  // ---------- start: a block that becomes the house; later openings go straight to the last view
  say(''); weather(); resize(); V.cube(Z); Z.jumpAll(); stage.rig.x = [-.7, .45, 34, 0, 1, 0]; g.el = V.sky(g, g.t).el; light(9); setT(g.tn, true); panel(true);
  const last = VIEWS.find(v => v.id === store.get('hm_dio_view'));
  if (calm || last) go(last || HUIS); else { ui(); intro = setTimeout(() => { intro = 0; go(HUIS); }, 700); } dirty = false; raf = requestAnimationFrame(frame);
  X.app = { asking: false, what: (x, y) => ({ view: cur().id, kind: target(x, y).q }), g, Z, stage, V, VIEWS, go: id => { stopTour(); go(VIEWS.find(v => v.id === id)); }, choose, look, back, setT, toNow, startTour, cover: (t, l) => { t = Math.round(t); l = Math.round(l); if (Math.abs(t - covT) < 3 && l === covL) return; covT = t; covL = l; resize(); }, poll, take: (d, l) => { take(d, l); V.setPrices(g.pr); X.ledger(g, V.NC); dirty = true; }, tick: (n, dt = .033) => { for (let i = 0; i < n; i++) tick(prev + 33, dt); }, stop: () => cancelAnimationFrame(raf), show: () => { placeLabels(stage.W, stage.H, .5); stage.draw(); }, set: o => { Object.assign(g, o); dirty = true; barKey = ''; bar(); aim(); } };
})().catch(e => {                                          // say what went wrong instead of an empty page
  const m = document.getElementById('melding'); m.hidden = false; m.textContent = (document.documentElement.lang === 'nl' ? 'Diorama kan dit plan niet tekenen. De andere pagina’s werken gewoon. Fout: ' : 'Diorama cannot draw this plan. The other pages keep working. Error: ') + (e && e.message || e); console.error(e);
});
