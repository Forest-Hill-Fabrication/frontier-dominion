// Trooper rig helpers: animation layering + two-bone arm IK onto the rifle grips
const RIG = (() => {
  const T = THREE;
  const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion();
  const _m = new T.Matrix4(), _s = new T.Vector3(), _p = new T.Vector3();
  function wp(o, out) { return out.setFromMatrixPosition(o.matrixWorld); }
  function wq(o, out) { o.matrixWorld.decompose(_p, out, _s); return out; }
  function aimBone(bone, childPos, target) {
    const p = wp(bone, new T.Vector3());
    v1.copy(childPos).sub(p).normalize(); v2.copy(target).sub(p).normalize();
    q1.setFromUnitVectors(v1, v2);
    wq(bone, q2); wq(bone.parent, q3);
    bone.quaternion.copy(q3.invert().multiply(q1.multiply(q2)));
    bone.updateMatrixWorld(true);
  }
  function ik(upper, lower, hand, target, pole) {
    const a = wp(upper, new T.Vector3()), b = wp(lower, new T.Vector3()), c = wp(hand, new T.Vector3());
    const la = a.distanceTo(b), lb = b.distanceTo(c);
    const dir = target.clone().sub(a); const d = Math.min(dir.length(), la + lb - 1e-4); dir.normalize();
    const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d))); const sA = Math.sqrt(1 - cosA * cosA);
    const pv = pole.clone().sub(a); pv.sub(dir.clone().multiplyScalar(pv.dot(dir))).normalize();
    const elbow = a.clone().addScaledVector(dir, cosA * la).addScaledVector(pv, sA * la);
    const wrist = a.clone().addScaledVector(dir, d);
    aimBone(upper, b, elbow);
    aimBone(lower, wp(hand, new T.Vector3()), wrist);
  }
  function setup(root, clips) {
    const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name.replace('mixamorig', '').replace(/^[:_]/, '')] = o; });
    const nodes = {}; root.traverse(o => { if (/^(GripR|GripL|Muzzle)/.test(o.name)) nodes[o.name.slice(0, 5).replace('Muzzl', 'Muzzle')] = o; });
    const mixer = new T.AnimationMixer(root);
    const ARMB = /(Shoulder|Arm|Hand)/;
    const act = {};
    ['idle', 'walk'].forEach(n => { const c = clips.find(x => x.name === n); if (!c) return; const cc = c.clone(); cc.tracks = cc.tracks.filter(t => !ARMB.test(t.name.split('.')[0]) && !/Hips\\.position/.test(t.name)); act[n] = mixer.clipAction(cc); act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); });
    // strip root motion: keep hips height bob only
    Object.values(act).forEach(a => a.getClip().tracks.forEach(t => { if (/Hips\.position$/.test(t.name)) { for (let i = 0; i < t.values.length; i += 3) { t.values[i] = 0; t.values[i + 2] = 0; } } }));
    const fingers = Object.keys(bones).filter(k => /Hand(Index|Middle|Ring|Pinky)[123]$/.test(k)).map(k => bones[k]);
    const fq = new T.Quaternion().setFromEuler(new T.Euler(0, 0, 0));
    const st = { mixer, act, bones, nodes, root, phase: Math.random() * 10, w: 0 };
    st.update = (dt, moving, speed = 1) => {
      st.w += ((moving ? 1 : 0) - st.w) * Math.min(1, dt * 6);
      if (act.idle) { act.idle.enabled = st.w < 0.99; act.idle.setEffectiveWeight(1 - st.w); } if (act.walk) { act.walk.enabled = st.w > 0.01; act.walk.setEffectiveWeight(st.w); act.walk.timeScale = speed; }
      mixer.update(dt);
      root.updateMatrixWorld(true);
      const gR = wp(nodes.GripR, new T.Vector3()), gL = wp(nodes.GripL, new T.Vector3());
      const m = root.matrixWorld;
      const poleR = new T.Vector3(-0.45, 0.85, -0.15).applyMatrix4(m), poleL = new T.Vector3(0.4, 0.8, 0.3).applyMatrix4(m);
      // arm bones are scaled by the armature; the matrix is in bone space (cm), so poles are a few dm away
      ik(bones.RightArm, bones.RightForeArm, bones.RightHand, gR, poleR);
      ik(bones.LeftArm, bones.LeftForeArm, bones.LeftHand, gL, poleL);
      const mz = wp(nodes.Muzzle, new T.Vector3());
      const fR = bones.RightHandMiddle1, fL = bones.LeftHandMiddle1;
      if (fR) aimBone(bones.RightHand, wp(fR, new T.Vector3()), gR.clone().add(mz.clone().sub(gR).normalize().multiplyScalar(0.3)).add(new T.Vector3(0, -0.05, 0)));
      if (fL) aimBone(bones.LeftHand, wp(fL, new T.Vector3()), gL.clone().add(new T.Vector3().subVectors(gR, gL).cross(new T.Vector3(0, 1, 0)).normalize().multiplyScalar(-0.2)));
    };
    return st;
  }
  return { setup, ik, aimBone };
})();
