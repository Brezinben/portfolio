import { array, assert as check, constantFrom, integer, property, record } from "fast-check";
import {
  type PieceKind,
  type Purse,
  canPlace,
  createBoard,
  drain,
  layRoute,
  pieceAt,
  place,
  planRoute,
  step,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

type Board = ReturnType<typeof createBoard>;
type Spot = [x: number, y: number, turn?: 0 | 1 | 2 | 3];

const RICH: Purse = {
    canBridge: true,
    price: (kind) => {
      return kind === "bridge" ? 60 : 2;
    },
    tokens: 1000,
  },
  put = (board: Board, kind: PieceKind, [x, y, turn = 1]: Spot): void => {
    assert.ok(place(board, { kind, turn, x, y }), `${kind} fits at ${x},${y}`);
  },
  plan = (board: Board, [from, to]: [Spot, Spot], purse = RICH): ReturnType<typeof planRoute> => {
    return planRoute(
      board,
      { from: { x: from[0], y: from[1] }, to: { x: to[0], y: to[1] }, turn: 1 },
      purse,
    );
  },
  // Le tracé en texte : une action et un sens par case.
  read = (route: ReturnType<typeof planRoute>): Array<string> => {
    return route.cells.map(({ action, refusal, turn, x, y }) => {
      return `${x},${y} ${refusal ?? `${action} ${turn}`}`;
    });
  };

it("should lay belts on free cells, with one bend", () => {
  const board = createBoard(8),
    route = plan(board, [
      [1, 1],
      [3, 2],
    ]);

  assert.deepEqual(read(route), ["1,1 belt 1", "2,1 belt 1", "3,1 belt 0", "3,2 belt 0"]);
  assert.equal(route.cost, 8);
  assert.equal(layRoute(board, route), true);
  assert.equal(pieceAt(board, 3, 1)?.turn, 0);
});

it("should take the other bend when the first one hits an obstacle", () => {
  const board = createBoard(8);

  put(board, "modem", [3, 0]);

  assert.deepEqual(
    read(
      plan(board, [
        [1, 1],
        [4, 3],
      ]),
    ),
    ["1,1 belt 0", "1,2 belt 0", "1,3 belt 1", "2,3 belt 1", "3,3 belt 1", "4,3 belt 1"],
  );
});

it("should refuse a cell outside the island", () => {
  const board = createBoard(8, {
      buildable: (x) => {
        return x < 5;
      },
    }),
    route = plan(board, [
      [3, 3],
      [6, 3],
    ]);

  assert.deepEqual(read(route), ["3,3 belt 1", "4,3 belt 1", "5,3 outside", "6,3 outside"]);
  assert.equal(route.refusal, "outside");
});

it("should refuse a machine in the middle of the way", () => {
  const board = createBoard(9);

  put(board, "modem", [3, 3]);

  assert.equal(
    plan(board, [
      [1, 3],
      [7, 3],
    ]).refusal,
    "occupied",
  );
});

it("should end on a machine by its input side", () => {
  const board = createBoard(9);

  put(board, "computer", [4, 3]);

  const route = plan(board, [
    [2, 3],
    [5, 3],
  ]);

  assert.deepEqual(read(route), ["2,3 belt 1", "3,3 belt 1", "4,3 join 1"]);
  assert.equal(route.refusal, undefined);
});

it("should refuse a machine by a side that is not an input", () => {
  const board = createBoard(9);

  put(board, "computer", [4, 3]);

  assert.equal(
    plan(board, [
      [4, 7],
      [4, 4],
    ]).refusal,
    "wrongSide",
  );
});

it("should start from the free output of a machine", () => {
  const board = createBoard(9);

  put(board, "modem", [1, 1]);

  assert.deepEqual(
    read(
      plan(board, [
        [1, 1],
        [5, 2],
      ]),
    ),
    ["3,2 belt 1", "4,2 belt 1", "5,2 belt 1"],
  );
});

it("should turn the last belt towards the input it touches", () => {
  const board = createBoard(9);

  put(board, "computer", [4, 4]);

  const route = plan(board, [
    [3, 1],
    [3, 4],
  ]);

  assert.equal(route.cells.at(-1)?.turn, 1);
});

it("should join the side of a belt at the end of the way", () => {
  const board = createBoard(8);

  put(board, "belt", [4, 2, 0]);

  const route = plan(board, [
    [2, 2],
    [4, 2],
  ]);

  assert.equal(read(route).at(-1), "4,2 join 1");
  assert.equal(route.cost, 4);
  layRoute(board, route);
  assert.equal(pieceAt(board, 4, 2)?.turn, 0, "the joined belt keeps its turn");
});

it("should cross a belt with a bridge", () => {
  const board = createBoard(8);

  put(board, "belt", [3, 2, 0]);

  const route = plan(board, [
    [2, 2],
    [4, 2],
  ]);

  assert.deepEqual(read(route), ["2,2 belt 1", "3,2 bridge 1", "4,2 belt 1"]);
  // Deux tapis, un Pont, et le tapis remplacé rendu.
  assert.equal(route.cost, 2 + 60 + 2 - 2);
  layRoute(board, route);
  assert.equal(pieceAt(board, 3, 2)?.kind, "bridge");
});

it("should refuse to cross a belt while bridges are locked", () => {
  const board = createBoard(8);

  put(board, "belt", [3, 2, 0]);

  assert.equal(
    plan(
      board,
      [
        [2, 2],
        [4, 2],
      ],
      { ...RICH, canBridge: false },
    ).refusal,
    "bridgeLocked",
  );
});

it("should refuse two belts face to face", () => {
  const board = createBoard(8);

  put(board, "belt", [4, 2, 3]);

  for (const end of [4, 5]) {
    assert.equal(
      plan(board, [
        [2, 2],
        [end, 2],
      ]).refusal,
      "facing",
    );
  }
});

it("should keep a belt that already goes the same way, for free", () => {
  const board = createBoard(8);

  put(board, "belt", [3, 2]);

  const route = plan(board, [
    [2, 2],
    [4, 2],
  ]);

  assert.deepEqual(read(route), ["2,2 belt 1", "3,2 keep 1", "4,2 belt 1"]);
  assert.equal(route.cost, 4);
});

it("should refuse to leave a belt by its side", () => {
  const board = createBoard(8);

  for (const x of [2, 3, 4, 5]) {
    put(board, "belt", [x, 2]);
  }

  assert.equal(
    plan(board, [
      [2, 2],
      [4, 4],
    ]).refusal,
    "diverted",
  );
});

it("should turn the last belt of a line to go on", () => {
  const board = createBoard(8);

  put(board, "belt", [2, 2]);
  put(board, "belt", [3, 2]);

  const route = plan(board, [
    [3, 2],
    [3, 4],
  ]);

  assert.deepEqual(read(route), ["3,2 turn 0", "3,3 belt 0", "3,4 belt 0"]);
  layRoute(board, route);
  assert.equal(pieceAt(board, 3, 2)?.turn, 0);
});

it("should go straight through a bridge and refuse to bend on it", () => {
  const board = createBoard(8);

  put(board, "bridge", [3, 2]);
  // Le départ vers le bas est pris : le seul coude possible tombe sur le Pont.
  put(board, "modem", [1, 3]);

  assert.equal(
    plan(board, [
      [2, 2],
      [4, 2],
    ]).refusal,
    undefined,
  );
  assert.equal(
    plan(board, [
      [1, 2],
      [3, 4],
    ]).refusal,
    "bridgeBend",
  );
});

it("should say how many tokens are missing", () => {
  const route = plan(
    createBoard(8),
    [
      [1, 1],
      [5, 1],
    ],
    { ...RICH, tokens: 7 },
  );

  assert.equal(route.refusal, "tooDear");
  assert.equal(route.missing, 3);
  assert.deepEqual(
    route.cells.map((cell) => {
      return cell.refusal;
    }),
    [undefined, undefined, undefined, "tooDear", "tooDear"],
  );
});

it("should lay nothing when one cell is refused", () => {
  const board = createBoard(8);

  put(board, "belt", [4, 2, 3]);

  const route = plan(board, [
    [2, 2],
    [5, 2],
  ]);

  assert.equal(layRoute(board, route), false);
  assert.equal(board.pieces.size, 1);
});

const CELL = record({ x: integer({ max: 9, min: 0 }), y: integer({ max: 9, min: 0 }) }),
  TURN = constantFrom(0 as const, 1 as const, 2 as const, 3 as const),
  KIND = constantFrom<PieceKind>("belt", "belt", "belt", "bridge", "modem", "chip", "splitter");

// La promesse de l'aperçu : ce qu'il accepte se pose en entier, et coûte le prix annoncé.
it("should lay every accepted route in full", () => {
  const accepted = property(
    array(record({ kind: KIND, spot: CELL, turn: TURN }), { maxLength: 30 }),
    record({ from: CELL, to: CELL, turn: TURN }),
    integer({ max: 200, min: 0 }),
    (pieces, wish, tokens) => {
      const board = createBoard(10);

      for (const { kind, spot, turn } of pieces) {
        if (canPlace(board, { kind, ...spot })) {
          place(board, { kind, turn, ...spot });
        }
      }

      const route = planRoute(board, wish, { ...RICH, tokens }),
        before = board.pieces.size,
        laid = layRoute(board, route);

      assert.equal(laid, route.refusal === undefined);

      if (!laid) {
        assert.equal(board.pieces.size, before);

        return;
      }

      assert.ok(route.cost <= tokens);

      for (const { action, turn, x, y } of route.cells) {
        const piece = pieceAt(board, x, y);

        assert.ok(piece, "no hole in the route");

        if (action === "bridge") {
          assert.equal(piece.kind, "bridge");
        } else if (action !== "join" && piece.kind === "belt") {
          assert.equal(piece.turn, turn);
        }
      }
    },
  );

  check(accepted);
});

it("should carry a sample along a laid route up to the core", () => {
  const board = createBoard(12);

  put(board, "modem", [1, 1]);
  put(board, "core", [6, 5]);

  const route = plan(board, [
    [1, 1],
    [7, 6],
  ]);

  assert.ok(layRoute(board, route));

  for (let index = 0; index < 400; index += 1) {
    step(board);
  }

  assert.ok(
    drain(board).some((event) => {
      return event.type === "fed";
    }),
  );
});
