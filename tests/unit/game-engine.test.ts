import {
  type BoardEvent,
  type Item,
  type ItemKind,
  type Piece,
  type PieceKind,
  buildPlan,
  canPlace,
  createBoard,
  drain,
  pieceAt,
  place,
  portsOf,
  putBack,
  remove,
  rotate,
  step,
} from "../../src/game.ts";
import { FULL_FACTORY } from "../helpers/plans.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

type Board = ReturnType<typeof createBoard>;
type Spot = [x: number, y: number, turn?: 0 | 1 | 2 | 3];

interface Supply {
  refill: () => void;
  sent: () => number;
}

const STEPS_PER_SECOND = 20,
  run = (board: Board, seconds: number, beforeStep?: () => void): Array<BoardEvent> => {
    const events: Array<BoardEvent> = [];

    for (let index = 0; index < seconds * STEPS_PER_SECOND; index += 1) {
      beforeStep?.();
      step(board);
      events.push(...drain(board));
    }

    return events;
  },
  put = (board: Board, kind: PieceKind, [x, y, turn = 1]: Spot): Piece => {
    const piece = place(board, { kind, turn, x, y });

    assert.ok(piece, `${kind} fits at ${x},${y}`);

    return piece;
  },
  carried = (piece: Piece | undefined): Item | undefined => {
    return piece && "item" in piece ? piece.item : undefined;
  },
  // Remplit un tapis dès qu'il se vide, et compte ce qui part.
  supply = (belt: Piece, item: Item): Supply => {
    let sent = 0;

    return {
      refill: () => {
        if (belt.kind === "belt" && !belt.item) {
          belt.item = { ...item };
          belt.progress = 0;
          sent += 1;
        }
      },
      sent: () => {
        return sent;
      },
    };
  },
  fedItems = (events: ReadonlyArray<BoardEvent>): Array<Item> => {
    return events.flatMap((event) => {
      return event.type === "fed" ? [event.item] : [];
    });
  };

// La table de la spec : machine, ce qu'elle reçoit, ce qu'elle rend, durée en secondes.
const RECIPES: ReadonlyArray<
  [PieceKind, ReadonlyArray<[ItemKind, number]>, [ItemKind, number], number]
> = [
  ["modem", [], ["sample", 1], 2],
  ["computer", [["sample", 1]], ["chunk", 2], 1],
  ["chip", [["chunk", 2]], ["vector", 1], 1],
  ["lavaLamp", [["vector", 3]], ["thought", 1], 3],
  [
    "gpu",
    [
      ["thought", 1],
      ["chunk", 2],
    ],
    ["answer", 1],
    2,
  ],
  [
    "agent",
    [
      ["answer", 2],
      ["vector", 1],
    ],
    ["action", 1],
    4,
  ],
  [
    "worldServer",
    [
      ["action", 2],
      ["thought", 1],
    ],
    ["world", 1],
    8,
  ],
];

for (const [kind, inputs, [output, count], seconds] of RECIPES) {
  it(`should run the recipe of the ${kind} at its pace`, () => {
    // Des tapis deux fois plus rapides : seule la machine limite le débit.
    const board = createBoard(12, { beltSpeed: 2 }),
      supplies = inputs.map(([item], index) => {
        return supply(put(board, "belt", [2, 3 + index]), { kind: item, truth: true });
      });

    put(board, kind, [3, 3]);
    put(board, "belt", [5, 4]);
    put(board, "core", [6, 3]);

    const refill = (): void => {
      for (const source of supplies) {
        source.refill();
      }
    };

    run(board, 60, refill);

    const before = supplies.map((source) => {
        return source.sent();
      }),
      fed = fedItems(run(board, 240, refill)),
      batches = 240 / seconds;

    assert.ok(
      fed.every((item) => {
        return item.kind === output;
      }),
      "nothing else comes out",
    );
    assert.ok(Math.abs(fed.length - batches * count) <= count, `${fed.length} items fed`);

    for (const [index, [item, needed]] of inputs.entries()) {
      const used = (supplies[index]?.sent() ?? 0) - (before[index] ?? 0);

      assert.ok(Math.abs(used - batches * needed) <= needed, `${used} ${item} used`);
    }
  });
}

it("should keep the full factory near the pace the simulated game assumes", () => {
  const board = createBoard(35);

  put(board, "core", [16, 16, 0]);
  assert.ok(buildPlan(board, FULL_FACTORY));
  run(board, 120);

  const worlds = fedItems(run(board, 600)).filter((item) => {
    return item.kind === "world" && item.truth;
  });

  assert.ok(worlds.length >= 40 && worlds.length <= 50, `${worlds.length} worlds in ten minutes`);
});

it("should keep a full loop of belts turning", () => {
  const board = createBoard(4),
    loop = [
      put(board, "belt", [1, 1, 1]),
      put(board, "belt", [2, 1, 0]),
      put(board, "belt", [2, 2, 3]),
    ],
    last = put(board, "belt", [1, 2, 2]),
    order: Array<ItemKind> = ["sample", "chunk", "vector", "thought"],
    read = (): Array<ItemKind | undefined> => {
      return [...loop, last].map((belt) => {
        return carried(belt)?.kind;
      });
    };

  for (const [index, belt] of [...loop, last].entries()) {
    const kind = order[index];

    if (belt.kind === "belt" && kind) {
      belt.item = { kind, truth: true };
    }
  }

  run(board, 0.55);
  assert.deepEqual(read(), ["thought", "sample", "chunk", "vector"]);
  run(board, 100);
  assert.deepEqual(new Set(read()), new Set(order), "no item is lost");
});

it("should make the graphics card wrong one answer out of three", () => {
  const board = createBoard(12),
    thoughts = supply(put(board, "belt", [2, 3]), { kind: "thought", truth: true }),
    chunks = supply(put(board, "belt", [2, 4]), { kind: "chunk", truth: true });

  put(board, "gpu", [3, 3]);
  put(board, "belt", [5, 4]);
  put(board, "core", [6, 3]);

  const answers = fedItems(
    run(board, 60, () => {
      thoughts.refill();
      chunks.refill();
    }),
  );

  assert.deepEqual(
    answers.slice(0, 6).map((answer) => {
      return answer.truth;
    }),
    [true, true, false, true, true, false],
  );
});

for (const kind of ["answer", "action", "world"] as const) {
  it(`should recycle a false ${kind} into true chunks`, () => {
    const board = createBoard(12),
      errors = supply(put(board, "belt", [2, 3]), { kind, truth: false });

    put(board, "computer", [3, 3]);
    put(board, "belt", [5, 4]);
    put(board, "core", [6, 3]);

    const [first] = fedItems(run(board, 10, errors.refill));

    assert.deepEqual(first, { kind: "chunk", truth: true });
  });
}

it("should make an error spread to what is built on it", () => {
  const board = createBoard(12),
    answers = supply(put(board, "belt", [2, 3]), { kind: "answer", truth: false }),
    vectors = supply(put(board, "belt", [2, 4]), { kind: "vector", truth: true });

  put(board, "agent", [3, 3]);
  put(board, "belt", [5, 4]);
  put(board, "core", [6, 3]);

  const [first] = fedItems(
    run(board, 10, () => {
      answers.refill();
      vectors.refill();
    }),
  );

  assert.deepEqual(first, { kind: "action", truth: false });
});

const chunksIn = (dreams: boolean): number => {
  const board = createBoard(12, { beltSpeed: 8, dreams }),
    samples = supply(put(board, "belt", [2, 3]), { kind: "sample", truth: true }),
    worlds = supply(put(board, "belt", [2, 4]), { kind: "world", truth: true });

  put(board, "computer", [3, 3]);
  put(board, "belt", [5, 4]);
  put(board, "core", [6, 3]);
  run(board, 5, () => {
    samples.refill();
    worlds.refill();
  });

  return fedItems(
    run(board, 30, () => {
      samples.refill();
      worlds.refill();
    }),
  ).length;
};

it("should speed a computer up with a true world once dreams are known", () => {
  assert.ok(Math.abs(chunksIn(false) - 60) <= 2);
  assert.ok(Math.abs(chunksIn(true) - 240) <= 4);
});

it("should share a flow in three with a splitter", () => {
  const board = createBoard(9),
    source = supply(put(board, "belt", [2, 4]), { kind: "sample", truth: true });

  put(board, "splitter", [3, 4]);

  const branches = [
    put(board, "belt", [4, 4]),
    put(board, "belt", [3, 5, 0]),
    put(board, "belt", [3, 3, 2]),
  ];

  run(board, 4, source.refill);
  assert.ok(
    branches.every((belt) => {
      return carried(belt);
    }),
    "each branch gets its share",
  );
});

it("should send what a filter refuses to its sides", () => {
  const board = createBoard(9),
    source = put(board, "belt", [2, 4]),
    filter = put(board, "filter", [3, 4]),
    ahead = put(board, "belt", [4, 4]),
    side = put(board, "belt", [3, 5, 0]);

  assert.ok(source.kind === "belt" && filter.kind === "filter");
  source.item = { kind: "answer", truth: false };
  run(board, 2);
  assert.equal(carried(side)?.truth, false);
  assert.equal(carried(ahead), undefined);

  filter.keep = "vector";
  source.item = { kind: "vector", truth: true };
  run(board, 2);
  assert.equal(carried(ahead)?.kind, "vector");
});

it("should let two belts cross on a bridge", () => {
  const board = createBoard(7),
    right = supply(put(board, "belt", [2, 3, 1]), { kind: "sample", truth: true }),
    down = supply(put(board, "belt", [3, 2, 0]), { kind: "vector", truth: true }),
    rightEnd = put(board, "belt", [4, 3, 1]),
    downEnd = put(board, "belt", [3, 4, 0]);

  put(board, "bridge", [3, 3]);
  run(board, 4, () => {
    right.refill();
    down.refill();
  });
  assert.equal(carried(rightEnd)?.kind, "sample");
  assert.equal(carried(downEnd)?.kind, "vector");
});

it("should carry items six cells away with a crane", () => {
  const board = createBoard(14),
    source = supply(put(board, "belt", [1, 3]), { kind: "sample", truth: true });

  // La Grue occupe les colonnes 2 et 3. Sa sortie est en colonne 4, et la dépose tombe en 8.
  put(board, "crane", [2, 3]);
  put(board, "belt", [8, 4]);
  put(board, "core", [9, 3]);

  assert.ok(fedItems(run(board, 10, source.refill)).length > 0);
});

it("should refuse a taken cell, a cell outside and a cell out of reach", () => {
  const board = createBoard(6, {
    buildable: (x) => {
      return x > 0;
    },
  });

  put(board, "modem", [2, 2]);
  assert.equal(canPlace(board, { kind: "belt", x: 3, y: 3 }), false);
  assert.equal(canPlace(board, { kind: "modem", x: 5, y: 0 }), false);
  assert.equal(canPlace(board, { kind: "belt", x: 0, y: 0 }), false);
  assert.equal(place(board, { kind: "belt", turn: 0, x: 3, y: 3 }), undefined);
  assert.equal(canPlace(board, { kind: "belt", x: 4, y: 3 }), true);
});

it("should move a machine with what it holds", () => {
  const board = createBoard(8),
    samples = supply(put(board, "belt", [0, 1]), { kind: "sample", truth: true }),
    computer = put(board, "computer", [1, 1]);

  put(board, "belt", [5, 5]);
  run(board, 5, samples.refill);
  remove(board, computer);
  assert.equal(pieceAt(board, 1, 1), undefined);
  assert.equal(putBack(board, computer, { x: 4, y: 4 }), false, "the belt is in the way");
  assert.equal(putBack(board, computer, { x: 4, y: 2 }), true);
  assert.equal(pieceAt(board, 5, 3), computer);
  put(board, "belt", [6, 3]);
  run(board, 1);
  assert.equal(carried(pieceAt(board, 6, 3))?.kind, "chunk");
});

it("should turn the ports with the machine", () => {
  const board = createBoard(8),
    chip = put(board, "chip", [3, 3, 1]);

  assert.deepEqual(portsOf(chip), {
    inputs: [
      { reject: false, turn: 1, x: 2, y: 3 },
      { reject: false, turn: 1, x: 2, y: 4 },
    ],
    outputs: [{ reject: false, turn: 1, x: 5, y: 4 }],
  });
  rotate(chip);
  assert.deepEqual(portsOf(chip).outputs, [{ reject: false, turn: 2, x: 4, y: 2 }]);
});

it("should mark the sides of a filter as rejects", () => {
  const board = createBoard(5);

  assert.deepEqual(portsOf(put(board, "filter", [2, 2, 1])).outputs, [
    { reject: false, turn: 1, x: 3, y: 2 },
    { reject: true, turn: 2, x: 2, y: 1 },
    { reject: true, turn: 0, x: 2, y: 3 },
  ]);
});

it("should open the core on its four sides", () => {
  const board = createBoard(7),
    { inputs, outputs } = portsOf(put(board, "core", [2, 2, 0]));

  assert.equal(inputs.length, 12);
  assert.deepEqual(outputs, []);
});

const play = (): string => {
  const board = createBoard(35);

  put(board, "core", [16, 16, 0]);
  buildPlan(board, FULL_FACTORY);

  return run(board, 60)
    .map((event) => {
      return `${event.type}${event.piece.id}`;
    })
    .join(" ");
};

it("should give the same run for the same plan", () => {
  assert.equal(play(), play());
});
