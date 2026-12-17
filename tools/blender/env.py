import sys, math, random, bpy, bmesh
sys.path.insert(0, '/home/user/blend')
from lib import *
from mathutils import Vector, Matrix, Euler

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WHAT = args[0]; OUT = args[1]; SAMPLES = int(args[2]) if len(args) > 2 else 32
reset(); random.seed(hash(WHAT) % 977)
PAL = {
  'rock': ('#8c8a84', 0.9, 0.0, 0), 'rock2': ('#6f6c66', 0.95, 0.0, 0), 'bark': ('#4a3424', 0.9, 0.0, 0), 'leaf': ('#3f7a38', 0.8, 0.0, 0), 'leaf2': ('#2f6230', 0.8, 0.0, 0),
  'pine': ('#2a5233', 0.85, 0.0, 0), 'grass': ('#5f8f3e', 0.8, 0.0, 0), 'grass2': ('#8aa64a', 0.8, 0.0, 0), 'plank': ('#7a5a3a', 0.85, 0.0, 0), 'thatch': ('#8a7140', 0.95, 0.0, 0),
  'dark': ('#121212', 0.9, 0.0, 0), 'concrete': ('#7d828a', 0.85, 0.05, 0), 'concrete2': ('#6a6f78', 0.85, 0.05, 0), 'steel': ('#3b4760', 0.45, 0.6, 0),
  'metal': ('#8a909a', 0.35, 0.9, 0), 'gold': ('#c99a3a', 0.3, 1.0, 0), 'team': ('#d9ab3f', 0.5, 0.2, 0), 'light': ('#9fe8ff', 0.3, 0.0, 3.0),
  'fire': ('#ff9a3a', 0.5, 0.0, 4.0), 'white': ('#e4e6ea', 0.4, 0.1, 0), 'blue': ('#5a7fd0', 0.3, 0.3, 0), 'log': ('#6a5034', 0.9, 0.0, 0), 'sand': ('#b49a6a', 0.95, 0.0, 0),
}
def M(k): c, r, m, e = PAL[k]; mm = mat(k, srgb(c), r, m); mm['pal'] = k; return mm
def tag(ob, k): return setmat(ob, M(k))
PARTS = []
def add(ob): apply_xf(ob); PARTS.append(ob); return ob
def noisetex(scale, kind='CLOUDS'):
    t = bpy.data.textures.new('n' + str(random.random()), kind); t.noise_scale = scale
    if kind == 'CLOUDS': t.noise_depth = 3
    return t
def displace(ob, strength, scale, kind='CLOUDS', mid=0.5, pre=0):
    if pre: mod(ob, 'SUBSURF', subdivision_type='SIMPLE', levels=pre, render_levels=pre); apply_mods(ob)
    e = link(bpy.data.objects.new('off', None)); e.location = (random.uniform(-50, 50), random.uniform(-50, 50), random.uniform(-50, 50))
    mod(ob, 'DISPLACE', texture=noisetex(scale, kind), strength=strength, mid_level=mid, texture_coords='OBJECT', texture_coords_object=e)
    apply_mods(ob)
def ico(name, r, sub=3, loc=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); ob = mesh_from_bm(bm, name); ob.location = loc; return ob
def bev(ob, w, seg=2): bevel(ob, w, seg); apply_mods(ob); smooth(ob, 40); return ob
def tube(a, b, r, k, seg=8, r2=None):
    a, b = Vector(a), Vector(b); d = b - a
    c = cyl('tube', r, r2 if r2 is not None else r, d.length, seg=seg); c.location = (a + b) / 2; c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); smooth(c, 50); return add(tag(c, k))

if WHAT.startswith('rock'):
    r = ico('rock', 1.0, 5); r.scale = (1.0 * random.uniform(0.9, 1.25), random.uniform(0.85, 1.1), 0.72); apply_xf(r)
    displace(r, 0.55, 0.8); displace(r, 0.2, 0.25, 'VORONOI'); displace(r, 0.06, 0.08)
    bm = bmesh.new(); bm.from_mesh(r.data)
    for v in bm.verts:
        if v.co.z < -0.25: v.co.z = -0.25 + (v.co.z + 0.25) * 0.2
    # fracture: slice the lump with random planes so it reads as broken stone with flat faces and hard edges
    for k in range(9):
        n = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-0.2, 1.0))).normalized()
        far = max(v.co.dot(n) for v in bm.verts); cut = far - random.uniform(0.12, 0.32)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * cut, plane_no=n, clear_outer=True)
        edges = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            try: bmesh.ops.holes_fill(bm, edges=edges, sides=0)
            except Exception: pass
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(r.data); bm.free(); displace(r, 0.018, 0.05); smooth(r, 32); add(tag(r, 'rock'))
elif WHAT == 'tree':
    me = bpy.data.meshes.new('t'); V = [(0, 0, 0), (0, 0, 1.1), (0.05, 0.02, 1.9), (0.45, 0.1, 2.25), (-0.4, -0.15, 2.2), (0.05, 0.4, 2.35), (0.0, 0.0, 2.6)]
    E = [(0, 1), (1, 2), (2, 3), (2, 4), (2, 5), (2, 6)]; R = [0.17, 0.12, 0.09, 0.045, 0.045, 0.045, 0.05]
    me.from_pydata(V, E, []); ob = link(bpy.data.objects.new('trunk', me)); mod(ob, 'SKIN')
    for i, rr in enumerate(R): me.skin_vertices[0].data[i].radius = (rr, rr)
    me.skin_vertices[0].data[0].use_root = True; subsurf(ob, 1); apply_mods(ob); displace(ob, 0.03, 0.15); smooth(ob); add(tag(ob, 'bark'))
    for (x, y, z, s) in ((0.0, 0.0, 2.75, 0.9), (0.55, 0.15, 2.4, 0.65), (-0.5, -0.2, 2.35, 0.65), (0.05, 0.55, 2.5, 0.6), (-0.1, -0.45, 2.85, 0.6), (0.3, -0.3, 3.1, 0.55)):
        f = ico('leaf', s, 2, (x, y, z)); displace(f, 0.35 * s, 0.35); displace(f, 0.1 * s, 0.08); smooth(f); add(tag(f, random.choice(['leaf', 'leaf2'])))
elif WHAT == 'pine':
    tr = cyl('trunk', 0.12, 0.06, 1.2, seg=10, loc=(0, 0, 0.6)); smooth(tr); add(tag(tr, 'bark'))
    for i in range(5):
        z = 0.7 + i * 0.55; rr = 1.0 - i * 0.17
        c = cyl('tier', rr, 0.05, 1.0, seg=16, loc=(0, 0, z + 0.5)); displace(c, 0.12, 0.25, pre=3); smooth(c); add(tag(c, 'pine'))
elif WHAT == 'grass':
    for i in range(14):
        a = random.uniform(0, math.tau); d = random.uniform(0, 0.25); h = random.uniform(0.35, 0.6); w = 0.035
        bm = bmesh.new(); lean = random.uniform(0.1, 0.35)
        pts = [(-w, 0, 0), (w, 0, 0), (w * 0.6, lean * 0.4, h * 0.55), (-w * 0.6, lean * 0.4, h * 0.55), (0, lean, h)]
        vs = [bm.verts.new(p) for p in pts]; bm.faces.new((vs[0], vs[1], vs[2], vs[3])); bm.faces.new((vs[3], vs[2], vs[4]))
        b = mesh_from_bm(bm, 'blade'); b.rotation_euler = (0, 0, a); b.location = (math.cos(a) * d, math.sin(a) * d, 0)
        mod(b, 'SOLIDIFY', thickness=0.004); apply_mods(b); add(tag(b, random.choice(['grass', 'grass2'])))
elif WHAT == 'hut':
    w = cyl('wall', 1.0, 0.95, 0.9, seg=16, loc=(0, 0, 0.45), caps=False); mod(w, 'SOLIDIFY', thickness=0.06); apply_mods(w); smooth(w, 30); add(tag(w, 'plank'))
    for i in range(16):
        a = i / 16 * math.tau; add(tag(cyl('post', 0.045, 0.045, 0.95, seg=6, loc=(math.cos(a) * 1.0, math.sin(a) * 1.0, 0.47)), 'log'))
    dr = box('door', (0.08, 0.42, 0.62), loc=(0.98, 0, 0.32)); add(tag(dr, 'dark'))
    rf = cyl('roof', 1.45, 0.05, 1.15, seg=24, loc=(0, 0, 1.45)); displace(rf, 0.08, 0.1, pre=3); smooth(rf); add(tag(rf, 'thatch'))
    add(tag(cyl('rim', 1.47, 1.42, 0.08, seg=20, loc=(0, 0, 0.9)), 'thatch'))
elif WHAT == 'pod':
    b = sphere('pod', 1.0, seg=28, rings=16); b.scale = (1, 1, 1.25); b.location = (0, 0, 1.0); apply_xf(b); smooth(b); add(tag(b, 'white'))
    add(tag(cyl('band', 1.02, 1.02, 0.12, seg=28, loc=(0, 0, 1.0)), 'blue'))
    for i in range(6):
        a = i / 6 * math.tau; add(tag(box('win', (0.05, 0.25, 0.1), loc=(math.cos(a) * 1.0, math.sin(a) * 1.0, 1.35), rot=(0, 0, a)), 'light'))
    add(tag(sphere('beacon', 0.12, loc=(0, 0, 2.3)), 'light'))
    for i in range(3):
        a = i / 3 * math.tau + 0.5; tube((math.cos(a) * 0.7, math.sin(a) * 0.7, 0.4), (math.cos(a) * 1.15, math.sin(a) * 1.15, 0), 0.06, 'metal')
elif WHAT == 'bunker':   # 1 unit = 10 game units; base footprint 3.4
    b = box('base', (3.4, 3.4, 1.2), loc=(0, 0, 0.6)); bevel(b, 0.12, 2); apply_mods(b)
    bm = bmesh.new(); bm.from_mesh(b.data); fs = [f for f in bm.faces if abs(f.normal.z) < 0.1 and f.calc_area() > 1]
    bmesh.ops.inset_individual(bm, faces=fs, thickness=0.12, depth=-0.04); bm.to_mesh(b.data); bm.free(); smooth(b, 40); add(tag(b, 'concrete'))
    t = box('top', (2.8, 2.8, 0.4), loc=(0, 0, 1.4)); add(tag(bev(t, 0.08), 'concrete2'))
    for sd in (1, -1):
        add(tag(box('stripe', (3.42, 0.12, 0.15), loc=(0, sd * 1.7, 1.0)), 'team')); add(tag(box('stripe', (0.12, 3.42, 0.15), loc=(sd * 1.7, 0, 1.0)), 'team'))
        add(tag(box('slit', (2.2, 0.06, 0.12), loc=(0, sd * 1.71, 0.7)), 'dark')); add(tag(box('slit', (0.06, 2.2, 0.12), loc=(sd * 1.71, 0, 0.7)), 'dark'))
    for i in range(10):
        a = i / 10 * math.tau; s = sphere('sand', 0.3, loc=(math.cos(a) * 2.2, math.sin(a) * 2.2, 0.15), seg=10, rings=6); s.scale = (1.2, 0.7, 0.5); add(tag(s, 'sand'))
    add(tag(cyl('ant', 0.03, 0.02, 1.4, seg=6, loc=(1.1, -1.1, 2.3)), 'metal')); add(tag(sphere('al', 0.06, loc=(1.1, -1.1, 3.0)), 'fire'))
elif WHAT == 'turret':   # rotates; barrel along +X in game (Blender -Y forward -> we orient later)
    add(tag(cyl('ring', 0.55, 0.62, 0.3, seg=20, loc=(0, 0, 0.15)), 'steel'))
    h = box('house', (1.0, 1.2, 0.5), loc=(0, 0.05, 0.55)); add(tag(bev(h, 0.12, 3), 'steel'))
    for sd in (1, -1): tube((sd * 0.18, -0.4, 0.55), (sd * 0.18, -1.6, 0.55), 0.07, 'dark', seg=10, r2=0.06)
    add(tag(box('band', (1.02, 0.12, 0.52), loc=(0, 0.3, 0.55)), 'team'))
elif WHAT == 'palisade':
    for i in range(18):
        a = i / 18 * math.tau; h = random.uniform(1.5, 2.0)
        add(tag(cyl('log', 0.16, 0.18, h, seg=10, loc=(math.cos(a) * 1.4, math.sin(a) * 1.4, h / 2)), 'log'))
        add(tag(cyl('tip', 0.17, 0.0, 0.3, seg=8, loc=(math.cos(a) * 1.4, math.sin(a) * 1.4, h + 0.15)), 'log'))
    p = cyl('plat', 1.0, 1.1, 0.6, seg=12, loc=(0, 0, 0.3)); displace(p, 0.04, 0.2, pre=2); add(tag(p, 'plank'))
elif WHAT == 'nturret':
    add(tag(cyl('mount', 0.45, 0.55, 0.35, seg=10, loc=(0, 0, 0.17)), 'plank'))
    tube((0, 0.2, 0.45), (0, -1.5, 0.45), 0.09, 'log'); add(tag(box('shield', (0.9, 0.1, 0.45), loc=(0, -0.2, 0.55)), 'plank'))
elif WHAT == 'post':   # command post: footprint 7x6 (x10 game units)
    b = box('base', (7.0, 6.0, 2.2), loc=(0, 0, 1.1)); bevel(b, 0.15, 2); apply_mods(b)
    bm = bmesh.new(); bm.from_mesh(b.data); fs = [f for f in bm.faces if abs(f.normal.z) < 0.1 and f.calc_area() > 2]
    bmesh.ops.inset_individual(bm, faces=fs, thickness=0.2, depth=-0.05); bm.to_mesh(b.data); bm.free(); smooth(b, 40); add(tag(b, 'concrete'))
    add(tag(bev(box('upper', (5.0, 4.4, 1.4), loc=(-0.3, 0, 2.9)), 0.1), 'concrete2'))
    add(tag(box('stripe', (7.05, 6.05, 0.3), loc=(0, 0, 2.15)), 'team'))
    for i in range(5): add(tag(box('win', (0.5, 0.05, 0.25), loc=(-2.2 + i * 1.0, -2.21, 3.0)), 'light'))
    tube((2.0, 1.5, 2.2), (2.0, 1.5, 7.5), 0.1, 'metal'); add(tag(box('flag', (0.05, 1.8, 1.0), loc=(2.0, 2.4, 7.0)), 'team'))
    d = sphere('dish', 0.9, loc=(-1.5, -1.0, 4.0), seg=20, rings=10); d.scale = (1, 1, 0.35); d.rotation_euler = (0.6, 0, 0.5); add(tag(d, 'white'))
    add(tag(box('door', (1.2, 0.08, 1.5), loc=(0, -3.01, 0.75)), 'dark'))
elif WHAT == 'fire':
    for i in range(8):
        a = i / 8 * math.tau; add(tag(sphere('st', 0.15, loc=(math.cos(a) * 0.45, math.sin(a) * 0.45, 0.08), seg=8, rings=6), 'rock2'))
    for i in range(4): tube((random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), 0.05), (random.uniform(-0.1, 0.1), random.uniform(-0.1, 0.1), 0.35), 0.05, 'log')

for o in list(bpy.context.scene.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
OB = join(PARTS, 'Env')
if len(OB.data.polygons) > 3000:
    dm = OB.modifiers.new('dec', 'DECIMATE'); dm.ratio = max(0.25, 3000 / len(OB.data.polygons)); apply_mods(OB)
bake_ao([OB], samples=SAMPLES)
me = OB.data; col = me.color_attributes['Col']
pbr = me.attributes.new('_PBR', 'FLOAT_VECTOR', 'POINT'); armf = me.attributes.new('_ARM', 'FLOAT', 'POINT')
for poly in me.polygons:
    k = me.materials[poly.material_index].get('pal', 'rock'); c, rr, mm, ee = PAL[k]; base = srgb(c)
    for vi in poly.vertices:
        ao = 0.3 + 0.7 * col.data[vi].color[0]
        if ee > 0: ao = 1.0
        if WHAT == 'grass': ao = 0.45 + 0.55 * min(1, me.vertices[vi].co.z / 0.5)
        col.data[vi].color = (base[0] * ao, base[1] * ao, base[2] * ao, 1)
        pbr.data[vi].vector = (rr, mm, ee); armf.data[vi].value = 1.0 if k in ('team', 'rock', 'rock2') else 0.0
me.materials.clear(); me.materials.append(mat('unit', (1, 1, 1), 0.5, 0))
export_glb(OUT, [OB])
print('WROTE', OUT, len(me.polygons))
