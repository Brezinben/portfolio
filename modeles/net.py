"""Volumes francs à petit chanfrein. Repère glTF : Y en haut, sortie vers +Z.
Une forme est un triplet (sommets, normales, triangles). Chaque sommet garde la normale de sa grande face."""
import bpy  # rend mathutils importable
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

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

def hexa(P, c=.04, sans=()):
    """Bloc à huit coins (bits x, y, z), chanfrein c. sans : faces omises, par exemple ('-y',)."""
    P = np.asarray(P, float); vs, ns, ts, idx = [], [], [], {}
    for a in range(3):
        b, d = (a+1) % 3, (a+2) % 3
        for s in (0, 1):
            for i in range(8):
                if (i >> a & 1) != s: continue
                j, k = i ^ (1 << b), i ^ (1 << d); e, g = P[j] - P[i], P[k] - P[i]
                m = np.cross(e, g) * (1 if (i >> b & 1) == (i >> d & 1) else -1) * (1 if s else -1)
                ret = lambda w, ax: 0 if '-+'[i >> ax & 1] + 'xyz'[ax] in sans else min(c, np.linalg.norm(w)*.45)*unit(w)  # pas de retrait vers une face omise
                idx[i, a] = len(vs); vs.append(P[i] + ret(e, b) + ret(g, d)); ns.append(unit(m))
            if '-+'[s] + 'xyz'[a] in sans: continue
            o = s << a; q = [o, o | 1 << b, o | 1 << b | 1 << d, o | 1 << d]; q = [idx[i, a] for i in q]; ts += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    if c:
        tu = lambda i, a: '-+'[i >> a & 1] + 'xyz'[a] in sans
        for i in range(8):
            if not any(tu(i, a) for a in range(3)): ts.append([idx[i, 0], idx[i, 1], idx[i, 2]])
            for a in range(3):
                j = i | 1 << a; b, d = (a+1) % 3, (a+2) % 3
                if j != i and not tu(i, b) and not tu(i, d): ts += [[idx[i, b], idx[j, b], idx[j, d]], [idx[i, b], idx[j, d], idx[i, d]]]
    return nettoie(vs, ns, ts)
_des = np.random.default_rng(11)
def boite(c, h, r=.04, haut=1., gauche=0., sans=()):
    """haut : rétrécit le dessus. gauche : maladresse des coins, en unités."""
    c, h = V(*c), V(*h); hx, hz = haut if np.ndim(haut) else (haut, haut); P = []
    for i in range(8):
        s = V(*[1 if i >> a & 1 else -1 for a in range(3)]); q = s * h
        if s[1] > 0: q = q * V(hx, 1, hz)
        P.append(c + q + _des.uniform(-gauche, gauche, 3) * V(1, .5 if s[1] > 0 else 0, 1))
    return hexa(P, r, sans)
def plein(c, r, haut=1., gauche=0., ch=.04):
    """Bloc posé au sol : centre au sol, demi-largeurs et hauteur."""
    return boite((c[0], c[1] + r[1]/2, c[2]), (r[0], r[1]/2, r[2]), ch, haut, gauche, ('-y',))

def tour(profil, n=12, c=(0, 0, 0), axe='y', gauche=0., lisse=False, phase=.5):
    """Tour de potier : profil (rayon, hauteur) de bas en haut."""
    p = np.array(profil, float); d = np.diff(p, axis=0); L = np.linalg.norm(d, axis=1); m = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(L, 1e-9)[:, None]
    nn = []
    for i in range(len(p)):
        a, b = i-1, i
        if a < 0: nn.append(m[0])
        elif b >= len(m): nn.append(m[-1])
        else: nn.append(m[a]*L[a] + m[b]*L[b] if lisse else m[a] if L[a] > L[b] else m[b])
    nn = unit(nn); th = (np.arange(n) + phase) * 2*np.pi/n; k = 1 + _des.uniform(-gauche, gauche, n)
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
    R2 = R if R2 is None else R2; p = [(R, -h + (r if fond else 0)), (R2, h-r), (R2-r, h), (0, h)]
    if fond: p = [(0, -h), (R-r, -h)] + p
    return tour(p, n, c, axe, **k)
def boule(c, r, n=12, m=7, ferme=True, **k):
    r = V(*r) if np.ndim(r) else V(r, r, r); a = np.linspace(-np.pi/2, np.pi/2, m+1)
    f = tour(np.stack([np.cos(a), np.sin(a)], 1), n, lisse=True, **k); return f[0]*r + V(*c), unit(f[0]/r), f[2]
def anneau(c, R, r, n=14, m=5, axe='y'):
    a = np.arange(m+1) * 2*np.pi/m + np.pi/m; f = tour(np.stack([R + r*np.cos(a), r*np.sin(a)], 1), n)
    w = unit(f[0]*V(1, 0, 1)) * R; f = (f[0], unit(f[0] - w), f[2])
    if axe == 'z': f = tourne(f, 'x', 90)
    if axe == 'x': f = tourne(f, 'z', -90)
    return bouge(f, c)
def barre(pts, r, m=6, r2=None, bouts=True):
    """Barre ou membre : section régulière à m côtés le long d'une ligne brisée. m=4 donne une poutre."""
    p = np.array(pts, float); k = len(p); r2 = r if r2 is None else r2; T = unit(np.gradient(p, axis=0)) if k > 2 else unit(np.repeat(p[1:]-p[:1], 2, 0))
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
    p = np.array(poly, float); n = len(p); x, z = p.T
    if (x*np.roll(z, -1) - np.roll(x, -1)*z).sum() < 0: p = p[::-1]
    e = unit(np.roll(p, -1, 0) - p); no = np.stack([e[:, 1], -e[:, 0]], 1); a = np.roll(no, 1, 0); g = (a + no) / np.maximum(1 + (a*no).sum(1), .35)[:, None]; q = p - g*c
    tri = [[t[0], t[1], t[2]] for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in q]])]
    h3 = lambda q, y: np.column_stack([q[:, 0], np.full(n, y), q[:, 1]])
    fs = [nettoie(h3(q, h), np.repeat([[0, 1, 0]], n, 0), tri)]
    if dos: fs.append(nettoie(h3(q, 0), np.repeat([[0, -1, 0]], n, 0), tri))
    N3 = np.column_stack([no[:, 0], np.zeros(n), no[:, 1]]); r = np.roll(np.arange(n), -1); b0 = c if dos else 0
    B, T = h3(p, b0), h3(p, h-c); fs.append(nettoie(np.concatenate([B, B[r], T[r], T]), np.concatenate([N3]*4), [t for i in range(n) for t in ([i, n+i, 2*n+i], [i, 2*n+i, 3*n+i])]))
    up = np.repeat([[0, 1, 0]], n, 0)
    for Y, Q, s in ((T, h3(q, h), 1),) + (((B, h3(q, 0), -1),) if dos else ()):
        fs.append(nettoie(np.concatenate([Y, Y[r], Q[r], Q]), np.concatenate([N3, N3, s*up, s*up]), [t for i in range(n) for t in ([i, n+i, 2*n+i], [i, 2*n+i, 3*n+i])]))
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
    r = V(*r) if np.ndim(r) else V(r, r, r); q = np.array(contour, float); k = len(q); a, b = np.radians(lacet), np.radians(tangage)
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
