'use strict';
// ===== Galaxy state, generation, simulation, AI and saves =====
let G = null;
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function wpick(obj) { const ks = Object.keys(obj); let tot = 0; ks.forEach(k => tot += obj[k].w || 1); let r = Math.random() * tot; for (const k of ks) { r -= obj[k].w || 1; if (r <= 0) return k; } return ks[0]; }
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function fac(id) { return G.factions[id]; }
function facColor(id) { if (id === -2) return '#c9b48a'; if (id === -1) return '#5b6680'; return G.factions[id].color; }
function facName(id) { if (id === -2) return 'Natives'; if (id === -1) return 'Unclaimed'; return G.factions[id].name; }
function unitName(k, owner) { const isG = !!GROUND[k]; if (owner === 0) return isG ? GROUND[k].name : SHIPS[k].name; return isG ? ENEMY_GROUND_NAMES[k] : ENEMY_SHIP_NAMES[k]; }
function rank() { let r = 0; RANKS.forEach((x, i) => { if (G.merit >= x.merit) r = i; }); return r; }
function cmdCap(owner) { return owner === 0 ? RANKS[rank()].cap : 40; }
function ucp(u) { return (GROUND[u.k] || SHIPS[u.k]).cp; }
function fleetCP(f) { return f.units.reduce((s, u) => s + ucp(u), 0); }
function hasTech(id, owner = 0) { return owner === 0 ? !!G.techs[id] : true; }

// ---------- generation
function genName(r, used) {
  for (let i = 0; i < 50; i++) {
    let n = NAME_A[Math.floor(r() * NAME_A.length)] + NAME_B[Math.floor(r() * NAME_B.length)] + NAME_C[Math.floor(r() * NAME_C.length)];
    if (r() < 0.3) n += NAME_SUF[Math.floor(r() * NAME_SUF.length)];
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Planet ' + used.size;
}
function segX(a, b, c, d) { const o = (p, q, r) => Math.sign((q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y)); if (a === c || a === d || b === c || b === d) return false; return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }

function newGame(opts) {
  const seed = opts.seed || Math.floor(Math.random() * 1e9); const r = seeded(seed); const R = (a, b) => a + r() * (b - a);
  const N = clamp(opts.planets | 0, 10, 50), E = clamp(opts.enemies | 0, 1, 10); const diff = DIFFICULTY[opts.difficulty] || DIFFICULTY.officer;
  G = { v: 1, seed, commander: opts.commander || 'Commander', difficulty: opts.difficulty || 'officer', day: 0, acc: 0, speed: 1, credits: diff.start, rp: 0, techs: {}, researching: null, merit: 0,
    factions: [], planets: [], fleets: [], log: [], nextId: 1, over: null, started: Date.now(), stats: { won: 0, lost: 0, captured: 0, killed: 0 }, pending: [] };
  G.opts = { commander: opts.commander, planets: N, enemies: E, difficulty: opts.difficulty || 'officer', seed };
  G.factions.push({ id: 0, name: 'DnA Industries', short: 'DnA', color: PLAYER_COLOR, player: true, alive: true });
  const order = FACTIONS.map((f, i) => i).sort(() => r() - 0.5).slice(0, E);
  order.forEach(i => { const F = FACTIONS[i]; G.factions.push({ id: G.factions.length, name: F.name, short: F.short, color: F.color, trait: F.trait, credits: diff.start * diff.ai, alive: true, think: R(0, 3), war: R(10, 20) }); });
  G.pirateId = G.factions.length; G.factions.push({ id: G.pirateId, name: 'Haven Pirates', short: 'Pirates', color: '#b0563a', pirate: true, alive: true, credits: 0 });
  // place planets
  const W = Math.sqrt(N) * 230, H = W * 0.62; const pts = []; let tries = 0;
  while (pts.length < N && tries < 20000) { tries++; const p = { x: R(60, W - 60), y: R(60, H - 60) }; const md = tries > 8000 ? 90 : 140; if (pts.every(q => dist(p, q) > md)) pts.push(p); }
  const used = new Set(); const tk = Object.keys(PLANET_TYPES);
  pts.forEach((p, i) => {
    const type = tk[Math.floor(r() * tk.length)];
    G.planets.push({ id: i, name: genName(r, used), x: p.x, y: p.y, type, size: 2 + Math.floor(r() * 4), res: null, danger: 'none', owner: -1, lanes: [],
      st: { mine: 0, yard: 0, barracks: 0, defense: 0, lab: 0, bunker: 0, shield: 0 }, defHp: 1, garrison: [], queue: [], nat: null, fau: null, seen: false, hue: r(), ring: r() < 0.25, raid: R(30, 60) });
  });
  // lanes: minimum spanning tree + nearest extras without crossings
  const P = G.planets; const edges = [];
  const addEdge = (a, b) => { if (a.lanes.includes(b.id)) return; a.lanes.push(b.id); b.lanes.push(a.id); edges.push([a, b]); };
  const inT = new Set([0]);
  while (inT.size < P.length) { let best = null, bd = 1e9; inT.forEach(i => P.forEach(q => { if (!inT.has(q.id)) { const d = dist(P[i], q); if (d < bd) { bd = d; best = [P[i], q]; } } })); addEdge(best[0], best[1]); inT.add(best[1].id); }
  P.forEach(a => { const near = P.filter(b => b !== a).sort((x, y) => dist(a, x) - dist(a, y)).slice(0, 3); near.forEach(b => { if (a.lanes.length >= 4 || b.lanes.length >= 4) return; if (dist(a, b) > 330) return; if (edges.some(([c, d]) => segX(a, b, c, d))) return; if (r() < 0.75) addEdge(a, b); }); });
  // resources & dangers
  P.forEach(p => { p.res = wpick(RESOURCES); if (r() < 0.55) p.danger = wpick(DANGERS); });
  // wormholes
  P.filter(p => p.res === 'wormhole').forEach(p => { const far = P.filter(q => q !== p && !p.lanes.includes(q.id)).sort((a, b) => dist(p, b) - dist(p, a))[0]; if (far) { p.lanes.push(far.id); far.lanes.push(p.id); p.worm = far.id; far.worm = p.id; } });
  // starting positions: farthest point sampling
  const starts = [P[Math.floor(r() * N)]];
  while (starts.length < E + 1 && starts.length < N) { let best = null, bd = -1; P.forEach(p => { if (starts.includes(p)) return; const d = Math.min(...starts.map(s => hops(s.id, p.id))); const dd = d * 1000 + Math.min(...starts.map(s => dist(s, p))); if (dd > bd) { bd = dd; best = p; } }); starts.push(best); }
  starts.forEach((p, i) => {
    if (i >= G.factions.length - 1) return; p.owner = i; p.danger = 'none'; p.res = i === 0 ? 'alloy' : pick(['alloy', 'exchange', 'fertile', 'yards']);
    p.size = Math.max(p.size, 4); Object.assign(p.st, { mine: 1, yard: 1, barracks: 1, defense: 1, lab: i === 0 ? 1 : 0 }); p.capital = true; p.seen = i === 0;
    p.garrison = [gu('rifle'), gu('rifle'), gu('spotter')];
    const f = mkFleet(i, p.id); f.units.push(su('wasp'), su('wasp'), su('wasp'), su('firefly'), gu('rifle'), gu('rifle'), gu('medic'));
    if (i === 0) f.name = '1st Squadron';
    if (i > 0 && G.factions[i].trait === 'imperial') { const n = P.find(q => q.owner === -1 && p.lanes.includes(q.id)); if (n) { n.owner = i; n.st.defense = 2; n.st.bunker = 1; n.garrison = [gu('rifle'), gu('rifle')]; } }
  });
  // natives and fauna on everything else
  const nk = Object.keys(NATIVES), fk = Object.keys(FAUNA); const disp = () => { const x = r(); return x < 0.34 ? 'hostile' : x < 0.62 ? 'friendly' : 'passive'; };
  P.forEach(p => {
    if (p.owner === -1 && r() < 0.55) { p.nat = { kind: nk[Math.floor(r() * nk.length)], disp: disp(), n: 6 + Math.floor(r() * 10) }; p.owner = -2; if (r() < 0.3) p.st.bunker = 1; }
    if (r() < 0.65 || p.danger === 'predators') p.fau = { kind: fk[Math.floor(r() * fk.length)], disp: disp(), n: rint(...FAUNA[fk[Math.floor(r() * fk.length)]].pack) };
    if (p.fau && p.owner >= 0) p.fau.disp = p.fau.disp === 'hostile' ? 'passive' : p.fau.disp;
  });
  P.forEach(p => { if (p.res === 'fortress' && p.owner === -2) p.st.bunker = 2; });
  log(`Day 0. ${G.commander} takes command of the DnA Industries charter at ${P[starts[0].id].name}.`, 'good');
  log(`${E} rival power${E > 1 ? 's' : ''} contest this sector: ${G.factions.slice(1, E + 1).map(f => f.name).join(', ')}.`);
  updateVision(); return G;
}
function gu(k) { return { k, hp: 1, vet: 0, g: 1 }; }
function su(k) { return { k, hp: 1, vet: 0 }; }
function mkFleet(owner, at) { const f = { id: G.nextId++, owner, at, next: null, prog: 0, path: [], units: [], name: '' }; if (owner > 0) f.name = G.factions[owner].short + ' Fleet ' + f.id; else if (owner === 0) f.name = ordinal(G.fleets.filter(x => x.owner === 0).length + 1) + ' Squadron'; G.fleets.push(f); return f; }
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function hops(a, b) { if (a === b) return 0; const seen = new Map([[a, 0]]); const q = [a]; while (q.length) { const c = q.shift(); for (const n of G.planets[c].lanes) if (!seen.has(n)) { seen.set(n, seen.get(c) + 1); if (n === b) return seen.get(n); q.push(n); } } return 99; }
function pathTo(a, b, owner) {
  const prev = new Map([[a, -1]]); const q = [a];
  while (q.length) { const c = q.shift(); if (c === b) break; for (const n of G.planets[c].lanes) if (!prev.has(n)) { prev.set(n, c); q.push(n); } }
  if (!prev.has(b)) return null; const path = []; let c = b; while (c !== a) { path.unshift(c); c = prev.get(c); } return path;
}
function log(msg, type = '') { G.log.unshift({ d: Math.floor(G.day), msg, type }); if (G.log.length > 120) G.log.pop(); if (typeof UI !== 'undefined' && UI.onLog) UI.onLog(msg, type); }

// ---------- derived stats
function countRes(owner, res) { return G.planets.filter(p => p.owner === owner && p.res === res).length; }
function shipHpMul(owner) { let m = 1; if (owner === 0) { if (G.techs.hull1) m += 0.15; if (G.techs.hull2) m += 0.15; m += 0.05 * countRes(0, 'crystal'); } else if (owner > 0) { const t = fac(owner).trait; if (t === 'armored') m += 0.25; m += (DIFFICULTY[G.difficulty].ai - 1) * 0.3; } return m; }
function groundDmgMul(owner) { let m = 1; if (owner === 0) { if (G.techs.plasma1) m += 0.15; if (G.techs.plasma2) m += 0.15; } else if (owner > 0 && fac(owner).trait === 'militarist') m += 0.2; return m; }
function fleetSpeed(f) {
  let min = 999; f.units.forEach(u => { const d = SHIPS[u.k]; if (d) min = Math.min(min, d.spd); }); if (min === 999) min = 60;
  let s = 55 * (0.55 + 0.45 * Math.min(min, 125) / 125);
  if (f.owner === 0) { if (G.techs.lanes) s *= 1.3; s *= 1 + 0.1 * countRes(0, 'fuel'); } else if (f.owner > 0 && fac(f.owner).trait === 'smugglers') s *= 1.3;
  return s;
}
function unitPower(u, owner) { const d = SHIPS[u.k] || GROUND[u.k]; const per = GROUND[u.k] ? d.size : 1; return (d.hp * per * (d.dmg / d.rof)) ** 0.5 * u.hp * (1 + 0.25 * u.vet) / 4; }
function fleetPower(f) { return f.units.filter(u => !u.g).reduce((s, u) => s + unitPower(u, f.owner), 0); }
function groundPower(units, owner) { return units.filter(u => u.g).reduce((s, u) => s + unitPower(u, owner), 0) * (owner >= 0 ? groundDmgMul(owner) : 1); }
function defPower(p) { if (p.owner < 0 || !p.st.defense || p.defHp <= 0) return 0; let v = p.st.defense * 40 * p.defHp; if (p.res === 'fortress') v += 40; if (p.owner === 0 && G.techs.orbital) v *= 1.5; if (p.owner > 0 && fac(p.owner).trait === 'fortified') v *= 1.5; if (p.st.shield) v *= 1.4; return v; }
function nativePower(p) { let v = 0; if (p.nat) v += p.nat.n * 4; if (p.st.bunker && p.owner === -2) v += p.st.bunker * 20; return v; }
function faunaPower(p) { let v = 0; if (p.fau) { const u = FAUNA[p.fau.kind].unit; v += p.fau.n * Math.sqrt(u.hp * u.dmg / u.rof) / 4; } if (p.danger === 'predators') v += 60; return v; }
function surfacePower(p) { let v = groundPower(p.garrison, p.owner); if (p.owner >= 0) v += p.st.bunker * 25 * (p.st.shield ? 1.3 : 1); return v + (p.owner === -2 ? nativePower(p) : 0); }
function fleetsAt(pid, owner) { return G.fleets.filter(f => f.at === pid && f.next === null && (owner === undefined || f.owner === owner)); }

// ---------- vision
function updateVision() {
  const vis = new Set(); const add = (pid, r) => { const seen = new Map([[pid, 0]]); const q = [pid]; while (q.length) { const c = q.shift(); vis.add(c); if (seen.get(c) >= r) continue; for (const n of G.planets[c].lanes) if (!seen.has(n)) { seen.set(n, seen.get(c) + 1); q.push(n); } } };
  const base = G.techs.survey ? 2 : 1;
  G.planets.forEach(p => { if (p.owner === 0) add(p.id, p.res === 'array' ? 3 : base); });
  G.fleets.forEach(f => { if (f.owner !== 0) return; const r = f.units.some(u => u.k === 'firefly') ? 2 : 1; add(f.at, r); if (f.next !== null) add(f.next, 0); });
  G.vis = vis; vis.forEach(id => G.planets[id].seen = true);
}
function visible(pid) { return G.vis && G.vis.has(pid); }

// ---------- economy
function planetIncome(p) {
  if (p.owner < 0) return 0; let v = 8 + p.size * 2 + p.st.mine * 15 * (p.owner === 0 && G.techs.mining ? 1.3 : 1);
  if (p.res === 'alloy') v += 30; if (p.res === 'exchange') v += 50; if (p.nat && p.nat.disp === 'friendly' && p.owner === 0) v += 10;
  if (p.danger === 'plague') v *= 0.5; if (blockaded(p)) v = 0; return Math.round(v);
}
function planetResearch(p) { if (p.owner !== 0) return 0; let v = p.st.lab * 2 + (p.capital ? 1 : 0); if (p.res === 'relics') v += 4; if (p.res === 'exotic') v += 2; return v; }
function blockaded(p) { return G.fleets.some(f => f.at === p.id && f.next === null && f.owner !== p.owner && f.units.some(u => !u.g)); }
function income(owner) { return G.planets.filter(p => p.owner === owner).reduce((s, p) => s + planetIncome(p), 0); }
function researchRate() { return G.planets.reduce((s, p) => s + planetResearch(p), 0); }
function unitCost(k, p, owner) {
  const d = SHIPS[k] || GROUND[k]; let c = d.cost;
  if (SHIPS[k] && p.res === 'yards') c *= 0.75; if (GROUND[k] && p.res === 'fertile') c *= 0.75;
  if (owner > 0) { const t = fac(owner).trait; if (t === 'raiders' && SHIPS[k] && d.cp <= 1) c *= 0.75; if (t === 'swarm' && GROUND[k]) c *= 0.65; }
  return Math.round(c);
}
function structCost(k, p) { const lvl = p.st[k]; return STRUCTS[k].cost[lvl]; }
function usedSlots(p) { return Object.keys(p.st).filter(k => p.st[k] > 0).length + p.queue.filter(q => q.type === 's' && p.st[q.k] === 0).length; }
function canBuildStruct(p, k) {
  const s = STRUCTS[k]; if (p.st[k] >= s.max) return 'Max level'; if (p.queue.some(q => q.type === 's' && q.k === k)) return 'In progress';
  if (p.st[k] === 0 && usedSlots(p) >= p.size + 1) return 'No free slots'; return null;
}
function canBuildUnit(p, k, owner = 0) {
  if (SHIPS[k]) { const d = SHIPS[k]; if (p.st.yard < d.yard) return 'Needs Shipyard ' + d.yard; if (d.tech && !hasTech(d.tech, owner)) return 'Needs research'; if (k === 'monarch' && owner === 0 && countRes(0, 'exotic') === 0) return 'Needs an Exotic Matter world'; }
  else { const d = GROUND[k]; if (p.st.barracks < d.barracks) return 'Needs Barracks ' + d.barracks; if (d.tech && !hasTech(d.tech, owner)) return 'Needs research'; }
  if (p.queue.length >= 6) return 'Queue full'; return null;
}
function queueStruct(p, k, owner = 0) {
  const c = structCost(k, p); const err = canBuildStruct(p, k); if (err) return err;
  if (owner === 0) { if (G.credits < c) return 'Not enough credits'; G.credits -= c; } else { if (fac(owner).credits < c) return 'no'; fac(owner).credits -= c; }
  const days = STRUCTS[k].days[p.st[k]]; p.queue.push({ type: 's', k, t: 0, total: days, cost: c }); return null;
}
function queueUnit(p, k, owner = 0) {
  const c = unitCost(k, p, owner); const err = canBuildUnit(p, k, owner); if (err) return err;
  if (owner === 0) { if (G.credits < c) return 'Not enough credits'; G.credits -= c; } else { if (fac(owner).credits < c) return 'no'; fac(owner).credits -= c; }
  let days = (SHIPS[k] || GROUND[k]).build; if (SHIPS[k] && p.res === 'yards') days *= 0.7;
  p.queue.push({ type: SHIPS[k] ? 'ship' : 'g', k, t: 0, total: days, cost: c }); return null;
}
function cancelQueue(p, i) { const q = p.queue[i]; if (!q) return; if (p.owner === 0) G.credits += Math.round(q.cost * (q.t > 0 ? 0.75 : 1)); p.queue.splice(i, 1); }

// ---------- main update
function gameUpdate(dt) {
  if (!G || G.over || G.paused || UI.blocking()) return;
  const dd = dt * G.speed / DAY_SECONDS; G.acc += dd; G.day += dd;
  moveFleets(dd);
  while (G.acc >= 1) { G.acc -= 1; dailyTick(); }
}
function moveFleets(dd) {
  for (const f of G.fleets.slice()) {
    if (f.next === null) continue; const a = G.planets[f.at], b = G.planets[f.next];
    const len = Math.max(30, a.worm === b.id ? 120 : dist(a, b)); f.prog += fleetSpeed(f) * dd / len;
    if (f.prog >= 1) { f.at = f.next; f.next = null; f.prog = 0; arrive(f, b); }
  }
}
function orderMove(f, target) {
  if (f.next !== null) { if (target === f.next) { f.path = []; return true; } const p = pathTo(f.next, target); if (!p) return false; f.path = p; return true; }
  if (f.at === target) return false; const p = pathTo(f.at, target); if (!p) return false;
  f.next = p.shift(); f.path = p; f.prog = 0; if (f.owner === 0) SND.play('warp', 0.5); return true;
}
function stopHere(f, p) { f.path = []; }
function arrive(f, p) {
  if (f.owner === 0) updateVision();
  const hostileFleets = fleetsAt(p.id).filter(o => o.owner !== f.owner && o.units.some(u => !u.g));
  const enemyPlanet = p.owner >= 0 && p.owner !== f.owner;
  if (hostileFleets.length || enemyPlanet || (p.owner === -2 && f.path.length === 0)) f.path = [];
  if (f.path.length) { f.next = f.path.shift(); f.prog = 0; return; }
  // merge with friendly idle fleet (AI only; player keeps fleets separate unless they merge)
  if (f.owner > 0) { const m = fleetsAt(p.id, f.owner).find(o => o !== f); if (m && fleetCP(m) + fleetCP(f) <= cmdCap(f.owner)) { m.units.push(...f.units); f.units = []; removeFleet(f); f = m; } }
  checkContest(p);
  if (f.owner === 0 && G.fleets.includes(f)) {
    if (p.owner === -1 && !hostileFleets.length && f.units.some(u => u.g)) { const hf = p.fau && p.fau.disp === 'hostile'; if (!hf) claimPlanet(p, 0, f); }
    if (p.owner === -1 && !p.everVisited) { p.everVisited = 1; UI.toast(`${f.name} arrived at ${p.name}.`); }
  }
}
function removeFleet(f) { const i = G.fleets.indexOf(f); if (i >= 0) G.fleets.splice(i, 1); if (UI.selFleet === f) UI.selFleet = null; }

// Battles: find contested planets
function checkContest(p) {
  const fl = fleetsAt(p.id).filter(f => f.units.some(u => !u.g)); const owners = [...new Set(fl.map(f => f.owner))];
  let a = null, d = null;
  if (owners.length >= 2) { d = owners.includes(p.owner) ? p.owner : owners[0]; a = owners.find(o => o !== d); }
  else if (owners.length === 1 && p.owner >= 0 && p.owner !== owners[0] && defPower(p) > 0) { a = owners[0]; d = p.owner; }
  if (a === null) return false;
  if (G.pending.some(b => b.pid === p.id)) return true;
  if (a === 0 || d === 0) { G.pending.push({ kind: 'space', pid: p.id, att: a, def: d }); G.paused = false; SND.play('alert'); }
  else autoSpace(p, a, d);
  return true;
}
function spaceSide(p, owner) { const fl = fleetsAt(p.id, owner); const units = []; fl.forEach(f => f.units.forEach(u => { if (!u.g) units.push({ u, f }); })); return { fl, units, def: p.owner === owner ? defPower(p) : 0 }; }
// generic auto resolve on unit lists. returns true if side A wins
function resolveLists(A, B, defA, defB, ownerA, ownerB) {
  const pw = (L, def, o) => L.reduce((s, x) => s + (x.u.hp > 0 ? unitPower(x.u, o) : 0), 0) + def.v;
  const dA = { v: defA }, dB = { v: defB };
  for (let round = 0; round < 30; round++) {
    const pa = pw(A, dA, ownerA), pb = pw(B, dB, ownerB); if (pa <= 0.01 || pb <= 0.01) break;
    const hitA = pb * rnd(0.12, 0.2), hitB = pa * rnd(0.12, 0.2);
    applyHits(A, dA, hitA, ownerA); applyHits(B, dB, hitB, ownerB);
  }
  const pa = pw(A, dA, ownerA), pb = pw(B, dB, ownerB); return { aWin: pa >= pb, defA: dA.v, defB: dB.v, pa, pb };
}
function applyHits(L, d, dmg, owner) {
  const alive = L.filter(x => x.u.hp > 0); const tot = alive.length + (d.v > 0 ? 2 : 0); if (!tot) return;
  for (let i = 0; i < 4; i++) { const share = dmg / 4; const k = Math.floor(Math.random() * tot);
    if (k >= alive.length) { d.v = Math.max(0, d.v - share * 0.8); continue; }
    const x = alive[k]; const full = unitPower({ ...x.u, hp: 1 }, owner) * 1.6; x.u.hp -= share / Math.max(1, full); }
}
function autoSpace(p, a, d) {
  const A = spaceSide(p, a), D = spaceSide(p, d); const res = resolveLists(A.units, D.units, 0, D.def, a, d);
  finishSpace(p, a, d, A, D, res.aWin, res.defB, true);
}
function finishSpace(p, a, d, A, D, aWin, defLeft, auto) {
  const killedVal = { a: 0, d: 0 };
  const clean = (side, key) => side.fl.forEach(f => { f.units = f.units.filter(u => { if (u.g) return true; if (u.hp > 0.02) return true; killedVal[key] += (SHIPS[u.k].cost); return false; }); });
  clean(A, 'a'); clean(D, 'd');
  if (p.owner === d && D.def > 0) p.defHp = clamp(D.def > 0 ? defLeft / D.def * p.defHp : 0, 0, 1);
  // loser's fleets: destroyed ground units in transport if no ships left; retreat survivors
  const loserSide = aWin ? D : A, loser = aWin ? d : a, winner = aWin ? a : d;
  loserSide.fl.forEach(f => { if (!f.units.some(u => !u.g)) { f.units = []; } else retreat(f); });
  [A, D].forEach(s => s.fl.forEach(f => { f.units.forEach(u => { if (!u.g && u.hp > 0 && (!window.__fought || window.__fought.has(u))) u.vet = Math.min(1, u.vet + 0.5); }); if (!f.units.length) removeFleet(f); }));
  if (a === 0 || d === 0) {
    const won = winner === 0; const kv = won ? (a === 0 ? killedVal.d : killedVal.a) : (a === 0 ? killedVal.d : killedVal.a);
    if (won) { G.stats.won++; addMerit(Math.round(10 + kv / 20)); log(`Victory over ${facName(loser)} in orbit of ${p.name}.`, 'good'); }
    else { G.stats.lost++; log(`Defeat in orbit of ${p.name} against ${facName(winner)}.`, 'bad'); }
    G.stats.killed += Math.round(a === 0 ? killedVal.d : killedVal.a) > 0 ? 1 : 0;
  }
  updateVision();
  if (winner !== 0 && winner > 0) aiAfterSpace(p, winner);
}
function retreat(f) {
  const own = G.planets.filter(q => q.owner === f.owner); if (!own.length) { f.units = []; return; }
  const near = own.sort((x, y) => hops(f.at, x.id) - hops(f.at, y.id))[0]; if (near.id === f.at) return; orderMove(f, near.id);
  if (f.owner === 0) log(`${f.name} retreats toward ${near.name}.`, 'warn');
}
function addMerit(v) { const r0 = rank(); G.merit += v; const r1 = rank(); if (r1 > r0) { log(`Promoted to ${RANKS[r1].g} ${RANKS[r1].t}. Fleet command cap is now ${RANKS[r1].cap}.`, 'good'); SND.play('promote'); UI.promo(r1); } }

// ---------- ground (auto)
function autoGround(p, att, attUnits) {
  // attUnits: list of {u,f}
  const def = p.garrison.map(u => ({ u })); let defBonus = 0;
  if (p.owner >= 0) defBonus += p.st.bunker * 25 * (p.st.shield ? 1.3 : 1) * (p.res === 'fortress' ? 1.3 : 1);
  const natFights = p.nat && (att === 0 ? p.nat.disp === 'hostile' : (p.nat.disp !== 'passive' || p.owner === -2)); if (natFights) defBonus += p.nat.n * 4;
  if (p.owner === -2 && p.st.bunker) defBonus += p.st.bunker * 20;
  const fauna = faunaPower(p) * (p.fau && p.fau.disp === 'hostile' ? 0.5 : 0) + (p.danger === 'predators' ? 30 : 0);
  if (fauna) applyHits(attUnits, { v: 0 }, fauna * 0.6, att);
  const res = resolveLists(attUnits, def, 0, defBonus, att, p.owner);
  attUnits.forEach(x => { if (x.u.hp <= 0.05) x.f.units.splice(x.f.units.indexOf(x.u), 1); });
  p.garrison = p.garrison.filter(u => u.hp > 0.05);
  if (res.aWin) {
    const survivors = attUnits.filter(x => x.u.hp > 0.05); survivors.forEach(x => { const i = x.f.units.indexOf(x.u); if (i >= 0) x.f.units.splice(i, 1); x.u.vet = 1; });
    if (p.nat && natFights) p.nat = null;
    claimPlanet(p, att, null, survivors.map(x => x.u)); return true;
  }
  if (p.nat && natFights) p.nat.n = Math.max(2, Math.round(p.nat.n * clamp(res.defB / Math.max(1, defBonus), 0.3, 1)));
  return false;
}
function claimPlanet(p, owner, fleet, garrisonUnits) {
  const prev = p.owner; p.owner = owner; p.queue = []; p.defHp = 1;
  if (garrisonUnits) p.garrison = garrisonUnits; else if (fleet) { const g = fleet.units.filter(u => u.g); if (g.length) { const one = g[0]; fleet.units.splice(fleet.units.indexOf(one), 1); p.garrison = [one]; } }
  if (prev >= 0) { p.st.defense = Math.max(0, p.st.defense - 1); p.st.yard = Math.max(0, p.st.yard - 1); if (fac(prev).alive) checkAlive(prev); }
  if (p.capital && prev >= 0) p.capital = prev === owner;
  if (owner === 0) { G.stats.captured++; addMerit(40 + (prev > 0 ? 30 : 0)); log(`${p.name} is now a DnA Industries holding. ${RESOURCES[p.res].name}: ${RESOURCES[p.res].desc}`, 'good'); SND.play('capture'); }
  else if (prev === 0) { log(`${p.name} has fallen to ${facName(owner)}.`, 'bad'); SND.play('lose'); }
  else if (owner > 0 && fac(owner).trait === 'plunder') fac(owner).credits += 250;
  if (fleet && !fleet.units.length) removeFleet(fleet);
  updateVision(); checkGameOver();
}
function checkAlive(o) { const F = fac(o); if (F.pirate) return; const alive = G.planets.some(p => p.owner === o); if (!alive && F.alive && o !== 0) { F.alive = false; G.fleets.filter(f => f.owner === o).forEach(f => f.units = []); G.fleets = G.fleets.filter(f => f.units.length); log(`${F.name} has been driven out of the sector.`, 'good'); addMerit(150); } }
function checkGameOver() {
  if (G.over) return; if (!G.planets.some(p => p.owner === 0)) { G.over = 'defeat'; UI.gameOver(false); return; }
  if (!G.planets.some(p => p.owner === 0 && p.capital)) { G.over = 'defeat'; UI.gameOver(false, 'capital'); return; } // losing the home world ends the campaign
  if (G.factions.every(f => f.player || f.pirate || !f.alive)) { G.over = 'victory'; UI.gameOver(true); }
}

// ---------- daily
function dailyTick() {
  const pl = G.planets;
  G.credits += income(0);
  // research
  if (G.researching) { G.rp += researchRate(); const t = TECHS.find(x => x.id === G.researching); if (G.rp >= t.cost) { G.rp -= t.cost; G.techs[t.id] = 1; G.researching = null; log(`Development completed: ${t.name}.`, 'good'); SND.play('research'); if (t.id === 'survey') updateVision(); UI.dirty = true; } }
  else G.rp = Math.min(G.rp + researchRate(), 9999);
  // AI income
  G.factions.forEach(F => { if (F.player || F.pirate || !F.alive) return; let inc = income(F.id) * DIFFICULTY[G.difficulty].ai; if (F.trait === 'rich') inc *= 1.3; F.credits += inc + 6; });
  pl.forEach(p => {
    // queues
    if (p.queue.length && p.owner >= 0) { const q = p.queue[0]; q.t += 1; if (q.t >= q.total) { p.queue.shift(); completeBuild(p, q); } }
    // repair / refill
    if (p.owner >= 0 && !blockaded(p)) { p.defHp = Math.min(1, p.defHp + 0.1);
      fleetsAt(p.id, p.owner).forEach(f => f.units.forEach(u => { if (!u.g && p.st.yard) u.hp = Math.min(1, u.hp + 0.08 + 0.02 * p.st.yard); if (u.g && p.st.barracks) u.hp = Math.min(1, u.hp + (p.res === 'fertile' ? 0.2 : 0.08)); }));
      p.garrison.forEach(u => { u.hp = Math.min(1, u.hp + (p.st.barracks ? 0.1 : 0.03)); if (p.danger === 'radiation') u.hp = Math.max(0.3, u.hp - 0.05); });
      if (p.owner > 0 && fac(p.owner).trait === 'machines') fleetsAt(p.id, p.owner).forEach(f => f.units.forEach(u => u.hp = Math.min(1, u.hp + 0.1)));
    }
    if (p.danger === 'ionstorm') fleetsAt(p.id).forEach(f => f.units.forEach(u => { if (!u.g) u.hp = Math.max(0.15, u.hp - 0.03); }));
    if (p.fau && p.fau.n < 8 && Math.random() < 0.03) p.fau.n++;
    // pirate haven raids
    if (p.danger === 'haven' && p.owner >= 0) { p.raid -= 1; if (p.raid <= 0) { p.raid = rnd(40, 70); pirateRaid(p); } }
  });
  // AI thinking
  G.factions.forEach(F => { if (F.player || F.pirate || !F.alive) return; F.think -= 1; if (F.think <= 0) { F.think = 3; aiThink(F); } });
  // expire pirate fleets that have nothing to do
  G.fleets.filter(f => f.owner === G.pirateId && f.next === null && !G.pending.some(b => b.pid === f.at)).forEach(f => { f.life = (f.life || 0) + 1; if (f.life > 4) f.units = []; });
  G.fleets = G.fleets.filter(f => f.units.length || f.next !== null);
  // contested re-check
  pl.forEach(p => checkContest(p));
  // auto save
  const ai = UI.settings.autosave; if (!G.over && ai > 0 && Math.floor(G.day) % ai === 0 && Math.floor(G.day) > 0) saveGame('auto');
  updateVision(); UI.dirty = true;
}
function completeBuild(p, q) {
  if (q.type === 's') { p.st[q.k]++; if (p.owner === 0) { log(`${STRUCTS[q.k].name} ${p.st[q.k] > 1 ? 'level ' + p.st[q.k] + ' ' : ''}completed at ${p.name}.`); SND.play('build'); } return; }
  if (q.type === 'g') { p.garrison.push(gu(q.k)); if (p.owner === 0) { log(`${GROUND[q.k].name} ready at ${p.name}.`); SND.play('build', 0.6); } return; }
  let f = fleetsAt(p.id, p.owner).find(x => fleetCP(x) + SHIPS[q.k].cp <= cmdCap(p.owner) && (p.owner !== 0 || x.home === p.id || true));
  if (!f) { f = mkFleet(p.owner, p.id); f.home = p.id; }
  f.units.push(su(q.k)); if (p.owner === 0) { log(`${SHIPS[q.k].name} launched at ${p.name} and joined ${f.name}.`); SND.play('build', 0.6); }
}
function pirateRaid(p) {
  const strength = 2 + Math.floor(G.day / 40); const f = mkFleet(G.pirateId, p.id); f.name = 'Pirate Band';
  for (let i = 0; i < strength; i++) f.units.push(su(pick(['wasp', 'wasp', 'hornet', 'firefly', G.day > 120 ? 'tarantula' : 'wasp'])));
  if (p.owner === 0) log(`Pirates from the haven are raiding ${p.name}!`, 'bad');
  checkContest(p);
}

// ---------- AI
function aiThink(F) {
  const o = F.id; const mine = G.planets.filter(p => p.owner === o); if (!mine.length) return; const diff = DIFFICULTY[G.difficulty];
  // build economy and units
  let ships = 0, troops = 0; G.fleets.forEach(f => { if (f.owner === o) f.units.forEach(u => u.g ? troops++ : ships++); }); mine.forEach(p => { troops += p.garrison.length; p.queue.forEach(q => q.type === 'g' ? troops++ : q.type === 'ship' ? ships++ : 0); });
  mine.forEach(p => {
    const wants = [];
    if (!p.st.yard && (p.capital || mine.filter(q => q.st.yard).length < 1 + mine.length / 2 || F.credits > 3000)) wants.push('yard');
    if (p.st.mine < 3) wants.push('mine'); if (!p.st.barracks) wants.push('barracks'); if (p.st.defense < 1 + (p.capital ? 1 : 0) + (F.trait === 'fortified' ? 1 : 0)) wants.push('defense');
    if (G.day > 50 && p.st.yard && p.st.yard < 5 && (p.capital || Math.random() < 0.3)) wants.push('yard');
    if (G.day > 35 && p.st.barracks && p.st.barracks < 3 && p.capital) wants.push('barracks'); if (!p.st.bunker && Math.random() < 0.5) wants.push('bunker');
    if (!p.queue.some(q => q.type === 's') && wants.length && Math.random() < 0.6) { const k = pick(wants); const c = STRUCTS[k].cost[p.st[k]]; if (c && F.credits > c + 100 && !canBuildStruct(p, k)) queueStruct(p, k, o); }
    for (let guard = 0; guard < 4 && p.queue.length < 4; guard++) {
      const wantGround = p.st.barracks && (troops < ships * 0.9 || !p.st.yard);
      if (wantGround) { const opts = Object.keys(GROUND).filter(k => GROUND[k].barracks <= p.st.barracks && k !== 'medic'); const k = pick(opts); if (F.credits < unitCost(k, p, o) + 30 || queueUnit(p, k, o)) break; troops++; }
      else if (p.st.yard) { const opts = Object.keys(SHIPS).filter(k => SHIPS[k].yard <= p.st.yard && k !== 'monarch' && unitCost(k, p, o) < F.credits * 0.6); if (!opts.length) break; const k = Math.random() < (F.credits > 2500 ? 0.85 : 0.5) ? opts[opts.length - 1] : pick(opts); if (queueUnit(p, k, o)) break; ships++; }
      else break;
    }
  });
  // military
  const myFleets = G.fleets.filter(f => f.owner === o && f.next === null);
  myFleets.forEach(f => {
    const p = G.planets[f.at]; if (p.owner !== o) return; // only stage from own planets
    // load ground troops
    while (p.garrison.length > 1 && f.units.filter(u => u.g).length < 10 && fleetCP(f) < cmdCap(o)) f.units.push(p.garrison.pop());
    const fp = fleetPower(f), gp = groundPower(f.units, o); if (fp < 8) return;
    const aggro = diff.aggro * (F.trait === 'raiders' || F.trait === 'militarist' ? 1.3 : 1) * (F.trait === 'fortified' ? 0.7 : 1) * (G.day < 25 ? 0.4 : 1);
    if (Math.random() > 0.6 * aggro) return;
    let best = null, bs = 0;
    G.planets.forEach(t => {
      if (t.owner === o) return; const h = hops(p.id, t.id); if (h > 3) return;
      const route = pathTo(p.id, t.id); if (!route || route.slice(0, -1).some(id => { const q = G.planets[id]; return q.owner >= 0 && q.owner !== o; })) return;
      const sp = fleetsAt(t.id).filter(x => x.owner !== o).reduce((s, x) => s + fleetPower(x), 0) + defPower(t);
      const gd = surfacePower(t) + faunaPower(t) * 0.3;
      if (fp < sp * 1.25 / aggro || gp < gd * 1.05 || (fp < 30 && sp > 0)) return;
      let val = 10 + t.size * 3 + (t.res === 'exchange' || t.res === 'alloy' ? 15 : 5) + (t.owner === 0 ? 12 * aggro : 0) + (t.owner > 0 ? 6 : 0) - h * 6 - (t.danger !== 'none' ? 6 : 0);
      if (val > bs) { bs = val; best = t; }
    });
    if (best) { orderMove(f, best.id); if (best.owner === 0 && visible(best.id)) { log(`${F.name} fleet sighted moving on ${best.name}!`, 'bad'); SND.play('alert', 0.6); } }
  });
  // fleets sitting at targets (not own planet) try ground assault
  G.fleets.filter(f => f.owner === o && f.next === null && G.planets[f.at].owner !== o).forEach(f => aiAfterSpace(G.planets[f.at], o));
}
function aiAfterSpace(p, o) {
  if (p.owner === o) return; const f = fleetsAt(p.id, o)[0]; if (!f) return;
  if (G.pending.some(b => b.pid === p.id)) return;
  if (fleetsAt(p.id).some(x => x.owner !== o && x.units.some(u => !u.g))) return;
  if (p.owner >= 0 && defPower(p) > 0) return;
  const troops = []; fleetsAt(p.id, o).forEach(ff => ff.units.forEach(u => { if (u.g) troops.push({ u, f: ff }); }));
  if (!troops.length) { if (p.owner !== 0) retreat(f); return; }
  if (p.owner === 0) { G.pending.push({ kind: 'ground', pid: p.id, att: o, def: 0 }); SND.play('alert'); log(`${facName(o)} troops are landing on ${p.name}!`, 'bad'); return; }
  if (p.owner === -1 && !(p.fau && p.fau.disp === 'hostile')) { claimPlanet(p, o, f); return; }
  autoGround(p, o, troops);
  fleetsAt(p.id, o).forEach(ff => { if (!ff.units.length) removeFleet(ff); });
}

// ---------- native diplomacy
function aidCost(p) { return Math.round(150 * (G.techs.xeno ? 0.6 : 1)); }
function annexCost(p) { return Math.round((250 + (p.nat ? p.nat.n * 15 : 0)) * (G.techs.xeno ? 0.6 : 1)); }
function canDiplo(p) { return p.nat && (fleetsAt(p.id, 0).length || p.owner === 0 || p.lanes.some(id => G.planets[id].owner === 0)); }
function sendAid(p) {
  const c = aidCost(p); if (G.credits < c) return 'Not enough credits'; G.credits -= c;
  const was = p.nat.disp; p.nat.disp = was === 'hostile' ? 'passive' : 'friendly'; if (p.fau && p.fau.disp === 'passive' && Math.random() < 0.5) p.fau.disp = 'friendly';
  log(`Aid delivered to the ${NATIVES[p.nat.kind].name} of ${p.name}. They are now ${p.nat.disp}.`, 'good'); addMerit(5); SND.play('heal'); return null;
}
function annex(p) {
  const c = annexCost(p); if (G.credits < c) return 'Not enough credits'; if (p.nat.disp !== 'friendly') return 'They must be friendly';
  G.credits -= c; addMerit(10); p.owner = -1; claimPlanet(p, 0, null, []); p.nat.disp = 'friendly'; log(`The ${NATIVES[p.nat.kind].name} of ${p.name} joined the Company peacefully.`, 'good'); return null;
}
function terraform(p) { if (G.credits < 800) return 'Not enough credits'; G.credits -= 800; log(`Terraforming rigs neutralized the ${DANGERS[p.danger].name} on ${p.name}.`, 'good'); p.danger = 'none'; SND.play('build'); return null; }

// ---------- saves
const SAVE_KEY = 'dnafd_save_';
function saveGame(slot) {
  try { const data = JSON.stringify({ G: { ...G, vis: undefined, pending: [] }, meta: { commander: G.commander, day: Math.floor(G.day), planets: G.planets.filter(p => p.owner === 0).length, total: G.planets.length, rank: RANKS[rank()].t, at: Date.now() } });
    localStorage.setItem(SAVE_KEY + slot, data); if (slot !== 'auto') log(`Game saved to slot ${slot}.`); return true; } catch (e) { console.error(e); return false; }
}
function loadGame(slot) { const s = localStorage.getItem(SAVE_KEY + slot); if (!s) return false; return loadData(JSON.parse(s)); }
function loadData(d) { G = d.G; G.pending = []; G.paused = false; G.over = null; updateVision(); return true; }
function saveMeta(slot) { const s = localStorage.getItem(SAVE_KEY + slot); if (!s) return null; try { return JSON.parse(s).meta; } catch (e) { return null; } }
function exportSave() { return JSON.stringify({ G: { ...G, vis: undefined, pending: [] }, meta: { commander: G.commander, day: Math.floor(G.day) } }); }
