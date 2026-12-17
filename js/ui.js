'use strict';
// ===== Screens, galaxy view, panels, menus, encyclopedia =====
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const IS_APP = !!(window.dnaApp);

const UI = {
  screen: 'menu', selPlanet: null, selFleet: null, fleetSel: new Set(), tab: 'info', cam: { x: 0, y: 0, z: 1 }, dirty: true, modalOpen: false, keys: {},
  settings: { master: 0.8, music: 0.5, sfx: 0.7, edge: true, dmgnums: true, gfx: 'high', autosave: 10, speed: 1, fullscreen: false },
  blocking() { return this.modalOpen || (G && G.pending && G.pending.length > 0) || this.screen !== 'galaxy'; },
  // ---------- boot
  init() {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('dnafd_settings') || '{}')); } catch (e) { }
    SND.vol = { master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx };
    const wake = () => { SND.init(); if (!SND.mood) SND.setMood(this.screen === 'battle' ? 'battle' : this.screen === 'galaxy' ? 'galaxy' : 'menu'); };
    document.addEventListener('pointerdown', wake); document.addEventListener('keydown', wake);
    $('mContinue').onclick = () => this.continueGame(); $('mNew').onclick = () => this.newGameDlg(); $('mLoad').onclick = () => this.loadDlg(); $('mSettings').onclick = () => this.settingsDlg();
    $('mEncy').onclick = () => this.openEncy(); $('mHelp').onclick = () => this.helpDlg(); $('mQuit').onclick = () => this.quit();
    document.querySelectorAll('.btn').forEach(b => b.addEventListener('mouseenter', () => SND.play('hover')));
    document.addEventListener('click', e => { if (e.target.closest('button')) SND.play('click'); });
    this.refreshMenu(); this.bindGalaxy(); this.bindBattle(); this.bindEncy();
    window.addEventListener('resize', () => this.resize()); this.resize();
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('keydown', e => this.onKey(e, true)); document.addEventListener('keyup', e => this.onKey(e, false));
    let last = performance.now(); const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; this.frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    if (this.settings.fullscreen && IS_APP) window.dnaApp.fullscreen(true);
  },
  resize() { ['gcv', 'bcv', 'menucv'].forEach(id => { const c = $(id); c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; }); if (typeof R3 !== 'undefined') R3.resize(); },
  show(s) { this.screen = s; ['menu', 'galaxy', 'battle', 'ency'].forEach(x => $(x).classList.toggle('on', x === s)); this.resize(); if (s === 'menu') { SND.setMood('menu'); this.refreshMenu(); } if (s === 'galaxy') { SND.setMood('galaxy'); this.dirty = true; } },
  saveSettings() { localStorage.setItem('dnafd_settings', JSON.stringify(this.settings)); SND.vol = { master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx }; SND.applyVol(); },
  refreshMenu() { const has = ['auto', 1, 2, 3, 4, 5].map(s => saveMeta(s)).filter(Boolean); $('mContinue').style.display = has.length ? '' : 'none'; $('mQuit').style.display = IS_APP ? '' : 'none'; },
  quit() { if (IS_APP) window.dnaApp.quit(); else window.close(); },
  frame(dt) {
    if (this.screen === 'menu') this.drawMenu(dt);
    else if (this.screen === 'galaxy') { gameUpdate(dt); this.galaxyKeys(dt); drawGalaxy(); this.hudTick(); if (G && G.pending.length && !this.modalOpen) this.battleDlg(); }
    else if (this.screen === 'battle') { B.update(dt); drawBattle($('bcv').getContext('2d'), $('bcv'), dt); this.bHudTick(); }
  },
  // ---------- menu background
  drawMenu(dt) {
    const c = $('menucv'), ctx = c.getContext('2d'), W = c.width, H = c.height; const t = performance.now() / 1000;
    if (!this.mstars) { this.mstars = []; for (let i = 0; i < 300; i++) this.mstars.push({ x: Math.random(), y: Math.random(), z: Math.random() }); }
    ctx.clearRect(0, 0, W, H);
    this.mstars.forEach(s => { s.x -= dt * 0.004 * (0.3 + s.z); if (s.x < 0) s.x += 1; ctx.fillStyle = `rgba(255,255,255,${0.2 + s.z * 0.7})`; const sz = s.z > 0.9 ? 2.2 : 1.2; ctx.fillRect(s.x * W, s.y * H, sz * devicePixelRatio, sz * devicePixelRatio); });
    const px = W * 0.72, py = H * 0.5, pr = Math.min(W, H) * 0.28; const g = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr); g.addColorStop(0, '#5fa86a'); g.addColorStop(0.6, '#2f5f8f'); g.addColorStop(1, '#0b1a33'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,.25)'; ctx.lineWidth = 6 * devicePixelRatio; ctx.beginPath(); ctx.arc(px, py, pr + 4, 0, 7); ctx.stroke();
    // a few fleets passing
    for (let i = 0; i < 7; i++) { const a = t * 0.05 + i * 0.9; const x = px + Math.cos(a) * pr * 1.4, y = py + Math.sin(a) * pr * 0.45; ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.scale(devicePixelRatio * 1.4, devicePixelRatio * 1.4); drawPoly(ctx, SHAPES.fighter, 7); ctx.fillStyle = '#1d2a47'; ctx.fill(); ctx.strokeStyle = '#3faa5c'; ctx.stroke(); ctx.restore(); }
  },
  // ---------- modal helpers
  modal(html, opts = {}) { $('mcard').innerHTML = html; $('modal').classList.add('on'); this.modalOpen = true; this.modalOpts = opts; $('mcard').querySelectorAll('.btn').forEach(b => b.addEventListener('mouseenter', () => SND.play('hover'))); return $('mcard'); },
  close() { $('modal').classList.remove('on'); this.modalOpen = false; if (this.modalOpts && this.modalOpts.onclose) this.modalOpts.onclose(); this.modalOpts = null; },
  toast(t) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(this.tt); this.tt = setTimeout(() => el.style.display = 'none', 2600); },
  onLog(msg, type) { if (this.screen !== 'galaxy') return; const d = document.createElement('div'); d.className = type; d.textContent = msg; $('logp').prepend(d); while ($('logp').children.length > 6) $('logp').lastChild.remove(); setTimeout(() => d.remove(), 9000); },
  // ---------- new game / load / settings
  newGameDlg() {
    const c = this.modal(`<h2>New Campaign</h2>
      <div class="field"><span>Commander name</span><input type="text" id="ngName" value="${esc(localStorage.getItem('dnafd_cmdr') || 'Darren')}" maxlength="24"><span></span></div>
      <div class="field"><span>Planets</span><input type="range" id="ngP" min="10" max="50" value="24"><b id="ngPv">24</b></div>
      <div class="field"><span>Rival powers</span><input type="range" id="ngE" min="1" max="10" value="3"><b id="ngEv">3</b></div>
      <div class="field"><span>Difficulty</span><select id="ngD">${Object.keys(DIFFICULTY).map(k => `<option value="${k}" ${k === 'officer' ? 'selected' : ''}>${DIFFICULTY[k].name}</option>`).join('')}</select><span></span></div>
      <div class="field"><span>Galaxy seed</span><input type="text" id="ngS" placeholder="random"><span></span></div>
      <p class="help" style="max-width:520px">Every planet holds one resource worth taking and may carry a danger. Natives and wildlife start hostile, friendly or passive. Passive ones turn hostile if your troops hurt them and turn friendly if you help them. Rivals need planets to live; take them all to win.</p>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="ngCancel">Cancel</button><button class="btn pri" id="ngGo">Launch Campaign</button></div>`);
    const sync = () => { $('ngPv').textContent = $('ngP').value; $('ngEv').textContent = $('ngE').value; const maxE = Math.max(1, Math.min(10, Math.floor($('ngP').value / 3))); $('ngE').max = maxE; if (+$('ngE').value > maxE) $('ngE').value = maxE; $('ngEv').textContent = $('ngE').value; };
    $('ngP').oninput = sync; $('ngE').oninput = sync; $('ngCancel').onclick = () => this.close();
    $('ngGo').onclick = () => { const name = $('ngName').value.trim() || 'Commander'; localStorage.setItem('dnafd_cmdr', name); const seedTxt = $('ngS').value.trim(); let seed = 0; if (seedTxt) { for (const ch of seedTxt) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0; }
      newGame({ commander: name, planets: +$('ngP').value, enemies: +$('ngE').value, difficulty: $('ngD').value, seed }); this.close(); this.startGalaxy(); this.introDlg(); };
  },
  introDlg() {
    const home = G.planets.find(p => p.owner === 0);
    this.modal(`<div style="max-width:620px"><div class="row" style="gap:14px"><img src="img/o1.png" style="width:72px;height:72px;object-fit:contain"><div><div class="mut">Orders from the Founders</div><h2 style="margin:4px 0 0">Nova Cadet ${esc(G.commander)}</h2></div></div>
      <p>You hold the Company charter at <b>${esc(home.name)}</b>. The sector has ${G.planets.length} worlds and ${G.factions.filter(f => !f.player && !f.pirate).length} rival power${G.factions.length > 3 ? 's' : ''} who want it too.</p>
      <p>Build up ${esc(home.name)}, research Development tech, and send fleets carrying troops to take worlds. Watch for each world's resource, and its dangers. Win battles to earn merit and rank: every rank raises how big one fleet can be.</p>
      <p class="help"><b>Galaxy:</b> left-click a planet or fleet to select it. Right-click a planet to send the selected fleet. <kbd>Space</kbd> pauses, <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> set speed, <kbd>WASD</kbd> or drag to pan, wheel to zoom, <kbd>Esc</kbd> for the menu.<br>
      <b>Battles:</b> drag to select, right-click to move or attack, <kbd>Q</kbd><kbd>E</kbd><kbd>R</kbd><kbd>F</kbd> abilities, <kbd>X</kbd> attack-move, <kbd>Z</kbd> cycle formation, right-drag to set a formation's width and facing, <kbd>H</kbd> hold, <kbd>Space</kbd> pause.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn pri" onclick="UI.close()">Take command</button></div></div>`);
  },
  helpDlg() {
    this.modal(`<div style="max-width:720px"><h2>How to Play</h2>
    <h3>Goal</h3><p>Drive every rival power out of the sector by taking all of their planets. You lose if you hold no planets.</p>
    <h3>Galaxy map</h3><p class="help">Time runs in real time. <kbd>Space</kbd> pauses, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> set speed. Left-click a planet to see it, build structures, ships and troops. Left-click a fleet marker to select it, then right-click any planet to send it along the hyperlanes. Fleets stop at enemy worlds. A fleet in orbit of a hostile world with troops aboard can <b>Invade</b>. Empty worlds are claimed just by landing troops.</p>
    <h3>Planets</h3><p class="help">Each world has one <b>resource</b> (credits, research, cheaper ships or troops, faster fleets, sensors, wormholes and more) and may have a <b>danger</b> (ion storms, radiation, behemoths, asteroid fields, solar flares, blight, quakes, pirate havens). Structures use slots: a planet has its size plus one.</p>
    <h3>Natives and wildlife</h3><p class="help">Each group is <span class="tag hostile">hostile</span>, <span class="tag friendly">friendly</span> or <span class="tag passive">passive</span>. Passive groups turn hostile if your troops hurt them and turn friendly if you help them: send aid, let a medic treat them, or kill whatever is attacking them. Friendly natives can be annexed peacefully and fight beside you. Natives you annex pay +10 credits a day.</p>
    <h3>Battles</h3><p class="help">When fleets meet you can command the battle or auto-resolve it. Drag to select, right-click to move or attack, <kbd>X</kbd> then click to attack-move, <kbd>H</kbd> hold, <kbd>Ctrl</kbd>+<kbd>A</kbd> select all, double-click selects a type. Space: <kbd>Q</kbd> Overcharge, <kbd>E</kbd> Launch fighters (Monarch), <kbd>R</kbd> Damage control. Ground: <kbd>Q</kbd> Frag grenade at cursor, <kbd>E</kbd> Smoke at cursor, <kbd>R</kbd> Trauma kits, <kbd>F</kbd> Engineer turret, Command rally or Heavy demo charge. Troops who survive a battle earn green armor and fight better.</p>
    <h3>Rank</h3><p class="help">Victories and conquests earn merit. You start as an O-1 Nova Cadet and can rise to O-7 Terra Nova. Each rank raises your fleet command cap, following Nova Corps fleet doctrine.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn pri" onclick="UI.close()">Close</button></div></div>`);
  },
  slotsHtml(mode) {
    const rows = ['auto', 1, 2, 3, 4, 5].map(s => { const m = saveMeta(s); if (mode === 'save' && s === 'auto') return '';
      return `<div class="slot"><b>${s === 'auto' ? 'Autosave' : 'Slot ' + s}</b><div class="sp">${m ? `${esc(m.commander)} · Day ${m.day} · ${m.planets}/${m.total} planets · ${esc(m.rank || '')}<br><small class="mut">${new Date(m.at).toLocaleString()}</small>` : '<span class="mut">Empty</span>'}</div>
      ${mode === 'save' ? `<button class="btn sm pri" data-save="${s}">Save</button>` : m ? `<button class="btn sm pri" data-load="${s}">Load</button>` : ''}${m && s !== 'auto' ? `<button class="btn sm warn" data-del="${s}">Delete</button>` : ''}</div>`; }).join('');
    return `<div class="slots">${rows}</div>`;
  },
  loadDlg(fromGame) {
    const c = this.modal(`<h2>Load Game</h2>${this.slotsHtml('load')}<div class="row" style="margin-top:12px"><button class="btn" id="ldImport">Import save file…</button><span class="sp"></span><button class="btn" id="ldBack">Back</button></div>`);
    c.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { if (loadGame(b.dataset.load)) { this.close(); this.startGalaxy(); this.toast('Game loaded.'); } });
    c.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { localStorage.removeItem(SAVE_KEY + b.dataset.del); this.loadDlg(fromGame); this.refreshMenu(); });
    $('ldBack').onclick = () => fromGame ? this.pauseDlg() : this.close();
    $('ldImport').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,.dnasave'; inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then(t => { try { loadData(JSON.parse(t)); this.close(); this.startGalaxy(); this.toast('Save imported.'); } catch (e) { this.toast('That file is not a Frontier Dominion save.'); } }); }; inp.click(); };
  },
  saveDlg() {
    const c = this.modal(`<h2>Save Game</h2>${this.slotsHtml('save')}<div class="row" style="margin-top:12px"><button class="btn" id="svExport">Export save file</button><span class="sp"></span><button class="btn" id="svBack">Back</button></div>`);
    c.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { if (saveGame(b.dataset.save)) { this.toast('Saved to slot ' + b.dataset.save + '.'); this.saveDlg(); } else this.toast('Save failed.'); });
    c.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { localStorage.removeItem(SAVE_KEY + b.dataset.del); this.saveDlg(); });
    $('svBack').onclick = () => this.pauseDlg();
    $('svExport').onclick = () => { const blob = new Blob([exportSave()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `frontier-dominion-${G.commander.replace(/\W+/g, '_')}-day${Math.floor(G.day)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  },
  settingsDlg(fromGame) {
    const s = this.settings; const sl = (id, label, v) => `<div class="field"><span>${label}</span><input type="range" id="${id}" min="0" max="100" value="${Math.round(v * 100)}"><b id="${id}v">${Math.round(v * 100)}%</b></div>`;
    const c = this.modal(`<h2>Settings</h2>${sl('stM', 'Master volume', s.master)}${sl('stMu', 'Music', s.music)}${sl('stS', 'Sound effects', s.sfx)}
      <div class="field"><span>Autosave</span><select id="stA">${[[0, 'Off'], [5, 'Every 5 days'], [10, 'Every 10 days'], [20, 'Every 20 days'], [40, 'Every 40 days']].map(([v, l]) => `<option value="${v}" ${s.autosave == v ? 'selected' : ''}>${l}</option>`).join('')}</select><span></span></div>
      <div class="field"><span>Starting speed</span><select id="stSp">${[1, 2, 3].map(v => `<option value="${v}" ${s.speed == v ? 'selected' : ''}>${v}x</option>`).join('')}</select><span></span></div>
      <div class="field"><span>Edge scrolling</span><input type="checkbox" id="stE" ${s.edge ? 'checked' : ''} style="justify-self:start;width:18px;height:18px"><span></span></div>
      <div class="field"><span>Damage numbers</span><input type="checkbox" id="stD" ${s.dmgnums ? 'checked' : ''} style="justify-self:start;width:18px;height:18px"><span></span></div>
      <div class="field"><span>Graphics</span><select id="stG"><option value="high" ${s.gfx !== 'low' ? 'selected' : ''}>High (shadows, grass, glow)</option><option value="low" ${s.gfx === 'low' ? 'selected' : ''}>Low (faster on older PCs)</option></select><span></span></div>
      <div class="field"><span>Fullscreen</span><input type="checkbox" id="stF" ${s.fullscreen ? 'checked' : ''} style="justify-self:start;width:18px;height:18px"><span></span></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="stTest">Test sound</button><button class="btn pri" id="stOk">Done</button></div>`);
    [['stM', 'master'], ['stMu', 'music'], ['stS', 'sfx']].forEach(([id, k]) => $(id).oninput = () => { s[k] = $(id).value / 100; $(id + 'v').textContent = $(id).value + '%'; this.saveSettings(); });
    $('stA').onchange = () => { s.autosave = +$('stA').value; this.saveSettings(); }; $('stSp').onchange = () => { s.speed = +$('stSp').value; this.saveSettings(); };
    $('stE').onchange = () => { s.edge = $('stE').checked; this.saveSettings(); }; $('stG').onchange = () => { s.gfx = $('stG').value; this.saveSettings(); }; $('stD').onchange = () => { s.dmgnums = $('stD').checked; this.saveSettings(); };
    $('stF').onchange = () => { s.fullscreen = $('stF').checked; this.saveSettings(); if (IS_APP) window.dnaApp.fullscreen(s.fullscreen); else if (s.fullscreen) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => { }); else document.fullscreenElement && document.exitFullscreen(); };
    $('stTest').onclick = () => { SND.init(); SND.play('boom'); setTimeout(() => SND.play('capture'), 400); };
    $('stOk').onclick = () => fromGame ? this.pauseDlg() : this.close();
  },
  pauseDlg() {
    const c = this.modal(`<div class="col" style="width:300px"><h2 style="text-align:center">Command Menu</h2>
      <button class="btn pri" id="pmResume">Resume</button><button class="btn" id="pmSave">Save Game</button><button class="btn" id="pmLoad">Load Game</button>
      <button class="btn" id="pmSet">Settings</button><button class="btn" id="pmEncy">Codex</button><button class="btn" id="pmHelp">How to Play</button><button class="btn warn" id="pmQuit">Quit to Main Menu</button></div>`);
    $('pmResume').onclick = () => this.close(); $('pmSave').onclick = () => this.saveDlg(); $('pmLoad').onclick = () => this.loadDlg(true); $('pmSet').onclick = () => this.settingsDlg(true);
    $('pmEncy').onclick = () => { this.close(); this.openEncy('galaxy'); }; $('pmHelp').onclick = () => { this.helpDlg(); };
    $('pmQuit').onclick = () => { if (!G.over) saveGame('auto'); this.close(); G = null; this.show('menu'); };
  },
  continueGame() { const metas = ['auto', 1, 2, 3, 4, 5].map(s => ({ s, m: saveMeta(s) })).filter(x => x.m).sort((a, b) => b.m.at - a.m.at); if (metas.length && loadGame(metas[0].s)) this.startGalaxy(); },
  startGalaxy() {
    G.speed = G.speed || this.settings.speed; this.selPlanet = G.planets.find(p => p.capital && p.owner === 0) || G.planets.find(p => p.owner === 0); this.selFleet = null; this.tab = 'info';
    this.show('galaxy'); $('logp').innerHTML = ''; const cv = $('gcv'); this.cam.z = 1; if (this.selPlanet) { this.cam.x = this.selPlanet.x - cv.clientWidth / 2 + 190; this.cam.y = this.selPlanet.y - cv.clientHeight / 2; }
    this.renderTop(); this.renderPlanet(); this.renderFleet();
  },
  // ---------- galaxy input
  bindGalaxy() {
    const cv = $('gcv'); let drag = null;
    cv.addEventListener('pointerdown', e => { const w = this.gWorld(e.offsetX, e.offsetY); if (e.button === 0) drag = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false, w }; if (e.button === 2) this.gRight(w); });
    window.addEventListener('pointermove', e => { this.gmouse = { x: e.clientX, y: e.clientY }; if (drag && this.screen === 'galaxy') { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true; if (drag.moved) { this.cam.x = drag.cx - dx / this.cam.z; this.cam.y = drag.cy - dy / this.cam.z; } } if (this.screen === 'galaxy' && e.target === cv) this.gHover(e); else if (e.target === cv || this.screen !== 'galaxy') $('tip').style.display = 'none'; });
    window.addEventListener('pointerup', e => { if (drag && !drag.moved && e.button === 0 && this.screen === 'galaxy') this.gLeft(drag.w, e.shiftKey); drag = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); const w = this.gWorld(e.offsetX, e.offsetY); this.cam.z = clamp(this.cam.z * (e.deltaY > 0 ? 0.88 : 1.13), 0.3, 2.6); this.cam.x = w.x - e.offsetX / this.cam.z; this.cam.y = w.y - e.offsetY / this.cam.z; }, { passive: false });
  },
  gWorld(sx, sy) { return { x: sx / this.cam.z + this.cam.x, y: sy / this.cam.z + this.cam.y }; },
  fleetPos(f) { const a = G.planets[f.at]; if (f.next === null) return { x: a.x, y: a.y }; const b = G.planets[f.next]; return { x: a.x + (b.x - a.x) * f.prog, y: a.y + (b.y - a.y) * f.prog }; },
  fleetMarkers() { // compute screen markers for visible fleets
    const out = []; const byPlanet = {};
    G.fleets.forEach(f => { if (!f.units.length) return; const seen = f.owner === 0 || (f.next === null ? visible(f.at) : (visible(f.at) || visible(f.next))); if (!seen) return;
      if (f.next === null) { (byPlanet[f.at] = byPlanet[f.at] || []).push(f); } else { const p = this.fleetPos(f); out.push({ f, x: p.x, y: p.y - 14 }); } });
    Object.keys(byPlanet).forEach(pid => { const p = G.planets[pid]; const pr = 12 + p.size * 3; byPlanet[pid].sort((a, b) => a.owner - b.owner).forEach((f, i) => out.push({ f, x: p.x + pr + 14 + (i % 3) * 20, y: p.y - pr + Math.floor(i / 3) * 18 })); });
    return out;
  },
  gLeft(w, shift) {
    const m = this.fleetMarkers().find(m => Math.hypot(m.x - w.x, m.y - w.y) < 11 / Math.min(1, this.cam.z));
    if (m && m.f.owner === 0) { this.selFleet = m.f; this.fleetSel.clear(); SND.play('select'); this.renderFleet(); return; }
    if (m) { this.selPlanet = G.planets[m.f.at]; this.renderPlanet(); return; }
    const p = G.planets.find(p => Math.hypot(p.x - w.x, p.y - w.y) < 14 + p.size * 3 + 4);
    if (p) { this.selPlanet = p; this.tab = this.tab || 'info'; SND.play('select'); this.renderPlanet(); const own = fleetsAt(p.id, 0); if (own.length && (!this.selFleet || this.selFleet.at !== p.id)) { this.selFleet = own[0]; this.fleetSel.clear(); this.renderFleet(); } }
    else { this.selPlanet = null; this.selFleet = null; this.renderPlanet(); this.renderFleet(); }
  },
  gRight(w) {
    const p = G.planets.find(p => Math.hypot(p.x - w.x, p.y - w.y) < 18 + p.size * 3);
    if (!p || !this.selFleet || !G.fleets.includes(this.selFleet)) return;
    if (orderMove(this.selFleet, p.id)) { SND.play('move'); const f = this.selFleet, noShips = !f.units.some(u => !u.g); this.toast(`${f.name} moving to ${p.name} (${pathEta(f)} days).` + (noShips && p.owner > 0 && defPower(p) > 0 ? ' Warning: troops only, and its orbital defenses will block the landing. Send warships too.' : '')); } this.renderFleet();
  },
  gHover(e) {
    const w = this.gWorld(e.offsetX, e.offsetY); const tip = $('tip'); const p = G && G.planets.find(p => Math.hypot(p.x - w.x, p.y - w.y) < 16 + p.size * 3);
    const m = G && this.fleetMarkers().find(m => Math.hypot(m.x - w.x, m.y - w.y) < 11);
    let html = '';
    if (m) { const f = m.f; html = `<b style="color:${facColor(f.owner)}">${esc(f.owner === 0 ? f.name : facName(f.owner) + ' fleet')}</b><br>${fleetSummary(f)}`; if (f.next !== null) html += `<br><span class="mut">→ ${esc(G.planets[f.path.length ? f.path[f.path.length - 1] : f.next].name)}</span>`; }
    else if (p) { html = `<b>${esc(p.name)}</b> <span class="mut">${PLANET_TYPES[p.type].name}</span><br><span style="color:${facColor(p.owner)}">${facName(p.owner)}</span>`; if (p.seen) { html += `<br>${RESOURCES[p.res].icon} ${RESOURCES[p.res].name}`; if (p.danger !== 'none') html += `<br><span style="color:#ff9a8a">${DANGERS[p.danger].icon} ${DANGERS[p.danger].name}</span>`; } else html += '<br><span class="mut">Unexplored</span>'; if (this.selFleet && this.selFleet.owner === 0) html += `<br><span class="mut">Right-click to send ${esc(this.selFleet.name)}</span>`; }
    if (html) { tip.innerHTML = html; tip.style.display = 'block'; tip.style.left = (e.clientX + 16) + 'px'; tip.style.top = (e.clientY + 12) + 'px'; } else tip.style.display = 'none';
  },
  galaxyKeys(dt) { const sp = 700 / this.cam.z * dt, k = this.keys; if (this.modalOpen) return; if (k.w || k.arrowup) this.cam.y -= sp; if (k.s || k.arrowdown) this.cam.y += sp; if (k.a || k.arrowleft) this.cam.x -= sp; if (k.d || k.arrowright) this.cam.x += sp;
    if (this.settings.edge && this.gmouse && document.hasFocus()) { const m = 6; if (this.gmouse.x < m) this.cam.x -= sp; if (this.gmouse.x > innerWidth - m) this.cam.x += sp; if (this.gmouse.y > innerHeight - m) this.cam.y += sp; } },
  onKey(e, down) {
    const k = e.key.toLowerCase(); if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (k === 'f11' && down && IS_APP) { e.preventDefault(); this.settings.fullscreen = !this.settings.fullscreen; this.saveSettings(); window.dnaApp.fullscreen(this.settings.fullscreen); return; }
    if (this.screen === 'battle') { if (k === 'escape' && down) { if (this.modalOpen) this.close(); else this.battleMenu(); return; } if (!this.modalOpen) B.key(k, down, e); return; }
    if (this.screen === 'ency' && k === 'escape' && down) { $('eBack').click(); return; }
    if (this.screen !== 'galaxy') { if (k === 'escape' && down && this.modalOpen) this.close(); return; }
    this.keys[k] = down; if (!down) return;
    if (k === 'escape') { if (this.modalOpen) { if (!(G.pending.length)) this.close(); } else this.pauseDlg(); return; }
    if (this.modalOpen) return;
    if (k === ' ') { e.preventDefault(); G.paused = !G.paused; this.renderTop(); }
    if (k === '1' || k === '2' || k === '3') { G.speed = [1, 2, 4][+k - 1]; G.paused = false; this.renderTop(); }
    if (k === 'tab') { e.preventDefault(); const mine = G.fleets.filter(f => f.owner === 0); if (mine.length) { const i = (mine.indexOf(this.selFleet) + 1) % mine.length; this.selFleet = mine[i]; this.focus(this.fleetPos(mine[i])); this.renderFleet(); } }
    if (k === 'home' || k === 'c') { const h = G.planets.find(p => p.capital && p.owner === 0) || G.planets.find(p => p.owner === 0); if (h) this.focus(h); }
    if (k === 't') this.researchDlg();
  },
  focus(p) { const cv = $('gcv'); this.cam.x = p.x - cv.clientWidth / 2 / this.cam.z; this.cam.y = p.y - cv.clientHeight / 2 / this.cam.z; },
  // ---------- top bar
  hudTick() { const now = performance.now(); if (this.dirty || now - (this.lastHud || 0) > 500) { this.lastHud = now; this.renderTop(); if (this.dirty) { this.renderPlanet(true); this.renderFleet(true); } this.dirty = false; } },
  renderTop() {
    if (!G) return; const r = RANKS[rank()], nr = RANKS[rank() + 1]; const tech = G.researching ? TECHS.find(t => t.id === G.researching) : null;
    $('top').innerHTML = `<img class="lg" src="img/logo.png" alt="">
      <div class="rs" title="Credits and income per day"><span style="color:var(--cr)">¤</span> ${fmt(G.credits)} <small>+${income(0)}/day</small></div>
      <div class="rs" title="Research" style="cursor:pointer" onclick="UI.researchDlg()"><span style="color:var(--rp)">✦</span> ${tech ? esc(tech.name) + ` <small>${Math.floor(G.rp)}/${tech.cost}</small>` : `<small>${Math.floor(G.rp)} stored · pick research</small>`} <small>+${researchRate()}/day</small></div>
      <div class="rs" title="Rank and merit"><img src="img/${r.img}.png" alt="">${r.g} ${r.t} <small>${G.merit}${nr ? '/' + nr.merit : ''} merit · cap ${r.cap}</small></div>
      <div class="rs"><small>Day</small> ${Math.floor(G.day)}</div>
      <div class="spd"><button class="${G.paused ? 'on' : ''}" onclick="G.paused=!G.paused;UI.renderTop()" title="Pause (Space)">❚❚</button>${[1, 2, 4].map(s => `<button class="${!G.paused && G.speed === s ? 'on' : ''}" onclick="G.speed=${s};G.paused=false;UI.renderTop()">${s}x</button>`).join('')}</div>
      <span class="sp"></span>
      <button class="btn sm" onclick="UI.researchDlg()">Research</button><button class="btn sm" onclick="UI.overviewDlg()">Empire</button><button class="btn sm" onclick="UI.logDlg()">Log</button><button class="btn sm" onclick="UI.openEncy('galaxy')">Codex</button><button class="btn sm" onclick="UI.pauseDlg()">Menu</button>`;
  },
  // ---------- planet panel
  renderPlanet(soft) {
    const el = $('pp'); const p = this.selPlanet; if (!p || !G) { el.classList.remove('on'); return; }
    if (soft && el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
    const scroll = el.querySelector('.body') ? el.querySelector('.body').scrollTop : 0;
    el.classList.add('on'); const known = p.seen; const own = p.owner === 0; const pt = PLANET_TYPES[p.type];
    let h = `<div class="hdr"><canvas id="ppc" width="64" height="64" style="width:64px;height:64px"></canvas><div class="sp"><h2 style="font-size:22px">${esc(p.name)}${p.capital && p.owner >= 0 ? ' <span class="gold" title="Capital">★</span>' : ''}</h2><div class="mut">${pt.name} · size ${p.size}</div><div style="color:${facColor(p.owner)};font-weight:600">${facName(p.owner)}</div></div><button class="btn sm" onclick="UI.selPlanet=null;UI.renderPlanet()">✕</button></div>`;
    const tabs = own ? ['info', 'build', 'units'] : ['info']; if (!tabs.includes(this.tab)) this.tab = 'info';
    if (tabs.length > 1) h += `<div class="tabs">${tabs.map(t => `<button class="${this.tab === t ? 'on' : ''}" onclick="UI.tab='${t}';UI.renderPlanet()">${{ info: 'Overview', build: 'Structures', units: 'Recruit' }[t]}</button>`).join('')}</div>`;
    h += '<div class="body">';
    if (!known) h += `<p class="mut">Nobody in the Company has surveyed ${esc(p.name)} yet. Send a fleet, or hold a nearby world, to learn what is here.</p>`;
    else if (this.tab === 'info') h += this.planetInfo(p);
    else if (this.tab === 'build') h += this.planetBuild(p);
    else h += this.planetUnits(p);
    h += '</div>'; el.innerHTML = h; el.querySelector('.body').scrollTop = scroll;
    const c = $('ppc'); if (c) drawPlanetIcon(c.getContext('2d'), p, 32, 32, 26);
  },
  planetInfo(p) {
    const own = p.owner === 0; const vis = visible(p.id); let h = '';
    const R = RESOURCES[p.res], D = DANGERS[p.danger];
    h += `<div class="sec"><h4>Resource</h4><div class="bitem"><span style="font-size:20px">${R.icon}</span><div class="nm"><b>${R.name}</b><small>${R.desc}</small></div></div></div>`;
    h += `<div class="sec"><h4>Danger</h4>${p.danger === 'none' ? '<span class="mut">None known.</span>' : `<div class="bitem" style="border-color:#b8453c88"><span style="font-size:20px">${D.icon}</span><div class="nm"><b style="color:#ff9a8a">${D.name}</b><small>${D.desc}</small></div>${own && G.techs.terraform ? `<button class="btn sm" onclick="UI.act(terraform(UI.selPlanet))">Terraform ¤800</button>` : ''}</div>`}</div>`;
    if (p.owner >= 0) h += `<div class="sec"><h4>Holdings</h4><div class="kv"><span>Income</span><span>¤ ${planetIncome(p)}/day${blockaded(p) ? ' <b style="color:#ff9a8a">BLOCKADED</b>' : ''}</span>${own ? `<span>Research</span><span>✦ ${planetResearch(p)}/day</span>` : ''}<span>Structures</span><span>${Object.keys(p.st).filter(k => p.st[k]).map(k => STRUCTS[k].name + (STRUCTS[k].max > 1 ? ' ' + p.st[k] : '')).join(', ') || 'None'}</span>${p.st.defense ? `<span>Platforms</span><span>${Math.round(p.defHp * 100)}% integrity</span>` : ''}<span>Garrison</span><span>${vis || own ? (p.garrison.length ? p.garrison.map(u => esc(unitName(u.k, p.owner))).join(', ') : 'None') : 'Unknown'}</span></div></div>`;
    // natives
    if (p.nat) { const N = NATIVES[p.nat.kind]; h += `<div class="sec"><h4>Natives</h4><div class="bitem"><div class="nm"><b>${N.name}</b> <span class="tag ${p.nat.disp}">${p.nat.disp}</span> <span class="mut">×${p.nat.n}</span><small>${N.desc}</small></div></div>`;
      if (canDiplo(p)) { h += `<div class="row" style="flex-wrap:wrap">`; if (p.nat.disp !== 'friendly') h += `<button class="btn sm" onclick="UI.act(sendAid(UI.selPlanet))" title="Turns hostile natives passive, and passive natives friendly">Send aid ¤${aidCost(p)}</button>`; if (p.nat.disp === 'friendly' && p.owner === -2) h += `<button class="btn sm pri" onclick="UI.act(annex(UI.selPlanet))">Annex peacefully ¤${annexCost(p)}</button>`; h += '</div>'; }
      else if (p.owner !== 0) h += `<small class="mut">Hold a neighbouring world or bring a fleet here to deal with them.</small>`; h += '</div>'; }
    if (p.fau) { const F = FAUNA[p.fau.kind]; h += `<div class="sec"><h4>Wildlife</h4><div class="bitem"><div class="nm"><b>${F.name}</b> <span class="tag ${p.fau.disp}">${p.fau.disp}</span> <span class="mut">×${p.fau.n}</span><small>${F.desc}</small></div></div></div>`; }
    // fleets here
    const here = fleetsAt(p.id).filter(f => f.owner === 0 || vis);
    if (here.length) { h += `<div class="sec"><h4>In orbit</h4>`; here.forEach(f => { h += `<div class="bitem" style="cursor:pointer" onclick="UI.pickFleet(${f.id})"><span style="width:10px;height:10px;border-radius:2px;background:${facColor(f.owner)}"></span><div class="nm"><b>${esc(f.owner === 0 ? f.name : facName(f.owner))}</b><small>${fleetSummary(f)}</small></div></div>`; }); h += '</div>'; }
    // invasion
    const myTroops = fleetsAt(p.id, 0).reduce((s, f) => s + f.units.filter(u => u.g).length, 0);
    const hostileSpace = fleetsAt(p.id).some(f => f.owner !== 0 && f.units.some(u => !u.g)) || (p.owner > 0 && defPower(p) > 0);
    if (p.owner !== 0 && fleetsAt(p.id, 0).length) {
      h += `<div class="sec"><h4>Operations</h4>`;
      const enemyShips = fleetsAt(p.id).some(f => f.owner !== 0 && f.units.some(u => !u.g)), myShips = fleetsAt(p.id, 0).some(f => f.units.some(u => !u.g));
      if (hostileSpace && !myShips) { h += `<p class="mut">${enemyShips ? 'Enemy warships' : 'Orbital defense platforms'} hold orbit here, and your fleet here has <b>no warships</b> to fight them. Send a fleet with ships here (it attacks on arrival), or merge one in.</p>`;
        if (!enemyShips && myTroops) h += `<button class="btn warn" onclick="UI.runBlockade()" title="Land without clearing orbit. The platforms shoot down some of your dropships on the way in.">Run the blockade (risky landing)</button>`; }
      else if (hostileSpace && myShips) { h += `<p class="mut">Hostile ships or platforms still hold orbit. Win the space battle first.</p><button class="btn pri" onclick="UI.attackOrbit()">Attack orbit</button>`; }
      else if (!myTroops) h += `<p class="mut">No ground troops aboard. Load squads at a world with a Barracks.</p>`;
      else { const surf = (p.owner > 0 ? p.garrison.length + p.st.bunker : 0) + (p.owner === -2 ? 1 : 0) + (p.fau && p.fau.disp === 'hostile' ? 1 : 0);
        if (p.owner === -1 && !(p.fau && p.fau.disp === 'hostile')) h += `<button class="btn pri" onclick="UI.claim()">Claim ${esc(p.name)}</button>`;
        else h += `<div class="row"><button class="btn pri" onclick="UI.invade(false)">Invade (command)</button><button class="btn" onclick="UI.invade(true)">Auto-resolve</button></div><small class="mut">${myTroops} squad${myTroops > 1 ? 's' : ''} ready to land. Enemy surface strength ~${Math.round(surfacePower(p) + faunaPower(p) * 0.5)}; yours ~${Math.round(groundPower(fleetsAt(p.id, 0).flatMap(f => f.units), 0))}.</small>`; }
      h += '</div>';
    }
    if (p.worm !== undefined) h += `<p class="mut">◎ Wormhole lane to ${esc(G.planets[p.worm].name)}.</p>`;
    return h;
  },
  planetBuild(p) {
    let h = `<div class="sec"><h4>Slots used ${usedSlots(p)}/${p.size + 1}</h4>`;
    Object.keys(STRUCTS).forEach(k => { const s = STRUCTS[k], lvl = p.st[k]; const err = canBuildStruct(p, k); const c = lvl < s.max ? s.cost[lvl] : null;
      h += `<div class="bitem"><div class="nm"><b>${s.name}</b> ${s.max > 1 ? `<span class="mut">${lvl}/${s.max}</span>` : lvl ? '<span class="mut">built</span>' : ''}<small>${s.desc}</small></div>${c !== null ? `<span class="cost">¤${c}</span><button class="btn sm" ${err || G.credits < c ? 'disabled' : ''} title="${esc(err || (G.credits < c ? 'Not enough credits' : s.days[lvl] + ' days'))}" onclick="UI.act(queueStruct(UI.selPlanet,'${k}'))">${lvl ? 'Upgrade' : 'Build'}</button>` : ''}</div>`; });
    return h + '</div>' + this.queueHtml(p);
  },
  // role, relative stat bars, and what the unit is good and bad against
  unitInfo(k, err) {
    const R = ROLES[k], ship = !!SHIPS[k], L = ship ? SHIPS : GROUND, d = L[k];
    const tough = u => u.hp * (u.size || 1), dps = u => u.dmg / u.rof * (u.size || 1) * (u.aura ? 1.3 : 1) * (u.flak ? 1.4 : 1) * (u.rockets ? 1.3 : 1);
    const mx = f => Math.max(...Object.values(L).map(f)); const bar = (lbl, v, m) => `<span class="sb"><i>${lbl}</i><b><u style="width:${Math.max(6, Math.min(100, v / m * 100))}%"></u></b></span>`;
    return `<div class="sbars">${bar('Toughness', Math.sqrt(tough(d)), Math.sqrt(mx(tough)))}${bar('Firepower', Math.sqrt(dps(d)), Math.sqrt(mx(dps)))}${bar('Range', d.range, mx(u => u.range))}${bar('Speed', d.spd, mx(u => u.spd))}</div>`
      + `<small><span class="good">▲ Strong vs:</span> ${esc(R.strong)}.<br><span class="bad">▼ Weak vs:</span> ${esc(R.weak)}.<br><span class="pickw">Pick it:</span> ${esc(R.pick)}</small>`
      + `<small><a class="cxl" onclick="UI.codex('${(SHIPS[k] || GROUND[k]).name.replace(/'/g, "\\'")}')">Full details in the Codex ›</a></small>`
      + (err ? `<small style="color:#ff9a8a">${err}</small>` : '');
  },
  codex(title) { this.openEncy(this.screen === 'battle' ? 'battle' : 'galaxy', title); },
  planetUnits(p) {
    let h = `<p class="help" style="margin:2px 0 6px">Each unit shows what it is for. For how every unit, item and ability works, open the <a class="cxl" onclick="UI.codex('Frag Grenade')">Codex</a>.</p><div class="sec"><h4>Shipyard</h4>`; if (!p.st.yard) h += '<p class="mut">Build a Shipyard to launch ships here.</p>';
    else Object.keys(SHIPS).forEach(k => { const d = SHIPS[k]; const err = canBuildUnit(p, k); const c = unitCost(k, p, 0); if (d.yard > p.st.yard + 1 && err) return;
      h += `<div class="bitem unitrow"><div class="nm"><b>${d.name}</b> <span class="rtag">${ROLES[k].role}</span> <span class="mut">${d.cp} CP · ${d.build} days</span>${this.unitInfo(k, err)}</div><span class="cost">¤${c}</span><button class="btn sm" ${err || G.credits < c ? 'disabled' : ''} onclick="UI.act(queueUnit(UI.selPlanet,'${k}'))">Build</button></div>`; });
    h += '</div><div class="sec"><h4>Barracks</h4>'; if (!p.st.barracks) h += '<p class="mut">Build Barracks to train ground squads here.</p>';
    else Object.keys(GROUND).forEach(k => { const d = GROUND[k]; const err = canBuildUnit(p, k); const c = unitCost(k, p, 0);
      h += `<div class="bitem unitrow"><div class="nm"><b>${d.name}</b> <span class="rtag">${ROLES[k].role}</span> <span class="mut">${d.size} troop${d.size > 1 ? 's' : ''} · ${d.cp} CP · ${d.build} days</span>${this.unitInfo(k, err)}</div><span class="cost">¤${c}</span><button class="btn sm" ${err || G.credits < c ? 'disabled' : ''} onclick="UI.act(queueUnit(UI.selPlanet,'${k}'))">Train</button></div>`; });
    h += '</div>' + this.queueHtml(p);
    h += `<div class="sec"><h4>Garrison (${p.garrison.length})</h4>${p.garrison.map((u, i) => `<span class="chip">${esc(GROUND[u.k].name)} <i><b style="width:${u.hp * 100}%"></b></i>${u.vet ? '<span title="Veteran: green armor" style="color:#5fe07f">◆</span>' : ''}</span>`).join('') || '<span class="mut">No troops stationed.</span>'}`;
    const f = this.selFleet && this.selFleet.at === p.id && this.selFleet.next === null ? this.selFleet : fleetsAt(p.id, 0)[0];
    if (p.garrison.length) h += `<div class="row" style="margin-top:6px"><button class="btn sm" onclick="UI.loadTroops(false)">Load one into fleet</button><button class="btn sm" onclick="UI.loadTroops(true)">Load all</button></div>${f ? '' : '<small class="mut">No fleet here: loading creates a new one.</small>'}`;
    return h + '</div>';
  },
  queueHtml(p) { if (!p.queue.length) return ''; return `<div class="sec"><h4>Queue</h4>${p.queue.map((q, i) => `<div class="q"><span style="width:130px">${esc(q.type === 's' ? STRUCTS[q.k].name : (SHIPS[q.k] || GROUND[q.k]).name)}</span><div class="bar"><b style="width:${q.t / q.total * 100}%"></b></div><span class="mut">${Math.ceil(q.total - q.t)}d</span><button class="btn sm" onclick="cancelQueue(UI.selPlanet,${i});UI.renderPlanet()">✕</button></div>`).join('')}</div>`; },
  act(err) { if (err) { this.toast(err); SND.play('lose', 0.4); } this.renderPlanet(); this.renderTop(); this.renderFleet(); },
  pickFleet(id) { const f = G.fleets.find(x => x.id === id); if (!f) return; if (f.owner === 0) { this.selFleet = f; this.fleetSel.clear(); this.renderFleet(); } },
  loadTroops(all) {
    const p = this.selPlanet; let f = this.selFleet && this.selFleet.at === p.id && this.selFleet.next === null && this.selFleet.owner === 0 ? this.selFleet : fleetsAt(p.id, 0)[0];
    if (!f) { f = mkFleet(0, p.id); }
    let n = 0; while (p.garrison.length && fleetCP(f) + ucp(p.garrison[0]) <= cmdCap(0)) { f.units.push(p.garrison.shift()); n++; if (!all) break; }
    if (!n) this.toast('Fleet is at its command cap.'); this.selFleet = f; this.renderPlanet(); this.renderFleet();
  },
  claim() { const p = this.selPlanet; const f = fleetsAt(p.id, 0).find(f => f.units.some(u => u.g)); if (f) claimPlanet(p, 0, f); this.renderPlanet(); this.renderFleet(); },
  attackOrbit() { const p = this.selPlanet; if (!checkContest(p)) this.toast('Nothing in orbit to fight.'); this.renderPlanet(); },
  runBlockade() { const p = this.selPlanet; const dp = defPower(p); const lossP = clamp(0.1 + dp / 600, 0.1, 0.45); let lost = 0;
    fleetsAt(p.id, 0).forEach(f => { f.units = f.units.filter(u => { if (u.g && Math.random() < lossP) { lost++; return false; } return true; }); });
    fleetsAt(p.id, 0).forEach(f => { if (!f.units.length) removeFleet(f); });
    log(`Running the blockade at ${p.name}: ${lost} squad${lost === 1 ? '' : 's'} shot down on the way in.`, lost ? 'bad' : ''); this.toast(`${lost} squad${lost === 1 ? '' : 's'} lost to the platforms.`);
    if (!fleetsAt(p.id, 0).some(f => f.units.some(u => u.g))) { this.renderPlanet(); this.renderFleet(); return; }
    this.blockadeRun = p.id; this.invade(false); },
  invade(auto) {
    const p = this.selPlanet; if (auto) { const troops = []; fleetsAt(p.id, 0).forEach(f => f.units.forEach(u => { if (u.g) troops.push({ u, f }); }));
      const ok = autoGround(p, 0, troops); fleetsAt(p.id, 0).forEach(f => { if (!f.units.length) removeFleet(f); });
      if (!ok) { log(`The landing on ${p.name} was thrown back.`, 'bad'); G.stats.lost++; SND.play('lose'); } else G.stats.won++;
      this.renderPlanet(); this.renderFleet(); return; }
    this.startBattle({ kind: 'ground', pid: p.id, att: 0, def: p.owner >= 0 ? p.owner : -1 });
  },
  // ---------- fleet panel
  renderFleet(soft) {
    const el = $('fp'); const f = this.selFleet; if (!f || !G || !G.fleets.includes(f) || !f.units.length) { el.classList.remove('on'); if (f && G && !G.fleets.includes(f)) this.selFleet = null; return; }
    el.classList.add('on'); const p = G.planets[f.at]; const cap = cmdCap(0);
    const where = f.next === null ? `In orbit of <b>${esc(p.name)}</b>` : `En route to <b>${esc(G.planets[f.path.length ? f.path[f.path.length - 1] : f.next].name)}</b> · ${pathEta(f)} days`;
    const groups = {}; f.units.forEach((u, i) => { (groups[u.k] = groups[u.k] || []).push(i); });
    let h = `<div class="row"><h3 style="font-size:18px">${esc(f.name)}</h3><button class="btn sm" onclick="UI.renameFleet()" title="Rename">✎</button><span class="mut">${where}</span><span class="sp"></span><span class="mut">CP ${fleetCP(f)}/${cap}</span><button class="btn sm" onclick="UI.selFleet=null;UI.renderFleet()">✕</button></div>
      <div class="row" style="flex-wrap:wrap;gap:4px;margin-top:6px">${Object.entries(groups).map(([k, ix]) => { const all = ix.every(i => this.fleetSel.has(i)); return `<span class="chip ${all ? 'on' : ''}" title="Select every ${esc(unitName(k, 0))}" onclick="UI.selType('${k}')"><b>${ix.length}×</b> ${esc(unitName(k, 0))}</span>`; }).join('')}</div>
      <div style="margin:6px 0;max-height:86px;overflow:auto">${f.units.map((u, i) => `<span class="chip ${this.fleetSel.has(i) ? 'on' : ''}" onclick="UI.toggleU(${i})">${u.g ? '⛨' : '▲'} ${esc(unitName(u.k, 0))}<i><b style="width:${u.hp * 100}%"></b></i>${u.vet >= 1 ? '<span style="color:#5fe07f" title="Veteran">◆</span>' : ''}</span>`).join('')}</div>
      <div class="row" style="flex-wrap:wrap">`;
    const docked = f.next === null; const others = docked ? fleetsAt(f.at, 0).filter(o => o !== f) : [];
    const hasG = f.units.some(u => u.g), hasS = f.units.some(u => !u.g);
    if (f.next !== null) h += `<button class="btn sm" onclick="UI.stopFleet()">Hold at next planet</button>`;
    if (docked && this.fleetSel.size && this.fleetSel.size < f.units.length) h += `<button class="btn sm" onclick="UI.split()">Split selected (${this.fleetSel.size})</button>`;
    if (docked && hasG && hasS) h += `<button class="btn sm" onclick="UI.splitKind(false)">Split off ships</button><button class="btn sm" onclick="UI.splitKind(true)">Split off troops</button>`;
    if (docked && Object.keys(groups).length > 1) h += `<button class="btn sm" onclick="UI.splitTypes()" title="One fleet per unit type">Split by type</button>`;
    if (docked && this.fleetSel.size) h += `<button class="btn sm" onclick="UI.fleetSel.clear();UI.renderFleet()">Clear selection</button>`;
    if (others.length) h += `<button class="btn sm" onclick="UI.merge()">Merge all here</button>`;
    if (docked && p.owner === 0 && f.units.some(u => u.g)) h += `<button class="btn sm" onclick="UI.unload()">Unload ${this.fleetSel.size ? 'selected' : 'all'} troops</button>`;
    if (docked && p.owner === 0 && p.garrison.length) h += `<button class="btn sm" onclick="UI.selPlanet=G.planets[${p.id}];UI.loadTroops(true)">Load garrison</button>`;
    if (others.length) h += `<div style="flex-basis:100%;height:0"></div><span class="mut" style="font-size:12px">Other fleets here:</span>` + others.map(o => `<span class="chip" title="Switch to this fleet" onclick="UI.pickFleet(${o.id})">${esc(o.name)} · ${o.units.length}</span><button class="btn sm" title="Move every unit from ${esc(o.name)} into ${esc(f.name)}" onclick="UI.mergeOne(${o.id})">Merge in</button>`).join('');
    h += `<span class="sp"></span><span class="mut" style="font-size:12px">Right-click a planet to move</span></div>`;
    el.innerHTML = h;
  },
  selType(k) { const f = this.selFleet; const ix = f.units.map((u, i) => u.k === k ? i : -1).filter(i => i >= 0); const all = ix.every(i => this.fleetSel.has(i)); ix.forEach(i => all ? this.fleetSel.delete(i) : this.fleetSel.add(i)); this.renderFleet(); },
  splitKind(troops) { const f = this.selFleet; this.fleetSel.clear(); f.units.forEach((u, i) => { if (!!u.g === troops) this.fleetSel.add(i); }); this.split(); if (this.selFleet && troops) this.selFleet.name = this.selFleet.name.replace('Squadron', 'Battalion'); this.renderFleet(); },
  splitTypes() { const f = this.selFleet; const types = [...new Set(f.units.map(u => u.k))]; types.slice(1).forEach(k => { const nf = mkFleet(0, f.at); f.units = f.units.filter(u => { if (u.k === k) { nf.units.push(u); return false; } return true; }); nf.name = unitName(k, 0) + ' Group ' + nf.id; }); this.fleetSel.clear(); this.selFleet = f; this.toast(`Split into ${types.length} fleets.`); this.renderFleet(); this.renderPlanet(); },
  mergeOne(id) { const f = this.selFleet, o = G.fleets.find(x => x.id === id); if (!o) return; o.units = o.units.filter(u => { if (fleetCP(f) + ucp(u) <= cmdCap(0)) { f.units.push(u); return false; } return true; }); if (!o.units.length) removeFleet(o); else this.toast('Command cap reached. Some units stay behind.'); this.fleetSel.clear(); this.renderFleet(); this.renderPlanet(); },
  toggleU(i) { if (this.fleetSel.has(i)) this.fleetSel.delete(i); else this.fleetSel.add(i); this.renderFleet(); },
  renameFleet() { const f = this.selFleet; const c = this.modal(`<h2>Rename fleet</h2><input id="rnI" value="${esc(f.name)}" maxlength="28" style="background:#0a1222;border:1px solid var(--line);color:var(--ink);border-radius:5px;padding:7px;font:inherit;width:300px"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="UI.close()">Cancel</button><button class="btn pri" id="rnOk">Rename</button></div>`); $('rnI').focus(); $('rnOk').onclick = () => { f.name = $('rnI').value.trim() || f.name; this.close(); this.renderFleet(); }; },
  stopFleet() { const f = this.selFleet; f.path = []; this.renderFleet(); },
  split() { const f = this.selFleet; const nf = mkFleet(0, f.at); const idx = [...this.fleetSel].sort((a, b) => b - a); idx.forEach(i => nf.units.unshift(f.units.splice(i, 1)[0])); this.fleetSel.clear(); this.selFleet = nf; this.renderFleet(); this.renderPlanet(); },
  merge() { const f = this.selFleet; const others = fleetsAt(f.at, 0).filter(o => o !== f); let moved = 0; others.forEach(o => { o.units = o.units.filter(u => { if (fleetCP(f) + ucp(u) <= cmdCap(0)) { f.units.push(u); moved++; return false; } return true; }); if (!o.units.length) removeFleet(o); }); if (others.some(o => o.units.length)) this.toast('Command cap reached. Some ships stay in their own fleet.'); this.selFleet = f; this.renderFleet(); this.renderPlanet(); },
  unload() { const f = this.selFleet, p = G.planets[f.at]; const take = f.units.filter((u, i) => u.g && (!this.fleetSel.size || this.fleetSel.has(i))); take.forEach(u => { f.units.splice(f.units.indexOf(u), 1); p.garrison.push(u); }); this.fleetSel.clear(); if (!f.units.length) removeFleet(f); this.renderFleet(); this.renderPlanet(); },
  // ---------- dialogs
  researchDlg() {
    const tech = t => { const done = G.techs[t.id], cur = G.researching === t.id, lock = t.req.some(r => !G.techs[r]); return `<div class="tech ${done ? 'done' : cur ? 'cur' : lock ? 'lock' : ''}" data-t="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small><div class="row" style="margin-top:4px"><span style="color:var(--rp)">✦ ${t.cost}</span><span class="sp"></span><small>${done ? '✓ Complete' : cur ? `Researching ${Math.floor(G.rp)}/${t.cost}` : lock ? 'Needs ' + t.req.map(r => TECHS.find(x => x.id === r).name).join(', ') : 'Click to research'}</small></div></div>`; };
    const c = this.modal(`<h2>Development Research</h2><p class="mut">Research points: ${Math.floor(G.rp)} stored, +${researchRate()} per day. Build Research Labs and take Precursor Relic worlds to go faster.</p><div class="techs">${TECHS.map(tech).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" onclick="UI.close()">Close</button></div>`);
    c.querySelectorAll('.tech').forEach(el => el.onclick = () => { const t = TECHS.find(x => x.id === el.dataset.t); if (G.techs[t.id] || t.req.some(r => !G.techs[r])) return; G.researching = t.id; SND.play('select'); if (G.rp >= t.cost) { G.rp -= t.cost; G.techs[t.id] = 1; G.researching = null; log(`Development completed: ${t.name}.`, 'good'); SND.play('research'); updateVision(); } this.researchDlg(); this.renderTop(); });
  },
  overviewDlg() {
    const mine = G.planets.filter(p => p.owner === 0); const rows = G.factions.filter(f => !f.pirate).map(F => { const pl = G.planets.filter(p => p.owner === F.id).length; const fl = G.fleets.filter(f => f.owner === F.id).reduce((s, f) => s + f.units.length, 0); return `<tr><td><span style="color:${F.color}">■</span> ${esc(F.name)}</td><td>${F.alive || F.player ? pl : '<span class="mut">Destroyed</span>'}</td><td>${F.player || F.alive ? (F.player ? fl : (pl ? '~' + Math.round(fl / 3) * 3 : 0)) : ''}</td><td class="mut">${F.player ? 'You' : esc(FACTIONS.find(x => x.name === F.name).traitDesc)}</td></tr>`; }).join('');
    const c = this.modal(`<div style="width:min(860px,90vw)"><h2>Empire Overview</h2><table style="width:100%;border-collapse:collapse" class="ovt"><tr><th align=left>Power</th><th align=left>Planets</th><th align=left>Units</th><th align=left>Notes</th></tr>${rows}</table>
      <h3>Your worlds</h3><div style="max-height:260px;overflow:auto">${mine.map(p => `<div class="bitem" style="cursor:pointer" data-p="${p.id}"><div class="nm"><b>${esc(p.name)}</b> <span class="mut">${RESOURCES[p.res].icon} ${RESOURCES[p.res].name}${p.danger !== 'none' ? ' · ' + DANGERS[p.danger].icon + ' ' + DANGERS[p.danger].name : ''}</span><small>¤${planetIncome(p)}/day · ${p.queue.length ? 'Building ' + p.queue.map(q => (q.type === 's' ? STRUCTS[q.k] : SHIPS[q.k] || GROUND[q.k]).name).join(', ') : 'Idle'}</small></div></div>`).join('')}</div>
      <h3>Your fleets</h3><div style="max-height:200px;overflow:auto">${G.fleets.filter(f => f.owner === 0).map(f => `<div class="bitem" style="cursor:pointer" data-f="${f.id}"><div class="nm"><b>${esc(f.name)}</b> <span class="mut">${f.next === null ? 'at ' + esc(G.planets[f.at].name) : 'moving'}</span><small>${fleetSummary(f)}</small></div></div>`).join('') || '<span class="mut">None</span>'}</div>
      <p class="mut">Battles won ${G.stats.won} · lost ${G.stats.lost} · worlds taken ${G.stats.captured}</p><div class="row" style="justify-content:flex-end"><button class="btn pri" onclick="UI.close()">Close</button></div></div>`);
    c.querySelectorAll('td,th').forEach(td => { td.style.padding = '5px 8px'; td.style.borderBottom = '1px solid #2b3d63'; });
    c.querySelectorAll('[data-p]').forEach(el => el.onclick = () => { const p = G.planets[+el.dataset.p]; this.close(); this.selPlanet = p; this.focus(p); this.renderPlanet(); });
    c.querySelectorAll('[data-f]').forEach(el => el.onclick = () => { const f = G.fleets.find(x => x.id === +el.dataset.f); this.close(); this.selFleet = f; this.focus(this.fleetPos(f)); this.renderFleet(); });
  },
  logDlg() { this.modal(`<div style="width:min(640px,90vw)"><h2>Operations Log</h2><div style="max-height:60vh;overflow:auto">${G.log.map(l => `<div class="bitem" style="border-left:3px solid ${l.type === 'good' ? 'var(--green)' : l.type === 'bad' ? 'var(--red)' : l.type === 'warn' ? 'var(--gold)' : 'var(--line)'}"><span class="mut" style="width:56px">Day ${l.d}</span><span class="nm">${esc(l.msg)}</span></div>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" onclick="UI.close()">Close</button></div></div>`); },
  promo(r) { const R = RANKS[r]; setTimeout(() => { if (this.screen !== 'galaxy' || this.modalOpen) { this.toast(`Promoted to ${R.g} ${R.t}!`); return; } this.modal(`<div style="text-align:center;width:360px"><img src="img/${R.img}.png" style="width:120px;height:120px;object-fit:contain"><h2>Promoted</h2><p>${esc(G.commander)} is now <b>${R.g} ${R.t}</b>.</p><p class="mut">Fleets may now hold up to ${R.cap} command points.</p><button class="btn pri" onclick="UI.close()">Carry on</button></div>`); }, 300); },
  battleDlg() {
    const b = G.pending[0]; const p = G.planets[b.pid]; if (!p) { G.pending.shift(); return; }
    // validate still contested
    if (b.kind === 'space') { const A = spaceSide(p, b.att), D = spaceSide(p, b.def); if (!A.units.length || (!D.units.length && D.def <= 0)) { G.pending.shift(); return; } }
    else { if (p.owner !== 0 || !fleetsAt(p.id, b.att).some(f => f.units.some(u => u.g))) { G.pending.shift(); return; } }
    const enemy = b.att === 0 ? b.def : b.att; const playerAtt = b.att === 0; G.paused = false;
    let mine, theirs; if (b.kind === 'space') { mine = fleetsAt(p.id, 0).reduce((s, f) => s + fleetPower(f), 0) + (p.owner === 0 ? defPower(p) : 0); theirs = fleetsAt(p.id, enemy).reduce((s, f) => s + fleetPower(f), 0) + (p.owner === enemy ? defPower(p) : 0); }
    else { mine = surfacePower(p) + (p.nat && p.nat.disp === 'friendly' ? p.nat.n * 4 : 0); theirs = fleetsAt(p.id, enemy).reduce((s, f) => s + groundPower(f.units, enemy), 0); }
    const odds = mine / Math.max(1, mine + theirs);
    this.focus(p);
    const c = this.modal(`<div style="width:min(520px,90vw)"><div class="mut">${b.kind === 'space' ? 'Space battle' : 'Ground assault'} · ${esc(p.name)}</div><h2 style="color:${facColor(enemy)}">${playerAtt ? 'Engaging ' + esc(facName(enemy)) : esc(facName(enemy)) + (b.kind === 'space' ? ' attack!' : ' troops landing!')}</h2>
      <div class="bal" style="margin:10px 0"><span style="color:var(--green)">DnA ${Math.round(mine)}</span><span class="sp" style="display:flex;height:10px;border-radius:5px;overflow:hidden"><i style="width:${odds * 100}%;background:var(--green);height:10px;border-radius:0"></i><i style="width:${(1 - odds) * 100}%;background:${facColor(enemy)};height:10px;border-radius:0"></i></span><span style="color:${facColor(enemy)}">${Math.round(theirs)}</span></div>
      <p class="mut">${odds > 0.65 ? 'The odds favour us.' : odds > 0.45 ? 'An even fight. Commanding it yourself could swing it.' : 'We are outgunned. Consider retreating.'}${p.danger !== 'none' ? ' ' + DANGERS[p.danger].icon + ' ' + DANGERS[p.danger].name + ' will affect the battle.' : ''}</p>
      <div class="row" style="justify-content:flex-end;flex-wrap:wrap"><button class="btn" id="bdAuto">Auto-resolve</button>${b.kind === 'space' && fleetsAt(p.id, 0).length ? '<button class="btn warn" id="bdRet">Retreat</button>' : ''}<button class="btn pri" id="bdFight">Command the battle</button></div></div>`);
    $('bdFight').onclick = () => { G.pending.shift(); this.close(); this.startBattle(b); };
    $('bdAuto').onclick = () => { G.pending.shift(); this.close(); if (b.kind === 'space') autoSpace(p, b.att, b.def); else { const troops = []; fleetsAt(p.id, b.att).forEach(f => f.units.forEach(u => { if (u.g) troops.push({ u, f }); })); const won = autoGround(p, b.att, troops); if (!won) { log(`${p.name} held against ${facName(b.att)}.`, 'good'); fleetsAt(p.id, b.att).forEach(f => retreat(f)); } } this.dirty = true; };
    if ($('bdRet')) $('bdRet').onclick = () => { G.pending.shift(); this.close(); fleetsAt(p.id, 0).forEach(f => { f.units.forEach(u => { if (!u.g) u.hp *= rnd(0.7, 0.95); }); const own = G.planets.filter(q => q.owner === 0 && q.id !== p.id).sort((x, y) => hops(p.id, x.id) - hops(p.id, y.id))[0]; if (own) orderMove(f, own.id); else { const n = G.planets[p.lanes[0]]; orderMove(f, n.id); } }); log('Our fleet withdrew from ' + p.name + '.', 'warn'); if (p.owner === 0 && b.att !== 0) autoSpaceIfPlatforms(p, b.att); };
  },
  restartSame() { const o = G.opts || { commander: G.commander, planets: G.planets.length, enemies: G.factions.filter(f => !f.player && !f.pirate).length, difficulty: G.difficulty, seed: G.seed }; this.close(); newGame(Object.assign({}, o)); this.startGalaxy(); this.toast('Sector restarted.'); },
  gameOver(won, why) {
    setTimeout(() => { SND.setMood(won ? 'victory' : 'defeat'); this.modal(`<div style="text-align:center;width:min(480px,90vw)"><img src="img/${won ? 'o7' : 'logo'}.png" style="width:110px;height:110px;object-fit:contain"><h2 class="big" style="color:${won ? 'var(--gold)' : 'var(--red)'}">${won ? 'Sector Secured' : 'Charter Lost'}</h2>
      <p>${won ? `Every rival power has been driven out. ${esc(G.commander)} holds the sector for DnA Industries.` : why === 'capital' ? 'Your home world has fallen. Without its headquarters the Company withdraws its charter for the sector.' : 'The Company has lost its last world in the sector.'}</p><p class="mut">Day ${Math.floor(G.day)} · ${RANKS[rank()].g} ${RANKS[rank()].t} · battles won ${G.stats.won} · worlds taken ${G.stats.captured}</p>
      <div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">${won ? '<button class="btn" onclick="UI.close()">Keep playing</button>' : '<button class="btn pri" onclick="UI.close();G=null;UI.show(\'menu\');UI.loadDlg()">Load a save</button><button class="btn" onclick="UI.restartSame()">Restart this sector</button><button class="btn" onclick="UI.close();G=null;UI.show(\'menu\');UI.newGameDlg()">New game</button>'}<button class="btn${won ? ' pri' : ''}" onclick="UI.close();G=null;UI.show(\'menu\')">Main menu</button></div></div>`); }, 800);
  },
  // ---------- battles
  startBattle(spec) { this.show('battle'); B.start(spec); this.bHud(); this.bSel(); $('ending').classList.remove('on'); },
  bindBattle() {
    const cv = $('bcv');
    cv.addEventListener('pointerdown', e => { if (B.mm && e.offsetX >= B.mm.x && e.offsetX <= B.mm.x + B.mm.w && e.offsetY >= B.mm.y && e.offsetY <= B.mm.y + B.mm.h) { const fx = (e.offsetX - B.mm.x) / B.mm.w * B.W, fy = (e.offsetY - B.mm.y) / B.mm.h * B.H; if (e.button === 0) { B.cam.x = fx; B.cam.y = fy; B.clampCam(); } else B.command({ x: fx, y: fy }, null, false); return; } B.mouseDown(e, e.offsetX, e.offsetY); });
    cv.addEventListener('pointermove', e => B.mouseMove(e.offsetX, e.offsetY));
    window.addEventListener('pointerup', e => { if (this.screen === 'battle') { const r = cv.getBoundingClientRect(); B.mouseUp(e, e.clientX - r.left, e.clientY - r.top); } });
    cv.addEventListener('wheel', e => { e.preventDefault(); B.wheel(e.deltaY, e.offsetX, e.offsetY); }, { passive: false });
  },
  bHud() {
    const b = B; const enemy = b.spec.att === 0 ? b.spec.def : b.spec.att;
    $('btop').innerHTML = `<img src="img/logo.png" style="width:30px;height:30px"><b>${b.kind === 'space' ? 'Orbit of' : 'Surface of'} ${esc(b.p.name)}</b><span class="mut">${b.spec.att === 0 ? 'Assault' : 'Defense'} vs <span style="color:${enemy >= 0 ? facColor(enemy) : '#ccc'}">${enemy >= 0 ? esc(facName(enemy)) : 'the planet'}</span>${b.p.danger !== 'none' ? ' · ' + DANGERS[b.p.danger].icon + ' ' + DANGERS[b.p.danger].name : ''}</span>
      <span class="sp"></span><span id="bcount" class="bal"></span><button class="btn sm" onclick="B.paused=!B.paused;UI.bHud()">${b.paused ? '▶ Resume' : '❚❚ Pause'}</button><button class="btn sm warn" onclick="UI.confirmRetreat()">Retreat</button><button class="btn sm" onclick="UI.battleMenu()">Menu</button>`;
    const ab = b.kind === 'space' ? [['q', 'Overcharge', '+50% damage 6s'], ['e', 'Launch Wasps', 'Monarch carriers'], ['r', 'Damage control', 'Repair 20% hull'], ['x', 'Attack-move', 'Then click']]
      : [['q', 'Frag grenade', 'At cursor'], ['e', 'Smoke', 'At cursor, 1 per team'], ['r', 'Trauma kits', 'Wounded heal'], ['f', 'Special', 'Turret / rally / demo']];
    $('babil').innerHTML = ab.filter(x => x[0] !== 'x').map(([k, n, d]) => `<button class="btn" data-k="${k}" title="${esc(d)}"><kbd>${k.toUpperCase()}</kbd><b style="display:block;margin-top:6px">${n}</b><small class="mut">${d}</small><i class="cdov"></i><span class="cdtx"></span></button>`).join('');
    $('babil').querySelectorAll('button').forEach(bt => bt.onclick = () => B.ability(bt.dataset.k));
    const fi = { line: '▬', column: '▮', wedge: '▲', block: '■', spread: '⁘' };
    $('bcmd').innerHTML = `<button class="btn${b.amove ? ' on' : ''}" onclick="B.armAmove()" title="Click a spot: units move there and fight anything on the way"><kbd>X</kbd>⚔ Attack<br>move</button><button class="btn" onclick="B.key('h',true)" title="Stop and hold ground"><kbd>H</kbd>✋ Hold</button><button class="btn" onclick="UI.bStop()" title="Cancel orders">■ Stop</button>
      <div class="fl">Formation <kbd>Z</kbd></div>` + Object.keys(B.FORMS).map(f => `<button class="btn${B.form === f ? ' on' : ''}" onclick="B.setForm('${f}')" title="${B.FORMS[f]} formation. Right-drag on the ground to set its width and facing.">${fi[f]} ${B.FORMS[f]}</button>`).join('');
  },
  bStop() { B.sel.forEach(e => { e.order = null; e.target = null; }); },
  bSel(force) {
    const L = [...B.sel].filter(e => e.alive);
    if (!L.length) { this.bSelKey = ''; $('bsel').innerHTML = `<span class="help">Drag to select your ${B.kind === 'space' ? 'ships' : 'troops'}. Right-click to move or attack, or right-drag to place them in formation. ${B.kind === 'ground' ? 'Yellow rings are passive, blue are friendly, red are hostile. Medics can treat passive natives and wildlife to win them over.' : ''}</span>`; return; }
    const nm = k => SHIPS[k] ? SHIPS[k].name : GROUND[k] ? GROUND[k].name : k === 'sentry' ? 'Sentry turret' : k;
    const short = k => { const w = nm(k).replace(/^(Nova Corps|Nova|DnA)\s+/i, '').split(/\s+/); return (w[0].length < 5 && w[1] ? w[0] + ' ' + w[1] : w[0]).slice(0, 10); };
    // one card per unit while it fits, otherwise one card per type with a count
    const groups = {}; L.forEach(e => (groups[e.kind] = groups[e.kind] || []).push(e)); const perUnit = L.length <= 14;
    const cards = perUnit ? L.slice().sort((a, b) => a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id - b.id).map(e => ({ k: e.kind, list: [e], id: e.id })) : Object.keys(groups).map(k => ({ k, list: groups[k], id: 'k' + k }));
    const key = cards.map(c => c.id + ':' + c.list.length).join(',');
    const hpOf = c => c.list.reduce((s, e) => s + e.hp, 0) / c.list.reduce((s, e) => s + e.maxhp, 0);
    if (key === this.bSelKey && !force) { $('bsel').querySelectorAll('.pc').forEach((el, i) => { const c = cards[i]; if (!c) return; const f = clamp(hpOf(c), 0, 1); const bar = el.querySelector('.ph b'); bar.style.width = f * 100 + '%'; bar.style.background = f > 0.5 ? '#5fe07f' : f > 0.25 ? '#e8c547' : '#ff5a4a'; }); return; }
    this.bSelKey = key; this.bCards = cards;
    $('bsel').innerHTML = cards.map((c, i) => { const e = c.list[0], f = clamp(hpOf(c), 0, 1), url = R3.portrait(e);
      return `<div class="pc" data-i="${i}" title="${esc(nm(c.k))}${c.list.length > 1 ? ' ×' + c.list.length : ''}. Click to select only ${c.list.length > 1 ? 'these' : 'this one'}, shift-click to drop, double-click for every one of this type.">${url ? `<img src="${url}">` : ''}<span class="pn">${esc(short(c.k))}</span>${c.list.length > 1 ? `<span class="pk">×${c.list.length}</span>` : ''}${e.vet >= 1 ? '<span class="pv">★</span>' : ''}<span class="ph"><b style="width:${f * 100}%;background:${f > 0.5 ? '#5fe07f' : f > 0.25 ? '#e8c547' : '#ff5a4a'}"></b></span></div>`; }).join('');
    $('bsel').querySelectorAll('.pc').forEach(el => { const c = cards[+el.dataset.i];
      el.onclick = ev => { if (ev.shiftKey) c.list.forEach(e => B.sel.delete(e)); else { B.sel.clear(); c.list.forEach(e => B.sel.add(e)); } SND.play('select'); this.bSel(); };
      el.ondblclick = () => { B.sel.clear(); B.ents.forEach(o => { if (o.alive && o.team === 'P' && o.kind === c.k) B.sel.add(o); }); const e = c.list[0]; B.cam.x = e.x; B.cam.y = e.y; B.clampCam(); this.bSel(); }; });
  },
  // recharge and charges on the ability buttons
  abilTick() { const box = $('babil'); if (!box) return; const sel = [...B.sel].filter(e => e.alive);
    box.querySelectorAll('button').forEach(bt => { const k = bt.dataset.k, ov = bt.querySelector('.cdov'), tx = bt.querySelector('.cdtx'); if (!ov) return; let f = 0, txt = '', off = false;
      if (B.kind === 'space') { const left = B.cds[k] || 0, max = { q: 25, e: 30, r: 40 }[k] || 1; if (left > 0) { f = left / max; txt = Math.ceil(left) + 's'; off = true; } else txt = 'Ready'; }
      else { const sum = f2 => sel.reduce((a, e) => a + (f2(e) || 0), 0);
        const n = k === 'q' ? sum(e => e.nades) : k === 'e' ? sum(e => e.smokes) : k === 'r' ? sum(e => e.kits) : sum(e => (e.turret || 0) + (e.demo || 0) + (e.gd && e.gd.aura && e.lead && !e.rallyUsed ? 1 : 0));
        if (!sel.length) txt = ''; else { txt = n + ' left'; off = n === 0; } }
      ov.style.height = (f * 100) + '%'; tx.textContent = txt; bt.classList.toggle('cdoff', off); }); },
  bHudTick() { const now = performance.now(); if (now - (this.lastB || 0) < 100) return; this.lastB = now; if (!B.active) return; this.abilTick(); const P = B.ents.filter(e => e.alive && e.team === 'P').length, E = B.ents.filter(e => B.required(e)).length; const el = $('bcount'); if (el) el.innerHTML = `<span style="color:#5fe07f">${P} ours</span> · <span style="color:#ff8a7a">${E} hostile</span>`; this.bSel(); },
  confirmRetreat() { B.paused = true; this.modal(`<h2>Retreat?</h2><p class="mut">Your forces pull out and the battle counts as lost. Survivors take some damage on the way out.</p><div class="row" style="justify-content:flex-end"><button class="btn" onclick="UI.close();B.paused=false">Keep fighting</button><button class="btn warn" onclick="UI.close();B.retreat()">Retreat</button></div>`); },
  battleMenu() { B.paused = true; this.modal(`<div class="col" style="width:280px"><h2 style="text-align:center">Battle paused</h2><button class="btn pri" onclick="UI.close();B.paused=false;UI.bHud()">Resume</button><button class="btn" onclick="UI.settingsDlg()">Settings</button><button class="btn" onclick="UI.helpDlg()">How to Play</button><button class="btn warn" onclick="UI.close();UI.confirmRetreat()">Retreat</button></div>`); },
  battleOver(won, retreated) {
    const b = B; const ALL = b.all(); const lost = ALL.filter(e => !e.alive && e.team === 'P' && !e.temp).length, killed = ALL.filter(e => !e.alive && (e.team === 'E' || e.disp === 'hostile')).length;
    let note = ''; if (b.kind === 'ground' && won && b.spec.att === 0) note = `${esc(b.p.name)} will be ours.`;
    const nat = ALL.find(e => e.team === 'N'); if (nat && b.kind === 'ground') note += ` The natives are now ${b.ents.filter(e => e.team === 'N' && e.alive).length ? b.ents.find(e => e.team === 'N' && e.alive).disp : 'gone'}.`;
    $('ending').innerHTML = `<div class="card" style="text-align:center;width:min(440px,90vw)"><h2 class="big" style="color:${won ? 'var(--gold)' : 'var(--red)'}">${won ? 'Victory' : retreated ? 'Withdrawn' : 'Defeat'}</h2><p>${killed} enemies destroyed · ${lost} of ours lost</p><p class="mut">${note}</p><button class="btn pri" id="bdone">Return to galaxy</button></div>`;
    $('ending').classList.add('on'); $('bdone').onclick = () => { b.apply(); $('ending').classList.remove('on'); this.show('galaxy'); this.renderTop(); this.renderPlanet(); this.renderFleet(); };
  },
  // ---------- encyclopedia
  bindEncy() { $('eBack').onclick = () => { this.show(this.encyBack || 'menu'); if (this.encyBack === 'galaxy') { this.renderTop(); } }; $('eSearch').oninput = () => this.encyList(); },
  encyEntries() {
    if (this._ency) return this._ency; const E = [];
    E.push({ cat: 'Start Here', title: 'How to Play', html: () => $('mcard') && this.helpHtml() });
    CODEX.forEach(c => E.push({ cat: c.cat, title: c.title, html: () => `${c.key ? `<p><kbd>${esc(c.key)}</kbd>${c.who ? ' <span class="mut">' + esc(c.who) + '</span>' : ''}</p>` : c.who ? `<p class="mut">${esc(c.who)}</p>` : ''}<p>${esc(c.body)}</p>${c.tip ? `<p><span class="pickw">Tip:</span> ${esc(c.tip)}</p>` : ''}` }));
    LORE.forEach(l => E.push({ cat: l.cat, title: l.title, md: l.md }));
    const stat = (o) => `<div class="stat">${Object.entries(o).map(([k, v]) => `<div><small>${k}</small>${v}</div>`).join('')}</div>`;
    Object.keys(SHIPS).forEach(k => { const d = SHIPS[k]; E.push({ cat: 'Ships of the Line', title: d.name, html: () => `<p class="mut">${d.cls} · serial ${d.serial}-000</p><canvas class="shipc" data-k="${k}" width="300" height="160" style="width:300px;height:160px;background:#0a1222;border-radius:8px;border:1px solid #2b3d63"></canvas><p><b>${ROLES[k].role}.</b> ${esc(d.desc)}</p><p><span class="good">▲ Strong vs:</span> ${esc(ROLES[k].strong)}.<br><span class="bad">▼ Weak vs:</span> ${esc(ROLES[k].weak)}.<br><b>Pick it:</b> ${esc(ROLES[k].pick)}</p>${stat({ Hull: d.hp, Damage: d.dmg + ' / ' + d.rof + 's', Range: d.range, Speed: d.spd, Cost: '¤' + d.cost, 'Command pts': d.cp, Shipyard: 'Level ' + d.yard, Research: d.tech ? TECHS.find(t => t.id === d.tech).name : 'None' })}<p class="mut">Rival powers field the same hull class as the "${ENEMY_SHIP_NAMES[k]}".</p>` }); });
    Object.keys(GROUND).forEach(k => { const d = GROUND[k]; E.push({ cat: 'Ground Forces', title: d.name, html: () => `<p><b>${ROLES[k].role}.</b> ${esc(d.desc)}</p><p><span class="good">▲ Strong vs:</span> ${esc(ROLES[k].strong)}.<br><span class="bad">▼ Weak vs:</span> ${esc(ROLES[k].weak)}.<br><b>Pick it:</b> ${esc(ROLES[k].pick)}</p>${stat({ Troops: d.size, Health: d.hp + ' each', Damage: d.dmg + ' / ' + d.rof + 's', Range: d.range, Cost: '¤' + d.cost, Barracks: 'Level ' + d.barracks, Research: d.tech ? TECHS.find(t => t.id === d.tech).name : 'None' })}<p class="mut">White armor marks new troops. Squads that survive a battle earn green armor: +25% health and damage, per Company tradition.</p>` }); });
    Object.keys(STRUCTS).forEach(k => { const s = STRUCTS[k]; E.push({ cat: 'Structures', title: s.name, html: () => `<p>${esc(s.desc)}</p>${stat({ Levels: s.max, Costs: s.cost.map(c => '¤' + c).join(' / '), Days: s.days.join(' / ') })}` }); });
    E.push({ cat: 'The Galaxy', title: 'Planet Types', html: () => Object.values(PLANET_TYPES).map(t => `<p><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:radial-gradient(${t.c1},${t.c2});vertical-align:middle"></span> <b>${t.name}</b></p>`).join('') + '<p class="mut">Type sets how a world looks and the ground you fight on. Size sets how many structures fit.</p>' });
    Object.keys(RESOURCES).forEach(k => { const r = RESOURCES[k]; E.push({ cat: 'Resources', title: r.name, html: () => `<p style="font-size:40px;margin:0">${r.icon}</p><p>${esc(r.desc)}</p>` }); });
    Object.keys(DANGERS).filter(k => k !== 'none').forEach(k => { const r = DANGERS[k]; E.push({ cat: 'Dangers', title: r.name, html: () => `<p style="font-size:40px;margin:0">${r.icon}</p><p>${esc(r.desc)}</p>` }); });
    Object.keys(NATIVES).forEach(k => { const n = NATIVES[k]; E.push({ cat: 'Natives', title: n.name, html: () => `<p>${esc(n.desc)}</p>${stat({ Health: n.unit.hp, Damage: n.unit.dmg, Range: n.unit.range, Speed: n.unit.spd })}<p class="mut">Natives start hostile, friendly or passive. Passive natives turn hostile if your troops hurt them, and friendly if you send aid, treat them with a medic, or kill whatever attacks them. Friendly natives can be annexed peacefully and fight beside you.</p>` }); });
    Object.keys(FAUNA).forEach(k => { const n = FAUNA[k]; E.push({ cat: 'Wildlife', title: n.name, html: () => `<p>${esc(n.desc)}</p>${stat({ Health: n.unit.hp, Damage: n.unit.dmg, Speed: n.unit.spd, Pack: n.pack.join('–') })}` }); });
    E.push({ cat: 'Wildlife', title: BEHEMOTH.name, html: () => `<p>The apex predator of the frontier: a walking hill of plate and spines. Worlds marked with Apex Predators have one, and it fights everyone who lands. Killing it removes the danger for good.</p>${stat({ Health: BEHEMOTH.unit.hp, Damage: BEHEMOTH.unit.dmg })}` });
    FACTIONS.forEach(f => E.push({ cat: 'Rival Powers', title: f.name, html: () => `<p><span style="display:inline-block;width:16px;height:16px;background:${f.color};border-radius:3px;vertical-align:middle"></span> <b>${esc(f.traitDesc)}</b></p><p>${esc(f.desc)}</p>` }));
    E.push({ cat: 'Rival Powers', title: 'Haven Pirates', html: () => '<p>Loose bands that drift out of Pirate Haven worlds and hit whoever holds them. They do not hold territory.</p>' });
    TECHS.forEach(t => E.push({ cat: 'Development Research', title: t.name, html: () => `<p>${esc(t.desc)}</p>${stat({ Cost: '✦ ' + t.cost, Requires: t.req.map(r => TECHS.find(x => x.id === r).name).join(', ') || 'Nothing' })}` }));
    return this._ency = E;
  },
  helpHtml() { const tmp = document.createElement('div'); this.helpDlg(); tmp.innerHTML = $('mcard').innerHTML; this.close(); tmp.querySelector('.row:last-child') && tmp.querySelector('.row:last-child').remove(); const h2 = tmp.querySelector('h2'); if (h2) h2.remove(); return tmp.innerHTML; },
  openEncy(back, title) { this.encyBack = back || 'menu'; if (back === 'galaxy' && G) G.paused = true; this.show('ency'); this.encyList(); this.encyOpen(title || this.encyCur || 'DnA Industries'); },
  encyList() {
    const q = $('eSearch').value.trim().toLowerCase(); const E = this.encyEntries(); let h = '', cat = '';
    E.forEach(e => { if (q && !e.title.toLowerCase().includes(q) && !(e.md || '').toLowerCase().includes(q) && !e.cat.toLowerCase().includes(q)) return; if (e.cat !== cat) { cat = e.cat; h += `<div class="cat">${esc(cat)}</div>`; } h += `<div class="it ${e.title === this.encyCur ? 'on' : ''}" data-t="${esc(e.title)}">${esc(e.title)}</div>`; });
    $('eList').innerHTML = h; $('eList').querySelectorAll('.it').forEach(el => el.onclick = () => { this.encyOpen(el.dataset.t); SND.play('click'); });
  },
  encyOpen(title) {
    const e = this.encyEntries().find(x => x.title === title); if (!e) return; this.encyCur = title;
    $('eArt').innerHTML = `<div class="mut" style="text-transform:uppercase;letter-spacing:.14em;font-size:12px">${esc(e.cat)}</div><h1>${esc(e.title)}</h1>` + (e.md ? md2html(e.md) : e.html());
    $('eArt').scrollTop = 0; $('eArt').querySelectorAll('a[data-l]').forEach(a => a.onclick = () => { this.encyOpen(a.dataset.l); this.encyList(); });
    $('eArt').querySelectorAll('canvas.shipc').forEach(c => { const ctx = c.getContext('2d'); const d = SHIPS[c.dataset.k]; ctx.translate(150, 80); const s = Math.min(3.2, 60 / d.size); ctx.scale(s, s); drawPoly(ctx, SHAPES[d.shape], d.size); ctx.fillStyle = '#1d2a47'; ctx.fill(); ctx.strokeStyle = PLAYER_COLOR; ctx.lineWidth = 1.5 / s * 1.5; ctx.stroke(); ctx.fillStyle = '#d9ab3f'; if (d.size > 14) ctx.fillRect(-d.size * 0.5, -d.size * 0.06, d.size * 1.1, d.size * 0.12); ctx.beginPath(); ctx.arc(d.size * 0.35, 0, Math.max(1.5, d.size * 0.12), 0, 7); ctx.fill(); });
    this.encyList();
  },
};

function fleetSummary(f) { const c = {}; f.units.forEach(u => c[u.k] = (c[u.k] || 0) + 1); return Object.keys(c).map(k => `${c[k]} ${esc(unitName(k, f.owner))}`).join(', ') || 'Empty'; }
function pathEta(f) { let d = 0, at = f.at; const nodes = f.next !== null ? [f.next, ...f.path] : f.path; let first = true; for (const n of nodes) { const a = G.planets[at], b = G.planets[n]; let len = a.worm === b.id ? 120 : dist(a, b); if (first && f.next !== null) len *= (1 - f.prog); first = false; d += len / fleetSpeed(f); at = n; } return Math.max(1, Math.ceil(d)); }
function autoSpaceIfPlatforms(p, att) { if (defPower(p) > 0 && fleetsAt(p.id, att).length) autoSpace(p, att, 0); }

// Minimal markdown for vault notes
function md2html(md) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[([^\]|]+)\\?\|([^\]]+)\]\]/g, (m, a, b) => `<a data-l="${a}">${b}</a>`).replace(/\[\[([^\]]+)\]\]/g, (m, a) => `<a data-l="${a}">${a}</a>`);
  const lines = md.split('\n'); let h = '', inList = false, table = null;
  const flushT = () => { if (table) { h += '<table>' + table.map((r, i) => '<tr>' + r.map(c => i === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</table>'; table = null; } };
  for (let l of lines) {
    if (/^\|/.test(l)) { if (inList) { h += '</ul>'; inList = false; } const cells = l.replace(/\\\|/g, '\u0001').split('|').slice(1, -1).map(c => c.trim().replace(/\u0001/g, '|')); if (cells.every(c => /^-+$/.test(c))) continue; (table = table || []).push(cells); continue; } else flushT();
    if (/^- /.test(l)) { if (!inList) { h += '<ul>'; inList = true; } h += `<li>${inline(l.slice(2))}</li>`; continue; } else if (inList) { h += '</ul>'; inList = false; }
    const img = l.match(/^!\[\]\(([^)]+)\)/); if (img) { if (img[1]) h += `<img src="img/${img[1]}" class="${/^[eo]\d/.test(img[1]) ? 'ins' : ''}" alt="">`; continue; }
    if (/^## /.test(l)) h += `<h2>${inline(l.slice(3))}</h2>`; else if (/^### /.test(l)) h += `<h2>${inline(l.slice(4))}</h2>`; else if (l.trim()) h += `<p>${inline(l)}</p>`;
  }
  flushT(); if (inList) h += '</ul>'; return h;
}

// ===== Galaxy renderer =====
function drawPlanetIcon(ctx, p, x, y, r) {
  const t = PLANET_TYPES[p.type]; const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, t.c1); g.addColorStop(1, t.c2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  if (p.type === 'gas') { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = r * 0.15; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x - r, y + i * r * 0.35); ctx.lineTo(x + r, y + i * r * 0.35 + r * 0.1); ctx.stroke(); } ctx.restore(); }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.2, r, 0, 7); ctx.arc(x, y, r, 0, 7, true); ctx.fill();
  if (p.ring) { ctx.strokeStyle = 'rgba(220,210,190,.5)'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.45, -0.35, 0, 7); ctx.stroke(); }
}
function drawGalaxy() {
  const cv = $('gcv'); const ctx = cv.getContext('2d'); const W = cv.clientWidth, H = cv.clientHeight; const z = UI.cam.z, cam = UI.cam; const t = performance.now() / 1000;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.fillStyle = '#05080f'; ctx.fillRect(0, 0, W, H);
  // nebula background (cached)
  if (!UI.neb || UI.neb.seed !== G.seed) { const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d'); const r = seeded(G.seed); for (let i = 0; i < 9; i++) { const cx = r() * 1024, cy = r() * 640, rr = 200 + r() * 260; const col = ['80,60,160', '40,90,160', '160,60,90', '40,140,120'][Math.floor(r() * 4)]; for (const ox of [-1024, 0, 1024]) for (const oy of [-640, 0, 640]) { const g = x.createRadialGradient(cx + ox, cy + oy, 10, cx + ox, cy + oy, rr); g.addColorStop(0, `rgba(${col},.22)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 1024, 640); } } for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.7})`; x.fillRect(r() * 1024, r() * 640, r() < 0.1 ? 2 : 1, 1); } UI.neb = { c, seed: G.seed }; }
  const bx = -cam.x * 0.15 * z % 1024, by = -cam.y * 0.15 * z % 640; for (let ix = -1; ix < W / 1024 + 1; ix++) for (let iy = -1; iy < H / 640 + 1; iy++) ctx.drawImage(UI.neb.c, bx + ix * 1024, by + iy * 640);
  ctx.save(); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
  // territory glow
  G.planets.forEach(p => { if (p.owner < 0 || !(p.seen)) return; const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 130); g.addColorStop(0, facColor(p.owner) + '30'); g.addColorStop(1, facColor(p.owner) + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 130, 0, 7); ctx.fill(); });
  // lanes
  G.planets.forEach(a => a.lanes.forEach(id => { if (id < a.id) return; const b = G.planets[id]; if (!a.seen && !b.seen) return; const same = a.owner === b.owner && a.owner >= 0; ctx.strokeStyle = same ? facColor(a.owner) + '90' : 'rgba(120,150,200,.28)'; ctx.lineWidth = same ? 2 : 1.3; if (a.worm === b.id) { ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(180,140,255,.6)'; } ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }));
  // planned path of selected fleet
  const sf = UI.selFleet; if (sf && G.fleets.includes(sf) && sf.next !== null) { const pos = UI.fleetPos(sf); ctx.strokeStyle = '#7fe08a'; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.moveTo(pos.x, pos.y); [sf.next, ...sf.path].forEach(id => ctx.lineTo(G.planets[id].x, G.planets[id].y)); ctx.stroke(); ctx.setLineDash([]); }
  // planets
  G.planets.forEach(p => {
    const r = 12 + p.size * 3; const vis = visible(p.id);
    if (!p.seen) { ctx.fillStyle = '#1a2235'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.7, 0, 7); ctx.fill(); ctx.fillStyle = '#56627a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', p.x, p.y + 5); return; }
    drawPlanetIcon(ctx, p, p.x, p.y, r);
    if (!vis) { ctx.fillStyle = 'rgba(5,8,15,.45)'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1, 0, 7); ctx.fill(); }
    ctx.strokeStyle = facColor(p.owner); ctx.lineWidth = p.owner === -1 ? 1 : 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, 7); ctx.stroke();
    if (UI.selPlanet === p) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.lineDashOffset = t * 10; ctx.beginPath(); ctx.arc(p.x, p.y, r + 11, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (p.capital && p.owner >= 0) { ctx.fillStyle = '#d9ab3f'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', p.x, p.y - r - 9); }
    if (blockaded(p) && vis) { ctx.strokeStyle = `rgba(255,80,60,${0.5 + 0.4 * Math.sin(t * 5)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r + 9, 0, 7); ctx.stroke(); }
    if (z > 0.45) {
      ctx.textAlign = 'center'; ctx.font = '600 13px Segoe UI, sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(p.name, p.x + 1, p.y + r + 20); ctx.fillStyle = p.owner === 0 ? '#bff0c8' : '#e2e8f2'; ctx.fillText(p.name, p.x, p.y + r + 19);
      ctx.font = '12px Segoe UI Symbol, sans-serif'; let ic = RESOURCES[p.res].icon; if (p.danger !== 'none') ic += ' ' + DANGERS[p.danger].icon; if (p.nat) ic += ' ' + (p.nat.disp === 'hostile' ? '✖' : p.nat.disp === 'friendly' ? '✔' : '●'); ctx.fillStyle = '#c9b48a'; ctx.fillText(ic, p.x, p.y + r + 34);
      if (p.queue.length && p.owner === 0) { ctx.fillStyle = '#3faa5c'; ctx.fillRect(p.x - r, p.y + r + 38, 2 * r * (p.queue[0].t / p.queue[0].total), 3); }
    }
  });
  // fleets
  UI.fleetMarkers().forEach(m => { const f = m.f; ctx.save(); ctx.translate(m.x, m.y); let ang = 0; if (f.next !== null) { const a = G.planets[f.at], b = G.planets[f.next]; ang = Math.atan2(b.y - a.y, b.x - a.x); } ctx.rotate(ang);
    ctx.fillStyle = facColor(f.owner); ctx.strokeStyle = UI.selFleet === f ? '#fff' : '#000'; ctx.lineWidth = UI.selFleet === f ? 2 : 1; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-7, 6); ctx.lineTo(-4, 0); ctx.lineTo(-7, -6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.rotate(-ang);
    if (z > 0.5) { ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(f.units.length, 9, -6); if (f.units.some(u => u.g)) { ctx.fillStyle = '#d9ab3f'; ctx.fillText('⛨', 9, 10); } }
    ctx.restore(); });
  ctx.restore();
  if (G.paused) { ctx.fillStyle = 'rgba(217,171,63,.9)'; ctx.font = 'bold 14px Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PAUSED · Space to resume', W / 2 - 190, 70); }
}

window.addEventListener('load', () => { UI.init(); if (window.U3D) U3D.load(); });
