import bpy, bmesh, math
from mathutils import Vector, Matrix

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob

def activate(ob):
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o: o.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)

def apply_mods(ob):
    activate(ob)
    for m in list(ob.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('modfail', m.name, e); ob.modifiers.remove(m)

def mesh_from_bm(bm, name):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return link(bpy.data.objects.new(name, me))

def smooth(ob, angle=None):
    for p in ob.data.polygons: p.use_smooth = True
    if angle is not None:
        activate(ob)
        try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        except Exception: pass

_mats = {}
def mat(name, col, rough=0.5, metal=0.0, emit=None, emit_k=0.0, coat=0.0, alpha=1.0):
    if name in _mats: return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = emit_k
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    _mats[name] = m; return m

def setmat(ob, m):
    ob.data.materials.clear(); ob.data.materials.append(m); return ob

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m

def subsurf(ob, lv=2): return mod(ob, 'SUBSURF', levels=lv, render_levels=lv)
def bevel(ob, w, seg=3, angle=40, clamp=True):
    return mod(ob, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(angle), use_clamp_overlap=clamp, harden_normals=False)

def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = mesh_from_bm(bm, name); ob.location = loc; ob.rotation_euler = rot; return ob

def cyl(name, r1, r2, depth, seg=24, loc=(0, 0, 0), rot=(0, 0, 0), caps=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    ob = mesh_from_bm(bm, name); ob.location = loc; ob.rotation_euler = rot; return ob

def sphere(name, r, loc=(0, 0, 0), scale=(1, 1, 1), seg=24, rings=16):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    ob = mesh_from_bm(bm, name); ob.location = loc; ob.scale = scale; return ob

def lathe(name, prof, seg=32, loc=(0, 0, 0), axis='Z', closed_top=True):
    """prof: list of (radius, height) along the axis. Revolve around Z."""
    bm = bmesh.new(); rings = []
    for (r, h) in prof:
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, h)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        for i in range(seg):
            j = (i + 1) % seg
            try: bm.faces.new((A[i], A[j], B[j], B[i]))
            except ValueError: pass
    if prof[0][0] > 1e-4: bm.faces.new(list(reversed(rings[0])))
    if prof[-1][0] > 1e-4 and closed_top: bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_from_bm(bm, name); ob.location = loc; return ob

def extrude_outline(name, pts, depth, plane='XZ', loc=(0, 0, 0)):
    """2D outline in the given plane, extruded along the remaining axis (centered)."""
    bm = bmesh.new()
    def P(u, v, w):
        if plane == 'XZ': return (u, w, v)
        if plane == 'XY': return (u, v, w)
        if plane == 'YZ': return (w, u, v)
    vs = [bm.verts.new(P(u, v, -depth / 2)) for (u, v) in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    off = {'XZ': (0, depth, 0), 'XY': (0, 0, depth), 'YZ': (depth, 0, 0)}[plane]
    bmesh.ops.translate(bm, vec=Vector(off), verts=nv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_from_bm(bm, name); ob.location = loc; return ob

def plate_on(name, outline, target, thick=0.012, sign=-1, dense=4, offset=0.0):
    """Armor plate: outline in XZ (front view) dropped onto target along Y by ray casts, then thickened outward."""
    bm = bmesh.new()
    vs = [bm.verts.new((u, 0, v)) for (u, v) in outline]
    f = bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=[f])
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=dense, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    inv = target.matrix_world.inverted()
    d = Vector((0, -sign, 0))
    for v in bm.verts:
        o = Vector((v.co.x, sign * 1.0, v.co.z))
        hit, loc, nor, idx = target.ray_cast(inv @ o, d)
        if hit: p = target.matrix_world @ loc
        else:
            ok, loc, nor, idx = target.closest_point_on_mesh(inv @ Vector((v.co.x, 0, v.co.z)))
            p = target.matrix_world @ loc
        v.co = p + Vector((0, sign * offset, 0))
    ob = mesh_from_bm(bm, name)
    for p in ob.data.polygons: p.use_smooth = True
    m = mod(ob, 'SOLIDIFY', thickness=thick, offset=0, use_even_offset=False)
    subsurf(ob, 1); apply_mods(ob); smooth(ob)
    return ob

def join(obs, name):
    obs = [o for o in obs if o]
    activate(obs[0])
    for o in obs[1:]: o.select_set(True)
    bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; ob.name = name; ob.data.name = name
    return ob

def set_origin(ob, pt):
    pt = Vector(pt); mw = ob.matrix_world.copy()
    local = mw.inverted() @ pt
    ob.data.transform(Matrix.Translation(-local)); ob.matrix_world = mw @ Matrix.Translation(local)

def apply_xf(ob):
    activate(ob); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

def decimate(ob, ratio):
    mod(ob, 'DECIMATE', ratio=ratio); apply_mods(ob)

def bake_ao(obs, samples=48, dist=0.25):
    """Bake ambient occlusion into a COLOR_0 vertex attribute on each object (multiplied in game)."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    w = bpy.data.worlds.new('w') if not sc.world else sc.world; sc.world = w
    for ob in obs:
        if not ob.data.color_attributes.get('Col'):
            ob.data.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
        ob.data.color_attributes.active_color = ob.data.color_attributes['Col']
    for o in bpy.context.scene.objects: o.select_set(False)
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    sc.render.bake.target = 'VERTEX_COLORS'
    try:
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    except Exception as e: print('bake fail', e)

def export_glb(path, obs, **kw):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_texcoords=False,
                              export_materials='EXPORT', export_draco_mesh_compression_enable=False, export_attributes=True, **kw)
