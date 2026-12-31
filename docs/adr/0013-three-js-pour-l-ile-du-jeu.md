# 13. three.js pour l'île du jeu

**Statut :** acceptée

## Le problème

La commande `/surprise-me` ouvre une île en 3D : des machines modelées, des ombres, un halo la nuit,
des centaines d'objets qui glissent sur des tapis. Le site n'avait aucune dépendance de rendu. Il
tient son premier chargement sous 150 Ko, et le jeu ne doit pas y toucher.

## Options considérées

**WebGL 2 écrit à la main.** Le plus léger. Il faut alors écrire un lecteur de glTF, les ombres, le
halo et la lumière d'ambiance. Ce code n'apprend rien au visiteur et se casse sur chaque carte
graphique.

**Une image isométrique en CSS ou en SVG.** Pas de carte graphique à gérer. Mais chaque machine a des
parties qui bougent, quatre sens et un éclairage de nuit : le nombre d'images explose.

**three.js.** Il lit le fichier 3D, dessine les copies par lots et gère les ombres et le halo.

## La décision

three.js, en version épinglée, dans un chunk à part (ADR 0008). La page ne le demande qu'à la
commande, ou à l'adresse `#jeu`.

- **Les règles ignorent three.js.** Seul `src/game/screen/scene/` l'importe. Le reste du jeu se teste
  sans navigateur.
- **Trois finesses du même fichier 3D.** Un téléphone charge `light`. Les autres écrans chargent
  `medium`, puis `fine` en fond si la carte graphique tient 50 images par seconde.
- **Les gestes viennent du fichier 3D.** Le code choisit seulement quand une machine joue le sien.

## Ce que cela coûte

Mesures du 2026-12-30, avec gzip, le plafond étant tenu par `tests/browser/budget.spec.ts` :

| Fichier | Poids | Plafond |
|---|---|---|
| Code du jeu, three.js compris | 185 Ko | 200 Ko |
| Modèles `medium` | 170 Ko | 200 Ko |
| Modèles `light` | 107 Ko | 200 Ko |
| Modèles `fine`, en fond | 601 Ko | aucun |

- Le serveur doit compresser les fichiers `.glb` : bruts, ils pèsent de 0,6 à 2,2 Mo.
- Un navigateur sans WebGL 2 n'a pas le jeu. Le journal du terminal le dit.
- Une montée de version de three.js demande de revoir l'île à l'œil : ses matières et sa lumière
  changent sans erreur de type.
