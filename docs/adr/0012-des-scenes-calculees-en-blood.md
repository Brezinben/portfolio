# 12. Des scènes calculées en Blood

**Statut :** proposée

## Le problème

Le porteur veut des animations ASCII plus riches que ce que le CSS permet : des milliers de
caractères qui bougent à chaque image. Il veut aussi essayer Blood, un langage qui compile vers
WebAssembly, sur un projet réel.

Blood est en pré-alpha, et sa documentation déconseille la production. La CI n'a pas de
compilateur Blood.

## La décision

Une scène a deux parties. Blood calcule l'état de la scène dans `scenes/<nom>/`. TypeScript dessine
cet état et porte le clavier, le texte et l'accessibilité dans `src/terminal/<nom>/`.

**Le module compilé est dans git.** `mise run scenes` vérifie, teste et compile les scènes vers
`src/assets/scenes/`. Le build du site ne demande donc pas Blood, et une panne de Blood ne bloque
pas une publication.

**Une scène se charge à la demande.** Elle suit l'ADR 0008. Le paquet principal porte `openScene` et
l'adresse du module, puis les passe au chunk paresseux. Un chunk qui importe `openScene` lui-même
partage une valeur avec le paquet principal, et la construction échoue.

**Une scène n'est jamais le seul chemin vers un contenu.** Sans WebAssembly, ou avec moins de
mouvement, le visiteur reçoit une image fixe et le même texte.

## Options considérées

**Tout en TypeScript.** Un outil de moins. Mais l'essai de Blood est un des buts.

**Rust.** Plus stable. Le porteur teste Blood, et le module compilé dans git limite le risque.

**WebGL ou WebGPU.** Blood n'a pas de paquet WebGL. Une grille de caractères tient dans un canvas 2D,
sans dépendre d'un GPU.

## Ce que cela coûte

Le module compilé peut dater d'une version antérieure de sa source : la CI ne le détecte pas. Qui
modifie `scenes/` lance `mise run scenes` et ajoute le module au même commit.
