# Turns the downloaded CGTrader models into small game-ready GLBs (metres, ground at 0, front facing +z)
# and prints the boxes the game uses for collisions.
#   "C:/Program Files/Blender Foundation/Blender 3.6/blender.exe" -b -P tools/convert-models.py
# Reads assets/models/buildings, church, poncho, horse_model; writes assets/models/town/*.glb (buildings, church, church props),
# assets/models/poncho/poncho_game.glb and assets/models/horse_model/horse_game.glb.
# Then run node build-assets.js to pack them into assets.bin.
import bpy, bmesh, os, sys, json, math, mathutils

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
M = os.path.join(ROOT, 'assets', 'models')
OUT = os.path.join(M, 'town'); os.makedirs(OUT, exist_ok=True)
TEX = 1024                                   # texture size in the game
report = {}

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']

def join_all():
    objs = meshes()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return bpy.context.view_layer.objects.active

def transform(o, scale, turn):
    """scale to metres, turn about the vertical axis so the front faces -Y (glTF +z), then sit it on the origin"""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)   # keep the importer's Y-up -> Z-up turn
    o.scale = (scale, scale, scale); o.rotation_euler = (0, 0, turn)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

def recentre(o, box):
    """move so the middle of `box` (x/y) is the origin; z stays (0 = ground)"""
    cx, cy = (box[0] + box[1]) / 2, (box[2] + box[3]) / 2
    for v in o.data.vertices: v.co.x -= cx; v.co.y -= cy
    return cx, cy

def walls_and_porch(o, wall_area=1.5):
    """bounding box of the big vertical faces (walls, false front) and of the low floor faces (porch)"""
    wall, porch = None, None
    grow = lambda b, p: [min(b[0], p.x), max(b[1], p.x), min(b[2], p.y), max(b[3], p.y), min(b[4], p.z), max(b[5], p.z)] if b else [p.x, p.x, p.y, p.y, p.z, p.z]
    for f in o.data.polygons:
        vs = [o.data.vertices[i].co for i in f.vertices]
        zs = [v.z for v in vs]
        if abs(f.normal.z) < 0.2 and f.area > wall_area and max(zs) - min(zs) > 1.5:
            for v in vs: wall = grow(wall, v)
        elif f.normal.z > 0.9 and max(zs) < 1.0 and f.area > 1.0:
            for v in vs: porch = grow(porch, v)
    return wall, porch

def to_game(b):
    """Blender box (x0,x1,y0,y1,z0,z1) -> game box [x0, x1, z0, z1, top] (game z = -blender y)"""
    return [round(b[0], 3), round(b[1], 3), round(-b[3], 3), round(-b[2], 3), round(b[5], 3)]

def shrink_images(size=TEX):
    for img in bpy.data.images:
        if img.size[0] > size: img.scale(size, size)

def export(path, jpeg=True):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='JPEG' if jpeg else 'AUTO',
                              export_apply=True, export_yup=True)
    print('wrote', path, os.path.getsize(path), 'bytes')

def simple_mat(name, base, normal=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.9; bsdf.inputs['Specular'].default_value = 0.2
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(base)
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if normal:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(normal); n.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m

# ---------- the three buildings: 01 sheriff, 02 general store, 03 saloon ----------
B = os.path.join(M, 'buildings')
for num, name in (('01', 'sheriff'), ('02', 'store'), ('03', 'saloon')):
    clear()
    bpy.ops.import_scene.obj(filepath=os.path.join(B, 'WesternBuilding%s.obj' % num))
    o = join_all()
    transform(o, 0.075, math.pi)
    o.data.materials.clear(); o.data.materials.append(simple_mat(name, os.path.join(B, 'WesternBuilding%s_Diffuse.tga' % num)))
    wall, porch = walls_and_porch(o)
    recentre(o, wall)
    wall, porch = walls_and_porch(o)
    lo = min(v.co.z for v in o.data.vertices); hi = max(v.co.z for v in o.data.vertices)
    full = [min(v.co.x for v in o.data.vertices), max(v.co.x for v in o.data.vertices), min(v.co.y for v in o.data.vertices), max(v.co.y for v in o.data.vertices), lo, hi]
    report[name] = {'walls': to_game(wall), 'porch': to_game(porch) if porch else None, 'all': to_game(full), 'tris': len(o.data.polygons)}
    shrink_images()
    export(os.path.join(OUT, name + '.glb'))

# ---------- the church (grassland skin) ----------
clear()
CH = os.path.join(M, 'church', 'files', '1800sWesternChurch')
bpy.ops.import_scene.obj(filepath=os.path.join(CH, 'Models', 'Church_Building.obj'))
o = join_all()
TX = os.path.join(CH, 'Swamp_PNG_Textures_2k')
sets = ['1800sChurch'] + ['Church_Mat_%d' % i for i in range(1, 6)]
alb = {s: os.path.join(TX, '1800sChurch_GR_%s_AlbedoTransparency.png' % s) for s in sets}
alb['door'] = os.path.join(TX, 'Swamp_Door_PNG_Textures_2K', 'Church_Door_Church_Door_AlbedoTransparency.png')
nrm = {s: os.path.join(TX, '1800sChurch_GR_%s_Normal.png' % s) for s in sets}
nrm['door'] = os.path.join(TX, 'Swamp_Door_PNG_Textures_2K', 'Church_Door_Church_Door_Normal.png')
# which texture set each material uses (matched by comparing the UV layouts with the textures)
SETS = {'Church:phong2SG': '1800sChurch', 'Church:phong3SG': 'Church_Mat_1', 'Church:phong4SG': 'Church_Mat_2',
        'Church:phong5SG': 'Church_Mat_3', 'Church:phong6SG': 'Church_Mat_4', 'Church:phong7SG': 'Church_Mat_5'}
used = {}
for slot in o.material_slots:
    best = SETS.get(slot.material.name, 'door')
    used[slot.material.name] = best
    slot.material = simple_mat('church_' + best, alb[best], nrm[best])
transform(o, 0.08, 0)
wall, porch = walls_and_porch(o, wall_area=3)
recentre(o, wall)
wall, porch = walls_and_porch(o, wall_area=3)
report['church'] = {'walls': to_game(wall), 'porch': to_game(porch) if porch else None, 'tris': len(o.data.polygons), 'materials': used}
shrink_images()
export(os.path.join(OUT, 'church.glb'))

# ---------- church props: door, pew, fire bowl, bible, one object each, sitting on y 0 and centred ----------
# Each OBJ is imported on its own, given the church's scale and textures, and joined into church_props.glb
props = []
for f, name, tex in (('Church_Door', 'door', 'door'), ('Church_Pew', 'pew', 'Church_Mat_5'),
                     ('Fire_Bowl', 'bowl', 'Church_Mat_5'), ('Bible', 'bible', 'Church_Mat_5')):
    bpy.ops.object.select_all(action='DESELECT')
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.obj(filepath=os.path.join(CH, 'Models', f + '.obj'))
    new = [x for x in bpy.context.scene.objects if x not in before and x.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for x in new: x.select_set(True)
    bpy.context.view_layer.objects.active = new[0]
    if len(new) > 1: bpy.ops.object.join()
    q = bpy.context.view_layer.objects.active
    transform(q, 0.08, 0)
    vs = [v.co for v in q.data.vertices]
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2; cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2; z0 = min(v.z for v in vs)
    for v in q.data.vertices: v.co.x -= cx; v.co.y -= cy; v.co.z -= z0
    q.name = name
    q.data.materials.clear(); q.data.materials.append(simple_mat('prop_' + tex, alb[tex], nrm[tex]))
    props.append(q)
for x in bpy.context.scene.objects: x.select_set(x in props)
shrink_images()
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'church_props.glb'), export_format='GLB', export_image_format='JPEG', use_selection=True, export_yup=True)
print('wrote church_props.glb')

# ---------- the poncho: far fewer triangles, 1k textures ----------
clear()
bpy.ops.import_scene.gltf(filepath=os.path.join(M, 'poncho', 'poncho_(GLB).glb'))
o = join_all()
d = o.modifiers.new('fewer', 'DECIMATE'); d.ratio = 0.08
bpy.ops.object.modifier_apply(modifier='fewer')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
vs = [v.co for v in o.data.vertices]
report['poncho'] = {'tris': len(o.data.polygons), 'min': [round(min(v[i] for v in vs), 3) for i in range(3)], 'max': [round(max(v[i] for v in vs), 3) for i in range(3)]}
shrink_images()
export(os.path.join(M, 'poncho', 'poncho_game.glb'))

# ---------- the horse: a standing sculpt without a rig (the game builds a light skeleton for it) ----------
# 2.3 m to the ear tips, head towards -z (game), feet on y 0; the ambient-occlusion map is its texture, tinted in the game
clear()
HM = os.path.join(M, 'horse_model')
bpy.ops.import_scene.obj(filepath=os.path.join(HM, 'Horse_023.OBJ'))
o = join_all()
transform(o, 1, 0)
zs = [v.co.z for v in o.data.vertices]
transform(o, 2.3 / (max(zs) - min(zs)), math.pi)
vs = [v.co for v in o.data.vertices]
cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2; cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2; z0 = min(v.z for v in vs)
for v in o.data.vertices: v.co.x -= cx; v.co.y -= cy; v.co.z -= z0
bpy.ops.object.shade_smooth()
d = o.modifiers.new('fewer', 'DECIMATE'); d.ratio = 0.5
bpy.ops.object.modifier_apply(modifier='fewer')
m = bpy.data.materials.new('horse'); m.use_nodes = True
bsdf = m.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.8; bsdf.inputs['Specular'].default_value = 0.2
t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HM, 'OcclusionHorse_026A-AO_u0_v0.tif'))
m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
o.data.materials.clear(); o.data.materials.append(m)
vs = [v.co for v in o.data.vertices]
report['horse'] = {'tris': sum(len(f.vertices) - 2 for f in o.data.polygons), 'min': [round(min(v[i] for v in vs), 3) for i in range(3)], 'max': [round(max(v[i] for v in vs), 3) for i in range(3)]}
shrink_images()
export(os.path.join(M, 'horse_model', 'horse_game.glb'))

print('REPORT ' + json.dumps(report))
