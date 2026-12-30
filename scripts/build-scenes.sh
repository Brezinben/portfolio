#!/usr/bin/env bash
# Vérifie, teste et compile chaque scène Blood de scenes/ vers src/assets/scenes/.
# Un argument limite le travail à une scène : mise run scenes <nom>
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
target="$root/src/assets/scenes"

# Le paquet lld de conda casse l'édition de liens native que « blood test » demande.
BLOOD_WASM_LD="$(rustc --print sysroot)/lib/rustlib/x86_64-unknown-linux-gnu/bin/gcc-ld/wasm-ld"
export BLOOD_WASM_LD

mkdir -p "$target"

scenes=("$root"/scenes/*/)
if [[ $# -gt 0 ]]; then
  scenes=("$root/scenes/$1/")
fi

for scene in "${scenes[@]}"; do
  if [[ ! -f "${scene}package.blood" ]]; then
    echo "Aucune scène dans $scene" >&2
    exit 1
  fi

  name=$(basename "$scene")

  cd "$scene"
  blood check
  blood lint
  blood test
  blood build "$name.root" --emit cdylib --target wasm32-unknown-unknown -o "$target/$name.wasm"
  chmod 644 "$target/$name.wasm"
done
