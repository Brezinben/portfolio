"""Contrôle du contrat sur le GLB livré, lu sans Blender."""
import json, struct, sys, os
import numpy as np
from net import M
import formes as modeles
F = os.path.dirname(os.path.abspath(__file__)) + '/../jeu/modeles.glb'
b = open(F, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20+n]); bin_ = b[28+n:]
T = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}; K = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; k = K[a['type']]
    return np.frombuffer(bin_, T[a['componentType']], a['count']*k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
N = g['nodes']; err = []; mats = [m['name'] for m in g['materials']]
R = {N[i]['name']: i for i in g['scenes'][0]['nodes']}
ATT = dict(trieur=['volet'], non=['bascule'], puits=['pompe'], decoupeur=['lame'], boussole=['aiguille'], projecteur=['lampe'], cerveau=['cerveau-mou'], agent=['tete', 'bras-g', 'bras-d'], maquette=['globe'], grue=['fleche', 'crochet'], coeur=['noyau', 'poids'], tapis=['fleches'], pont=['fleches'], **{'virage-g': ['fleches'], 'virage-d': ['fleches']}, oeil=['iris'], lampadaire=['lumiere'])
NOMS = 'tapis virage-g virage-d separateur trieur pont copieur nand non memoire source cible puits decoupeur boussole projecteur cerveau agent maquette grue coeur oeil donnee morceau vecteur idee reponse action monde vrai faux arbre buisson rocher nuage fleur lampadaire slime velo'.split()
if set(R) != set(NOMS): err.append(f'racines {set(R) ^ set(NOMS)}')
if set(mats) != {'creme', 'bleu', 'ambre', 'corail', 'menthe', 'violet', 'nuit', 'lumiere'}: err.append(f'matériaux {mats}')
for k in ('animations', 'textures', 'images'):
    if g.get(k): err.append(k)
def parcours(i, o):
    x = N[i]; o = o + np.array(x.get('translation', [0, 0, 0]))
    if 'rotation' in x or 'scale' in x: err.append(f"{x['name']} : rotation ou échelle")
    pts, tri = [], 0; noms = [x['name']]
    if 'mesh' in x:
        for p in g['meshes'][x['mesh']]['primitives']:
            A = p['attributes']; v = acc(A['POSITION']); idx = acc(p['indices']).reshape(-1, 3); tri += len(idx); pts.append(v + o)
            if 'COLOR_0' not in A: err.append(f"{x['name']} sans COLOR_0")
            else:
                c = acc(A['COLOR_0'])
                if not np.array_equal(c[:, 0], c[:, 1]): err.append(f"{x['name']} COLOR_0 coloré")
            if 'TEXCOORD_0' in A: err.append(f"{x['name']} UV")
            fn = np.cross(v[idx[:, 1]]-v[idx[:, 0]], v[idx[:, 2]]-v[idx[:, 0]]); s = (fn * acc(A['NORMAL'])[idx].mean(1)).sum(1)
            if (s < 0).mean() > .04: err.append(f"{x['name']} {mats[p['material']]} : {(s<0).mean():.0%} de faces à l'envers")
    for c in x.get('children', []):
        q, t, m = parcours(c, o); pts += q; tri += t; noms += m
    return pts, tri, noms
total = 0
def sommets(i, o, mat):
    return np.concatenate([acc(p['attributes']['POSITION']) + o for p in g['meshes'][N[i]['mesh']]['primitives'] if mats[p['material']] == mat] or [np.zeros((0, 3))])
def vide(nom):
    """0,10 de vide entre le corps et le bord hors des ports, et un pied nuit de 0,06 à 0,07 (la grue a ses propres pieds)."""
    if nom not in modeles.PORTS: return
    q = np.concatenate([c.f[0] for n in M[nom]['nodes'] if not n.libre for c in n.chunks if not hasattr(c, 'port')]); q = q[q[:, 1] < 2.4]   # lu dans formes.py : le GLB ne distingue plus les ports du corps
    e = abs(q[:, [0, 2]]).max(); s = M[nom]['taille']
    if e > s/2 - .095: err.append(f'{nom} : corps à {s/2 - e:.3f} du bord')
    h = sommets(R[nom], 0, 'nuit')[:, 1]
    if nom not in ('grue',) and not ((h > .055) & (h < .245)).any(): err.append(f'{nom} : sans pied nuit')
def branchements(nom):
    """Chaque port a sa couleur, son centre, sa largeur, et touche le bord ; rien d'autre de menthe ou d'ambre au sol."""
    pris = {}; vide(nom)
    for k, x, z, d in modeles.PORTS.get(nom, []):
        mat = {'E': 'menthe', 'P': 'menthe', 'S': 'ambre', 'R': 'corail'}[k]; v = sommets(R[nom], 0, mat)
        n = np.array({'+z': (0, 1), '-z': (0, -1), '+x': (1, 0), '-x': (-1, 0)}[d]); q = v[:, [0, 2]] - (x, z); s = q @ n; u = q @ np.array([-n[1], n[0]])
        prof, lar = (.36, .3) if k == 'P' else (.42, .44); m = (abs(u) < lar) & (s > -prof) & (v[:, 1] < .95)
        pris[mat] = pris.get(mat, np.zeros(len(v), bool)) | m
        if m.sum() < 12: err.append(f'{nom} port {k}{x, z} absent'); continue
        c, L, b = (u[m].max() + u[m].min())/2, np.ptp(u[m]), s[m].max()
        if abs(c) > .03: err.append(f'{nom} port {k}{x, z} décentré de {c:.2f}')
        if not (.5 if k == 'P' else .68) < L < .86: err.append(f'{nom} port {k}{x, z} largeur {L:.2f}')
        if not -.06 < b < .03: err.append(f'{nom} port {k}{x, z} à {b:.2f} du bord')
        h = sommets(R[nom], 0, 'nuit'); q = h[:, [0, 2]] - (x, z)
        if ((abs(q @ np.array([-n[1], n[0]])) < .3) & (q @ n > -.4)).sum() < 6: err.append(f'{nom} port {k}{x, z} sans marque nuit')
    if nom in modeles.PORTS and nom != 'grue':
        for mat in ('menthe', 'ambre'):
            v = sommets(R[nom], 0, mat); m = (v[:, 1] < .5) & ~pris.get(mat, np.zeros(len(v), bool))
            if m.any(): err.append(f'{nom} : {m.sum()} sommets {mat} au sol hors port')
for nom in NOMS:
    if nom not in R: continue
    branchements(nom)
    q, tri, noms = parcours(R[nom], np.zeros(3)); q = np.concatenate(q); s = M[nom]['taille']; total += tri
    lim = 200 if s < .6 else 2400 if s == 3 else 1800 if s == 2 else 350 if NOMS.index(nom) >= NOMS.index('arbre') else 250 if nom in ('tapis', 'virage-g', 'virage-d', 'pont') else 700
    if tri > lim: err.append(f'{nom} : {tri} triangles > {lim}')
    if set(noms[1:]) != set(ATT.get(nom, [])): err.append(f'{nom} enfants {noms[1:]}')
    zone = q[q[:, 1] < 2.4] if nom == 'grue' else q
    if nom == 'grue': zone = zone[zone[:, 2] < 3]
    e = abs(zone[:, [0, 2]]).max(); plein = nom in ('tapis', 'virage-g', 'virage-d', 'separateur', 'trieur', 'pont', 'copieur', 'nand', 'non', 'memoire', 'source', 'cible')
    if e > s/2 + (.01 if nom in modeles.PORTS or plein or s < .6 else -.04): err.append(f'{nom} : emprise {e:.3f}')
    if abs(q[:, 1].min()) > .02: err.append(f'{nom} : base à {q[:,1].min():.3f}')
    print(f"{nom:12} {tri:5} tri  x±{abs(q[:,0]).max():.2f} z[{q[:,2].min():.2f},{q[:,2].max():.2f}] h {q[:,1].max():.2f}  {' '.join(noms[1:])}")
print(total, 'triangles', len(b)/1e6, 'Mo'); print('\n'.join(['ÉCARTS :'] + err) if err else 'CONTRAT TENU')
