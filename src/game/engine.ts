// Le moteur du plateau. Il est pur et à pas fixes : le même état donne toujours la même suite.

import {
  FIRST_ERROR_EVERY,
  MACHINES,
  type MachineKind,
  PIECES,
  type PieceKind,
  TICK,
} from "./data.ts";
import {
  type Arrival,
  type Battery,
  type Bridge,
  type Cell,
  type Crane,
  type Filter,
  type Hub,
  type Item,
  type Machine,
  type Memory,
  type Piece,
  type Placement,
  type Transistor,
  type Turn,
  cellsOf,
  craneDrop,
  createPiece,
  isMachine,
  outletOf,
  turned,
} from "./pieces.ts";

// En cases par seconde.
const BELT_SPEED = 2,
  CRANE_LOAD = 4,
  CRANE_PACE = 0.35,
  DREAM_SECONDS = 60,
  DREAM_FACTOR = 4,
  // Un objet bloqué attend juste avant la case d'après, sans y entrer.
  MAX_PROGRESS = 1.999;

// Ce que l'affichage et l'économie lisent après un pas.
export type BoardEvent =
  | { item: Item; piece: Piece; turn: Turn; type: "fed" }
  | { item: Item; piece: Piece; type: "dropped" | "judged" | "released" | "swallowed" }
  | { piece: Piece; type: "dreamed" | "watched" };

export interface BoardRules {
  // Le facteur de vitesse des tapis.
  beltSpeed: number;
  buildable: (x: number, y: number) => boolean;
  // Vrai : un Petit PC accepte un monde, et accélère.
  dreams: boolean;
  errorEvery: number;
  speed: (kind: MachineKind) => number;
}

export interface Board extends BoardRules {
  cells: Array<Piece | undefined>;
  events: Array<BoardEvent>;
  nextId: number;
  pieces: Map<number, Piece>;
  side: number;
  steps: number;
}

export const createBoard = (side: number, rules: Partial<BoardRules> = {}): Board => {
  return {
    beltSpeed: 1,
    buildable: () => {
      return true;
    },
    cells: Array.from({ length: side * side }),
    dreams: false,
    errorEvery: FIRST_ERROR_EVERY,
    events: [],
    nextId: 1,
    pieces: new Map(),
    side,
    speed: () => {
      return 1;
    },
    steps: 0,
    ...rules,
  };
};

const inside = (board: Board, { x, y }: Cell): boolean => {
    return x >= 0 && y >= 0 && x < board.side && y < board.side;
  },
  occupy = (board: Board, piece: Piece): void => {
    board.pieces.set(piece.id, piece);

    for (const { x, y } of cellsOf(piece.kind, piece)) {
      board.cells[y * board.side + x] = piece;
    }
  };

export const pieceAt = (board: Board, x: number, y: number): Piece | undefined => {
  return inside(board, { x, y }) ? board.cells[y * board.side + x] : undefined;
};

export const canPlace = (board: Board, { kind, x, y }: Omit<Placement, "turn">): boolean => {
  return cellsOf(kind, { x, y }).every((cell) => {
    return (
      inside(board, cell) && !pieceAt(board, cell.x, cell.y) && board.buildable(cell.x, cell.y)
    );
  });
};

export const place = (board: Board, placement: Placement): Piece | undefined => {
  if (!canPlace(board, placement)) {
    return undefined;
  }

  const { kind, turn, x, y } = placement,
    piece = createPiece(kind, {
      id: board.nextId,
      size: PIECES[kind].size,
      turn,
      visited: false,
      x,
      y,
    });

  board.nextId += 1;
  occupy(board, piece);

  return piece;
};

export const remove = (board: Board, piece: Piece): void => {
  board.pieces.delete(piece.id);

  for (const { x, y } of cellsOf(piece.kind, piece)) {
    board.cells[y * board.side + x] = undefined;
  }
};

// Pose de nouveau une pièce retirée, avec ce qu'elle contient.
export const putBack = (board: Board, piece: Piece, { x, y }: Cell): boolean => {
  if (!canPlace(board, { kind: piece.kind, x, y })) {
    return false;
  }

  Object.assign(piece, { x, y });
  occupy(board, piece);

  return true;
};

// Vide une pièce. Le Pare-feu garde son réglage.
export const reset = (piece: Piece): void => {
  const { id, size, turn, x, y } = piece,
    fresh = createPiece(piece.kind, { id, size, turn, visited: false, x, y });

  if (fresh.kind === "filter" && piece.kind === "filter") {
    fresh.keep = piece.keep;
  }

  Object.assign(piece, fresh);
};

export const rotate = (piece: Piece): void => {
  piece.turn = turned(piece.turn, 1);
  reset(piece);
};

export const drain = (board: Board): Array<BoardEvent> => {
  return board.events.splice(0);
};

const recycles = (machine: Machine, item: Item): boolean => {
    return machine.kind === "computer" && !item.truth && item.kind !== "bit";
  },
  dreamsOf = (machine: Machine, item: Item): boolean => {
    return machine.kind === "computer" && item.truth && item.kind === "world";
  },
  // Une machine garde deux lots d'avance de chaque objet.
  wants = (board: Board, machine: Machine, item: Item): boolean => {
    if (dreamsOf(machine, item)) {
      return board.dreams && machine.boost <= 0;
    }

    if (machine.kind === "eye" && !item.truth) {
      return false;
    }

    const kind = recycles(machine, item) ? "sample" : item.kind,
      need = MACHINES[machine.kind].input.find((batch) => {
        return batch.kind === kind;
      });

    return need !== undefined && (machine.stock[kind]?.length ?? 0) < need.count * 2;
  },
  transistorSide = (piece: Transistor, turn: Turn): Array<Item> | undefined => {
    if (turn === turned(piece.turn, 3)) {
      return piece.left;
    }

    return turn === turned(piece.turn, 1) ? piece.right : undefined;
  },
  acceptsBit = (piece: Piece, turn: Turn): boolean => {
    if (piece.kind === "transistor") {
      return (transistorSide(piece, turn)?.length ?? 2) < 2;
    }

    if (turn !== piece.turn || piece.kind === "battery") {
      return false;
    }

    return piece.kind === "memory" ? !piece.waiting : !("item" in piece && piece.item);
  },
  accepts = (board: Board, piece: Piece, { item, turn }: Arrival): boolean => {
    if (isMachine(piece)) {
      return turn === piece.turn && wants(board, piece, item);
    }

    switch (piece.kind) {
      case "belt": {
        return !piece.item && turn !== turned(piece.turn, 2);
      }

      case "filter":
      case "splitter": {
        return !piece.item && turn === piece.turn;
      }

      case "bridge": {
        return !piece.lanes[turn % 2];
      }

      case "crane": {
        return turn === piece.turn && piece.queue.length < CRANE_LOAD;
      }

      case "core": {
        return item.kind !== "bit";
      }

      case "battery":
      case "hub":
      case "inverter":
      case "judge":
      case "memory":
      case "transistor": {
        break;
      }
      // No default
    }

    return item.kind === "bit" && acceptsBit(piece, turn);
  },
  swallow = (board: Board, machine: Machine, item: Item): void => {
    if (dreamsOf(machine, item)) {
      machine.boost = DREAM_SECONDS;
      board.events.push({ piece: machine, type: "dreamed" });

      return;
    }

    const stored: Item = recycles(machine, item) ? { kind: "sample", truth: true } : item;

    (machine.stock[stored.kind] ??= []).push(stored);
    board.events.push({ item, piece: machine, type: "swallowed" });
  },
  carry = (piece: Exclude<Piece, Machine>, { item, progress, turn }: Arrival): void => {
    const truth = piece.kind === "inverter" ? !item.truth : item.truth;

    Object.assign(piece, { from: turn, item: { kind: item.kind, truth }, progress });
  },
  receive = (board: Board, piece: Piece, arrival: Arrival): void => {
    const { item, turn } = arrival;

    if (isMachine(piece)) {
      swallow(board, piece, item);

      return;
    }

    switch (piece.kind) {
      case "bridge": {
        piece.lanes[turn % 2] = arrival;

        break;
      }

      case "core": {
        piece.eaten += 1;
        board.events.push({ item, piece, turn, type: "fed" });

        break;
      }

      case "crane": {
        piece.queue.push(item);

        break;
      }

      case "judge": {
        piece.received.push(item.truth);
        board.events.push({ item, piece, type: "judged" });

        break;
      }

      case "memory": {
        piece.waiting = item;

        break;
      }

      case "transistor": {
        transistorSide(piece, turn)?.push(item);

        break;
      }

      case "battery":
      case "belt":
      case "filter":
      case "hub":
      case "inverter":
      case "splitter": {
        carry(piece, arrival);
      }
      // No default
    }
  },
  // Un Hub ne copie que vers les côtés branchés. Sinon, un côté libre le bloquerait pour toujours.
  connected = (board: Board, piece: Piece, side: Turn): boolean => {
    const { x, y } = outletOf(piece, side),
      next = pieceAt(board, x, y);

    if (next?.kind === "transistor") {
      return side % 2 !== next.turn % 2;
    }

    if (next?.kind === "belt") {
      return side !== turned(next.turn, 2);
    }

    return next?.kind === "bridge" || next?.turn === side;
  };

const passes = ({ keep }: Filter, item: Item): boolean => {
  if (keep === "true" || keep === "false") {
    return item.truth === (keep === "true");
  }

  return keep === item.kind;
};

// Ces fonctions s'appellent l'une l'autre : un objet quitte sa case avant que la suivante
// l'accepte. Une boucle pleine tourne donc sans se bloquer.
const flow = {
  advance(board: Board, piece: Piece): void {
    if (piece.visited) {
      return;
    }

    piece.visited = true;

    if (isMachine(piece)) {
      flow.release(board, piece);

      return;
    }

    switch (piece.kind) {
      case "bridge": {
        flow.cross(board, piece);

        break;
      }

      case "crane": {
        flow.drop(board, piece);

        break;
      }

      case "filter":
      case "splitter": {
        flow.sort(board, piece);

        break;
      }

      case "hub": {
        flow.copy(board, piece);

        break;
      }

      case "memory": {
        flow.remember(board, piece);

        break;
      }

      case "core":
      case "judge": {
        break;
      }

      case "battery":
      case "belt":
      case "inverter":
      case "transistor": {
        flow.emit(board, piece, [piece.turn]);
      }
      // No default
    }
  },

  copy(board: Board, hub: Hub): void {
    const { item, progress } = hub;

    if (!item || progress < 1) {
      return;
    }

    const sides =
      hub.pending ??
      [hub.turn, turned(hub.turn, 1), turned(hub.turn, 3)].filter((side) => {
        return connected(board, hub, side);
      });

    if (sides.length === 0) {
      return;
    }

    hub.pending = sides.filter((side) => {
      return !flow.push(board, outletOf(hub, side), {
        item: { ...item },
        progress: progress - 1,
        turn: side,
      });
    });

    if (hub.pending.length === 0) {
      hub.item = undefined;
      hub.pending = undefined;
    } else {
      hub.progress = 1;
    }
  },

  cross(board: Board, bridge: Bridge): void {
    const { lanes } = bridge;

    for (const axis of [0, 1] as const) {
      const lane = lanes[axis];

      if (lane && lane.progress >= 1) {
        lanes[axis] = undefined;

        const arrival = { ...lane, progress: lane.progress - 1 };

        if (!flow.push(board, outletOf(bridge, lane.turn), arrival)) {
          lanes[axis] = { ...lane, progress: 1 };
        }
      }
    }
  },

  drop(board: Board, crane: Crane): void {
    const [item] = crane.load;

    if (
      item &&
      crane.phase >= 0.5 &&
      flow.push(board, craneDrop(crane), { item, progress: 0.5, turn: crane.turn })
    ) {
      crane.load.shift();
      board.events.push({ item, piece: crane, type: "dropped" });
    }
  },

  // Rend le côté par lequel l'objet est parti.
  emit(
    board: Board,
    piece: Exclude<Piece, Machine> & { item: Item | undefined; progress: number },
    sides: ReadonlyArray<Turn>,
  ): Turn | undefined {
    const { item, progress } = piece;

    if (!item || progress < 1) {
      return undefined;
    }

    piece.item = undefined;

    const taken = sides.find((side) => {
      return flow.push(board, outletOf(piece, side), { item, progress: progress - 1, turn: side });
    });

    // Un appel plus profond ne remplit cette case que si toute la chaîne a avancé.
    if (taken === undefined) {
      piece.item = item;
      piece.progress = 1;
    }

    return taken;
  },

  push(board: Board, { x, y }: Cell, arrival: Arrival): boolean {
    const target = pieceAt(board, x, y);

    if (!target) {
      return false;
    }

    if (!accepts(board, target, arrival)) {
      flow.advance(board, target);
    }

    if (!accepts(board, target, arrival)) {
      return false;
    }

    receive(board, target, arrival);

    return true;
  },

  release(board: Board, machine: Machine): void {
    const [item] = machine.output,
      { turn } = machine;

    if (item && flow.push(board, outletOf(machine, turn), { item, progress: 0, turn })) {
      machine.output.shift();
      board.events.push({ item, piece: machine, type: "released" });
    }
  },

  remember(board: Board, memory: Memory): void {
    flow.emit(board, memory, [memory.turn]);

    if (!memory.item && memory.waiting) {
      memory.item = memory.waiting;
      memory.waiting = undefined;
      memory.progress = 0;
      memory.from = memory.turn;
    }
  },

  sort(board: Board, piece: Extract<Piece, { kind: "filter" | "splitter" }>): void {
    const left = turned(piece.turn, 1),
      right = turned(piece.turn, 3);

    if (piece.kind === "splitter") {
      const order = [piece.turn, left, right],
        taken = flow.emit(board, piece, [
          ...order.slice(piece.next),
          ...order.slice(0, piece.next),
        ]);

      if (taken !== undefined) {
        piece.next = (order.indexOf(taken) + 1) % 3;
      }

      return;
    }

    if (piece.item && passes(piece, piece.item)) {
      flow.emit(board, piece, [piece.turn]);

      return;
    }

    const taken = flow.emit(board, piece, piece.next === 0 ? [left, right] : [right, left]);

    if (taken !== undefined) {
      piece.next = taken === left ? 1 : 0;
    }
  },
};

const BIT = "bit",
  slide = (piece: { item: Item | undefined; progress: number }, stride: number): void => {
    if (piece.item) {
      piece.progress = Math.min(piece.progress + stride, MAX_PROGRESS);
    }
  },
  compute = (piece: Battery | Transistor): Item | undefined => {
    if (piece.kind === "battery") {
      const truth = piece.bits[piece.sent];

      if (truth === undefined) {
        return undefined;
      }

      piece.sent += 1;

      return { kind: BIT, truth };
    }

    if (piece.left.length === 0 || piece.right.length === 0) {
      return undefined;
    }

    const left = piece.left.shift(),
      right = piece.right.shift();

    return { kind: BIT, truth: !(left?.truth && right?.truth) };
  },
  // Phase 0 : la Grue charge. De 0 à 0,5, elle va. À 0,5, elle dépose. De 0,5 à 1, elle revient.
  swing = (crane: Crane, stride: number): void => {
    const pace = stride * CRANE_PACE;

    if (crane.phase === 0) {
      if (crane.queue.length > 0) {
        crane.load = crane.queue.splice(0);
        crane.phase = Number.EPSILON;
      }
    } else if (crane.phase < 0.5) {
      crane.phase = Math.min(0.5, crane.phase + pace);
    } else if (crane.load.length === 0) {
      crane.phase = crane.phase + pace >= 1 ? 0 : crane.phase + pace;
    }
  },
  // Rend le lot à travailler, ou rien si la machine attend.
  startBatch = (machine: Machine): { truth: boolean } | undefined => {
    const { input, output } = MACHINES[machine.kind];

    if (output && machine.output.length >= output.count * 2) {
      machine.status = "blocked";

      return undefined;
    }

    if (
      input.some(({ count, kind }) => {
        return (machine.stock[kind]?.length ?? 0) < count;
      })
    ) {
      machine.status = "waiting";

      return undefined;
    }

    const used = input.flatMap(({ count, kind }) => {
      return machine.stock[kind]?.splice(0, count) ?? [];
    });

    return {
      truth: used.every((item) => {
        return item.truth;
      }),
    };
  },
  finishBatch = (board: Board, machine: Machine, batch: { truth: boolean }): void => {
    const { output } = MACHINES[machine.kind];

    machine.made += 1;

    if (!output) {
      board.events.push({ piece: machine, type: "watched" });

      return;
    }

    const wrong = machine.kind === "gpu" && machine.made % board.errorEvery === 0;

    for (let index = 0; index < output.count; index += 1) {
      machine.output.push({ kind: output.kind, truth: batch.truth && !wrong });
    }
  },
  operate = (board: Board, machine: Machine): void => {
    const dreaming = machine.boost > 0;

    if (dreaming) {
      machine.boost -= TICK;
    }

    machine.batch ??= startBatch(machine);

    if (!machine.batch) {
      machine.progress = 0;

      return;
    }

    machine.status = "working";
    machine.progress +=
      (TICK * board.speed(machine.kind) * (dreaming ? DREAM_FACTOR : 1)) /
      MACHINES[machine.kind].seconds;

    if (machine.progress >= 1) {
      finishBatch(board, machine, machine.batch);
      // Le reste compte pour le lot suivant : le débit réel suit la fiche de la machine.
      machine.progress -= 1;
      machine.batch = undefined;
    }
  },
  work = (board: Board, piece: Piece, stride: number): void => {
    if (isMachine(piece)) {
      operate(board, piece);

      return;
    }

    switch (piece.kind) {
      case "battery":
      case "transistor": {
        if (piece.item) {
          slide(piece, stride);
        } else {
          piece.item = compute(piece);
          piece.progress = 0;
        }

        break;
      }

      case "bridge": {
        for (const lane of piece.lanes) {
          if (lane) {
            lane.progress = Math.min(lane.progress + stride, MAX_PROGRESS);
          }
        }

        break;
      }

      case "crane": {
        swing(piece, stride);

        break;
      }

      case "core":
      case "judge": {
        break;
      }

      case "belt":
      case "filter":
      case "hub":
      case "inverter":
      case "memory":
      case "splitter": {
        slide(piece, stride);
      }
      // No default
    }
  };

export const step = (board: Board): void => {
  const pieces = [...board.pieces.values()],
    stride = BELT_SPEED * board.beltSpeed * TICK;

  board.steps += 1;

  for (const piece of pieces) {
    piece.visited = false;
    work(board, piece, stride);
  }

  // L'ordre change à chaque pas : à une jonction, chaque côté passe à son tour.
  if (board.steps % 2 === 1) {
    pieces.reverse();
  }

  for (const piece of pieces) {
    flow.advance(board, piece);
  }
};

export const countOf = (board: Board, kind: PieceKind): number => {
  let count = 0;

  for (const piece of board.pieces.values()) {
    if (piece.kind === kind) {
      count += 1;
    }
  }

  return count;
};
