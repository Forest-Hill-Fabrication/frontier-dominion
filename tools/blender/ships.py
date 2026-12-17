import sys, math, random, bpy, bmesh
sys.path.insert(0, '/home/user/blend')
from lib import *
from mathutils import Vector, Matrix, Euler

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHAPE = args[0] if args else 'fighter'
SIDE = args[1] if len(args) > 1 else 'dna'      # dna | enemy
OUT = args[2] if len(args) > 2 else f'/home/user/blend/out/ship_{SIDE}_{SHAPE}.glb'
SAMPLES = int(args[3]) if len(args) > 3 else 48
reset(); random.seed(hash(SHAPE + SIDE) % 1000)
DNA = SIDE == 'dna'
PAL = {
  'hull': ('#1e2b47' if DNA else '#3a3a40', 0.38, 0.55, 0), 'hull2': ('#2a3c63' if DNA else '#4a4a52', 0.42, 0.5, 0),
  'dark': ('#0f141f', 0.55, 0.4, 0), 'metal': ('#7c8494', 0.32, 0.85, 0), 'gold': ('#c99a3a', 0.28, 1.0, 0),
  'accent': ('#c99a3a' if DNA else '#d8d8d8', 0.35, 0.6, 0), 'glass': ('#2a6fa8', 0.05, 0.3, 0.35), 'glasswing': ('#3a7fb5', 0.1, 0.2, 0.25),
  'engine': ('#7cf0b0' if DNA else '#ff8a3a', 0.3, 0.0, 4.0), 'light': ('#9fe8ff', 0.3, 0.0, 3.0), 'red': ('#ff3a2a', 0.3, 0.0, 3.0),
  'deck': ('#2c3445', 0.6, 0.3, 0), 'stripe': ('#e8c547', 0.4, 0.2, 0.6),
}
def M(k): c, r, m, e = PAL[k]; mm = mat(k, srgb(c), r, m); mm['pal'] = k; return mm
def tag(ob, k): return setmat(ob, M(k))
PARTS = []; ENG = []
def add(ob): apply_xf(ob); PARTS.append(ob); return ob

def loft(name, st, n=24, sharp=2.0, cap=True):
    """Hull loft along -Y (nose at -Y). st: list of (y, halfwidth, top, bottom). Superellipse cross-sections."""
    bm = bmesh.new(); rings = []
    for (y, w, tp, bt) in st:
        ring = []
        for i in range(n):
            a = i / n * math.tau; c, s = math.cos(a), math.sin(a)
            x = w * math.copysign(abs(c) ** (2 / sharp), c)
            z = (tp if s > 0 else bt) * math.copysign(abs(s) ** (2 / sharp), s)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    if cap:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_from_bm(bm, name)

def panelize(ob, frac=0.35, depth=0.004, thick=0.012):
    """Inset random faces slightly for panel detail."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    fs = [f for f in bm.faces if random.random() < frac and f.calc_area() > 1e-4]
    r = bmesh.ops.inset_individual(bm, faces=fs, thickness=thick, depth=-depth, use_even_offset=True)
    bm.to_mesh(ob.data); bm.free()

def finish_hull(ob, k='hull', lv=1, pan=True, sm=40):
    subsurf(ob, lv); apply_mods(ob)
    if pan: panelize(ob)
    smooth(ob, sm); return add(tag(ob, k))

def wing(name, pts, th, z=0.0, k='hull2', bev=0.35):
    ob = extrude_outline(name, [(x, y) for (x, y) in pts], th, plane='XY', loc=(0, 0, z))
    bevel(ob, th * bev, 3, angle=30); apply_mods(ob); smooth(ob, 35); return add(tag(ob, k))

def mirror(pts): return [(-x, y) for (x, y) in reversed(pts)]

def engine(x, y, z, r, L=None, k='hull'):
    L = L or r * 1.6
    nz = lathe('nozzle', [(r * 0.75, 0), (r, L * 0.3), (r * 1.02, L * 0.75), (r * 0.9, L)], seg=24, loc=(0, 0, 0), closed_top=False)
    nz.rotation_euler = (-math.pi / 2, 0, 0); nz.location = (x, y, z); mod(nz, 'SOLIDIFY', thickness=r * 0.08); apply_mods(nz); smooth(nz, 40); add(tag(nz, k))
    gl = cyl('glow', r * 0.82, r * 0.82, r * 0.05, seg=24, loc=(x, y + L * 0.25, z), rot=(math.pi / 2, 0, 0)); add(tag(gl, 'engine'))
    for i in range(3):
        rg = cyl('ring', r * 1.06, r * 1.06, r * 0.08, seg=24, loc=(x, y + L * (0.35 + i * 0.18), z), rot=(math.pi / 2, 0, 0)); add(tag(rg, 'dark'))
    ENG.append((x, y + L, z, r))

def turret(x, y, z, s, twin=True, k='metal'):
    b = lathe('tbase', [(s * 1.1, 0), (s * 1.0, s * 0.35), (s * 0.85, s * 0.55), (s * 0.5, s * 0.62), (0, s * 0.64)], seg=20, loc=(x, y, z)); smooth(b, 40); add(tag(b, k))
    hs = box('thouse', (s * 1.1, s * 1.2, s * 0.45), loc=(x, y - s * 0.1, z + s * 0.72)); bevel(hs, s * 0.12, 2); apply_mods(hs); add(tag(hs, 'hull2'))
    for sd in ((-1, 1) if twin else (0,)):
        br = cyl('barrel', s * 0.1, s * 0.08, s * 1.8, seg=10, loc=(x + sd * s * 0.25, y - s * 1.3, z + s * 0.75), rot=(math.pi / 2, 0, 0)); add(tag(br, 'dark'))

def diamond(x, y, z, s, flat=0.15):
    d = sphere('dia', s, loc=(x, y, z), seg=4, rings=2); d.scale = (0.75, 1.15, flat); add(tag(d, 'gold'))

def lights(pts, k='light', s=0.012):
    for p in pts: add(tag(sphere('lt', s, loc=p, seg=8, rings=6), k))

def windows(y0, y1, z, x, n, s=0.008):
    for i in range(n):
        y = y0 + (y1 - y0) * i / max(1, n - 1)
        for sd in (1, -1): add(tag(box('win', (0.003, s * 1.6, s), loc=(sd * x, y, z)), 'light'))

def tube(a, b, r, k='metal', seg=10):
    a, b = Vector(a), Vector(b); d = b - a
    c = cyl('tube', r, r, d.length, seg=seg); c.location = (a + b) / 2; c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); smooth(c, 50); return add(tag(c, k))

# ====================== DnA designs (length ~2, nose at y=-1)
if DNA and SHAPE == 'dart':   # Fire Fly
    h = loft('hull', [(-1.0, 0.004, 0.004, 0.004), (-0.8, 0.05, 0.04, 0.035), (-0.4, 0.1, 0.085, 0.06), (0.0, 0.13, 0.1, 0.07), (0.45, 0.12, 0.09, 0.07), (0.7, 0.1, 0.075, 0.06)], n=20, sharp=2.2)
    finish_hull(h)
    for sd in (1, -1):
        wing('w', [(sd * 0.1, -0.1), (sd * 0.75, 0.45), (sd * 0.75, 0.62), (sd * 0.1, 0.5)], 0.025)
        add(tag(box('wt', (0.09, 0.26, 0.03), loc=(sd * 0.78, 0.5, 0)), 'hull')); lights([(sd * 0.83, 0.5, 0.0)], 'red' if sd < 0 else 'light')
        add(tag(box('gs', (0.012, 0.6, 0.032), loc=(sd * 0.42, 0.25, 0), rot=(0, 0, -sd * 0.82)), 'gold'))
    can = sphere('canopy', 0.075, loc=(0, -0.3, 0.075), seg=20, rings=12); can.scale = (1, 2.6, 0.75); add(tag(can, 'glass'))
    tube((0, -1.0, 0), (0, -1.35, 0), 0.008, 'metal')
    engine(0, 0.65, 0, 0.085); diamond(0, 0.25, 0.1, 0.06)
elif DNA and SHAPE == 'fighter':   # Wasp
    h = loft('hull', [(-1.0, 0.005, 0.005, 0.005), (-0.8, 0.07, 0.05, 0.04), (-0.4, 0.14, 0.1, 0.07), (0.0, 0.17, 0.12, 0.08), (0.5, 0.16, 0.1, 0.08), (0.78, 0.14, 0.09, 0.08)], n=24, sharp=2.4)
    finish_hull(h)
    for sd in (1, -1):
        wing('w', [(sd * 0.12, -0.35), (sd * 0.95, 0.5), (sd * 0.95, 0.72), (sd * 0.12, 0.62)], 0.035)
        tube((sd * 0.97, -0.4, 0), (sd * 0.97, 0.7, 0), 0.035, 'dark'); tube((sd * 0.97, -0.4, 0), (sd * 0.97, -0.65, 0), 0.015, 'metal')
        add(tag(box('gs', (0.016, 1.05, 0.04), loc=(sd * 0.53, 0.14, 0), rot=(0, 0, -sd * 0.79)), 'gold'))
        diamond(sd * 0.5, 0.45, 0.025, 0.08)
        f2 = extrude_outline('fin', [(0.35, 0), (0.78, 0), (0.82, 0.3), (0.62, 0.3)], 0.02, plane='YZ'); f2.location = (sd * 0.09, 0, 0.05); f2.rotation_euler = (0, sd * 0.35, 0)
        bevel(f2, 0.007, 2); apply_mods(f2); add(tag(f2, 'hull'))
        lights([(sd * 0.97, 0.72, 0)], 'red' if sd < 0 else 'light')
        engine(sd * 0.09, 0.75, 0, 0.075)
    can = sphere('canopy', 0.09, loc=(0, -0.38, 0.1), seg=20, rings=12); can.scale = (1, 2.4, 0.75); add(tag(can, 'glass'))
elif DNA and SHAPE == 'heavy':   # Hornet
    h = loft('hull', [(-1.0, 0.01, 0.01, 0.01), (-0.82, 0.1, 0.07, 0.06), (-0.45, 0.2, 0.14, 0.1), (0.0, 0.25, 0.16, 0.12), (0.5, 0.24, 0.15, 0.12), (0.82, 0.2, 0.13, 0.11)], n=24, sharp=2.6)
    finish_hull(h)
    for sd in (1, -1):
        wing('w', [(sd * 0.2, -0.15), (sd * 0.85, 0.42), (sd * 0.85, 0.7), (sd * 0.2, 0.62)], 0.05)
        wing('can', [(sd * 0.12, -0.62), (sd * 0.42, -0.42), (sd * 0.42, -0.34), (sd * 0.12, -0.38)], 0.03)
        pod = loft('pod', [(-0.45, 0.01, 0.01, 0.01), (-0.35, 0.09, 0.09, 0.09), (0.25, 0.09, 0.09, 0.09), (0.35, 0.07, 0.07, 0.07)], n=16, sharp=2)
        pod.location = (sd * 0.55, 0.15, -0.06); finish_hull(pod, 'dark', pan=False)
        for i in range(4): add(tag(sphere('rk', 0.025, loc=(sd * 0.55 + (i % 2 - 0.5) * 0.07, -0.33, -0.06 + (i // 2 - 0.5) * 0.07), seg=10, rings=6), 'red'))
        add(tag(box('gs', (0.02, 0.85, 0.055), loc=(sd * 0.52, 0.25, 0), rot=(0, 0, -sd * 0.73)), 'gold')); diamond(sd * 0.55, 0.5, 0.03, 0.09)
        lights([(sd * 0.86, 0.7, 0)], 'red' if sd < 0 else 'light'); engine(sd * 0.12, 0.8, 0, 0.09)
    can = sphere('canopy', 0.11, loc=(0, -0.42, 0.13), seg=20, rings=12); can.scale = (1, 2.2, 0.7); add(tag(can, 'glass'))
elif DNA and SHAPE == 'gunboat':   # Tarantula
    ab = loft('abd', [(-0.05, 0.02, 0.02, 0.02), (0.05, 0.32, 0.22, 0.16), (0.4, 0.42, 0.28, 0.2), (0.75, 0.36, 0.24, 0.18), (0.95, 0.12, 0.1, 0.08)], n=28, sharp=2)
    finish_hull(ab, 'hull2')
    th = loft('thorax', [(-0.85, 0.02, 0.02, 0.02), (-0.75, 0.2, 0.14, 0.1), (-0.4, 0.34, 0.2, 0.14), (-0.05, 0.3, 0.18, 0.13), (0.05, 0.2, 0.12, 0.1)], n=28, sharp=2.2)
    finish_hull(th)
    for i, sd in ((i, sd) for i in range(4) for sd in (1, -1)):
        y0 = -0.6 + i * 0.17; hip = (sd * 0.28, y0, 0.02); knee = (sd * 0.72, y0 - 0.05 + i * 0.04, 0.24); foot = (sd * 0.98, y0 - 0.1 + i * 0.08, -0.12)
        tube(hip, knee, 0.03, 'metal'); tube(knee, foot, 0.022, 'metal'); add(tag(sphere('kj', 0.045, loc=knee, seg=12, rings=8), 'gold'))
    for (x, y) in ((0.5, -0.55), (-0.5, -0.55), (0.55, 0.0), (-0.55, 0.0)): turret(x, y, 0.08, 0.09)
    for sd in (1, -1): add(tag(sphere('eye', 0.06, loc=(sd * 0.09, -0.82, 0.07), seg=14, rings=10), 'glass'))
    tube((0.08, -0.84, -0.03), (0.13, -1.05, -0.08), 0.02, 'dark'); tube((-0.08, -0.84, -0.03), (-0.13, -1.05, -0.08), 0.02, 'dark')
    add(tag(box('gs', (0.6, 0.02, 0.02), loc=(0, 0.05, 0.2)), 'gold')); diamond(0, 0.45, 0.29, 0.12)
    engine(0.12, 0.92, 0, 0.08); engine(-0.12, 0.92, 0, 0.08)
elif DNA and SHAPE == 'frigate':   # Cicada
    h = loft('hull', [(-1.0, 0.06, 0.05, 0.05), (-0.88, 0.2, 0.15, 0.12), (-0.6, 0.26, 0.2, 0.15), (-0.2, 0.22, 0.17, 0.14), (0.3, 0.19, 0.15, 0.13), (0.75, 0.15, 0.12, 0.1), (0.95, 0.12, 0.1, 0.09)], n=28, sharp=2.2)
    finish_hull(h)
    for sd in (1, -1):
        e = sphere('eye', 0.13, loc=(sd * 0.25, -0.78, 0.06), seg=20, rings=14); e.scale = (0.8, 1, 0.85); add(tag(e, 'glass'))
        for (pts, z) in (([(sd * 0.2, -0.45), (sd * 0.62, -0.25), (sd * 1.0, 0.55), (sd * 0.82, 0.68), (sd * 0.22, 0.05)], 0.16), ([(sd * 0.2, 0.0), (sd * 0.55, 0.25), (sd * 0.75, 0.68), (sd * 0.58, 0.72), (sd * 0.18, 0.35)], 0.12)):
            wing('gw', pts, 0.012, z=z, k='glasswing', bev=0.2)
            for j in range(len(pts)): tube((pts[j][0], pts[j][1], z), (pts[(j + 1) % len(pts)][0], pts[(j + 1) % len(pts)][1], z), 0.012, 'gold' if j == 0 else 'hull2', seg=6)
            tube((pts[0][0], pts[0][1], z), (pts[2][0], pts[2][1], z), 0.007, 'gold', seg=6)
        lights([(sd * 1.0, 0.55, 0.16)], 'red' if sd < 0 else 'light')
    for i in range(5): add(tag(cyl('band', 0.2 - i * 0.012, 0.2 - i * 0.012, 0.02, seg=28, loc=(0, -0.1 + i * 0.2, 0), rot=(math.pi / 2, 0, 0)), 'gold')).scale = (1, 1, 1)
    turret(0, -0.45, 0.18, 0.08); turret(0, 0.45, 0.14, 0.07); diamond(0, 0.05, 0.18, 0.09)
    windows(-0.55, 0.6, 0.02, 0.215, 10)
    engine(0, 0.95, 0, 0.08); engine(0.12, 0.92, 0.08, 0.05); engine(-0.12, 0.92, 0.08, 0.05)
elif DNA and SHAPE == 'destroyer':   # Scarab
    ca = loft('carapace', [(-0.9, 0.05, 0.03, 0.02), (-0.78, 0.4, 0.2, 0.08), (-0.4, 0.6, 0.32, 0.1), (0.1, 0.62, 0.34, 0.1), (0.6, 0.52, 0.28, 0.1), (0.92, 0.25, 0.14, 0.08)], n=36, sharp=2)
    finish_hull(ca)
    tube((0, -0.88, 0.02), (0, 0.93, 0.14), 0.012, 'gold')
    seam = [(0, -0.82 + i * 0.12, 0.0) for i in range(15)]
    for i in range(14):
        y = seam[i][1]; t = (y + 0.9) / 1.82; zt = 0.34 * math.sin(math.pi * max(0.02, min(0.98, t))) ** 0.6
        y2 = seam[i + 1][1]; t2 = (y2 + 0.9) / 1.82; zt2 = 0.34 * math.sin(math.pi * max(0.02, min(0.98, t2))) ** 0.6
        tube((0, y, zt + 0.005), (0, y2, zt2 + 0.005), 0.014, 'gold', seg=6)
    hd = loft('head', [(-1.12, 0.03, 0.02, 0.02), (-1.05, 0.18, 0.1, 0.07), (-0.85, 0.24, 0.13, 0.08), (-0.72, 0.18, 0.1, 0.06)], n=24, sharp=2.2); finish_hull(hd, 'hull2')
    for sd in (1, -1):
        tube((sd * 0.12, -1.0, 0), (sd * 0.08, -1.32, 0.0), 0.035, 'dark'); tube((sd * 0.08, -1.32, 0), (sd * 0.07, -1.42, 0), 0.02, 'metal')
        add(tag(sphere('eye', 0.045, loc=(sd * 0.15, -1.0, 0.07), seg=12, rings=8), 'glass'))
        for j in range(3): turret(sd * 0.33, -0.35 + j * 0.35, 0.22, 0.07)
        lights([(sd * 0.58, 0.0, 0.1)], 'red' if sd < 0 else 'light')
    turret(0, -0.55, 0.3, 0.1); turret(0, 0.35, 0.33, 0.1); diamond(0, 0.68, 0.24, 0.1)
    for (x, z) in ((0.12, 0.03), (-0.12, 0.03), (0.3, 0.0), (-0.3, 0.0)): engine(x, 0.9, z, 0.075)
elif DNA and SHAPE == 'carrier':   # Monarch
    h = loft('hull', [(-1.0, 0.02, 0.02, 0.02), (-0.85, 0.11, 0.08, 0.07), (-0.5, 0.16, 0.12, 0.1), (0.3, 0.17, 0.12, 0.11), (0.85, 0.14, 0.1, 0.09), (1.02, 0.1, 0.08, 0.07)], n=24, sharp=2.4)
    finish_hull(h)
    for sd in (1, -1):
        for (pts, z) in (([(sd * 0.14, -0.62), (sd * 0.6, -0.85), (sd * 1.05, -0.5), (sd * 0.95, 0.05), (sd * 0.14, -0.05)], 0.02),
                         ([(sd * 0.14, 0.1), (sd * 0.8, 0.15), (sd * 0.92, 0.55), (sd * 0.62, 0.82), (sd * 0.14, 0.62)], 0.0)):
            wing('deck', pts, 0.05, z=z, k='hull2', bev=0.3)
            for j in range(len(pts)): tube((pts[j][0] * 1.0, pts[j][1], z), (pts[(j + 1) % len(pts)][0], pts[(j + 1) % len(pts)][1], z), 0.022, 'gold', seg=6)
        for i in range(4): add(tag(box('strip', (0.012, 0.45, 0.004), loc=(sd * (0.32 + i * 0.12), -0.38, 0.05)), 'stripe'))
        for i in range(3): add(tag(box('strip', (0.012, 0.35, 0.004), loc=(sd * (0.3 + i * 0.12), 0.4, 0.03)), 'stripe'))
        diamond(sd * 0.62, -0.42, 0.055, 0.1); diamond(sd * 0.5, 0.48, 0.035, 0.08)
        add(tag(box('bay', (0.06, 0.28, 0.035), loc=(sd * 0.6, -0.78, 0.02), rot=(0, 0, sd * 0.4)), 'light'))
        lights([(sd * 1.05, -0.5, 0.03), (sd * 0.92, 0.55, 0.01)], 'red' if sd < 0 else 'light')
    tw = box('tower', (0.12, 0.3, 0.16), loc=(0.0, -0.05, 0.18)); bevel(tw, 0.025, 3); apply_mods(tw); add(tag(tw, 'hull'))
    tw2 = box('bridge', (0.16, 0.12, 0.06), loc=(0, -0.12, 0.29)); bevel(tw2, 0.02, 3); apply_mods(tw2); add(tag(tw2, 'hull2'))
    add(tag(box('bwin', (0.14, 0.01, 0.018), loc=(0, -0.181, 0.295)), 'light'))
    turret(0, -0.7, 0.1, 0.06); turret(0, 0.62, 0.11, 0.06)
    for i in range(3): add(tag(cyl('band', 0.172, 0.172, 0.025, seg=24, loc=(0, -0.45 + i * 0.4, 0), rot=(math.pi / 2, 0, 0)), 'gold'))
    for (x, z) in ((0.07, 0.04), (-0.07, 0.04), (0, -0.06)): engine(x, 1.0, z, 0.065)

# ====================== hostile designs: angular, segmented, faction accent stripes
if not DNA:
    S = {'dart': 0.7, 'fighter': 0.85, 'heavy': 1.0, 'gunboat': 1.0, 'frigate': 1.0, 'destroyer': 1.0, 'carrier': 1.0}[SHAPE]
    big = SHAPE in ('gunboat', 'frigate', 'destroyer', 'carrier')
    wd = {'dart': 0.12, 'fighter': 0.16, 'heavy': 0.24, 'gunboat': 0.38, 'frigate': 0.28, 'destroyer': 0.42, 'carrier': 0.36}[SHAPE]
    h = loft('hull', [(-1.0, 0.01, 0.01, 0.01), (-0.75, wd * 0.6, wd * 0.35, wd * 0.25), (-0.3, wd, wd * 0.55, wd * 0.35), (0.3, wd * 0.95, wd * 0.6, wd * 0.35), (0.8, wd * 0.75, wd * 0.5, wd * 0.3), (0.95, wd * 0.6, wd * 0.4, wd * 0.25)], n=8, sharp=1.0)
    finish_hull(h, lv=0, sm=20)
    for sd in (1, -1):
        span = {'dart': 0.5, 'fighter': 0.8, 'heavy': 0.75, 'gunboat': 0.75, 'frigate': 0.7, 'destroyer': 0.85, 'carrier': 0.95}[SHAPE]
        wing('w', [(sd * wd * 0.8, -0.3), (sd * span, 0.25), (sd * span * 1.05, 0.65), (sd * wd * 0.8, 0.45)], 0.04 if not big else 0.07, bev=0.15)
        tube((sd * span, 0.45, 0.0), (sd * span, -0.45, 0.0), 0.025 if not big else 0.04, 'dark')
        add(tag(box('acc', (0.025, 0.7, 0.05 if not big else 0.08), loc=(sd * (wd + span) / 2, 0.25, 0.0), rot=(0, 0, -sd * 0.6)), 'accent'))
        sp = cyl('spike', 0.03, 0.0, 0.25, seg=6, loc=(sd * span * 1.05, 0.75, 0), rot=(-math.pi / 2, 0, 0)); add(tag(sp, 'metal'))
        lights([(sd * span, 0.6, 0.03)], 'red')
    add(tag(box('stripe', (0.03, 1.2, 0.02), loc=(0, 0.0, wd * 0.6 + 0.005)), 'accent'))
    tw = box('tower', (wd * 0.8, 0.35, wd * 0.5), loc=(0, 0.25, wd * 0.6)); bevel(tw, 0.02, 1); apply_mods(tw); add(tag(tw, 'hull2'))
    add(tag(box('ewin', (wd * 0.6, 0.01, 0.02), loc=(0, 0.07, wd * 0.75)), 'red'))
    if big:
        for j in range(3 if SHAPE != 'carrier' else 2): turret(0, -0.5 + j * 0.35, wd * 0.55, 0.08 * (1 + wd), twin=True)
    nE = {'dart': 1, 'fighter': 2, 'heavy': 2, 'gunboat': 2, 'frigate': 3, 'destroyer': 4, 'carrier': 4}[SHAPE]
    for i in range(nE): engine((i - (nE - 1) / 2) * wd * 0.6, 0.93, 0, wd * 0.32 if nE > 1 else wd * 0.5, k='hull2')

# ---------- merge, bake, colors
for o in PARTS: o.select_set(False)
SHIP = join(PARTS, 'Ship')
dm = SHIP.modifiers.new('dec', 'DECIMATE'); dm.ratio = 0.5; apply_mods(SHIP)
bake_ao([SHIP], samples=SAMPLES, ) if True else None
me = SHIP.data; col = me.color_attributes['Col']
pbr = me.attributes.new('_PBR', 'FLOAT_VECTOR', 'POINT'); armf = me.attributes.new('_ARM', 'FLOAT', 'POINT')
for poly in me.polygons:
    k = me.materials[poly.material_index].get('pal', 'hull'); c, rr, mm, ee = PAL[k]; base = srgb(c)
    for li in poly.vertices:
        ao = 0.25 + 0.75 * col.data[li].color[0]
        if ee > 0: ao = 1.0
        col.data[li].color = (base[0] * ao, base[1] * ao, base[2] * ao, 1)
        pbr.data[li].vector = (rr, mm, ee); armf.data[li].value = 1.0 if (k == 'accent' if DNA else k in ('hull', 'hull2')) else 0.0
me.materials.clear(); me.materials.append(mat('unit', (1, 1, 1), 0.5, 0))
obs = [SHIP]
for i, (x, y, z, r) in enumerate(ENG):
    e = link(bpy.data.objects.new(f'Eng{i}_{int(round(r * 1000))}', None)); e.location = (x, y, z); obs.append(e)
export_glb(OUT, obs)
print('WROTE', OUT, len(me.polygons), 'faces', len(ENG), 'engines')
