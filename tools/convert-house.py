# Turns the downloaded CGTrader wood house into a small game-ready GLB (metres, ground at 0, front facing +z).
# First unpack FreeWoodHouseOBJ.rar into assets/models/western_house/files/ (Windows' own tar.exe can do it):
#   tar -xf FreeWoodHouseOBJ.rar -C files --include "FreeWoodHouse/OBJ/*"
# then
#   "C:/Program Files/Blender Foundation/Blender 3.6/blender.exe" -b -P tools/convert-house.py
# writes assets/models/western_house/house_game.glb. Then run node build-assets.js.
import bpy, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'assets', 'models', 'western_house', 'files', 'FreeWoodHouse', 'OBJ')
OUT = os.path.join(ROOT, 'assets', 'models', 'western_house', 'house_game.glb')
SCALE = 2.3                # makes the front door 2 m tall
MAX_TRIS = 70              # per loose piece: the lamps and fence planks come with thousands each
TEX = 512

# the .mtl names some textures in a way Blender can't read: plain file names instead
mtl = os.path.join(SRC, 'OBJhouse.mtl')
t = open(mtl, encoding='latin-1').read()
t = re.sub(r'-mm_[\d.]+_[\d.]+_', '', t)
t = re.sub(r'WOOD05L_-_c.pia', 'WOOD05L_-_copia', t)
open(mtl, 'w', encoding='latin-1', newline='').write(t)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.obj(filepath=os.path.join(SRC, 'OBJhouse.obj'))
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
o.scale = (SCALE,) * 3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# plain materials: the photo textures alone; the untextured ones are iron and lamp glass
PLAIN = {'blinn1SG': (0.02, 0.02, 0.02), 'blinn2SG': (0.9, 0.78, 0.5), 'blinn3SG': (0.03, 0.03, 0.03), 'initialShadingGroup': (0.3, 0.2, 0.12)}
for slot in o.material_slots:
    old = slot.material
    img = None
    if old.node_tree:
        bsdf = next((n for n in old.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        link = bsdf.inputs['Base Color'].links if bsdf else []
        if link and link[0].from_node.type == 'TEX_IMAGE': img = link[0].from_node.image
    m = bpy.data.materials.new('house_door' if old.name == 'lambert5SG' else 'house_' + old.name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.9; b.inputs['Specular'].default_value = 0.2
    if old.name in PLAIN or not img: b.inputs['Base Color'].default_value = PLAIN.get(old.name, (0.2, 0.15, 0.1)) + (1,)
    else:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img
        m.node_tree.links.new(n.outputs['Color'], b.inputs['Base Color'])
    print('material', old.name, '->', img.name if img else 'plain')
    slot.material = m

# thin out every loose piece on its own, so big flat walls keep their shape
bpy.ops.mesh.separate(type='LOOSE')
parts = [x for x in bpy.context.scene.objects if x.type == 'MESH']
for p in parts:
    n = sum(len(f.vertices) - 2 for f in p.data.polygons)
    if n > MAX_TRIS * 2:
        bpy.context.view_layer.objects.active = p
        d = p.modifiers.new('fewer', 'DECIMATE'); d.ratio = MAX_TRIS / n
        bpy.ops.object.modifier_apply(modifier='fewer')
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
for img in bpy.data.images:
    if img.size[0] > TEX or img.size[1] > TEX: img.scale(min(TEX, img.size[0]), min(TEX, img.size[1]))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_yup=True)
vs = [v.co for v in o.data.vertices]
print('REPORT tris', sum(len(f.vertices) - 2 for f in o.data.polygons), 'pieces', len(parts), 'bytes', os.path.getsize(OUT),
      'min', [round(min(v[i] for v in vs), 2) for i in range(3)], 'max', [round(max(v[i] for v in vs), 2) for i in range(3)])
