import {
  type Session,
  aimAt,
  cancel,
  confirm,
  isOutlet,
  lift,
  newHand,
  newSession,
  pick,
  pieceAt,
  place,
  previewOf,
  pull,
  research,
  turnHand,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

const rich = (tokens = 10_000): Session => {
    const session = newSession();

    session.game.tokens = tokens;
    research(session, "fingers");
    research(session, "computer");

    return session;
  },
  center = (x: number, y: number) => {
    return { x: x + 0.5, y: y + 0.5 };
  },
  kindAt = (session: Session, x: number, y: number) => {
    return pieceAt(session.board, x, y)?.kind;
  };

it("should buy the chosen piece where the player aims", () => {
  const session = rich(),
    hand = newHand(),
    before = session.game.tokens;

  pick(session, hand, "modem");
  aimAt(hand, center(12, 12));

  assert.equal(confirm(session, hand).type, "placed");
  assert.equal(kindAt(session, 12, 12), "modem");
  assert.equal(session.game.tokens, before - 15);
  assert.equal(hand.tool, "modem", "the tool stays in hand for the next one");
});

it("should say what is missing when a piece is too dear", () => {
  const session = newSession(),
    hand = newHand();

  session.game.tokens = 4;
  pick(session, hand, "modem");
  aimAt(hand, center(12, 12));

  assert.deepEqual(confirm(session, hand), {
    reason: "Il te manque 11 tokens.",
    type: "refused",
  });
});

it("should say why a piece does not fit", () => {
  const session = rich(),
    hand = newHand();

  pick(session, hand, "modem");
  aimAt(hand, center(17, 17));

  assert.deepEqual(confirm(session, hand), { reason: "La place est prise.", type: "refused" });

  aimAt(hand, center(2, 2));

  assert.deepEqual(confirm(session, hand), { reason: "L'île s'arrête ici.", type: "refused" });
});

it("should pull a belt from the outlet of a machine to the core", () => {
  const session = rich(),
    hand = newHand();

  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 16 }));
  pull(hand, center(12, 16));
  aimAt(hand, center(17, 17));

  assert.equal(confirm(session, hand).type, "placed");
  assert.deepEqual([kindAt(session, 14, 17), kindAt(session, 15, 17)], ["belt", "belt"]);
  assert.equal(hand.pulled, undefined, "the belt is done");
});

it("should lay nothing when one cell is refused, and say why", () => {
  const session = rich(),
    hand = newHand(),
    placed = session.board.pieces.size;

  // L'entrée de la Box n'existe pas : elle ne reçoit rien.
  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));
  assert.ok(place(session.board, { kind: "computer", turn: 1, x: 20, y: 12 }));
  pull(hand, center(12, 20));
  aimAt(hand, center(12, 12));
  assert.deepEqual(confirm(session, hand), {
    reason: "Cette machine ne reçoit rien.",
    type: "refused",
  });

  pull(hand, center(20, 20));
  aimAt(hand, center(20, 12));
  assert.deepEqual(confirm(session, hand), {
    reason: "L'entrée est de l'autre côté.",
    type: "refused",
  });
  assert.equal(session.board.pieces.size, placed + 2);
});

it("should move a machine with what it holds, and bring it home when the place is taken", () => {
  const session = rich(),
    hand = newHand(),
    modem = place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 });

  assert.ok(modem);
  lift(session, hand, modem);
  assert.equal(kindAt(session, 12, 12), undefined, "it is in the hand");
  aimAt(hand, center(17, 17));
  assert.deepEqual(confirm(session, hand), {
    reason: "La place est prise. La pièce revient chez elle.",
    type: "refused",
  });
  assert.equal(pieceAt(session.board, 12, 12), modem);

  lift(session, hand, modem);
  aimAt(hand, center(20, 12));
  assert.equal(confirm(session, hand).type, "placed");
  assert.equal(pieceAt(session.board, 20, 12), modem);
});

it("should bring a lifted machine home with its first turn on cancel", () => {
  const session = rich(),
    hand = newHand(),
    modem = place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 });

  assert.ok(modem);
  lift(session, hand, modem);
  turnHand(hand);
  assert.equal(modem.turn, 2);
  assert.equal(cancel(session, hand), true);
  assert.equal(pieceAt(session.board, 12, 12)?.turn, 1);
  assert.equal(cancel(session, hand), false, "nothing is left to cancel");
});

it("should give every token back for a removed piece", () => {
  const session = rich(),
    hand = newHand(),
    before = session.game.tokens;

  pick(session, hand, "modem");
  aimAt(hand, center(12, 12));
  confirm(session, hand);
  pick(session, hand, "erase");

  assert.equal(confirm(session, hand).type, "sold");
  assert.equal(session.game.tokens, before);
  assert.equal(confirm(session, hand).type, "nothing", "the cell is empty");
});

it("should never sell the core", () => {
  const session = rich(),
    hand = newHand();

  pick(session, hand, "erase");
  aimAt(hand, center(17, 17));

  assert.equal(confirm(session, hand).type, "nothing");
  assert.equal(kindAt(session, 17, 17), "core");
});

it("should show no port at rest", () => {
  const session = rich();

  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));
  assert.deepEqual(previewOf(session, newHand()).ports, []);
});

it("should show the free outlet of the machine under the pointer", () => {
  const session = rich(),
    hand = newHand();

  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));
  aimAt(hand, center(12, 12));

  const { ports } = previewOf(session, hand);

  assert.deepEqual(
    ports.map(({ open, role, x, y }) => {
      return { open, role, x, y };
    }),
    [{ open: true, role: "output", x: 14, y: 13 }],
  );
});

it("should bar the inputs that refuse the product of the pulled machine", () => {
  const session = rich(),
    hand = newHand();

  session.game.tokens = 1e6;
  research(session, "chip");
  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));
  assert.ok(place(session.board, { kind: "computer", turn: 1, x: 20, y: 12 }));
  assert.ok(place(session.board, { kind: "chip", turn: 1, x: 20, y: 20 }));
  pull(hand, center(12, 12));
  aimAt(hand, center(16, 13));

  const inputs = previewOf(session, hand).ports.filter((port) => {
      return port.role === "input";
    }),
    openAt = (x: number, y: number) => {
      return inputs.find((port) => {
        return port.x === x && port.y === y;
      })?.open;
    };

  assert.equal(openAt(19, 12), true, "the computer cuts samples");
  assert.equal(openAt(19, 20), false, "the chip wants chunks");
  assert.equal(openAt(17, 15), true, "the core eats everything");
});

it("should show the ports of the piece in hand", () => {
  const session = rich(),
    hand = newHand();

  pick(session, hand, "computer");
  aimAt(hand, center(12, 12));

  const { ghosts, ports } = previewOf(session, hand);

  assert.deepEqual(ghosts, [{ kind: "computer", ok: true, turn: 1, x: 12, y: 12 }]);
  assert.deepEqual(
    ports
      .filter((port) => {
        return Math.abs(port.x - 12) < 4 && port.y < 15;
      })
      .map(({ role, x, y }) => {
        return `${role} ${x},${y}`;
      })
      .toSorted(),
    ["input 11,12", "input 11,13", "output 14,13"],
  );
});

it("should preview each cell of the route with its verdict", () => {
  const session = rich(),
    hand = newHand();

  assert.ok(place(session.board, { kind: "computer", turn: 1, x: 20, y: 12 }));
  pick(session, hand, "belt");
  pull(hand, center(20, 17));
  aimAt(hand, center(20, 13));

  const { ghosts, reason } = previewOf(session, hand);

  assert.deepEqual(
    ghosts.map(({ ok }) => {
      return ok;
    }),
    [true, true, true, true, false],
  );
  assert.equal(reason, "L'entrée est de l'autre côté.");
});

it("should do nothing with an empty hand, or one that aims nowhere", () => {
  const session = rich(),
    hand = newHand();

  assert.deepEqual(confirm(session, hand), { type: "nothing" });
  assert.equal(cancel(session, hand), false, "there was nothing to let go");

  pick(session, hand, "modem");

  assert.deepEqual(confirm(session, hand), { type: "nothing" });
  assert.deepEqual(previewOf(session, hand), { ghosts: [], ports: [], reason: undefined });
});

it("should let go of the belt end first, then of the tool", () => {
  const session = rich(),
    hand = newHand();

  pick(session, hand, "belt");
  pull(hand, center(14, 13));

  assert.equal(cancel(session, hand), true);
  assert.equal(hand.tool, "belt", "the tool stays when the belt end is let go");
  assert.equal(cancel(session, hand), true);
  assert.equal(hand.tool, undefined);
});

it("should bring a lifted machine home when another tool is picked", () => {
  const session = rich(),
    hand = newHand(),
    modem = place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 });

  assert.ok(modem);
  assert.ok(lift(session, hand, modem));
  pick(session, hand, "erase");

  assert.equal(kindAt(session, 12, 12), "modem");
  assert.equal(hand.carried, undefined);
});

it("should never lift the core", () => {
  const session = rich(),
    core = pieceAt(session.board, 17, 17);

  assert.ok(core);
  assert.equal(lift(session, newHand(), core), false);
  assert.equal(kindAt(session, 17, 17), "core");
});

it("should show the piece about to be removed", () => {
  const session = rich(),
    hand = newHand();

  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));
  pick(session, hand, "erase");
  aimAt(hand, center(13, 12));

  assert.deepEqual(previewOf(session, hand), {
    ghosts: [{ kind: "modem", ok: false, turn: 1, x: 12, y: 12 }],
    ports: [],
    reason: undefined,
  });
});

it("should start a belt only from a free cell in front of an outlet", () => {
  const session = rich();

  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 12 }));

  assert.equal(isOutlet(session, center(14, 13)), true);
  assert.equal(isOutlet(session, center(14, 12)), false, "beside the outlet");

  assert.ok(place(session.board, { kind: "belt", turn: 1, x: 14, y: 13 }));

  assert.equal(isOutlet(session, center(14, 13)), false, "a belt is already there");
  assert.equal(isOutlet(session, center(15, 13)), false, "a belt is no machine");
});

it("should say what is missing when a belt is too dear", () => {
  const session = rich(),
    hand = newHand();

  session.game.tokens = 5;
  pull(hand, center(12, 12));
  aimAt(hand, center(15, 12));

  assert.deepEqual(confirm(session, hand), {
    reason: "Il te manque 3 tokens.",
    type: "refused",
  });
});
