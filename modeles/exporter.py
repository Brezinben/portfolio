import os, json, struct, pickle, bpy, numpy as np
from net import M
import formes as modeles
H = os.path.dirname(os.path.abspath(__file__)); OUT = H + '/../jeu/modeles.glb'
COUL = dict(creme='f6e9d2', bleu='5b8fe0', ambre='f6b23c', corail='f0785f', menthe='7ccfa6', violet='9b82dc', nuit='2a3358', lumiere='ffe79a')
lin = lambda h: [((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0, 2, 4)] + [1]
B = lambda a: np.column_stack([a[:, 0], -a[:, 2], a[:, 1]])
bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}
for k, h in COUL.items():
    m = bpy.data.materials.new(k); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = .62
    if k == 'lumiere': b.inputs['Emission Color'].default_value = lin(h); b.inputs['Emission Strength'].default_value = 1
    mats[k] = m
for name in M:
    par = {}
    for n in pickle.load(open(f'{H}/cache/{name}.pkl', 'rb')):
        cs = n['chunks']; o = np.cumsum([0] + [len(c['v']) for c in cs])
        me = bpy.data.meshes.new(n['name'])
        me.from_pydata(B(np.concatenate([c['v'] for c in cs]) - n['piv']).tolist(), [], np.concatenate([c['t'] + o[i] for i, c in enumerate(cs)]).tolist())
        ms = list(dict.fromkeys(c['mat'] for c in cs))
        for x in ms: me.materials.append(mats[x])
        me.polygons.foreach_set('material_index', np.concatenate([np.full(len(c['t']), ms.index(c['mat'])) for c in cs]))
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); ao = np.concatenate([c['ao'] for c in cs])
        ca.data.foreach_set('color', np.column_stack([ao, ao, ao, np.ones_like(ao)]).ravel())
        me.normals_split_custom_set_from_vertices(B(np.concatenate([c['n'] for c in cs])).tolist())
        ob = bpy.data.objects.new(n['name'], me); bpy.context.collection.objects.link(ob); par[n['name']] = (ob, n['piv'])
        assert ob.name == n['name'], ob.name
        p = n['piv']
        if n['parent']:
            ob.parent = par[n['parent']][0]; p = p - par[n['parent']][1]
        ob.location = (p[0], -p[2], p[1])
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT + '.tmp.glb', export_format='GLB', export_animations=False, export_texcoords=False, export_normals=True,
    export_vertex_color='ACTIVE', export_yup=True, export_cameras=False, export_lights=False, export_skins=False, export_morph=False)
b = open(OUT + '.tmp.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20+n])
for x in g['nodes'] + g['meshes']: x['name'] = x['name'].split('@')[0]
j = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); r = b[20+n:]
open(OUT + '.tmp.glb', 'wb').write(b[:8] + struct.pack('<II', 20 + len(j) + len(r), len(j)) + b[16:20] + j + r)
os.replace(OUT + '.tmp.glb', OUT)
print(os.path.getsize(OUT) / 1e6, 'Mo')
