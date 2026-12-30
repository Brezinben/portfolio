"""planche.py sortie.png [noms…] : rend le GLB livré en vue isométrique."""
import sys, os, math, bpy
from mathutils import Vector
from net import M
import formes as modeles
H = os.path.dirname(os.path.abspath(__file__))
sortie, noms = sys.argv[1], sys.argv[2:] or list(M)
ZOOM = float(os.environ.get('ZOOM', 0)); W = int(os.environ.get('W', 1100)); ANG = float(os.environ.get('ANG', 0))
COUL = dict(creme='f6e9d2', bleu='5b8fe0', ambre='f6b23c', corail='f0785f', menthe='7ccfa6', violet='9b82dc', nuit='2a3358', lumiere='ffe79a')
lin = lambda h: [((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0, 2, 4)] + [1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=H + '/../jeu/modeles.glb')
sc = bpy.context.scene
for m in bpy.data.materials:
    if not m.node_tree: continue
    nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
    at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Color'; mu = nt.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'
    mu.inputs[1].default_value = lin(COUL[m.name])[:3]; nt.links.new(at.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], b.inputs['Base Color'])
    b.inputs['Emission Strength'].default_value = (3 if os.environ.get('NUIT') else .25) if m.name == 'lumiere' else 0
    b.inputs['Roughness'].default_value = .55
racines = {o.name: o for o in bpy.data.objects if not o.parent}
def tout(o): return [o] + [x for c in o.children for x in tout(c)]
garde = set()
# rangées dans le plan écran : droite = (1,1,0)/√2, bas = vers la caméra
dr, ba = Vector((1, 1, 0)).normalized(), Vector((1, -1, 0)).normalized()
x = y = 0; ligne = 0; large = float(os.environ.get('LARGE', 21)); xs = [0]
for n in noms:
    o = racines[n]; t = M[n]['taille']; B = 1.9 if os.environ.get('BRANCHE') and n in modeles.PORTS else 0; w = max((t+B)*1.42, .95)
    if n == 'grue': w = 6.5
    if x + w > large: x = 0; y += ligne; ligne = 0
    ligne = max(ligne, B*1.3 + (2.0 + t*1.35 if t > 1 else 2.3 if t == 1 else 1.4))
    o.location = dr*(x + w/2) + ba*y
    if os.environ.get('BRANCHE'):
        for k, px, pz, d in modeles.PORTS.get(n, []):
            dx, dz = {'+z': (0, 1), '-z': (0, -1), '+x': (1, 0), '-x': (-1, 0)}[d]; s = 1 if k in 'SR' else -1
            b = racines['tapis'].copy(); sc.collection.objects.link(b); b.parent = o; b.matrix_parent_inverse.identity(); b.rotation_mode = 'XYZ'
            b.location = (px + dx*.5, -(pz + dz*.5), 0); b.rotation_euler = (0, 0, math.atan2(dx*s, dz*s))
    if ANG: o.rotation_mode = 'XYZ'; o.rotation_euler.z += math.radians(ANG)
    x += w; xs.append(x); garde |= set(tout(o))
for o in list(bpy.data.objects):
    if o not in garde: bpy.data.objects.remove(o)
bpy.context.view_layer.update()
P = [o.matrix_world @ Vector(c) for o in garde if o.type == 'MESH' for c in o.bound_box]
el = math.radians(35); d = Vector((math.cos(el)/2**.5, -math.cos(el)/2**.5, math.sin(el))); up = (Vector((0, 0, 1)) - d*d.z).normalized()
r0, r1 = min(p @ dr for p in P), max(p @ dr for p in P); u0, u1 = min(p @ up for p in P), max(p @ up for p in P)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
cw, ch = (r1-r0)*1.04+.2, (u1-u0)*1.04+.2; cam.ortho_scale = max(cw, ch); cam.clip_end = 300
co.location = dr*(r0+r1)/2 + up*(u0+u1)/2 + d*80; co.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.camera = co
sc.render.resolution_x = W; sc.render.resolution_y = int(W*ch/cw)
bpy.ops.mesh.primitive_plane_add(size=300); sol = bpy.context.object; ms = bpy.data.materials.new('sol'); ms.use_nodes = True
ms.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .30, .62, 1); sol.data.materials.append(ms)
s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .12; s.color = (1, .93, .82); so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(48), 0, math.radians(8)); sc.collection.objects.link(so)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
if os.environ.get('NUIT'): s.energy = .7; s.color = (.6, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .28; ms.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.03, .05, .14, 1)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 10; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.abspath(sortie); bpy.ops.render.render(write_still=True)
