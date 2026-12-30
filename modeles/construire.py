"""construire.py [noms…] : calcule l'occlusion des modèles de formes.py et les écrit dans cache/<finesse>/."""
import sys, os, pickle
import numpy as np
from net import M, V, unit, FINESSES, FIN
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import formes
H = os.path.dirname(os.path.abspath(__file__)); K = 160
i = np.arange(K); u = (i + .5) / K; ph = i * 2.399963
D = np.stack([np.sqrt(u)*np.cos(ph), np.sqrt(u)*np.sin(ph), np.sqrt(1 - u)], -1)

def occlusion(nodes, L):
    for n in nodes:
        if not n['chunks']: continue
        src = [n] if n['libre'] else [m for m in nodes if not m['libre']]; VV, TT, o = [], [], 0
        # le verre laisse passer la lumière, et la lave bouge : ni l'un ni l'autre ne fait d'ombre fixe
        for c in (c for s in src if not s['name'].startswith(('projecteur-lave', 'projecteur-verre')) or s is n for c in s['chunks']): VV.append(c['v']); TT.append(c['t'] + o); o += len(c['v'])
        VV, TT = np.concatenate(VV), np.concatenate(TT); bvh = BVHTree.FromPolygons(VV.tolist(), TT.tolist())
        for c in n['chunks']:
            if c['fixe'] is not None: c['ao'] = np.full(len(c['v']), float(c['fixe'])); continue
            ao = np.full(len(c['v']), np.nan)
            for j, (p, nn) in enumerate(zip(c['v'], c['n'])):
                x = unit(np.cross(V(0, 1, 0) if abs(nn[1]) < .9 else V(1, 0, 0), nn)); W = D @ np.stack([x, np.cross(nn, x), nn])
                og = p + nn * L * .03; vo = Vector(og); s = dos = 0
                for w in W:
                    _, m, _, dd = bvh.ray_cast(vo, Vector(w), L)
                    if dd is None: dd = L
                    elif m @ Vector(w) > 0: dos += 1
                    if w[1] < -1e-3: dd = min(dd, max(og[1], 0) / -w[1])
                    s += 1 - dd / L
                if dos < K * .3: ao[j] = 1 - s / K        # sinon le sommet est enfoui dans une autre masse
            # un sommet enfoui prend la valeur moyenne : pas de tache sombre sur une grande face
            ao[np.isnan(ao)] = np.nanmean(ao) if np.isfinite(ao).any() else 1
            c['ao'] = .45 + .55 * np.clip(ao * 1.12, 0, 1)

D_ = f'{H}/cache/{FINESSES[FIN]}'; os.makedirs(D_, exist_ok=True)
for name in sys.argv[1:] or M:
    m = M[name]
    nodes = [dict(name=n.name, parent=n.parent, piv=n.piv, libre=n.libre, chunks=[dict(mat=c.mat, v=c.f[0], n=c.f[1], t=c.f[2], fixe=c.ao) for c in n.chunks]) for n in m['nodes']]
    occlusion(nodes, .25 if m['taille'] < .6 else .7)
    pickle.dump(nodes, open(f'{D_}/{name}.pkl', 'wb'))
    print(name, sum(len(c['t']) for n in nodes for c in n['chunks']), 'tri', flush=True)
