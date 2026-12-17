import sys, math, bpy, bmesh
sys.path.insert(0, '/home/user/blend')
from lib import *
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
KIND = args[0] if args else 'rifle'
ARMOR = args[1] if len(args) > 1 else 'white'
OUT = args[2] if len(args) > 2 else f'/home/user/blend/out/trooper_{KIND}_{ARMOR}.glb'
SAMPLES = int(args[3]) if len(args) > 3 else 64
reset()

# ---------- palette (name: srgb hex, roughness, metalness, emissive)
PAL = {
  'armor': ({'white': '#e4e2dc', 'green': '#3f7a45', 'rival': '#5a5d66'}[ARMOR], 0.22, 0.0, 0),
  'suit': ('#15171c', 0.72, 0.0, 0), 'glove': ('#0d0e11', 0.45, 0.0, 0), 'belt': ('#121316', 0.5, 0.1, 0),
  'gold': ('#c99a3a', 0.3, 1.0, 0), 'visor': ('#050608', 0.08, 0.2, 0), 'gun': ('#20263a', 0.42, 0.35, 0),
  'gundk': ('#0c0e14', 0.5, 0.3, 0), 'cell': ('#3a8cff', 0.3, 0.0, 3.0), 'red': ('#b8231e', 0.5, 0.0, 0),
  'pack': ('#2a2f3c', 0.6, 0.2, 0), 'olive': ('#4a5236', 0.8, 0.0, 0), 'metal': ('#8a9098', 0.35, 0.9, 0),
  'skin': ('#c08c6c', 0.6, 0.0, 0), 'inner': ('#08090b', 0.9, 0.0, 0),
}
def M(k): c, r, m, e = PAL[k]; mm = mat(k, srgb(c), r, m); mm['pal'] = k; return mm
def tag(ob, k): return setmat(ob, M(k))

def skin(name, verts, edges, radii, root=0, lv=2):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, edges, []); ob = link(bpy.data.objects.new(name, me))
    mod(ob, 'SKIN', use_smooth_shade=True)
    for i, r in enumerate(radii): me.skin_vertices[0].data[i].radius = r
    me.skin_vertices[0].data[root].use_root = True
    subsurf(ob, lv); apply_mods(ob); smooth(ob); return ob

# ---------- body (face -Y, z up, meters)
HIP = 0.93
RS, RE, RW = (0.205, 0, 1.43), (0.27, -0.12, 1.17), (0.125, -0.33, 1.195)
LS, LE, LW = (-0.205, 0, 1.43), (-0.17, -0.27, 1.20), (0.075, -0.50, 1.27)
core_v = [(0, 0, HIP), (0, 0, 1.06), (0, 0, 1.22), (0, 0, 1.37), (0, 0, 1.47), (0, 0, 1.60), (0, 0, 1.70)]
core_r = [(0.15, 0.105), (0.13, 0.092), (0.15, 0.1), (0.18, 0.105), (0.065, 0.06), (0.092, 0.1), (0.07, 0.08)]
v = core_v + [RS, RE, RW, LS, LE, LW]
e = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (3, 7), (7, 8), (8, 9), (3, 10), (10, 11), (11, 12)]
r = core_r + [(0.058, 0.058), (0.045, 0.045), (0.036, 0.034)] * 2
body = tag(skin('body', v, e, r), 'suit')
core = skin('core', core_v[:5], [(0, 1), (1, 2), (2, 3), (3, 4)], core_r[:5])
mod(core, 'DISPLACE', strength=0.014, mid_level=0); apply_mods(core)

def gloves(w, el):
    d = (Vector(w) - Vector(el)).normalized()
    g = sphere('glove', 0.045, loc=Vector(w) + d * 0.04, scale=(1, 1, 1)); g.scale = (0.9, 1.1, 0.75)
    g.rotation_euler = d.to_track_quat('Y', 'Z').to_euler(); return tag(g, 'glove')
parts = [body, gloves(RW, RE), gloves(LW, LE)]

# ---------- armor plates projected onto the torso
def mirror_pts(p): return [(-x, z) for (x, z) in reversed(p)]
chestR = [(0.025, 1.425), (0.185, 1.425), (0.195, 1.30), (0.13, 1.215), (0.03, 1.245)]
pl = []
pl.append(plate_on('chestR', chestR, core, 0.013, dense=4))
pl.append(plate_on('chestL', mirror_pts(chestR), core, 0.013, dense=4))
collar = [(-0.165, 1.485), (0.165, 1.485), (0.175, 1.44), (0.03, 1.355), (0, 1.335), (-0.03, 1.355), (-0.175, 1.44)]
pl.append(plate_on('collar', collar, core, 0.012, dense=4, offset=0.014))
pl.append(plate_on('abs1', [(-0.075, 1.225), (0.075, 1.225), (0.082, 1.125), (-0.082, 1.125)], core, 0.013, dense=3))
pl.append(plate_on('abs2', [(-0.072, 1.11), (0.072, 1.11), (0.06, 1.02), (-0.06, 1.02)], core, 0.013, dense=3))
pl.append(plate_on('back', [(-0.17, 1.44), (0.17, 1.44), (0.16, 1.2), (0.08, 1.15), (-0.08, 1.15), (-0.16, 1.2)], core, 0.012, sign=1, dense=4))
for p in pl: tag(p, 'armor')
parts += pl
# collar point diamond and chest insignia
dm = sphere('diamond', 0.012, loc=(0, -0.122, 1.352), seg=4, rings=2); dm.scale = (0.85, 0.35, 1.4); tag(dm, 'gold'); parts.append(dm)
# belt
bt = cyl('belt', 0.152, 0.152, 0.05, seg=32, loc=(0, 0, 0.955)); bt.scale = (1, 0.72, 1); tag(bt, 'belt'); parts.append(bt)
bk = box('buckle', (0.05, 0.012, 0.035), loc=(0, -0.112, 0.955)); bevel(bk, 0.004, 2); apply_mods(bk); tag(bk, 'gold'); parts.append(bk)

# pauldrons
def pauldron(side):
    s = sphere('pauldron', 0.09, seg=32, rings=16)
    bm = bmesh.new(); bm.from_mesh(s.data)
    bmesh.ops.delete(bm, geom=[vv for vv in bm.verts if vv.co.z < -0.02], context='VERTS'); bm.to_mesh(s.data); bm.free()
    s.scale = (0.95, 1.15, 0.85); s.location = (side * 0.21, 0.005, 1.415); s.rotation_euler = (0, side * 0.42, 0)
    mod(s, 'SOLIDIFY', thickness=0.012, offset=-1); subsurf(s, 1); apply_mods(s); smooth(s); return tag(s, 'armor')
parts += [pauldron(1), pauldron(-1)]

# forearm bracers
def bracer(w, el):
    a, b = Vector(el), Vector(w); d = b - a; L = d.length
    c = cyl('bracer', 0.05, 0.043, L * 0.72, seg=24, caps=False)
    c.location = a + d * 0.52; c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    mod(c, 'SOLIDIFY', thickness=0.008, offset=1); bevel(c, 0.003, 2); apply_mods(c); smooth(c, 50); return tag(c, 'armor')
parts += [bracer(RW, RE), bracer(LW, LE)]

# helmet
hp = [(0.128, 1.505), (0.121, 1.52), (0.116, 1.56), (0.118, 1.6), (0.124, 1.628), (0.129, 1.636), (0.123, 1.645),
      (0.118, 1.665), (0.108, 1.695), (0.088, 1.72), (0.055, 1.737), (0.0, 1.743)]
hm = lathe('helmet', hp, seg=40); hm.scale = (0.94, 1.08, 1)
mod(hm, 'SOLIDIFY', thickness=0.008, offset=-1); apply_mods(hm)
slit = box('slit', (0.15, 0.08, 0.024), loc=(0, -0.12, 1.603)); bevel(slit, 0.006, 2); apply_mods(slit)
bo = mod(hm, 'BOOLEAN', operation='DIFFERENCE', object=slit, solver='EXACT'); apply_mods(hm); bpy.data.objects.remove(slit)
subsurf(hm, 1); apply_mods(hm); smooth(hm, 35); tag(hm, 'armor'); parts.append(hm)
inner = sphere('hinner', 0.112, loc=(0, 0, 1.61), seg=24); inner.scale = (0.92, 1.05, 1.0); tag(inner, 'visor'); parts.append(inner)
# chin vent detail
cv = box('chin', (0.05, 0.01, 0.012), loc=(0, -0.131, 1.54)); bevel(cv, 0.003, 2); apply_mods(cv); tag(cv, 'inner'); parts.append(cv)

# ---------- rifle (built along -Y from the butt at origin)
def bev(ob, w=0.006, seg=2): bevel(ob, w, seg); apply_mods(ob); smooth(ob, 40); return ob
def rifle(kind):
    G = []
    L = 1.35 if kind == 'spotter' else 1.0
    if kind == 'heavy':
        G += [tag(bev(box('rcv', (0.075, 0.55, 0.13), loc=(0, -0.27, 0))), 'gun'),
              tag(bev(box('pad', (0.078, 0.05, 0.15), loc=(0, 0.02, -0.01))), 'gundk')]
        for i in range(3):
            a = i / 3 * math.tau
            G.append(tag(cyl('brl', 0.012, 0.012, 0.36, seg=12, loc=(math.cos(a) * 0.025, -0.68, math.sin(a) * 0.025 + 0.01), rot=(math.pi / 2, 0, 0)), 'gundk'))
        G.append(tag(bev(cyl('drum', 0.075, 0.075, 0.07, seg=32, loc=(0, -0.2, -0.11), rot=(0, math.pi / 2, 0)), 0.008), 'gundk'))
        G.append(tag(box('cellw', (0.078, 0.16, 0.03), loc=(0, -0.38, 0.02)), 'cell'))
        G.append(tag(box('gs', (0.0765, 0.5, 0.008), loc=(0, -0.27, 0.05)), 'gold'))
        G.append(tag(bev(box('grip', (0.032, 0.045, 0.1), loc=(0, -0.35, -0.11), rot=(0.25, 0, 0))), 'gundk'))
        return G
    G.append(tag(bev(box('rcv', (0.056, 0.40, 0.10), loc=(0, -0.20, 0))), 'gun'))
    G.append(tag(bev(box('upf', (0.05, 0.22 * L, 0.072), loc=(0, -0.40 - 0.11 * L, 0.012))), 'gun'))
    G.append(tag(bev(box('pad', (0.058, 0.05, 0.13), loc=(0, 0.015, -0.012))), 'gundk'))
    G.append(tag(bev(box('stk', (0.05, 0.13, 0.075), loc=(0, -0.075, -0.075), rot=(-0.1, 0, 0))), 'gundk'))
    G.append(tag(bev(box('grip', (0.03, 0.042, 0.10), loc=(0, -0.25, -0.09), rot=(0.28, 0, 0))), 'gundk'))
    G.append(tag(bev(box('tg', (0.012, 0.08, 0.01), loc=(0, -0.29, -0.075))), 'gundk'))
    sy = -0.51 - 0.22 * (L - 1)
    sh = cyl('shroud', 0.04, 0.038, 0.15, seg=24, loc=(0, sy - 0.08, 0.0), rot=(math.pi / 2, 0, 0)); tag(bev(sh, 0.004), 'gundk'); G.append(sh)
    for i in range(4): G.append(tag(cyl('fin', 0.043, 0.043, 0.008, seg=24, loc=(0, sy - 0.03 - i * 0.03, 0), rot=(math.pi / 2, 0, 0)), 'gun'))
    G.append(tag(cyl('muz', 0.022, 0.024, 0.06 + (0.25 if kind == 'spotter' else 0), seg=16, loc=(0, sy - 0.18 - (0.12 if kind == 'spotter' else 0), 0), rot=(math.pi / 2, 0, 0)), 'gundk'))
    G.append(tag(box('cellw', (0.058, 0.11, 0.028), loc=(0, -0.34, 0.012)), 'cell'))
    G.append(tag(box('gs', (0.0565, 0.34, 0.005), loc=(0, -0.21, 0.035)), 'gold'))
    G.append(tag(box('rail', (0.022, 0.22, 0.01), loc=(0, -0.29, 0.056)), 'gundk'))
    if kind == 'spotter':
        G.append(tag(bev(cyl('scope', 0.026, 0.03, 0.2, seg=20, loc=(0, -0.3, 0.095), rot=(math.pi / 2, 0, 0)), 0.003), 'gundk'))
        G.append(tag(cyl('lens', 0.024, 0.024, 0.004, seg=20, loc=(0, -0.401, 0.095), rot=(math.pi / 2, 0, 0)), 'cell'))
    else:
        G.append(tag(bev(box('scope', (0.036, 0.085, 0.045), loc=(0, -0.30, 0.085))), 'gundk'))
        G.append(tag(box('lens', (0.03, 0.004, 0.032), loc=(0, -0.344, 0.087)), 'cell'))
    G.append(tag(cyl('lite', 0.012, 0.012, 0.07, seg=12, loc=(0, sy - 0.04, -0.05), rot=(math.pi / 2, 0, 0)), 'gundk'))
    for sd in (1, -1):
        d = sphere('gd', 0.016, loc=(sd * 0.029, -0.045, 0.0), seg=4, rings=2); d.scale = (0.3, 0.75, 1.3); tag(d, 'gold'); G.append(d)
    return G
gun = rifle(KIND)
for g in gun: apply_xf(g)
rf = join(gun, 'rifle')
rf.matrix_world = Matrix.Translation((0.12, -0.11, 1.31)) @ Matrix.Rotation(-0.06, 4, 'X')
apply_xf(rf); parts.append(rf)

# ---------- specialist gear
if KIND == 'medic':
    for sd in (1, -1):
        c1 = box('x1', (0.006, 0.05, 0.016), loc=(sd * 0.124, 0, 1.68)); c2 = box('x2', (0.006, 0.016, 0.05), loc=(sd * 0.124, 0, 1.68))
        for c in (c1, c2): c.rotation_euler = (0, -sd * 0.3, 0); tag(c, 'red'); parts.append(c)
    ab = cyl('armband', 0.064, 0.064, 0.05, seg=24, loc=Vector(LS) + (Vector(LE) - Vector(LS)) * 0.45, caps=False)
    ab.rotation_euler = (Vector(LE) - Vector(LS)).to_track_quat('Z', 'Y').to_euler(); mod(ab, 'SOLIDIFY', thickness=0.006); apply_mods(ab); tag(ab, 'red'); parts.append(ab)
    mp = box('medpack', (0.2, 0.1, 0.22), loc=(0, 0.17, 1.28)); tag(bev(mp, 0.02, 3), 'olive'); parts.append(mp)
    mc = box('mx', (0.006, 0.07, 0.022), loc=(0, 0.222, 1.3)); mc.rotation_euler = (0, 0, math.pi / 2); tag(mc, 'red'); parts.append(mc)
    mc2 = box('mx2', (0.022, 0.006, 0.07), loc=(0, 0.222, 1.3)); tag(mc2, 'red'); parts.append(mc2)
if KIND in ('heavy', 'engineer', 'spotter'):
    pk = box('pack', (0.26, 0.13, 0.3), loc=(0, 0.18, 1.27)); tag(bev(pk, 0.025, 3), 'pack' if KIND != 'spotter' else 'olive'); parts.append(pk)
    if KIND == 'heavy':
        for i in range(3): parts.append(tag(box('vent', (0.2, 0.01, 0.012), loc=(0, 0.248, 1.2 + i * 0.04)), 'cell'))
    if KIND == 'engineer':
        parts.append(tag(cyl('ant', 0.004, 0.003, 0.5, seg=8, loc=(0.09, 0.2, 1.65)), 'metal'))
        parts.append(tag(sphere('antt', 0.01, loc=(0.09, 0.2, 1.9)), 'red'))
        parts.append(tag(bev(box('tool', (0.04, 0.08, 0.16), loc=(-0.15, -0.02, 0.88))), 'metal'))
    if KIND == 'spotter':
        bl = box('roll', (0.3, 0.09, 0.09), loc=(0, 0.17, 1.46)); tag(bev(bl, 0.03, 3), 'olive'); parts.append(bl)

for p in parts: apply_xf(p)
torso = join(parts, 'Torso')
bpy.data.objects.remove(core)

# ---------- legs (thigh pivots at hip, shin at knee, armored boot)
def leg(sd):
    hip, knee, ank = (sd * 0.095, 0, HIP), (sd * 0.1, -0.01, 0.52), (sd * 0.1, 0.0, 0.1)
    th = tag(skin('thigh', [hip, knee], [(0, 1)], [(0.088, 0.09), (0.058, 0.06)]), 'suit')
    sn = tag(skin('shin', [knee, ank], [(0, 1)], [(0.058, 0.06), (0.042, 0.045)]), 'suit')
    bp = [(0.0, 0.0), (0.06, 0.0), (0.064, 0.02), (0.06, 0.06), (0.056, 0.2), (0.058, 0.38), (0.064, 0.47), (0.068, 0.5), (0.063, 0.505)]
    bt = lathe('boot', bp, seg=32, loc=(sd * 0.1, 0.0, 0.0), closed_top=False); bt.scale = (0.95, 1.05, 1)
    mod(bt, 'SOLIDIFY', thickness=0.006, offset=-1); apply_mods(bt); smooth(bt, 50); tag(bt, 'armor')
    ft = box('foot', (0.095, 0.2, 0.08), loc=(sd * 0.1, -0.06, 0.045)); bevel(ft, 0.03, 4, angle=30); subsurf(ft, 1); apply_mods(ft); smooth(ft); tag(ft, 'armor')
    so = box('sole', (0.1, 0.24, 0.018), loc=(sd * 0.1, -0.055, 0.009)); bev(so, 0.008); tag(so, 'inner')
    kp = sphere('kneecap', 0.05, loc=(sd * 0.1, -0.05, 0.52), seg=24, rings=12); kp.scale = (0.9, 0.55, 1.0); tag(kp, 'armor')
    for o in (bt, ft, so, kp): apply_xf(o)
    shin = join([sn, bt, ft, so, kp], 'ShinR' if sd > 0 else 'ShinL')
    th.name = 'ThighR' if sd > 0 else 'ThighL'
    return th, shin, hip, knee
legs = [leg(1), leg(-1)]

# ---------- shading bake: AO into vertex colors, then base color x AO, plus a PBR attribute
allobs = [torso] + [x for l in legs for x in l[:2]]
for ob in allobs:
    smooth(ob) if ob.name.startswith(('Thigh',)) else None
bake_ao(allobs, samples=SAMPLES)
for ob in allobs:
    me = ob.data; col = me.color_attributes['Col']
    pbr = me.attributes.new('_PBR', 'FLOAT_VECTOR', 'CORNER')
    for poly in me.polygons:
        m = me.materials[poly.material_index]; k = m.get('pal', 'suit'); c, rr, mm, ee = PAL[k]; base = srgb(c)
        for li in poly.loop_indices:
            ao = col.data[li].color[0]
            ao = 0.35 + 0.65 * ao
            col.data[li].color = (base[0] * ao, base[1] * ao, base[2] * ao, 1)
            pbr.data[li].vector = (rr, mm, ee)
    me.materials.clear(); me.materials.append(mat('unit', (1, 1, 1), 0.5, 0))

# origins and hierarchy
set_origin(torso, (0, 0, HIP))
for th, sh, hip, knee in legs:
    set_origin(th, hip); set_origin(sh, knee)
    sh.parent = th; sh.matrix_parent_inverse = th.matrix_world.inverted()
export_glb(OUT, allobs)
print('WROTE', OUT, sum(len(o.data.polygons) for o in allobs), 'faces')
