# État des scripts de modèles

- `net.py` : volumes francs à petit chanfrein (boîte, tour, barre, découpe, gommette), repère glTF.
- `formes.py` : les 39 modèles. `PORTS` donne la sorte, la position et la direction de chaque port.
- `construire.py [noms]` : occlusion par sommet → `cache/`. `exporter.py` : `cache/` → `../jeu/modeles.glb`, écrit de façon atomique.
- `controle.py` : contrat et ports, lus dans le GLB.
- `voir.sh <version> [a b c d f r]` : planches. `f` et `r` : tapis branchés sur les ports, vue avant et vue arrière.
- `ancien/` : version pâte à modeler, abandonnée. Ses scripts ne tournent plus tels quels.

## Repères pour le jeu

- `coeur` (socle) > `noyau` (cube de 27 cellules, pivot à y = 1,16) > `poids` (cellule `lumiere`, au centre au repos).
- Pas entre deux cellules : 0,58 en x, y et z. `poids.position` vaut (i, j, k) × 0,58, avec i, j et k dans -1, 0, 1.
- `tapis`, `virage-g`, `virage-d` et `pont` ont chacun un enfant `fleches`. Le chargeur GLTF de three renomme les doublons (`fleches_1`…) : lire `userData.name`.
- Corps à 0,10 case du bord au moins, sauf les ports. Pied `nuit` en retrait, haut de 0,07, dont 0,06 visible.
