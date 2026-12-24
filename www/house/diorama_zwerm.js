// Diorama engine: one instanced mesh, every grain with its own springs for place, size, turn, colour and glow.
// A view only writes targets; the springs make the movement, so every transition can be interrupted halfway.
(function () {
  const X = window.HM_DIO = window.HM_DIO || {};
  X.hash = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
  X.engine = function (THREE) {
const D = 11, BK = 32;                               // x y z  sx sy sz  yaw  r g b  gloed
const hash = X.hash;
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

class Swarm {
  constructor(n) {
    this.n = n; this.X = new Float32Array(n * D); this.V = new Float32Array(n * D); this.T = new Float32Array(n * D); this.A = new Float32Array(n * D);
    this.hold = new Float32Array(n); this.bk = new Uint8Array(n); this.rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.rnd[i] = hash(i); this.bk[i] = Math.floor(hash(i + .5) * BK); }
    this.age = 0; this.hiA = -1; this.hiB = -1; this.E = new Float32Array(BK); this.W = new Float32Array(BK);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', this.glow);
    const mat = new THREE.MeshStandardMaterial({ roughness: .72, metalness: .02 });
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying vec2 vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow; vFace = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec2 vFace;')
        // dunne naad langs elke rand, zodat losse korrels zichtbaar blijven; vervaagt op afstand
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 fw = fwidth(vFace); vec2 ed = (.5 - abs(vFace - .5)) / max(fw, vec2(1e-4));
          float seam = 1. - smoothstep(0., 1.6, min(ed.x, ed.y)); float far = smoothstep(.05, .22, max(fw.x, fw.y));
          diffuseColor.rgb *= 1. - .2 * seam * (1. - far);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow;');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  set(i, x, y, z, a, b, c, col, glow = 0, dim = 1, yaw = 0) {
    const o = i * D, T = this.T;
    T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = a; T[o + 4] = b; T[o + 5] = c; T[o + 6] = yaw;
    T[o + 7] = col[0] * dim; T[o + 8] = col[1] * dim; T[o + 9] = col[2] * dim; T[o + 10] = glow;
  }
  hide(i, x, y, z) { const o = i * D, T = this.T; T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = T[o + 4] = T[o + 5] = 0; T[o + 10] = 0; }
  jump(i) { const o = i * D; for (let j = 0; j < D; j++) { this.X[o + j] = this.T[o + j]; this.V[o + j] = 0; } }
  jumpAll() { this.X.set(this.T); this.V.fill(0); this.hold.fill(0); }
  // nieuw beeld: elke korrel houdt zijn oude doel nog even vast, zodat de verandering als een golf door de zwerm loopt
  release(calm) {
    const { T, A, X, V, hold, rnd } = this; this.age = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * D; if (hold[i] <= 0) for (let j = 0; j < D; j++) A[o + j] = T[o + j];
      if (calm) { hold[i] = 0; continue; }
      const x = X[o], z = X[o + 2]; hold[i] = Math.max(0, Math.min(.55, (x + 13) / 26 * .4)) + rnd[i] * .22;
      const k = .55 + rnd[i] * .9; V[o] += -z * k * .55; V[o + 2] += x * k * .55; V[o + 1] += 1 + 5 * rnd[(i * 7) % this.n];
    }
  }
  step(dt, stiff) {
    const { X, V, T, A, hold, bk, E, W, n } = this, M = this.mesh.instanceMatrix.array, C = this.mesh.instanceColor.array, G = this.glow.array;
    this.age += dt;
    for (let b = 0; b < BK; b++) { W[b] = (4.2 + b / (BK - 1) * 3.6) * stiff; E[b] = Math.exp(-W[b] * dt); }
    for (let i = 0, o = 0, m = 0; i < n; i++, o += D, m += 16) {
      let S = T; if (hold[i] > 0) { hold[i] -= dt; if (hold[i] > 0) S = A; }
      const w = W[bk[i]], e = E[bk[i]];
      for (let j = o; j < o + D; j++) { const a = X[j] - S[j], q = (V[j] + w * a) * dt; X[j] = S[j] + (a + q) * e; V[j] = (V[j] - w * q) * e; }
      const hi = i >= this.hiA && i < this.hiB, f = hi ? 1.12 : 1, yaw = X[o + 6];
      const sx = Math.max(0, X[o + 3]) * f, sy = Math.max(0, X[o + 4]) * f, sz = Math.max(0, X[o + 5]) * f;
      if (yaw > 1e-3 || yaw < -1e-3) { const c = Math.cos(yaw), s = Math.sin(yaw); M[m] = sx * c; M[m + 2] = -sx * s; M[m + 8] = sz * s; M[m + 10] = sz * c; }
      else { M[m] = sx; M[m + 2] = 0; M[m + 8] = 0; M[m + 10] = sz; }
      M[m + 5] = sy; M[m + 12] = X[o]; M[m + 13] = X[o + 1]; M[m + 14] = X[o + 2]; M[m + 15] = 1;
      const c = i * 3; C[c] = X[o + 7]; C[c + 1] = X[o + 8]; C[c + 2] = X[o + 9]; G[i] = X[o + 10] + (hi ? .45 : 0);
    }
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = this.glow.needsUpdate = true;
  }
  // straal tegen alle korrels; elke korrel is dus aan te wijzen
  pick(o, d) {
    const X = this.X; let best = 1e9, id = -1;
    for (let i = 0, k = 0; i < this.n; i++, k += D) {
      const hx = X[k + 3] / 2, hy = X[k + 4] / 2, hz = X[k + 5] / 2; if (hx < .008 || hy < .004 || hz < .008) continue;
      const cx = X[k] - o.x, cy = X[k + 1] - o.y, cz = X[k + 2] - o.z, m = cx * d.x + cy * d.y + cz * d.z; if (m < 0 || m - 1 > best) continue;
      const r2 = cx * cx + cy * cy + cz * cz - m * m; if (r2 > hx * hx + hy * hy + hz * hz) continue;
      const x1 = (cx - hx) / d.x, x2 = (cx + hx) / d.x, y1 = (cy - hy) / d.y, y2 = (cy + hy) / d.y, z1 = (cz - hz) / d.z, z2 = (cz + hz) / d.z;
      const a = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), b = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
      if (b >= a && a > 0 && a < best) { best = a; id = i; }
    }
    return { id, dist: best };
  }
}

// camera op veren; slepen verandert het doel, een beeldwissel ook
class Rig {
  constructor() { this.cam = new THREE.PerspectiveCamera(30, 1, .5, 400); this.x = [.5, .5, 60, 0, 2, 0]; this.v = [0, 0, 0, 0, 0, 0]; this.g = [.5, .5, 40, 0, 2, 0]; this.pad = { r: 0, b: 0, t: 0, l: 0 }; this.off = [0, 0]; this.spin = 0; }
  aim(c, W, H) {
    // kleinste afstand waarbij alle hoekpunten van het beeld binnen de vrije ruimte vallen, netjes in het midden
    const k = Math.tan(15 * Math.PI / 180) * .96, tw = k * Math.max(200, W - this.pad.r - this.pad.l) / H, th = k * Math.max(180, H - this.pad.b - this.pad.t) / H;
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch), P = c.pts, t = [0, 1, 2].map(j => (Math.min(...P.map(p => p[j])) + Math.max(...P.map(p => p[j]))) / 2);
    let d = 10;
    for (let it = 0; it < 14; it++) {
      const q = P.map(p => { const x = p[0] - t[0], y = p[1] - t[1], z = p[2] - t[2]; return [x * cy - z * sy, -x * sy * sp + y * cp - z * cy * sp, -x * sy * cp - y * sp - z * cy * cp]; });
      d = Math.max(...q.map(a => Math.max(Math.abs(a[0]) / tw, Math.abs(a[1]) / th) - a[2]));
      const r = q.map(a => a[0] / (d + a[2])), u = q.map(a => a[1] / (d + a[2])), mr = (Math.min(...r) + Math.max(...r)) / 2 * d, mu = (Math.min(...u) + Math.max(...u)) / 2 * d;
      t[0] += mr * cy - mu * sy * sp; t[1] += mu * cp; t[2] += -mr * sy - mu * cy * sp;
    }
    this.g = [c.yaw, c.pitch, d, ...t]; this.base = d; this.spin = 0;
    let dy = this.g[0] - this.x[0]; dy -= Math.round(dy / 6.28318) * 6.28318; this.x[0] = this.g[0] - dy;   // kortste kant op draaien
  }
  // a hand on the house: goal and picture move together, so the house stays under the finger
  both(j, d) { this.g[j] += d; this.x[j] += d; this.v[j] = 0; }
  drag(dx, dy, f = 1) { this.both(0, -dx * .006 * f); this.both(1, Math.max(-.05, Math.min(1.5, this.g[1] + dy * .005)) - this.g[1]); }
  // a quarter turn further, counted from the side the view starts on
  quarter(dir, home) { const q = Math.PI / 2, k = (this.g[0] - home) / q; this.spin = 0; this.g[0] = home + q * (dir > 0 ? Math.floor(k + 1.02) : Math.ceil(k - 1.02)); }
  pan(dx, dy) { const s = this.x[2] * .0009, y = this.x[0]; this.g[3] -= Math.cos(y) * dx * s; this.g[5] += Math.sin(y) * dx * s; this.g[4] = Math.max(-4, Math.min(14, this.g[4] + dy * s)); }
  zoom(f, now) { const d = Math.max(6, Math.min(this.base * 2, this.g[2] * f)); if (now) this.x[2] *= d / this.g[2]; this.g[2] = d; }
  step(dt, W, H, stiff) {
    if (this.spin) { this.both(0, this.spin * dt); this.spin *= Math.exp(-3.2 * dt); if (Math.abs(this.spin) < .03) this.spin = 0; }
    const w = 3.6 * stiff, e = Math.exp(-w * dt);
    for (let j = 0; j < 6; j++) { const a = this.x[j] - this.g[j], q = (this.v[j] + w * a) * dt; this.x[j] = this.g[j] + (a + q) * e; this.v[j] = (this.v[j] - w * q) * e; }
    const [y, p, d, tx, ty, tz] = this.x, c = this.cam, k = 1 - Math.exp(-5 * dt);
    this.off[0] += ((this.pad.r - this.pad.l) / 2 - this.off[0]) * k; this.off[1] += ((this.pad.b - this.pad.t) / 2 - this.off[1]) * k;
    c.position.set(tx + d * Math.sin(y) * Math.cos(p), ty + d * Math.sin(p), tz + d * Math.cos(y) * Math.cos(p)); c.lookAt(tx, ty, tz);
    c.aspect = W / H; c.setViewOffset(W, H, this.off[0], this.off[1], W, H); c.updateMatrixWorld();
  }
}

class Stage {
  constructor(canvas, small) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.rig = new Rig(); this.small = small; this.q = small ? 1 : 0; this.slow = 0; this.late = 0;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#6d5a4c', 1.2); this.key = new THREE.DirectionalLight('#fff', 2.6); this.key.castShadow = true;
    const s = this.key.shadow; s.mapSize.setScalar(small ? 1024 : 2048); s.bias = -.0006; s.normalBias = .05;
    Object.assign(s.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 });
    this.scene.add(this.hemi, this.key, this.key.target);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
      vertexShader: 'varying float y; void main(){ y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a,b; varying float y; void main(){ gl_FragColor = vec4(mix(b,a,smoothstep(-.75,.35,y)),1.); }' }));
    this.scene.add(this.sky);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.comp = new THREE.EffectComposer(r, this.rt); this.comp.addPass(new THREE.RenderPass(this.scene, this.rig.cam));
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .32, .55, .92); this.comp.addPass(this.bloom); this.comp.addPass(new THREE.OutputPass());
  }
  size(W, H) { this.W = W; this.H = H; const pr = Math.min(devicePixelRatio || 1, [2, 1.5, 1.15, .9, .6][this.q]); this.r.setPixelRatio(pr); this.r.setSize(W, H, false); this.comp.setPixelRatio(pr); this.comp.setSize(W, H); }
  // past de kwaliteit aan als de beelden niet snel genoeg komen
  watch(ms) {
    if (ms >= 400) { if (++this.late > 3 && this.q < 4) this.lower(4); return; }      // one late frame is a hiccup; four in a row is a computer without a graphics card
    this.late = 0; this.slow = this.slow * .94 + ms * .06; if (this.slow > 27 && this.q < 3) this.lower(this.q + 1);
  }
  lower(q) {
    this.q = q; this.slow = 14; this.late = 0; this.bloom.enabled = q < 2; if (q > 2) { this.key.shadow.autoUpdate = false; this.key.castShadow = false; }
    if (q > 3) for (const t of [this.comp.renderTarget1, this.comp.renderTarget2]) { t.samples = 0; t.dispose(); }
    this.size(this.W, this.H);
  }
  draw() { this.comp.render(); }
  dispose() { try { this.r.dispose(); this.r.forceContextLoss(); } catch (e) { /* page is going away */ } }
}
    return { Swarm, Rig, Stage, lin, hash };
  };
})();
