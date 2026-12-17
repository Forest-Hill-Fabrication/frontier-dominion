'use strict';
// ===== Real-time tactical battles (space and ground) =====
const B = {
  active: false, ents: [], shots: [], fx: [], clouds: [], hazards: [], sel: new Set(), cam: { x: 0, y: 0, z: 1 }, t: 0, id: 1, keys: {},
  start(spec) {
    Object.assign(this, { fought: new Set(), active: true, spec, kind: spec.kind, p: G.planets[spec.pid], ents: [], shots: [], fx: [], clouds: [], hazards: [], dead: [], sel: new Set(), t: 0, id: 1, done: false, paused: false, amove: false, flare: 0, nextFlare: 10, quake: null, nextQuake: 9, cds: { q: 0, e: 0, r: 0 } });
    this.W = this.kind === 'space' ? 2600 : 2200; this.H = this.kind === 'space' ? 1500 : 1300;
    const pt = PLANET_TYPES[this.p.type]; this.pt = pt;
    if (this.kind === 'space') { this.setupSpace(); this.ents.forEach(e => this.addHardpoints(e)); const caps = this.ents.filter(e => e.team === 'E' && e.ship && e.r >= 14); this.eSlow = caps.length ? Math.max(60, Math.min(...caps.map(e => e.spd))) : 0; } else this.setupGround();
    this.decor = []; const r = seeded(this.p.id * 7919 + 13);
    for (let i = 0; i < (this.kind === 'space' ? 420 : 260); i++) this.decor.push({ x: r() * this.W, y: r() * this.H, s: r(), k: Math.floor(r() * 4) });
    const pc = this.ents.filter(e => e.team === 'P'); const cx = pc.length ? pc.reduce((s, e) => s + e.x, 0) / pc.length : this.W / 2, cy = pc.length ? pc.reduce((s, e) => s + e.y, 0) / pc.length : this.H / 2;
    this.cam = { x: clamp(cx + 280, 0, this.W), y: cy, z: this.kind === 'ground' ? 1.3 : 1 }; R3.build(this);
    this.clampCam(); SND.setMood('battle');
    if (this.p.danger === 'predators' && this.kind === 'ground') setTimeout(() => SND.play('roar'), 1200);
  },
  // ---------- setup helpers
  mk(o) { const e = Object.assign({ id: this.id++, vx: 0, vy: 0, ang: 0, cd: Math.random(), target: null, order: null, r: 8, grudge: new Set(), buff: 0, alive: true, hitT: 0 }, o); e.maxhp = e.maxhp || e.hp; this.ents.push(e); return e; },
  teamOf(owner) { return owner === 0 ? 'P' : 'E'; },
  setupSpace() {
    const sp = this.spec, p = this.p; const sides = [sp.att, sp.def];
    sides.forEach(owner => {
      const left = owner === 0 || (sp.att !== 0 && sp.def !== 0 && owner === sp.att); const x0 = left ? 300 : this.W - 300;
      const list = []; fleetsAt(p.id, owner).forEach(f => f.units.forEach(u => { if (!u.g) list.push({ u, f }); }));
      list.sort((a, b) => SHIPS[b.u.k].size - SHIPS[a.u.k].size);
      list.forEach((x, i) => {
        const d = SHIPS[x.u.k]; const mul = shipHpMul(owner) * (1 + 0.15 * x.u.vet); const big = d.size > 20;
        const col = Math.floor(i / 6), row = i % 6; const xx = x0 + (left ? -1 : 1) * (big ? -60 + col * 40 : 80 + col * 50) + rnd(-20, 20), yy = this.H / 2 + (row - 2.5) * 110 + rnd(-30, 30);
        this.mk({ team: this.teamOf(owner), fac: owner, kind: x.u.k, ship: d, ref: x.u, x: xx, y: yy, ang: left ? 0 : Math.PI, hp: d.hp * mul * clamp(x.u.hp, 0.05, 1), maxhp: d.hp * mul, dmg: d.dmg * (1 + 0.15 * x.u.vet), rof: d.rof, range: d.range, spd: d.spd, r: d.size, col: facColor(owner), launched: 0 });
      });
      if (p.owner === owner && p.st.defense && p.defHp > 0) {
        const n = p.st.defense + (p.res === 'fortress' ? 1 : 0); let m = (owner === 0 && G.techs.orbital ? 1.5 : 1) * (owner > 0 && fac(owner).trait === 'fortified' ? 1.5 : 1);
        for (let i = 0; i < n; i++) this.mk({ team: this.teamOf(owner), fac: owner, kind: 'platform', isStatic: true, x: left ? 160 : this.W - 160, y: this.H / 2 + (i - (n - 1) / 2) * 260, hp: 1400 * m * p.defHp, maxhp: 1400 * m, dmg: 30 * m, rof: 1.1, range: 360, spd: 0, r: 26, col: facColor(owner), shield: !!p.st.shield });
      }
    });
    if (p.danger === 'asteroids') for (let i = 0; i < 26; i++) this.hazards.push({ k: 'rock', x: rnd(500, this.W - 500), y: rnd(0, this.H), r: rnd(18, 55), vx: rnd(-14, 14), vy: rnd(-10, 10), a: rnd(0, 6) });
  },
  setupGround() {
    const sp = this.spec, p = this.p; const attacker = sp.att, defender = sp.def;
    const addSquads = (list, owner, x0, y0, spread) => {
      list.forEach((x, i) => {
        const d = GROUND[x.u.k]; const n = Math.max(1, Math.round(d.size * clamp(x.u.hp, 0, 1))); const cx = x0 + rnd(-spread, spread), cy = y0 + (i - list.length / 2) * 55 + rnd(-20, 20);
        const dm = groundDmgMul(owner) * (1 + 0.25 * x.u.vet); const hm = 1 + 0.25 * x.u.vet;
        for (let s = 0; s < n; s++) this.mk({ team: this.teamOf(owner), fac: owner, kind: x.u.k, gd: d, ref: x.u, squad: x.u, x: cx + (s % 3) * 14 - 14, y: cy + Math.floor(s / 3) * 14, hp: d.hp * hm, dmg: d.dmg * dm, rof: d.rof, range: d.range, spd: d.spd, r: x.u.k === 'command' && s === 0 ? 8 : 6.5, col: facColor(owner), vet: x.u.vet, nades: x.u.k === 'rifle' ? 1 : 0, smokes: x.u.k === 'rifle' && s === 0 ? 1 : 0, kits: 2, turret: x.u.k === 'engineer' && s === 0 ? 1 : 0, demo: x.u.k === 'heavy' && s === 0 ? 1 : 0, lead: s === 0 });
      });
    };
    // attacker troops come from fleets in orbit
    const atk = []; fleetsAt(p.id, attacker).forEach(f => f.units.forEach(u => { if (u.g) atk.push({ u, f }); }));
    addSquads(atk, attacker, 260, this.H / 2, 60);
    // defender: a fortified base (walls, sandbags, bunkers, gun towers, barracks, command post) and the garrison inside it
    this.covers = []; this.coverPts = []; this.base = null;
    if (defender >= 0) {
      this.buildBase(defender);
      const B = this.base; addSquads(p.garrison.map(u => ({ u })), defender, B.x - 60, B.y, 70);
      // the garrison starts manning the fortifications (outer line first)
      const pts = this.coverPts.slice().sort((a, b) => (b.outer - a.outer) || (a.x - b.x)); let pi = 0;
      this.ents.filter(e => e.fac === defender && !e.isStatic && e.gd).forEach(e => { const c = pts[pi++]; if (!c) return; c.used = e; e.cover = c; e.x = c.x; e.y = c.y; e.ang = Math.PI; if (e.team === 'P') e.order = { type: 'hold', x: c.x, y: c.y, face: Math.PI }; });
      this.post = { x: B.x, y: B.y };
    } else this.post = null;
    // natives
    if (p.nat && p.nat.n > 0) {
      const N = NATIVES[p.nat.kind]; const vx = p.owner === -2 ? this.W - 500 : rnd(900, this.W - 700), vy = p.owner === -2 ? this.H / 2 : rnd(250, this.H - 250); this.village = { x: vx, y: vy, kind: p.nat.kind };
      for (let i = 0; i < p.nat.n; i++) { const a = i / p.nat.n * Math.PI * 2; this.mk({ team: 'N', fac: -2, kind: 'native', look: N.unit.look, x: vx + Math.cos(a) * rnd(40, 140), y: vy + Math.sin(a) * rnd(40, 140), hp: N.unit.hp, dmg: N.unit.dmg, rof: N.unit.rof, range: N.unit.range, spd: N.unit.spd, r: 7, col: N.unit.col, disp: p.nat.disp, home: { x: vx, y: vy } }); }
      if (p.owner === -2 && p.st.bunker) for (let i = 0; i < p.st.bunker * 2; i++) this.mk({ team: 'N', fac: -2, kind: 'bunker', isStatic: true, x: vx - 160, y: vy + (i - p.st.bunker + 0.5) * 120, hp: 420, dmg: 12, rof: 1, range: 210, spd: 0, r: 16, col: N.unit.col, disp: p.nat.disp, look: 'nbunker' });
    }
    // fauna
    if (p.fau && p.fau.n > 0) {
      const F = FAUNA[p.fau.kind]; let left = p.fau.n;
      while (left > 0) { const k = Math.min(left, rint(2, 4)); left -= k; const hx = rnd(700, this.W - 400), hy = rnd(150, this.H - 150);
        for (let i = 0; i < k; i++) this.mk({ team: 'F', fac: -3, kind: 'fauna', look: F.unit.look, x: hx + rnd(-50, 50), y: hy + rnd(-50, 50), hp: F.unit.hp, dmg: F.unit.dmg, rof: F.unit.rof, range: F.unit.range, spd: F.unit.spd, r: F.unit.look === 'crawler' ? 13 : 9, col: F.unit.col, disp: p.fau.disp, home: { x: hx, y: hy }, melee: F.unit.range < 40, fly: F.unit.look === 'ray' }); }
    }
    if (p.danger === 'predators') { const u = BEHEMOTH.unit; this.mk({ team: 'F', fac: -3, kind: 'behemoth', look: 'behemoth', x: this.W * 0.55, y: rnd(300, this.H - 300), hp: u.hp, dmg: u.dmg, rof: u.rof, range: u.range, spd: u.spd, r: 30, col: u.col, disp: 'hostile', home: { x: this.W * 0.55, y: this.H / 2 }, melee: true, behemoth: true }); }
    // terrain obstacles (cosmetic + cover)
    const r = seeded(p.id * 31 + 7); this.rocks = []; for (let i = 0; i < 26; i++) { const rk = { x: 500 + r() * (this.W - 1000), y: r() * this.H, r: 18 + r() * 40 }; if (this.base && Math.hypot(rk.x - this.base.x, rk.y - this.base.y) < this.base.R1 + rk.r + 50) continue; if (this.rocks.some(o => Math.hypot(o.x - rk.x, o.y - rk.y) < o.r + rk.r + 45)) continue; /* leave a walkable gap between rocks */ this.rocks.push(rk); }
  },
  // ---------- ground defenses
  buildBase(owner) {
    const p = this.p, team = this.teamOf(owner), col = facColor(owner); const lvlD = p.st.defense || 0, nb = (p.st.bunker || 0) + (p.res === 'fortress' && owner === p.owner ? 1 : 0), hasBar = (p.st.barracks || 0) > 0;
    const m = (owner === 0 && G.techs.orbital ? 1.5 : 1) * (p.st.shield ? 1.3 : 1);
    const B = this.base = { x: this.W - 470, y: this.H / 2, R1: 330, R2: 205, owner, team }; const P = (a, r) => ({ x: B.x + Math.cos(a) * r, y: B.y + Math.sin(a) * r }); const D = Math.PI / 180;
    const seg = (a0, a1, r, k) => { const A = P(a0 * D, r), Z = P(a1 * D, r); this.covers.push({ x1: A.x, y1: A.y, x2: Z.x, y2: Z.y, k, th: k === 'wall' ? 7 : 6 }); };
    // outer sandbag line facing the landing zone, with gaps to move through
    [[128, 150], [158, 176], [184, 202], [210, 232]].forEach(([a, b]) => seg(a, b, B.R1, 'sand'));
    if (lvlD + nb >= 1) { seg(95, 125, B.R1 - 10, 'sand'); seg(235, 265, B.R1 - 10, 'sand'); }
    // inner wall with a gate in the middle
    if (lvlD + nb >= 1 || hasBar) { [[118, 148], [154, 172], [188, 206], [212, 242]].forEach(([a, b]) => seg(a, b, B.R2, 'wall')); }
    // cover points: just inside every cover piece
    this.covers.forEach(c => { const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1), n = Math.max(1, Math.floor(len / 22)); const mx = (c.x1 + c.x2) / 2, my = (c.y1 + c.y2) / 2; let nx = -(c.y2 - c.y1) / len, ny = (c.x2 - c.x1) / len; if ((B.x - mx) * nx + (B.y - my) * ny < 0) { nx = -nx; ny = -ny; }
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.coverPts.push({ x: c.x1 + (c.x2 - c.x1) * t + nx * 14, y: c.y1 + (c.y2 - c.y1) * t + ny * 14, used: null, outer: c.k === 'sand' }); } });
    // command post, barracks, bunkers and gun towers
    this.mk({ team, fac: owner, kind: 'post', isStatic: true, building: true, x: B.x, y: B.y, hp: 1200 * m, dmg: 7 * m, rof: 0.8, range: 190, spd: 0, r: 26, col });
    if (hasBar) this.mk({ team, fac: owner, kind: 'barracks', isStatic: true, building: true, x: B.x + 140, y: B.y + 70, hp: 800 * m, dmg: 0, rof: 1, range: 0, spd: 0, r: 26, col, nextWave: 35, waves: 2 + p.st.barracks });
    const bAng = [150, 210, 168, 192, 132, 228]; for (let i = 0; i < Math.min(4, nb); i++) { const q = P(bAng[i] * D, B.R2 - 30); this.mk({ team, fac: owner, kind: 'bunker', isStatic: true, building: true, x: q.x, y: q.y, hp: 520 * m, dmg: 12 * m, rof: 0.9, range: 200, spd: 0, r: 18, col }); }
    const tAng = [180, 135, 225, 160, 200]; for (let i = 0; i < Math.min(3, lvlD); i++) { const q = P(tAng[i] * D, i === 0 ? B.R2 - 70 : B.R2 - 45); this.mk({ team, fac: owner, kind: 'gtower', isStatic: true, building: true, x: q.x, y: q.y, hp: 380 * m, dmg: 9 * m, rof: 0.7, range: 220, spd: 0, r: 14, col }); }
  },
  segDist(px, py, c) { const vx = c.x2 - c.x1, vy = c.y2 - c.y1, L2 = vx * vx + vy * vy; let t = ((px - c.x1) * vx + (py - c.y1) * vy) / L2; t = clamp(t, 0, 1); const qx = c.x1 + vx * t, qy = c.y1 + vy * t; return { d: Math.hypot(px - qx, py - qy), qx, qy }; },
  side(px, py, c) { return ((c.x2 - c.x1) * (py - c.y1) - (c.y2 - c.y1) * (px - c.x1)) / Math.hypot(c.x2 - c.x1, c.y2 - c.y1); },
  // is target t behind a piece of cover as seen from the shooter? returns the miss chance
  coverMiss(e, t) {
    if (!this.covers || !this.covers.length || t.isStatic || t.fly || t.ship) return 0; let best = 0;
    for (const c of this.covers) { const sd = this.segDist(t.x, t.y, c); if (sd.d > 24 + t.r) continue; const st = this.side(t.x, t.y, c), se = this.side(e.x, e.y, c); if (Math.sign(st) === Math.sign(se) || Math.abs(se) < 26) continue; best = Math.max(best, c.k === 'wall' ? 0.55 : 0.4); }
    return best;
  },
  // ---------- capital ship hardpoints (frigates and bigger)
  HP_KINDS: { eng: 'Engines', gun: 'Gun battery', shd: 'Shield generator' },
  addHardpoints(e) {
    if (!e.ship || e.ship.size < 24 || e.hps) return; const H = (k, ox, oy, f) => ({ k, ox, oy, hp: e.maxhp * f, maxhp: e.maxhp * f, dead: false });
    e.hps = [H('eng', -0.85, 0, 0.16), H('gun', 0.25, -0.5, 0.13), H('gun', 0.25, 0.5, 0.13), H('shd', -0.25, 0, 0.15)];
  },
  hpPos(e, h) { const c = Math.cos(e.ang), s = Math.sin(e.ang), ox = h.ox * e.r * 2.5, oy = h.oy * e.r * 1.3; return { x: e.x + c * ox - s * oy, y: e.y + s * ox + c * oy }; },
  hpUp(e, k) { return !e.hps || e.hps.some(h => h.k === k && !h.dead); },
  hpGunMul(e) { return e.hps ? Math.pow(0.65, e.hps.filter(h => h.k === 'gun' && h.dead).length) : 1; },
  hitShip(t, dmg, src, hpi) { // a shot lands on a ship: aimed shots go into the chosen hardpoint, stray ones sometimes hit one
    let h = hpi != null && t.hps && t.hps[hpi] && !t.hps[hpi].dead ? t.hps[hpi] : null; const aimed = !!h;
    if (!h && t.hps && Math.random() < 0.25) { const live = t.hps.filter(x => !x.dead); if (live.length) h = pick(live); }
    if (h) { h.hp -= dmg; if (h.hp <= 0 && !h.dead) { h.dead = true; const p = this.hpPos(t, h); this.explode(p.x, p.y, 22); SND.play('boom', 0.5); this.float(t, this.HP_KINDS[h.k] + ' destroyed!', t.team === 'P' ? '#ff9a8a' : '#ffcf6a', 1);
      if (t.team === 'P') this.hint(`${t.ship.name}: ${this.HP_KINDS[h.k].toLowerCase()} knocked out.`); } }
    this.damage(t, aimed ? dmg * 0.5 : dmg, src);
  },
  freeSpot(e) { // nearest point clear of rocks and cover lines
    const clear = (x, y) => x > 20 && y > 20 && x < this.W - 20 && y < this.H - 20 && !(this.rocks || []).some(r => Math.hypot(x - r.x, y - r.y) < r.r + e.r + 6) && !(this.covers || []).some(c => this.segDist(x, y, c).d < c.th + e.r + 4);
    const t = e.goal; if (t) { const a = Math.atan2(t.y - e.y, t.x - e.x), D = Math.hypot(t.x - e.x, t.y - e.y); for (let d = 50; d < Math.min(D, 400); d += 10) { const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d; if (clear(x, y) && !(this.rocks || []).some(r => { const d = Math.hypot(r.x - e.x, r.y - e.y); return d < 120 && Math.hypot(r.x - x, r.y - y) < d; })) { e.x = x; e.y = y; return; } } }
    for (let rad = 10; rad < 400; rad += 10) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, x = e.x + Math.cos(a) * rad, y = e.y + Math.sin(a) * rad; if (clear(x, y)) { e.x = x; e.y = y; return; } }
  },
  atCover(e) { return !!(e.cover && !e.moving && Math.hypot(e.cover.x - e.x, e.cover.y - e.y) < 8); },
  inCover(t) { if (!this.covers) return false; for (const c of this.covers) if (this.segDist(t.x, t.y, c).d < 24 + t.r) return true; return false; },
  segBlock(e, tx, ty) { // first cover piece crossing the straight path, steer around its nearer end
    if (!this.covers || e.fly) return null; let hit = null, bt = 1e9; const dx = tx - e.x, dy = ty - e.y;
    for (const c of this.covers) { const ex = c.x2 - c.x1, ey = c.y2 - c.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) continue; const u = ((c.x1 - e.x) * ey - (c.y1 - e.y) * ex) / den, v = ((c.x1 - e.x) * dy - (c.y1 - e.y) * dx) / den; if (u > 0 && u < 1 && v > -0.05 && v < 1.05) { const dist = u * Math.hypot(dx, dy); if (dist < 80 && dist < bt) { bt = dist; hit = c; } } }
    if (!hit) return null; const len = Math.hypot(hit.x2 - hit.x1, hit.y2 - hit.y1), ux = (hit.x2 - hit.x1) / len, uy = (hit.y2 - hit.y1) / len;
    const e1 = { x: hit.x1 - ux * (22 + e.r), y: hit.y1 - uy * (22 + e.r) }, e2 = { x: hit.x2 + ux * (22 + e.r), y: hit.y2 + uy * (22 + e.r) };
    const c1 = Math.hypot(e1.x - e.x, e1.y - e.y) + Math.hypot(tx - e1.x, ty - e1.y), c2 = Math.hypot(e2.x - e.x, e2.y - e.y) + Math.hypot(tx - e2.x, ty - e2.y); return c1 < c2 ? e1 : e2;
  },
  // AI troopers: grenades into clumps, smoke when pinned, trauma kits when hurt
  aiKit(e, dt) {
    if (!e.gd || e.team === 'P') return; const t = e.target;
    if (e.kits > 0 && e.hp < e.maxhp * 0.45 && (e.kcd = (e.kcd || 0) - dt) <= 0) { e.kits--; e.kcd = 6; e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.35); this.fx.push({ k: 'heal', x: e.x, y: e.y - 10, t: 0.6 }); }
    const tc = this.aiCd = this.aiCd || {}; const key = e.fac;
    if (t && t.alive && !t.isStatic && e.nades > 0 && (tc['n' + key] || 0) < this.t) { const d = Math.hypot(t.x - e.x, t.y - e.y); if (d < 210 && d > 60) { let n = 0; for (const o of this.ents) if (o.alive && o.team === t.team && !o.isStatic && Math.hypot(o.x - t.x, o.y - t.y) < 46) n++; if (n >= 2) { e.nades--; tc['n' + key] = this.t + 4 + Math.random() * 3; const a = Math.atan2(t.y - e.y, t.x - e.x); this.shots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, spd: 300, life: d / 300, aoe: 46, dmg: 34, src: e, col: '#333', grenade: true }); this.float(e, 'Grenade!', '#ffcf6a'); if (this.onScreen(e)) SND.play('grenade', 0.6); } } }
    if (e.smokes > 0 && t && t.alive && (tc['s' + key] || 0) < this.t && e.lastHurt && this.t - e.lastHurt < 1.5 && !this.inCover(e)) { const hurt = this.ents.filter(o => o.alive && o.squad === e.squad && o.lastHurt && this.t - o.lastHurt < 3).length; if (hurt >= 2 || (t.isStatic && Math.hypot(t.x - e.x, t.y - e.y) < t.range + 40)) { e.smokes--; tc['s' + key] = this.t + 12; this.clouds.push({ x: (e.x * 2 + t.x) / 3, y: (e.y * 2 + t.y) / 3, r: 85, t: 12 }); this.float(e, 'Smoke out!', '#cfd6df'); if (this.onScreen(e)) SND.play('smoke', 0.6); } }
  },
  // ---------- relations
  hostileTo(a, b) { // does a want to attack b
    if (!a.alive || !b.alive || a === b) return false;
    if (a.team === 'P' || a.team === 'E') {
      if (b.team === 'P' || b.team === 'E') return a.fac !== b.fac;
      if (b.disp === 'hostile') return true; if (b.disp === 'friendly') return a.team === 'E'; return b.grudge.has(a.team);
    }
    if (a.disp === 'hostile') return b.team !== a.team && !(b.team !== 'P' && b.team !== 'E' && b.disp === 'hostile' && b.team === a.team);
    if (a.disp === 'friendly') return b.team === 'E' || ((b.team === 'N' || b.team === 'F') && b.disp === 'hostile');
    return a.grudge.has(b.team);
  },
  enemies(a, b) { return this.hostileTo(a, b) || this.hostileTo(b, a); },
  setGroup(team, disp) { this.ents.forEach(e => { if (e.team === team && e.alive && !e.behemoth) { e.disp = disp; e.grudge.clear(); } }); },
  onHurt(victim, src) {
    if (!src || victim.team === src.team) return;
    if ((victim.team === 'N' || victim.team === 'F') && victim.disp !== 'hostile') {
      if (src.team === 'P') { if (victim.disp === 'friendly' || victim.disp === 'passive') { this.setGroup(victim.team, 'hostile'); this.float(victim, victim.team === 'N' ? 'Natives turned hostile!' : 'Wildlife enraged!', '#ff7a6a', 1); SND.play('alert', 0.5); } }
      else if (victim.disp === 'passive') { this.ents.forEach(e => { if (e.team === victim.team && e.disp === 'passive') e.grudge.add(src.team); }); victim.lastHurtBy = src; }
    }
  },
  onKill(victim, src) {
    if (src && src.team === 'P') {
      // helped: P killed something that was attacking passive natives/fauna
      ['N', 'F'].forEach(t => { if (victim.team !== t && this.ents.some(e => e.team === t && e.alive && e.disp === 'passive' && e.lastHurtBy === victim)) { this.setGroup(t, 'friendly'); this.float(victim, t === 'N' ? 'Natives grateful: now friendly' : 'Wildlife now friendly', '#7fe08a', 1); SND.play('heal'); } });
    }
    if (victim.ship || victim.kind === 'platform') { SND.play(victim.r > 18 ? 'boom' : 'smallboom'); this.explode(victim.x, victim.y, victim.r * 2.2); }
    else if (victim.kind === 'bunker') { SND.play('boom'); this.explode(victim.x, victim.y, 40); }
    else if (victim.behemoth) { SND.play('roar'); this.explode(victim.x, victim.y, 60); }
  },
  // ---------- update
  update(dt) {
    if (!this.active || this.paused || this.done) return; dt = Math.min(dt, 0.05); this.t += dt;
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    const sp = 650 * dt; let dx = 0, dy = 0; if (this.keys.w || this.keys.arrowup) dy -= sp; if (this.keys.s || this.keys.arrowdown) dy += sp; if (this.keys.a || this.keys.arrowleft) dx -= sp; if (this.keys.d || this.keys.arrowright) dx += sp;
    if (UI.settings.edge && this.mouse && document.hasFocus()) { const m = 8; if (this.mouse.sx < m) dx -= sp; if (this.mouse.sx > innerWidth - m) dx += sp; if (this.mouse.sy > innerHeight - m) dy += sp; } if (dx || dy) R3.panPx(dx, dy);
    this.clampCam();
    // hazards
    if (this.p.danger === 'flares' && this.kind === 'space') { this.nextFlare -= dt; if (this.nextFlare <= 0) { this.flare = 3; this.nextFlare = rnd(9, 14); this.float({ x: this.cam.x, y: this.cam.y }, 'SOLAR FLARE: targeting blinded', '#ffd36a', 1); } }
    this.flare = Math.max(0, this.flare - dt);
    if (this.p.danger === 'ionstorm' && this.kind === 'space' && Math.random() < dt * 0.5) { const e = pick(this.ents.filter(x => x.alive)); if (e) { this.damage(e, 40, null); this.fx.push({ k: 'bolt', x: e.x, y: e.y, t: 0.35 }); SND.play('zap', 0.6); } }
    if (this.p.danger === 'radiation' && this.kind === 'ground') this.ents.forEach(e => { if (e.alive && !e.isStatic && (e.team === 'P' || e.team === 'E')) e.hp -= 0.6 * dt; if (e.hp <= 0 && e.alive) this.kill(e, null); });
    if (this.p.danger === 'quakes' && this.kind === 'ground') { this.nextQuake -= dt; if (this.nextQuake <= 0 && !this.quake) { const t = pick(this.ents.filter(x => x.alive && !x.isStatic)); if (t) this.quake = { x: t.x + rnd(-60, 60), y: t.y + rnd(-60, 60), r: 110, t: 2.2 }; this.nextQuake = rnd(10, 16); }
      if (this.quake) { this.quake.t -= dt; if (this.quake.t <= 0) { const q = this.quake; this.ents.forEach(e => { if (e.alive && Math.hypot(e.x - q.x, e.y - q.y) < q.r) this.damage(e, e.behemoth ? 60 : 30, null); }); this.fx.push({ k: 'ring', x: q.x, y: q.y, r: q.r, t: 0.5, col: '#d9a05a' }); SND.play('boom', 0.7); this.quake = null; } } }
    this.hazards.forEach(h => { h.x += h.vx * dt; h.y += h.vy * dt; h.a += dt * 0.2; if (h.x < 400 || h.x > this.W - 400) h.vx *= -1; if (h.y < -60) h.y = this.H + 50; if (h.y > this.H + 60) h.y = -50;
      this.ents.forEach(e => { if (e.alive && !e.isStatic && Math.hypot(e.x - h.x, e.y - h.y) < h.r + e.r) { const a = Math.atan2(e.y - h.y, e.x - h.x); e.x = h.x + Math.cos(a) * (h.r + e.r + 1); e.y = h.y + Math.sin(a) * (h.r + e.r + 1); if (e.r < 20) this.damage(e, 25 * dt * 4, null); } }); });
    this.clouds.forEach(c => c.t -= dt); this.clouds = this.clouds.filter(c => c.t > 0);
    // entities
    const ents = this.ents;
    for (const e of ents) if (e.alive) this.think(e, dt);
    // separation
    for (let i = 0; i < ents.length; i++) { const a = ents[i]; if (!a.alive || a.isStatic || a.fly) continue; for (let j = i + 1; j < ents.length; j++) { const b = ents[j]; if (!b.alive || b.isStatic || b.fly) continue; const dx = b.x - a.x, dy = b.y - a.y, md = (a.r + b.r) * (this.kind === 'space' ? 0.8 : 1); const d2 = dx * dx + dy * dy; if (d2 < md * md && d2 > 0.01) { const d = Math.sqrt(d2), push = (md - d) / 2; const ux = dx / d, uy = dy / d; const wa = b.r / (a.r + b.r), wb = a.r / (a.r + b.r); a.x -= ux * push * wa * 2; a.y -= uy * push * wa * 2; b.x += ux * push * wb * 2; b.y += uy * push * wb * 2; } } }
    // stuck watchdog: a unit that is trying to move but has gone nowhere for a while sidesteps, and after longer is lifted to open ground
    if (this.kind === 'ground') for (const e of ents) { if (!e.alive || e.isStatic || e.fly || !e.spd) continue; e.stT = (e.stT || 0) + dt;
      if (e.stT >= 1.5) { const moved = e.stX == null ? 99 : Math.hypot(e.x - e.stX, e.y - e.stY); e.stuck = e.moving && moved < 10 ? (e.stuck || 0) + e.stT : 0; e.stT = 0; e.stX = e.x; e.stY = e.y;
        if (e.stuck >= 3 && e.stuck < 7) { let ax = 0, ay = 0; (this.rocks || []).forEach(r => { const d = Math.hypot(e.x - r.x, e.y - r.y); if (d < r.r + 60) { ax += (e.x - r.x) / d; ay += (e.y - r.y) / d; } }); const a = ax || ay ? Math.atan2(ay, ax) + rnd(-0.4, 0.4) : rnd(0, 6.28); e.side = { x: e.x + Math.cos(a) * 90, y: e.y + Math.sin(a) * 90, t: 1.8 }; }
        else if (e.stuck >= 7) { this.freeSpot(e); e.stuck = 0; } } }
    if (this.rocks) for (const e of ents) { if (!e.alive || e.isStatic || e.fly) continue; for (const r of this.rocks) { const dx = e.x - r.x, dy = e.y - r.y, d = Math.hypot(dx, dy); if (d < r.r + e.r && d > 0) { e.x = r.x + dx / d * (r.r + e.r); e.y = r.y + dy / d * (r.r + e.r); } } }
    if (this.covers && this.covers.length) for (const e of ents) { if (!e.alive || e.isStatic || e.fly) continue; for (const c of this.covers) { const sd = this.segDist(e.x, e.y, c), m = c.th + e.r * 0.8; if (sd.d < m) { const k = sd.d > 0.01 ? (m - sd.d) / sd.d : 0; e.x += (e.x - sd.qx) * k; e.y += (e.y - sd.qy) * k; } } }
    // barracks send out reinforcement teams while they stand
    for (const b of ents) if (b.alive && b.kind === 'barracks' && b.waves > 0 && (b.nextWave -= dt) <= 0) { b.waves--; b.nextWave = 40; const d = GROUND.rifle; for (let s = 0; s < 3; s++) this.mk({ team: b.team, fac: b.fac, kind: 'rifle', gd: d, temp: true, x: b.x - 40 + s * 12, y: b.y + 30, hp: d.hp, dmg: d.dmg * groundDmgMul(b.fac), rof: d.rof, range: d.range, spd: d.spd, r: 6.5, col: b.col, vet: 0, nades: 1, smokes: s === 0 ? 1 : 0, kits: 1, lead: s === 0, squad: 'rf' + b.id + '_' + b.waves }); if (b.team === 'P') this.hint('Reinforcements from the barracks.'); }
    for (const e of ents) { if (!e.alive) continue; e.x = clamp(e.x, 10, this.W - 10); e.y = clamp(e.y, 10, this.H - 10); }
    // shots
    for (const s of this.shots) {
      s.life -= dt; const t = s.target; if (t && t.alive && s.homing) { const a = Math.atan2(t.y - s.y, t.x - s.x); s.vx += (Math.cos(a) * s.spd - s.vx) * dt * 4; s.vy += (Math.sin(a) * s.spd - s.vy) * dt * 4; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.aoe) { if (s.life <= 0) { this.blast(s.x, s.y, s.aoe, s.dmg, s.src); s.dead = true; } continue; }
      if (t && t.alive && Math.hypot(t.x - s.x, t.y - s.y) < t.r + 6) { if (!s.miss) { if (t.hps) this.hitShip(t, s.dmg, s.src, s.hp); else this.damage(t, s.dmg, s.src); } s.dead = true; this.fx.push({ k: 'spark', x: s.x, y: s.y, t: 0.15, col: s.col }); }
      if (s.life <= 0) s.dead = true;
    }
    this.shots = this.shots.filter(s => !s.dead);
    this.fx.forEach(f => { f.t -= dt; if (f.vx) { f.x += f.vx * dt; f.y += f.vy * dt; } }); this.fx = this.fx.filter(f => f.t > 0);
    for (const e of ents) if (!e.alive) this.dead.push(e);
    this.ents = ents.filter(e => e.alive);
    this.checkEnd();
  },
  nearestHostile(e, maxD) { let best = null, bd = maxD * maxD; for (const o of this.ents) { if (!o.alive || !this.enemies(e, o)) continue; if (o.team !== 'P' && o.team !== 'E' && o.disp === 'passive' && !this.hostileTo(e, o)) continue; const dx = o.x - e.x, dy = o.y - e.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = o; } } return best; },
  think(e, dt) {
    if (e.buff > 0) e.buff -= dt; if (e.rally > 0) e.rally -= dt;
    if (this.kind === 'ground' && !e.isStatic && e.gd) this.aiKit(e, dt);
    // ship regen
    if (e.ship && e.fac === 0 && G.techs.deflector && e.hp < e.maxhp) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.004 * dt);
    if (e.ship && e.ship.repair) this.ents.forEach(o => { if (o.alive && o.fac === e.fac && o.ship && o !== e && o.hp < o.maxhp && Math.hypot(o.x - e.x, o.y - e.y) < 220) o.hp = Math.min(o.maxhp, o.hp + 4 * dt); });
    // medic healing
    if (e.gd && e.gd.heal) { e.hcd = (e.hcd || 0) - dt; if (e.hcd <= 0) { e.hcd = 0.5; const mul = (e.fac === 0 && G.techs.medicine ? 1.5 : 1) * (1 + (e.fac === 0 ? 0.2 * countRes(0, 'flora') : 0));
      let best = null, bd = 140; for (const o of this.ents) { if (!o.alive || o === e || o.isStatic) continue; const ally = o.fac === e.fac; const patient = e.fac === 0 && (o.team === 'N' || o.team === 'F') && o.disp === 'passive'; if (!ally && !patient) continue; if (o.hp >= o.maxhp && !patient) continue; const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; best = o; } }
      if (best) { best.hp = Math.min(best.maxhp, best.hp + e.gd.heal * mul * 0.5 * 2); this.fx.push({ k: 'heal', x: best.x, y: best.y - 10, t: 0.5 }); if (best.disp === 'passive' && (best.team === 'N' || best.team === 'F')) { best.treated = (best.treated || 0) + 1; if (best.treated >= 3) { this.setGroup(best.team, 'friendly'); this.float(best, best.team === 'N' ? 'Treated natives: now friendly!' : 'Wildlife calmed: now friendly', '#7fe08a', 1); SND.play('heal'); } } } } }
    if (e.isStatic && e.spd === 0 && !e.dmg) return;
    // command aura
    let dmgMul = 1; if (e.team === 'P' || e.team === 'E') { if (this.kind === 'ground' && this.ents.some(o => o.alive && o.fac === e.fac && o.gd && o.gd.aura && Math.hypot(o.x - e.x, o.y - e.y) < 180)) dmgMul *= 1.2; }
    if (e.buff > 0) dmgMul *= 1.5; if (e.rally > 0) dmgMul *= 1.25;
    // target choice
    if (e.target && (!e.target.alive || (!this.enemies(e, e.target) && !(e.order && e.order.type === 'attack' && e.order.target === e.target)))) e.target = null;
    let mv = null;
    if (e.order && e.order.type === 'move') { mv = e.order; const dd = Math.hypot(mv.x - e.x, mv.y - e.y); if (mv.best == null || dd < mv.best - 1.5) { mv.best = dd; mv.stall = 0; } else if (!(mv.amove && e.target)) mv.stall = (mv.stall || 0) + dt; if (dd < (mv.face != null && !e.ship ? 3 : 8 + e.r * 0.5) || (mv.stall > (dd < 20 ? 0.8 : 2.5))) { e.order = mv.amove ? null : { type: 'hold', x: e.x, y: e.y, face: mv.face }; if (mv.face != null && !e.ship) e.ang = mv.face; mv = null; } }
    if (e.order && e.order.type === 'attack') { if (!e.order.target.alive) e.order = null; else e.target = e.order.target; }
    if (!e.target || (e.tcd = (e.tcd || 0) - dt) < 0) {
      e.tcd = 0.4 + Math.random() * 0.3;
      if (!(e.order && e.order.type === 'attack')) {
        let aggro = e.range + (this.kind === 'space' ? 400 : 160);
        if (e.team === 'E') aggro = 5000; if ((e.team === 'N' || e.team === 'F') && e.disp !== 'hostile') aggro = e.range + 120; if (e.team === 'N' && e.disp === 'hostile') aggro = e.range + 260; if (e.team === 'F' && e.disp === 'hostile') aggro = e.behemoth ? 600 : 420;
        if (e.isStatic) aggro = e.range;
        if (e.team === 'P' && e.order && e.order.type === 'hold') aggro = e.range * 1.1 + 160; if (this.atCover(e)) aggro = Math.max(aggro, e.range * 1.1);
        if (mv && !mv.amove) aggro = e.range;
        const n = this.nearestHostile(e, aggro); if (n) e.target = n; else if (e.target && Math.hypot(e.target.x - e.x, e.target.y - e.y) > aggro + 100) e.target = null;
      }
    }
    const t = e.target; let tx = null, ty = null;
    if (mv) { tx = mv.x; ty = mv.y; if (mv.amove && t) { tx = null; } }
    if (this.kind === 'space' && e.ship && e.spd > 0 && !mv && !(e.order && e.order.type === 'hold')) { // space tactics
      if (e.r < 12) { // fighters: strafing runs, then escort the big ships when nothing is near
        if (e.brk > 0) { e.brk -= dt; tx = e.x + Math.cos(e.ang) * 200; ty = e.y + Math.sin(e.ang) * 200; }
        else if (t) { const d = Math.hypot(t.x - e.x, t.y - e.y); if (d < Math.max(45, e.range * 0.3) + t.r) { e.brk = rnd(0.9, 1.5); e.ang += rnd(-0.5, 0.5); } tx = t.x; ty = t.y; }
        else { let c = null, cd = 700; for (const o of this.ents) if (o.alive && o.fac === e.fac && o.ship && o.r >= 20) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < cd) { cd = d; c = o; } } if (c) { const k = e.id % 6, a = c.ang + Math.PI + (k - 2.5) * 0.45; const px = c.x + Math.cos(a) * (c.r + 50), py = c.y + Math.sin(a) * (c.r + 50); if (Math.hypot(px - e.x, py - e.y) > 25) { tx = px; ty = py; } } }
      } else if (t) { // capital ships: close to firing range of the enemy's big ships, then hold and turn the broadside; back off if crowded
        let pt = t; if (t.r < 12) { let bd = 1e9; for (const o of this.ents) if (o.alive && o.ship && o.r >= 14 && this.enemies(e, o)) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; pt = o; } } }
        const d = Math.hypot(pt.x - e.x, pt.y - e.y), hold = e.range * 0.8 + pt.r * 0.5; if (pt.r < 12 && d < e.range) { /* only fighters near: stay put and let the guns track them */ } else
        if (d > hold) { tx = pt.x; ty = pt.y; } else if (d < e.range * 0.4) { tx = e.x - (pt.x - e.x); ty = e.y - (pt.y - e.y); e.backing = true; }
      }
    }
    if (tx === null && t && !(e.order && e.order.type === 'hold') && !(this.kind === 'space' && e.ship)) { const d = Math.hypot(t.x - e.x, t.y - e.y); const want = e.melee ? e.r + t.r + 2 : e.range * 0.85; if (d > want) { tx = t.x; ty = t.y; } }
    if (tx === null && !t && e.home && !e.isStatic && (e.team === 'N' || e.team === 'F')) { if (!e.wander || Math.hypot(e.wander.x - e.x, e.wander.y - e.y) < 10) e.wander = Math.random() < 0.01 ? { x: e.home.x + rnd(-150, 150), y: e.home.y + rnd(-150, 150) } : e.wander; if (e.wander && Math.hypot(e.wander.x - e.x, e.wander.y - e.y) > 10) { tx = e.wander.x; ty = e.wander.y; } }
    if (tx === null && !t && e.team === 'E' && this.kind === 'ground' && !e.isStatic && this.post && e.fac === this.p.owner) { const d = Math.hypot(this.post.x - e.x, this.post.y - e.y); if (d > 300) { tx = this.post.x + rnd(-100, 100); ty = this.post.y; } }
    // player troopers use fortifications: halt next to a free cover spot and they take it
    if (e.team === 'P' && e.gd && this.coverPts && this.coverPts.length) {
      if (e.cover && Math.hypot(e.cover.x - e.x, e.cover.y - e.y) > 24) { if (e.cover.used === e) e.cover.used = null; e.cover = null; }
      if (!e.cover && e.order && e.order.type === 'hold') { let best = null, bd = 26; for (const c of this.coverPts) { if (c.used && c.used.alive) continue; const d = Math.hypot(c.x - e.x, c.y - e.y); if (d < bd) { bd = d; best = c; } } if (best) { best.used = e; e.cover = best; e.order.x = best.x; e.order.y = best.y; } }
      if (e.cover && e.order && e.order.type === 'hold' && Math.hypot(e.cover.x - e.x, e.cover.y - e.y) > 3 && !t) { tx = e.cover.x; ty = e.cover.y; }
    }
    // defenders hold their fortifications: take a cover spot and only leave it to fight inside the base
    if (this.base && e.team !== 'P' && e.fac === this.base.owner && !e.isStatic && e.gd && !e.order) {
      const B = this.base; const inside = t && t.alive && Math.hypot(t.x - B.x, t.y - B.y) < B.R1 + 30;
      if (!e.cover) { let best = null, bd = 1e9; for (const c of this.coverPts) { if (c.used && c.used.alive) continue; const d = Math.hypot(c.x - e.x, c.y - e.y) + (c.outer ? 0 : 40); if (d < bd) { bd = d; best = c; } } if (best) { best.used = e; e.cover = best; } }
      if (!inside && e.cover) { const d = Math.hypot(e.cover.x - e.x, e.cover.y - e.y); if (d > 4) { tx = e.cover.x; ty = e.cover.y; } else { tx = null; ty = null; } }
    }
    if (tx !== null && !e.side) e.goal = { x: tx, y: ty };
    if (e.side) { if ((e.side.t -= dt) <= 0) e.side = null; else { tx = e.side.x; ty = e.side.y; } }
    if (tx !== null && this.covers && this.covers.length && !e.ship && !e.fly) { const via = this.segBlock(e, tx, ty); if (via) { tx = via.x; ty = via.y; } }
    // movement
    if (tx !== null && e.spd > 0) {
      const a = Math.atan2(ty - e.y, tx - e.x); let spd = e.spd * (e.rally > 0 ? 1.4 : 1) * (e.disp === 'passive' && !t ? 0.4 : 1) * (this.hpUp(e, 'eng') ? 1 : 0.4);
      if (e.backing) { spd *= 0.4; e.backing = false; }
      if (this.kind === 'space' && e.team === 'E' && this.eSlow && e.ship && !mv && (!t || Math.hypot(t.x - e.x, t.y - e.y) > e.range + 200)) spd = Math.min(spd, this.eSlow); // the fleet advances together
      if (e.ship) { let da = a - e.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; e.ang += clamp(da, -dt * (3.2 - e.r / 22), dt * (3.2 - e.r / 22)); const fw = Math.max(0.25, Math.cos(da)); e.x += Math.cos(e.ang) * spd * fw * dt; e.y += Math.sin(e.ang) * spd * fw * dt; }
      else { let a2 = a; if (this.rocks && !e.fly) { const dist = Math.hypot(tx - e.x, ty - e.y); for (const r of this.rocks) { const rx = r.x - e.x, ry = r.y - e.y, along = rx * Math.cos(a) + ry * Math.sin(a), rr = r.r + e.r + 3; if (along <= 0 || along > Math.min(dist, rr + 30)) continue; const perp = -rx * Math.sin(a) + ry * Math.cos(a); if (Math.abs(perp) < rr) { const side = perp > 0 ? -1 : 1; const dc = Math.hypot(rx, ry); a2 = Math.atan2(ry, rx) + side * Math.min(Math.PI / 2, Math.asin(Math.min(1, rr / Math.max(dc, 1))) + 0.15); break; } } }
        e.ang = a2; e.x += Math.cos(a2) * spd * dt; e.y += Math.sin(a2) * spd * dt; }
      e.moving = true;
    } else { e.moving = false; if (e.ship && t) { let a = Math.atan2(t.y - e.y, t.x - e.x); if (e.r >= 14) { const a1 = a + Math.PI / 2, a2 = a - Math.PI / 2, n = x => Math.abs(Math.atan2(Math.sin(x - e.ang), Math.cos(x - e.ang))); a = n(a1) < n(a2) ? a1 : a2; } let da = a - e.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const tr = Math.max(0.45, 1.6 - e.r / 45); e.ang += clamp(da, -dt * tr, dt * tr); if (e.r < 14) { e.x += Math.cos(e.ang + 1.3) * e.spd * 0.5 * dt; e.y += Math.sin(e.ang + 1.3) * e.spd * 0.5 * dt; } } }
    // firing
    e.cd -= dt * (e.rally > 0 ? 1.2 : 1) * (e.buff > 0 ? 1.4 : 1);
    if (t && e.cd <= 0 && e.dmg > 0) { const d = Math.hypot(t.x - e.x, t.y - e.y); if (d <= e.range * (this.atCover(e) ? 1.1 : 1) + t.r) { e.cd = e.rof * rnd(0.9, 1.15); this.fire(e, t, dmgMul); } }
    // carrier launches
    if (e.ship && e.ship.carrier && e.fac !== 0 && t && (e.lcd = (e.lcd || 12) - dt) <= 0) { e.lcd = 30; this.launch(e); }
  },
  fire(e, t, dmgMul) {
    if (e.ref) this.fought.add(e.ref);
    let miss = false; if (this.flare > 0 && Math.random() < 0.7) miss = true;
    if (this.clouds.some(c => Math.hypot(c.x - t.x, c.y - t.y) < c.r || Math.hypot(c.x - e.x, c.y - e.y) < c.r) && Math.random() < 0.65) miss = true;
    if (this.kind === 'ground' && !e.isStatic && !t.isStatic && this.rocks && this.rocks.some(r => Math.hypot(r.x - t.x, r.y - t.y) < r.r + 14) && Math.random() < 0.25) miss = true;
    if (this.kind === 'ground' && !miss) { const cm = this.coverMiss(e, t); if (cm && Math.random() < cm) { miss = true; if (Math.random() < 0.3) this.fx.push({ k: 'spark', x: t.x + rnd(-6, 6), y: t.y + rnd(-6, 6), t: 0.15, col: '#d9c9a0' }); } }
    let dmg = e.dmg * dmgMul * this.hpGunMul(e); if (e.ship && e.r >= 14) { const bs = Math.abs(Math.sin(Math.atan2(t.y - e.y, t.x - e.x) - e.ang)); if (bs > 0.8) dmg *= 1.2; } if (t.shield) dmg *= 0.5; const hpi = e.order && e.order.type === 'attack' && e.order.target === t ? e.order.hp : undefined; if (e.ship && e.ship.flak && t.ship && t.r < 12) dmg *= 1.8; if (e.ship && e.r < 12 && t.r > 20) dmg *= 0.7;
    const a = Math.atan2(t.y - e.y, t.x - e.x); const team = e.team; const spd = e.ship || e.kind === 'platform' ? 900 : (e.melee ? 2000 : 700);
    const col = team === 'P' ? (this.kind === 'space' ? '#7cf0a0' : '#6fd4ff') : team === 'E' ? '#ff6a5a' : team === 'N' ? '#ffe28a' : '#d9a6e8';
    if (e.melee) { if (!miss) this.damage(t, dmg, e); this.fx.push({ k: 'spark', x: t.x, y: t.y, t: 0.2, col: '#fff' }); if (Math.random() < 0.4) SND.play('bite', 0.5); return; }
    const ox = e.x + Math.cos(a) * e.r, oy = e.y + Math.sin(a) * e.r;
    this.shots.push({ x: ox, y: oy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, spd, target: t, dmg, src: e, life: 1.2, col, miss, hp: hpi, w: e.r > 20 || e.kind === 'platform' ? 3 : e.gd && e.kind === 'heavy' ? 2.2 : 1.5 });
    if (e.ship && e.ship.rockets && Math.random() < 0.35) { this.shots.push({ x: ox, y: oy, vx: Math.cos(a + 0.4) * 300, vy: Math.sin(a + 0.4) * 300, spd: 420, target: t, dmg: dmg * 2.2, src: e, life: 2.2, col: '#ffb347', homing: true, rocket: true, w: 2 }); SND.play('rocket', 0.4); }
    const vis = this.onScreen(e); if (vis) SND.play(e.ship ? (e.r > 20 ? 'plasma' : 'laser') : e.kind === 'heavy' ? 'heavy' : e.kind === 'platform' || e.kind === 'bunker' ? 'plasma' : e.team === 'F' ? 'bite' : 'rifle', 0.35);
  },
  launch(e) { const n = 4; for (let i = 0; i < n; i++) { const d = SHIPS.wasp; this.mk({ team: e.team, fac: e.fac, kind: 'wasp', ship: d, ref: null, temp: true, x: e.x + rnd(-30, 30), y: e.y + rnd(-30, 30), ang: e.ang, hp: d.hp, maxhp: d.hp, dmg: d.dmg, rof: d.rof, range: d.range, spd: d.spd, r: d.size, col: e.col }); } SND.play('launch'); this.float(e, 'Wasps launched', '#9fe0ff'); },
  damage(t, dmg, src) { if (t.ref) this.fought.add(t.ref); if (t.hps && this.hpUp(t, 'shd')) dmg *= 0.75;
    if (!t.alive) return; t.hp -= dmg; t.hitT = 0.15; t.lastHurt = this.t; this.onHurt(t, src);
    if (t.hp <= 0) this.kill(t, src);
    if (UI.settings.dmgnums && dmg >= 8 && this.onScreen(t)) this.fx.push({ k: 'num', x: t.x + rnd(-6, 6), y: t.y - t.r, t: 0.7, txt: Math.round(dmg), col: t.team === 'P' ? '#ff9a8a' : '#fff', vy: -40, vx: 0 });
  },
  kill(t, src) { if (t.cover) t.cover.used = null; t.alive = false; this.sel.delete(t); this.onKill(t, src); if (!t.ship && !t.isStatic) this.fx.push({ k: 'corpse', x: t.x, y: t.y, t: 6, col: t.col, r: t.r }); },
  blast(x, y, r, dmg, src) { this.ents.forEach(e => { if (!e.alive) return; const d = Math.hypot(e.x - x, e.y - y); if (d < r + e.r) { if (src && e.team === src.team && e.fac === src.fac) return; this.damage(e, dmg * (1 - d / (r + e.r) * 0.5) * (this.atCover(e) ? 0.5 : 1), src); } }); this.explode(x, y, r); SND.play('boom', 0.6); },
  explode(x, y, r) { this.fx.push({ k: 'ring', x, y, r, t: 0.45, col: '#ffcf6a' }); for (let i = 0; i < Math.min(26, 6 + r / 4); i++) { const a = rnd(0, 6.28), s = rnd(20, 120) * (r / 30); this.fx.push({ k: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rnd(0.3, 0.9), col: pick(['#ffcf6a', '#ff8a3a', '#fff2c0', '#888']) }); } },
  float(e, txt, col, big) { this.fx.push({ k: 'num', x: e.x, y: e.y - 20, t: big ? 2.2 : 1.2, txt, col, vy: -22, vx: 0, big }); },
  // ---------- abilities
  ability(key) {
    const sel = [...this.sel].filter(e => e.alive && e.team === 'P'); if (!sel.length) return; const m = this.mouse ? { x: this.mouse.x, y: this.mouse.y } : null;
    if (this.kind === 'ground') {
      if (key === 'q') { // frag grenades: rifle troopers within range of cursor
        let n = 0; sel.forEach(e => { if (e.nades > 0 && m && Math.hypot(m.x - e.x, m.y - e.y) < 220 && n < 3) { e.nades--; n++; const a = Math.atan2(m.y - e.y, m.x - e.x), d = Math.hypot(m.x - e.x, m.y - e.y); const tt = d / 300; this.shots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 300 + rnd(-20, 20), vy: Math.sin(a) * 300 + rnd(-20, 20), spd: 300, life: tt, aoe: 46, dmg: 34, src: e, col: '#333', grenade: true }); } });
        if (n) SND.play('grenade'); else this.hint('Frag: select rifle troopers with grenades left and point within throwing range.');
      } else if (key === 'e') { // smoke
        const e = sel.find(x => x.smokes > 0); if (e && m) { e.smokes--; this.clouds.push({ x: m.x, y: m.y, r: 85, t: 12 }); SND.play('smoke'); } else this.hint('Smoke: each rifle team carries one smoke grenade.');
      } else if (key === 'r') { // trauma kits / rally / turret / demo
        let used = false; const kitMul = G.techs.medicine ? 2 : 1;
        sel.forEach(e => { if (e.kits > 0 && e.hp < e.maxhp * 0.75) { e.kits--; e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.35 * kitMul); this.fx.push({ k: 'heal', x: e.x, y: e.y - 10, t: 0.6 }); used = true; } });
        if (used) SND.play('heal'); else this.hint('Trauma kits: wounded troopers (under 75%) patch themselves. Two kits each.');
      } else if (key === 'f') {
        const eng = sel.find(x => x.turret > 0); const cmd = sel.find(x => x.gd && x.gd.aura && x.lead && !x.rallyUsed); const demo = sel.find(x => x.demo > 0);
        if (eng && m) { eng.turret--; this.mk({ team: 'P', fac: 0, kind: 'sentry', isStatic: true, x: m.x, y: m.y, hp: 260, dmg: 9, rof: 0.45, range: 200, spd: 0, r: 11, col: PLAYER_COLOR }); SND.play('build'); }
        else if (cmd) { cmd.rallyUsed = true; this.ents.forEach(o => { if (o.alive && o.team === 'P' && Math.hypot(o.x - cmd.x, o.y - cmd.y) < 260) { o.rally = 8; o.hp = Math.min(o.maxhp, o.hp + o.maxhp * 0.25); } }); this.float(cmd, 'RALLY!', '#7fe08a', 1); SND.play('promote'); }
        else if (demo && m && Math.hypot(m.x - demo.x, m.y - demo.y) < 120) { demo.demo--; this.shots.push({ x: m.x, y: m.y, vx: 0, vy: 0, spd: 0, life: 2, aoe: 70, dmg: 120, src: demo, col: '#f44', grenade: true, charge: true }); SND.play('grenade'); this.float(demo, 'Charge set!', '#ffcf6a'); }
        else this.hint('Special: Engineers deploy a sentry turret, Command Elements rally, Heavy Weapons place a demo charge close by.');
      }
    } else {
      if (key === 'q' && this.cds.q <= 0) { sel.forEach(e => e.buff = 6); this.cds.q = 25; SND.play('zap'); this.float(sel[0], 'Overcharge', '#9fe0ff'); }
      else if (key === 'e' && this.cds.e <= 0) { const c = sel.filter(e => e.ship && e.ship.carrier); if (c.length) { c.forEach(e => this.launch(e)); this.cds.e = 30; } else this.hint('Launch: needs a Monarch carrier selected.'); }
      else if (key === 'r' && this.cds.r <= 0) { sel.forEach(e => { if (e.ship) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.2); }); this.cds.r = 40; SND.play('heal'); this.float(sel[0], 'Damage control', '#7fe08a'); }
      else this.hint('That ability is recharging.');
    }
  },
  hint(t) { UI.toast(t); },
  // ---------- end conditions
  required(e) { // must be removed for player to win
    if (!e.alive) return false; if (e.team === 'E') return !e.temp || true; if (e.team === 'N' || e.team === 'F') return e.disp === 'hostile' || e.grudge.has('P'); return false;
  },
  checkEnd() {
    if (this.done) return; const pAlive = this.ents.some(e => e.alive && e.team === 'P' && !e.temp);
    const foes = this.ents.some(e => this.required(e));
    if (!pAlive) return this.finish(false);
    if (!foes) return this.finish(true);
  },
  finish(won, retreated) {
    if (this.done) return; this.done = true; this.won = won; this.retreated = !!retreated;
    setTimeout(() => { SND.setMood(won ? 'victory' : 'defeat'); SND.play(won ? 'capture' : 'lose'); UI.battleOver(won, retreated); }, 600);
  },
  retreat() { this.ents.forEach(e => { if (e.alive && e.team === 'P' && !e.isStatic) e.hp *= 0.85; }); this.finish(false, true); },
  all() { return this.ents.concat(this.dead); },
  // write results back into the galaxy
  apply() {
    const ALL = this.all();
    const p = this.p, sp = this.spec; const won = this.won;
    const enemyOwner = sp.att === 0 ? sp.def : sp.att;
    if (this.kind === 'space') {
      const A = spaceSide(p, sp.att), D = spaceSide(p, sp.def);
      const byRef = new Map(); ALL.forEach(e => { if (e.ref) byRef.set(e.ref, e); });
      [A, D].forEach(s => s.units.forEach(x => { const e = byRef.get(x.u); if (!e) return; x.u.hp = e.alive ? clamp(e.hp / e.maxhp, 0.01, 1) : 0; }));
      // a retreat keeps every surviving player ship alive
      let aWin = (sp.att === 0) === won; let defLeft = 0; const plats = ALL.filter(e => e.kind === 'platform'); const defOwner = p.owner;
      if (plats.length) { const tot = plats.reduce((s, e) => s + e.maxhp, 0), now = plats.reduce((s, e) => s + Math.max(0, e.alive ? e.hp : 0), 0); defLeft = D.def * now / tot; }
      const pf = (sp.att === 0 ? A : D); if (this.retreated) pf.fl.forEach(f => f.units.forEach(u => { if (!u.g && u.hp <= 0) u.hp = 0; }));
      window.__fought = this.fought; finishSpace(p, sp.att, sp.def, A, D, aWin, defLeft, false); window.__fought = null;
      if (p.owner === defOwner && plats.length && defOwner >= 0) p.defHp = clamp(defLeft / Math.max(1, D.def) * 1, 0, 1);
    } else {
      const counts = new Map(); ALL.forEach(e => { if (e.squad) { const c = counts.get(e.squad) || { hp: 0, n: 0 }; if (e.alive) c.hp += e.hp / e.maxhp; counts.set(e.squad, c); } });
      const upd = u => { const c = counts.get(u); if (!c) return true; u.hp = clamp(c.hp / GROUND[u.k].size, 0, 1); if (u.hp > 0.05) { if (this.fought.has(u)) u.vet = Math.min(1, u.vet + 1); return true; } return false; };
      fleetsAt(p.id).forEach(f => { f.units = f.units.filter(u => !u.g || upd(u)); });
      p.garrison = p.garrison.filter(upd);
      // natives / fauna aftermath
      const nat = ALL.filter(e => e.team === 'N' && e.kind === 'native'); const fau = ALL.filter(e => e.team === 'F' && e.kind === 'fauna');
      if (p.nat) { const alive = nat.filter(e => e.alive); p.nat.n = alive.length; if (alive.length) p.nat.disp = alive[0].disp; else p.nat = null; }
      if (p.fau) { const alive = fau.filter(e => e.alive); p.fau.n = alive.length; if (alive.length) p.fau.disp = alive[0].disp === 'hostile' && p.fau.disp !== 'hostile' ? 'hostile' : alive[0].disp; else p.fau = null; }
      if (ALL.some(e => e.behemoth && !e.alive)) { p.danger = 'none'; log(`The Thornback Behemoth of ${p.name} is dead.`, 'good'); addMerit(60); }
      const bunkers = ALL.filter(e => e.kind === 'bunker' && e.team !== 'N'); if (bunkers.length && bunkers.every(b => !b.alive) && p.owner >= 0) p.st.bunker = Math.max(0, p.st.bunker - 1);
      const kills = ALL.filter(e => !e.alive && (e.team === 'E')).length;
      if (sp.att === 0) {
        if (won) { const troops = []; fleetsAt(p.id, 0).forEach(f => { const g = f.units.filter(u => u.g); g.forEach(u => f.units.splice(f.units.indexOf(u), 1)); troops.push(...g); if (!f.units.length) removeFleet(f); });
          if (p.owner === -2 && p.nat) p.nat.disp = p.nat.disp === 'hostile' ? 'passive' : p.nat.disp;
          p.owner = p.owner === -2 ? -1 : p.owner; claimPlanet(p, 0, null, troops.length ? troops : []); addMerit(Math.round(kills * 2)); G.stats.won++;
        } else { G.stats.lost++; log(this.retreated ? `Troops withdrew from ${p.name}.` : `The landing on ${p.name} failed.`, 'bad'); fleetsAt(p.id, 0).forEach(f => { if (!f.units.length) removeFleet(f); }); }
      } else { // player defended
        if (won) { G.stats.won++; addMerit(20 + kills * 2); log(`${p.name} held against ${facName(enemyOwner)}.`, 'good'); fleetsAt(p.id, enemyOwner).forEach(f => { f.units = f.units.filter(u => !u.g); if (!f.units.length) removeFleet(f); else retreat(f); }); }
        else { const inv = []; fleetsAt(p.id, enemyOwner).forEach(f => { const g = f.units.filter(u => u.g); g.forEach(u => f.units.splice(f.units.indexOf(u), 1)); inv.push(...g); }); p.garrison = []; claimPlanet(p, enemyOwner, null, inv); G.stats.lost++; }
      }
    }
    this.active = false; updateVision(); checkGameOver();
  },
  // ---------- view helpers
  clampCam() { this.cam.x = clamp(this.cam.x, 0, this.W); this.cam.y = clamp(this.cam.y, 0, this.H); },
  onScreen(e) { if (!R3.ready) return false; const p = R3.screenOf(e); return p.sx > -40 && p.sy > -40 && p.sx < innerWidth + 40 && p.sy < innerHeight + 40; },
  toWorld(sx, sy) { return R3.pick(sx, sy); },
  entAt(sx, sy) { let best = null, bd = 1e9; for (const e of this.ents) { if (!e.alive) continue; const p = R3.screenOf(e); const d = Math.hypot(p.sx - sx, p.sy - sy); const lim = Math.max(14, (e.ship ? e.ship.size * 1.3 : e.r * 1.6) * this.cam.z * (e.ship ? 0.9 : 1.6)); if (d < lim && d < bd) { bd = d; best = e; } } return best; },
  // ---------- input
  mouseDown(ev, sx, sy) {
    const w = this.toWorld(sx, sy);
    if (ev.button === 0) {
      if (this.amove) { this.amove = false; this.command(w, null, true); UI.bHud(); return; }
      this.drag = { sx, sy, ex: sx, ey: sy };
    } else if (ev.button === 2) { const am = this.amove; this.amove = false; if (am) UI.bHud(); this.rdrag = { sx, sy, ex: sx, ey: sy, w0: w, w1: w, amove: am, ent: this.entAt(sx, sy) }; }
  },
  mouseMove(sx, sy) { const w = this.toWorld(sx, sy); this.mouse = { sx, sy, x: w.x, y: w.y }; if (this.kind === 'space') { const he = this.entAt(sx, sy); this.hpHover = he && he.hps ? he : null; this.hpHoverI = this.hpHover ? this.hpAt(he, sx, sy) : undefined; } if (this.drag) { this.drag.ex = sx; this.drag.ey = sy; } if (this.rdrag) { const r = this.rdrag; r.ex = sx; r.ey = sy; r.w1 = w; r.live = Math.hypot(sx - r.sx, sy - r.sy) > 12; r.plan = r.live ? this.formPlan(r.w0, r.w1) : null; } },
  mouseUp(ev, sx, sy) {
    if (ev.button === 2 && this.rdrag) { const r = this.rdrag; this.rdrag = null;
      if (Math.hypot(sx - r.sx, sy - r.sy) > 12) { this.command(null, null, r.amove, this.formPlan(r.w0, this.toWorld(sx, sy))); return; }
      const e = r.ent; this.command(r.w0, e && e.team !== 'P' ? e : null, r.amove, null, e && e.team !== 'P' ? this.hpAt(e, sx, sy) : undefined); return; }
    if (ev.button !== 0 || !this.drag) return; const d = this.drag; this.drag = null;
    if (!ev.shiftKey) this.sel.clear();
    if (Math.abs(d.ex - d.sx) < 5 && Math.abs(d.ey - d.sy) < 5) {
      const e = this.entAt(sx, sy);
      if (e && e.team === 'P' && !e.isStatic) { const now = performance.now(); if (this.lastClick && now - this.lastClick.t < 320 && this.lastClick.k === e.kind) this.ents.forEach(o => { if (o.alive && o.team === 'P' && o.kind === e.kind && this.onScreen(o)) this.sel.add(o); }); else if (e.squad) this.ents.forEach(o => { if (o.alive && o.squad === e.squad) this.sel.add(o); }); else this.sel.add(e); this.lastClick = { t: now, k: e.kind }; SND.play('select'); }
      UI.bSel(); return;
    }
    const x0 = Math.min(d.sx, d.ex), x1 = Math.max(d.sx, d.ex), y0 = Math.min(d.sy, d.ey), y1 = Math.max(d.sy, d.ey);
    this.ents.forEach(e => { if (!e.alive || e.team !== 'P' || e.isStatic) return; const p = R3.screenOf(e); if (p.sx >= x0 && p.sx <= x1 && p.sy >= y0 && p.sy <= y1) this.sel.add(e); });
    if (this.sel.size) SND.play('select'); UI.bSel();
  },
  // ---------- formations
  FORMS: { line: 'Line', column: 'Column', wedge: 'Wedge', block: 'Block', spread: 'Spread' },
  form: 'line',
  setForm(f) { this.form = f; UI.bHud(); UI.toast(`Formation: ${this.FORMS[f]}`); const sel = [...this.sel].filter(e => e.alive && !e.isStatic); if (sel.length > 1) { const c = this.centroid(sel); const o = sel[0].order; const face = o && o.face != null ? o.face : Math.atan2(Math.sin(sel[0].ang || 0), Math.cos(sel[0].ang || 0)); this.command(null, null, false, { cx: c.x, cy: c.y, face, width: null }); } },
  centroid(L) { let x = 0, y = 0; L.forEach(e => { x += e.x; y += e.y; }); return { x: x / L.length, y: y / L.length }; },
  // a drag from a to b: units stand along the drag line, facing away from where they are now
  formPlan(a, b) { const sel = [...this.sel].filter(e => e.alive && !e.isStatic); if (!sel.length) return null; const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1; let face = Math.atan2(dy, dx) + Math.PI / 2; const c = this.centroid(sel), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (Math.cos(face) * (mx - c.x) + Math.sin(face) * (my - c.y) < 0) face += Math.PI; return { cx: mx, cy: my, face, width: len, slots: this.slots(sel, mx, my, face, len) }; },
  gapFor(sel) { const mr = Math.max(...sel.map(e => e.r)); return this.kind === 'space' ? Math.max(46, mr * 3.2) : Math.max(20, mr * 2.9); },
  // local offsets: f = forward, s = sideways (right)
  slotOffsets(n, form, gap, width) {
    const out = []; const g = form === 'spread' ? gap * 1.9 : gap;
    if (form === 'wedge') { let rows = 0; while ((rows + 1) * (rows + 2) / 2 < n) rows++; const sg = width && rows > 0 ? Math.max(g * 0.7, width / rows) : g; for (let i = 0; out.length < n; i++) for (let j = 0; j <= i && out.length < n; j++) out.push({ f: -i * g * 0.8 + rows * g * 0.4, s: (j - i / 2) * sg }); return out; }
    let per;
    if (form === 'column') per = width ? clamp(Math.round(width / g) + 1, 1, 3) : n > 12 ? 3 : 2;
    else if (form === 'block') per = width ? clamp(Math.round(width / g) + 1, 1, n) : Math.ceil(Math.sqrt(n));
    else per = width ? clamp(Math.round(width / g) + 1, 1, n) : Math.min(n, this.kind === 'space' ? 6 : 10);
    const rows = Math.ceil(n / per); const sg = width && per > 1 && form !== 'column' ? Math.max(g * 0.6, width / (per - 1)) : g;
    for (let i = 0; i < n; i++) { const r = Math.floor(i / per), inRow = r === rows - 1 ? n - r * per : per, c = i % per; out.push({ f: -(r - (rows - 1) / 2) * g, s: (c - (inRow - 1) / 2) * sg }); }
    return out;
  },
  slots(sel, cx, cy, face, width) {
    const offs = this.slotOffsets(sel.length, this.form, this.gapFor(sel), width); const fx = Math.cos(face), fy = Math.sin(face), rx = -fy, ry = fx;
    const pts = offs.map(o => ({ x: clamp(cx + fx * o.f + rx * o.s, 20, this.W - 20), y: clamp(cy + fy * o.f + ry * o.s, 20, this.H - 20), f: o.f }));
    if (this.covers) pts.forEach(p => { for (const c of this.covers) { const sd = this.segDist(p.x, p.y, c), m = c.th + 9; if (sd.d < m) { const k = sd.d > 0.01 ? (m - sd.d) / sd.d : 0; p.x += (p.x - sd.qx) * k; p.y += (p.y - sd.qy) * k; } } });
    if (this.rocks) pts.forEach(p => { for (const r of this.rocks) { const dx = p.x - r.x, dy = p.y - r.y, d = Math.hypot(dx, dy) || 1, m = r.r + 10; if (d < m) { p.x = r.x + dx / d * m; p.y = r.y + dy / d * m; } } });
    // support units (medics, officers, capital ships) take the rear slots; the nearest unit takes each slot
    const support = e => e.gd ? !!(e.gd.heal || e.gd.aura) : e.r >= 20; const front = sel.filter(e => !support(e)), back = sel.filter(support); const res = [];
    pts.map((p, i) => i).sort((a, b) => pts[b].f - pts[a].f).forEach(i => { const p = pts[i], pool = front.length ? front : back; let bi = 0, bd = 1e18; pool.forEach((e, j) => { const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2; if (d < bd) { bd = d; bi = j; } }); res.push({ e: pool.splice(bi, 1)[0], x: p.x, y: p.y }); });
    return res;
  },
  hpAt(e, sx, sy) { if (!e.hps) return undefined; let bi, bd = 18; e.hps.forEach((h, i) => { if (h.dead) return; const p = this.hpPos(e, h), q = R3.project(p.x, p.y, 38), d = Math.hypot(q.sx - sx, q.sy - sy); if (d < bd) { bd = d; bi = i; } }); return bi; },
  command(w, target, amove, plan, hpi) {
    const sel = [...this.sel].filter(e => e.alive && !e.isStatic); if (!sel.length) return;
    if (target) { sel.forEach(e => { e.order = { type: 'attack', target, hp: hpi }; e.target = target; }); if (hpi != null) this.float(target, 'Target: ' + this.HP_KINDS[target.hps[hpi].k].toLowerCase(), '#ffcf6a'); this.fx.push({ k: 'ring', x: target.x, y: target.y, r: target.r + 8, t: 0.4, col: '#ff6a5a' }); SND.play('move'); return; }
    if (!plan) { const c = this.centroid(sel); const face = Math.hypot(w.x - c.x, w.y - c.y) > 30 ? Math.atan2(w.y - c.y, w.x - c.x) : (sel[0].order && sel[0].order.face != null ? sel[0].order.face : sel[0].ang || 0); plan = { cx: w.x, cy: w.y, face, width: null }; }
    if (!plan.slots || plan.slots.length !== sel.length) plan.slots = this.slots(sel, plan.cx, plan.cy, plan.face, plan.width);
    plan.slots.forEach(s => { const e = s.e; e.order = { type: 'move', x: s.x, y: s.y, amove, face: plan.face }; if (!amove) e.target = null; });
    this.fx.push({ k: 'ring', x: plan.cx, y: plan.cy, r: 16, t: 0.4, col: amove ? '#ff9a5a' : '#7fe08a' }); SND.play('move');
  },
  armAmove() { if (!this.sel.size) { UI.toast('Select units first.'); return; } this.amove = !this.amove; if (this.amove) UI.toast('Attack-move: click a spot. Units fight anything they meet on the way.'); UI.bHud(); },
  key(k, down, ev) {
    this.keys[k] = down; if (!down) return;
    if (k === ' ') { this.paused = !this.paused; UI.bHud(); }
    if (['q', 'e', 'r', 'f'].includes(k)) this.ability(k);
    if (k === 'x') this.armAmove();
    if (k === 'escape' && this.amove) { this.amove = false; UI.bHud(); }
    if (k === 'z') { const L = Object.keys(this.FORMS); this.setForm(L[(L.indexOf(this.form) + 1) % L.length]); }
    if (k === 'h') [...this.sel].forEach(e => e.order = { type: 'hold', x: e.x, y: e.y, face: e.order && e.order.face });
    if (ev && ev.ctrlKey && k === 'a') { ev.preventDefault(); this.ents.forEach(e => { if (e.alive && e.team === 'P' && !e.isStatic) this.sel.add(e); }); UI.bSel(); }
  },
  wheel(dy, sx, sy) { R3.zoomAt(dy, sx, sy); this.clampCam(); },
};
