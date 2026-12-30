// Les pièces du plateau et ce qu'elles portent. Ce module lit le plateau, il ne le change jamais.

import { type Board, pieceAt } from "../../engine.ts";
import {
  type Belt,
  type Core,
  type Crane,
  type Item,
  type Machine,
  type Piece,
  type Turn,
  craneDrop,
  isMachine,
  portsOf,
  turned,
} from "../../pieces.ts";
import type { Batches, Drawing, Motion } from "./batches.ts";
import { ITEM_MODELS, ITEM_PAINTS, MODELS } from "./palette.ts";
import type { Models } from "./models.ts";
import type { PieceKind } from "../../data.ts";
import { Color } from "three";
import { Rhythm } from "./rhythm.ts";

const BELT_TOP = 0.22,
  // Un tapis franchit deux cases par seconde, comme dans le moteur.
  BELT_PACE = 2,
  // Le repos d'une machine entre deux gestes, en secondes.
  REST = [5, 10] as const,
  // Les 19 petits cubes du Modèle que la caméra voit, sur les 27. Un étage porte neuf cubes.
  CUBE_STEP = 0.58,
  AXIS = [0, 1, 2],
  VISIBLE_CUBES = AXIS.flatMap((floor) => {
    return AXIS.flatMap((x) => {
      return AXIS.map((z) => {
        return { floor, x, z };
      });
    });
  }).filter(({ floor, x, z }) => {
    return Math.max(floor, x, z) === 2;
  }),
  STONE = new Color("#b4c0f4"),
  WRONG = new Color("#ff5a4a"),
  STEPS: Record<Turn, readonly [number, number]> = {
    0: [0, 1],
    1: [1, 0],
    2: [0, -1],
    3: [-1, 0],
  },
  angle = (turn: number): number => {
    return (turn * Math.PI) / 2;
  },
  mix = (from: number, to: number, part: number): number => {
    return from + (to - from) * part;
  },
  smooth = (part: number): number => {
    return part * part * (3 - 2 * part);
  },
  springUp = (time: number): number => {
    return time > 1.4 ? 1 : 1 - Math.exp(-7 * time) * Math.cos(9 * time);
  };

// Le tapis d'avant verse-t-il dans cette case, dans ce sens ?
const feeds = (board: Board, belt: Belt, turn: Turn): boolean => {
    const [dx, dy] = STEPS[turn],
      before = pieceAt(board, belt.x - dx, belt.y - dy);

    if (!before) {
      return false;
    }

    if (before.kind === "belt") {
      return before.turn === turn;
    }

    return (
      before.kind === "bridge" ||
      portsOf(before).outputs.some((port) => {
        return port.turn === turn && port.x === belt.x && port.y === belt.y;
      })
    );
  },
  beltModel = (board: Board, belt: Belt): string => {
    if (feeds(board, belt, belt.turn)) {
      return "tapis";
    }

    const left = feeds(board, belt, turned(belt.turn, 3)),
      right = feeds(board, belt, turned(belt.turn, 1));

    if (left === right) {
      return "tapis";
    }

    return left ? "virage-g" : "virage-d";
  },
  // Deux machines identiques et voisines alternent leur teinte.
  isTwin = (board: Board, { kind, size, x, y }: Machine): boolean => {
    return (
      (Math.floor(x / size) + Math.floor(y / size)) % 2 === 1 &&
      Object.values(STEPS).some(([dx, dy]) => {
        return pieceAt(board, x + dx * size, y + dy * size)?.kind === kind;
      })
    );
  };

const isIdle = (piece: Piece): boolean => {
    if (isMachine(piece)) {
      return piece.status !== "working";
    }

    if (piece.kind === "crane") {
      return piece.load.length === 0;
    }

    return "item" in piece && !piece.item;
  },
  // Les autres pièces font naître leur objet : il n'arrive d'aucun côté.
  LINKED: ReadonlySet<PieceKind> = new Set(["belt", "filter", "splitter"]);

interface Bounce {
  tall: number;
  wide: number;
}

interface Passage {
  from: Turn;
  progress: number;
  to: Turn;
}

interface Carried {
  heading: number;
  x: number;
  y: number;
  z: number;
}

export class Actors {
  // La part de mouvement que le joueur accepte, de 0 à 1.
  motion = 1;
  readonly #batches: Batches;
  readonly #births = new WeakMap<Piece, number>();
  readonly #bumps = new WeakMap<Piece, number>();
  #gestures: ReadonlyMap<number, number> = new Map();
  #lead = 0;
  readonly #meal = new Color("#ffffff");
  readonly #models: Models;
  #now = 0;
  readonly #rhythm = new Rhythm({ rest: REST });

  constructor(batches: Batches, models: Models) {
    this.#batches = batches;
    this.#models = models;
  }

  bump(piece: Piece): void {
    this.#bumps.set(piece, this.#now);
  }

  // Le poids allumé garde la teinte du dernier objet mangé.
  taste({ kind }: Item): void {
    const paint = this.#models.paints.find(({ name }) => {
      return kind !== "bit" && name === ITEM_PAINTS[kind];
    });

    if (paint) {
      this.#meal.copy(paint.color);
    }
  }

  // « lead » est le temps écoulé depuis le dernier pas : les objets glissent entre deux pas.
  draw(board: Board, now: number, lead: number): void {
    this.#now = now;
    this.#lead = lead * board.beltSpeed * BELT_PACE;
    this.#gestures = this.motion > 0 ? this.#playing(board) : new Map();

    for (const piece of board.pieces.values()) {
      this.#drawPiece(board, piece);
      this.#drawLoad(piece);
    }
  }

  // Une machine arrêtée reste immobile : le mouvement dit qui travaille.
  #playing(board: Board): ReadonlyMap<number, number> {
    return this.#rhythm.at(
      [...board.pieces.values()].flatMap((piece) => {
        const { id, size, x, y } = piece,
          gesture = this.#models.all.get(MODELS[piece.kind])?.gesture;

        return gesture ? [{ id, idle: isIdle(piece), seconds: gesture.seconds, size, x, y }] : [];
      }),
      this.#now,
    );
  }

  #drawPiece(board: Board, piece: Piece): void {
    const { id, size, turn, x, y } = piece,
      { tall, wide } = this.#bounce(piece),
      twin = isMachine(piece) && isTwin(board, piece),
      drawing: Drawing = {
        gesture: this.#gestures.get(id),
        model: piece.kind === "belt" ? beltModel(board, piece) : MODELS[piece.kind],
        move: (part) => {
          return this.#motionOf(piece, part);
        },
        pose: { heading: angle(turn), tall, wide, x: x + size / 2, z: y + size / 2 },
        tint: (part) => {
          if (part === "poids") {
            return this.#meal;
          }

          return twin ? STONE : undefined;
        },
      };

    this.#batches.draw(drawing);
  }

  // Une pièce gonfle en naissant, et tremble quand on la touche.
  #bounce(piece: Piece): Bounce {
    if (this.motion === 0) {
      return { tall: 1, wide: 1 };
    }

    const born = this.#births.get(piece) ?? this.#now;

    this.#births.set(piece, born);

    const grown = springUp((this.#now - born) * 1.5 + 0.02),
      since = this.#now - (this.#bumps.get(piece) ?? -9),
      shiver = since < 0.7 ? Math.exp(-9 * since) * Math.sin(since * 20) * 0.05 : 0;

    return { tall: (2 - grown) * grown * (1 + shiver), wide: grown * (1 - shiver * 0.6) };
  }

  #motionOf(piece: Piece, part: string): Motion | undefined {
    if (piece.kind === "core" && part === "poids") {
      return this.#litCube(piece);
    }

    return piece.kind === "crane" && part === "fleche"
      ? { heading: this.#swing(piece) - angle(piece.turn) }
      : undefined;
  }

  // Le poids allumé change de place à chaque bouchée, et suit l'étage qui le porte.
  #litCube({ eaten }: Core): Motion | undefined {
    const cube = VISIBLE_CUBES[(eaten * 7) % VISIBLE_CUBES.length];

    return (
      cube && {
        host: {
          name: `etage-${cube.floor + 1}`,
          x: (cube.x - 1) * CUBE_STEP,
          z: (cube.z - 1) * CUBE_STEP,
        },
      }
    );
  }

  // L'angle de la flèche d'une Grue : de la charge, derrière, au dépôt, devant.
  #swing({ phase, turn }: Crane): number {
    const there = phase < 0.5 ? phase * 2 : (1 - phase) * 2;

    return angle(turn) + Math.PI * (1 - smooth(there));
  }

  #drawLoad(piece: Piece): void {
    if (piece.kind === "crane") {
      this.#drawCraneLoad(piece);
    } else if (piece.kind === "bridge") {
      for (const lane of piece.lanes) {
        if (lane) {
          const { item, progress, turn } = lane;

          this.#drawItem(this.#along(piece, { from: turn, progress, to: turn }), item);
        }
      }
    } else if ("item" in piece && piece.item) {
      const { item, progress, turn } = piece,
        from = LINKED.has(piece.kind) ? piece.from : turn;

      this.#drawItem(this.#along(piece, { from, progress, to: turn }), item);
    }
  }

  // La place d'un objet sur sa case : il entre par un bord et sort par un autre.
  #along(piece: Piece, { from, progress, to }: Passage): Carried {
    const part = Math.min(1, progress + (progress < 1 ? this.#lead : 0)),
      left = 1 - part,
      [inX, inY] = STEPS[from],
      [outX, outY] = STEPS[to],
      quarters = ((to - from + 6) % 4) - 2;

    return {
      heading: angle(from + quarters * part),
      x: piece.x + 0.5 - inX * 0.5 * left * left + outX * 0.5 * part * part,
      y: BELT_TOP,
      z: piece.y + 0.5 - inY * 0.5 * left * left + outY * 0.5 * part * part,
    };
  }

  #drawCraneLoad(crane: Crane): void {
    const [item] = crane.load;

    if (!item) {
      return;
    }

    const heading = this.#swing(crane),
      there = smooth(Math.min(1, crane.phase * 2)),
      drop = craneDrop(crane),
      x = crane.x + crane.size / 2 + Math.sin(heading) * 5.5,
      z = crane.y + crane.size / 2 + Math.cos(heading) * 5.5;

    this.#drawItem(
      { heading, x: mix(x, drop.x + 0.5, there), y: 0.9, z: mix(z, drop.y + 0.5, there) },
      item,
    );
  }

  #drawItem({ heading, x, y, z }: Carried, { kind, truth }: Item): void {
    const wrong = !truth && kind !== "bit",
      bitModel = truth ? "vrai" : "faux";

    this.#batches.draw({
      model: kind === "bit" ? bitModel : ITEM_MODELS[kind],
      pose: { heading, height: y, tall: 1.05, wide: 1.05, x, z },
      tint: () => {
        return wrong ? WRONG : undefined;
      },
    });

    // Une croix flotte au-dessus d'un objet faux : la couleur n'est jamais le seul signe.
    if (wrong) {
      this.#batches.draw({
        model: "faux",
        pose: { heading: Math.PI / 4, height: y + 0.5, tall: 0.62, wide: 0.62, x, z },
      });
    }
  }
}
