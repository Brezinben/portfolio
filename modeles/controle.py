"""controle.py : le contrat, lu dans le GLB livré, sans Blender. Une finesse à la fois, puis la comparaison avec les autres."""
import json, struct, sys, os
import numpy as np
from net import M, FINESSES, FIN, COUL, LUEUR
from formes import PORTS, SORTES
D = os.path.dirname(os.path.abspath(__file__)) + '/../jeu/'; NOM = FINESSES[FIN]
def lire(nom):
    b = open(f'{D}modeles-{nom}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20+n]), b[28+n:], len(b)
g, bin_, poids = lire(NOM); err = []
T = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}; K = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; k = K[a['type']]
    return np.frombuffer(bin_, T[a['componentType']], a['count']*k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
N = g['nodes']; mats = [m['name'] for m in g['materials']]; R = {N[i]['name']: i for i in g['scenes'][0]['nodes']}; noms = [x['name'] for x in N]
FLUX = ('tapis', 'virage-g', 'virage-d', 'pont'); UN = ('separateur', 'trieur', 'copieur', 'nand', 'non', 'memoire', 'source', 'cible')
DEUX = ('puits', 'decoupeur', 'boussole', 'projecteur', 'cerveau', 'agent', 'maquette', 'grue'); TROIS = ('coeur', 'oeil'); PORT = ('port-entree', 'port-sortie', 'port-rejet', 'port-ferme')
OBJETS = ('donnee', 'morceau', 'vecteur', 'idee', 'reponse', 'action', 'monde', 'vrai', 'faux'); DECOR = ('arbre', 'buisson', 'rocher', 'nuage', 'fleur', 'lampadaire', 'slime', 'velo')
TOUS = FLUX + UN + DEUX + TROIS + PORT + OBJETS + DECOR
if set(R) != set(TOUS): err.append(f'racines {set(R) ^ set(TOUS)}')
if set(mats) != set(COUL) | set(LUEUR) | {'verre'}: err.append(f'matériaux {mats}')
if len(set(noms)) != len(noms): err.append('deux nœuds portent le même nom')
for k in ('skins', 'textures', 'images', 'extensionsRequired'):
    if g.get(k): err.append(k)
LIM = dict(zip(('flux', 'un', 'deux', 'trois', 'objet', 'decor'), ((160, 400, 1100, 1500, 160, 220), (260, 900, 2200, 2900, 330, 400), (520, 4200, 8800, 14500, 1500, 1200))[FIN]))
def parcours(i, o, racine):
    x = N[i]; o = o + np.array(x.get('translation', [0, 0, 0])); pts, tri = [], 0
    if 'rotation' in x or 'scale' in x: err.append(f"{x['name']} : rotation ou échelle au repos")
    if x['name'] != racine and not x['name'].startswith(racine + '-'): err.append(f"{x['name']} : nom hors de {racine}")
    if 'mesh' in x:
        for p in g['meshes'][x['mesh']]['primitives']:
            A = p['attributes']; v = acc(A['POSITION']); idx = acc(p['indices']).reshape(-1, 3); tri += len(idx); pts.append(v + o); c = acc(A['COLOR_0'])
            if not np.array_equal(c[:, 0], c[:, 1]): err.append(f"{x['name']} : COLOR_0 coloré")
            fn = np.cross(v[idx[:, 1]]-v[idx[:, 0]], v[idx[:, 2]]-v[idx[:, 0]]); s = (fn * acc(A['NORMAL'])[idx].mean(1)).sum(1)
            if (s < 0).mean() > .04: err.append(f"{x['name']} {mats[p['material']]} : {(s<0).mean():.0%} de faces à l'envers")
    for c in x.get('children', []): q, t = parcours(c, o, racine); pts += q; tri += t
    return pts, tri
def sommets(i, mat): return np.concatenate([acc(p['attributes']['POSITION']) for p in g['meshes'][N[i]['mesh']]['primitives'] if mats[p['material']] == mat] or [np.zeros((0, 3))])
def ouvertures(nom):
    """Chaque port a une vraie ouverture : un fond noir et un cadre, centrés, qui touchent le bord de la case."""
    lu = N[R[nom]]['extras']['ports']; s = M[nom]['taille']
    if [(p['sorte'], p['x'], p['z'], p['sens']) for p in lu] != [(SORTES[k], x, z, d) for k, x, z, d in PORTS[nom]]: err.append(f'{nom} : ports du fichier différents')
    q = np.concatenate([c.f[0] for n in M[nom]['nodes'] if not n.libre for c in n.chunks if not hasattr(c, 'port')]); q = q[q[:, 1] < 2.4]; e = abs(q[:, [0, 2]]).max()
    if e > s/2 - .095: err.append(f'{nom} : corps à {s/2 - e:.3f} du bord')
    cadre = np.concatenate([c.f[0] for c in M[nom]['nodes'][0].chunks if hasattr(c, 'port') and c.mat != 'nuit']); noir = sommets(R[nom], 'nuit')
    for p in lu:
        n = np.array({'+z': (0, 1), '-z': (0, -1), '+x': (1, 0), '-x': (-1, 0)}[p['sens']]); w = f"{nom} {p['sorte']} {p['x'], p['z']}"
        if abs(np.array([p['x'], p['z']]) @ n - s/2) > 1e-6: err.append(w + ' : hors du bord')
        for quoi, v in (('cadre', cadre), ('fond', noir)):
            q = v[:, [0, 2]] - (p['x'], p['z']); a, u = q @ n, q @ np.array([-n[1], n[0]]); m = (abs(u) < .46) & (a > -.12) & (v[:, 1] < .7)
            if m.sum() < 4: err.append(f'{w} : sans {quoi}'); continue
            if abs(u[m].max() + u[m].min()) > .04: err.append(f'{w} : {quoi} décentré')
            if not -.02 < a[m].max() < .02: err.append(f'{w} : {quoi} à {a[m].max():.2f} du bord')
def gestes():
    """Un geste part du repos et y revient, sur les nœuds de son propre modèle."""
    for a in g['animations']:
        duree = a['extras']['duree']; nom = a['name']
        if nom not in R: err.append(f'geste {nom} sans modèle')
        for c in a['channels']:
            s = a['samplers'][c['sampler']]; t, v = acc(s['input'])[:, 0], acc(s['output']); x = N[c['target']['node']]; k = c['target']['path']
            repos = np.array(dict(translation=x.get('translation', [0, 0, 0]), rotation=[0, 0, 0, 1], scale=[1, 1, 1])[k]); ecart = lambda q: abs(abs(q) - abs(repos)).max() if k == 'rotation' else abs(q - repos).max()
            if not x['name'].startswith(nom + '-'): err.append(f"geste {nom} : touche {x['name']}")
            if t[0] != 0 or abs(t[-1] - duree) > .02 or (np.diff(t) <= 0).any(): err.append(f"geste {nom} {x['name']} : temps {t[0]}–{t[-1]}")
            if not np.isfinite(v).all(): err.append(f"geste {nom} : nombre invalide")
            if ecart(v[0]) > .002 or ecart(v[-1]) > .002: err.append(f"geste {nom} {x['name']} {k} : ne revient pas au repos ({ecart(v[-1]):.3f})")
total = 0
for nom in PORTS: ouvertures(nom)
for nom in TOUS:
    if nom not in R: continue
    q, tri = parcours(R[nom], np.zeros(3), nom); q = np.concatenate(q); s = M[nom]['taille']; total += tri
    fam = 'flux' if nom in FLUX else 'un' if nom in UN + PORT else 'deux' if nom in DEUX else 'trois' if nom in TROIS else 'objet' if nom in OBJETS else 'decor'
    if tri > LIM[fam]: err.append(f'{nom} : {tri} triangles > {LIM[fam]}')
    zone = q[(q[:, 1] < 2.4) & (q[:, 2] < 3)] if nom == 'grue' else q; e = abs(zone[:, [0, 2]]).max()
    if e > s/2 + .01 and nom not in PORT: err.append(f'{nom} : emprise {e:.3f}')
    if abs(q[:, 1].min()) > .02 and nom not in PORT: err.append(f'{nom} : base à {q[:, 1].min():.3f}')
gestes()
for autre in FINESSES:                # les finesses s'échangent en cours de partie : même squelette, mêmes gestes
    if autre == NOM or not os.path.exists(f'{D}modeles-{autre}.glb'): continue
    h, _, _ = lire(autre); sq = lambda g: [(x['name'], x.get('translation'), x.get('children'), x.get('extras')) for x in g['nodes']]
    if sq(g) != sq(h): err.append(f'{autre} : squelette différent')
    if [a['name'] for a in g['animations']] != [a['name'] for a in h['animations']]: err.append(f'{autre} : gestes différents')
print(f'{NOM} : {total} triangles, {poids/1e3:.0f} Ko'); print('\n'.join(['ÉCARTS :'] + err) if err else 'CONTRAT TENU'); sys.exit(bool(err))
