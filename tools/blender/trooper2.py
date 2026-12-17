import sys, math, bpy, bmesh
sys.path.insert(0, '/home/user/blend')
from lib import *
from mathutils import Vector, Matrix, Euler

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
KIND = args[0] if args else 'rifle'
ARMOR = args[1] if len(args) > 1 else 'white'
OUT = args[2] if len(args) > 2 else f'/home/user/blend/out/tr_{KIND}.glb'
SAMPLES = int(args[3]) if len(args) > 3 else 64
ANIMS = (args[4] == 'anims') if len(args) > 4 else False
RIVAL = ARMOR == 'rival'
DEC = float(args[5]) if len(args) > 5 else 0.3
reset()
PAL = {
  'armor': ({'white': '#e2e0da', 'green': '#3f7a45', 'rival': '#6a6e78'}[ARMOR], 0.2, 0.0, 0),
  'suit': ('#5a4632' if KIND == 'colonist' else '#25603a' if KIND == 'command' else '#16181d' if not RIVAL else '#2a2a2e', 0.75, 0.0, 0), 'glove': ('#0d0e11', 0.45, 0.0, 0), 'belt': ('#111216', 0.5, 0.1, 0),
  'gold': ('#c99a3a', 0.3, 1.0, 0), 'visor': ('#040506', 0.06, 0.3, 0), 'gun': ('#20263a', 0.42, 0.35, 0),
  'gundk': ('#0c0e14', 0.5, 0.3, 0), 'cell': ('#3a8cff', 0.3, 0.0, 3.0), 'red': ('#b8231e', 0.5, 0.0, 0),
  'pack': ('#2a2f3c', 0.6, 0.2, 0), 'olive': ('#4a5236', 0.8, 0.0, 0), 'metal': ('#8a9098', 0.35, 0.9, 0),
  'skin': ('#c08c6c', 0.6, 0.0, 0), 'inner': ('#08090b', 0.9, 0.0, 0), 'rvisor': ('#ff3a1a', 0.3, 0.0, 4.0),
  'wood': ('#6a4a2a', 0.7, 0.0, 0), 'hat': ('#4a3a26', 0.9, 0.0, 0), 'uniform': ('#25603a', 0.7, 0.0, 0), 'cap': ('#2a7340', 0.6, 0.0, 0),
}
def M(k): c, r, m, e = PAL[k]; mm = mat(k, srgb(c), r, m); mm['pal'] = k; return mm
def tag(ob, k): return setmat(ob, M(k))
# ---------- base body: animated human from the three.js examples, used as the bodysuit
bpy.ops.import_scene.gltf(filepath='/home/user/blend/ext/Xbot.glb')
ARM = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
for o in list(bpy.context.scene.objects):
    if o.name == 'Icosphere': bpy.data.objects.remove(o)
for a in list(bpy.data.actions):
    if a.name not in ('idle', 'walk', 'run'): bpy.data.actions.remove(a)
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH': bpy.data.objects.remove(o)
# clear the imported pose so we start from the T-pose bind pose
if ARM.animation_data: ARM.animation_data.action = None
for pb in ARM.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
def _sk(verts, edges, radii):
    me = bpy.data.meshes.new('body'); me.from_pydata(verts, edges, []); ob = link(bpy.data.objects.new('Body', me))
    mod(ob, 'SKIN', use_smooth_shade=True)
    for i, r in enumerate(radii): me.skin_vertices[0].data[i].radius = r
    me.skin_vertices[0].data[0].use_root = True
    subsurf(ob, 2); apply_mods(ob); smooth(ob); return ob
V, E, R = [], [], []
def vx(p, r):
    V.append(p); R.append(r); return len(V) - 1
def chain(pts, start=None):
    prev = start
    for p, r in pts:
        i = vx(p, r)
        if prev is not None: E.append((prev, i))
        prev = i
    return prev
t0 = vx((0, -0.015, 0.975), (0.148, 0.105))
t = chain([((0, -0.02, 1.04), (0.148, 0.102)), ((0, -0.022, 1.14), (0.13, 0.092)), ((0, -0.012, 1.24), (0.152, 0.1)), ((0, 0.0, 1.33), (0.178, 0.11)), ((0, 0.01, 1.42), (0.185, 0.1))], t0)
chest = t
nk = chain([((0, 0.02, 1.5), (0.06, 0.06)), ((0, 0.012, 1.6), (0.075, 0.088)), ((0, 0.0, 1.69), (0.082, 0.096)), ((0, -0.005, 1.765), (0.05, 0.06))], chest)
for sd in (1, -1):
    chain([((sd * 0.15, 0.04, 1.44), (0.068, 0.068)), ((sd * 0.29, 0.05, 1.438), (0.058, 0.058)), ((sd * 0.43, 0.05, 1.438), (0.044, 0.044)), ((sd * 0.56, 0.05, 1.438), (0.047, 0.044)),
           ((sd * 0.705, 0.05, 1.438), (0.032, 0.033)), ((sd * 0.79, 0.05, 1.435), (0.02, 0.042)), ((sd * 0.87, 0.05, 1.43), (0.012, 0.034))], chest)
    chain([((sd * 0.09, -0.005, 0.95), (0.092, 0.096)), ((sd * 0.088, -0.006, 0.76), (0.081, 0.084)), ((sd * 0.084, -0.008, 0.53), (0.054, 0.057)), ((sd * 0.083, 0.0, 0.38), (0.058, 0.062)),
           ((sd * 0.083, 0.01, 0.12), (0.038, 0.04)), ((sd * 0.082, -0.04, 0.045), (0.038, 0.036)), ((sd * 0.082, -0.15, 0.03), (0.036, 0.022))], t0)
BODY = _sk(V, E, R)
tag(BODY, 'suit'); BODY.data.materials.append(M('glove'))
for p in BODY.data.polygons:
    if abs(p.center.x) > 0.69: p.material_index = 1
def BH(n): return ARM.matrix_world @ ARM.data.bones['mixamorig:' + n].head_local
def segs_for(sd):
    s = 'Left' if sd > 0 else 'Right'
    hand = BH(s + 'Hand'); fa = BH(s + 'ForeArm')
    return {
      'arm': [(s + 'Arm', BH(s + 'Arm'), fa), (s + 'ForeArm', fa, hand), (s + 'Hand', hand, hand + (hand - fa).normalized() * 0.17), (s + 'Shoulder', BH(s + 'Shoulder'), BH(s + 'Arm'))],
      'leg': [(s + 'UpLeg', BH(s + 'UpLeg'), BH(s + 'Leg')), (s + 'Leg', BH(s + 'Leg'), BH(s + 'Foot')), (s + 'Foot', BH(s + 'Foot'), BH(s + 'ToeBase')), (s + 'ToeBase', BH(s + 'ToeBase'), BH(s + 'Toe_End'))]}
TORSO = [('Hips', BH('Hips'), BH('Spine')), ('Spine', BH('Spine'), BH('Spine1')), ('Spine1', BH('Spine1'), BH('Spine2')), ('Spine2', BH('Spine2'), BH('Neck')), ('Neck', BH('Neck'), BH('Head')), ('Head', BH('Head'), BH('HeadTop_End'))]
SG = {1: segs_for(1), -1: segs_for(-1)}
def dseg(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / max(1e-9, ab.dot(ab)))); return (a + ab * t - p).length
groups = {}
def G(n):
    if n not in groups: groups[n] = BODY.vertex_groups.new(name='mixamorig:' + n)
    return groups[n]
for v in BODY.data.vertices:
    p = BODY.matrix_world @ v.co; sd = 1 if p.x >= 0 else -1
    if abs(p.x) > 0.19 and p.z > 1.25: cand = SG[sd]['arm'] + [TORSO[3]]
    elif p.z < 0.9: cand = SG[sd]['leg']
    elif p.z < 1.02: cand = SG[sd]['leg'][:1] + TORSO[:2]
    else: cand = TORSO + SG[sd]['arm'][3:] + SG[sd]['arm'][:1]
    ws = sorted(((1.0 / (dseg(p, a, b) ** 4 + 1e-7), n) for n, a, b in cand), reverse=True)[:2]
    tot = sum(w for w, n in ws)
    for w, n in ws: G(n).add([v.index], w / tot, 'REPLACE')
BODY.parent = ARM; BODY.matrix_parent_inverse = ARM.matrix_world.inverted()
am = BODY.modifiers.new('arm', 'ARMATURE'); am.object = ARM
print('weights groups', len(BODY.vertex_groups), 'faces', len(BODY.data.polygons))
def B(n): return ARM.matrix_world @ ARM.data.bones['mixamorig:' + n].head_local
def weight(ob, bone):
    vg = ob.vertex_groups.new(name='mixamorig:' + bone); vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE'); return ob
def section(axis, val, tol=0.02):
    mw = BODY.matrix_world; pts = [mw @ v.co for v in BODY.data.vertices]
    i = 'xyz'.index(axis); sel = [p for p in pts if abs(p[i] - val) < tol]
    return (min(p.x for p in sel), max(p.x for p in sel), min(p.y for p in sel), max(p.y for p in sel), min(p.z for p in sel), max(p.z for p in sel))
PIECES = []
def add(ob, bone): apply_xf(ob); weight(ob, bone); PIECES.append(ob); return ob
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
# ---------- armor fitted to the body
sh = section('z', 1.33); print('chest section', sh)
def mirror_pts(p): return [(-x, z) for (x, z) in reversed(p)]
CMD = KIND in ('command', 'colonist'); COLO = KIND == 'colonist'
if COLO:
    pass
elif CMD:
    for sd in (1, -1):
        sb = box('board', (0.1, 0.05, 0.012), loc=(sd * 0.17, 0.035, 1.452)); bevel(sb, 0.004, 2); apply_mods(sb); add(tag(sb, 'cap'), 'Spine2')
        add(tag(box('bstripe', (0.1, 0.012, 0.013), loc=(sd * 0.17, 0.035, 1.453)), 'gold'), 'Spine2')
    for zz in (1.39, 1.31, 1.23):
        add(tag(sphere('btn', 0.007, loc=(0.0, -0.103 if zz > 1.3 else -0.097, zz), seg=8, rings=6), 'gold'), 'Spine2' if zz > 1.3 else 'Spine1')
    for sd in (1, -1):
        add(tag(plate_on('sidepanel' + str(sd), [(sd * 0.1, 1.42), (sd * 0.135, 1.42), (sd * 0.13, 1.06), (sd * 0.095, 1.06)], BODY, 0.004, dense=2, offset=0.003), 'inner'), 'Spine1')
elif not RIVAL:
    chest = [(0.004, 1.46), (0.18, 1.46), (0.192, 1.335), (0.128, 1.245), (0.004, 1.272)]
    add(tag(plate_on('chestL', chest, BODY, 0.014, dense=4, offset=0.011), 'armor'), 'Spine2')
    add(tag(plate_on('chestR', mirror_pts(chest), BODY, 0.014, dense=4, offset=0.011), 'armor'), 'Spine2')
    collar = [(-0.12, 1.49), (0.12, 1.49), (0.17, 1.458), (0.045, 1.392), (0, 1.366), (-0.045, 1.392), (-0.17, 1.458)]
    add(tag(plate_on('collar', collar, BODY, 0.012, dense=4, offset=0.024), 'armor'), 'Spine2')
    add(tag(plate_on('abs1', [(-0.085, 1.252), (0.085, 1.252), (0.088, 1.165), (-0.088, 1.165)], BODY, 0.014, dense=3, offset=0.011), 'armor'), 'Spine1')
    add(tag(plate_on('abs2', [(-0.08, 1.152), (0.08, 1.152), (0.068, 1.075), (-0.068, 1.075)], BODY, 0.014, dense=3, offset=0.011), 'armor'), 'Spine')
    add(tag(plate_on('back', [(-0.18, 1.47), (0.18, 1.47), (0.17, 1.25), (0.08, 1.21), (-0.08, 1.21), (-0.17, 1.25)], BODY, 0.013, sign=1, dense=4, offset=0.011), 'armor'), 'Spine2')
    dmd = sphere('diamond', 0.013, seg=4, rings=2); dmd.scale = (0.85, 0.3, 1.4)
    # put the gold point on the collar tip
    hit = BODY.ray_cast(BODY.matrix_world.inverted() @ Vector((0, -1, 1.372)), Vector((0, 1, 0)))
    tip = BODY.matrix_world @ hit[1] if hit[0] else Vector((0, -0.12, 1.372)); dmd.location = tip + Vector((0, -0.036, 0)); add(tag(dmd, 'gold'), 'Spine2')
else:
    # rival: heavy angular cuirass and spiked shoulders
    cu = [(-0.17, 1.47), (0.17, 1.47), (0.18, 1.3), (0.1, 1.16), (-0.1, 1.16), (-0.18, 1.3)]
    add(tag(plate_on('cuirass', cu, BODY, 0.02, dense=4, offset=0.014), 'armor'), 'Spine2')
    add(tag(plate_on('rback', cu, BODY, 0.02, sign=1, dense=4, offset=0.014), 'armor'), 'Spine2')
    st = box('stripe', (0.03, 0.01, 0.26), loc=(0, -0.14, 1.32)); add(tag(st, 'rvisor'), 'Spine2')
# belt
hp = section('z', 1.04); bw, bd = (hp[1] - hp[0]) / 2 + 0.012, (hp[3] - hp[2]) / 2 + 0.012; cyz = (hp[3] + hp[2]) / 2
bt = cyl('belt', 1, 1, 0.045, seg=40, loc=(0, cyz, 1.04)); bt.scale = (bw, bd, 1); add(tag(bt, 'belt'), 'Hips')
bk = box('buckle', (0.05, 0.012, 0.034), loc=(0, cyz - bd - 0.004, 1.04)); bevel(bk, 0.004, 2); apply_mods(bk); add(tag(bk, 'gold' if not RIVAL else 'metal'), 'Hips')
for sd, nm in ((1, 'Left'), (-1, 'Right')):
    sa = B(nm + 'Arm')
    if CMD: pass
    elif not RIVAL:
        s = sphere('pauldron', 0.07, seg=28, rings=14)
        bm = bmesh.new(); bm.from_mesh(s.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.004], context='VERTS'); bm.to_mesh(s.data); bm.free()
        s.scale = (1.25, 1.05, 0.85); s.location = sa + Vector((sd * 0.045, -0.002, 0.0)); s.rotation_euler = (0, sd * 0.62, 0)
        mod(s, 'SOLIDIFY', thickness=0.013, offset=-1); bevel(s, 0.003, 2, angle=50); apply_mods(s); smooth(s, 50); add(tag(s, 'armor'), nm + 'Arm')
    else:
        s = box('rpaul', (0.15, 0.13, 0.05), loc=sa + Vector((sd * 0.05, 0, 0.05)), rot=(0, sd * 0.3, 0)); bevel(s, 0.01, 2); apply_mods(s); add(tag(s, 'armor'), nm + 'Arm')
        sp = cyl('spike', 0.018, 0.0, 0.08, seg=8, loc=sa + Vector((sd * 0.07, 0, 0.1)), rot=(0, sd * 0.4, 0)); add(tag(sp, 'metal'), nm + 'Arm')
    # forearm bracer (arm along X in rest pose)
    fa, hd = B(nm + 'ForeArm'), B(nm + 'Hand'); L = (hd - fa).length
    sc = section('x', fa.x + sd * L * 0.55, 0.02); rr = max(sc[3] - sc[2], sc[5] - sc[4]) / 2 + 0.008
    if not CMD:
      c = cyl('bracer', rr * 1.05, rr * 0.92, L * 0.62, seg=28, caps=False); c.location = (fa + hd) / 2 + Vector((sd * 0.03, 0, 0.0)); c.location.y = (sc[3] + sc[2]) / 2; c.location.z = (sc[5] + sc[4]) / 2
      c.rotation_euler = (0, math.pi / 2, 0); mod(c, 'SOLIDIFY', thickness=0.009, offset=1); bevel(c, 0.003, 2); apply_mods(c); smooth(c, 50); add(tag(c, 'armor'), nm + 'ForeArm')
    # boots
    kn, an = B(nm + 'Leg'), B(nm + 'Foot')
    s1 = section('z', 0.3, 0.012); s1 = [x for x in s1]
    lx = [v for v in [kn.x]][0]
    def legsec(z):
        mw = BODY.matrix_world; pts = [mw @ v.co for v in BODY.data.vertices]
        sel = [p for p in pts if abs(p.z - z) < 0.02 and (p.x * sd) > 0.01]
        return (min(p.x for p in sel), max(p.x for p in sel), min(p.y for p in sel), max(p.y for p in sel))
    prof = []
    for z in (0.1, 0.16, 0.24, 0.32, 0.4, 0.46):
        q = legsec(z); prof.append((max(q[1] - q[0], q[3] - q[2]) / 2 + 0.012, z))
    cyb = legsec(0.3); cx = (cyb[0] + cyb[1]) / 2; cy = (cyb[2] + cyb[3]) / 2
    prof = [(prof[0][0], 0.06)] + prof + [(prof[-1][0] + 0.006, 0.49), (prof[-1][0] + 0.002, 0.5)]
    bo = lathe('boot', prof, seg=32, loc=(cx, cy, 0), closed_top=False); mod(bo, 'SOLIDIFY', thickness=0.006, offset=-1); apply_mods(bo); smooth(bo, 50)
    add(tag(bo, 'armor' if not (RIVAL or CMD) else 'belt'), nm + 'Leg')
    ft = box('foot', (0.1, 0.24, 0.085), loc=(cx, cy - 0.07, 0.042)); bevel(ft, 0.03, 4, angle=30); subsurf(ft, 1); apply_mods(ft); smooth(ft); add(tag(ft, 'armor' if not (RIVAL or CMD) else 'belt'), nm + 'Foot')
    so = box('sole', (0.105, 0.25, 0.02), loc=(cx, cy - 0.065, 0.004)); bevel(so, 0.008, 2); apply_mods(so); add(tag(so, 'inner'), nm + 'Foot')

# helmet
hc = B('Head'); top = B('HeadTop_End')
if COLO:
    hd = sphere('head', 0.088, loc=(0, hc.y - 0.012, hc.z + 0.075), seg=24, rings=16); hd.scale = (0.9, 1.0, 1.12); add(tag(hd, 'skin'), 'Head')
    cz = hc.z + 0.15
    add(tag(cyl('hbrim', 0.2, 0.2, 0.014, seg=28, loc=(0, hc.y - 0.012, cz)), 'hat'), 'Head')
    add(tag(cyl('hcrown', 0.095, 0.085, 0.1, seg=24, loc=(0, hc.y - 0.012, cz + 0.055)), 'hat'), 'Head')
    sc2 = box('scarf', (0.2, 0.16, 0.05), loc=(0, 0.0, 1.47)); bevel(sc2, 0.02, 2); apply_mods(sc2); add(tag(sc2, 'red'), 'Spine2')
elif CMD:
    hd = sphere('head', 0.088, loc=(0, hc.y - 0.012, hc.z + 0.075), seg=24, rings=16); hd.scale = (0.9, 1.0, 1.12); add(tag(hd, 'skin'), 'Head')
    cz = hc.z + 0.155
    add(tag(cyl('band', 0.094, 0.096, 0.035, seg=28, loc=(0, hc.y - 0.012, cz)), 'belt'), 'Head')
    cr = cyl('crown', 0.118, 0.096, 0.05, seg=28, loc=(0, hc.y - 0.002, cz + 0.04)); cr.scale = (1, 1.08, 1); add(tag(cr, 'cap'), 'Head')
    br = cyl('brim', 0.07, 0.07, 0.008, seg=24, loc=(0, hc.y - 0.1, cz - 0.012), rot=(-0.2, 0, 0)); br.scale = (1.1, 0.7, 1); add(tag(br, 'belt'), 'Head')
    dmd2 = sphere('cdiamond', 0.012, loc=(0, hc.y - 0.112, cz + 0.035), seg=4, rings=2); dmd2.scale = (0.85, 0.3, 1.4); add(tag(dmd2, 'gold'), 'Head')
elif not RIVAL:
    # DnA kettle helm: tall round dome, a flared brim at brow level, the visor slit just under it,
    # and a faceted faceplate that tapers to the chin
    z0 = hc.z - 0.1; cy = hc.y - 0.012
    dome = [(0.117, z0 + 0.178), (0.118, z0 + 0.2), (0.117, z0 + 0.235), (0.113, z0 + 0.262), (0.104, z0 + 0.287), (0.088, z0 + 0.308), (0.064, z0 + 0.324), (0.034, z0 + 0.333), (0.0, z0 + 0.336)]
    hm = lathe('helmet', dome, seg=40, loc=(0, cy, 0)); hm.scale = (0.94, 1.08, 1); apply_xf(hm)
    mod(hm, 'SOLIDIFY', thickness=0.007, offset=-1); apply_mods(hm); subsurf(hm, 1); apply_mods(hm); smooth(hm, 40); add(tag(hm, 'armor'), 'Head')
    brim = [(0.112, z0 + 0.17), (0.124, z0 + 0.172), (0.132, z0 + 0.17), (0.134, z0 + 0.176), (0.126, z0 + 0.182), (0.112, z0 + 0.185)]
    br = lathe('hbrim', brim, seg=40, loc=(0, cy, 0)); br.scale = (0.94, 1.08, 1); apply_xf(br)
    # brim dips a little at the front like the reference
    for v in br.data.vertices:
        f = max(0.0, (cy - v.co.y) / 0.15); v.co.z -= 0.012 * f * f
    smooth(br, 35); add(tag(br, 'armor'), 'Head')
    # ridge running front to back over the dome
    bm = bmesh.new(); pp = [(r * 1.08 + 0.003, z + 0.003) for (r, z) in dome[1:]]
    path = [(-r, z) for (r, z) in pp] + [(r, z) for (r, z) in reversed(pp[:-1])]
    rows = [[bm.verts.new((sx, cy + y, z)) for sx in (-0.009, 0.009)] for (y, z) in path]
    for i in range(len(rows) - 1): bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
    rg = mesh_from_bm(bm, 'ridge'); mod(rg, 'SOLIDIFY', thickness=0.005, offset=1); apply_mods(rg); smooth(rg, 30); add(tag(rg, 'armor'), 'Head')
    # faceplate: low-poly lathe so the front gets a centre crease and flat cheek planes
    face = [(0.058, z0 + 0.0), (0.074, z0 + 0.03), (0.089, z0 + 0.075), (0.102, z0 + 0.12), (0.111, z0 + 0.172)]
    fp = lathe('faceplate', face, seg=12, loc=(0, cy, 0), closed_top=False); fp.rotation_euler = (0, 0, -math.pi / 2); fp.scale = (0.94, 1.1, 1); apply_xf(fp)
    for v in fp.data.vertices:  # pull the chin forward a touch and flatten the back of the jaw
        if v.co.y < cy: v.co.y -= 0.01 * max(0, (z0 + 0.1 - v.co.z) / 0.1)
    mod(fp, 'SOLIDIFY', thickness=0.008, offset=-1); apply_mods(fp)
    slit = box('slit', (0.17, 0.12, 0.034), loc=(0, cy - 0.12, z0 + 0.152)); bevel(slit, 0.006, 2); apply_mods(slit)
    mod(fp, 'BOOLEAN', operation='DIFFERENCE', object=slit, solver='EXACT'); apply_mods(fp); bpy.data.objects.remove(slit)
    bevel(fp, 0.0025, 1, angle=25); apply_mods(fp); smooth(fp, 22); add(tag(fp, 'armor'), 'Head')
    inr = sphere('hinner', 0.1, loc=(0, cy, z0 + 0.15), seg=24); inr.scale = (0.92, 1.02, 1.5); add(tag(inr, 'visor'), 'Head')
    HS = 0.9; P0 = Vector((0, cy, z0 + 0.02))
    for o in (hm, br, rg, fp, inr):
        apply_xf(o)
        for v in o.data.vertices: v.co = P0 + (v.co - P0) * HS
else:
    z0 = hc.z - 0.04
    hm = cyl('rhelm', 0.13, 0.11, 0.21, seg=6, loc=(0, hc.y - 0.01, z0 + 0.11)); hm.rotation_euler = (0, 0, math.pi / 6); hm.scale = (0.95, 1.1, 1); bevel(hm, 0.01, 2); apply_mods(hm); add(tag(hm, 'armor'), 'Head')
    cr = box('crest', (0.03, 0.22, 0.05), loc=(0, hc.y - 0.01, z0 + 0.23)); bevel(cr, 0.008, 2); apply_mods(cr); add(tag(cr, 'armor'), 'Head')
    v1 = box('tv1', (0.16, 0.02, 0.022), loc=(0, hc.y - 0.135, z0 + 0.12)); add(tag(v1, 'rvisor'), 'Head')
    v2 = box('tv2', (0.026, 0.02, 0.08), loc=(0, hc.y - 0.135, z0 + 0.075)); add(tag(v2, 'rvisor'), 'Head')

# specialist gear
if KIND == 'medic':
    for sd in (1, -1):
        for d in ((0.006, 0.05, 0.016), (0.006, 0.016, 0.05)):
            c = box('x', d, loc=(sd * 0.112, hc.y - 0.012, hc.z + 0.15)); c.rotation_euler = (0, -sd * 0.2, 0); add(tag(c, 'red'), 'Head')
    sa, el = B('LeftArm'), B('LeftForeArm'); sc = section('x', sa.x + (el.x - sa.x) * 0.6, 0.02); rr = max(sc[3] - sc[2], sc[5] - sc[4]) / 2 + 0.006
    ab = cyl('armband', rr, rr, 0.05, seg=24, loc=(sa.x + (el.x - sa.x) * 0.6, (sc[2] + sc[3]) / 2, (sc[4] + sc[5]) / 2), caps=False); ab.rotation_euler = (0, math.pi / 2, 0)
    mod(ab, 'SOLIDIFY', thickness=0.006); apply_mods(ab); add(tag(ab, 'red'), 'LeftArm')
if KIND in ('medic', 'heavy', 'engineer', 'spotter'):
    pk = box('pack', (0.25, 0.12, 0.3), loc=(0, 0.2, 1.3)); bevel(pk, 0.025, 3); apply_mods(pk); smooth(pk, 40)
    add(tag(pk, {'medic': 'olive', 'spotter': 'olive'}.get(KIND, 'pack')), 'Spine2')
    if KIND == 'medic':
        for d in ((0.07, 0.006, 0.022), (0.022, 0.006, 0.07)): add(tag(box('mx', d, loc=(0, 0.262, 1.32)), 'red'), 'Spine2')
    if KIND == 'heavy':
        for i in range(3): add(tag(box('vent', (0.2, 0.01, 0.012), loc=(0, 0.262, 1.22 + i * 0.04)), 'cell'), 'Spine2')
    if KIND == 'engineer':
        add(tag(cyl('ant', 0.004, 0.003, 0.5, seg=8, loc=(0.09, 0.22, 1.68)), 'metal'), 'Spine2')
        add(tag(sphere('antt', 0.011, loc=(0.09, 0.22, 1.93)), 'red'), 'Spine2')
    if KIND == 'spotter':
        bl = box('roll', (0.3, 0.09, 0.09), loc=(0, 0.19, 1.48)); bevel(bl, 0.03, 3); apply_mods(bl); add(tag(bl, 'olive'), 'Spine2')

# rifle held at the right shoulder, pointing forward
BUTT = Vector((-0.1, -0.11, 1.37)); PITCH = 0.05
if COLO:
    gun = [tag(bev(box('stock', (0.045, 0.3, 0.07), loc=(0, -0.12, -0.01))), 'wood'), tag(cyl('barrel', 0.012, 0.012, 0.5, seg=10, loc=(0, -0.5, 0.02), rot=(math.pi / 2, 0, 0)), 'metal'), tag(bev(box('fore', (0.04, 0.25, 0.04), loc=(0, -0.38, 0.0))), 'wood')]
elif not RIVAL:
    gun = rifle(KIND)
else:
    gun = [tag(bev(box('rrcv', (0.06, 0.5, 0.09), loc=(0, -0.25, 0))), 'gundk'), tag(box('rstr', (0.062, 0.4, 0.012), loc=(0, -0.25, 0.03)), 'rvisor'),
           tag(cyl('rbar', 0.018, 0.018, 0.25, seg=12, loc=(0, -0.6, 0), rot=(math.pi / 2, 0, 0)), 'metal'), tag(bev(box('rgr', (0.03, 0.04, 0.1), loc=(0, -0.25, -0.08), rot=(0.25, 0, 0))), 'gundk')]
for g in gun: apply_xf(g)
rf = join(gun, 'rifle'); rf.matrix_world = Matrix.Translation(BUTT) @ Matrix.Rotation(PITCH, 4, 'X'); add(rf, 'Spine2')
RM = Matrix.Translation(BUTT) @ Matrix.Rotation(PITCH, 4, 'X')
gripR = RM @ Vector((0, -0.25, -0.06)); gripL = RM @ Vector((0, -0.48 if KIND != 'heavy' else -0.52, -0.035))

# ---------- grip points for the in-game two-bone IK (children of the chest bone)
for n, p in (('GripR', gripR), ('GripL', gripL), ('Muzzle', RM @ Vector((0, -0.75, 0)))):
    e = link(bpy.data.objects.new(n, None)); e.parent = ARM; e.parent_type = 'BONE'; e.parent_bone = 'mixamorig:Spine2'
    bpy.context.view_layer.update(); e.matrix_world = Matrix.Translation(p); GRIPS = globals().setdefault('GRIPS', []); GRIPS.append(e)
for a in bpy.data.actions: a.use_fake_user = True
# ---------- merge armor into the skinned body, bake AO, write colors
for p in PIECES: print('piece', p.name, len(p.data.polygons))
BODY = join([BODY] + PIECES, 'Body')
dm = BODY.modifiers.new('dec', 'DECIMATE'); dm.ratio = DEC
activate(BODY); bpy.ops.object.modifier_move_to_index(modifier='dec', index=0); bpy.ops.object.modifier_apply(modifier='dec')
ARM.data.pose_position = 'REST'
bake_ao([BODY], samples=SAMPLES)
ARM.data.pose_position = 'POSE'
me = BODY.data; col = me.color_attributes['Col']
pbr = me.attributes.new('_PBR', 'FLOAT_VECTOR', 'POINT'); armf = me.attributes.new('_ARM', 'FLOAT', 'POINT')
for poly in me.polygons:
    m = me.materials[poly.material_index]; k = m.get('pal', 'suit'); c, rr, mm, ee = PAL[k]; base = srgb(c)
    for li in poly.vertices:
        ao = 0.3 + 0.7 * col.data[li].color[0]
        col.data[li].color = (base[0] * ao, base[1] * ao, base[2] * ao, 1)
        pbr.data[li].vector = (rr, mm, ee); armf.data[li].value = 1.0 if k == 'armor' else 0.0
me.materials.clear(); me.materials.append(mat('unit', (1, 1, 1), 0.5, 0))
if ARM.animation_data: ARM.animation_data.action = None
bpy.ops.object.select_all(action='DESELECT')
export_glb(OUT, [BODY, ARM] + GRIPS, export_skins=True, export_animations=ANIMS, export_animation_mode='ACTIONS', export_anim_single_armature=True, export_def_bones=False, export_force_sampling=True)
print('WROTE', OUT, len(me.polygons), 'faces', [a.name for a in bpy.data.actions])
