# Carte des contextes

Le dépôt porte quatre contextes. Les trois premiers sont les trois seams que `CONTEXT.md`
déclare : l'interpréteur de commandes et les règles du jeu, testés sans navigateur, et la page
servie, testée dans un navigateur réel.

| Contexte | Dossier | Glossaire | Testé par |
|---|---|---|---|
| Interpréteur | `src/interpret/` | [`src/interpret/CONTEXT.md`](src/interpret/CONTEXT.md) | `tests/unit/` |
| Coquille | `src/terminal/` | [`src/terminal/CONTEXT.md`](src/terminal/CONTEXT.md) | `tests/browser/` |
| Jeu | `src/game/` | [`src/game/CONTEXT.md`](src/game/CONTEXT.md) | `tests/unit/game-*.test.ts` |
| Faille | `src/rift/` | [`src/rift/CONTEXT.md`](src/rift/CONTEXT.md) | `tests/unit/rift-trip.test.ts`, `tests/browser/rift.spec.ts` |

Le [`CONTEXT.md`](CONTEXT.md) racine reste le glossaire du produit : les zones, le
contenu, le comportement, les artefacts. Un terme qui parle de ce que le visiteur voit y
appartient. Un terme qui parle de la structure d'un contexte appartient au glossaire de
ce contexte.

Le jeu ne partage aucun mot avec les deux autres contextes : « idée » et « agent » y ont un autre
sens. Il n'importe rien de l'interpréteur ni de la coquille.

La faille relie la coquille au jeu et n'importe rien des trois autres : son chunk doit rester autonome (ADR 0008).

`src/app.ts` n'appartient à aucun des quatre : c'est le point d'entrée qui les relie. Il
compose les tranches de la coquille et appelle la façade de l'interpréteur.

La coquille traverse le seam ailleurs qu'au point d'entrée : `src/terminal/format.ts` met
en forme des lignes de contenu, et importe `contentLine` et `safeTone` de la façade. C'est
légitime — le passage se fait par la porte — mais ce n'est pas `app.ts` seul. Un import
direct vers `src/interpret/*`, lui, serait un défaut.

Les décisions d'architecture restent dans [`docs/adr/`](docs/adr/), à la racine. Elles
portent sur le dépôt entier, pas sur un contexte : l'ADR 0002 contraint la coquille par
le minifieur, l'ADR 0007 décrit le découpage des deux.
