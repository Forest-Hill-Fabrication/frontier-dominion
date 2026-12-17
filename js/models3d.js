'use strict';
// ===== DnA Industries 3D models (procedural, smooth shaded) =====
// Troopers follow the vault armor art: black bodysuit, bucket helmet with a visor slit, V-collar chest plate
// with a gold diamond, rounded pauldrons, forearm guards, knee-high armor boots, bullpup plasma rifle.
// Ships follow the insect codenames in Company navy and gold.
const M3D = (() => {
  const T = window.THREE; const cache = new Map();
  const tm = new T.Matrix4(), tq = new T.Quaternion(), tv = new T.Vector3(), ts = new T.Vector3();
  const C = k => { let g = cache.get(k[0]); if (!g) { g = k[1](); cache.set(k[0], g); } return g; };
  function prep(g) { let n = g.index ? g.toNonIndexed() : g; ['uv', 'uv1', 'uv2'].forEach(a => { if (n.attributes[a]) n.deleteAttribute(a); }); if (!n.attributes.normal) n.computeVertexNormals(); return n; }
  function P(g, col, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    g = prep(g); tm.compose(tv.set(...p), tq.setFromEuler(new T.Euler(r[0], r[1], r[2], 'XYZ')), ts.set(...s)); g.applyMatrix4(tm);
    const c = new T.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  const M = parts => T.mergeGeometries(parts.filter(Boolean), false);
  const SPH = (r, w = 16, h = 12, ...rest) => new T.SphereGeometry(r, w, h, ...rest), CYL = (a, b, h, s = 16, open = false, t0, tl) => new T.CylinderGeometry(a, b, h, s, 1, open, t0, tl), CAPS = (r, l, s = 12) => new T.CapsuleGeometry(r, l, 4, s);
  function between(a, b, r, col, cap = true) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length(); const g = prep(cap ? CAPS(r, Math.max(0.01, len - r * 0.4), 10) : CYL(r, r, len, 10)); tq.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); tm.compose(tv.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), tq, ts.set(1, 1, 1)); g.applyMatrix4(tm); return P(g, col); }
  // shape in the (x, z) plane, extruded upward by `th`, centered on y
  function flat(pts, th, col, bevel = 0.3, y = 0) { const s = new T.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z)); const g = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: bevel > 0, bevelThickness: th * bevel, bevelSize: th * bevel, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -th / 2); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return P(g, col); }
  const mirror = pts => pts.map(([x, z]) => [x, -z]);
  // lathe along +x: pts = [[radius, x], ...] from nose to tail
  function latheX(pts, col, sy = 1, sz = 1, segs = 18) { const g = new T.LatheGeometry(pts.map(([r, x]) => new T.Vector2(Math.max(0.0001, r), x)), segs); g.rotateZ(-Math.PI / 2); return P(g, col, [0, 0, 0], [0, 0, 0], [1, sy, sz]); }
  // plate in the (z, y) plane facing +x
  function plate(pts, th, col, x, y0) { const s = new T.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); const g = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * 0.45, bevelSize: th * 0.45, bevelSegments: 3 }); g.translate(0, 0, -th / 2); g.rotateY(Math.PI / 2); g.translate(x, y0, 0); return P(g, col); }

  const GOLD = '#d4a33a', NAVY = '#1c2438', BLACK = '#0c0e13', SUIT = '#17191f', VISOR = '#05070b', BLUE = '#57b8ff';

  // ---------- Company trooper body (no legs). Faces +x, feet at y=0, ~18 units tall.
  function dnaRifle(kind) {
    const R = [];
    if (kind === 'heavy') { R.push(P(new T.BoxGeometry(7.2, 1.5, 0.95), NAVY, [3.4, 11.6, 0.4])); for (let i = 0; i < 3; i++) R.push(P(CYL(0.22, 0.22, 2.4, 8), '#2a3042', [8.1, 11.6 + (i - 1) * 0.42, 0.4], [0, 0, Math.PI / 2])); R.push(P(CYL(0.9, 0.9, 0.9, 16), '#2a3042', [2.6, 10.6, 0.4], [Math.PI / 2, 0, 0])); R.push(P(new T.BoxGeometry(2.2, 0.38, 1.0), BLUE, [4.4, 12.0, 0.4])); R.push(P(new T.BoxGeometry(6.8, 0.12, 0.98), GOLD, [3.4, 12.38, 0.4])); }
    else {
      const L = kind === 'spotter' ? 1.5 : 1;
      R.push(P(new T.BoxGeometry(5.4 * L, 1.0, 0.58), NAVY, [2.8 * L, 11.75, 0.4])); R.push(P(new T.BoxGeometry(1.3, 1.5, 0.6), NAVY, [0.6, 11.4, 0.4]));
      R.push(P(CYL(0.42, 0.42, 1.5, 12), '#232a3c', [5.8 * L, 11.75, 0.4], [0, 0, Math.PI / 2])); R.push(P(CYL(0.24, 0.24, 0.9, 10), BLACK, [6.8 * L, 11.75, 0.4], [0, 0, Math.PI / 2]));
      R.push(P(new T.BoxGeometry(0.5, 1.1, 0.45), BLACK, [2.4, 10.9, 0.4], [0, 0, -0.25]));
      R.push(P(new T.BoxGeometry(1.4, 0.32, 0.6), BLUE, [3.4 * L, 11.85, 0.4])); R.push(P(new T.BoxGeometry(5.2 * L, 0.1, 0.6), GOLD, [2.8 * L, 12.17, 0.4]));
      R.push(P(new T.OctahedronGeometry(0.32), GOLD, [1.0, 11.75, 0.72], [0, 0, 0], [0.9, 1.25, 0.25]));
      if (kind === 'spotter') R.push(P(CYL(0.36, 0.36, 2.6, 12), BLACK, [4.6, 12.75, 0.4], [0, 0, Math.PI / 2])); else R.push(P(new T.BoxGeometry(1.1, 0.5, 0.42), BLACK, [3.3, 12.5, 0.4]));
    }
    return R;
  }
  function dnaHelmet(armor, y = 16.3) {
    const H = [];
    const prof = [[0.001, -1.35], [0.98, -1.35], [1.17, -1.0], [1.3, -0.35], [1.34, 0.3], [1.31, 0.78], [1.15, 1.18], [0.85, 1.47], [0.45, 1.62], [0.001, 1.66]];
    const g = new T.LatheGeometry(prof.map(([r, yy]) => new T.Vector2(r, yy)), 24); H.push(P(g, armor, [0, y, 0]));
    H.push(P(CYL(1.36, 1.36, 0.32, 20, true, Math.PI / 2 - 0.85, 1.7), VISOR, [0, y + 0.25, 0]));
    H.push(P(CYL(1.35, 1.35, 0.08, 20, true, Math.PI / 2 - 0.86, 1.72), '#3a4050', [0, y + 0.07, 0]));
    H.push(P(new T.BoxGeometry(0.55, 0.75, 1.45), armor, [1.12, y - 0.95, 0]));
    H.push(P(new T.BoxGeometry(0.1, 0.5, 0.9), BLACK, [1.4, y - 0.95, 0]));
    return H;
  }
  function dnaTrooper(kind, armor) {
    return C(['dt' + kind + armor, () => {
      const B = [];
      // bodysuit torso, pelvis, neck
      B.push(P(CAPS(1.5, 3.0, 14), SUIT, [0, 11.8, 0], [0, 0, 0], [0.78, 1, 1.32]));
      B.push(P(SPH(1.5, 16, 10), SUIT, [0, 9.4, 0], [0, 0, 0], [0.85, 0.7, 1.25]));
      B.push(P(CYL(0.55, 0.62, 1.1, 12), SUIT, [0, 15.1, 0]));
      // chest plate with V collar, back plate, abdomen plate
      B.push(plate([[-1.85, 0], [1.85, 0], [2.05, 2.1], [0.95, 3.25], [0, 2.55], [-0.95, 3.25], [-2.05, 2.1]], 0.45, armor, 1.0, 11.0));
      B.push(plate([[-1.8, 0], [1.8, 0], [1.9, 2.4], [-1.9, 2.4]], 0.4, armor, -1.15, 11.3));
      B.push(P(CYL(0.95, 1.7, 0.85, 18), armor, [0.15, 14.55, 0], [0, 0, -0.12]));
      B.push(plate([[-1.05, 0], [1.05, 0], [1.15, 1.6], [-1.15, 1.6]], 0.35, armor, 1.0, 9.35));
      B.push(P(new T.OctahedronGeometry(0.34), GOLD, [1.55, 13.25, 0.85], [0, 0, 0], [0.25, 1.3, 0.85]));
      B.push(P(CYL(1.42, 1.42, 0.42, 20), BLACK, [0, 9.05, 0], [0, 0, 0], [0.82, 1, 1.22])); B.push(P(new T.BoxGeometry(0.2, 0.36, 0.5), GOLD, [1.2, 9.05, 0]));
      // pauldrons
      [-1, 1].forEach(sd => { B.push(P(SPH(1.35, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), armor, [0, 13.95, 2.22 * sd], [-0.32 * sd, 0, 0], [1.05, 0.9, 1.0])); });
      B.push(P(new T.BoxGeometry(0.5, 0.9, 0.12), GOLD, [0.1, 14.3, 2.95], [-0.3, 0, 0]));
      // arms holding the rifle
      const arm = (sh, el, ha) => { B.push(between(sh, el, 0.55, SUIT)); B.push(between(el, ha, 0.5, SUIT)); const gs = [el[0] + (ha[0] - el[0]) * 0.18, el[1] + (ha[1] - el[1]) * 0.18, el[2] + (ha[2] - el[2]) * 0.18], ge = [el[0] + (ha[0] - el[0]) * 0.78, el[1] + (ha[1] - el[1]) * 0.78, el[2] + (ha[2] - el[2]) * 0.78]; B.push(between(gs, ge, 0.64, armor)); B.push(P(SPH(0.58, 10, 8), BLACK, ha)); };
      arm([0, 13.6, 2.3], [0.15, 11.5, 2.45], [2.3, 11.3, 0.95]); arm([0, 13.6, -2.3], [0.9, 11.8, -2.3], [kind === 'heavy' ? 4.6 : 3.9, 11.6, -0.1]);
      B.push(...dnaHelmet(armor));
      B.push(...dnaRifle(kind));
      if (kind === 'medic') { B.push(P(new T.BoxGeometry(0.12, 0.9, 0.3), '#d93a33', [1.28, 17.4, 0], [0, 0, 0.5])); B.push(P(new T.BoxGeometry(0.12, 0.3, 0.9), '#d93a33', [1.28, 17.4, 0], [0, 0, 0.5])); B.push(P(CYL(0.62, 0.62, 0.5, 12), '#f2f2f2', [0.05, 12.6, -2.35])); B.push(P(new T.BoxGeometry(0.1, 0.4, 0.14), '#d93a33', [0.05, 12.6, -2.98])); B.push(P(new T.BoxGeometry(1.6, 2.2, 2.6), '#4a5a3a', [-1.9, 11.8, 0])); }
      if (kind === 'engineer') { B.push(P(new T.BoxGeometry(1.7, 2.8, 2.8), '#2a3042', [-2.0, 12.0, 0])); B.push(P(CYL(0.08, 0.08, 4.5, 6), '#9aa3b5', [-2.2, 15.5, -1.0])); B.push(P(SPH(0.2, 8, 6), '#ff5a3a', [-2.2, 17.8, -1.0])); B.push(P(new T.BoxGeometry(1.0, 0.7, 0.6), '#5a4a2a', [0.6, 9.0, -1.5])); }
      if (kind === 'heavy') { B.push(P(new T.BoxGeometry(1.8, 3.2, 3.0), '#2a3042', [-2.05, 11.8, 0])); B.push(P(new T.BoxGeometry(0.2, 2.4, 0.4), BLUE, [-2.95, 11.8, 0.8])); }
      if (kind === 'spotter') { B.push(P(new T.BoxGeometry(1.0, 3.4, 4.4), '#4f5a3c', [-1.7, 12.6, 0])); B.push(P(new T.BoxGeometry(0.9, 1.0, 0.9), '#2a3042', [-0.4, 15.0, -1.6])); }
      return M(B);
    }]);
  }
  // Nova Corps officer in the green branch uniform (Command Element lead)
  function officer() {
    return C(['officer', () => {
      const B = []; const GREEN = '#2f8a46', SKIN = '#c99b7a';
      B.push(P(CAPS(1.45, 3.2, 14), GREEN, [0, 11.6, 0], [0, 0, 0], [0.8, 1, 1.3])); B.push(P(SPH(1.5, 16, 10), GREEN, [0, 9.4, 0], [0, 0, 0], [0.85, 0.8, 1.25]));
      [-1, 1].forEach(sd => B.push(P(new T.BoxGeometry(0.5, 5.2, 0.35), BLACK, [0.9, 11.4, 0.95 * sd], [0.05 * sd, 0, 0])));
      B.push(P(CYL(1.45, 1.45, 0.5, 20), BLACK, [0, 9.4, 0], [0, 0, 0], [0.82, 1, 1.24])); B.push(P(new T.BoxGeometry(0.2, 0.5, 0.6), GOLD, [1.2, 9.4, 0]));
      B.push(P(CYL(0.62, 0.7, 0.9, 12), GREEN, [0, 14.9, 0])); B.push(P(new T.BoxGeometry(0.1, 0.25, 0.25), GOLD, [0.62, 14.95, 0.35]));
      B.push(P(new T.BoxGeometry(1.3, 0.3, 1.0), GREEN, [0, 14.2, 2.0])); B.push(P(new T.BoxGeometry(1.3, 0.3, 1.0), GREEN, [0, 14.2, -2.0]));
      B.push(between([0, 13.9, 2.1], [0.1, 11.6, 2.3], 0.58, GREEN)); B.push(between([0.1, 11.6, 2.3], [0.5, 9.6, 2.2], 0.52, GREEN)); B.push(P(SPH(0.55, 10, 8), BLACK, [0.55, 9.3, 2.2]));
      B.push(between([0, 13.9, -2.1], [0.6, 11.9, -2.3], 0.58, GREEN)); B.push(between([0.6, 11.9, -2.3], [2.6, 12.2, -1.0], 0.52, GREEN)); B.push(P(SPH(0.55, 10, 8), BLACK, [2.7, 12.2, -1.0]));
      B.push(P(new T.BoxGeometry(1.6, 0.6, 0.35), NAVY, [3.3, 12.3, -1.0])); B.push(P(new T.BoxGeometry(1.4, 0.08, 0.36), GOLD, [3.3, 12.62, -1.0]));
      B.push(P(SPH(1.08, 16, 12), SKIN, [0.05, 16.2, 0], [0, 0, 0], [1, 1.12, 0.92]));
      B.push(P(CYL(1.1, 1.05, 0.55, 20), BLACK, [0.05, 17.2, 0])); B.push(P(CYL(1.55, 1.2, 0.75, 20), GREEN, [0.0, 17.75, 0], [0, 0, 0.12], [1.1, 1, 1])); B.push(P(CYL(1.0, 1.0, 0.12, 20, false, -Math.PI / 2, Math.PI), BLACK, [0.55, 17.25, 0], [0, 0, -0.25], [1.1, 1, 1.05])); B.push(P(new T.OctahedronGeometry(0.25), GOLD, [1.35, 17.85, 0], [0, 0, 0], [0.3, 1.2, 0.9]));
      return M(B);
    }]);
  }
  function dnaLeg(armor, trousers = SUIT, boot) {
    boot = boot || armor;
    return C(['dl' + armor + trousers + boot, () => M([
      between([0, -0.2, 0], [0.15, -4.4, 0], 0.74, trousers), between([0.15, -4.4, 0], [0, -8.2, 0], 0.62, trousers),
      P(CYL(0.8, 0.74, 4.6, 16), boot, [0.05, -6.6, 0]), P(new T.BoxGeometry(0.5, 0.35, 1.3), boot, [0.55, -4.35, 0], [0, 0, 0.3]),
      P(CAPS(0.55, 1.4, 10), boot, [0.75, -8.55, 0], [0, 0, Math.PI / 2], [1, 1, 1.25]), P(new T.BoxGeometry(2.6, 0.3, 1.25), BLACK, [0.55, -8.98, 0])])]);
  }
  // Rival troopers: angular helmets with a glowing T visor, spiked pauldrons, faction-colored plate
  function rivalTrooper(kind, armor) {
    return C(['rt' + kind + armor, () => {
      const B = []; const S = '#2a2a31', red = '#ff5530';
      B.push(P(CAPS(1.6, 3.0, 8), S, [0, 11.8, 0], [0, 0, 0], [0.85, 1, 1.35])); B.push(P(SPH(1.5, 8, 6), S, [0, 9.4, 0], [0, 0, 0], [0.85, 0.7, 1.25]));
      B.push(P(new T.BoxGeometry(2.4, 3.6, 4.0), armor, [0.2, 12.2, 0], [0, 0, -0.08])); B.push(P(new T.BoxGeometry(0.8, 2.2, 2.6), armor, [1.3, 12.4, 0]));
      [-1, 1].forEach(sd => { B.push(P(new T.BoxGeometry(2.4, 1.3, 1.8), armor, [0, 14.1, 2.4 * sd], [0.35 * sd, 0, 0])); B.push(P(new T.ConeGeometry(0.4, 1.6, 5), '#c8c8c8', [0, 15.2, 2.8 * sd], [0.5 * sd, 0, 0])); B.push(between([0, 13.6, 2.4 * sd], [0.6, 11.6, 2.4 * sd], 0.6, S)); B.push(between([0.6, 11.6, 2.4 * sd], [sd > 0 ? 2.3 : 3.8, 11.4, 0.6 * sd], 0.52, armor)); });
      B.push(P(CYL(1.2, 1.3, 2.6, 6), armor, [0, 16.4, 0])); B.push(P(new T.BoxGeometry(2.6, 0.5, 0.5), armor, [-0.2, 17.9, 0])); B.push(P(new T.BoxGeometry(0.2, 0.3, 1.8), red, [1.15, 16.8, 0])); B.push(P(new T.BoxGeometry(0.2, 1.3, 0.3), red, [1.15, 16.1, 0]));
      const L = kind === 'spotter' ? 1.5 : kind === 'heavy' ? 1.3 : 1; B.push(P(new T.BoxGeometry(5.6 * L, 1.2 * (kind === 'heavy' ? 1.4 : 1), 0.7), '#2c2c30', [3 * L, 11.6, 0.4])); B.push(P(new T.BoxGeometry(5 * L, 0.14, 0.72), red, [3 * L, 12.1, 0.4]));
      return M(B);
    }]);
  }
  function rivalLeg(armor) { return C(['rl' + armor, () => M([between([0, -0.2, 0], [0.15, -4.4, 0], 0.8, '#2a2a31'), between([0.15, -4.4, 0], [0, -8.2, 0], 0.68, '#2a2a31'), P(new T.BoxGeometry(1.2, 3.6, 1.5), armor, [0.35, -6.2, 0]), P(new T.BoxGeometry(2.8, 0.9, 1.5), '#1a1a1e', [0.6, -8.6, 0])])]); }

  // ---------- DnA ships. r = ship radius. Returns { geo, glass, eng: [[x, z, radius]], lights: [[x,y,z]] }
  const H = '#1f2e4f', H2 = '#2c4370', DK = '#121826', MT = '#7d8798', GL = '#78c8ff';
  function rings(x, rad, n, gap, col = GOLD, sy = 1, sz = 1) { const out = []; for (let i = 0; i < n; i++) out.push(P(new T.TorusGeometry(rad, rad * 0.08, 6, 20), col, [x - i * gap, 0, 0], [0, Math.PI / 2, 0], [1, sy, sz])); return out; }
  function turret(x, y, z, s) { return [P(CYL(s, s * 1.15, s * 0.6, 14), MT, [x, y, z]), P(CYL(s * 0.12, s * 0.12, s * 1.6, 8), DK, [x + s * 0.9, y + s * 0.15, z + s * 0.25], [0, 0, Math.PI / 2]), P(CYL(s * 0.12, s * 0.12, s * 1.6, 8), DK, [x + s * 0.9, y + s * 0.15, z - s * 0.25], [0, 0, Math.PI / 2])]; }
  function diamond(x, y, z, s, rotY = 0) { return P(new T.OctahedronGeometry(s), GOLD, [x, y, z], [0, rotY, 0], [1.3, 0.15, 0.85]); }
  function dnaShip(shape, r) {
    return C(['ds' + shape + r, () => {
      const B = [], G = [], eng = [], lights = [];
      const k = v => v * r;
      if (shape === 'dart') { // Fire Fly: needle scout with glowing tail
        B.push(latheX([[0, k(1.2)], [k(0.04), k(1.05)], [k(0.11), k(0.6)], [k(0.15), k(0.05)], [k(0.14), k(-0.4)], [k(0.1), k(-0.6)]], H, 0.75));
        [1, -1].forEach(sd => { const w = [[k(0.15), k(0.1) * sd], [k(-0.3), k(0.6) * sd], [k(-0.46), k(0.6) * sd], [k(-0.36), k(0.1) * sd]]; B.push(flat(sd > 0 ? w : w, k(0.035), H2)); B.push(flat([[k(0.15), k(0.1) * sd], [k(-0.3), k(0.6) * sd], [k(-0.34), k(0.58) * sd], [k(0.1), k(0.1) * sd]], k(0.04), GOLD, 0.3, k(0.012))); lights.push([k(-0.4), 0, k(0.6) * sd]); });
        G.push(P(SPH(k(0.09), 16, 10), GL, [k(0.38), k(0.07), 0], [0, 0, 0], [2.4, 0.9, 1]));
        B.push(P(CYL(k(0.012), k(0.012), k(0.4), 6), MT, [k(1.35), 0, 0], [0, 0, Math.PI / 2])); B.push(...rings(k(-0.15), k(0.155), 2, k(0.12)));
        eng.push([k(-0.62), 0, k(0.085)]);
      } else if (shape === 'fighter') { // Wasp: delta wings, gold banding, wingtip cannons
        B.push(latheX([[0, k(1.1)], [k(0.07), k(0.92)], [k(0.16), k(0.5)], [k(0.2), k(0.05)], [k(0.19), k(-0.5)], [k(0.15), k(-0.82)]], H, 0.72));
        [1, -1].forEach(sd => { B.push(flat([[k(0.35), k(0.13) * sd], [k(-0.5), k(0.95) * sd], [k(-0.78), k(0.95) * sd], [k(-0.66), k(0.13) * sd]], k(0.05), H2)); B.push(flat([[k(0.35), k(0.13) * sd], [k(-0.5), k(0.95) * sd], [k(-0.56), k(0.93) * sd], [k(0.27), k(0.13) * sd]], k(0.055), GOLD, 0.3, k(0.01)));
          B.push(P(CYL(k(0.035), k(0.035), k(0.75), 10), DK, [k(-0.32), 0, k(0.97) * sd], [0, 0, Math.PI / 2])); B.push(diamond(k(-0.42), k(0.04), k(0.55) * sd, k(0.09)));
          B.push(flat([[k(-0.55), 0], [k(-0.85), 0], [k(-0.82), k(0.02)]], 1, H2, 0)); lights.push([k(-0.62), 0, k(0.97) * sd]); });
        [1, -1].forEach(sd => { const s = new T.Shape(); s.moveTo(k(-0.45), 0); s.lineTo(k(-0.85), 0); s.lineTo(k(-0.88), k(0.32)); s.lineTo(k(-0.72), k(0.32)); const g = new T.ExtrudeGeometry(s, { depth: k(0.03), bevelEnabled: false }); g.rotateX(0.35 * sd); g.translate(0, k(0.05), k(0.1) * sd); B.push(P(g, H)); });
        G.push(P(SPH(k(0.12), 16, 10), GL, [k(0.42), k(0.1), 0], [0, 0, 0], [2.1, 0.8, 0.9])); B.push(...rings(k(-0.35), k(0.2), 3, k(0.13)));
        eng.push([k(-0.85), k(0.1), k(0.085)], [k(-0.85), k(-0.1), k(0.085)]);
      } else if (shape === 'heavy') { // Hornet: heavy fuselage, canards, rocket pods
        B.push(latheX([[0, k(1.05)], [k(0.09), k(0.88)], [k(0.2), k(0.45)], [k(0.26), k(0)], [k(0.25), k(-0.5)], [k(0.2), k(-0.85)]], H, 0.75, 1.05));
        [1, -1].forEach(sd => { B.push(flat([[k(0.15), k(0.2) * sd], [k(-0.45), k(0.82) * sd], [k(-0.72), k(0.82) * sd], [k(-0.6), k(0.2) * sd]], k(0.07), H2)); B.push(flat([[k(0.15), k(0.2) * sd], [k(-0.45), k(0.82) * sd], [k(-0.5), k(0.8) * sd], [k(0.08), k(0.2) * sd]], k(0.075), GOLD, 0.3, k(0.01)));
          B.push(flat([[k(0.6), k(0.12) * sd], [k(0.38), k(0.4) * sd], [k(0.3), k(0.4) * sd], [k(0.42), k(0.12) * sd]], k(0.04), H2));
          B.push(P(CYL(k(0.1), k(0.1), k(0.62), 14), DK, [k(-0.12), k(-0.07), k(0.5) * sd], [0, 0, Math.PI / 2])); for (let i = 0; i < 3; i++) B.push(P(CYL(k(0.025), k(0.025), k(0.02), 8), '#ff8a3a', [k(0.2), k(-0.07) + k(0.04) * (i - 1), k(0.5) * sd], [0, 0, Math.PI / 2]));
          B.push(diamond(k(-0.35), k(0.05), k(0.6) * sd, k(0.08))); lights.push([k(-0.6), 0, k(0.82) * sd]); });
        G.push(P(SPH(k(0.14), 16, 10), GL, [k(0.38), k(0.14), 0], [0, 0, 0], [2.1, 0.8, 0.9])); B.push(...rings(k(-0.3), k(0.26), 3, k(0.15)));
        eng.push([k(-0.88), k(0.13), k(0.1)], [k(-0.88), k(-0.13), k(0.1)]);
      } else if (shape === 'gunboat') { // Tarantula: round body, eight legs, turret pods
        B.push(P(SPH(k(0.52), 24, 14), H, [k(0.12), 0, 0], [0, 0, 0], [1, 0.42, 0.78])); B.push(P(SPH(k(0.45), 24, 14), H2, [k(-0.5), k(0.02), 0], [0, 0, 0], [1.15, 0.5, 0.85]));
        B.push(P(new T.TorusGeometry(k(0.5), k(0.025), 6, 32), GOLD, [k(0.12), 0, 0], [Math.PI / 2, 0, 0], [1, 0.78, 1])); B.push(P(SPH(k(0.2), 16, 10), H, [k(0.62), k(0.03), 0], [0, 0, 0], [1, 0.6, 1.1]));
        G.push(P(SPH(k(0.11), 14, 8), GL, [k(0.72), k(0.08), k(0.1)])); G.push(P(SPH(k(0.11), 14, 8), GL, [k(0.72), k(0.08), k(-0.1)]));
        [1, -1].forEach(sd => { for (let i = 0; i < 4; i++) { const bx = k(0.35 - i * 0.22), bz = k(0.3) * sd, kx = bx + k(0.05 - i * 0.06), kz = k(0.75) * sd, fx = kx + k(0.02), fz = k(0.95) * sd; B.push(between([bx, 0, bz], [kx, k(0.18), kz], k(0.035), MT)); B.push(between([kx, k(0.18), kz], [fx, k(-0.08), fz], k(0.03), MT)); B.push(P(SPH(k(0.05), 8, 6), GOLD, [kx, k(0.18), kz])); }
          B.push(...turret(k(0.35), k(0.06), k(0.98) * sd, k(0.12))); B.push(...turret(k(-0.35), k(0.06), k(0.98) * sd, k(0.12))); lights.push([k(0.0), k(0.15), k(1.0) * sd]); });
        B.push(diamond(k(-0.5), k(0.24), 0, k(0.12))); eng.push([k(-1.0), k(0.12), k(0.1)], [k(-1.0), k(-0.12), k(0.1)]);
      } else if (shape === 'frigate') { // Cicada: bulbous bridge eyes, long body, glass wings
        B.push(latheX([[0, k(0.98)], [k(0.12), k(0.9)], [k(0.22), k(0.7)], [k(0.27), k(0.4)], [k(0.25), k(0)], [k(0.21), k(-0.5)], [k(0.16), k(-0.88)], [k(0.13), k(-0.98)]], H, 0.7, 1));
        B.push(P(SPH(k(0.24), 24, 14), H2, [k(0.72), k(0.02), 0], [0, 0, 0], [0.75, 0.6, 1.2])); [1, -1].forEach(sd => G.push(P(SPH(k(0.11), 16, 10), GL, [k(0.8), k(0.07), k(0.22) * sd])));
        for (let i = 0; i < 4; i++) B.push(P(new T.TorusGeometry(k(0.25 - i * 0.02), k(0.015), 6, 24), GOLD, [k(-0.1 - i * 0.18), 0, 0], [0, Math.PI / 2, 0], [1, 0.7, 1]));
        [1, -1].forEach(sd => { const fw = [[k(0.3), k(0.2) * sd], [k(0.05), k(0.62) * sd], [k(-0.75), k(0.85) * sd], [k(-1.05), k(0.7) * sd], [k(-0.55), k(0.24) * sd]]; const hw = [[k(-0.15), k(0.18) * sd], [k(-0.4), k(0.5) * sd], [k(-0.85), k(0.55) * sd], [k(-0.75), k(0.2) * sd]];
          G.push(flat(fw, k(0.015), '#3f86b8', 0, k(0.13))); G.push(flat(hw, k(0.015), '#3f86b8', 0, k(0.1)));
          [fw, hw].forEach((w, wi) => { for (let j = 0; j < w.length; j++) { const a = w[j], b = w[(j + 1) % w.length]; B.push(between([a[0], k(wi ? 0.1 : 0.13), a[1]], [b[0], k(wi ? 0.1 : 0.13), b[1]], k(0.018), j === 0 ? GOLD : H2, false)); } });
          B.push(between([k(0.25), k(0.13), k(0.2) * sd], [k(-0.85), k(0.13), k(0.72) * sd], k(0.012), GOLD, false)); lights.push([k(-1.02), k(0.13), k(0.7) * sd]); });
        B.push(...turret(k(0.38), k(0.18), 0, k(0.1))); B.push(...turret(k(-0.45), k(0.16), 0, k(0.1))); B.push(diamond(k(0.05), k(0.19), 0, k(0.1)));
        eng.push([k(-1.0), 0, k(0.08)], [k(-0.98), k(0.14), k(0.06)], [k(-0.98), k(-0.14), k(0.06)]);
      } else if (shape === 'destroyer') { // Scarab: domed carapace split by a gold seam, mandible guns
        B.push(P(SPH(k(1), 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), H, [k(-0.12), 0, 0], [0, 0, 0], [0.95, 0.3, 0.6])); B.push(P(SPH(k(1), 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), DK, [k(-0.12), 0, 0], [0, 0, 0], [0.92, 0.14, 0.57]));
        B.push(P(new T.TorusGeometry(k(1), k(0.012), 6, 64), GOLD, [k(-0.12), 0, 0], [Math.PI / 2, 0, 0], [0.95, 0.6, 1])); B.push(between([k(0.83), k(0.0), 0], [k(-1.05), k(0.0), 0], k(0.012), GOLD, false));
        const seam = []; for (let i = 0; i <= 12; i++) { const t = i / 12; const x = k(0.8 - t * 1.85); const xx = (x - k(-0.12)) / k(0.95); seam.push([x, k(0.3) * Math.sqrt(Math.max(0, 1 - xx * xx)) + k(0.005), 0]); } for (let i = 0; i < 12; i++) B.push(between(seam[i], seam[i + 1], k(0.014), GOLD, false));
        [1, -1].forEach(sd => { const ell = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; ell.push([k(-0.12) + Math.cos(a) * k(0.6), k(0.22) * Math.sin(a) + k(0.02), k(0.3) * sd * Math.sin(a) + k(0.02) * sd]); } for (let i = 0; i < 10; i++) B.push(between(ell[i], ell[i + 1], k(0.008), H2, false)); });
        B.push(P(SPH(k(0.26), 24, 14), H2, [k(0.86), k(0.02), 0], [0, 0, 0], [0.85, 0.45, 0.9])); [1, -1].forEach(sd => { B.push(between([k(0.95), 0, k(0.14) * sd], [k(1.3), 0, k(0.06) * sd], k(0.04), MT)); G.push(P(SPH(k(0.05), 12, 8), GL, [k(1.02), k(0.08), k(0.12) * sd])); lights.push([k(-0.2), k(0.05), k(0.58) * sd]); });
        B.push(...turret(k(0.45), k(0.25), 0, k(0.1))); B.push(...turret(k(0.0), k(0.31), 0, k(0.11))); B.push(...turret(k(-0.45), k(0.27), 0, k(0.1))); B.push(...turret(k(-0.15), k(0.2), k(0.32), k(0.07))); B.push(...turret(k(-0.15), k(0.2), k(-0.32), k(0.07)));
        B.push(diamond(k(-0.75), k(0.2), 0, k(0.1))); eng.push([k(-1.07), k(0.08), k(0.07)], [k(-1.07), k(-0.08), k(0.07)], [k(-1.05), k(0.24), k(0.055)], [k(-1.05), k(-0.24), k(0.055)]);
      } else if (shape === 'carrier') { // Monarch: butterfly-wing flight decks
        B.push(latheX([[0, k(1.1)], [k(0.08), k(0.95)], [k(0.15), k(0.55)], [k(0.17), k(-0.6)], [k(0.14), k(-1.02)]], H, 0.75));
        [1, -1].forEach(sd => { const fw = [[k(0.55), k(0.12) * sd], [k(0.38), k(0.82) * sd], [k(0.0), k(1.0) * sd], [k(-0.22), k(0.58) * sd], [k(-0.08), k(0.12) * sd]], hw = [[k(-0.15), k(0.12) * sd], [k(-0.35), k(0.72) * sd], [k(-0.72), k(0.72) * sd], [k(-0.86), k(0.32) * sd], [k(-0.6), k(0.12) * sd]];
          [fw, hw].forEach(w => { B.push(flat(w, k(0.04), '#24375e', 0.3, k(0.02))); B.push(flat(w.map(([x, z]) => [x * 1.0 + (x > 0 ? k(0.01) : -k(0.01)), z * 1.035]), k(0.03), GOLD, 0.3, k(0.0))); });
          for (let i = 0; i < 4; i++) B.push(P(new T.BoxGeometry(k(0.5), k(0.005), k(0.012)), '#e8c547', [k(0.15), k(0.065), k(0.3 + i * 0.12) * sd], [0, 0.3 * sd, 0])); for (let i = 0; i < 3; i++) B.push(P(new T.BoxGeometry(k(0.4), k(0.005), k(0.012)), '#e8c547', [k(-0.5), k(0.065), k(0.25 + i * 0.12) * sd]));
          G.push(P(new T.BoxGeometry(k(0.04), k(0.03), k(0.6)), '#9fe0ff', [k(0.52), k(0.03), k(0.47) * sd], [0, -0.25 * sd, 0])); B.push(diamond(k(0.12), k(0.07), k(0.68) * sd, k(0.11))); B.push(diamond(k(-0.6), k(0.07), k(0.5) * sd, k(0.08))); lights.push([k(0.0), k(0.06), k(1.0) * sd], [k(-0.86), k(0.06), k(0.32) * sd]); });
        B.push(P(new T.BoxGeometry(k(0.3), k(0.2), k(0.1)), H2, [k(-0.1), k(0.2), k(0.06)])); B.push(P(new T.BoxGeometry(k(0.18), k(0.1), k(0.08)), H, [k(-0.12), k(0.34), k(0.06)])); G.push(P(new T.BoxGeometry(k(0.01), k(0.04), k(0.07)), GL, [k(0.05), k(0.24), k(0.06)]));
        B.push(...turret(k(0.6), k(0.1), 0, k(0.06))); B.push(...turret(k(-0.6), k(0.1), 0, k(0.06))); B.push(...rings(k(0.3), k(0.165), 3, k(0.2)));
        eng.push([k(-1.04), k(0.08), k(0.06)], [k(-1.04), k(-0.08), k(0.06)], [k(-1.02), k(0.0), k(0.07)]);
      }
      return { geo: M(B), glass: G.length ? M(G) : null, eng, lights };
    }]);
  }
  return { dnaTrooper, dnaLeg, officer, rivalTrooper, rivalLeg, dnaShip };
})();
