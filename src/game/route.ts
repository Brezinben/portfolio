// Le tracé d'un tapis, de la case où le joueur appuie à la case qu'il vise.
//
// « planRoute » décide seule où un tapis passe. L'aperçu, la pose et le clavier lisent sa réponse :
// ce que l'aperçu accepte se pose en entier.

import { type Board, countOf, pieceAt, place, remove } from "./engine.ts";
import { type Cell, type Piece, type Turn, outletOf, portsOf, turned } from "./pieces.ts";

export type Refusal =
  | "bridgeBend"
  | "bridgeLocked"
  | "diverted"
  | "facing"
  | "occupied"
  | "outside"
  | "tooDear"
  | "wrongSide";

// « keep » garde un tapis déjà bien tourné. « join » verse dans la pièce déjà là. « turn » tourne
// le bout d'une ligne pour la prolonger.
type RouteAction = "belt" | "bridge" | "join" | "keep" | "turn";

export interface RouteCell extends Cell {
  action: RouteAction;
  refusal: Refusal | undefined;
  turn: Turn;
}

export interface Route {
  cells: Array<RouteCell>;
  cost: number;
  missing: number;
  // Le premier refus du tracé.
  refusal: Refusal | undefined;
}

// « turn » sert au tapis posé seul : rien d'autre ne dit son sens.
export interface Wish {
  from: Cell;
  to: Cell;
  turn: Turn;
}

// Ce que le joueur peut payer. « placed » compte les pièces de cette sorte déjà posées.
export interface Purse {
  canBridge: boolean;
  price: (kind: "belt" | "bridge", placed: number) => number;
  tokens: number;
}

// Une case du tracé : par où l'objet arrive, et par où il repart.
interface Passage extends Cell {
  entry: Turn | undefined;
  exit: Turn | undefined;
  from: Cell | undefined;
  turn: Turn;
}

type Verdict = Pick<RouteCell, "action" | "refusal" | "turn">;

const isRoad = (piece: Piece): boolean => {
    return piece.kind === "belt" || piece.kind === "bridge";
  },
  opposed = (one: Turn | undefined, other: Turn): boolean => {
    return one !== undefined && one === turned(other, 2);
  },
  isFree = (board: Board, { x, y }: Cell): boolean => {
    return !pieceAt(board, x, y);
  },
  isBuildable = (board: Board, { x, y }: Cell): boolean => {
    return x >= 0 && y >= 0 && x < board.side && y < board.side && board.buildable(x, y);
  },
  same = (one: Cell, other: Cell): boolean => {
    return one.x === other.x && one.y === other.y;
  },
  // Partir d'une machine, c'est partir de sa sortie libre.
  startOf = (board: Board, from: Cell): Cell => {
    const piece = pieceAt(board, from.x, from.y);

    if (!piece || isRoad(piece)) {
      return from;
    }

    return (
      portsOf(piece).outputs.find((port) => {
        return isFree(board, port);
      }) ?? from
    );
  },
  walk = (from: Cell, to: Cell, first: "x" | "y"): Array<Cell> => {
    const cells = [{ x: from.x, y: from.y }],
      second = first === "x" ? "y" : "x";

    for (const axis of [first, second] as const) {
      const last = cells.at(-1) ?? from,
        gap = to[axis] - last[axis];

      for (let index = 1; index <= Math.abs(gap); index += 1) {
        cells.push({ ...last, [axis]: last[axis] + index * Math.sign(gap) });
      }
    }

    return cells;
  },
  // Un tracé qui vise une machine s'arrête à la première case de cette machine.
  stopAtTarget = (board: Board, cells: Array<Cell>, to: Cell): Array<Cell> => {
    const target = pieceAt(board, to.x, to.y);

    if (!target || isRoad(target)) {
      return cells;
    }

    const end = cells.findIndex((cell) => {
      return pieceAt(board, cell.x, cell.y) === target;
    });

    return end === -1 ? cells : cells.slice(0, end + 1);
  },
  heading = (from: Cell | undefined, to: Cell | undefined): Turn | undefined => {
    if (!from || !to) {
      return undefined;
    }

    if (from.x === to.x) {
      return to.y > from.y ? 0 : 2;
    }

    return to.x > from.x ? 1 : 3;
  },
  portAt = (board: Board, cell: Cell, side: "inputs" | "outputs"): Turn | undefined => {
    for (const piece of board.pieces.values()) {
      const port = portsOf(piece)[side].find((candidate) => {
        return same(candidate, cell);
      });

      if (port) {
        return port.turn;
      }
    }

    return undefined;
  },
  // Le dernier tapis se tourne seul vers l'entrée qu'il touche.
  lastTurn = (board: Board, passage: Passage): Turn => {
    const input = portAt(board, passage, "inputs");

    if (input !== undefined && !opposed(passage.entry, input)) {
      return input;
    }

    return passage.entry ?? portAt(board, passage, "outputs") ?? passage.turn;
  };

const accept = (action: RouteAction, turn: Turn): Verdict => {
    return { action, refusal: undefined, turn };
  },
  refuse = (refusal: Refusal, turn: Turn): Verdict => {
    return { action: "belt", refusal, turn };
  },
  // Un bout de ligne ne verse encore dans rien : le tourner ne coupe aucun flux.
  isLineEnd = (board: Board, belt: Piece): boolean => {
    return isFree(board, outletOf(belt, belt.turn));
  },
  judgeBelt = (board: Board, belt: Piece, { entry, exit, turn }: Passage): Verdict => {
    if (opposed(entry, belt.turn) || opposed(exit, belt.turn)) {
      return refuse("facing", turn);
    }

    if (exit === belt.turn || (exit === undefined && entry === belt.turn)) {
      return accept("keep", belt.turn);
    }

    if (entry === undefined && (exit === undefined || isLineEnd(board, belt))) {
      return accept("turn", turn);
    }

    if (exit === undefined) {
      return accept("join", turn);
    }

    return entry === exit ? accept("bridge", turn) : refuse("diverted", turn);
  },
  judgeBridge = ({ entry, exit, turn }: Passage): Verdict => {
    if (exit === undefined) {
      return accept("join", turn);
    }

    return entry === undefined || entry === exit
      ? accept("keep", turn)
      : refuse("bridgeBend", turn);
  },
  judgeMachine = (piece: Piece, { entry, exit, from, turn }: Passage): Verdict => {
    if (exit !== undefined || !from) {
      return refuse("occupied", turn);
    }

    const open = portsOf(piece).inputs.some((port) => {
      return port.turn === entry && same(port, from);
    });

    return open ? accept("join", turn) : refuse("wrongSide", turn);
  },
  judge = (board: Board, passage: Passage): Verdict => {
    const { turn } = passage;

    if (!isBuildable(board, passage)) {
      return refuse("outside", turn);
    }

    const piece = pieceAt(board, passage.x, passage.y);

    if (!piece) {
      return accept("belt", turn);
    }

    if (piece.kind === "belt") {
      return judgeBelt(board, piece, passage);
    }

    return piece.kind === "bridge" ? judgeBridge(passage) : judgeMachine(piece, passage);
  },
  priceOf = (board: Board, purse: Purse, { cells }: { cells: Array<RouteCell> }): Route => {
    const belt = purse.price("belt", 0);
    let bridges = countOf(board, "bridge"),
      cost = 0;

    for (const cell of cells) {
      if (cell.action === "belt") {
        cost += belt;
      } else if (cell.action === "bridge") {
        // Le tapis remplacé se revend.
        cost += purse.price("bridge", bridges) - belt;
        bridges += 1;
      }

      if (cell.action === "bridge" && !purse.canBridge) {
        cell.refusal ??= "bridgeLocked";
      } else if (cost > purse.tokens) {
        cell.refusal ??= "tooDear";
      }
    }

    return {
      cells,
      cost,
      missing: Math.max(0, cost - purse.tokens),
      refusal: cells.find((cell) => {
        return cell.refusal;
      })?.refusal,
    };
  };

export const planRoute = (board: Board, wish: Wish, purse: Purse): Route => {
  const from = startOf(board, wish.from),
    wide = Math.abs(wish.to.x - from.x) >= Math.abs(wish.to.y - from.y),
    [first, second] = (wide ? (["x", "y"] as const) : (["y", "x"] as const)).map((axis) => {
      const path = stopAtTarget(board, walk(from, wish.to, axis), wish.to),
        cells = path.map(({ x, y }, index) => {
          const passage = {
              entry: heading(path[index - 1], path[index]),
              exit: heading(path[index], path[index + 1]),
              from: path[index - 1],
              turn: wish.turn,
              x,
              y,
            },
            turn = passage.exit ?? lastTurn(board, passage);

          return Object.assign(judge(board, { ...passage, turn }), { x, y });
        });

      return priceOf(board, purse, { cells });
    });

  // Un coude refusé laisse sa chance à l'autre.
  if (first?.refusal && second && !second.refusal) {
    return second;
  }

  return first ?? { cells: [], cost: 0, missing: 0, refusal: "outside" };
};

// Pose le tracé en entier, ou rien.
export const layRoute = (board: Board, route: Route): boolean => {
  if (route.refusal) {
    return false;
  }

  for (const { action, turn, x, y } of route.cells) {
    const piece = pieceAt(board, x, y);

    if (action === "turn" && piece) {
      piece.turn = turn;
    } else if (action === "belt") {
      place(board, { kind: "belt", turn, x, y });
    } else if (action === "bridge" && piece) {
      remove(board, piece);
      place(board, { kind: "bridge", turn, x, y });
    }
  }

  return true;
};
