# Modèles 3D

Les modèles du jeu, leurs gestes et leurs ports. Le jeu charge `../jeu/modeles-<finesse>.glb` tel quel.
Les trois finesses portent les mêmes nœuds, les mêmes pivots, les mêmes ports et les mêmes gestes.

## Choisir la finesse

| Finesse | Triangles | Poids brotli | Usage |
|---|---|---|---|
| `leger` | 11 000 | 71 Ko | Téléphone, « belle lumière » coupée |
| `moyen` | 23 000 | 100 Ko | Premier chargement partout ailleurs |
| `fin` | 88 000 | 291 Ko | En fond après l'arrivée sur l'île, si la carte graphique suit |

`changerFinesse` dans `../jeu/rendu.js` échange les géométries en place. Le jeu reste ouvert.
Compresse ces fichiers en brotli : bruts, ils pèsent de 0,6 à 2,2 Mo.

## Contrat du fichier

- **Nœuds.** Une racine par modèle, puis `<modèle>-<partie>`. Tous les noms sont uniques. Au repos,
  aucun nœud ne porte de rotation ni d'échelle : la translation donne le pivot.
- **Gestes.** Une animation par modèle animé, du même nom que lui. Elle déplace, tourne ou étire des
  parties rigides : `InstancedMesh` suffit. `extras.duree` donne les secondes.
  Chaque geste part du repos et y revient. Seuls les signes de port ouverts portent `extras.boucle: true`.
- **Ports.** `extras.ports` de la racine : `sorte`, `x`, `z`, `sens`, `echelle`. Le corps montre une arche
  pour une entrée et un toboggan pour une sortie. Les signes `port-entree`, `port-sortie`, `port-rejet` et
  `port-ferme` sont des modèles à part : pose-les quand la personne tient un tapis.
- **Matières.** Couleur unie, sans texture. `COLOR_0` porte l'occlusion en gris. `extras.lueur` donne la force
  de la lumière : elle monte avec la rareté de l'objet.
- **Verre.** La matière `verre` ne se dessine qu'en teinte transparente. Le contour (coque inversée)
  fait le fond sombre de la lampe.

## Rythme des gestes

`../jeu/gestes.js` est la référence, `../essais/rythme.test.js` la preuve.

- Une machine attend de 5 à 10 secondes au hasard, joue une fois, puis attend de nouveau.
- Une machine dont la voisine joue attend la fin de ce geste.
- Une machine arrêtée reste immobile. Le décor attend de 8 à 20 secondes, deux gestes à la fois au plus.
- L'option « Animations : Aucune », choisie d'office si le système demande moins de mouvement, coupe tous les gestes.

## Repères

- `coeur` : trois étages, `coeur-etage-1` à `-3`, de neuf cubes. Pas de 0,58 sur chaque axe.
- `coeur-poids` est le cube allumé. Il change de cellule et suit l'étage qui le porte : sans cela, il
  sort du cube quand l'étage tourne.
- `grue-fleche` suit l'état du moteur. Son geste n'agite que `grue-crochet`.
- Le corps reste à 0,10 case du bord. Seuls les ports touchent le bord.

## Modifier

```sh
export PYTHON=<python qui porte bpy et numpy>
./tout.sh leger moyen        # construit, exporte et contrôle ; sans argument : les trois finesses
FINESSE=moyen $PYTHON construire.py projecteur && FINESSE=moyen $PYTHON exporter.py   # un seul modèle
```

- `net.py` : volumes et finesses. `formes.py` : modèles et `PORTS`. `gestes.py` : gestes.
- `construire.py` calcule l'occlusion dans `cache/`. `exporter.py` écrit le GLB.
- `controle.py` vérifie le contrat ci-dessus. Termine sur « CONTRAT TENU » dans les trois finesses.
- Un geste modifié demande `exporter.py` seul. Lance les exports avant les contrôles : le contrôle compare
  les trois fichiers.

Regarde le résultat dans `../jeu/vitrine.html`. `../essais/photo.mjs` en tire une image et
`../essais/film.mjs` range les images d'un geste.
