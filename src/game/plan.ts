// Un plan écrit des pièces en texte. Une case prend deux signes : la pièce, puis son sens. Une
// pièce de plusieurs cases se note sur sa case du haut, à gauche. « .. » est une case vide.

import { type Board, place } from "./engine.ts";
import type { Placement, Turn } from "./pieces.ts";
import type { PieceKind } from "./data.ts";

const KINDS: ReadonlyMap<string, PieceKind> = new Map([
    ["-", "belt"],
    ["+", "bridge"],
    ["A", "agent"],
    ["B", "battery"],
    ["C", "computer"],
    ["E", "eye"],
    ["F", "filter"],
    ["G", "gpu"],
    ["H", "hub"],
    ["I", "inverter"],
    ["J", "judge"],
    ["K", "crane"],
    ["L", "lavaLamp"],
    ["M", "modem"],
    ["O", "core"],
    ["R", "memory"],
    ["S", "splitter"],
    ["T", "transistor"],
    ["V", "chip"],
    ["W", "worldServer"],
  ]),
  TURNS: ReadonlyMap<string, Turn> = new Map([
    ["v", 0],
    [">", 1],
    ["^", 2],
    ["<", 3],
  ]);

export const readPlan = (rows: ReadonlyArray<string>): Array<Placement> => {
  return rows.flatMap((row, y) => {
    return row.split(" ").flatMap((sign, x) => {
      const kind = KINDS.get(sign.charAt(0)),
        turn = TURNS.get(sign.charAt(1));

      return kind && turn !== undefined ? [{ kind, turn, x, y }] : [];
    });
  });
};

// Pose un plan entier. Rend faux si une pièce n'a pas trouvé sa place.
export const buildPlan = (board: Board, rows: ReadonlyArray<string>): boolean => {
  return readPlan(rows)
    .map((placement) => {
      return place(board, placement);
    })
    .every(Boolean);
};
