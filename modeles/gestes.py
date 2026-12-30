"""Les gestes : une animation courte par modèle, écrite dans le GLB.
Un geste part de la pose de repos et y revient. Le jeu le joue une fois, puis attend.
GESTES[modèle] = (durée, {nœud: {'t': décalage, 'r': angles x y z, 's': échelle}}), à 30 images par seconde."""
import numpy as np
from formes import LAVE

IPS = 30; GESTES = {}; TAU = 2*np.pi
def lisse(t, a, b): x = np.clip((t - a)/(b - a), 0, 1); return x*x*(3 - 2*x)
def ressort(t, t0, d=.5, f=2.2):
    """Passe de 0 à 1 à partir de t0, dépasse, puis se pose. d : temps pour arriver."""
    x = np.maximum(t - t0, 0)/d; return np.where(t <= t0, 0, 1 - np.exp(-4.2*x)*np.cos(f*np.pi*x/1.6))
def toc(t, t0, f=3.2, k=4.5):
    """Oscillation amortie après un choc : part de 0, revient à 0."""
    x = np.maximum(t - t0, 0); return np.exp(-k*x)*np.sin(TAU*f*x)
def bosse(t, t0, d): x = np.clip((t - t0)/d, 0, 1); return 4*x*(1 - x)

class Geste:
    def __init__(s, nom, T, boucle=False): s.T, s.t, s.n = T, np.arange(round(T*IPS) + 1)/IPS, {}; s.boucle = boucle; GESTES[nom] = s; s.nom = nom
    def bouge(s, partie, x=0, y=0, z=0, rx=0, ry=0, rz=0, e=0, sx=1, sy=1, sz=1):
        """e : étirement vertical à volume constant."""
        k = len(s.t); f = lambda a: np.broadcast_to(np.asarray(a, float), k); e = f(e); l = 1/np.sqrt(1 + e)
        s.n[f'{s.nom}-{partie}'] = dict(t=np.stack([f(x), f(y), f(z)], 1), r=np.stack([f(rx), f(ry), f(rz)], 1), s=np.stack([f(sx)*l, f(sy)*(1 + e), f(sz)*l], 1))
    def saut(s, partie, t0, h, d=.36, e=.28, **k):
        """Se ramasse, saute, s'écrase à l'arrivée et vibre."""
        t = s.t; s.bouge(partie, y=h*bosse(t, t0 + .1, d), e=-e*.8*bosse(t, t0 - .06, .18) + e*bosse(t, t0 + .1, d*.7) - e*1.1*np.where(t > t0 + .1 + d, np.exp(-7*(t - t0 - .1 - d))*np.cos(TAU*3*(t - t0 - .1 - d)), 0)*lisse(t, t0 + .1 + d, t0 + .16 + d), **k)

# ---------- machines ----------
g = Geste('puits', 1.9); t = g.t                                   # le signal part du point et gagne les deux arcs
for i, t0 in ((1, .3), (2, .5), (3, .72)):
    k = 1 - lisse(t, 0, .18)*(1 - .001) + (1 - .001)*ressort(t, t0, .42); g.bouge(f'onde-{i}', sx=k, sy=k, sz=k)
for p, s in (('g', -1), ('d', 1)): g.bouge(f'antenne-{p}', rz=s*.24*toc(t, .3, 2.6, 3.6), rx=.08*toc(t, .3, 2.6, 3.6))

g = Geste('decoupeur', 2.)                                         # les touches tapent, le texte s'écrit
for i, t0 in ((1, .1), (2, .28), (3, .46)): g.bouge(f'touches-{i}', y=-.05*bosse(g.t, t0, .16) + .07*bosse(g.t, t0 + .16, .22) - .03*toc(g.t, t0 + .38, 4, 8))
t = g.t; g.bouge('ecran', rx=-.13*toc(t, .3, 2.4, 3.4)); g.bouge('texte', sx=1 - .98*lisse(t, .1, .24) + .98*ressort(t, .6, .5, 1.6))

g = Geste('boussole', 2.3); t = g.t                                # l'aiguille cherche sa direction, les transistors sautent en rond
g.bouge('aiguille', ry=TAU*ressort(t, .15, 1.35, 1.7), e=.12*toc(t, .15, 2, 3))
for i in range(4): g.saut(f'transistor-{i+1}', .1 + .2*i, .2)

g = Geste('projecteur', 5.8); t = g.t                              # la lave monte, se croise, se colle et retombe
monte = ressort(t, .4, 1.9, 1.15)*(1 - ressort(t, 3.2, 1.7, 1.25)); descend = ressort(t, .75, 1.9, 1.15)*(1 - ressort(t, 3.45, 1.7, 1.25)); v = lambda a: np.gradient(a, g.t)
contact = np.exp(-((t - 1.35)/.3)**2) + np.exp(-((t - 4.05)/.3)**2)
def bulle(i, y, x=0, z=0, plus=0, **k): g.bouge(f'lave-{i}', x=x, y=y, z=z, e=np.clip(.55*np.abs(v(y)), 0, .4) + plus, **k)
bulle(1, .40*monte, .06*contact, .04*contact, -.16*contact + .1*toc(t, 2.1, 1.3, 1.6)); bulle(2, -.40*descend, -.08*contact, -.03*contact, -.14*contact + .1*toc(t, 2.4, 1.4, 1.6))
bulle(3, .2*np.sin(TAU*lisse(t, .5, 4.9)), -.1*(1 - np.cos(TAU*lisse(t, .5, 4.9)))/1.6, .05*np.sin(TAU*lisse(t, .5, 4.9)))
k4 = 1 - .96*lisse(t, .9, 1.35) + .96*ressort(t, 2.7, .7); g.bouge('lave-4', x=.1*lisse(t, .8, 1.35)*(1 - lisse(t, 2.7, 3.1)), sx=k4, sy=k4, sz=k4)
k5 = 1 - .96*lisse(t, 1.6, 2.1) + .96*ressort(t, 3.6, .7); g.bouge('lave-5', y=-.12*lisse(t, 1.5, 2.1)*(1 - lisse(t, 3.6, 4.)), sx=k5, sy=k5, sz=k5)
g.bouge('fond', e=.35*toc(t, .4, 1.4, 1.5) - .3*np.where(t > 4.3, toc(t, 4.3, 1.6, 2.2), 0))

g = Geste('cerveau', 2.4); t = g.t                                 # les ventilateurs prennent un tour, le cerveau bat deux fois
g.bouge('ventilo-g', rz=-2*TAU/5*4*ressort(t, .05, 1.1, 1.3)); g.bouge('ventilo-d', rz=2*TAU/5*4*ressort(t, .15, 1.1, 1.3))
g.bouge('mou', e=.13*toc(t, .3, 2.6, 4) + .16*toc(t, .95, 2.6, 4))

g = Geste('agent', 2.8); t = g.t                                   # l'Agent penche la tête, cligne, puis tape
g.bouge('tete', rz=.2*(ressort(t, .1, .45) - ressort(t, 1.35, .45)), y=.05*toc(t, .1, 2.4, 4)); g.bouge('antenne', rz=-.55*toc(t, .12, 3, 2.4) + .45*toc(t, 1.37, 3, 2.6))
g.bouge('yeux', sy=1 - .9*bosse(t, .75, .18) - .9*bosse(t, 1., .18))
frappe = lisse(t, .5, .7)*(1 - lisse(t, 2.2, 2.5)); g.bouge('bras-g', rx=.2*np.sin(TAU*3.4*t)*frappe); g.bouge('bras-d', rx=-.2*np.sin(TAU*3.4*t)*frappe)

g = Geste('maquette', 2.8); t = g.t                                # la planète saute et fait un tour, sa lune aussi, les tiroirs claquent
g.saut('globe', .1, .26, .5, .2, ry=TAU*ressort(t, .15, 1.1, 1.2)); g.bouge('lune', ry=-TAU*lisse(t, .1, 2.5), y=.1*np.sin(TAU*lisse(t, .1, 2.5)))
for i in range(3): g.bouge(f'tiroir-{i+1}', z=.13*(ressort(t, .5 + .14*i, .35) - ressort(t, 1.25 + .14*i, .35)))

g = Geste('coeur', 3.2); t = g.t                                   # deux étages tournent d'un quart, puis reviennent
g.bouge('etage-3', ry=TAU/4*(ressort(t, .1, .55) - ressort(t, 1.75, .55))); g.bouge('etage-1', ry=-TAU/4*(ressort(t, .55, .55) - ressort(t, 2.05, .55)))
g.bouge('etage-2', e=.05*toc(t, .1, 3, 4) + .05*toc(t, 1.75, 3, 4))

g = Geste('oeil', 3.); t = g.t                                     # il regarde à gauche, à droite, puis cligne
g.bouge('iris', ry=-.42*ressort(t, .1, .35) + .84*ressort(t, .85, .35) - .42*ressort(t, 1.6, .35)); g.bouge('paupiere', rx=2.6*(lisse(t, 2.0, 2.16) - lisse(t, 2.24, 2.46)))
for i in range(4): g.bouge(f'tiroir-{i+1}', z=.1*(ressort(t, .3 + .12*i, .35) - ressort(t, 1.1 + .12*i, .35)))

g = Geste('grue', 2.6); g.bouge('crochet', rx=.16*toc(g.t, .05, .9, 1.4), rz=.07*toc(g.t, .05, 1.2, 1.5))   # le bras, lui, suit le moteur

# ---------- pièces 1×1 ----------
g = Geste('separateur', 1.5)
for i, (x, z) in ((1, (-1, 0)), (2, (0, 1)), (3, (1, 0))):
    a = .1*bosse(g.t, .1 + .2*i, .3) - .03*toc(g.t, .4 + .2*i, 4, 7); g.bouge(f'fleche-{i}', x=x*a, z=z*a, y=.08*bosse(g.t, .1 + .2*i, .3))
g = Geste('trieur', 1.7); g.bouge('volet', ry=.6*toc(g.t, .15, 1.6, 2.6)); g.saut('brique', .3, .16)
g = Geste('copieur', 1.4); g.saut('fiche', .15, .2, rz=.12*toc(g.t, .6, 3, 5))
g = Geste('nand', 1.4); g.bouge('corps', rz=.13*toc(g.t, .08, 2.6, 3.4), e=.08*toc(g.t, .08, 3, 4))
g = Geste('non', 1.5); g.bouge('bascule', rz=-.42*(ressort(g.t, .1, .28) - ressort(g.t, .75, .28)))
g = Geste('memoire', 1.6)
for i in range(3): g.saut(f'puce-{i+1}', .1 + .18*i, .17, .32, .2)
g = Geste('source', 1.4); g.saut('pile', .12, .15, .34, .2)
g = Geste('cible', 1.3); t = g.t; k = 1 - .95*lisse(t, .02, .16) + .95*ressort(t, .3, .42); g.bouge('coche', sx=k, sy=k, sz=k, rz=.2*toc(t, .35, 3, 5))

# ---------- décor ----------
g = Geste('arbre', 1.8); g.bouge('feuilles', rz=.1*toc(g.t, .05, 1.6, 2.6), e=.1*toc(g.t, .05, 2.2, 3))
g = Geste('buisson', 1.5)
for i in range(3): g.saut(f'condo-{i+1}', .1 + .16*i, .16, .32, .22)
g = Geste('fleur', 1.3); g.bouge('led', e=.3*toc(g.t, .05, 3, 4), rz=.12*toc(g.t, .05, 2.2, 4))

# ---------- ports : en boucle tant que le joueur relie ----------
for nom, s in (('port-entree', -1), ('port-sortie', 1), ('port-rejet', 1)): g = Geste(nom, 1., True); a = np.abs(np.sin(np.pi*g.t)); g.bouge('signe', z=s*.1*a, y=.03*a)
g = Geste('port-ferme', .6); g.bouge('signe', x=.06*toc(g.t, .02, 6, 6))

# Un geste qui n'arrive pas exactement au repos ferait un saut à l'écran : les derniers 0,3 s l'y ramènent.
REPOS = dict(t=0., r=0., s=1.)
for g in GESTES.values():
    if g.boucle: continue
    w = (1 - lisse(g.t, g.T - .3, g.T))[:, None]
    for q in g.n.values():
        for k, a in q.items():
            tours = np.round(a[-1]/TAU)*TAU if k == 'r' else REPOS[k]           # un tour complet est aussi un repos
            q[k] = tours + (a - tours)*w; q[k][0] = REPOS[k]; q[k][-1] = tours
