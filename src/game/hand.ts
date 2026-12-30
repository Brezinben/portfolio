// La main du joueur : ce qu'elle tient, ce qu'elle vise, et ce que « valider » fait alors.
//
// La souris, le doigt et le clavier passent tous par ces fonctions : aucun geste n'a sa règle à lui.

import {
  type ItemKind,
  MACHINES,
  type MachineKind,
  PIECES,
  type PieceKind,
  type BuildKind,
} from "./data.ts";
import { canPlace, countOf, pieceAt, putBack, remove } from "./engine.ts";
import {
  type Cell,
  type Piece,
  type Turn,
  createPiece,
  isFixed,
  portsOf,
  turned,
} from "./pieces.ts";
import { type Route, planRoute } from "./route.ts";
import { buy, buyRoute, isPriced, piecePrice, purseOf, sell } from "./economy.ts";
import type { Session } from "./session.ts";
import { lackText, refusalText } from "./advice.ts";

export type Tool = BuildKind | "erase";

// Le plateau où la main agit, et la bourse qui le paie : l'île, ou une épreuve.
export type Worksite = Pick<Session, "board" | "effects" | "game">;

export interface Hand {
  // Le point visé, en cases et fractions de case.
  aim: Cell | undefined;
  carried: { home: Cell; piece: Piece; turn: Turn } | undefined;
  // La case d'où part le tapis que le joueur tire.
  pulled: Cell | undefined;
  tool: Tool | undefined;
  turn: Turn;
}

export type Outcome =
  | { cells: Array<Cell>; type: "placed" }
  | { piece: Piece; price: number; type: "sold" }
  | { reason: string; type: "refused" }
  | { type: "nothing" };

export interface Ghost extends Cell {
  kind: PieceKind;
  ok: boolean;
  turn: Turn;
}

// « open » vaut faux pour une entrée qui refuse le produit de la machine tirée.
export interface ShownPort extends Cell {
  open: boolean;
  role: "input" | "output" | "reject";
  // Le Modèle porte douze entrées : leurs signes sont plus petits.
  small: boolean;
  turn: Turn;
}

export interface Preview {
  ghosts: Array<Ghost>;
  ports: Array<ShownPort>;
  reason: string | undefined;
}

export const newHand = (): Hand => {
  return { aim: undefined, carried: undefined, pulled: undefined, tool: undefined, turn: 1 };
};

const isBelt = (kind: PieceKind): boolean => {
    return kind === "belt" || kind === "bridge";
  },
  cellOf = ({ x, y }: Cell): Cell => {
    return { x: Math.floor(x), y: Math.floor(y) };
  },
  // Une grande pièce se centre sous le point visé.
  cornerOf = ({ x, y }: Cell, size: number): Cell => {
    const shift = (size - 1) / 2;

    return { x: Math.floor(x - shift), y: Math.floor(y - shift) };
  },
  aimedPiece = (site: Worksite, { aim }: Hand): Piece | undefined => {
    if (!aim) {
      return undefined;
    }

    const { x, y } = cellOf(aim);

    return pieceAt(site.board, x, y);
  };

export const aimAt = (hand: Hand, aim: Cell | undefined): void => {
  hand.aim = aim;
};

// Pose la pièce portée là où elle était. Rend faux quand la main est déjà vide.
export const cancel = (site: Worksite, hand: Hand): boolean => {
  const { carried, pulled, tool } = hand;

  if (carried) {
    carried.piece.turn = carried.turn;
    putBack(site.board, carried.piece, carried.home);
    hand.carried = undefined;
  } else if (pulled) {
    hand.pulled = undefined;
  } else {
    hand.tool = undefined;
  }

  return Boolean(carried ?? pulled ?? tool);
};

export const pick = (site: Worksite, hand: Hand, tool: Tool | undefined): void => {
  hand.pulled = undefined;

  if (hand.carried) {
    cancel(site, hand);
  }

  hand.tool = tool;
};

export const pull = (hand: Hand, from: Cell): void => {
  hand.pulled = cellOf(from);
};

export const lift = (site: Worksite, hand: Hand, piece: Piece): boolean => {
  if (isFixed(piece.kind)) {
    return false;
  }

  hand.carried = { home: { x: piece.x, y: piece.y }, piece, turn: piece.turn };
  remove(site.board, piece);

  return true;
};

export const turnHand = (hand: Hand): void => {
  if (hand.carried) {
    hand.carried.piece.turn = turned(hand.carried.piece.turn, 1);
  } else {
    hand.turn = turned(hand.turn, 1);
  }
};

const NOTHING: Outcome = { type: "nothing" },
  refused = (reason: string): Outcome => {
    return { reason, type: "refused" };
  },
  routeOf = (site: Worksite, hand: Hand): Route | undefined => {
    const from = hand.pulled ?? (hand.tool === "belt" ? hand.aim : undefined);

    if (!from || !hand.aim) {
      return undefined;
    }

    return planRoute(
      site.board,
      { from: cellOf(from), to: cellOf(hand.aim), turn: hand.turn },
      purseOf(site.game),
    );
  },
  layBelt = (site: Worksite, hand: Hand, route: Route): Outcome => {
    hand.pulled = undefined;

    if (!buyRoute(site.game, site.board, route)) {
      return refused(refusalText(site.board, route));
    }

    const last = route.cells.at(-1);

    // Le tapis suivant part dans le sens du dernier posé.
    if (last && route.cells.length > 1) {
      hand.turn = last.turn;
    }

    return { cells: route.cells, type: "placed" };
  },
  spotRefusal = (site: Worksite, kind: PieceKind, { x, y }: Cell): string | undefined => {
    if (canPlace(site.board, { kind, x, y })) {
      return undefined;
    }

    const { size } = PIECES[kind],
      onIsland = [x, x + size - 1].every((column) => {
        return [y, y + size - 1].every((row) => {
          return site.board.buildable(column, row);
        });
      });

    return onIsland ? "La place est prise." : "L'île s'arrête ici.";
  },
  putDown = (
    site: Worksite,
    hand: Hand,
    { home, piece, turn }: NonNullable<Hand["carried"]>,
  ): Outcome => {
    const spot = cornerOf(hand.aim ?? home, piece.size);

    hand.carried = undefined;

    if (putBack(site.board, piece, spot)) {
      return { cells: [spot], type: "placed" };
    }

    const reason = spotRefusal(site, piece.kind, spot) ?? "";

    piece.turn = turn;
    putBack(site.board, piece, home);

    return refused(`${reason} La pièce revient chez elle.`);
  },
  priceNow = (site: Worksite, kind: BuildKind): number => {
    return isPriced(kind) ? piecePrice(site.effects, kind, countOf(site.board, kind)) : 0;
  },
  placeTool = (site: Worksite, hand: Hand, kind: BuildKind): Outcome => {
    if (!hand.aim) {
      return NOTHING;
    }

    const spot = cornerOf(hand.aim, PIECES[kind].size),
      reason = spotRefusal(site, kind, spot),
      missing = priceNow(site, kind) - site.game.tokens;

    if (reason) {
      return refused(reason);
    }

    if (missing > 0) {
      return refused(lackText(missing));
    }

    return buy(site.game, site.board, { kind, turn: hand.turn, ...spot })
      ? { cells: [spot], type: "placed" }
      : refused("Un seul Grand Œil suffit.");
  },
  erase = (site: Worksite, hand: Hand): Outcome => {
    const piece = aimedPiece(site, hand);

    return piece && !isFixed(piece.kind)
      ? { piece, price: sell(site.game, site.board, piece), type: "sold" }
      : NOTHING;
  };

// Fait ce que la main prépare : poser, relier, déplacer ou retirer.
export const confirm = (site: Worksite, hand: Hand): Outcome => {
  if (hand.carried) {
    return putDown(site, hand, hand.carried);
  }

  const route = routeOf(site, hand);

  if (route) {
    return layBelt(site, hand, route);
  }

  if (!hand.tool) {
    return NOTHING;
  }

  return hand.tool === "erase" ? erase(site, hand) : placeTool(site, hand, hand.tool);
};

const isMachineKind = (kind: PieceKind): kind is MachineKind => {
    return Object.hasOwn(MACHINES, kind);
  },
  // Une pièce de flux et le Modèle prennent tout.
  takes = (kind: PieceKind, item: ItemKind | undefined): boolean => {
    return (
      item === undefined ||
      !isMachineKind(kind) ||
      MACHINES[kind].input.some((batch) => {
        return batch.kind === item;
      })
    );
  },
  shownPorts = (piece: Piece, product?: ItemKind): Array<ShownPort> => {
    const { inputs, outputs } = portsOf(piece),
      small = piece.kind === "core";

    return [
      ...inputs.map(({ turn, x, y }): ShownPort => {
        return { open: takes(piece.kind, product), role: "input", small, turn, x, y };
      }),
      ...outputs.map(({ reject, turn, x, y }): ShownPort => {
        return { open: true, role: reject ? "reject" : "output", small, turn, x, y };
      }),
    ];
  },
  freePorts = (site: Worksite, product?: ItemKind): Array<ShownPort> => {
    return [...site.board.pieces.values()]
      .flatMap((piece) => {
        return shownPorts(piece, product);
      })
      .filter(({ x, y }) => {
        return !pieceAt(site.board, x, y) && site.board.buildable(x, y);
      });
  },
  // Ce que rend la machine d'où part le tapis. Un départ dans le vide ne dit rien.
  productOf = (site: Worksite, { x, y }: Cell): ItemKind | undefined => {
    const source =
      pieceAt(site.board, x, y) ??
      [...site.board.pieces.values()].find((piece) => {
        return portsOf(piece).outputs.some((port) => {
          return port.x === x && port.y === y;
        });
      });

    return source && isMachineKind(source.kind) ? MACHINES[source.kind].output?.kind : undefined;
  },
  routePreview = (site: Worksite, hand: Hand, route: Route): Preview => {
    return {
      ghosts: route.cells.map(({ action, refusal, turn, x, y }): Ghost => {
        return { kind: action === "bridge" ? "bridge" : "belt", ok: !refusal, turn, x, y };
      }),
      ports: freePorts(site, hand.pulled && productOf(site, hand.pulled)),
      reason: route.refusal && refusalText(site.board, route),
    };
  },
  piecePreview = (site: Worksite, hand: Hand, kind: PieceKind): Preview => {
    if (!hand.aim) {
      return { ghosts: [], ports: [], reason: undefined };
    }

    const { size } = PIECES[kind],
      spot = cornerOf(hand.aim, size),
      turn = hand.carried?.piece.turn ?? hand.turn,
      reason = spotRefusal(site, kind, spot);

    return {
      ghosts: [{ kind, ok: !reason, turn, ...spot }],
      ports: shownPorts(createPiece(kind, { id: 0, size, turn, visited: false, ...spot })),
      reason,
    };
  },
  idlePreview = (site: Worksite, hand: Hand): Preview => {
    const piece = aimedPiece(site, hand),
      sold = hand.tool === "erase" && piece && !isFixed(piece.kind);

    return {
      ghosts: sold
        ? [{ kind: piece.kind, ok: false, turn: piece.turn, x: piece.x, y: piece.y }]
        : [],
      ports:
        piece && !hand.tool
          ? shownPorts(piece).filter(({ role, x, y }) => {
              return role !== "input" && !pieceAt(site.board, x, y);
            })
          : [],
      reason: undefined,
    };
  };

// Ce que l'écran montre avant que le joueur valide.
export const previewOf = (site: Worksite, hand: Hand): Preview => {
  const route = hand.carried ? undefined : routeOf(site, hand);

  if (route) {
    return routePreview(site, hand, route);
  }

  if (hand.tool === "belt" && !hand.carried) {
    return { ghosts: [], ports: freePorts(site), reason: undefined };
  }

  const kind = hand.carried?.piece.kind ?? hand.tool;

  return kind && kind !== "erase" ? piecePreview(site, hand, kind) : idlePreview(site, hand);
};

// Une case libre, juste devant la sortie d'une machine : le tapis se tire de là.
export const isOutlet = (site: Worksite, from: Cell): boolean => {
  const { x, y } = cellOf(from);

  return (
    !pieceAt(site.board, x, y) &&
    [...site.board.pieces.values()].some((piece) => {
      return (
        !isBelt(piece.kind) &&
        portsOf(piece).outputs.some((port) => {
          return port.x === x && port.y === y;
        })
      );
    })
  );
};
