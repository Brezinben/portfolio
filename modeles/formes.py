"""Les 43 modèles : une ou deux grandes masses, puis un détail qui raconte l'objet.
Un nœud enfant s'appelle <modèle>-<partie> : c'est lui que gestes.py anime."""
import numpy as np
from net import *            # net importe bpy, qui rend mathutils importable
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# ---------- branchements ----------
PORTS = {}
def vers(f, x, z, d):
    """Place une forme écrite face à +Z, bord en z=0."""
    return bouge(tourne(f, 'y', {'+z': 0, '+x': 90, '-z': 180, '-x': -90}[d]), (x, 0, z))
def chevron(z, a, w, y=0., h=.02):
    """Pointe vers +Z."""
    return bouge(decoupe([(0, z), (a, z-a*.8), (a, z-a*.8-w), (0, z-w), (-a, z-a*.8-w), (-a, z-a*.8)], h, 0), (0, y, 0))
def arche(w, h, r):
    """Contour d'un portique arrondi, debout : (x, -hauteur)."""
    a = np.linspace(0, np.pi/2, seg(5 if w > .32 else 3, 2)); d = [(w - r + r*np.cos(t), -(h - r + r*np.sin(t))) for t in a]; return [(w, 0)] + d + [(-x, y) for x, y in d[::-1]] + [(-w, 0)]
def sas(L, mat, w=.36, h=.66, e=.075):
    """Entrée : un portique. Le tapis y rentre à sa hauteur, et le fond est noir."""
    u, v = arche(w, h, .17), arche(w-e, h-e, .11); trou = bouge(tourne(decoupe(v, L-.1, 0), 'x', 90), (0, 0, -L))
    return [C(mat, bouge(tourne(decoupe(u + v[::-1], L, .02), 'x', 90), (0, 0, -L))), C('nuit', trou, boite((0, .1125, -.05), (w-e, .1125, .05), 0, sans=('-y',)), ao=1)]
def goulotte(L, mat):
    """Sortie : un toboggan ouvert, qui descend de la machine jusqu'au tapis."""
    y0, y1, a, b = .235, .235 + min(.7*L, .3), .36, .27
    P = [(sx*(b if not k else a), y, 0 if k else -L) for k in (0, 1) for y in (0, None) for sx in (-1, 1)]; P = [(x, (y1 if z else y0) if y is None else y, z) for x, y, z in P]
    joue = lambda s: hexa([(s*(a if k else b) + (i-.5)*.08, (y0 if k else y1) + (.09 if j else -.1 if k else -y1), 0 if k else -L) for k in (0, 1) for j in (0, 1) for i in (0, 1)], .015, ('-y',))
    return [C(mat, joue(-1), joue(1)), C('nuit', hexa(P, .02, ('-y',)), ao=1)]
SORTES = dict(E='entree', P='entree', S='sortie', R='rejet')
def profondeur(corps, x, z, d, defaut):
    """Distance entre le bord de la case et le corps : l'ouverture va jusqu'à lui."""
    VV, TT, o = [], [], 0
    for c in corps: VV.append(c.f[0]); TT.append(c.f[2] + o); o += len(c.f[0])
    if not VV: return defaut
    bvh = BVHTree.FromPolygons(np.concatenate(VV).tolist(), np.concatenate(TT).tolist()); s = {'+z': (0, -1), '-z': (0, 1), '+x': (-1, 0), '-x': (1, 0)}[d]; L = []
    for y in (.12, .3, .5):
        for u in (-.2, 0, .2):
            q = bvh.ray_cast(Vector((x + u*s[1], y, z + u*s[0])), Vector((s[0], 0, s[1])), .8)[3]
            if q is not None: L.append(q)
    return float(np.clip(max(L) + .04, .12, .8)) if L else defaut
def ports(nom, liste, mat, *corps):
    """Perce le corps. liste : (sorte, x, z, direction). E entrée, P petite entrée, S sortie, R rejet."""
    PORTS[nom] = liste; f = {}
    for k, *ou in liste:
        L = .2 if k == 'P' else profondeur(corps, *ou, .38 if max(abs(ou[0]), abs(ou[1])) > .6 else .26)
        for c in sas(L, mat, .29, .46, .06) if k == 'P' else sas(L, mat) if k == 'E' else goulotte(L, 'corail' if k == 'R' else mat): f.setdefault((c.mat, c.ao), []).append(vers(c.f, *ou))
    cs = [C(m, *x, ao=ao) for (m, ao), x in f.items()]
    for c in cs: c.port = True
    return [*corps, *cs]
AR, AV, GA, DR = ('E', 0, -.5, '-z'), ('S', 0, .5, '+z'), (.5, 0, '+x'), (-.5, 0, '-x')
E1, E2, SO = ('E', -.5, -1, '-z'), ('E', .5, -1, '-z'), ('S', -.5, 1, '+z')

pastille = lambda x, y, z, r, n=8, e=.02: bouge(tourne(tour([(r, 0), (r, e), (0, e)], n), 'x', 90), (x, y, z))
trait = lambda c, w, courbe, r=.022: barre([(c[0] + w*t, c[1] + courbe*(t*t - .5), c[2]) for t in np.linspace(-1, 1, 5)], r, 5)
debout = lambda f, c: bouge(tourne(f, 'x', 90), c)     # une découpe posée devient un panneau face à +Z

# ---------- tapis ----------
REB = [(-.03, 0), (.03, 0), (.03, .27), (.015, .285), (-.015, .285), (-.03, .27)]
def voie(chemin):
    return [C('nuit', balaye([(-.42, 0), (.42, 0), (.42, .22), (-.42, .22)], chemin), ao=1),
            C('creme', *[balaye([(u + s, y) for u, y in REB], chemin) for s in (-.42, .42)])]
fleches = lambda nom, *ch: N(nom + '-fleches', [C('creme', *ch, ao=1)], nom)
CH = chevron(.12, .15, .09, .22, .012)
modele('tapis', 1, N('tapis', voie([((0, 0, -.5), (1, 0, 0)), ((0, 0, .5), (1, 0, 0))])), fleches('tapis', CH))
def coude():
    a = np.linspace(0, np.pi/2, seg(8, 5)); ch = [((.5 - .5*np.sin(t), 0, .5 - .5*np.cos(t)), (np.sin(t), 0, np.cos(t))) for t in a]
    k = .5 - .5*np.sin(np.pi/4); return voie(ch), bouge(tourne(CH, 'y', -45), (k, 0, k))
CO, CF = coude()
modele('virage-g', 1, N('virage-g', CO), fleches('virage-g', CF))
modele('virage-d', 1, N('virage-d', [C(c.mat, miroir(c.f), ao=c.ao) for c in CO]), fleches('virage-d', miroir(CF)))
modele('pont', 1, N('pont', [C('nuit', boite((0, .11, 0), (.42, .11, .5), 0, sans=('-y',)), boite((0, .1095, 0), (.5, .11, .42), 0, sans=('-y',)), ao=1),
    C('creme', *[boite((x, .1425, z), (.05, .1425, .05), .015, sans=('-y',)) for x in (-.45, .45) for z in (-.45, .45)])]),
    fleches('pont', chevron(.44, .13, .08, .22, .012), tourne(chevron(.44, .13, .08, .22, .012), 'y', 90)))

def pied(x, z, hx, hz, h=.07): return C('nuit', boite((x, h/2, z), (hx, h/2, hz), 0, sans=('-y', '+y')), ao=1)

# ---------- pièces 1×1 ----------
H3 = (0, .7, -.02)
modele('separateur', 1, N('separateur', ports('separateur', [AR, AV, ('S', *GA), ('S', *DR)], 'bleu', pied(0, -.02, .23, .23), C('bleu', plein((0, .06, -.02), (.29, .64, .29), gauche=.012)))),
    *[N(f'separateur-fleche-{i}', [C('lueur-donnee', tourne(bouge(decoupe([(0, .265), (.085, .125), (-.085, .125)], .035, .01), (0, .7, -.02)), 'y', a, H3), ao=1)], 'separateur', H3) for i, a in ((1, -90), (2, 0), (3, 90))])

BR = [(-.3, .32, .1), (.3, .32, .1), (-.34, .5, .06), (.34, .5, .06), (-.27, .68, .12), (.27, .68, .12)]
modele('trieur', 1, N('trieur', ports('trieur', [AR, AV, ('R', *GA), ('R', *DR)], 'creme', pied(0, -.25, .34, .04),
        C('creme', plein((-.29, .06, -.25), (.11, .72, .05), ch=0), plein((.29, .06, -.25), (.11, .72, .05), ch=0), boite((0, .68, -.25), (.24, .1, .05), 0)), C('corail', *[boite((x, y, -.25), (w, .075, .08), .015) for x, y, w in BR]))),
    N('trieur-brique', [C('corail', boite((0, .68, -.25), (.12, .075, .08), .015))], 'trieur', (0, .605, -.25)),
    N('trieur-volet', [C('nuit', boite((0, .42, .13), (.035, .19, .15), .02), barre([(0, .22, 0), (0, .68, 0)], .045, 6)), C('lueur-non', cyl((0, .7, 0), .05, .03, 8, .015), ao=1)], 'trieur', (0, .22, -.02)))

modele('copieur', 1, N('copieur', ports('copieur', [AR, AV, ('S', *GA), ('S', *DR)], 'violet', pied(0, -.02, .23, .23), C('violet', plein((0, .06, -.02), (.29, .54, .29), gauche=.012)))),
    N('copieur-fiche', [C('creme', boite((0, .73, -.02), (.17, .14, .085), .02)), C('nuit', debout(boite((0, 0, 0), (.035, .015, .035), 0), (-.075, .77, .07)), debout(boite((0, 0, 0), (.035, .015, .035), 0), (.075, .77, .07)), ao=1)], 'copieur', (0, .6, -.02)))

lune = [(.33*np.sin(a), -.33*np.cos(a)) for a in np.linspace(-2.05, 2.05, seg(13, 9))]
# le dessin sur le méplat est le symbole d'une porte NAND
modele('nand', 1, N('nand', ports('nand', [('E', *GA), ('E', *DR), AV], 'corail', pied(0, .02, .25, .08), C('creme', *[barre([(x, .06, .02), (x, .4, .02)], .045, 4, bouts=False) for x in (-.18, 0, .18)]))),
    N('nand-corps', [C('corail', bouge(decoupe(lune, .5, .04, dos=True), (0, .38, 0))),
        C('creme', debout(decoupe([(-.14, -.12), (-.02, -.12), (.055, -.085), (.09, 0), (.055, .085), (-.02, .12), (-.14, .12)], .02, 0), (-.02, .64, .15)), pastille(.13, .64, .15, .045), ao=1)], 'nand', (0, .38, 0)))

modele('non', 1, N('non', ports('non', [AR, AV], 'creme', pied(0, -.03, .2, .2, .22), C('nuit', boite((0, .4, -.03), (.3, .2, .26), .04, gauche=.01)), C('creme', *[boite((s*.345, .2, z), (.045, .2, .035), .015, sans=('-y',)) for s in (-1, 1) for z in (-.2, -.03, .14)]))),
    N('non-bascule', [C('corail', tourne(boite((-.1, .66, -.03), (.115, .05, .13), .025), 'z', 12, (0, .62, -.03))), C('creme', tourne(boite((.13, .66, -.03), (.115, .05, .13), .025), 'z', 12, (0, .62, -.03)))], 'non', (0, .62, -.03)))

modele('memoire', 1, N('memoire', ports('memoire', [AR, AV], 'violet', pied(0, -.05, .33, .05),
        C('violet', boite((0, .5, -.05), (.39, .24, .045), .02, gauche=.008)), C('creme', boite((0, .22, -.05), (.35, .05, .055), .01), boite((0, .13, -.05), (.38, .07, .09), .02)))),
    *[N(f'memoire-puce-{i+1}', [C('nuit', boite((x, .54, -.05), (.1, .13, .08), .02)), C('lueur-vecteur', pastille(x, .6, .03, .022, 6, .012), ao=1)], 'memoire', (x, .41, -.05)) for i, x in enumerate((-.26, 0, .26))])

modele('source', 1, N('source', ports('source', [AV], 'corail', C('nuit', tour([(.24, 0), (.24, .07)], 14, (0, 0, -.1)), ao=1), C('corail', cyl((0, .1, -.1), .27, .04, 14, .015)))),
    N('source-pile', [C('corail', cyl((0, .4, -.1), .29, .26, 14)), C('creme', cyl((0, .74, -.1), .11, .09, 10, .025)),
        C('lueur-idee', debout(decoupe([(-.09, -.03), (-.03, -.03), (-.03, -.09), (.03, -.09), (.03, -.03), (.09, -.03), (.09, .03), (.03, .03), (.03, .09), (-.03, .09), (-.03, .03), (-.09, .03)], .02, 0), (0, .45, .18)), ao=1)], 'source', (0, .14, -.1)))

modele('cible', 1, N('cible', ports('cible', [AR], 'bleu', pied(0, .06, .24, .14), C('bleu', boite((0, .53, .06), (.39, .33, .2), .05, gauche=.01), plein((0, .06, .06), (.15, .18, .12), ch=.02)), C('nuit', boite((0, .53, .26), (.32, .25, .02), .015), ao=1))),
    N('cible-coche', [C('lueur-oui', debout(decoupe([(-.2, .02), (-.13, -.05), (-.05, .03), (.13, -.15), (.2, -.08), (-.05, .17)], .025, 0), (0, .53, .28)), ao=1)], 'cible', (0, .53, .28)))

# ---------- machines 2×2 ----------
def arc_wifi(R, e, demi=48, k=7):
    k = seg(k, 5); a = np.radians(np.linspace(-demi, demi, k)); return decoupe([((R+e)*np.sin(t), -(R+e)*np.cos(t)) for t in a] + [((R-e)*np.sin(t), -(R-e)*np.cos(t)) for t in a[::-1]], .08, .015, dos=True)
rond = lambda r, h, n=8, c=.015: decoupe([(r*np.cos(a), r*np.sin(a)) for a in np.arange(seg(n, 6))*2*np.pi/seg(n, 6)], h, c, dos=True)
WF = (0, .74, -.42)
modele('puits', 2, N('puits', ports('puits', [SO], 'creme', pied(0, -.18, .74, .5), C('creme', plein((0, .06, -.18), (.84, .4, .6), haut=.96, gauche=.02, ch=.05)), C('nuit', boite((.08, .23, .425), (.62, .1, .012), 0), ao=1),
        C('lueur-donnee', *[pastille(x, .23, .437, .05, 8, .015) for x in (-.02, .18, .38)], ao=1))),
    *[N(f'puits-onde-{i+1}', [C('lueur-donnee', debout(f, (0, .66, -.42)), ao=1)], 'puits', WF) for i, f in enumerate((bouge(rond(.09, .08), (0, 0, -.08)), arc_wifi(.36, .06), arc_wifi(.64, .06)))],
    *[N(f'puits-antenne-{k}', [C('nuit', barre([(s*.6, .4, -.5), (s*.81, 1.5, -.62)], .07, 7), boule((s*.81, 1.5, -.62), .07, 7, 4))], 'puits', (s*.6, .44, -.5)) for k, s in (('g', 1), ('d', -1))])

PH = (0, .5, -.68); ouvre = lambda f: tourne(f, 'x', -12, PH); LG = tuple(ouvre((V(-.33, 1.18, .13)[None], V(0, 0, 1)[None], None))[0][0])
touche = lambda x, z: boite((x, .47, z), (.085, .05, .075), .02)
modele('decoupeur', 2, N('decoupeur', ports('decoupeur', [E1, E2, SO], 'violet', pied(0, -.1, .68, .54), C('violet', plein((0, .06, -.1), (.78, .4, .64), haut=.97, gauche=.02, ch=.05)), C('nuit', boite((.36, .28, .54), (.24, .03, .02), 0), ao=1))),
    *[N(f'decoupeur-touches-{i+1}', [C('creme', *[touche(x, z) for x, z in q])], 'decoupeur', (0, .43, .3)) for i, q in enumerate(([(-.5, .2), (0, .4), (.25, .2)], [(-.25, .4), (0, .2), (.5, .4), (-.5, .4)], [(-.25, .2), (.25, .4), (.5, .2)]))],
    N('decoupeur-ecran', [C('creme', ouvre(hexa([(x*(.62 if z else .44), .52 + (1 if y else 0)*(1.05 if z else .8) + (0 if z else .1), .1 if z else -.72) for z in (0, 1) for y in (0, 1) for x in (-1, 1)], .06))), C('nuit', ouvre(boite((0, 1.08, .1), (.47, .36, .025), .02)), ao=1)], 'decoupeur', PH),
    N('decoupeur-texte', [C('lueur-jeton', ouvre(boite((-.24, 1.26, .13), (.09, .045, .012), 0)), ouvre(boite((-.12, 1.1, .13), (.21, .045, .012), 0)), ouvre(boite((-.18, .94, .13), (.15, .045, .012), 0)), ao=1)], 'decoupeur-ecran', LG))

CB, YT = (0, -.05), .62
def transistor(x, z):
    """Un petit transistor debout sur la puce : boîtier demi-rond, méplat vers l'avant, trois pattes."""
    d = decoupe([(.155*np.cos(a), -.155*np.sin(a)) for a in np.linspace(-.5, np.pi + .5, seg(9, 6))], .27, .025, dos=True)
    return [C('violet', bouge(d, (x, YT + .1, z))), C('creme', *[barre([(x + i*.07, YT - .02, z - .02), (x + i*.07, YT + .12, z - .02)], .02, 4, bouts=False) for i in (-1, 0, 1)]), C('lueur-vecteur', bouge(rond(.055, .014, 6, 0), (x, YT + .368, z - .03)), ao=1)]
modele('boussole', 2, N('boussole', ports('boussole', [E1, E2, SO], 'creme', pied(0, -.05, .5, .46, .24), C('nuit', boite((0, .42, -.05), (.68, .19, .62), .05, gauche=.015)),
        C('creme', *[barre([(s*.62, .4, z), (s*.825, .4, z), (s*.825, 0, z)], .085, 4, bouts=False) for s in (-1, 1) for z in (-.4, -.05, .3)], cyl((0, .66, -.05), .46, .06, 18, .03)))),
    *[N(f'boussole-transistor-{i+1}', transistor(x, z - .05), 'boussole', (x, YT, z - .07)) for i, (x, z) in enumerate(((-.53, -.45), (.53, -.45), (.53, .47), (-.53, .47)))],
    N('boussole-aiguille', [C('corail', bouge(decoupe([(-.12, 0), (0, .38), (.12, 0)], .09, .02, dos=True), (0, .78, -.05))), C('bleu', bouge(decoupe([(-.12, 0), (0, -.38), (.12, 0)], .09, .02, dos=True), (0, .78, -.05))), C('nuit', cyl((0, .82, -.05), .07, .09, 8, .02))], 'boussole', (0, .78, -.05), libre=True))

# La lampe : le verre est à part, car le jeu le dessine transparent. La lave vit dedans. LAVE : matière, x, y, z, rayon.
ZL = -.05
LAVE = [('lueur-idee', .07, 1.02, .07, .215), ('lueur-vecteur', -.07, 1.42, .05, .185), ('lueur-monde', .15, 1.27, .12, .085), ('lueur-reponse', -.18, 1.12, .14, .1), ('lueur-idee', .1, 1.54, .06, .08)]
VERRE = [(.42, .62), (.45, .8), (.44, .98), (.4, 1.3), (.31, 1.75)]
modele('projecteur', 2, N('projecteur', ports('projecteur', [E1, E2, SO], 'creme', C('nuit', tour([(.47, 0), (.47, .07)], 14, (0, 0, ZL)), ao=1), C('creme', cyl((0, .36, ZL), .56, .3, 14, R2=.4, gauche=.02), cyl((0, 1.94, ZL), .33, .22, 14, .05, R2=.2))) +
        [C('violet', tour([(.44, .6), (.47, .62), (.47, .68), (.42, .7)], 14, (0, 0, ZL)), tour([(.33, 1.7), (.36, 1.72), (.36, 1.78), (.31, 1.8)], 14, (0, 0, ZL)))]),
    N('projecteur-fond', [C('lueur-reponse', tour([(.4, .64), (.385, .74), (.3, .8), (.15, .83), (0, .84)], 14, (0, 0, ZL), lisse=True), ao=1)], 'projecteur', (0, .64, ZL)),
    *[N(f'projecteur-lave-{i+1}', [C(m, boule((x, y, z + ZL), q, 14, 9), ao=1)], 'projecteur', (x, y, z + ZL)) for i, (m, x, y, z, q) in enumerate(LAVE)],
    N('projecteur-verre', [C('verre', tour(VERRE, 16, (0, 0, ZL), lisse=True), ao=1)], 'projecteur', (0, .62, ZL)))

carte = lambda f: tourne(f, 'x', -8, (0, 0, .1))
grille_ = lambda x: C('creme', carte(cyl((x, .57, .27), .31, .035, 16, .02, 'z')), ao=1)
MOYEU = lambda x: tuple(carte((V(x, .57, .305)[None], V(0, 0, 1)[None], None))[0][0])
ventilo = lambda x: [C('nuit', *[carte(tourne(debout(decoupe([(-.02, .04), (.09, .24), (-.06, .26)], .02, 0), (x, .57, .305)), 'z', a, (x, .57, 0))) for a in range(0, 360, 72)], carte(pastille(x, .57, .305, .07)), ao=1)]
CL, RL = V(.25, 1.2, -.24), V(.31, .42, .58)
def pli(pts):
    """Sillon dessiné sur un hémisphère : (tour, hauteur) en degrés, depuis l'avant vers l'extérieur."""
    q = [V(np.sin(a)*np.cos(b), np.sin(b), np.cos(a)*np.cos(b))*RL*1.005 + CL for a, b in np.radians(pts)]; return barre(q, .028, 4, bouts=False)
PLIS = [[(-5, 8), (18, 26), (52, 20), (62, 46), (30, 62), (10, 50)], [(35, -8), (62, 2), (88, -6), (100, 20), (86, 42), (110, 62)], [(175, 35), (150, 45), (138, 20), (160, 5), (135, -12)]]
modele('cerveau', 2, N('cerveau', ports('cerveau', [E1, E2, SO], 'bleu', C('nuit', boite((.1, .08, .1), (.55, .08, .2), .02, sans=('-y',))),
        C('bleu', carte(boite((0, .57, .13), (.86, .42, .12), .04, gauche=.015))), C('nuit', carte(boite((0, .57, -.04), (.88, .44, .05), .015))), grille_(-.4), grille_(.4))),
    *[N(f'cerveau-ventilo-{k}', ventilo(x), 'cerveau', MOYEU(x)) for k, x in (('g', .4), ('d', -.4))],
    N('cerveau-mou', [C('corail', deux(boule(CL, RL, 13, 9))), C('lueur-reponse', deux(plus(*map(pli, PLIS))), ao=1)], 'cerveau', (0, .95, -.24)))

epaule = (.3, .98, -.36); paume = (.27, .82, .14)
ecran = lambda f: tourne(f, 'x', 14, (0, .7, .42))
bras_ = lambda: [C('bleu', barre([epaule, (.56, .8, -.2), (.5, .74, .02), paume], .055, 6)), C('creme', boule(paume, .1, 9, 6))]
modele('agent', 2, N('agent', ports('agent', [E1, E2, SO], 'corail', pied(-.68, .28, .035, .22), pied(.68, .28, .035, .22),
        C('corail', boite((0, .6, .28), (.8, .05, .32), .03, gauche=.012), *[plein((s*.68, .06, .28), (.05, .51, .26), ch=.02) for s in (-1, 1)])) + [
        C('bleu', boule((0, .62, -.4), (.36, .36, .33), 14, 8), boule((0, 1.02, -.38), (.2, .2, .18), 10, 6), *[barre([(s*.16, .4, -.38), (s*.2, 0.04, -.34)], .065, 6) for s in (-1, 1)], *[boule((s*.2, .07, -.28), (.1, .07, .15), 8, 5) for s in (-1, 1)]),
        C('nuit', boite((0, .665, .28), (.3, .018, .19), .01), ao=1), C('creme', ecran(boite((0, .92, .44), (.32, .22, .025), .02))), C('lueur-action', ecran(pastille(0, .92, .466, .05, 8, .012)), ao=1)]),
    N('agent-tete', [C('creme', boite((0, 1.55, -.36), (.45, .32, .34), .07, haut=.95, gauche=.02), barre([(0, 1.1, -.38), (0, 1.3, -.38)], .08, 7)), C('nuit', trait((0, 1.45, -.005), .1, .06, .025), ao=1)], 'agent', (0, 1.2, -.38)),
    N('agent-yeux', [C('nuit', pastille(-.17, 1.61, -.03, .06), pastille(.17, 1.61, -.03, .06), ao=1)], 'agent-tete', (0, 1.61, -.02)),
    N('agent-antenne', [C('nuit', barre([(0, 1.8, -.36), (.03, 2.08, -.36)], .035, 5)), C('lueur-action', boule((.03, 2.14, -.36), .1, 9, 6), ao=1)], 'agent-tete', (0, 1.84, -.36)),
    N('agent-bras-g', bras_(), 'agent', epaule), N('agent-bras-d', [C(c.mat, miroir(c.f)) for c in bras_()], 'agent', (-.3, .98, -.36)))

GC, GR = V(0, 1.68, -.05), .52
def terre(c, R, grand, e):
    d = np.random.default_rng(4); out = []
    for la, lo, k in grand:
        q = [(k*d.uniform(.65, 1.1)*np.cos(a), k*d.uniform(.65, 1.1)*np.sin(a)) for a in np.arange(8)*np.pi/4]; out.append(gommette(c, R, q, la, lo, e, 2))
    return out
TER = [(20, 25, .5), (75, -20, .42), (140, 30, .55), (215, -5, .5), (290, 25, .45), (330, -35, .35), (0, 88, .4)]
def tiroirs(nom, cz, hx, hz, n, h, mat):
    """Tiroirs crème empilés sur un fond nuit, un voyant par tiroir et par face visible."""
    y0 = .12 + h*.5; ys = [y0 + h*i for i in range(n)]
    return [N(f'{nom}-tiroir-{i+1}', [C('creme', boite((0, y, cz), (hx, h/2-.035, hz), .025)), C(mat, pastille(hx*.65, y, cz+hz, .045), bouge(tourne(pastille(0, 0, 0, .045), 'y', 90), (hx, y, cz-hz*.6)), ao=1)], nom, (0, y, cz)) for i, y in enumerate(ys)]
fond_ = lambda cz, hx, hz, n, h: [pied(0, cz, hx-.12, hz-.12), C('nuit', plein((0, .06, cz), (hx-.05, .10 + n*h, hz-.05), ch=.03))]
LU = V(.62, 2.0, -.05)
modele('maquette', 2, N('maquette', ports('maquette', [E1, E2, SO], 'creme', *fond_(-.05, .6, .55, 3, .27))), *tiroirs('maquette', -.05, .6, .55, 3, .27, 'lueur-monde'),
    N('maquette-globe', [C('bleu', boule(GC, GR, 18, 11)), C('lueur-monde', *terre(GC, GR, TER, .02), ao=1)], 'maquette', GC, libre=True),
    N('maquette-lune', [C('creme', boule(LU, .095, 9, 6), ao=1)], 'maquette', GC, libre=True))

# ---------- grue Titan ----------
YB = 2.72; Z0 = .56
coin = [(s, t) for s in (-1, 1) for t in (-1, 1)]
def treillis(z0, z1, n, h0, h1):
    z = np.linspace(z0, z1, n+1); hh = lambda t: h0 + (h1-h0)*(t-z0)/(z1-z0); f = [barre([(0, YB+hh(z0), z0), (0, YB+hh(z1), z1)], .1, 4)]
    for i in range(n):
        m = (z[i]+z[i+1])/2; f += [barre([(0, YB, z[i]), (0, YB+hh(m), m)], .06, 4, bouts=False), barre([(0, YB+hh(m), m), (0, YB, z[i+1])], .06, 4, bouts=False)]
    return f
modele('grue', 2, N('grue', [*ports('grue', [E1, E2], 'ambre'),
        C('ambre', *[barre([(s*.72, .2, t*Z0), (s*.33, 1.6, t*.31)], .17, 4, .14, bouts=False) for s, t in coin], *[barre([(-.6, .75, t*.45), (.6, .75, t*.45)], .085, 4, bouts=False) for t in (-1, 1)], *[barre([(s*.6, .75, -.45), (s*.6, .75, .45)], .085, 4, bouts=False) for s in (-1, 1)],
            *[barre([(-u*.58, .78, t*.45), (u*.36, 1.5, t*.33)], .055, 4, bouts=False) for t in (-1, 1) for u in (-1, 1)], *[barre([(s*.58, .78, -u*.45), (s*.36, 1.5, u*.33)], .055, 4, bouts=False) for s in (-1, 1) for u in (-1, 1)],
            boite((0, 1.68, 0), (.5, .1, .5), .03), cyl((0, 2.04, 0), .33, .28, 12, .02, R2=.27)),
        C('nuit', *[plein((s*.72, 0, t*Z0), (.17, .26, .2), ch=.03) for s, t in coin], cyl((0, 2.36, 0), .37, .07, 14, .02, fond=True))]),
    N('grue-fleche', [C('ambre', boite((0, YB, 1.9), (.17, .07, 4.1), .03), *treillis(.3, 5.95, 7, .62, .26), *treillis(-.3, -2.15, 2, .62, .5), cyl((0, 2.53, 0), .3, .12, 12, .02),
            *[barre([(s*.15, YB, t*.3), (0, 3.95, 0)], .1, 4, .08, bouts=False) for s, t in coin], boite((0, 3.96, 0), (.12, .08, .12), .03)),
        C('nuit', *[barre([(0, 3.95, 0), b], .04, 5, bouts=False) for b in ((0, YB+.34, 4.6), (0, YB+.5, 2.4), (0, YB+.6, -2.0))], boite((0, YB-.13, -1.9), (.26, .15, .28), .04), boite((0, 2.42, .73), (.27, .12, .24), .02)),
        C('creme', boite((0, YB+.33, -1.72), (.34, .32, .5), .05, gauche=.02), boite((0, 2.36, .68), (.25, .27, .27), .05))], 'grue', (0, 2.44, 0), libre=True),
    N('grue-crochet', [C('nuit', boite((0, YB-.11, 5.4), (.21, .06, .21), .02), *[barre([(s*.07, YB-.1, 5.4), (s*.05, 1.6, 5.4)], .035, 5, bouts=False) for s in (-1, 1)]),
        C('corail', boite((0, 1.56, 5.4), (.16, .15, .14), .04), barre([(0, 1.45, 5.4), (0, 1.27, 5.4), (0, 1.12, 5.48), (0, 1.0, 5.4), (0, 1.04, 5.26), (0, 1.17, 5.2)], .065, 6, .045)),
        C('ambre', *[bouge(tourne(bouge(tourne(chevron(.09, .1, .06, 0, .02), 'x', 90), (0, 1.55, .14 if a in (0, 180) else .16)), 'y', a), (0, 0, 5.4)) for a in (0, 90, 180, 270)], ao=1)], 'grue-fleche', (0, YB-.1, 5.4), libre=True))

# ---------- le cœur : un processeur qui porte le cube des poids ----------
PAS, HC = .58, 1.16
VIO = {(1, 1, 0), (-1, 0, 1), (1, -1, 1), (0, 1, -1)}
grille = [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)]
teinte = lambda c: 'violet' if c in VIO else 'bleu' if (c[0] + 2*c[1] + 5*c[2]) % 3 == 0 else 'creme'
cellule = lambda c: boite((c[0]*PAS, HC + c[1]*PAS, c[2]*PAS), (.25, .25, .25), .03)
modele('coeur', 3, N('coeur', ports('coeur', [('P', x, 1.5*s, d) for x in (-1, 0, 1) for s, d in ((1, '+z'), (-1, '-z'))] + [('P', 1.5*s, z, d) for z in (-1, 0, 1) for s, d in ((1, '+x'), (-1, '-x'))], 'bleu',
        pied(0, 0, 1.3, 1.3), C('bleu', plein((0, .06, 0), (1.4, .1, 1.4), ch=.03), ao=1), C('nuit', plein((0, .1, 0), (1.27, .12, 1.27), ch=.03), plein((0, .2, 0), (.6, .1, .6), ch=.02), ao=1))),
    *[N(f'coeur-etage-{j+2}', [C(m, *[cellule(c) for c in grille if c[1] == j and teinte(c) == m]) for m in ('creme', 'bleu', 'violet')], 'coeur', (0, HC + j*PAS, 0), libre=True) for j in (-1, 0, 1)],
    N('coeur-poids', [C('lumiere', boite((0, HC, 0), (.28, .28, .28), .035), ao=1)], 'coeur', (0, HC, 0), libre=True))

# ---------- Big Brother : webcam sur une tour de serveurs ----------
OC, OR = V(0, 2.62, .12), .66
modele('oeil', 3, N('oeil', ports('oeil', [('E', x, -1.5, '-z') for x in (-1, 0, 1)], 'creme', *fond_(-.1, .85, .75, 4, .36), C('nuit', plein((0, 0, -.1), (1.15, .1, 1.1), ch=.03))) + [
        C('nuit', cyl((0, 1.72, -.1), .3, .2, 12, .02)),
        C('violet', cyl((0, 2.62, -.12), .86, .56, 20, .06, 'z', fond=True), boite((0, 3.5, -.1), (.22, .1, .3), .04)), C('creme', tour([(.74, .05), (.7, .08), (0, .08)], 20, (0, 2.62, .4), 'z'), boule(OC + V(0, 0, .02), OR, 20, 12)),
        C('lueur-non', cyl((0, 3.62, -.1), .1, .06, 10, .02), ao=1)]), *tiroirs('oeil', -.1, .85, .75, 4, .36, 'lueur-monde'),
    N('oeil-iris', [C('corail', gommette(OC + V(0, 0, .02), OR, [(.62*np.cos(a), .62*np.sin(a)) for a in np.arange(18)*np.pi/9], 0, 0, .015, 3), ao=1), C('nuit', gommette(OC + V(0, 0, .02), OR, [(.33*np.cos(a), .33*np.sin(a)) for a in np.arange(14)*np.pi/7], 0, 0, .03, 2), ao=1),
        C('creme', gommette(OC + V(0, 0, .02), OR, [(.09*np.cos(a), .09*np.sin(a)) for a in np.arange(8)*np.pi/4], 11, 13, .042, 1), ao=1)], 'oeil', OC + V(0, 0, .02), libre=True),
    # la paupière dort dans le boîtier ; un demi-tour autour de x la ferme
    N('oeil-paupiere', [C('violet', bouge(tourne(tour([(.725*np.sin(a), -.725*np.cos(a)) for a in np.linspace(0, 1.45, seg(8, 5))], 20, lisse=True), 'x', 90), OC + V(0, 0, .02)), ao=1)], 'oeil', OC + V(0, 0, .02), libre=True))

# ---------- ports : le jeu les pose seulement pendant que le joueur relie ----------
def port(nom, *ch): modele(nom, 1, N(nom, []), N(nom + '-signe', list(ch), nom))
grande = [(0, .3), (.27, .02), (.11, .02), (.11, -.24), (-.11, -.24), (-.11, .02), (-.27, .02)]
port('port-entree', C('lueur-oui', bouge(tourne(tourne(decoupe(grande, .08, .02, dos=True), 'y', 180), 'x', -10), (0, .92, .06)), bouge(tourne(decoupe(arche(.43, .73, .2) + arche(.37, .67, .15)[::-1], .07, .015, dos=True), 'x', 90), (0, 0, .0)), ao=1))
port('port-sortie', C('lueur-jeton', bouge(tourne(decoupe(grande, .08, .02, dos=True), 'x', 14), (0, .74, -.02)), ao=1))
port('port-rejet', C('lueur-non', bouge(tourne(tourne(decoupe([(x*.8, z*.8) for x, z in grande], .08, .02, dos=True), 'y', 0), 'x', 14), (0, .7, -.02)), ao=1))
CROIX = [(0, -.09), (.17, -.26), (.26, -.17), (.09, 0), (.26, .17), (.17, .26), (0, .09), (-.17, .26), (-.26, .17), (-.09, 0), (-.26, -.17), (-.17, -.26)]
port('port-ferme', C('lueur-non', bouge(tourne(decoupe(CROIX, .08, .02, dos=True), 'x', 90), (0, .42, 0)), ao=1))

# ---------- objets ----------
def objet(nom, *ch): modele(nom, .5, N(nom, list(ch)))
objet('donnee', C('bleu', decoupe([(-.2, -.2), (.2, -.2), (.2, .13), (.13, .2), (-.2, .2)], .1, .015)), C('creme', bouge(decoupe([(-.13, .03), (.13, .03), (.13, .2), (-.13, .2)], .015, 0), (0, .1, -.01)), bouge(decoupe([(-.11, -.19), (.09, -.19), (.09, -.06), (-.11, -.06)], .02, 0), (0, .1, 0)), ao=1), C('nuit', bouge(decoupe([(.01, -.17), (.06, -.17), (.06, -.08), (.01, -.08)], .01, 0), (0, .12, 0)), ao=1))
objet('morceau', C('ambre', cyl((0, .07, 0), .21, .07, 14, .025)), C('nuit', bouge(decoupe([(-.12, -.12), (.12, -.12), (.12, -.05), (.035, -.05), (.035, .13), (-.035, .13), (-.035, -.05), (-.12, -.05)], .018, 0), (0, .14, 0)), ao=1))
FL = [(0, .23), (.21, .0), (.065, .0), (.065, -.22), (-.065, -.22), (-.065, .0), (-.21, .0)]
objet('vecteur', C('violet', decoupe(FL, .11, .02)), C('lueur-vecteur', bouge(decoupe([(x*.55, z*.62 + .01) for x, z in FL], .015, 0), (0, .11, 0)), ao=1))
couche_ = lambda f: bouge(tourne(f, 'z', 38), (.09, .05, 0))
objet('idee', C('lueur-idee', couche_(boule((0, .32, 0), .15, 10, 6)), ao=1), C('nuit', couche_(cyl((0, .1, 0), .1, .1, 9, .02, fond=True))))
objet('reponse', C('creme', boite((0, .27, 0), (.21, .13, .07), .035), hexa([(x + (-.03 if not y else 0), y, z) for z in (-.04, .04) for y in (0, .18) for x in ((-.14, -.1) if y < .1 else (-.15, -.02))], .01)), C('lueur-reponse', *[pastille(x, .27, .07, .036, 7, .014) for x in (-.11, 0, .11)], ao=1))
objet('action', C('lueur-action', debout(bouge(decoupe([(.05, -.21), (-.12, .02), (-.02, .02), (-.06, .21), (.13, -.05), (.03, -.05), (.12, -.21)], .12, .02, dos=True), (0, -.06, 0)), (0, .22, 0))))
GO = V(0, .19, 0)
objet('monde', C('bleu', boule(GO, .18, 10, 7)), C('lueur-monde', *terre(GO, .18, [(25, 25, .55), (150, 15, .6), (270, -5, .55)], .012), ao=1), C('creme', bouge(tourne(anneau((0, 0, 0), .235, .016, 16, 4), 'z', 22), (0, .19, 0)), ao=1))
objet('vrai', C('menthe', debout(bouge(decoupe([(-.2, .03), (-.12, -.05), (-.05, .03), (.13, -.17), (.21, -.09), (-.05, .19)], .13, .02, dos=True), (0, -.065, 0)), (0, .2, 0))))
X = [(0, -.075), (.13, -.2), (.2, -.13), (.075, 0), (.2, .13), (.13, .2), (0, .075), (-.13, .2), (-.2, .13), (-.075, 0), (-.2, -.13), (-.13, -.2)]
objet('faux', C('corail', debout(bouge(decoupe(X, .13, .02, dos=True), (0, -.065, 0)), (0, .2, 0))))

# ---------- décor ----------
def decor(nom, *ch, extra=()): modele(nom, 1, N(nom, list(ch)), *extra)
partie = lambda nom, p, piv, *ch: N(f'{nom}-{p}', list(ch), nom, piv)
decor('arbre', C('nuit', barre([(0, 0, 0), (.03, .7, 0)], .09, 7, .07, bouts=False)), extra=[partie('arbre', 'feuilles', (0, .55, 0), C('menthe', boule((0, .85, 0), (.38, .34, .38), 11, 7, gauche=.03), boule((.05, 1.24, .02), (.26, .25, .26), 9, 6, gauche=.03)))])
CONDO = [(-.13, -.1, .17, .6, 11), (.2, -.06, .13, .4, 10), (.02, .22, .12, .28, 9)]
decor('buisson', C('nuit', bouge(rond(.36, .03, 12, .01), (0, 0, .02))), extra=[partie('buisson', f'condo-{i+1}', (x, .03, z), C('violet', cyl((x, .03 + h/2, z), r, h/2, n, .02)), C('creme', bouge(tour([(r*.72, 0), (r*.72, .02), (0, .02)], n), (x, .03 + h, z)), ao=1)) for i, (x, z, r, h, n) in enumerate(CONDO)])
couche = lambda x, w, r: tour([(r, x-w), (r, x+w)], 9, (0, .24, 0), 'x')
decor('rocher', C('creme', tour([(0, -.32), (.12, -.32), (.16, -.28), (.16, .28), (.12, .32), (0, .32)], 9, (0, .24, 0), 'x')), C('corail', couche(-.18, .045, .168)), C('violet', couche(-.03, .045, .168)), C('bleu', couche(.12, .045, .168)), C('nuit', *[barre([(s*.3, .24, 0), (s*.42, .24, 0), (s*.42, 0, 0)], .03, 5, bouts=False) for s in (-1, 1)]))
decor('nuage', C('creme', boule((0, .24, 0), (.27, .24, .23), 10, 6), boule((.25, .16, .03), (.18, .16, .17), 9, 5), boule((-.26, .17, .0), (.17, .17, .17), 9, 5)))
decor('fleur', C('nuit', *[barre([(s*.05, 0, 0), (s*.05, .42, 0)], .025, 5, bouts=False) for s in (-1, 1)]), extra=[partie('fleur', 'led', (0, .4, 0), C('corail', cyl((0, .44, 0), .17, .035, 11, .015, fond=True)), C('lumiere', tour([(.13, .47), (.13, .6), (.11, .68), (.06, .73), (0, .74)], 11, lisse=True), ao=1))])
decor('lampadaire', C('nuit', cyl((0, .05, 0), .15, .05, 9, .02), barre([(0, .05, 0), (0, 1.15, 0), (0, 1.15, .24)], .045, 6)), C('corail', cyl((0, 1.1, .24), .19, .08, 11, .02, R2=.07)), extra=(N('lampadaire-lumiere', [C('lumiere', boule((0, 1.0, .24), .11, 9, 6), ao=1)], 'lampadaire', (0, 1.0, .24)),))
decor('slime', C('corail', tour([(.27, 0), (.34, .09), (.33, .24), (.24, .42), (.1, .55), (0, .6)], 13, lisse=True)))
decor('velo', C('nuit', *[anneau((0, .19, z), .16, .035, 13, 4, 'x') for z in (-.255, .255)], boite((0, .5, -.12), (.05, .025, .1), .015)),
      C('corail', *[barre(p, .028, 4) for p in (((0, .19, -.255), (0, .2, -.02)), ((0, .2, -.02), (0, .49, -.12)), ((0, .19, -.255), (0, .4, -.09)), ((0, .4, -.09), (0, .43, .17)), ((0, .2, -.02), (0, .43, .17)))]),
      C('creme', barre([(0, .19, .255), (0, .55, .14)], .03, 4, bouts=False), barre([(-.14, .56, .13), (.14, .56, .13)], .03, 5)))
