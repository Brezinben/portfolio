// Les pièces d'un plateau : leur contenu, leurs cases et leurs ports.

import {
  CRANE_REACH,
  type FixedKind,
  type ItemKind,
  MACHINES,
  type MachineKind,
  PIECES,
  type PieceKind,
} from "./data.ts";

export type Turn = 0 | 1 | 2 | 3;

const TURNS: ReadonlyArray<Turn> = [0, 1, 2, 3];

// Le pas d'une case dans chaque sens.
export const SHIFTS: Record<Turn, readonly [number, number]> = {
  0: [0, 1],
  1: [1, 0],
  2: [0, -1],
  3: [-1, 0],
};

export interface Cell {
  x: number;
  y: number;
}

export interface Placement extends Cell {
  kind: PieceKind;
  turn: Turn;
}

export interface Item {
  kind: ItemKind;
  truth: boolean;
}

// « turn » est le sens du déplacement de l'objet, et « progress » la part de case déjà franchie.
export interface Arrival {
  item: Item;
  progress: number;
  turn: Turn;
}

// « visited » ne vaut que pendant un pas : le moteur ne fait avancer une pièce qu'une fois.
interface Placed extends Cell {
  id: number;
  size: number;
  turn: Turn;
  visited: boolean;
}

interface Carrier extends Placed {
  from: Turn;
  item: Item | undefined;
  progress: number;
}

export interface Belt extends Carrier {
  kind: "belt" | "inverter";
}

export interface Splitter extends Carrier {
  kind: "splitter";
  next: number;
}

export type FilterKeep = ItemKind | "false" | "true";

export interface Filter extends Carrier {
  keep: FilterKeep;
  kind: "filter";
  next: number;
}

export interface Hub extends Carrier {
  kind: "hub";
  pending: Array<Turn> | undefined;
}

export interface Memory extends Carrier {
  kind: "memory";
  waiting: Item | undefined;
}

export interface Transistor extends Carrier {
  kind: "transistor";
  left: Array<Item>;
  right: Array<Item>;
}

export interface Battery extends Carrier {
  bits: ReadonlyArray<boolean>;
  kind: "battery";
  sent: number;
}

export interface Bridge extends Placed {
  kind: "bridge";
  lanes: [Arrival | undefined, Arrival | undefined];
}

export interface Crane extends Placed {
  kind: "crane";
  load: Array<Item>;
  phase: number;
  queue: Array<Item>;
}

export interface Judge extends Placed {
  kind: "judge";
  received: Array<boolean>;
}

export interface Core extends Placed {
  eaten: number;
  kind: "core";
}

// « batch » est le lot en cours : il vaut vrai tant qu'aucun de ses objets n'était faux.
export interface Machine extends Placed {
  batch: { truth: boolean } | undefined;
  boost: number;
  kind: MachineKind;
  made: number;
  output: Array<Item>;
  progress: number;
  status: "blocked" | "waiting" | "working";
  stock: Partial<Record<ItemKind, Array<Item>>>;
}

export type Piece =
  | Battery
  | Belt
  | Bridge
  | Core
  | Crane
  | Filter
  | Hub
  | Judge
  | Machine
  | Memory
  | Splitter
  | Transistor;

export const turned = (turn: Turn, quarters: number): Turn => {
  return TURNS[(turn + quarters) % 4] ?? 0;
};

export const isMachine = (piece: Piece): piece is Machine => {
  return Object.hasOwn(MACHINES, piece.kind);
};

export const isMachineKind = (kind: PieceKind): kind is MachineKind => {
  return Object.hasOwn(MACHINES, kind);
};

const createMachine = (kind: MachineKind, placed: Placed): Machine => {
  return {
    ...placed,
    batch: undefined,
    boost: 0,
    kind,
    made: 0,
    output: [],
    progress: 0,
    status: "waiting",
    stock: {},
  };
};

// Une pièce vide, posée à cet endroit.
export const createPiece = (kind: PieceKind, placed: Placed): Piece => {
  if (isMachineKind(kind)) {
    return createMachine(kind, placed);
  }

  const carrier: Carrier = { ...placed, from: 0, item: undefined, progress: 0 };

  switch (kind) {
    case "belt":
    case "inverter": {
      return { ...carrier, kind };
    }

    case "splitter": {
      return { ...carrier, kind, next: 0 };
    }

    case "filter": {
      return { ...carrier, keep: "true", kind, next: 0 };
    }

    case "hub": {
      return { ...carrier, kind, pending: undefined };
    }

    case "memory": {
      return { ...carrier, item: { kind: "bit", truth: false }, kind, waiting: undefined };
    }

    case "transistor": {
      return { ...carrier, kind, left: [], right: [] };
    }

    case "battery": {
      return { ...carrier, bits: [], kind, sent: 0 };
    }

    case "bridge": {
      return { ...placed, kind, lanes: [undefined, undefined] };
    }

    case "crane": {
      return { ...placed, kind, load: [], phase: 0, queue: [] };
    }

    case "judge": {
      return { ...placed, kind, received: [] };
    }

    case "core": {
      break;
    }
    // No default
  }

  return { ...placed, eaten: 0, kind };
};

export const cellsOf = (kind: PieceKind, { x, y }: Cell): Array<Cell> => {
  const { size } = PIECES[kind];

  return Array.from({ length: size * size }, (_, index) => {
    return { x: x + (index % size), y: y + Math.floor(index / size) };
  });
};

// Les cases qui longent un côté de la pièce.
const edge = (piece: Piece, side: Turn): Array<Cell> => {
    const [dx, dy] = SHIFTS[side],
      { size, x, y } = piece;

    return Array.from({ length: size }, (_, index) => {
      return dx === 0
        ? { x: x + index, y: dy > 0 ? y + size : y - 1 }
        : { x: dx > 0 ? x + size : x - 1, y: y + index };
    });
  },
  // Une pièce 2×2 rend toujours par la même case de sa façade : la sortie dessinée sur le modèle.
  OUTLET: Record<Turn, number> = { 0: 0, 1: 1, 2: 1, 3: 0 };

// La case où une pièce rend un objet, de ce côté.
export const outletOf = (piece: Piece, side: Turn): Cell => {
  const cells = edge(piece, side);

  return cells[piece.size === 1 ? 0 : OUTLET[side]] ?? { x: piece.x, y: piece.y };
};

export const craneDrop = (crane: Crane): Cell => {
  const { x, y } = outletOf(crane, crane.turn),
    [dx, dy] = SHIFTS[crane.turn],
    far = CRANE_REACH - crane.size;

  return { x: x + dx * far, y: y + dy * far };
};

// « turn » est le sens du déplacement de l'objet sur la case du port.
export interface Port extends Cell {
  reject: boolean;
  turn: Turn;
}

export interface Ports {
  inputs: Array<Port>;
  outputs: Array<Port>;
}

const NO_INPUT: ReadonlySet<PieceKind> = new Set(["battery", "modem"]),
  // La Grue dépose au loin : « craneDrop » donne sa case.
  NO_OUTPUT: ReadonlySet<PieceKind> = new Set(["core", "crane", "eye", "judge"]),
  THREE_OUTPUTS: ReadonlySet<PieceKind> = new Set(["filter", "hub", "splitter"]),
  inputSides = (piece: Piece): ReadonlyArray<Turn> => {
    if (piece.kind === "core") {
      return TURNS;
    }

    if (piece.kind === "transistor") {
      return [turned(piece.turn, 1), turned(piece.turn, 3)];
    }

    return NO_INPUT.has(piece.kind) ? [] : [turned(piece.turn, 2)];
  },
  outputSides = (piece: Piece): ReadonlyArray<Turn> => {
    if (THREE_OUTPUTS.has(piece.kind)) {
      return [piece.turn, turned(piece.turn, 1), turned(piece.turn, 3)];
    }

    return NO_OUTPUT.has(piece.kind) ? [] : [piece.turn];
  };

export const isRoad = ({ kind }: Piece): boolean => {
  return kind === "belt" || kind === "bridge";
};

// Les cases voisines où brancher un tapis. Un tapis et un Pont n'ont pas de port.
export const portsOf = (piece: Piece): Ports => {
  if (isRoad(piece)) {
    return { inputs: [], outputs: [] };
  }

  return {
    inputs: inputSides(piece).flatMap((side) => {
      return edge(piece, side).map(({ x, y }) => {
        return { reject: false, turn: turned(side, 2), x, y };
      });
    }),
    outputs: outputSides(piece).map((side) => {
      const { x, y } = outletOf(piece, side);

      return { reject: piece.kind === "filter" && side !== piece.turn, turn: side, x, y };
    }),
  };
};

export const isFixed = (kind: PieceKind): kind is FixedKind => {
  return kind === "battery" || kind === "core" || kind === "judge";
};
