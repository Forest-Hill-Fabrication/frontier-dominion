'use strict';
// ===== Battle renderer =====
const SHAPES = {
  dart: [[1.2, 0], [-0.8, 0.45], [-0.4, 0], [-0.8, -0.45]],
  fighter: [[1.2, 0], [0.2, 0.25], [-0.3, 0.95], [-0.7, 0.9], [-0.5, 0.2], [-0.9, 0], [-0.5, -0.2], [-0.7, -0.9], [-0.3, -0.95], [0.2, -0.25]],
  heavy: [[1.1, 0], [0.4, 0.35], [0.1, 0.9], [-0.8, 0.9], [-0.6, 0.3], [-0.9, 0], [-0.6, -0.3], [-0.8, -0.9], [0.1, -0.9], [0.4, -0.35]],
  gunboat: [[1.1, 0], [0.6, 0.5], [-0.6, 0.6], [-1, 0.3], [-1, -0.3], [-0.6, -0.6], [0.6, -0.5]],
  frigate: [[1.2, 0], [0.8, 0.22], [0.1, 0.3], [-0.3, 0.6], [-0.8, 0.6], [-1, 0.25], [-1, -0.25], [-0.8, -0.6], [-0.3, -0.6], [0.1, -0.3], [0.8, -0.22]],
  destroyer: [[1.25, 0], [0.2, 0.42], [-0.9, 0.5], [-1.05, 0.2], [-1.05, -0.2], [-0.9, -0.5], [0.2, -0.42]],
  carrier: [[1.1, 0.15], [1.1, -0.15], [0.6, -0.5], [-1, -0.5], [-1.1, -0.2], [-1.1, 0.2], [-1, 0.5], [0.6, 0.5]],
};
function drawPoly(ctx, pts, r) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r)); ctx.closePath(); }

function drawBattle(ctx, cv, dt) {
  const b = B; R3.frame(b, dt || 0.016);
  const W = cv.clientWidth, H = cv.clientHeight; const t = performance.now() / 1000;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, W, H);
  // health bars
  for (const e of b.ents) { if (!e.alive) continue; const sel = b.sel.has(e); if (!(e.hp < e.maxhp || sel)) continue; const p = R3.screenOf(e);
    if (p.sx < -30 || p.sy < -30 || p.sx > W + 30 || p.sy > H + 30) continue;
    const base = e.ship ? e.ship.size * 1.6 : e.isStatic ? 34 : e.behemoth ? 70 : 14; const w = Math.max(14, base * b.cam.z), h = e.ship && e.ship.size > 20 ? 4 : 3; const y = p.sy - (e.ship ? 22 : e.behemoth ? 50 : 18) * b.cam.z - 4;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(p.sx - w / 2 - 1, y - 1, w + 2, h + 2); const f = clamp(e.hp / e.maxhp, 0, 1); ctx.fillStyle = e.team === 'P' ? (f > 0.5 ? '#5fe07f' : f > 0.25 ? '#e8c547' : '#ff5a4a') : e.team === 'E' ? '#ff6a5a' : e.disp === 'friendly' ? '#6fc8ff' : e.disp === 'hostile' ? '#ff6a5a' : '#f0d060'; ctx.fillRect(p.sx - w / 2, y, w * f, h); }
  // capital ship hardpoints: engines (E), gun batteries (G), shield generator (S)
  if (b.kind === 'space') for (const e of b.ents) { if (!e.alive || !e.hps) continue; const ps = R3.screenOf(e); if (ps.sx < -60 || ps.sy < -60 || ps.sx > W + 60 || ps.sy > H + 60) continue;
    const aimed = [...b.sel].some(s => s.order && s.order.type === 'attack' && s.order.target === e) ? [...b.sel].find(s => s.order && s.order.target === e).order.hp : null;
    e.hps.forEach((h, i) => { const wp = b.hpHover === e && b.hpHoverI === i; const p0 = b.hpPos(e, h), p = R3.project(p0.x, p0.y, 38); const s = 9;
      ctx.globalAlpha = h.dead ? 0.45 : (e.team === 'P' && !b.sel.has(e) ? 0.55 : 0.95); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(p.sx - s, p.sy - s, s * 2, s * 2);
      ctx.strokeStyle = h.dead ? '#777' : aimed === i || wp ? '#ffcf6a' : e.team === 'P' ? '#5fe07f' : '#ff6a5a'; ctx.lineWidth = aimed === i || wp ? 2 : 1; ctx.strokeRect(p.sx - s, p.sy - s, s * 2, s * 2);
      ctx.fillStyle = h.dead ? '#888' : '#fff'; ctx.font = 'bold 10px Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(h.dead ? '×' : { eng: 'E', gun: 'G', shd: 'S' }[h.k], p.sx, p.sy + 0.5);
      if (!h.dead) { const f = clamp(h.hp / h.maxhp, 0, 1); ctx.fillStyle = f > 0.5 ? '#e8e0c0' : '#ff8a5a'; ctx.fillRect(p.sx - s, p.sy + s + 1, s * 2 * f, 2); } });
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic'; }
  // floating numbers and callouts
  for (const f of b.fx) { if (f.k !== 'num') continue; const p = R3.project(f.x, f.y, 26); ctx.globalAlpha = Math.min(1, f.t * 2); ctx.font = (f.big ? 'bold 16px ' : 'bold 12px ') + 'Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(f.txt, p.sx + 1, p.sy + 1); ctx.fillStyle = f.col; ctx.fillText(f.txt, p.sx, p.sy); ctx.globalAlpha = 1; }
  if (b.amove && b.mouse) { ctx.strokeStyle = '#ff9a5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.mouse.sx, b.mouse.sy, 12, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(b.mouse.sx - 16, b.mouse.sy); ctx.lineTo(b.mouse.sx + 16, b.mouse.sy); ctx.moveTo(b.mouse.sx, b.mouse.sy - 16); ctx.lineTo(b.mouse.sx, b.mouse.sy + 16); ctx.stroke(); }
  if (b.flare > 0) { ctx.fillStyle = `rgba(255,230,160,${0.3 * Math.min(1, b.flare)})`; ctx.fillRect(0, 0, W, H); }
  if (b.p.danger === 'radiation' && b.kind === 'ground') { ctx.fillStyle = 'rgba(160,255,80,.06)'; ctx.fillRect(0, 0, W, H); }
  if (b.rdrag && b.rdrag.live && b.rdrag.plan) { const pl = b.rdrag.plan, col = b.rdrag.amove ? '#ff9a5a' : '#7fe08a', hh = b.kind === 'space' ? 38 : 2; const a = R3.project(b.rdrag.w0.x, b.rdrag.w0.y, hh), z = R3.project(b.rdrag.w1.x, b.rdrag.w1.y, hh);
    ctx.strokeStyle = col; ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(z.sx, z.sy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    const fx = Math.cos(pl.face), fy = Math.sin(pl.face); pl.slots.forEach(s => { const p = R3.project(s.x, s.y, hh), q = R3.project(s.x + fx * 10, s.y + fy * 10, hh); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.sx, p.sy, 3.5, 0, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.sx, p.sy); ctx.lineTo(q.sx, q.sy); ctx.stroke(); });
    const m = R3.project(pl.cx + fx * 40, pl.cy + fy * 40, hh), c = R3.project(pl.cx, pl.cy, hh), ang = Math.atan2(m.sy - c.sy, m.sx - c.sx); ctx.fillStyle = col; ctx.save(); ctx.translate(m.sx, m.sy); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.restore(); }
  if (b.drag) { const d = b.drag; ctx.strokeStyle = '#7fe08a'; ctx.fillStyle = 'rgba(127,224,138,.08)'; ctx.lineWidth = 1; ctx.fillRect(d.sx, d.sy, d.ex - d.sx, d.ey - d.sy); ctx.strokeRect(d.sx, d.sy, d.ex - d.sx, d.ey - d.sy); }
  // minimap
  const mw = 210, mh = mw * b.H / b.W, mx = W - mw - 12, my = H - mh - 150; ctx.fillStyle = 'rgba(5,9,18,.85)'; ctx.fillRect(mx, my, mw, mh); ctx.strokeStyle = '#2b3d63'; ctx.lineWidth = 1; ctx.strokeRect(mx, my, mw, mh);
  if (b.rocks) { ctx.fillStyle = 'rgba(140,140,140,.35)'; b.rocks.forEach(r => { ctx.beginPath(); ctx.arc(mx + r.x / b.W * mw, my + r.y / b.H * mh, Math.max(1.5, r.r / b.W * mw), 0, 7); ctx.fill(); }); }
  b.ents.forEach(e => { if (!e.alive) return; ctx.fillStyle = e.team === 'P' ? '#5fe07f' : e.team === 'E' ? e.col : e.disp === 'hostile' ? '#ff6a5a' : e.disp === 'friendly' ? '#9fe0ff' : '#e0d48a'; const s = e.r > 15 ? 4 : 2; ctx.fillRect(mx + e.x / b.W * mw - s / 2, my + e.y / b.H * mh - s / 2, s, s); });
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip(); ctx.strokeStyle = '#fff'; ctx.beginPath(); R3.corners().forEach((c, i) => { const x = mx + c.x / b.W * mw, y = my + c.y / b.H * mh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke(); ctx.restore();
  B.mm = { x: mx, y: my, w: mw, h: mh };
}

function drawEnt(ctx, e, t) {
  const sel = B.sel.has(e); ctx.save(); ctx.translate(e.x, e.y);
  if (sel) { ctx.strokeStyle = '#7fe08a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, e.ship ? 0 : e.r * 0.4, e.r + 4, (e.r + 4) * (e.ship ? 1 : 0.6), 0, 0, 7); ctx.stroke(); }
  const passive = (e.team === 'N' || e.team === 'F') && e.disp;
  if (passive && B.kind === 'ground') { ctx.fillStyle = e.disp === 'hostile' || e.grudge.has('P') ? 'rgba(255,90,80,.5)' : e.disp === 'friendly' ? 'rgba(120,210,255,.5)' : 'rgba(240,220,120,.45)'; ctx.beginPath(); ctx.ellipse(0, e.r * 0.5, e.r + 2, (e.r + 2) * 0.45, 0, 0, 7); ctx.fill(); }
  if (e.ship) {
    ctx.rotate(e.ang); const r = e.r; const shp = SHAPES[e.ship.shape];
    if (e.moving || true) { ctx.fillStyle = e.team === 'P' ? 'rgba(120,255,170,.55)' : 'rgba(255,150,90,.55)'; const fl = 0.3 + Math.random() * 0.25; ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.18); ctx.lineTo(-r * (1.2 + fl), 0); ctx.lineTo(-r * 0.85, -r * 0.18); ctx.fill(); }
    drawPoly(ctx, shp, r); ctx.fillStyle = e.team === 'P' ? '#1d2a47' : '#241a1d'; ctx.fill(); ctx.strokeStyle = e.col; ctx.lineWidth = Math.max(1.2, r / 12); ctx.stroke();
    ctx.fillStyle = e.team === 'P' ? '#d9ab3f' : e.col; if (r > 14) { ctx.fillRect(-r * 0.5, -r * 0.06, r * 1.1, r * 0.12); } ctx.beginPath(); ctx.arc(r * 0.35, 0, Math.max(1.5, r * 0.12), 0, 7); ctx.fill();
    if (e.ship.shape === 'carrier') { ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(-r * 0.9, -r * 0.3, r * 1.6, r * 0.6); }
    if (e.buff > 0) { ctx.strokeStyle = 'rgba(160,224,255,.7)'; ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, 7); ctx.stroke(); }
    if (e.hitT > 0) { e.hitT -= 0.016; ctx.strokeStyle = 'rgba(140,200,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, 7); ctx.stroke(); }
    ctx.rotate(-e.ang);
  } else if (e.kind === 'platform') {
    ctx.rotate(t * 0.3); ctx.strokeStyle = e.col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 7); ctx.stroke(); ctx.fillStyle = '#1b2438'; ctx.beginPath(); ctx.arc(0, 0, e.r * 0.6, 0, 7); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = e.col; ctx.fillRect(e.r * 0.8, -3, 14, 6); }
    if (e.shield) { ctx.strokeStyle = 'rgba(120,200,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, e.r + 10, 0, 7); ctx.stroke(); }
  } else if (e.kind === 'bunker' || e.kind === 'sentry') {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-e.r + 3, -e.r + 5, e.r * 2, e.r * 2); ctx.fillStyle = e.look === 'nbunker' ? '#6a5236' : '#3a4256'; ctx.fillRect(-e.r, -e.r, e.r * 2, e.r * 2); ctx.strokeStyle = e.col; ctx.lineWidth = 2.5; ctx.strokeRect(-e.r, -e.r, e.r * 2, e.r * 2);
    const a = e.target && e.target.alive ? Math.atan2(e.target.y - e.y, e.target.x - e.x) : 0; ctx.rotate(a); ctx.fillStyle = '#c9d2e0'; ctx.fillRect(0, -2.5, e.r + 8, 5); ctx.rotate(-a);
  } else { ctx.save(); drawTrooper(ctx, e, t); ctx.restore(); }
  // health bar
  if (e.hp < e.maxhp || sel) { const w = Math.max(16, e.r * 2), h = e.r > 20 ? 4 : 3; const y = -(e.ship ? e.r + 10 : e.r + 12); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-w / 2, y, w, h); const f = clamp(e.hp / e.maxhp, 0, 1); ctx.fillStyle = f > 0.5 ? '#5fe07f' : f > 0.25 ? '#e8c547' : '#ff5a4a'; ctx.fillRect(-w / 2, y, w * f, h); }
  ctx.restore();
}
function drawTrooper(ctx, e, t) {
  const r = e.r; const a = e.ang || 0; const bob = e.moving ? Math.sin(t * 12 + e.id) * 1.2 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(1, r * 0.6, r, r * 0.45, 0, 0, 7); ctx.fill();
  ctx.translate(0, bob);
  const look = e.look;
  if (!look) { // Company or rival troops
    let body = e.col; if (e.team === 'P') body = e.vet >= 1 ? '#4f8a4a' : '#e8ecef';
    ctx.rotate(a); ctx.fillStyle = '#20242b'; ctx.fillRect(r * 0.2, -1.6, r * 1.5 * (e.kind === 'heavy' ? 1.3 : e.kind === 'spotter' ? 1.6 : 1), 3.2);
    ctx.rotate(-a);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.strokeStyle = e.team === 'P' ? '#3faa5c' : '#000'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = e.team === 'P' ? '#14203a' : '#1a1012'; ctx.save(); ctx.rotate(a); ctx.fillRect(r * 0.15, -r * 0.45, r * 0.6, r * 0.9); ctx.restore();
    if (e.kind === 'medic') { ctx.fillStyle = '#e0574c'; ctx.fillRect(-1.5, -r * 0.7, 3, r * 1.4); ctx.fillRect(-r * 0.7, -1.5, r * 1.4, 3); }
    if (e.kind === 'command' && e.lead) { ctx.fillStyle = '#d9ab3f'; ctx.beginPath(); ctx.arc(0, -r - 5, 3, 0, 7); ctx.fill(); }
    if (e.lead && e.team === 'P' && e.kind === 'rifle') { ctx.fillStyle = '#d9ab3f'; ctx.fillRect(-r * 0.9, -r * 0.9, 3, 3); }
  } else if (look === 'ssari') { ctx.fillStyle = e.col; ctx.beginPath(); ctx.ellipse(0, -2, r * 0.7, r * 1.3, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#2a4a40'; ctx.stroke(); ctx.rotate(a); ctx.strokeStyle = '#d8f0ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r * 1.8, 0); ctx.stroke(); }
  else if (look === 'drone') { ctx.rotate(t * 2); ctx.fillStyle = e.col; drawPoly(ctx, [[1, 0], [0, 1], [-1, 0], [0, -1]], r); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#e0f0ff'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, 7); ctx.fill(); }
  else if (look === 'mire') { ctx.fillStyle = e.col; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.2, r, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#2d3a20'; ctx.beginPath(); ctx.arc(r * 0.4, -r * 0.3, 2, 0, 7); ctx.arc(-r * 0.2, -r * 0.3, 2, 0, 7); ctx.fill(); }
  else if (look === 'human') { ctx.fillStyle = e.col; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.fillStyle = '#5a4630'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.55, 0, 7); ctx.fill(); ctx.rotate(a); ctx.fillStyle = '#222'; ctx.fillRect(r * 0.3, -1.3, r * 1.3, 2.6); }
  else if (look === 'hound') { ctx.rotate(a); ctx.fillStyle = e.col; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.65, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(r * 1.2, 0, r * 0.5, 0, 7); ctx.fill(); ctx.fillStyle = '#5a4a38'; for (let i = -1; i <= 1; i++) ctx.fillRect(i * r * 0.5 - 2, -r * 0.6, 4, r * 1.2); }
  else if (look === 'ray') { const fl = Math.sin(t * 6 + e.id) * 0.3; ctx.rotate(a); ctx.fillStyle = e.col; ctx.beginPath(); ctx.moveTo(r * 1.2, 0); ctx.lineTo(-r * 0.2, r * (1.4 + fl)); ctx.lineTo(-r * 0.6, 0); ctx.lineTo(-r * 0.2, -r * (1.4 + fl)); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#7a4a8a'; ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(-r * 1.8, 0); ctx.stroke(); }
  else if (look === 'crawler') { ctx.rotate(a); for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#d6f4fb' : e.col; ctx.beginPath(); ctx.ellipse(r * 0.6 - i * r * 0.6, 0, r * 0.55, r * 0.8, 0, 0, 7); ctx.fill(); } ctx.strokeStyle = '#5a8a98'; ctx.lineWidth = 1; ctx.stroke(); }
  else if (look === 'stalker') { ctx.rotate(a); ctx.fillStyle = e.col; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.5, r * 0.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#e8e27a'; ctx.beginPath(); ctx.arc(r * 1.1, -2, 1.6, 0, 7); ctx.arc(r * 1.1, 2, 1.6, 0, 7); ctx.fill(); }
  else if (look === 'behemoth') { ctx.rotate(a); ctx.fillStyle = e.col; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#3a2a1a'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-r + i * r * 0.32, -r * 0.3); ctx.lineTo(-r + i * r * 0.32 + 6, -r * 1.15); ctx.lineTo(-r + i * r * 0.32 + 12, -r * 0.3); ctx.fill(); } ctx.fillStyle = e.col; ctx.beginPath(); ctx.arc(r * 1.3, 0, r * 0.55, 0, 7); ctx.fill(); ctx.fillStyle = '#ff5a2a'; ctx.beginPath(); ctx.arc(r * 1.5, -6, 3, 0, 7); ctx.arc(r * 1.5, 6, 3, 0, 7); ctx.fill(); }
}
