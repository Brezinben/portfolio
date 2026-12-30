"""exporter.py : cache/<finesse>/ et gestes.py → ../jeu/modeles-<finesse>.glb, écrit sans Blender, de façon atomique."""
import os, json, struct, pickle
import numpy as np
from net import M, FINESSES, FIN, COUL, LUEUR
from formes import PORTS, SORTES
from gestes import GESTES
H = os.path.dirname(os.path.abspath(__file__)); NOM = FINESSES[FIN]; OUT = f'{H}/../jeu/modeles-{NOM}.glb'
lin = lambda h: [round(((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4, 5) for i in (0, 2, 4)]
MAT = {}
for k, h in COUL.items(): MAT[k] = dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=lin(h) + [1], metallicFactor=0, roughnessFactor=.35))
for k, (h, f) in (LUEUR | {'lumiere': (COUL['lumiere'], .8)}).items():
    MAT[k] = dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=lin(h) + [1], metallicFactor=0, roughnessFactor=.35), emissiveFactor=[round(x*min(f, 1), 5) for x in lin(h)], extras=dict(lueur=f))
MAT['verre'] = dict(name='verre', alphaMode='BLEND', pbrMetallicRoughness=dict(baseColorFactor=lin('a07bff') + [.22], metallicFactor=0, roughnessFactor=.08))
noms_mat = list(MAT); g = dict(asset=dict(version='2.0', generator='Un token à la fois'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=list(MAT.values()), accessors=[], bufferViews=[], animations=[])
bin_ = bytearray(); deja = {}
def acc(a, comp, typ, cible=None, bornes=False, norme=False):
    """Une donnée identique ne s'écrit qu'une fois."""
    a = np.ascontiguousarray(a); cle = (a.tobytes(), comp, typ, norme)
    if cle in deja: return deja[cle]
    while len(bin_) % 4: bin_.append(0)
    v = dict(buffer=0, byteOffset=len(bin_), byteLength=a.nbytes); bin_.extend(a.tobytes())
    if cible: v['target'] = cible
    g['bufferViews'].append(v); x = dict(bufferView=len(g['bufferViews'])-1, componentType=comp, count=len(a), type=typ)
    if norme: x['normalized'] = True
    if bornes: x['min'], x['max'] = (np.atleast_1d(f(axis=0)).astype(float).tolist() for f in (a.min, a.max))
    g['accessors'].append(x); deja[cle] = len(g['accessors'])-1; return deja[cle]
# Un flottant arrondi à une puissance de deux finit par des zéros : brotli le range bien mieux, sans extension à décoder.
rond = lambda a, p: (np.round(np.asarray(a, float)*2**p)/2**p + 0.).astype('<f4')
def primitive(cs, piv):
    v = rond(np.concatenate([c['v'] for c in cs]) - piv, 11); n = rond(np.concatenate([c['n'] for c in cs]), 7); ao = np.round(np.concatenate([c['ao'] for c in cs])*255).astype('u1')
    o = np.cumsum([0] + [len(c['v']) for c in cs]); t = np.concatenate([c['t'] + o[i] for i, c in enumerate(cs)])
    _, u, inv = np.unique(np.column_stack([v, n, ao]), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    t = inv[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    ordre, premier = np.unique(t, return_index=True); rang = np.empty(len(u), int); suite = ordre[np.argsort(premier)]; rang[suite] = np.arange(len(suite)); u = u[suite]; t = rang[t]
    c4 = np.column_stack([ao[u]]*3 + [np.full(len(u), 255)]).astype('u1')
    return dict(attributes=dict(POSITION=acc(v[u], 5126, 'VEC3', 34962, True), NORMAL=acc(n[u], 5126, 'VEC3', 34962), COLOR_0=acc(c4, 5121, 'VEC4', 34962, norme=True)),
                indices=acc(t.ravel().astype('<u2' if len(u) < 65536 else '<u4'), 5123 if len(u) < 65536 else 5125, 'SCALAR', 34963), material=noms_mat.index(cs[0]['mat']))
rang, place = {}, {}
for nom, m in M.items():
    for n in pickle.load(open(f'{H}/cache/{NOM}/{nom}.pkl', 'rb')):
        x = dict(name=n['name']); cs = n['chunks']; par = n['parent']
        if cs: g['meshes'].append(dict(name=n['name'], primitives=[primitive([c for c in cs if c['mat'] == k], n['piv']) for k in dict.fromkeys(c['mat'] for c in cs)])); x['mesh'] = len(g['meshes'])-1
        p = n['piv'] - (place[par] if par else 0); i = len(g['nodes']); rang[n['name']] = i; place[n['name']] = n['piv']
        if np.abs(p).max() > 1e-9: x['translation'] = np.round(p, 5).tolist()
        g['nodes'].append(x)
        if par: g['nodes'][rang[par]].setdefault('children', []).append(i)
        else:
            g['scenes'][0]['nodes'].append(i); x['extras'] = dict(taille=m['taille'])
            if nom in PORTS: x['extras']['ports'] = [dict(sorte=SORTES[k], x=a, z=b, sens=d, echelle=.75 if k == 'P' else 1) for k, a, b, d in PORTS[nom]]
def quat(r):
    (cx, cy, cz), (sx, sy, sz) = np.cos(r/2).T, np.sin(r/2).T        # ordre XYZ, celui de three
    return np.stack([sx*cy*cz + cx*sy*sz, cx*sy*cz - sx*cy*sz, cx*cy*sz + sx*sy*cz, cx*cy*cz - sx*sy*sz], 1)
def alleger(t, a, tol):
    """Garde les seules clés utiles : une interpolation droite reste à moins de tol de la courbe."""
    garde = {0, len(t)-1}; pile = [(0, len(t)-1)]
    while pile:
        i, j = pile.pop()
        if j - i < 2: continue
        k = np.arange(i+1, j); w = ((t[k] - t[i])/(t[j] - t[i]))[:, None]; e = np.abs(a[k] - (a[i]*(1-w) + a[j]*w)).max(1); q = int(e.argmax())
        if e[q] > tol: garde.add(i+1+q); pile += [(i, i+1+q), (i+1+q, j)]
    return sorted(garde)
for nom, q in GESTES.items():
    ch, sa = [], []
    for noeud, pistes in q.n.items():
        base = np.array(g['nodes'][rang[noeud]].get('translation', [0, 0, 0]))
        for k, chemin, tol in (('t', 'translation', .0015), ('r', 'rotation', .0015), ('s', 'scale', .003)):
            a = pistes[k]
            if np.abs(a - (1 if k == 's' else 0)).max() < 1e-4: continue
            a = a + base if k == 't' else quat(a) if k == 'r' else a; i = alleger(q.t, a, tol)
            sa.append(dict(input=acc(q.t[i].astype('<f4'), 5126, 'SCALAR', bornes=True), output=acc(rond(a[i], 12), 5126, 'VEC4' if k == 'r' else 'VEC3'))); ch.append(dict(sampler=len(sa)-1, target=dict(node=rang[noeud], path=chemin)))
    g['animations'].append(dict(name=nom, channels=ch, samplers=sa, extras=dict(duree=q.T, boucle=q.boucle)))
while len(bin_) % 4: bin_.append(0)
g['buffers'] = [dict(byteLength=len(bin_))]; j = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4)
with open(OUT + '.tmp', 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bin_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
os.replace(OUT + '.tmp', OUT); print(NOM, round(os.path.getsize(OUT)/1e3), 'Ko', len(g['nodes']), 'nœuds', len(g['animations']), 'gestes')
