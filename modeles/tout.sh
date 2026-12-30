#!/bin/sh
# tout.sh [finesses] : construit, exporte et contrôle. PYTHON désigne le Python qui porte bpy.
cd "$(dirname "$0")" || exit
export PYTHON="${PYTHON:-python3}"
[ $# -gt 0 ] || set -- leger moyen fin
for FINESSE in "$@"; do
  export FINESSE
  "$PYTHON" -c 'import formes; from net import M; print(*M, sep="\n")' | grep -v ' ' | xargs -P 6 -n 8 nice "$PYTHON" construire.py >/dev/null || exit
  "$PYTHON" exporter.py && "$PYTHON" controle.py || exit
done
