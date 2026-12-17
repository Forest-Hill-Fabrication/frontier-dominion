'use strict';
// ===== Isometric 3D battle renderer (three.js, procedural models) =====
const R3 = (() => {
  const T = window.THREE;
  // filmic grade after tone mapping: a little less saturation, gentle contrast, cool shadows / warm highlights, vignette, fine grain
  const GRADE = { uniforms: { tDiffuse: { value: null }, sat: { value: 0.85 }, time: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float sat; uniform float time; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 x = c.rgb; float l = dot(x, vec3(0.2126, 0.7152, 0.0722));
        x = mix(vec3(l), x, sat); x = (x - 0.5) * 1.07 + 0.5;
        x += vec3(-0.012, 0.0, 0.018) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.016, 0.006, -0.014) * smoothstep(0.55, 1.0, l);
        vec2 d = vUv - 0.5; x *= 1.0 - dot(d, d) * 0.55; x += (h(vUv * 1000.0 + time) - 0.5) * 0.018;
        gl_FragColor = vec4(clamp(x, 0.0, 1.0), c.a); }` };
  let gradePass = null;
  let renderer, composer, bloom, scene, camera, canvas, W = 1, H = 1, B0 = null;
  let shotMesh, fxMesh, ringMesh, sunLight, terrain, worldGroup, ents = new Map(), corpses = [], clouds = new Map(), hazards = [], quakeRing;
  const MAXSHOT = 1600, MAXFX = 2400, MAXRING = 400;
  const geoCache = new Map(), matCache = new Map();
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color(), UP = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0);
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const SHIPK = 1.9;
  let seedA = 1, seedB = 2, amp = 0, isSpace = false;

  // ---------- helpers
  function hgt(x, y) { if (isSpace) return 0; return amp * (Math.sin(x * 0.006 + seedA) * Math.cos(y * 0.007 + seedB) * 0.6 + Math.sin(x * 0.017 + seedB * 2) * Math.sin(y * 0.013 + seedA) * 0.3 + Math.sin((x + y) * 0.031) * 0.1); }
  function mat(key, make) { let m = matCache.get(key); if (!m) { m = make(); matCache.set(key, m); } return m; }
  const vcMat = () => mat('vc', () => new T.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.6, metalness: 0.1 }));
  const vcShiny = () => mat('vcs', () => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.32, metalness: 0.55 }));
  const smoothMat = () => mat('vsm', () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.6 }));
  const shipMat = () => mat('vshp', () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.0 }));
  const glassMat = () => mat('glass', () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.6, emissive: 0x0a2440, emissiveIntensity: 0.35, envMapIntensity: 1.0, side: T.DoubleSide, depthWrite: false }));
  let envTex = null;
  const glow = (hex, k = 2.5) => mat('g' + hex + k, () => { const c = new T.Color(hex); c.multiplyScalar(k); return new T.MeshBasicMaterial({ color: c, toneMapped: false }); });
  function prep(g) { let n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); if (n.attributes.uv1) n.deleteAttribute('uv1'); return n; }
  function part(g, hex, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    g = prep(g); tmpM.compose(tmpV.set(...p), tmpQ.setFromEuler(new T.Euler(...r)), tmpS.set(...s)); g.applyMatrix4(tmpM);
    const c = new T.Color(hex); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  const merge = parts => T.mergeGeometries(parts, false);
  const BOX = (x, y, z) => new T.BoxGeometry(x, y, z), SPH = (r, w = 8, h = 6) => new T.SphereGeometry(r, w, h), CYL = (a, b, h, s = 8) => new T.CylinderGeometry(a, b, h, s), CONE = (r, h, s = 6) => new T.ConeGeometry(r, h, s);
  function cached(key, make) { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; }
  function dark(hex, k) { return '#' + new T.Color(hex).multiplyScalar(k).getHexString(); }
  function noiseGeo(g, k, seed) { g = prep(g); const p = g.attributes.position; const map = new Map(); for (let i = 0; i < p.count; i++) { const key = p.getX(i).toFixed(2) + ',' + p.getY(i).toFixed(2) + ',' + p.getZ(i).toFixed(2); let f = map.get(key); if (f === undefined) { f = 1 + (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1) * k; map.set(key, f); } p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); return g; }

  // ---------- trooper models (facing +x, feet at y=0)
  function trooperGeo(kind, armor, under, team) {
    return cached('tr' + kind + armor + under + team, () => {
      const P = []; const gold = '#d9ab3f', navy = '#1d2a47', visor = '#0d1626';
      const enemy = team === 'E';
      P.push(part(BOX(4.6, 6.6, 6.6), armor, [0, 11, 0]));
      P.push(part(BOX(1.3, 5, 5.4), dark(armor, 1.08), [2.5, 11.6, 0]));
      P.push(part(BOX(5, 1.3, 7), '#2a2d33', [0, 7.8, 0]));
      [-1, 1].forEach(sd => { P.push(part(SPH(2.3, 7, 5), armor, [0, 14.2, 4 * sd], [0, 0, 0], [1.1, 0.75, 1])); P.push(part(BOX(1.9, 4.8, 1.9), under, [0.3, 10.6, 4.3 * sd])); P.push(part(BOX(4, 1.7, 1.7), armor, [2.2, 8.9, 3.1 * sd])); });
      if (enemy) { P.push(part(BOX(5.2, 4.6, 5.2), armor, [0, 17.3, 0])); P.push(part(BOX(1, 1.2, 4.4), '#ff6a3a', [2.7, 17.4, 0])); }
      else { P.push(part(SPH(3, 9, 7), armor, [0, 17.3, 0])); P.push(part(BOX(1.4, 1.6, 4.4), visor, [2.4, 17.2, 0])); }
      if (team === 'P') P.push(part(BOX(0.6, 1.2, 1.2), gold, [0, 15.5, 4.6]));
      // weapon
      if (kind === 'heavy') { P.push(part(BOX(13, 2.6, 2.6), navy, [5.5, 9.2, 2.2])); P.push(part(CYL(1.6, 1.6, 2.6, 10), '#30384a', [3, 7.4, 2.2], [Math.PI / 2, 0, 0])); P.push(part(BOX(4, 0.6, 2.7), gold, [4, 10.6, 2.2])); P.push(part(BOX(3, 5, 4), under, [-3.2, 11, 0])); }
      else if (kind === 'spotter') { P.push(part(BOX(15, 1.3, 1.2), navy, [6, 9.3, 2.1])); P.push(part(CYL(0.8, 0.8, 4, 8), '#0f1420', [4, 10.8, 2.1], [0, 0, Math.PI / 2])); P.push(part(BOX(5, 7, 7.4), '#5b6a45', [-0.6, 12.8, 0])); }
      else if (kind !== 'medic' || true) { P.push(part(BOX(10, 1.5, 1.3), navy, [4.6, 9.2, 2.1])); P.push(part(BOX(3, 0.4, 1.35), gold, [4, 9.9, 2.1])); P.push(part(BOX(2, 1, 1.4), '#3d8fe0', [2.6, 8.6, 2.1])); }
      if (kind === 'medic') { P.push(part(BOX(0.4, 3.2, 1), '#d93a33', [2.9, 11.6, 0])); P.push(part(BOX(0.4, 1, 3.2), '#d93a33', [2.9, 11.6, 0])); P.push(part(BOX(3.4, 5, 5), '#4a5a3a', [-3.3, 11, 0])); }
      if (kind === 'engineer') { P.push(part(BOX(3.6, 6, 5.4), '#3a4050', [-3.4, 11.5, 0])); P.push(part(CYL(0.25, 0.25, 9, 4), '#aab', [-4, 18, -1.6])); }
      if (kind === 'command') { P.push(part(CYL(3.1, 3.1, 0.8, 12), gold, [0, 19.4, 0])); P.push(part(BOX(0.8, 9, 6.8), '#2f6e3e', [-2.8, 10, 0])); }
      return merge(P);
    });
  }
  function legGeo(col) { return cached('leg' + col, () => merge([part(BOX(2.4, 7.2, 2.5), col, [0, -3.6, 0]), part(BOX(3.4, 1.4, 2.7), '#22252b', [0.6, -7.3, 0])])); }
  function nativeGeo(look, col) {
    return cached('na' + look + col, () => {
      const P = [];
      if (look === 'human') { P.push(part(BOX(4.6, 7, 6.4), col, [0, 11, 0])); P.push(part(BOX(5.6, 3, 7), dark(col, 0.7), [0, 6.5, 0])); P.push(part(SPH(2.7, 8, 6), '#c9a27a', [0, 16.8, 0])); P.push(part(CYL(4.2, 4.2, 0.6, 10), '#5a4630', [0, 18.4, 0])); P.push(part(CYL(2.4, 2.6, 2.4, 10), '#5a4630', [0, 19.4, 0])); P.push(part(BOX(10, 1.3, 1.2), '#3a2a1a', [4.4, 9.5, 2.2])); }
      else if (look === 'ssari') { P.push(part(CYL(1.8, 2.8, 15, 7), col, [0, 13, 0])); P.push(part(SPH(2.6, 7, 5), dark(col, 1.1), [0.6, 22.5, 0], [0, 0, 0], [1.6, 1, 0.9])); P.push(part(BOX(1, 1, 3.6), '#ffe27a', [2.6, 22.8, 0])); P.push(part(CYL(0.35, 0.35, 26, 5), '#d8f0ff', [2, 14, 3], [0, 0, 1.25])); P.push(part(CONE(0.9, 3, 4), '#9ff', [13.6, 16.8, 3], [0, 0, -Math.PI / 2])); }
      else if (look === 'drone') { P.push(part(new T.OctahedronGeometry(5), col, [0, 16, 0], [0, 0, 0], [1, 1.3, 1])); P.push(part(new T.TorusGeometry(6.5, 0.6, 5, 14), '#5b6b8c', [0, 16, 0], [Math.PI / 2, 0, 0])); }
      else if (look === 'mire') { P.push(part(SPH(6, 9, 7), col, [0, 7, 0], [0, 0, 0], [1.2, 1, 1])); P.push(part(SPH(3.4, 8, 6), dark(col, 0.9), [5, 11, 0])); P.push(part(CYL(0.4, 0.4, 18, 5), '#e8dcc0', [5, 9, 3.4], [0, 0, 1.4])); P.push(part(SPH(0.8, 5, 4), '#ff0', [7.6, 12, 1.4])); P.push(part(SPH(0.8, 5, 4), '#ff0', [7.6, 12, -1.4])); }
      return merge(P);
    });
  }
  function faunaGeo(look, col) {
    return cached('fa' + look + col, () => {
      const P = [];
      if (look === 'hound') { P.push(part(BOX(14, 6, 6.5), col, [0, 8, 0])); P.push(part(BOX(6.5, 5, 5), dark(col, 1.1), [9, 9.5, 0])); P.push(part(BOX(4, 2, 4), '#3b2e22', [12, 7.2, 0])); for (let i = -1; i <= 1; i++) P.push(part(BOX(3.2, 2.2, 7.4), '#6a6058', [i * 4, 11.4, 0], [0, 0, 0.15])); P.push(part(SPH(0.8, 5, 4), '#ff5a2a', [12.2, 10.8, 1.8])); P.push(part(SPH(0.8, 5, 4), '#ff5a2a', [12.2, 10.8, -1.8])); P.push(part(BOX(6, 1.5, 1.5), col, [-9, 10, 0], [0, 0, 0.5])); }
      else if (look === 'ray') { P.push(part(CONE(13, 3, 4), col, [0, 0, 0], [0, Math.PI / 4, 0], [1, 1, 0.9])); P.push(part(BOX(16, 1, 1), dark(col, 0.7), [-12, 0, 0])); P.push(part(SPH(1, 5, 4), '#fff', [6, 1.4, 2])); P.push(part(SPH(1, 5, 4), '#fff', [6, 1.4, -2])); }
      else if (look === 'crawler') { for (let i = 0; i < 3; i++) P.push(part(SPH(6.5 - i * 0.6, 9, 7), i % 2 ? '#d6f4fb' : col, [6 - i * 8, 7, 0], [0, 0, 0], [1, 0.8, 1.1])); for (let i = 0; i < 3; i++) [-1, 1].forEach(sd => P.push(part(BOX(1.4, 1.4, 9), '#5a8a98', [5 - i * 7, 3, sd * 6], [sd * 0.6, 0, 0]))); P.push(part(CONE(1, 5, 5), '#fff', [11, 6, 2], [0, 0, -1.4])); P.push(part(CONE(1, 5, 5), '#fff', [11, 6, -2], [0, 0, -1.4])); }
      else if (look === 'stalker') { P.push(part(new T.CapsuleGeometry(4, 16, 4, 8), col, [0, 5, 0], [0, 0, Math.PI / 2])); P.push(part(BOX(6, 3, 6), dark(col, 0.8), [11, 5.5, 0])); P.push(part(SPH(1, 5, 4), '#ffef5a', [13.8, 7, 1.8])); P.push(part(SPH(1, 5, 4), '#ffef5a', [13.8, 7, -1.8])); for (let i = 0; i < 4; i++) P.push(part(CONE(1.2, 4, 4), '#3d5a2a', [6 - i * 5, 9.5, 0])); }
      else if (look === 'behemoth') { P.push(part(SPH(30, 12, 9), col, [0, 32, 0], [0, 0, 0], [1.4, 0.9, 1])); P.push(part(SPH(15, 10, 8), dark(col, 1.1), [42, 30, 0])); P.push(part(BOX(16, 6, 14), '#3a2a1a', [52, 23, 0])); for (let i = 0; i < 9; i++) P.push(part(CONE(4, 18, 5), '#2d2015', [-30 + i * 7.5, 56 - Math.abs(i - 4) * 2, (i % 2 - 0.5) * 8])); [-1, 1].forEach(sd => { P.push(part(CYL(6, 7, 26, 7), dark(col, 0.8), [22, 12, sd * 18])); P.push(part(CYL(6, 7, 26, 7), dark(col, 0.8), [-22, 12, sd * 18])); P.push(part(SPH(2.2, 6, 4), '#ff4a1a', [54, 34, sd * 6])); P.push(part(CONE(2.5, 14, 5), '#e8dcc0', [56, 24, sd * 7], [0, 0, -2.2])); }); }
      return merge(P);
    });
  }
  // ---------- ship models (facing +x)
  function hullGeo(shape, r, col, depth) { const s = new T.Shape(); SHAPES[shape].forEach(([x, y], i) => i ? s.lineTo(x * r, y * r) : s.moveTo(x * r, y * r)); const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: Math.min(2, r * 0.05), bevelSegments: 1 }); g.translate(0, 0, -depth / 2); g.rotateX(-Math.PI / 2); return part(g, col); }
  function shipGeo(d, team, fcol) {
    return cached('sh' + d.shape + team + fcol, () => {
      const r = d.size * SHIPK; const P = []; const pl = team === 'P';
      const hull = pl ? '#2b3858' : '#3b3337', deck = pl ? '#3c4b72' : '#4a3f44', trim = pl ? '#d9ab3f' : fcol, metal = '#6d7686';
      P.push(hullGeo(d.shape, r, hull, Math.max(2, r * 0.22)));
      const top = r * 0.22 * 0.5 + 0.5;
      const small = r < 20;
      if (small) { P.push(part(SPH(r * 0.2, 8, 6), '#7fc8ff', [r * 0.35, top + r * 0.05, 0], [0, 0, 0], [1.8, 0.8, 1])); P.push(part(BOX(r * 0.8, 0.8, r * 0.12), trim, [-r * 0.1, top, 0])); }
      else {
        const s2 = hullGeo(d.shape, r * 0.68, deck, r * 0.12); s2.translate(-r * 0.08, top + r * 0.05, 0); P.push(s2);
        P.push(part(BOX(r * 0.9, r * 0.05, r * 0.07), trim, [-r * 0.05, top + r * 0.14, r * 0.12])); P.push(part(BOX(r * 0.9, r * 0.05, r * 0.07), trim, [-r * 0.05, top + r * 0.14, -r * 0.12]));
        const bx = d.shape === 'carrier' ? -r * 0.2 : -r * 0.35; P.push(part(BOX(r * 0.22, r * 0.22, r * 0.2), deck, [bx, top + r * 0.22, d.shape === 'carrier' ? r * 0.34 : 0])); P.push(part(BOX(r * 0.04, r * 0.06, r * 0.18), '#9fe0ff', [bx + r * 0.11, top + r * 0.28, d.shape === 'carrier' ? r * 0.34 : 0]));
        const nT = d.shape === 'destroyer' ? 3 : d.shape === 'frigate' ? 2 : d.shape === 'gunboat' ? 4 : 1; for (let i = 0; i < nT; i++) { const tx = d.shape === 'gunboat' ? (i < 2 ? r * 0.3 : -r * 0.2) : r * (0.45 - i * 0.28), tz = d.shape === 'gunboat' ? (i % 2 ? 1 : -1) * r * 0.3 : 0; P.push(part(CYL(r * 0.08, r * 0.1, r * 0.08, 8), metal, [tx, top + r * 0.16, tz])); P.push(part(BOX(r * 0.22, r * 0.035, r * 0.035), metal, [tx + r * 0.12, top + r * 0.18, tz + r * 0.025])); P.push(part(BOX(r * 0.22, r * 0.035, r * 0.035), metal, [tx + r * 0.12, top + r * 0.18, tz - r * 0.025])); }
        if (d.shape === 'carrier') { P.push(part(BOX(r * 1.7, r * 0.04, r * 0.55), '#4b5670', [0, top + r * 0.12, -r * 0.05])); for (let i = 0; i < 6; i++) P.push(part(BOX(r * 0.12, r * 0.045, r * 0.02), '#e8c547', [-r * 0.7 + i * r * 0.28, top + r * 0.13, -r * 0.05])); }
      }
      if (d.shape === 'heavy') [-1, 1].forEach(sd => P.push(part(CYL(r * 0.09, r * 0.09, r * 0.6, 6), metal, [r * 0.05, top - 0.5, sd * r * 0.55], [0, 0, Math.PI / 2])));
      if (d.shape === 'fighter') [-1, 1].forEach(sd => P.push(part(BOX(r * 0.5, r * 0.05, r * 0.05), metal, [r * 0.05, top - 0.6, sd * r * 0.85])));
      return merge(P);
    });
  }
  function enginePos(d) { const r = d.size * SHIPK; const n = { dart: 1, fighter: 2, heavy: 2, gunboat: 2, frigate: 3, destroyer: 4, carrier: 4 }[d.shape]; const out = []; const back = { dart: -0.5, fighter: -0.85, heavy: -0.85, gunboat: -0.95, frigate: -0.95, destroyer: -1.0, carrier: -1.05 }[d.shape]; for (let i = 0; i < n; i++) out.push([back * r, 0, (i - (n - 1) / 2) * r * (n > 2 ? 0.22 : 0.35)]); return { r: Math.max(1.2, r * (n > 2 ? 0.09 : 0.12)), pts: out }; }

  // ---------- entity mesh creation
  function makeEnt(e) {
    const g = new T.Group(); g.userData.e = e; let body;
    const team = e.team;
    let U = window.U3D && U3D.ready ? (e.ship ? U3D.ship(e.ship.shape, team, e.col, e.ship.size * SHIPK) : (e.team === 'P' || e.team === 'E') && !e.isStatic && !e.ship && e.kind !== 'platform' ? U3D.trooper(e.kind, team, e.vet, e.col, 24 * e.r / 6.5) : null) : null;
    if (U && e.ship) {
      g.add(U.obj); body = U.mesh;
      const em = glow(team === 'P' ? '#7cf0b0' : '#ff9a4a', 1.6);
      U.eng.forEach(p => { const eg = cached('engu' + p[3].toFixed(1), () => new T.CylinderGeometry(p[3] * 0.8, p[3] * 0.4, p[3] * 2.4, 14).rotateZ(Math.PI / 2)); const m = new T.Mesh(eg, em); m.position.set(p[0] - p[3] * 1.0, p[1], p[2]); g.add(m); });
      g.userData.hover = 28 + Math.random() * 18;
    } else if (U) {
      g.add(U.obj); body = U.mesh; g.userData.rig = U.rig;
    } else if (e.ship && team === 'P') {
      const md = M3D.dnaShip(e.ship.shape, e.ship.size * SHIPK); body = new T.Mesh(md.geo, shipMat()); g.add(body);
      if (md.glass) g.add(new T.Mesh(md.glass, glassMat()));
      const em = glow('#7cf0b0', 1.4);
      md.eng.forEach(p => { const eg = cached('engd' + p[2].toFixed(2), () => new T.CylinderGeometry(p[2], p[2] * 0.55, p[2] * 2.6, 14).rotateZ(Math.PI / 2)); const m = new T.Mesh(eg, em); m.position.set(p[0] - p[2] * 0.9, 0, p[1]); g.add(m); });
      const lg = cached('navl2', () => new T.SphereGeometry(0.7, 8, 6)); md.lights.forEach((p, i) => { const m = new T.Mesh(lg, glow(i % 2 ? '#ff5a4a' : '#6cff9a', 2.4)); m.position.set(p[0], p[1] + 0.4, p[2]); g.add(m); });
      g.userData.hover = 28 + Math.random() * 18;
    } else if (e.ship) {
      body = new T.Mesh(shipGeo(e.ship, team, e.col), vcShiny()); g.add(body);
      const ep = enginePos(e.ship); const eg = cached('eng' + ep.r, () => new T.CylinderGeometry(ep.r, ep.r * 0.6, ep.r * 2.2, 8).rotateZ(Math.PI / 2));
      const em = glow(team === 'P' ? '#7cf0b0' : '#ff9a4a', 3); ep.pts.forEach(p => { const m = new T.Mesh(eg, em); m.position.set(p[0], 0.5, p[2]); g.add(m); });
      const lightCol = team === 'P' ? '#7cf0a0' : e.col; const lm = glow(lightCol, 2.2); const lg = cached('navl', () => new T.SphereGeometry(0.9, 6, 4)); const r = e.ship.size * SHIPK;
      [[0.2, 0.5], [0.2, -0.5]].forEach(([x, z]) => { const m = new T.Mesh(lg, lm); m.position.set(x * r, r * 0.12, z * r * (e.ship.shape === 'dart' ? 0.4 : 0.8)); g.add(m); });
      g.userData.hover = 28 + Math.random() * 18;
    } else if (e.kind === 'platform') {
      const P = [part(SPH(e.r * 0.55, 12, 9), '#3b4760', [0, 0, 0]), part(new T.TorusGeometry(e.r * 1.15, e.r * 0.12, 6, 24), '#56627c', [0, 0, 0], [Math.PI / 2, 0, 0]), part(CYL(e.r * 0.25, e.r * 0.4, e.r * 0.6, 8), '#2b3858', [0, e.r * 0.5, 0])];
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; P.push(part(BOX(e.r * 1.2, e.r * 0.12, e.r * 0.2), '#56627c', [Math.cos(a) * e.r * 0.6, 0, Math.sin(a) * e.r * 0.6], [0, -a, 0])); P.push(part(BOX(e.r * 0.35, e.r * 0.25, e.r * 0.35), '#3b4760', [Math.cos(a) * e.r * 1.15, e.r * 0.15, Math.sin(a) * e.r * 1.15])); P.push(part(BOX(e.r * 0.5, e.r * 0.08, e.r * 0.08), '#8a93a5', [Math.cos(a) * e.r * 1.15 + 6, e.r * 0.28, Math.sin(a) * e.r * 1.15])); }
      body = new T.Mesh(cached('plat' + e.r, () => merge(P)), vcShiny()); g.add(body);
      const core = new T.Mesh(cached('platcore', () => new T.SphereGeometry(4, 8, 6)), glow(e.team === 'P' ? '#5fe07f' : e.col, 2.5)); core.position.y = e.r * 0.85; g.add(core);
      if (e.shield) { const sh = new T.Mesh(cached('shield' + e.r, () => new T.SphereGeometry(e.r * 1.7, 20, 14)), mat('shieldm', () => new T.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.12, depthWrite: false, blending: T.AdditiveBlending }))); g.add(sh); }
      g.userData.hover = 30; g.userData.spin = true;
    } else if (e.kind === 'post' || e.kind === 'barracks' || e.kind === 'gtower') {
      const UE = window.U3D && U3D.ready, tc = e.team === 'P' ? '#d9ab3f' : e.col;
      if (e.kind === 'post') { body = UE ? new T.Mesh(U3D.envGeo('post', '#d9ab3f', tc), U3D.envMat()) : new T.Mesh(cached('postb' + tc, () => merge([part(BOX(70, 22, 60), '#5c626e', [0, 11, 0]), part(BOX(50, 14, 44), '#6d7482', [0, 29, 0]), part(BOX(72, 3, 62), tc, [0, 22.5, 0])])), vcMat()); if (UE) body.scale.setScalar(10); }
      else if (e.kind === 'barracks') { body = UE ? new T.Mesh(U3D.envGeo('bunker', '#d9ab3f', tc), U3D.envMat()) : new T.Mesh(cached('barb' + tc, () => merge([part(BOX(60, 18, 40), '#5c626e', [0, 9, 0]), part(BOX(62, 3, 42), tc, [0, 18, 0])])), vcMat()); if (UE) body.scale.set(16, 11, 13); }
      else { body = new T.Mesh(cached('gtw', () => merge([part(CYL(9, 11, 16, 8), '#6d7076', [0, 8, 0]), part(CYL(10.5, 10.5, 2, 8), '#4a4d54', [0, 16.5, 0])])), vcMat()); }
      g.add(body); body.castShadow = body.receiveShadow = true;
      if (e.kind === 'gtower') { const tur = new T.Group(); tur.position.y = 17; const tm = UE ? new T.Mesh(U3D.envGeo('turret', '#d9ab3f', tc), U3D.envMat()) : new T.Mesh(cached('turrX', () => merge([part(CYL(5, 6, 4, 8), '#3b4760', [0, 1, 0]), part(BOX(16, 2.2, 2.2), '#22252b', [8, 2, 0])])), vcMat()); if (UE) { tm.scale.setScalar(9); tm.rotation.y = Math.PI / 2; } tm.castShadow = true; tur.add(tm); g.add(tur); g.userData.turret = tur; }
      const fl = new T.Mesh(cached('flag', () => new T.BoxGeometry(0.4, 6, 9)), mat('flag' + tc, () => new T.MeshStandardMaterial({ color: tc, roughness: 0.8 }))); const pole = new T.Mesh(cached('pole', () => new T.CylinderGeometry(0.5, 0.5, 30, 6)), mat('polem', () => new T.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 0.6, roughness: 0.4 })));
      if (e.kind !== 'gtower') { pole.position.set(-20, 15, -20); fl.position.set(-20, 27, -15.5); g.add(pole, fl); }
    } else if (e.kind === 'bunker' || e.kind === 'sentry') {
      const nat = e.look === 'nbunker';
      if (e.kind === 'sentry') { body = new T.Mesh(cached('sentry', () => merge([part(CYL(0.5, 0.5, 10, 4), '#556', [2, 4, 2], [0.3, 0, -0.3]), part(CYL(0.5, 0.5, 10, 4), '#556', [-2, 4, 2], [0.3, 0, 0.3]), part(CYL(0.5, 0.5, 10, 4), '#556', [0, 4, -3], [-0.35, 0, 0]), part(BOX(6, 4, 5), '#2b3858', [0, 9.5, 0])])), vcMat()); }
      else if (window.U3D && U3D.ready) body = new T.Mesh(nat ? U3D.envGeo('palisade') : U3D.envGeo('bunker', '#d9ab3f', e.team === 'P' ? '#d9ab3f' : e.col), U3D.envMat()), body.scale.setScalar(10);
      else if (nat) body = new T.Mesh(cached('nbunk', () => { const P = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; P.push(part(CYL(1.4, 1.6, 14 + (i % 3) * 3, 5), '#6a5236', [Math.cos(a) * 14, 7, Math.sin(a) * 14])); } P.push(part(CYL(9, 11, 6, 8), '#7a6a50', [0, 3, 0])); return merge(P); }), vcMat());
      else body = new T.Mesh(cached('bunk', () => merge([part(BOX(34, 12, 34), '#5c626e', [0, 6, 0]), part(BOX(28, 4, 28), '#6d7482', [0, 14, 0]), part(BOX(36, 1.5, 4), '#d9ab3f', [0, 10, 17.5]), part(BOX(30, 2, 2), '#2a2d33', [0, 9, -17.2])])), vcMat());
      g.add(body); const tur = new T.Group(); tur.position.y = e.kind === 'sentry' ? 11 : nat ? 8 : 17;
      if (window.U3D && U3D.ready && e.kind !== 'sentry') { const tm = new T.Mesh(nat ? U3D.envGeo('nturret') : U3D.envGeo('turret', '#d9ab3f', e.team === 'P' ? '#d9ab3f' : e.col), U3D.envMat()); tm.scale.setScalar(nat ? 10 : 9); tm.rotation.y = Math.PI / 2; tm.castShadow = true; tur.add(tm); } else tur.add(new T.Mesh(cached('turr' + nat, () => merge([part(CYL(5, 6, 4, 8), nat ? '#8a6a42' : '#3b4760', [0, 1, 0]), part(BOX(16, 2.2, 2.2), '#22252b', [8, 2, 0])])), vcMat())); g.add(tur); g.userData.turret = tur;
      const fl = new T.Mesh(cached('flag', () => new T.BoxGeometry(0.4, 6, 9)), mat('flag' + e.col, () => new T.MeshStandardMaterial({ color: e.col, roughness: 0.8 }))); fl.position.set(-12, 18, -12); if (!nat && e.kind === 'bunker') g.add(fl);
    } else if (e.team === 'P' || e.team === 'E') {
      let lg;
      if (e.team === 'P') {
        const armor = e.vet >= 1 ? '#3f8a4e' : '#dfe4ea';
        if (e.kind === 'command') { body = new T.Mesh(M3D.officer(), smoothMat()); lg = M3D.dnaLeg('#2f8a46', '#2f8a46', '#101216'); }
        else { body = new T.Mesh(M3D.dnaTrooper(e.kind, armor), smoothMat()); lg = M3D.dnaLeg(armor); }
      } else { const c0 = new T.Color(e.col); const lum = 0.3 * c0.r + 0.59 * c0.g + 0.11 * c0.b; const armor = dark(e.col, lum > 0.12 ? 0.12 / lum : 0.85); body = new T.Mesh(M3D.rivalTrooper(e.kind, armor), smoothMat()); lg = M3D.rivalLeg(dark(e.col, 0.6)); }
      g.add(body); const l1 = new T.Mesh(lg, smoothMat()), l2 = new T.Mesh(lg, smoothMat()); l1.position.set(0, 9.1, 0.95); l2.position.set(0, 9.1, -0.95); g.add(l1, l2); g.userData.legs = [l1, l2];
      g.scale.setScalar(e.r / 6.5 * 1.45);
    } else if (e.team === 'N' && e.look === 'human' && window.U3D && U3D.ready && (U = U3D.trooper('colonist', 'N', 0, e.col, 23 * e.r / 6.5))) { g.add(U.obj); body = U.mesh; g.userData.rig = U.rig;
    } else if (e.team === 'N') { body = new T.Mesh(nativeGeo(e.look, e.col), vcMat()); g.add(body); if (e.look === 'drone') g.userData.float = true; if (e.look === 'human') { const lg = legGeo('#4a3a2a'); const l1 = new T.Mesh(lg, vcMat()), l2 = new T.Mesh(lg, vcMat()); l1.position.set(0, 7.4, 1.8); l2.position.set(0, 7.4, -1.8); g.add(l1, l2); g.userData.legs = [l1, l2]; } if (e.look === 'ssari' || e.look === 'mire') g.userData.waddle = true; g.scale.setScalar(1.2); }
    else if (e.team === 'F') { body = new T.Mesh(faunaGeo(e.look, e.col), vcMat()); g.add(body); if (e.look === 'ray') g.userData.flyH = 34; g.userData.waddle = e.look !== 'ray'; g.scale.setScalar(e.look === 'behemoth' ? 1.2 : e.look === 'crawler' ? 1.3 : 1.6); }
    g.userData.body = body; if (body) g.userData.baseMat = body.material; g.traverse(o => { if (o.isMesh && !o.material.toneMapped === false) { } if (o.isMesh) { o.castShadow = !isSpace; o.receiveShadow = false; } });
    // selection / disposition ring
    const ringR = e.ship ? e.ship.size * SHIPK * 1.1 : e.r * (e.isStatic ? 1.3 : 1.25) * (e.team === 'P' || e.team === 'E' ? 1.3 : 1);
    const ring = new T.Mesh(cached('ring' + Math.round(ringR), () => new T.RingGeometry(ringR, ringR + Math.max(1.2, ringR * 0.12), 32).rotateX(-Math.PI / 2)), mat('ringm', () => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })).clone());
    ring.position.y = 0.6; ring.visible = false; ring.renderOrder = 2; g.add(ring); g.userData.ring = ring;
    worldGroup.add(g); return g;
  }

  // ---------- scenes
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
  function planetTex(pt, seed) { return canvasTex(1024, 512, (x, w, h) => { const r = seeded(seed); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pt.c2); g.addColorStop(0.5, pt.c1); g.addColorStop(1, pt.c2); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = r() < 0.5 ? pt.c2 + '55' : pt.c1 + '66'; const yy = r() * h; x.beginPath(); x.ellipse(r() * w, yy, 20 + r() * 140, 6 + r() * 40, 0, 0, 7); x.fill(); } if (pt.name === 'Gas Giant') for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.12})`; x.fillRect(0, r() * h, w, 4 + r() * 20); } }); }
  function buildSpace(b) {
    scene.background = new T.Color('#03050b');
    const sky = new T.Mesh(new T.SphereGeometry(9000, 32, 16), new T.MeshBasicMaterial({ side: T.BackSide, depthWrite: false, map: canvasTex(2048, 1024, (x, w, h) => { x.fillStyle = '#03050b'; x.fillRect(0, 0, w, h); const r = seeded(b.p.id + 5); for (let i = 0; i < 14; i++) { const cx = r() * w, cy = r() * h, rr = 120 + r() * 380; const g = x.createRadialGradient(cx, cy, 5, cx, cy, rr); const col = ['90,60,180', '40,100,190', '190,60,110', '40,160,140'][Math.floor(r() * 4)]; g.addColorStop(0, `rgba(${col},.32)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(255,255,255,${r() * r()})`; x.fillRect(r() * w, r() * h, r() < 0.04 ? 2 : 1, 1); } }) }));
    sky.position.set(b.W / 2, 0, b.H / 2); worldGroup.add(sky);
    const pt = PLANET_TYPES[b.p.type]; const pr = 1500; const defLeft = b.spec.def === 0; const planet = new T.Mesh(new T.SphereGeometry(pr, 64, 32), new T.MeshStandardMaterial({ map: planetTex(pt, b.p.id), roughness: 0.9, metalness: 0 }));
    planet.position.set(defLeft ? -700 : b.W + 700, -pr - 900, b.H / 2 - 600); planet.rotation.z = 0.3; worldGroup.add(planet); b._planet = planet;
    const atm = new T.Mesh(new T.SphereGeometry(pr * 1.025, 64, 32), new T.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0.18, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false })); atm.position.copy(planet.position); worldGroup.add(atm);
    const stars = new T.BufferGeometry(); const sp = new Float32Array(3000 * 3); for (let i = 0; i < 3000; i++) { sp[i * 3] = rnd(-3000, b.W + 3000); sp[i * 3 + 1] = rnd(-1800, -400); sp[i * 3 + 2] = rnd(-3000, b.H + 3000); } stars.setAttribute('position', new T.BufferAttribute(sp, 3));
    worldGroup.add(new T.Points(stars, new T.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
    scene.add(new T.AmbientLight(0x6070a0, 0.7)); scene.add(new T.HemisphereLight(0xb8ccff, 0x1a2030, 0.8));
    sunLight = new T.DirectionalLight(0xf4f6ff, 1.9); sunLight.position.set(b.W / 2 - 1200, 1600, b.H / 2 - 900); sunLight.target.position.set(b.W / 2, 0, b.H / 2); scene.add(sunLight, sunLight.target);
    const rim = new T.DirectionalLight(0x6fa8ff, 0.9); rim.position.set(b.W / 2 + 1500, 400, b.H / 2 + 1500); scene.add(rim);
    b.hazards.forEach(h => { const m = new T.Mesh(noiseGeo(new T.IcosahedronGeometry(h.r, 1), 0.35, h.r), mat('rock', () => new T.MeshStandardMaterial({ color: 0x6a625a, roughness: 0.95, flatShading: true }))); worldGroup.add(m); hazards.push({ h, m }); });
  }
  function buildGround(b) {
    const pt = b.pt; const r = seeded(b.p.id * 13 + 1); seedA = r() * 6; seedB = r() * 6; amp = b.p.type === 'ocean' ? 4 : 10;
    const fogc = new T.Color(pt.ground).lerp(new T.Color('#9fb6d0'), 0.35); scene.background = fogc.clone(); scene.fog = new T.Fog(fogc, 3300, 5200);
    const GW = b.W + 1600, GH = b.H + 1600; const geo = new T.PlaneGeometry(GW, GH, 220, 140); geo.rotateX(-Math.PI / 2); geo.translate(b.W / 2, 0, b.H / 2);
    const pos = geo.attributes.position; const cols = new Float32Array(pos.count * 3); const DS = c => new T.Color(c).lerp(new T.Color('#6e675c'), 0.32); const c1 = DS(pt.ground), c2 = DS(pt.g2), c3 = DS(pt.ground).multiplyScalar(0.72), c4 = new T.Color('#6a5a46');
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); const y = hgt(x, z); pos.setY(i, y); const n = (Math.sin(x * 0.02 + seedA) * Math.cos(z * 0.025 + seedB) + Math.sin(x * 0.051) * Math.sin(z * 0.047)) * 0.5; tmpC.copy(c1).lerp(n > 0 ? c2 : c3, Math.abs(n) * 0.9); const m = Math.sin(x * 0.0071 + seedB * 3) * Math.cos(z * 0.0083 + seedA) + 0.35 * Math.sin((x - z) * 0.019 + seedA); if (m > 0.35) tmpC.lerp(c4, Math.min(0.75, (m - 0.35) * 1.6)); tmpC.offsetHSL(0, 0, (Math.random() - 0.5) * 0.03 + y * 0.004); cols[i * 3] = tmpC.r; cols[i * 3 + 1] = tmpC.g; cols[i * 3 + 2] = tmpC.b; }
    geo.setAttribute('color', new T.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    terrain = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, map: detailTex(), bumpMap: detailTex(), bumpScale: 1.2 })); terrain.material.map.repeat.set(GW / 90, GH / 90); terrain.receiveShadow = true; worldGroup.add(terrain);
    // boundary haze strip so the playable area reads
    const edge = new T.Mesh(new T.RingGeometry(1, 1.01, 4), new T.MeshBasicMaterial()); edge.visible = false; worldGroup.add(edge);
    // lights
    scene.add(new T.HemisphereLight(0xd6e2f5, new T.Color(pt.ground).lerp(new T.Color('#5a5248'), 0.5).getHex(), 0.6));
    sunLight = new T.DirectionalLight(0xffe9cc, 3.3); sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048); const sc = sunLight.shadow.camera; sc.left = -900; sc.right = 900; sc.top = 900; sc.bottom = -900; sc.near = 10; sc.far = 3000; sunLight.shadow.bias = -0.0008; sunLight.shadow.normalBias = 1.5; scene.add(sunLight, sunLight.target);
    // rocks (obstacles)
    const rockMat = mat('grock' + pt.name, () => new T.MeshStandardMaterial({ color: new T.Color(pt.g2).lerp(new T.Color('#8d8a84'), 0.6), roughness: 0.95, flatShading: true }));
    const UE = window.U3D && U3D.ready; const rockTint = '#' + new T.Color(pt.g2).lerp(new T.Color('#d4d0c8'), 0.78).getHexString();
    if (UE) b.rocks.forEach((rk, i) => { const m = new T.Mesh(U3D.envGeo('rock' + (1 + (i + b.p.id) % 3)), U3D.envMat(rockTint)); m.scale.set(rk.r * 1.05, rk.r * 1.0, rk.r * 1.05); m.position.set(rk.x, hgt(rk.x, rk.y) + rk.r * 0.12, rk.y); m.rotation.y = i * 1.7; m.castShadow = true; m.receiveShadow = true; worldGroup.add(m); });
    else b.rocks.forEach((rk, i) => { const m = new T.Mesh(noiseGeo(new T.IcosahedronGeometry(rk.r, 1), 0.45, i + b.p.id), rockMat); m.scale.y = 0.75; m.position.set(rk.x, hgt(rk.x, rk.y) + rk.r * 0.25, rk.y); m.rotation.y = i; m.castShadow = true; m.receiveShadow = true; worldGroup.add(m); });
    // fortifications: sandbag lines and concrete walls
    if (b.covers && b.covers.length) {
      const sandM = mat('sandm', () => new T.MeshStandardMaterial({ color: 0x9c8a66, roughness: 0.97 })), wallM = mat('wallm', () => new T.MeshStandardMaterial({ color: 0x8e8c86, roughness: 0.85 }));
      const bagG = cached('bag', () => { const g = new T.CapsuleGeometry(3.2, 6.5, 3, 8); g.rotateZ(Math.PI / 2); g.scale(1, 0.7, 1); return g; });
      let nb = 0; b.covers.forEach(c => { if (c.k === 'sand') nb += Math.ceil(Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / 9.5) * 3; });
      const bags = new T.InstancedMesh(bagG, sandM, Math.max(1, nb)); let bi = 0; const wallParts = [];
      b.covers.forEach(c => { const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1), a = Math.atan2(c.y2 - c.y1, c.x2 - c.x1);
        if (c.k === 'sand') { const n = Math.ceil(len / 9.5); for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) { const t = (i + (row % 2) * 0.5 + 0.25) / n; if (t > 1) continue; const x = c.x1 + (c.x2 - c.x1) * t, z = c.y1 + (c.y2 - c.y1) * t; tmpM.compose(tmpV.set(x + rnd(-0.6, 0.6), hgt(x, z) + 2.2 + row * 4.2, z + rnd(-0.6, 0.6)), tmpQ.setFromEuler(new T.Euler(rnd(-0.08, 0.08), -a + rnd(-0.12, 0.12), rnd(-0.06, 0.06))), tmpS.set(1, 1, 1 + (row === 0 ? 0.25 : 0))); bags.setMatrixAt(bi++, tmpM); } }
        else { const g = new T.BoxGeometry(len, 22, 12, Math.max(1, Math.round(len / 20)), 1, 1); const mx = (c.x1 + c.x2) / 2, mz = (c.y1 + c.y2) / 2; g.rotateY(-a); g.translate(mx, hgt(mx, mz) + 10, mz); wallParts.push(g); const cap = new T.BoxGeometry(len + 2, 2.5, 14); cap.rotateY(-a); cap.translate(mx, hgt(mx, mz) + 22, mz); wallParts.push(cap); } });
      bags.count = bi; bags.castShadow = bags.receiveShadow = true; worldGroup.add(bags);
      if (wallParts.length) { const w = new T.Mesh(T.mergeGeometries(wallParts.map(g => g.index ? g.toNonIndexed() : g), false), wallM); w.castShadow = w.receiveShadow = true; worldGroup.add(w); }
    }
    // scatter decoration by planet type
    const deco = { terran: ['tree', 'grass'], jungle: ['tree', 'tree', 'grass'], desert: ['cactus', 'pebble'], ice: ['shard', 'pebble'], volcanic: ['lava', 'pebble'], ocean: ['grass', 'pebble'], barren: ['pebble', 'pebble'], toxic: ['shroom', 'grass'], gas: ['pipe', 'pebble'], crystal: ['shard', 'shard'] }[b.p.type];
    const dGeo = { tree: () => merge([part(CYL(1.5, 2.2, 14, 6), '#5a4026', [0, 7, 0]), part(new T.IcosahedronGeometry(9, 0), b.p.type === 'jungle' ? '#2e6a34' : '#4c8a46', [0, 19, 0])]), grass: () => merge([part(CONE(1.2, 6, 4), pt.g2, [0, 3, 0]), part(CONE(1, 5, 4), new T.Color(pt.g2).offsetHSL(0, 0.05, 0.08).getStyle(), [2, 2.5, 1])]), cactus: () => merge([part(CYL(2, 2.4, 16, 7), '#5f8a4a', [0, 8, 0]), part(CYL(1.3, 1.3, 7, 6), '#5f8a4a', [3, 10, 0], [0, 0, -0.9])]), pebble: () => part(new T.DodecahedronGeometry(3, 0), '#77706a', [0, 1, 0], [0, 0, 0], [1, 0.6, 1]), shard: () => part(CONE(2.6, 16, 5), b.p.type === 'ice' ? '#cfefff' : '#b9a6f0', [0, 7, 0], [0.2, 0, 0.15]), lava: () => part(new T.CircleGeometry(7, 7).rotateX(-Math.PI / 2), '#ff6a2a', [0, 0.4, 0]), shroom: () => merge([part(CYL(1, 1.4, 6, 6), '#d8e0a0', [0, 3, 0]), part(SPH(4.5, 8, 5), '#b8d24a', [0, 7, 0], [0, 0, 0], [1, 0.5, 1])]), pipe: () => merge([part(CYL(2, 2, 18, 6), '#6a6070', [0, 9, 0]), part(CYL(3, 3, 2, 6), '#8a7a90', [0, 18, 0])]) };
    deco.forEach((k, di) => { const n = k === 'tree' ? 90 : k === 'grass' && UE ? (window.__gfxLow ? 350 : 1400) : 420; const envK = UE && { tree: b.p.type === 'jungle' || r() < 0.5 ? 'tree' : 'pine', grass: 'grass', pebble: 'rock2' }[k]; const envS = { tree: 9, pine: 8, grass: 16, rock2: 3.2 }[envK];
      const g = envK ? U3D.envGeo(envK) : cached('deco' + k + b.p.type, dGeo[k]); const im = new T.InstancedMesh(g, envK ? U3D.envMat(envK === 'grass' ? '#' + new T.Color(pt.g2).lerp(new T.Color('#ffffff'), 0.35).multiplyScalar(1.25).getHexString() : envK === 'rock2' ? rockTint : b.p.type === 'jungle' ? '#b0d0a0' : null) : k === 'lava' ? mat('lavam', () => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })) : vcMat(), n); let c = 0;
      for (let i = 0; i < n; i++) { let x = r() * (GW) - 800, z = r() * GH - 800; if (k === 'tree' && x > 150 && x < b.W - 150 && z > 150 && z < b.H - 150 && r() < 0.85) { x = r() < 0.5 ? rnd(-700, 60) : rnd(b.W - 60, b.W + 700); } if (Math.hypot(x - 260, z - b.H / 2) < 170) continue; if (b.base && k !== "grass" && Math.hypot(x - b.base.x, z - b.base.y) < b.base.R1 + 40) continue; tmpM.compose(tmpV.set(x, hgt(x, z), z), tmpQ.setFromAxisAngle(UP, r() * 6), tmpS.setScalar((0.7 + r() * 0.8) * (envS || 1))); im.setMatrixAt(c++, tmpM); }
      im.count = c; im.castShadow = k === 'tree' || k === 'shard' || k === 'cactus'; im.receiveShadow = true; worldGroup.add(im); });
    // landing zone ring and flares
    const lz = new T.Mesh(new T.RingGeometry(140, 146, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x3faa5c, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false })); lz.renderOrder = 1; lz.position.set(260, hgt(260, b.H / 2) + 2, b.H / 2); worldGroup.add(lz);
    // command post
    if (b.post && !b.base && UE) { const c = facColor(b.p.owner); const m = new T.Mesh(U3D.envGeo('post', '#d9ab3f', c), U3D.envMat()); m.scale.setScalar(10); m.position.set(b.post.x, hgt(b.post.x, b.post.y), b.post.y); m.castShadow = m.receiveShadow = true; worldGroup.add(m); }
    else if (b.post && !b.base) { const c = facColor(b.p.owner); const m = new T.Mesh(cached('post' + c, () => merge([part(BOX(70, 22, 60), '#5c626e', [0, 11, 0]), part(BOX(50, 14, 44), '#6d7482', [0, 29, 0]), part(BOX(72, 3, 62), c, [0, 22.5, 0]), part(CYL(1, 1, 60, 5), '#99a', [20, 50, 15]), part(BOX(0.6, 10, 18), c, [20, 74, 24]), part(CYL(8, 8, 3, 12), '#99a', [-15, 37.5, -10])])), vcMat()); m.position.set(b.post.x, hgt(b.post.x, b.post.y), b.post.y); m.castShadow = m.receiveShadow = true; worldGroup.add(m); }
    if (b.village) { const v = b.village; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + 0.4, x = v.x + Math.cos(a) * 110, z = v.y + Math.sin(a) * 85; const tech = v.kind === 'caretakers'; if (UE) { const m = new T.Mesh(U3D.envGeo(tech ? 'pod' : 'hut'), U3D.envMat()); m.scale.setScalar(tech ? 12 : 13); m.rotation.y = -a + Math.PI; m.position.set(x, hgt(x, z), z); m.castShadow = m.receiveShadow = true; worldGroup.add(m); continue; } const m = new T.Mesh(cached('hut' + tech, () => tech ? merge([part(new T.OctahedronGeometry(14, 0), '#7d8fb8', [0, 14, 0], [0, 0, 0], [1, 1.4, 1]), part(BOX(4, 4, 4), '#bfe0ff', [0, 34, 0])]) : merge([part(CYL(13, 14, 14, 9), '#8a6a42', [0, 7, 0]), part(CONE(18, 16, 9), '#5a4026', [0, 22, 0])])), vcMat()); m.position.set(x, hgt(x, z), z); m.castShadow = m.receiveShadow = true; worldGroup.add(m); } const fire = new T.Mesh(new T.SphereGeometry(5, 8, 6), glow('#ff9a3a', 3)); fire.position.set(v.x, hgt(v.x, v.y) + 3, v.y); worldGroup.add(fire); if (UE) { const fp = new T.Mesh(U3D.envGeo('fire'), U3D.envMat()); fp.scale.setScalar(14); fp.position.set(v.x, hgt(v.x, v.y), v.y); worldGroup.add(fp); fire.scale.set(0.8, 1.3, 0.8); } }
  }

  let _detail = null;
  function detailTex() {
    if (_detail) return _detail; const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); const img = x.createImageData(N, N);
    const rr = seeded(99); const base = new Float32Array(N * N); for (let i = 0; i < N * N; i++) base[i] = rr();
    const smp = (u, v, s) => { const fx = u / s, fy = v / s, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; const g = (a, b) => base[((b % (N / s * s)) * 0 + ((b * s) % N)) * N + ((a * s) % N)]; const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1); const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = smp(i, j, 32) * 0.45 + smp(i, j, 8) * 0.3 + smp(i, j, 2) * 0.17 + base[j * N + i] * 0.08; v = 0.7 + v * 0.5; const k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.min(255, v * 235); img.data[k + 3] = 255; }
    x.putImageData(img, 0, 0); _detail = new T.CanvasTexture(cv); _detail.wrapS = _detail.wrapT = T.RepeatWrapping; _detail.colorSpace = T.NoColorSpace; _detail.anisotropy = 4; return _detail;
  }
  // ---------- public
  function init() {
    canvas = document.getElementById('b3d');
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.AgXToneMapping; renderer.toneMappingExposure = 1.25; renderer.outputColorSpace = T.SRGBColorSpace;
    camera = new T.OrthographicCamera(-1, 1, 1, -1, -6000, 12000);
    try { const pm = new T.PMREMGenerator(renderer); envTex = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose(); } catch (err) { envTex = null; }
    resize();
  }
  function resize() { if (!renderer) return; W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; renderer.setSize(W, H, false); if (composer) { composer.setSize(W, H); } updateCam(); }
  function clear() {
    if (!scene) return; scene.traverse(o => { if (o.geometry && !geoUsedInCache(o.geometry)) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); });
    ents.clear(); corpses = []; clouds.clear(); hazards = [];
  }
  function geoUsedInCache(g) { for (const v of geoCache.values()) if (v === g) return true; return false; }
  function build(b) {
    if (!renderer) init(); clear(); B0 = b; isSpace = b.kind === 'space'; amp = 0;
    const LOW = window.UI && UI.settings && UI.settings.gfx === 'low'; renderer.shadowMap.enabled = !LOW; renderer.setPixelRatio(LOW ? 1 : Math.min(2, devicePixelRatio)); window.__gfxLow = LOW; resize();
    scene = new T.Scene(); if (envTex && window.U3D) U3D.setEnv(envTex); if (envTex) { [smoothMat(), shipMat(), glassMat()].forEach(m => { if (m.envMap !== envTex) { m.envMap = envTex; m.needsUpdate = true; } }); smoothMat().envMapIntensity = isSpace ? 0.5 : 0.35; shipMat().envMapIntensity = isSpace ? 0.45 : 0.35; } worldGroup = new T.Group(); scene.add(worldGroup);
    if (isSpace) buildSpace(b); else buildGround(b);
    const sg = new T.BoxGeometry(1, 1, 1); shotMesh = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ toneMapped: false }), MAXSHOT); shotMesh.instanceMatrix.setUsage(T.DynamicDrawUsage); shotMesh.setColorAt(0, new T.Color()); shotMesh.frustumCulled = false; scene.add(shotMesh);
    fxMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), MAXFX); fxMesh.setColorAt(0, new T.Color()); fxMesh.frustumCulled = false; scene.add(fxMesh);
    ringMesh = new T.InstancedMesh(new T.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), MAXRING); ringMesh.setColorAt(0, new T.Color()); ringMesh.frustumCulled = false; scene.add(ringMesh);
    composer = new T.EffectComposer(renderer); composer.addPass(new T.RenderPass(scene, camera));
    if (!window.__gfxLow && !isSpace && T.GTAOPass) { try { const ao = new T.GTAOPass(scene, camera, W, H); ao.updateGtaoMaterial({ radius: 14, distanceExponent: 1.2, thickness: 4, scale: 1.0 }); ao.blendIntensity = 0.85; composer.addPass(ao); } catch (err) { console.warn('gtao', err); } }
    bloom = new T.UnrealBloomPass(new T.Vector2(W, H), isSpace ? 0.7 : 0.25, 0.45, isSpace ? 0.85 : 0.97); if (!window.__gfxLow) composer.addPass(bloom); composer.addPass(new T.OutputPass());
    if (T.ShaderPass) { gradePass = new T.ShaderPass(GRADE); gradePass.uniforms.sat.value = isSpace ? 0.95 : 0.84; composer.addPass(gradePass); }
    composer.setSize(W, H);
    updateCam();
  }
  const pitch = () => (isSpace ? 52 : 38) * Math.PI / 180, yaw = 32 * Math.PI / 180;
  function updateCam() {
    if (!camera || !B0) return; const z = B0.cam.z; const viewH = (isSpace ? 820 : 600) / z; const a = W / H;
    camera.left = -viewH * a / 2; camera.right = viewH * a / 2; camera.top = viewH / 2; camera.bottom = -viewH / 2; camera.updateProjectionMatrix();
    const R = 3000, p = pitch(); const tx = B0.cam.x, tz = B0.cam.y, ty = hgt(tx, tz);
    camera.position.set(tx + Math.sin(yaw) * Math.cos(p) * R, ty + Math.sin(p) * R, tz + Math.cos(yaw) * Math.cos(p) * R); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld();
    if (sunLight && !isSpace) { sunLight.position.set(tx - 600, 1100, tz - 300); sunLight.target.position.set(tx, 0, tz); sunLight.target.updateMatrixWorld(); const sc = sunLight.shadow.camera; const s = Math.max(700, viewH * Math.max(1, a) * 0.75); sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.updateProjectionMatrix(); }
  }
  function pick(sx, sy) { ray.setFromCamera(new T.Vector2(sx / W * 2 - 1, -(sy / H) * 2 + 1), camera); const out = new T.Vector3(); plane.constant = isSpace ? -20 : -amp * 0.2; if (!ray.ray.intersectPlane(plane, out)) return { x: B0.cam.x, y: B0.cam.y }; return { x: out.x, y: out.z }; }
  function project(x, y, h = 0) { tmpV.set(x, hgt(x, y) + h, y).project(camera); return { sx: (tmpV.x + 1) / 2 * W, sy: (1 - tmpV.y) / 2 * H }; }
  function entH(e) { if (e.ship) return 38; if (e.kind === 'platform') return 30; if (e.behemoth) return 60; if (e.isStatic) return 14; if (e.fly) return 34; return 11 * e.r / 6.5; }
  // ---------- unit portraits: render a model once into a float target, tone-map in JS, cache as a data URL
  const portraits = new Map(); let pScene = null, pCam = null, pRT = null;
  function portrait(e) {
    if (!renderer || !window.U3D || !U3D.ready) return null;
    const key = e.ship ? 's' + e.team + e.ship.shape + (e.team === 'P' ? '' : e.col) : 't' + e.team + e.kind + (e.vet >= 1 ? 'v' : '') + (e.team === 'P' ? '' : e.col);
    if (portraits.has(key)) return portraits.get(key);
    const N = 256, O = 128; let url = null;
    try {
      if (!pScene) { pScene = new T.Scene(); pScene.add(new T.HemisphereLight(0xbcd0ff, 0x2a2620, 1.1)); const k = new T.DirectionalLight(0xfff2e0, 2.6); k.position.set(3, 4, 2.5); pScene.add(k); const r = new T.DirectionalLight(0x8fd8ff, 2.2); r.position.set(-3, 2.5, -3); pScene.add(r); pCam = new T.PerspectiveCamera(26, 1, 0.05, 200); pRT = new T.WebGLRenderTarget(N, N, { type: T.FloatType, depthBuffer: true }); }
      const U = e.ship ? U3D.ship(e.ship.shape, e.team, e.col, 1) : U3D.trooper(e.kind, e.team === 'P' ? 'P' : 'E', e.vet, e.col, 1.78); if (!U) return null;
      pScene.add(U.obj); U.obj.updateMatrixWorld(true);
      if (e.ship) { const bb = new T.Box3().setFromObject(U.obj), c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()).length(); pCam.fov = 30; pCam.position.set(c.x + sz * 0.95, c.y + sz * 0.75, c.z + sz * 1.25); pCam.lookAt(c); }
      else { const bb = new T.Box3().setFromObject(U.obj, true), h = bb.max.y - bb.min.y, c = bb.getCenter(new T.Vector3()), ty = bb.max.y - 0.24 * h; pCam.fov = 24; pCam.position.set(0.92 * h, ty + 0.06 * h, 0.5 * h); pCam.lookAt(0, ty, 0); }
      pCam.updateProjectionMatrix();
      const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new T.Color()), prevA = renderer.getClearAlpha(), prevS = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false; renderer.setRenderTarget(pRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pScene, pCam);
      const buf = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(pRT, 0, 0, N, N, buf);
      renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); renderer.shadowMap.enabled = prevS; pScene.remove(U.obj);
      const cv = document.createElement('canvas'); cv.width = cv.height = O; const cx = cv.getContext('2d'), img = cx.createImageData(O, O), d = img.data;
      const aces = x => { x *= 1.15; return Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))); }, srgb = x => x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
      for (let y = 0; y < O; y++) for (let x = 0; x < O; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = ((N - 1 - (y * 2 + j)) * N + x * 2 + i) * 4; r += buf[q]; g += buf[q + 1]; b += buf[q + 2]; a += Math.min(1, buf[q + 3]); }
        const o = (y * O + x) * 4; if (a > 0) { r /= a; g /= a; b /= a; } d[o] = srgb(aces(r)) * 255; d[o + 1] = srgb(aces(g)) * 255; d[o + 2] = srgb(aces(b)) * 255; d[o + 3] = a / 4 * 255; }
      cx.putImageData(img, 0, 0); url = cv.toDataURL();
    } catch (err) { console.warn('portrait', err); url = null; }
    portraits.set(key, url); return url;
  }
  function screenOf(e) { return project(e.x, e.y, entH(e)); }
  function panPx(dx, dy) { const a = pick(W / 2, H / 2), b = pick(W / 2 + dx, H / 2 + dy); B0.cam.x += b.x - a.x; B0.cam.y += b.y - a.y; }
  function zoomAt(dy, sx, sy) { const a = pick(sx, sy); B0.cam.z = clamp(B0.cam.z * (dy > 0 ? 0.9 : 1.1), 0.4, 2.6); updateCam(); const b = pick(sx, sy); B0.cam.x += a.x - b.x; B0.cam.y += a.y - b.y; updateCam(); }
  function corners() { return [pick(0, 0), pick(W, 0), pick(W, H), pick(0, H)]; }

  // ---------- per frame
  function frame(b, dt) {
    if (!scene || b !== B0) return; updateCam(); const t = performance.now() / 1000;
    const live = new Set();
    for (const e of b.ents) {
      if (!e.alive) continue; live.add(e); let g = ents.get(e); if (!g) { g = makeEnt(e); ents.set(e, g); g.userData.px = e.x; g.userData.py = e.y; }
      const u = g.userData; const vx = e.x - u.px, vy = e.y - u.py; const spd = Math.hypot(vx, vy) / Math.max(dt, 0.001); u.px = e.x; u.py = e.y;
      let y = hgt(e.x, e.y);
      if (u.hover) y += u.hover + Math.sin(t * 1.3 + e.id) * 3; if (u.float) y += Math.sin(t * 2 + e.id) * 2; if (u.flyH) y += u.flyH + Math.sin(t * 2 + e.id) * 4;
      g.position.set(e.x, y, e.y);
      if (e.isStatic) { if (u.turret && e.target && e.target.alive) { const a = Math.atan2(e.target.y - e.y, e.target.x - e.x); u.turret.rotation.y = -a; } if (u.spin) g.rotation.y += dt * 0.25; }
      else if (e.ship) { const yawT = -e.ang; let d = yawT - g.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.rotation.y += d; u.bank = (u.bank || 0) * 0.9 + clamp(-d * 6, -0.6, 0.6) * 0.1; g.rotation.x = u.bank; }
      else { const ang = e.target && e.target.alive && !e.moving ? Math.atan2(e.target.y - e.y, e.target.x - e.x) : e.ang || 0; let d = -ang - g.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.rotation.y += d * Math.min(1, dt * 12);
        if (u.rig) { u.rig.update(dt, e.moving, 1.0); }
        if (u.legs) { const sw = e.moving ? Math.sin(t * 11 + e.id) * 0.6 : 0; u.legs[0].rotation.z = sw; u.legs[1].rotation.z = -sw; u.body.position.y = e.moving ? Math.abs(Math.sin(t * 11 + e.id)) * 0.8 : 0; }
        if (u.waddle && e.moving) { u.body.rotation.x = Math.sin(t * 10 + e.id) * 0.08; u.body.position.y = Math.abs(Math.sin(t * 10 + e.id)) * 1.2; }
        if (u.flyH) u.body.scale.z = 1 + Math.sin(t * 6 + e.id) * 0.25; }
      // hit flash via emissive tint on body
      const ring = u.ring; const sel = b.sel.has(e); let rc = null;
      if (sel) rc = 0x5fe07f; else if ((e.team === 'N' || e.team === 'F') && !isSpace) rc = e.disp === 'hostile' || e.grudge.has('P') ? 0xff5a4a : e.disp === 'friendly' ? 0x6fc8ff : 0xf0d060;
      if (rc !== null) { ring.visible = true; ring.material.color.setHex(rc); ring.material.opacity = sel ? 0.95 : 0.55; ring.position.y = (u.hover ? -u.hover + 2 : 0.6) - (u.flyH ? u.flyH : 0); } else ring.visible = false;
      if (e.hitT > 0 && u.body && !u.wasHit) { u.flash = 0.08; } u.wasHit = e.hitT > 0; if (u.flash > 0) { u.flash -= dt; u.body.material = u.flash > 0 ? mat('flash', () => new T.MeshStandardMaterial({ vertexColors: true, emissive: 0x4a3a30, roughness: 0.45 })) : (u.baseMat || vcMat()); }
    }
    // deaths
    for (const [e, g] of ents) if (!live.has(e)) { ents.delete(e); if (e.ship || e.kind === 'platform' || e.isStatic) { worldGroup.remove(g); debris(e, g); } else { g.userData.ring.visible = false; corpses.push({ g, t: 0 }); } }
    corpses.forEach(c => { c.t += dt; const g = c.g; if (c.t < 0.4) g.rotation.z = -c.t / 0.4 * 1.45; else if (c.t > 6) g.position.y -= dt * 6; }); corpses = corpses.filter(c => { if (c.t > 8) { worldGroup.remove(c.g); return false; } return true; });
    hazards.forEach(({ h, m }) => { m.position.set(h.x, 20 + Math.sin(h.a) * 6, h.y); m.rotation.set(h.a, h.a * 0.7, 0); });
    if (b._planet) b._planet.rotation.y += dt * 0.004;
    // smoke clouds
    const seen = new Set(); b.clouds.forEach(c => { seen.add(c); let m = clouds.get(c); if (!m) { m = new T.Group(); for (let i = 0; i < 9; i++) { const s = new T.Mesh(cached('puff', () => new T.IcosahedronGeometry(1, 1)), mat('smokem', () => new T.MeshStandardMaterial({ color: 0xc8ccc4, transparent: true, opacity: 0.55, depthWrite: false, roughness: 1, flatShading: true }))); s.position.set(rnd(-0.5, 0.5) * c.r, rnd(10, 40), rnd(-0.5, 0.5) * c.r); s.scale.setScalar(c.r * rnd(0.35, 0.55)); m.add(s); } worldGroup.add(m); clouds.set(c, m); } m.position.set(c.x, hgt(c.x, c.y), c.y); m.children.forEach((s, i) => { s.position.y += dt * 2; s.rotation.y += dt * 0.2; }); m.scale.setScalar(Math.min(1, c.t / 2) * 0.4 + 0.6); m.children.forEach(s => s.material.opacity = 0.5 * Math.min(1, c.t / 2)); });
    for (const [c, m] of clouds) if (!seen.has(c)) { worldGroup.remove(m); clouds.delete(c); }
    // shots
    let n = 0; for (const s of b.shots) { if (n >= MAXSHOT) break; const sh = isSpace ? 40 : (s.src && s.src.team === 'F' ? 10 : 10);
      if (s.grenade) { tmpM.compose(tmpV.set(s.x, hgt(s.x, s.y) + (s.charge ? 2 : 8 + Math.sin(Math.min(1, s.life) * Math.PI) * 30), s.y), tmpQ.identity(), tmpS.setScalar(s.charge ? 3.5 : 2.4)); shotMesh.setMatrixAt(n, tmpM); shotMesh.setColorAt(n, tmpC.set(s.charge ? (Math.sin(t * 20) > 0 ? '#ff2020' : '#300') : '#222')); n++; continue; }
      const sp = Math.hypot(s.vx, s.vy) || 1; const len = isSpace ? (s.rocket ? 10 : 26 + s.w * 4) : (s.rocket ? 6 : 14); tmpV.set(s.vx / sp, 0, s.vy / sp); tmpQ.setFromUnitVectors(XAX, tmpV);
      const h = (s.src && s.src.ship ? 38 : s.src && s.src.kind === 'platform' ? 34 : s.src && s.src.isStatic ? 16 : 10) ; tmpM.compose(tmpS.set(s.x, hgt(s.x, s.y) + h, s.y), tmpQ, new T.Vector3(len, s.w * (isSpace ? 1.6 : 0.9), s.w * (isSpace ? 1.6 : 0.9))); shotMesh.setMatrixAt(n, tmpM); tmpC.set(s.col).multiplyScalar(s.rocket ? 2.2 : 3.2); shotMesh.setColorAt(n, tmpC); n++; }
    shotMesh.count = n; shotMesh.instanceMatrix.needsUpdate = true; if (shotMesh.instanceColor) shotMesh.instanceColor.needsUpdate = true;
    // fx
    let f = 0, rn = 0; const addFx = (x, y, h, sc, col, k) => { if (f >= MAXFX) return; tmpM.compose(tmpV.set(x, h, y), tmpQ.identity(), tmpS.setScalar(sc)); fxMesh.setMatrixAt(f, tmpM); fxMesh.setColorAt(f, tmpC.set(col).multiplyScalar(k)); f++; };
    const addRing = (x, y, h, r, col, k) => { if (rn >= MAXRING) return; tmpM.compose(tmpV.set(x, h, y), tmpQ.identity(), tmpS.set(r, 1, r)); ringMesh.setMatrixAt(rn, tmpM); ringMesh.setColorAt(rn, tmpC.set(col).multiplyScalar(k)); rn++; };
    for (const x of b.fx) {
      const gh = hgt(x.x, x.y);
      if (x.k === 'spark') addFx(x.x, x.y, gh + (isSpace ? 38 : 10), 2.5, x.col, 3 * x.t / 0.2);
      else if (x.k === 'ring') { const life = Math.max(0, x.t / 0.45); addRing(x.x, x.y, gh + (isSpace ? 30 : 2), x.r * (1.3 - x.t), x.col, 2.5 * life); if (x.col === '#ffcf6a') { addFx(x.x, x.y, gh + (isSpace ? 36 : 10), x.r * (0.5 + (0.45 - x.t) * 1.2), '#ffb060', 3 * life); addFx(x.x, x.y, gh + (isSpace ? 36 : 12), x.r * 0.35 * (0.6 + (0.45 - x.t)), '#fff4d0', 4 * life); } }
      else if (x.k === 'p') addFx(x.x, x.y, gh + (isSpace ? 36 : 6 + (0.9 - x.t) * 30), 2.2, x.col, 2.5 * Math.min(1, x.t * 2));
      else if (x.k === 'heal') { addFx(x.x, x.y, gh + 22 + (0.6 - x.t) * 20, 2.2, '#5fe07f', 3 * x.t / 0.6); }
      else if (x.k === 'bolt') { for (let i = 0; i < 12; i++) addFx(x.x + rnd(-8, 8), x.y + rnd(-8, 8), 38 + i * 30, 4, '#bfe8ff', 4 * x.t / 0.35); }
    }
    for (const [e, g] of ents) if (e.ship && e.buff > 0) addRing(e.x, e.y, g.position.y, e.ship.size * 1.6, '#80d0ff', 1.5);
    if (b.quake) { const q = b.quake; addRing(q.x, q.y, hgt(q.x, q.y) + 3, q.r, '#ff9a40', 1.5 + Math.sin(t * 20)); }
    for (const e of b.sel) if (e.alive && e.order && e.order.type === 'move') addRing(e.order.x, e.order.y, hgt(e.order.x, e.order.y) + 2 + (isSpace ? 30 : 0), 5, '#5fe07f', 1.2);
    fxMesh.count = f; fxMesh.instanceMatrix.needsUpdate = true; if (fxMesh.instanceColor) fxMesh.instanceColor.needsUpdate = true;
    ringMesh.count = rn; ringMesh.instanceMatrix.needsUpdate = true; if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    if (gradePass) gradePass.uniforms.time.value = (performance.now() % 10000) * 0.001; if (!window.__noRender) composer.render();
  }
  function debris(e, g) { /* the 2D sim already spawns particles; add a lingering wreck for big hulls */ if (e.ship && e.ship.size >= 16) { const keep = []; g.traverse(o => { keep.push([o, o.userData]); o.userData = {}; }); let w; try { w = g.clone(); } finally { keep.forEach(([o, u]) => { o.userData = u; }); } w.traverse(o => { if (o.isMesh) o.material = mat('wreck', () => new T.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 1, flatShading: true })); }); w.userData = { ring: { visible: false } }; worldGroup.add(w); corpses.push({ g: w, t: 0.4 }); } }
  return { init, build, frame, resize, pick, project, screenOf, portrait, panPx, zoomAt, corners, updateCam, hgt, get ready() { return !!scene; } };
})();
