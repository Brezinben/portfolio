# Portfolio Benjamin David

Portfolio personnel servi en pages statiques. Le contenu vit dans un fichier JSON
chargé au démarrage, séparé de la page, pour être modifié sans redéploiement.

Les documents parlent français. Le code parle anglais. Chaque terme ci-dessous
donne les deux noms : le terme canonique en français, et l'identifiant à employer
dans le code.

## Language

### Les trois zones

**Zone** (`zone`) :
Un conteneur encadré : les deux cartes du volet gauche, les trois volets, les trois
modales, le cadre de démarrage. Une zone porte un coin arrondi et ne prend jamais le focus.
_Avoid_: bloc, panneau, boîte, carte.

**Élément intérieur** (`inner`) :
Tout ce qui se dessine dans une zone : boutons, bascules, entrées de liste, suggestions. Un
élément intérieur reste à angle droit, et c'est lui qui prend le focus.
_Avoid_: contrôle, widget, item.

**Volet gauche** (`leftPane`) :
Colonne qui porte le bouton des options, la liste des sections et la liste des missions.
_Avoid_: menu, navigation, sidebar.

**Volet central** (`mainPane`) :
Colonne qui porte la commande en cours, le résultat, le journal, la ligne de saisie et la
barre d'état.
_Avoid_: session, terminal, corps.

**Volet de sortie** (`outputPane`) :
Colonne de droite, dont le contenu dépend de la section ouverte.
_Avoid_: panneau contextuel, aside, volet droit.

### Ce que la machine affiche

**Résultat** (`result`) :
Ce qu'une commande rend dans le volet central.
_Avoid_: sortie, output, retour.

**Sortie** (`output`) :
Le contenu du volet de droite. Jamais ce que rend une commande.
_Avoid_: contexte, détail.

**Journal** (`log`) :
Historique des commandes déjà exécutées, dans le volet central. Redimensionnable.
_Avoid_: historique, console, log.

**Ligne brute** (`RawLine`) :
Une ligne telle que l'interpréteur la rend. Trois formes : bandeau, jetons, ligne simple.
_Avoid_: ligne, item, entrée.

**Ligne mise en forme** (`ShapedLine`) :
Une ligne brute après passage par la coquille, qui calcule ce que le balisage ne sait pas
calculer. Un bandeau y devient un objet dessiné là où la ligne brute ne portait qu'un mot.
_Avoid_: ligne rendue, ligne finale.

**Frise** (`timeline`) :
La liste chronologique du volet central, dans les sections parcours et cursus. Une entrée
par ligne, de la plus récente à la plus ancienne. Dans parcours, une entrée ouvre la fiche
de sa mission quand elle en a une. Dans cursus, une entrée n'ouvre rien.
_Avoid_: parcours, chronologie, historique.

**Ton** (`tone`) :
La couleur de sens portée par une ligne ou un jeton. Cinq valeurs : `acc`, `fg`, `fg2`,
`ok`, `warn`. Toute valeur inconnue retombe sur `fg`. Un ton colore du texte : `acc` y
désigne l'ambre textuel, jamais l'ambre décoratif qui habille un glyphe.
_Avoid_: couleur, teinte, style.

**Log de boot** (`bootLog`) :
Lignes système affichées pendant le démarrage. Sans rapport avec le journal.
_Avoid_: journal système, console de démarrage.

### Le contenu

**Section** (`section`) :
Une des six entrées du portfolio, chacune avec sa commande et son ancre.
_Avoid_: page, onglet, rubrique.

**Mission** (`mission`) :
Une expérience professionnelle, présentée en fiche depuis le volet gauche.
_Avoid_: expérience, poste, projet.

**Cursus** (`cursus`) :
La section qui liste les formations et les certifications, sous forme de frise.
L'ancre `#formation` et la commande `cd formation` y mènent aussi : ce sont des alias.
_Avoid_: qualifications, diplômes.

**Formation** (`formation`) :
Une entrée du cursus obtenue par des études, du baccalauréat au titre professionnel.
Valeur de `kind`. Le mot ne nomme pas la section : voir Cursus.
_Avoid_: diplôme, études.

**Certification** (`certification`) :
Une entrée du cursus délivrée par un organisme après un examen, avec un lien de
vérification. Valeur de `kind`.
_Avoid_: badge (le mot nomme déjà le compteur des succès), attestation, diplôme.

**Étincelle** (`sparkle`) :
Le caractère `✨` qui suffixe la commande de recherche quand un modèle local répond.
`ask` et `ask✨` sont la même commande sous deux noms, et ils ne s'offrent jamais
ensemble : l'étincelle est la seule chose qui dise au visiteur qu'un modèle est là.
_Avoid_: icône, emoji, marqueur.

**Succès** (`achievement`) :
Ce qu'un visiteur débloque par une action qu'il a voulue. Vingt-neuf. Rien ne se débloque
en arrivant sur la page, rien ne se débloque au bout d'un délai : c'est ce qui sépare une
récompense d'une décoration. Acquis et vu sont deux états distincts, et la relance du badge
vit entre les deux. La clé d'un succès est stable : renommer son titre ne le re-verrouille
pas.
_Avoid_: trophée, badge, récompense, achievement.

**Badge** (`badge`) :
La coupe et le compteur du pied de page, qui ouvrent la liste des succès. Le trophée est
son icône, jamais la chose : un badge compte des succès, il n'en est pas un.
_Avoid_: trophée, coupe, compteur.

**Alerte** (`alert`) :
Le bandeau qui annonce un déblocage, au bas du volet de sortie. Dix secondes, une par
succès : deux déblocages rapprochés font la queue au lieu de s'écraser. Elle appartient au
moment du déblocage, et ne rejoue jamais une clé posée par une autre page. Le volet fermé,
elle n'existe pas, et le badge porte seul le signal.
_Avoid_: notification, toast, bandeau, popup.

**Outil d'agent** (`tool`) :
Une fonction que la page déclare à l'agent du navigateur par WebMCP : ouvrir une section,
chercher, changer de thème, proposer une idée. Une action passe par la ligne de commande,
donc le journal montre au visiteur ce que l'agent a fait. Seul `set_display_option` bascule
un réglage sans elle, car aucune commande ne le fait. Rien ne part avant un oui du
visiteur. Voir l'ADR 0010.
_Avoid_: serveur MCP, API, endpoint, commande.

**Recherche globale** (`globalSearch`) :
La troisième modale, ouverte par `⌘K`. Elle cherche dans le contenu structuré — sections,
missions, briques de stack, thèmes, succès, commandes — et rend une commande. `ask` cherche
dans la prose du corpus et rend un passage : les deux ne répondent pas à la même question.
Elle n'exécute rien elle-même. Une trouvaille pose sa commande sur la ligne de saisie et la
soumet, donc le volet central reste le seul endroit qui affiche un résultat.
_Avoid_: palette, command palette, spotlight, ⌘K.

**Trouvaille** (`hit`) :
Une entrée rendue par la recherche globale. Son rang est celui de la liste entière, jamais
celui de son groupe : c'est ce rang que les flèches déplacent.
_Avoid_: résultat, proposition, suggestion, match.

**Idée** (`pending`) :
Le texte que `/propose` envoie à l'auteur. Rien ne part avant un oui. Tant que l'idée
attend, la ligne de commande lit la saisie suivante comme la réponse.
_Avoid_: proposition, avis, suggestion, feedback.

**Proposition** (`suggestion`) :
Une entrée de la liste qui s'ouvre au-dessus de la ligne de commande pendant la frappe.
`Tab` ou la flèche droite l'applique. Elle complète la saisie, là où une trouvaille rend
une commande depuis la recherche globale.
_Avoid_: trouvaille, autocomplétion, hint.

**Complétion fantôme** (`ghost`) :
La fin de la première trouvaille, affichée en retrait derrière la saisie, et acceptée par
`Tab`. Elle n'apparaît que si cette trouvaille **commence** par la saisie : compléter vers
un libellé sans rapport se lirait comme une erreur de frappe. Sans fantôme, `Tab` garde son
rôle de navigation.
_Avoid_: autocomplétion, suggestion, aperçu.

**Fiche techno** (`techNote`) :
Texte attaché à une technologie de la stack, en trois parties : où, quoi, pourquoi.
_Avoid_: tooltip, détail techno, carte.

### Le comportement

**Boot** (`boot`) :
Séquence de démarrage. Elle attend le chargement du contenu et dure au minimum deux
secondes. Ce plancher a deux sorties : une touche ou un clic l'abrège, et un visiteur qui
demande moins de mouvement ne l'a pas du tout. Aucune des deux ne passe devant l'écran de
panique.
_Avoid_: chargement, splash, loader.

**Écran de panique** (`panicScreen`) :
Écran d'échec affiché quand le contenu ne se charge pas. Imite une panique Go.
_Avoid_: page d'erreur, écran 404.

**Glitch** (`glitch`) :
Cinq secondes d'affichage corrompu : texte en mojibake, couleurs du thème permutées,
tranches d'image décalées, mascotte qui explose. Trois gestes le déclenchent : cinq appuis
sur `Shift`, `/matrix`, et `/sudo` après son refus. Il ne se déclenche jamais tout seul, et
il ne se déclenche pas du tout chez qui demande moins de mouvement : le texte corrompu vit
dans les nœuds existants, et un lecteur d'écran y lirait du charabia. Terme technique
conservé en anglais, comme `seam` et `seed`.
_Avoid_: corruption, panne, mode développeur, bug.

**Mascotte** (`mascot`) :
Le slime. Il se déplace librement sur toute la fenêtre, et se plaque contre ses bords.
Décorative : un lecteur d'écran ne l'annonce jamais. La page introuvable est la seule
exception : la mascotte y est le seul contrôle, donc elle y est annoncée. Elle disparaît
quand le visiteur demande moins de mouvement. Le réseau coupé, elle dort : elle ne se déplace plus et ne répond plus,
ni à une commande, ni à la souris, jusqu'au retour du réseau.
Les messages que la page affiche disent « le slime ». Les réglages, la documentation et
les commentaires disent « la mascotte ». La forme `slime` reste une valeur de **Forme**.
_Avoid_: avatar, personnage.

**Forme** (`form`) :
La créature que la mascotte montre. Trois valeurs : `slime`, `cube`, `pingouin`. La commande
`/slime evolve` monte d'un cran, le troisième appel referme le cycle. La forme ne survit pas
à un rechargement, et chaque forme a sa propre feuille fusionnée, tirée à la demande.
_Avoid_: espèce, créature, skin, apparence, shape.

**État de la mascotte** (`mascotState`) :
Ce que la mascotte fait à un instant donné. Trente-cinq états, un seul à la fois. Les trois
formes portent les mêmes, dans le même ordre, avec le même nombre de cases.

Neuf états de vie : `idle`, `wink`, `jump`, `type`, `load`, `sleep`, `morph`, `boom`,
`reform`. Onze états de manipulation : `grab`, `dragLeft`, `dragRight`, les quatre plaquages
de bord `splatLeft`, `splatRight`, `splatFloor`, `splatCeiling`, et les quatre plaquages de
coin `splatCeilingLeft`, `splatCeilingRight`, `splatFloorLeft`, `splatFloorRight`. Six
expressions de commande : `alert`, `happy`, `laugh`, `sad`, `scared`, `drop`. Six activités :
`bike`, `coffee`, `goal`, `juggle`, `lift`, `train`. Trois transitions de forme :
`evolveCube`, `evolvePingouin`, `devolve`. Une transition bloque : rien ne la déloge avant
son terme.
_Avoid_: humeur, mood, émotion, pose.

**Plaquage** (`splat`) :
L'écrasement de la mascotte contre un bord de sa piste, ou contre un coin. Le sprite ne
dessine aucun mur : le côté plat est le bord de l'image, qui doit toucher le bord exact. Un
coin se teste avant un bord, sinon il se lit toujours comme un mur.
_Avoid_: collision, impact, choc.

**Activité** (`activity`) :
Un état où la mascotte manipule un accessoire, par opposition à une expression, qui se lit
sur le visage. Une activité raconte quelque chose : elle demande un contexte, elle ne se
tire jamais au hasard.
_Avoid_: action, occupation, animation.

**Feuille** (`sheet`) :
Image qui porte toutes les cases d'un état de la mascotte, sur une seule ligne. Une feuille
par état, un dossier par forme sous `src/assets/sprites/`. La construction les empile en une
image par forme ; seule celle du slime part au premier chargement.
_Avoid_: spritesheet, planche, atlas.

**Radio** (`radio`) :
Le lecteur que `/radio` installe dans le volet de sortie. Il ne lit aucun fichier et ne
reçoit aucun flux : le morceau se fabrique dans le navigateur. Aucun son ne part avant un
geste du visiteur, et quitter la commande ferme le contexte audio. Ce que la radio produit
s'appelle une musique ; la radio, elle, ne s'appelle jamais ainsi.
_Avoid_: lecteur, player.

**Seed** (`seed`) :
Le nombre de treize chiffres qui décide d'un morceau. Même seed, même morceau, à la note
près. C'est un **format**, pas un détail : l'ordre des tirages qui la lit ne change jamais
en son milieu, et `SEED_VERSION` en marque la version. Elle s'affiche groupée par trois,
et elle se saisit : c'est ce qui rend une écoute partageable. Terme technique conservé en
anglais, comme `seam`, et affiché tel quel : l'interface d'un terminal parle déjà `ls` et
`cd`.
_Avoid_: graine, clé, identifiant, nombre.

**Silhouette** (`silhouette`) :
Les hauteurs de repos du spectre, tirées de la seed. C'est l'image qu'on voit sans son, et
celle qui reste quand le visiteur demande moins de mouvement. Le gel est une image fixe
lisible, jamais une disparition.
_Avoid_: forme, shape, profil.

**Jauge de contexte** (`contextGauge`) :
Jauge de la barre d'état qui monte à chaque commande, et se vide avec une compaction
ironique quand elle est pleine.
_Avoid_: barre de progression, compteur.

**État du terminal** (`State`) :
Tout ce que la page tient en mémoire : la section ouverte, le journal, les réglages, les
minuteurs en vol, la position de la mascotte. Une interface le nomme champ par champ.
_Avoid_: store, modèle, contexte.

**Valeur figée** (`frozenValue`) :
Durée ou seuil arrêté après itération, qui ne doit pas redevenir un réglage.
_Avoid_: constante, paramètre, réglage.

**Raccourci** (`shortcut`) :
Une touche de caractère seule qui déclenche une action : `/`, `j`, `k`, et `m`, `q`, `r`,
`espace` sur la radio. Une bascule des options les coupe tous. Les flèches, Tab, Entrée et
Échap ne sont pas des raccourcis : ce sont la navigation elle-même.
_Avoid_: hotkey, touche rapide, binding.

### Le focus et le clavier

Ces règles valent pour tout élément intérieur. `tests/browser/clavier.spec.ts` vérifie les règles 1 à 7 et 10, et la règle 9 dans les options, la stack et la frise. `layout.spec.ts` vérifie la règle 8.

1. Tab et Shift+Tab ne sont jamais avalés. Seule exception : une proposition existe, et Tab
   la complète. Shift+Tab n'est jamais une complétion.
2. Un élément qui traite une touche la consomme. Le gestionnaire de la page ignore tout
   événement déjà consommé.
3. Le volet courant se lit sur l'élément qui a le focus, jamais sur un état mémorisé.
4. Une région qui défile garde ses flèches verticales.
5. Retirer un élément qui a le focus déplace d'abord le focus vers un élément connu. Le
   focus ne tombe jamais sur le corps de la page.
6. Une seule modale à la fois. Tant qu'elle est ouverte, le reste de la page est inerte.
   Un élément intérieur désactivé sort de toute boucle de tabulation.
7. Entrée appartient à l'élément qui a le focus.
8. Un contour de focus prend `--acc-text`, jamais `--acc`, et tient 3:1 contre le fond.
9. Une liste parcourue aux flèches n'a qu'un arrêt de tabulation.
10. Un message d'état passe par une région live toujours montée. Un nœud inséré déjà rempli
    n'annonce rien.
11. Un élément ne prend le focus que s'il a une action ou un contenu à lire.

### Le travail

**Seam** (`seam`) :
Point où le comportement se teste depuis l'extérieur. Ce projet en a exactement trois :
l'interpréteur de commandes et les règles du jeu, testés sans navigateur, et la page servie,
testée dans un navigateur réel. Terme technique conservé en anglais, employé tel quel dans les documents.
_Avoid_: couture, point de test, interface de test.

**Libellé de test** (`test label`) :
La phrase qui nomme un test. Elle s'écrit **en anglais** et **commence par `should`**,
alors que le reste des documents parle français : un libellé décrit un comportement
attendu, pas un écran, et il se lit dans la sortie d'un outil. Il dit ce que le code
doit faire, jamais comment il s'y prend.

    it("should keep the bar width, head included", …)
    test("should put the mascot to sleep while the network is cut", …)

Les tests unitaires emploient `it`, tenu par `jest/consistent-test-it`. Les tests
navigateur gardent `test` : `@playwright/test` n'exporte pas `it`. Les messages
d'assertion passent aussi en anglais, mais sans `should` — ce sont des explications
d'échec, pas des noms.
_Avoid_: nom de test, description, titre.

### Les artefacts

**Version terminal** (`index.html`) :
La page principale, interface à trois volets. Seule variante qui lit le contenu JSON.
_Avoid_: version principale, app.

**Page introuvable** (`404.html`) :
La page servie sur toute adresse que le site ne publie pas. Autonome : elle ne lit ni le
contenu, ni le point d'entrée. Elle reprend le thème choisi sur la version terminal, et la
mascotte y est le seul contrôle. Son style vit dans `404.css`, que la construction remet en
ligne. Sans rapport avec l'écran de panique, qui parle d'un contenu qui ne charge pas.
_Avoid_: page d'erreur, écran 404, 404.

**Version texte** (`texte.html`) :
Repli en une colonne, sans image. Cible du lien de secours de l'écran de panique. Contenu
écrit en dur, recopié de `content.json`. Composée en Atkinson Hyperlegible Next, la police
que la version terminal n'emploie pas. Un seul script, en tête : il pose `data-theme` à
partir du thème choisi sur la version terminal, et rien d'autre. La page reste entière sans
lui.
_Avoid_: version simple, version accessible, fallback.

**Source** (`src/`) :
Le dossier que l'on édite. Il porte du TypeScript et des modules : il n'est plus servable
tel quel, et l'ADR 0005 a retiré cette contrainte, devenue vestigiale. Ce qui reste vrai,
c'est que l'artefact n'en contient aucune référence. S'appelait `production/` jusqu'au
renommage.
_Avoid_: production, app, sources.

**Artefact compact** (`dist/`) :
Le dossier que la construction produit. Les trois mêmes pages que `src/`, sous forme
minifiée.
Hors de git. Les tests navigateur servent le même artefact, construit dans `dist.test/`.
_Avoid_: sortie, distribution, bundle.

**Construction** (`bun run build`) :
L'étape qui produit l'artefact compact à partir de `src/`.
_Avoid_: build, compilation, packaging.

**Contenu** (`content.json`) :
Fichier JSON chargé au démarrage, seule source de vérité du contenu de la version
terminal. Ses clés sont en anglais.
_Avoid_: données, config, payload.
