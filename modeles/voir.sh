#!/bin/sh
# voir.sh <version> [familles] : planches ; f/r = branchées, vue avant / vue arrière
# shellcheck disable=SC2086 # $P, $UN et $DEUX portent des listes de mots à séparer
cd "$(dirname "$0")" || exit; v=$1; shift; [ $# -gt 0 ] || set -- a b c d
P="nice -n 10 ${PYTHON:-python3} planche.py"
UN="separateur trieur copieur nand non memoire source cible"; DEUX="puits decoupeur boussole projecteur cerveau agent maquette"
for g in "$@"; do case $g in
a) LARGE=6 $P vue-$v-a.png tapis virage-g virage-d pont $UN;;
b) LARGE=9 $P vue-$v-b.png $DEUX;;
c) LARGE=20 $P vue-$v-c.png grue coeur oeil;;
d) LARGE=6 $P vue-$v-d.png donnee morceau vecteur idee reponse action monde vrai faux arbre buisson rocher nuage fleur lampadaire slime velo;;
f) BRANCHE=1 LARGE=23 W=2000 $P vue-$v-f.png $UN $DEUX coeur oeil grue;;
r) BRANCHE=1 ANG=180 LARGE=23 W=2000 $P vue-$v-r.png $UN $DEUX coeur oeil grue;;
esac; done
