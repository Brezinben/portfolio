// Une pièce de l'usine, réduite à ce qui permet de la poser de nouveau. La sauvegarde et la
// reconstruction après un réentraînement s'en servent.

import type { FilterKeep, Piece, Turn } from "./pieces.ts";
import type { PricedKind } from "./data.ts";
import { type Board, place } from "./engine.ts";
import { isPriced } from "./economy.ts";

export interface Blueprint {
  keep: FilterKeep | undefined;
  kind: PricedKind;
  turn: Turn;
  x: number;
  y: number;
}

// Rend une liste vide pour une pièce fixe : elle ne s'achète pas, donc elle ne se garde pas.
export const blueprintOf = (piece: Piece): Array<Blueprint> => {
  const { kind, turn, x, y } = piece,
    keep = piece.kind === "filter" ? piece.keep : undefined;

  return isPriced(kind) ? [{ keep, kind, turn, x, y }] : [];
};

export const placeBlueprint = (board: Board, { keep, ...placement }: Blueprint): void => {
  const piece = place(board, placement);

  if (piece?.kind === "filter" && keep) {
    piece.keep = keep;
  }
};
