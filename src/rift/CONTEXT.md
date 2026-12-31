# La faille

Le voyage entre le terminal et le jeu, après `/surprise-me`. WebGL 2 pur, sans bibliothèque, dans son propre
chunk. Une porte : `open.ts`. Elle reçoit la promesse du jeu et ne connaît du jeu que son image.

`trip.ts` tient le rythme et reste pur : `tests/unit/rift-trip.test.ts` le teste sans navigateur.

## Language

**Faille** (`rift`) :
Le plan plein écran qui casse la page et mène à l'île.
_Avoid_: portail, transition, intro.

**Verre** (`crack`) :
La page du visiteur, fissurée puis tombée. Un **éclat** au repos est transparent et laisse voir la vraie
page. Un éclat qui tombe porte la page redessinée par `page.ts`.

**Voyage** (`trip`) :
Le temps entre la chute du verre et l'arrivée. Il se compte en boucles.
_Avoid_: animation, séquence.

**Boucle** (`LOOP`) :
Un tour du tunnel, sans couture : toutes les vitesses divisent sa durée.

**Époque** (`era`) :
Une année, une phrase et un objet du tunnel. Une nouvelle époque se vérifie dans une source avant d'entrer.
_Avoid_: âge. Un âge appartient au jeu.

**Lettres** (`letters`) :
La part de l'image montrée en caractères. Chaque **cellule** prend le caractère dont la forme est la plus
proche de l'image.

**Arrivée** (`arrival`) :
Le jeu, prêt mais arrêté. La faille le démarre sous elle, montre sa vraie image en caractères, puis s'efface.
