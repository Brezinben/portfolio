# Croquis : la faille et « Un token à la fois »

Cette branche porte deux croquis jouables. Elle n'a aucun historique commun avec `main` et ne se
fusionne pas. L'issue [#77](https://github.com/Brezinben/portfolio/issues/77) dit quoi construire ; cette branche montre à quoi cela
ressemble et contient les règles exactes.

![L'usine complète, de nuit](captures/usine.jpg)

## Lancer les croquis

```sh
python3 -m http.server 4491 --bind 127.0.0.1
```

- Le jeu : <http://127.0.0.1:4491/jeu/index.html>. Il charge three.js et la police depuis un CDN.
- La vitrine des modèles : <http://127.0.0.1:4491/jeu/vitrine.html>. Chaque pièce y joue ses gestes.
- La faille : <http://127.0.0.1:4491/faille/index.html>.

Paramètres utiles du jeu :

- `?scene=<nom>` ouvre une partie déjà avancée. `essais/scenes.mjs` donne les noms.
- `?finesse=leger`, `moyen` ou `fin` choisit la version des modèles 3D.
- `?fixe` ignore la sauvegarde. Ajoute-le toujours pour un essai ou une capture.
- `window.jeu` pose un état, avance le temps et mesure. `window.jeuPret` vaut `ok` quand la page est prête.

Dans la faille, `window.croquis.seek(3.3)` fige l'image à 3,3 secondes.

## Où trouver quoi

| Dossier | Contenu |
|---|---|
| `jeu/donnees.js` | Toutes les valeurs et tous les textes : objets, machines, recherches, poids, épreuves, îles |
| `jeu/moteur.js` | La grille, les tapis, les machines et les bits. Pur, à pas fixes |
| `jeu/economie.js` | Prix, gains, réentraînement. Pur |
| `jeu/rendu.js` | three.js : matières, lumière, contours, ports affichés pendant la pose d'un tapis |
| `jeu/gestes.js` | Lit les gestes dans le fichier 3D et décide quand chaque pièce joue. Pur |
| `jeu/modeles-*.glb` | Les 43 modèles et leurs 25 gestes, en trois finesses |
| `jeu/jeu.js` | Gestes, panneaux, options, sauvegarde |
| `faille/` | `faille.js` porte les shaders. `bun faille/assemble.ts` réécrit `index.html` |
| `essais/` | Preuves des circuits, simulateur d'équilibrage, gestes, mesures |
| `modeles/` | Scripts Python (`bpy`) des modèles. `modeles/ETAT.md` donne le contrat du fichier 3D |
| `captures/` | Écrans du style retenu. `captures/styles/` montre les six styles comparés |

## Vérifier

```sh
bun essais/simulateur.js      # joue une partie entière et affiche les étapes
bun essais/cout-moteur.js     # coût d'un pas du moteur
bun test ./essais/rythme.test.js  # rythme des gestes
node <chemin>/essais/gestes.mjs   # à lancer depuis un clone de main, où Playwright est installé
```

`essais/audit-boutons.mjs <scène>…` se lance de la même façon et relève chaque bouton : nom, taille,
police, contraste. Les deux scripts attendent le jeu sur le port 4491. La variable `CROQUIS` donne une
autre adresse.

`bun essais/routeur.js` cherche de nouvelles solutions aux épreuves et écrase `jeu/solutions.js`.
Le tirage change à chaque lancement : garde le fichier actuel si ses circuits te conviennent.

## Ce que ce code ne respecte pas

Les croquis ont servi à décider. Leur code est en français et sans types. Il ne suit ni le
lint, ni les règles de nommage de `main`. Reprends les règles, les valeurs, les shaders et les
modèles. Réécris le reste en TypeScript, test d'abord.
