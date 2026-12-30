"""Volumes francs à petit chanfrein. Repère glTF : Y en haut, sortie vers +Z.
Une forme est un triplet (sommets, normales, triangles). Chaque sommet garde la normale de sa grande face."""
import os
import bpy  # rend mathutils importable
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

# Une même forme se construit en trois finesses. Seul le nombre de facettes change : noms, pivots et gestes restent.
FINESSES = ('leger', 'moyen', 'fin'); FIN = FINESSES.index(os.environ.get('FINESSE', 'moyen')); ARC = (1, 1, 3)[FIN]
def seg(n, mini=3): return max(mini, round(n * (.6, 1, 2)[FIN]))
COUL = dict(creme='eef2ff', bleu='3b7bff', ambre='ffc247', corail='ff5d6c', menthe='2ee6b0', violet='a07bff', nuit='1a1f4a', lumiere='ffd98a')
# Une lueur porte la teinte de l'objet et sa force. La force suit la rareté de l'objet.
LUEUR = {'lueur-donnee': ('9fd0ff', .35), 'lueur-jeton': ('ffc247', .4), 'lueur-vecteur': ('b48cff', .6), 'lueur-idee': ('ffd98a', .8), 'lueur-reponse': ('ff7fb8', .9),
         'lueur-action': ('3fe0ff', 1.), 'lueur-monde': ('3fe6c0', 1.2), 'lueur-oui': ('2ee6b0', .7), 'lueur-non': ('ff5d6c', .5)}
V = lambda *a: np.array(a, float)
def unit(a):
    a = np.asarray(a, float); return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)

def plus(*fs):
    v, n, t, o = [], [], [], 0
    for a, b, c in fs: v.append(a); n.append(b); t.append(np.asarray(c, int).reshape(-1, 3) + o); o += len(a)
    return np.concatenate(v), np.concatenate(n), np.concatenate(t)
def nettoie(v, n, t):
    """Retire les triangles plats et oriente les autres selon les normales."""
    v, n, t = np.asarray(v, float), unit(n), np.asarray(t, int).reshape(-1, 3)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); ok = np.linalg.norm(f, axis=1) > 1e-7; t, f = t[ok], f[ok]
    env = (f * n[t].mean(1)).sum(1) < 0; t[env] = t[env][:, ::-1]
    u, inv = np.unique(t, return_inverse=True); return v[u], n[u], inv.reshape(-1, 3)
def bouge(f, d): return f[0] + V(*d), f[1], f[2]
def tourne(f, axe, deg, piv=(0, 0, 0)):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); piv = V(*piv)
    R = np.array({'x': [[1,0,0],[0,c,-s],[0,s,c]], 'y': [[c,0,s],[0,1,0],[-s,0,c]], 'z': [[c,-s,0],[s,c,0],[0,0,1]]}[axe])
    return (f[0] - piv) @ R.T + piv, f[1] @ R.T, f[2]
def miroir(f): return f[0] * V(-1, 1, 1), f[1] * V(-1, 1, 1), f[2][:, ::-1]
def deux(f): return plus(f, miroir(f))

def _strie(a, b, na, nb, qa, k):
    """Points d'un arrondi entre deux faces : Bézier quadratique de a vers b, contrôle qa."""
    s = np.linspace(0, 1, k+1)[:, None]; return (1-s)**2*a + 2*s*(1-s)*qa + s*s*b, unit((1-s)*na + s*nb)
def hexa(P, c=.04, sans=()):
    """Bloc à huit coins (bits x, y, z), chanfrein c, arrondi en finesse « fin ». sans : faces omises, par exemple ('-y',)."""
    P = np.asarray(P, float); c = 0 if FIN == 0 and c < .04 else c; fs = []; bit = lambda i, a: i >> a & 1
    tu = lambda i, a: '-+'[bit(i, a)] + 'xyz'[a] in sans
    ret = lambda i, a: V(0, 0, 0) if tu(i, a) or not c else min(c, np.linalg.norm(P[i ^ 1 << a] - P[i])*.45)*unit(P[i ^ 1 << a] - P[i])
    R = [[ret(i, a) for a in range(3)] for i in range(8)]; p, n = {}, {}
    # Une grande face se découpe : l'occlusion par sommet y devient visible. Même compte sur les arêtes parallèles, donc aucune fente.
    G = [int(np.clip(np.ceil(max(np.linalg.norm(P[i | 1 << a] - P[i]) for i in range(8) if not bit(i, a))/.3), 1, 3)) if FIN == 2 else 1 for a in range(3)]
    for i in range(8):
        for a in range(3):
            b, d = (a+1) % 3, (a+2) % 3; m = np.cross(P[i ^ 1 << b] - P[i], P[i ^ 1 << d] - P[i])
            p[i, a] = P[i] + R[i][b] + R[i][d]; n[i, a] = unit(m * (1 if bit(i, b) == bit(i, d) else -1) * (1 if bit(i, a) else -1))
    def nappe(A, B, na, nb):
        """Quadrillage entre deux rangées de points."""
        k = len(A); return nettoie(np.concatenate([A, B]), np.concatenate([na, nb]), [t for j in range(k-1) for t in ([j, j+1, k+j+1], [j, k+j+1, k+j])])
    for a in range(3):
        b, d = (a+1) % 3, (a+2) % 3
        for s in (0, 1):
            o = s << a
            if tu(o, a): continue
            u = np.linspace(0, 1, G[b]+1)[:, None]; w = np.linspace(0, 1, G[d]+1); q = [o, o | 1 << b, o | 1 << d, o | 1 << b | 1 << d]
            L = lambda D, x: (1-x)*((1-u)*D[q[0], a] + u*D[q[1], a]) + x*((1-u)*D[q[2], a] + u*D[q[3], a])
            for x, y in zip(w, w[1:]): fs.append(nappe(L(p, x), L(p, y), unit(L(n, x)), unit(L(n, y))))
        if not c: continue
        for i in range(8):                     # arêtes parallèles à a
            if bit(i, a) or tu(i, b) or tu(i, d): continue
            j = i | 1 << a; A, na = _strie(p[i, b], p[i, d], n[i, b], n[i, d], P[i] + R[i][a], ARC); B, nb = _strie(p[j, b], p[j, d], n[j, b], n[j, d], P[j] + R[j][a], ARC)
            x = np.linspace(0, 1, G[a]+1)
            for y, z in zip(x, x[1:]): fs.append(nappe((1-y)*A + y*B, (1-z)*A + z*B, unit((1-y)*na + y*nb), unit((1-z)*na + z*nb)))
    if c:
        for i in range(8):                     # coins : triangle de Bézier
            if any(tu(i, a) for a in range(3)): continue
            k = ARC; vs, ns, ix = [], [], {}
            for x in range(k+1):
                for y in range(k+1-x):
                    u, v, w = x/k, y/k, (k-x-y)/k; ix[x, y] = len(vs)
                    vs.append(u*u*p[i, 0] + v*v*p[i, 1] + w*w*p[i, 2] + 2*u*v*(P[i]+R[i][2]) + 2*v*w*(P[i]+R[i][0]) + 2*w*u*(P[i]+R[i][1])); ns.append(u*n[i, 0] + v*n[i, 1] + w*n[i, 2])
            fs.append(nettoie(vs, ns, [t for x in range(k) for y in range(k-x) for t in ([[ix[x, y], ix[x+1, y], ix[x, y+1]]] + ([[ix[x+1, y], ix[x+1, y+1], ix[x, y+1]]] if x+y < k-1 else []))]))
    return plus(*fs)
def des(c):
    """Tirage lié à la place de la pièce : les trois finesses reçoivent la même maladresse."""
    return np.random.default_rng([int(abs(x)*1000) + 1 for x in np.ravel(c)])
def boite(c, h, r=.04, haut=1., gauche=0., sans=()):
    """haut : rétrécit le dessus. gauche : maladresse des coins, en unités."""
    c, h = V(*c), V(*h); hx, hz = haut if np.ndim(haut) else (haut, haut); P = []; g = des(c)
    for i in range(8):
        s = V(*[1 if i >> a & 1 else -1 for a in range(3)]); q = s * h
        if s[1] > 0: q = q * V(hx, 1, hz)
        P.append(c + q + g.uniform(-gauche, gauche, 3) * V(1, .5 if s[1] > 0 else 0, 1))
    return hexa(P, r, sans)
def plein(c, r, haut=1., gauche=0., ch=.04):
    """Bloc posé au sol : centre au sol, demi-largeurs et hauteur."""
    return boite((c[0], c[1] + r[1]/2, c[2]), (r[0], r[1]/2, r[2]), ch, haut, gauche, ('-y',))

def tour(profil, n=12, c=(0, 0, 0), axe='y', gauche=0., lisse=False, phase=.5, normales=None):
    """Tour de potier : profil (rayon, hauteur) de bas en haut. normales : une par point du profil, sinon calculées."""
    n = seg(n, 5); p = np.array(profil, float); d = np.diff(p, axis=0); L = np.linalg.norm(d, axis=1); m = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(L, 1e-9)[:, None]
    nn = []
    for i in range(len(p)):
        a, b = i-1, i
        if a < 0: nn.append(m[0])
        elif b >= len(m): nn.append(m[-1])
        else: nn.append(m[a]*L[a] + m[b]*L[b] if lisse else m[a] if L[a] > L[b] else m[b])
    nn = unit(nn if normales is None else normales); th = (np.arange(n) + phase) * 2*np.pi/n
    k = 1 + np.interp(th, np.arange(9)*np.pi/4, np.resize(des(c).uniform(-gauche, gauche, 8), 9), period=2*np.pi)
    C, S = np.cos(th), np.sin(th); vs, ns, ts = [], [], []
    for (r, y), (a, b) in zip(p, nn):
        vs.append(np.stack([r*k*C, np.full(n, y), r*k*S], 1)); ns.append(np.stack([a*C, np.full(n, b), a*S], 1))
    for i in range(len(p)-1):
        for j in range(n):
            a, b = i*n + j, i*n + (j+1) % n; ts += [[a, b, b+n], [a, b+n, a+n]]
    f = nettoie(np.concatenate(vs), np.concatenate(ns), ts)
    if axe == 'z': f = tourne(f, 'x', 90)
    if axe == 'x': f = tourne(f, 'z', -90)
    return bouge(f, c)
def cyl(c, R, h, n=12, r=.04, axe='y', R2=None, fond=False, **k):
    """Cylindre chanfreiné centré en c, demi-hauteur h. R en bas, R2 en haut."""
    R2 = R if R2 is None else R2; cote = unit(V(2*h, R - R2)); a = np.linspace(0, np.pi/2, ARC+1); r = 0 if FIN == 0 and r < .03 else r
    coin = lambda y, s: [((y + r*(np.cos(t)-1), s*(h - r + r*np.sin(t))), unit(np.cos(t)*cote + np.sin(t)*V(0, s))) for t in a]
    p = ([((0, -h), V(0, -1))] + coin(R, -1)[::-1] if fond else [((R, -h), cote)]) + coin(R2, 1) + [((0, h), V(0, 1))]
    return tour([q[0] for q in p], n, c, axe, normales=[q[1] for q in p], **k)
def boule(c, r, n=12, m=7, ferme=True, **k):
    r = V(*r) if np.ndim(r) else V(r, r, r); a = np.linspace(-np.pi/2, np.pi/2, seg(m, 4)+1)
    f = tour(np.stack([np.cos(a), np.sin(a)], 1), n, lisse=True, **k); return f[0]*r + V(*c), unit(f[0]/r), f[2]
def anneau(c, R, r, n=14, m=5, axe='y'):
    m = seg(m, 4); a = np.arange(m+1) * 2*np.pi/m + np.pi/m; f = tour(np.stack([R + r*np.cos(a), r*np.sin(a)], 1), n)
    w = unit(f[0]*V(1, 0, 1)) * R; f = nettoie(f[0], f[0] - w, f[2])
    if axe == 'z': f = tourne(f, 'x', 90)
    if axe == 'x': f = tourne(f, 'z', -90)
    return bouge(f, c)
def barre(pts, r, m=6, r2=None, bouts=True):
    """Barre ou membre : section régulière à m côtés le long d'une ligne brisée. m=4 donne une poutre."""
    p = np.array(pts, float); k = len(p); m = m if m == 4 else seg(m); r2 = r if r2 is None else r2; T = unit(np.gradient(p, axis=0)) if k > 2 else unit(np.repeat(p[1:]-p[:1], 2, 0))
    u = np.cross(T[0], V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0)); vs, ns, ts = [], [], []
    for i in range(k):
        u = unit(u - T[i]*(u @ T[i])); w = np.cross(T[i], u); a = (np.arange(m) + .5) * 2*np.pi/m
        d = np.cos(a)[:, None]*u + np.sin(a)[:, None]*w; vs.append(p[i] + (r + (r2-r)*i/(k-1))*d); ns.append(d)
    if m == 4:                      # poutre : faces planes
        fs = []
        for j in range(4):
            a, b = [x[j] for x in vs], [x[(j+1) % 4] for x in vs]; n = [unit(ns[i][j] + ns[i][(j+1) % 4]) for i in range(k)]
            fs.append(nettoie(a + b, n + n, [t for i in range(k-1) for t in ([i, i+1, k+i+1], [i, k+i+1, k+i])]))
        f = plus(*fs)
    else: f = nettoie(np.concatenate(vs), np.concatenate(ns), [t for i in range(k-1) for j in range(m) for t in ([i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m], [i*m+j, (i+1)*m+(j+1) % m, (i+1)*m+j])])
    if bouts:
        for i, s in ((0, -1), (k-1, 1)): f = plus(f, nettoie(vs[i], np.repeat([s*T[i]], m, 0), [[0, j, j+1] for j in range(1, m-1)]))
    return f
def decoupe(poly, h, c=.02, dos=False):
    """Papier épais : contour (x, z) extrudé de y=0 à y=h, dessus chanfreiné."""
    p = np.array(poly, float); n = len(p); x, z = p.T; c = 0 if FIN == 0 else c
    if (x*np.roll(z, -1) - np.roll(x, -1)*z).sum() < 0: p = p[::-1]
    e = unit(np.roll(p, -1, 0) - p); no = np.stack([e[:, 1], -e[:, 0]], 1); a = np.roll(no, 1, 0); g = (a + no) / np.maximum(1 + (a*no).sum(1), .35)[:, None]; q = p - g*c
    tri = [[t[0], t[1], t[2]] for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in q]])]
    h3 = lambda q, y: np.column_stack([q[:, 0], np.full(n, y), q[:, 1]])
    fs = [nettoie(h3(q, h), np.repeat([[0, 1, 0]], n, 0), tri)]
    if dos: fs.append(nettoie(h3(q, 0), np.repeat([[0, -1, 0]], n, 0), tri))
    N3 = np.column_stack([no[:, 0], np.zeros(n), no[:, 1]]); r = np.roll(np.arange(n), -1); quad = [t for i in range(n) for t in ([i, n+i, 2*n+i], [i, 2*n+i, 3*n+i])]
    B, T = h3(p, c if dos else 0), h3(p, h-c); fs.append(nettoie(np.concatenate([B, B[r], T[r], T]), np.concatenate([N3]*4), quad))
    up = np.repeat([[0, 1, 0]], n, 0); th = np.linspace(0, np.pi/2, ARC+1)
    for s in ((1, -1) if dos else (1,)) if c else ():
        anneau_ = [(h3(p - g*c*(1-np.cos(t)), h - c + c*np.sin(t) if s > 0 else c - c*np.sin(t)), unit(np.cos(t)*N3 + s*np.sin(t)*up)) for t in th]
        for (Y, ny), (Q, nq) in zip(anneau_, anneau_[1:]): fs.append(nettoie(np.concatenate([Y, Y[r], Q[r], Q]), np.concatenate([ny, ny, nq, nq]), quad))
    return plus(*fs)
def balaye(section, chemin):
    """Section fermée (u, y) le long d'un chemin de (point, direction u). Faces planes, bouts fermés."""
    s = np.array(section, float); k = len(s); fs = []
    pt = lambda i, q: np.array(chemin[i][0], float) + q[0]*np.array(chemin[i][1], float) + V(0, q[1], 0)
    g = s.mean(0)
    for j in range(k):
        a, b = s[j], s[(j+1) % k]; d = b - a; n = V(d[1], -d[0]); n = -n if n @ ((a+b)/2 - g) < 0 else n
        if n[1] < 0 and max(a[1], b[1]) < .01: continue
        m = [n[0]*np.array(chemin[i][1], float) + V(0, n[1], 0) for i in range(len(chemin))]
        fs.append(nettoie([pt(i, a) for i in range(len(chemin))] + [pt(i, b) for i in range(len(chemin))], m + m, [t for i in range(len(chemin)-1) for t in ([i, i+1, len(chemin)+i+1], [i, len(chemin)+i+1, len(chemin)+i])]))
    for i, o in ((0, 1), (-1, -2)):
        d = np.array(chemin[i][0], float) - np.array(chemin[o][0], float); fs.append(nettoie([pt(i, q) for q in s], np.repeat([d], k, 0), [[0, j, j+1] for j in range(1, k-1)]))
    return plus(*fs)
def gommette(c, r, contour, lacet=0, tangage=0, ecart=.012, anneaux=3):
    """Pastille collée sur une ellipsoïde. contour : écarts (droite, haut) en rayons, étoilé autour de (0, 0)."""
    r = V(*r) if np.ndim(r) else V(r, r, r); q = np.array(contour, float)
    if FIN == 2 and len(q) < 14:               # contour adouci : Catmull-Rom fermé
        m1, p1, p2 = np.roll(q, 1, 0), np.roll(q, -1, 0), np.roll(q, -2, 0); q = np.stack([q, (9*(q + p1) - m1 - p2)/16], 1).reshape(-1, 2)
    anneaux = (max(1, anneaux-1), anneaux, anneaux*2)[FIN]; k = len(q); a, b = np.radians(lacet), np.radians(tangage)
    f = V(np.sin(a)*np.cos(b), np.sin(b), np.cos(a)*np.cos(b)); d = V(np.cos(a), 0, -np.sin(a)); h = np.cross(f, d)
    P = np.concatenate([[f]] + [f + (j/anneaux)*(q[:, :1]*d + q[:, 1:]*h) for j in range(1, anneaux+1)]); P = unit(P); n = unit(P/r)
    t = [[0, 1+i, 1+(i+1) % k] for i in range(k)]
    for j in range(anneaux-1):
        o = 1 + j*k; t += [x for i in range(k) for x in ([o+i, o+k+i, o+k+(i+1) % k], [o+i, o+k+(i+1) % k, o+(i+1) % k])]
    return nettoie(P*r + V(*c) + n*ecart, n, t)

class C:
    """Un aplat de couleur. ao : occlusion imposée, sinon calculée."""
    def __init__(s, mat, *formes, ao=None): s.mat, s.f, s.ao = mat, plus(*formes), ao
class N:
    def __init__(s, name, chunks, parent=None, piv=(0, 0, 0), libre=False):
        s.name, s.chunks, s.parent, s.piv, s.libre = name, chunks, parent, V(*piv), libre
M = {}
def modele(name, taille, *nodes): M[name] = dict(taille=taille, nodes=nodes)
