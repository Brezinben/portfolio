# Un token à la fois

Le jeu qu'ouvre `/surprise-me` : ses règles, puis son écran dans `screen/`.

**Les règles sont pures et à pas fixes.** Les modules de ce dossier ignorent le DOM, three.js, l'horloge et le hasard. Le même
état donne toujours la même suite. C'est le troisième seam du projet.

Deux portes : `src/game.ts` pour les règles, `screen/open.ts` pour l'écran. L'écran lit la partie. Il la
change par les fonctions de `session.ts` et de `hand.ts`, jamais en écrivant dedans.

## Language

### Ce qui circule

**Token** (`tokens`) :
La monnaie du jeu. Le Modèle en rend à chaque bouchée.
_Avoid_: jeton, pièce, argent.

**Objet** (`item`) :
Ce qu'une machine rend et ce qu'un tapis porte. Sept objets de production, puis le bit :
donnée (`sample`), jeton (`chunk`), vecteur (`vector`), idée (`thought`), réponse (`answer`),
action (`action`), monde (`world`), bit (`bit`).
_Avoid_: ressource, matière, token pour un jeton. L'idée de `/propose` (`pending`) est autre chose.

**Vrai, faux** (`truth`) :
La valeur portée par chaque objet. Pour un bit, c'est le bit lui-même. Pour un autre objet, faux
veut dire qu'une Carte graphique s'est trompée en amont.
_Avoid_: erreur, valide, valeur (la valeur est un nombre de tokens).

**Confiance** (`trust`) :
La part de vrai dans ce que le Modèle a mangé récemment, entre 0 et 1. Elle multiplie les gains.
_Avoid_: réputation, qualité.

### Le plateau

**Plateau** (`board`) :
La grille où vivent les pièces. L'île en a un, chaque épreuve a le sien.
_Avoid_: carte, terrain, grille.

**Île** (`island`) :
Le plateau de l'usine. Elle s'agrandit en cinq tailles (`ISLANDS`).

**Pièce** (`piece`) :
Tout ce qui occupe des cases. Quatre familles : machine, flux, logique, pièce fixe. Une pièce fixe
ne se déplace pas et ne se vend pas.
_Avoid_: bâtiment, entité, bloc.

**Machine** (`machine`) :
Une pièce qui transforme des objets. Box internet (`modem`), Petit PC (`computer`), Puce à vecteurs
(`chip`), Lampe à lave (`lavaLamp`), Carte graphique (`gpu`), Agent (`agent`), Serveur-monde
(`worldServer`), Grand Œil (`eye`).
_Avoid_: usine (l'usine est l'ensemble des pièces posées). L'agent du navigateur (`tool`) est autre chose.

**Pièce de flux** (`flow`) :
Une pièce qui transporte : tapis (`belt`), Switch (`splitter`), Pont (`bridge`), Pare-feu
(`filter`), Grue (`crane`).

**Pièce de logique** (`logic`) :
Une pièce d'épreuve qui calcule sur des bits : Transistor (`transistor`), Inverseur (`inverter`),
Hub USB (`hub`), Barrette mémoire (`memory`).

**Modèle** (`core`) :
La pièce fixe au centre de l'île, qui mange les objets et rend des tokens.
_Avoid_: cœur, cerveau, noyau.

**Sens** (`turn`) :
Le nombre de quarts de tour d'une pièce ou d'un déplacement. 0 va vers le bas du plan, 1 vers la
droite, 2 vers le haut, 3 vers la gauche.
_Avoid_: rotation, orientation, direction.

**Port** (`port`) :
Une case voisine d'une pièce, où un objet entre ou sort. Un rejet est la sortie de côté du
Pare-feu. Le port dessiné sur le modèle 3D et le port du moteur sont la même donnée.
_Avoid_: prise, bec, connecteur.

**Tracé** (`route`) :
Les cases d'un tapis que le joueur tire, avec un seul coude. Une case acceptée porte une action, une
case refusée porte un **refus** (`refusal`) : sa raison. Un tracé se pose en entier ou pas du tout.
_Avoid_: chemin, ligne, liaison.

**Plan** (`plan`) :
Des pièces écrites en texte, une case par signe. `plan.ts` donne l'alphabet.

### Jouer

**Partie** (`session`) :
Tout ce qui dure d'une image à l'autre : le plateau, les tokens, les niveaux et les recherches. Elle
avance par pas fixes, et la **sauvegarde** (`save`) l'écrit en texte.
_Avoid_: état, monde, session du terminal.

**Main** (`hand`) :
Ce que le joueur tient et vise : un outil, une pièce soulevée ou le bout d'un tapis. La souris, le
doigt et le clavier passent tous par elle.
_Avoid_: curseur, sélection, inventaire.

**Conseil** (`advice`) :
La phrase qui dit quoi faire maintenant. Le jeu n'a pas d'autre tutoriel.
_Avoid_: aide, astuce, tutoriel.

**Geste** (`gesture`) :
L'animation d'un modèle 3D, écrite dans le fichier 3D. Une machine à l'arrêt n'en joue aucun.
_Avoid_: animation, mouvement (le mouvement est le réglage du joueur).

**Finesse** (`fineness`) :
La richesse de l'image : ses modèles 3D, ses pixels, son halo, ses ombres, ses contours. Le jeu la baisse seul
quand la carte graphique ne suit pas. Le réglage « Image » donne au joueur le dernier mot.
_Avoid_: qualité, définition, niveau (réservé aux objets).

### Durer

**Niveau** (`level`) :
Le cran d'amélioration d'un maillon de la chaîne. Il augmente la valeur de tout objet fabriqué après
lui.

**Recherche** (`research`) :
Un nœud du premier arbre. Il se paie en tokens et disparaît au réentraînement, sauf les
rangs qu'une amélioration garde.

**Poids** (`weight`) :
La monnaie qui survit au réentraînement.
_Avoid_: « budget de poids », qui parle des fichiers de la page.

**Amélioration** (`upgrade`) :
Un nœud du second arbre. Elle se paie en poids et reste pour toujours.

**Réentraîner** (`retrain`) :
Rendre l'usine, les tokens et les recherches contre des poids.
_Avoid_: prestige, recommencer, replier.

**Fantôme** (`ghost`) :
L'image d'une pièce qui n'est pas posée. Verte ou rouge, elle répond à l'action du joueur. Bleue, elle
montre l'ancienne usine, qui se rebâtit pièce par pièce après un réentraînement.
_Avoid_: aperçu, brouillon.

**Absence** (`away`) :
Le temps passé loin de la partie. L'usine le paie à sa dernière cadence, dans une limite d'heures.
_Avoid_: sieste, mode hors ligne.

**Fin** (`ending`) :
La réponse du joueur quand le Grand Œil a mangé assez de mondes. La partie continue après elle.

### Les épreuves

**Épreuve** (`trial`) :
Un plateau où le joueur bâtit un circuit. Les Piles (`battery`) donnent des bits, le Juge (`judge`)
compare la suite reçue à la suite attendue. L'ordre des bits compte, leur vitesse ne compte pas.
_Avoid_: niveau, puzzle, défi.

**Atelier** (`workshop`) :
L'écran d'une épreuve ouverte : son plateau, ses bits et les boutons de l'essai. L'île travaille derrière lui.
_Avoid_: laboratoire, éditeur.

**Chantier** (`site`) :
Le plateau où agit la main, avec la réserve qui le paie : l'île, ou une épreuve, où tout est gratuit.
