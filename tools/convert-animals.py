# Turns the downloaded CGTrader animals into small game-ready GLBs: metres, feet on y 0, head towards -z (game), standing still.
#   "C:/Program Files/Blender Foundation/Blender 3.6/blender.exe" -b -P tools/convert-animals.py
# Reads assets/models/deer_model (glb), lion_model/files (the glb from the zip) and wolf_model/files (the fbx and png from the zip);
# writes assets/models/animals/deer.glb, lion.glb and wolf.glb. The game builds their skeletons itself (see ANIMAL_RIGS in index.html).
# Then run node build-assets.js to pack them into assets.bin.
import bpy, os, math, mathutils

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
M = os.path.join(ROOT, 'assets', 'models')
OUT = os.path.join(M, 'animals'); os.makedirs(OUT, exist_ok=True)
# file, turn so the head points to +y (game -z), height in metres, triangles to keep
ANIMALS = {
    'deer': (os.path.join(M, 'deer_model', 'realistic_deer_3d_model_2.0_demo_free_download+(1).glb'), math.pi / 2, 2.0, 7000),
    'lion': (os.path.join(M, 'lion_model', 'files', 'Realistic Lioness.glb'), math.pi, 1.12, 9000),
    'wolf': (os.path.join(M, 'wolf_model', 'files', 'wolf_king_0726042125_refine.fbx'), math.pi, 1.12, 7500),
}
for name, (path, turn, height, tris) in ANIMALS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    (bpy.ops.import_scene.gltf if path.endswith('.glb') else bpy.ops.import_scene.fbx)(filepath=path)
    bpy.context.scene.frame_set(0)
    dg = bpy.context.evaluated_depsgraph_get()
    parts = []
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.materials)]:     # posed as it stands, without its own skeleton
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, depsgraph=dg); me.transform(ev.matrix_world)
        parts.append(me)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    objs = []
    for me in parts:
        q = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(q); q.select_set(True); objs.append(q)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    me = o.data
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    me.transform(mathutils.Matrix.Rotation(turn, 4, 'Z'))
    zs = [v.co.z for v in me.vertices]; k = height / (max(zs) - min(zs)); z0 = min(zs)
    me.transform(mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Translation((0, 0, -z0)))
    feet = [v.co for v in me.vertices if v.co.z < 0.06]          # the middle of the four feet is the origin
    cx = (min(v.x for v in feet) + max(v.x for v in feet)) / 2; cy = (min(v.y for v in feet) + max(v.y for v in feet)) / 2
    me.transform(mathutils.Matrix.Translation((-cx, -cy, 0)))
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    if n > tris:
        d = o.modifiers.new('fewer', 'DECIMATE'); d.ratio = tris / n
        bpy.ops.object.modifier_apply(modifier='fewer')
    bpy.ops.object.shade_smooth()
    for i, old in enumerate(list(me.materials)):                 # just the colour picture, on a plain material
        pic = next(l.from_node.image for l in old.node_tree.links if l.from_node.type == 'TEX_IMAGE' and l.to_socket.name in ('Color', 'Base Color') and l.to_node.type != 'NORMAL_MAP')
        m = bpy.data.materials.new(name + str(i)); m.use_nodes = True
        bsdf = m.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.85; bsdf.inputs['Specular'].default_value = 0.2
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = pic
        m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        me.materials[i] = m
    for img in bpy.data.images:
        if img.size[0] > 1024: img.scale(1024, 1024)
    f = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_image_format='JPEG', export_yup=True)
    vs = [v.co for v in me.vertices]
    print('REPORT', name, 'tris', sum(len(p.vertices) - 2 for p in me.polygons), 'bytes', os.path.getsize(f), 'materials', [m.name for m in me.materials],
          'min', [round(min(v[i] for v in vs), 2) for i in range(3)], 'max', [round(max(v[i] for v in vs), 2) for i in range(3)])
