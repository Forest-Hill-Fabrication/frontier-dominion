'use strict';
// ===== Detailed unit models (Blender-built GLB, embedded as base64 in js/models/*.js) =====
const U3D = (() => {
  const T = window.THREE; const tpl = {}; let ready = false, CLIPS = null, envTex = null; const geoCache = new Map(); let matU = null;
  function b64(s) { const b = atob(s); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  function material() {
    if (matU) return matU;
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.7 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 _pbr;\nvarying vec3 vPbr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = _pbr;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPbr;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vPbr.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vPbr.y;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vPbr.z * 2.2;');
    };
    return (matU = m);
  }
  function load() {
    if (!window.GLB) return Promise.resolve(false);
    const names = Object.keys(window.GLB); let left = names.length;
    return new Promise(res => names.forEach(n => new T.GLTFLoader().parse(b64(window.GLB[n]), '', g => {
      g.scene.traverse(o => { if (o.isMesh) { o.material = material(); o.castShadow = true; o.frustumCulled = false; } });
      if (g.animations && g.animations.length) CLIPS = g.animations;
      tpl[n] = g; delete window.GLB[n];
      if (--left === 0) { ready = true; res(true); }
    }, err => { console.warn('model', n, err); if (--left === 0) { ready = true; res(true); } })));
  }
  function setEnv(tex) { envTex = tex; const m = material(); if (m.envMap !== tex) { m.envMap = tex; m.needsUpdate = true; } envMats.forEach(x => { if (x.envMap !== tex) { x.envMap = tex; x.needsUpdate = true; } }); }
  // copy a geometry with its masked (_arm) colors re-tinted toward a target color
  function tinted(geo, key, base, target) {
    const k = geo.uuid + key; let g = geoCache.get(k); if (g) return g;
    g = geo.clone(); const c = g.attributes.color, m = g.attributes._arm; if (!c || !m) { geoCache.set(k, geo); return geo; }
    const B = new T.Color(base), Tc = new T.Color(target); const r = [Tc.r / B.r, Tc.g / B.g, Tc.b / B.b];
    const arr = c.array, norm = c.normalized, max = norm ? (arr instanceof Uint16Array ? 65535 : 255) : 1;
    for (let i = 0; i < c.count; i++) if (m.getX(i) > 0.5) for (let j = 0; j < 3; j++) { const v = c.getComponent(i, j) * r[j]; c.setComponent(i, j, Math.min(1, v)); }
    c.needsUpdate = true; geoCache.set(k, g); return g;
  }
  function darkFaction(col, lum0 = 0.1) { const c = new T.Color(col); const l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; return c.multiplyScalar(l > lum0 ? lum0 / l : 1); }
  const KIND = { rifle: 'tr_rifle', spotter: 'tr_spotter', medic: 'tr_medic', heavy: 'tr_heavy', engineer: 'tr_engineer', command: 'tr_command' };
  function trooper(kind, team, vet, fcol, height) {
    const name = kind === 'colonist' ? 'tr_colonist' : team === 'P' ? (KIND[kind] || 'tr_rifle') : 'tr_rival'; const t = tpl[name]; if (!t || !CLIPS) return null;
    const root = T.SkeletonUtils.clone(t.scene);
    root.traverse(o => { if (o.isSkinnedMesh) {
      if (team === 'P' && vet >= 1 && kind !== 'command') o.geometry = tinted(o.geometry, 'vet', '#e2e0da', '#3f7a45');
      else if (team !== 'P' && kind !== 'colonist') o.geometry = tinted(o.geometry, 'f' + fcol, '#6a6e78', '#' + darkFaction(fcol, 0.16).getHexString());
    } });
    const outer = new T.Group(); root.rotation.y = Math.PI / 2; const s = height / 1.78; root.scale.setScalar(s); outer.add(root);
    const rig = RIG.setup(root, CLIPS); rig.update(0.01, false);
    let mesh = null; root.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
    return { obj: outer, rig, mesh };
  }
  function ship(shape, team, fcol, r) {
    const t = tpl[(team === 'P' ? 'ship_dna_' : 'ship_en_') + shape]; if (!t) return null;
    const root = t.scene.clone(true); let mesh = null; const eng = [];
    root.traverse(o => { if (o.isMesh) { mesh = o; if (team !== 'P') o.geometry = tinted(o.geometry, 'f' + fcol, '#3a3a40', '#' + darkFaction(fcol, 0.06).getHexString()); }
      const m = /^Eng\d+_(\d+)/.exec(o.name); if (m) eng.push([o.position.x, o.position.y, o.position.z, +m[1] / 1000]); });
    root.rotation.y = Math.PI / 2; root.scale.setScalar(r);
    const outer = new T.Group(); outer.add(root);
    // engine points in outer space: model (x, y, z) -> rotate +90 about Y -> (z, y, -x)
    const pts = eng.map(([x, y, z, rr]) => [z * r, y * r, -x * r, rr * r]);
    return { obj: outer, mesh, eng: pts };
  }
  const envMats = new Map();
  function envMat(tint) { const k = tint || 'none'; let m = envMats.get(k); if (m) return m; m = material().clone(); m.onBeforeCompile = material().onBeforeCompile; m.customProgramCacheKey = () => 'unitmat'; if (tint) m.color.set(tint); if (envTex) m.envMap = envTex; envMats.set(k, m); return m; }
  function envGeo(name, tintBase, tintTo) { const t = tpl['env_' + name]; if (!t) return null; let g = null; t.scene.traverse(o => { if (o.isMesh && !g) g = o.geometry; }); if (g && tintBase && tintTo) g = tinted(g, 't' + tintTo, tintBase, tintTo); return g; }
  return { envMat, envGeo, tinted, load, setEnv, trooper, ship, material, get ready() { return ready; } };
})();
window.U3D = U3D;
