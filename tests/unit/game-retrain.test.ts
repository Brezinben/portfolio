import {
  type Session,
  advance,
  comeBack,
  finish,
  isEndingDue,
  newSession,
  pieceAt,
  place,
  research,
  retrainFactory,
  upgrade,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

const HOUR = 3600,
  factory = (): Session => {
    const session = newSession();

    // 2 millions de tokens gagnés font le premier poids.
    session.game.lifetime = 2e6;
    session.game.tokens = 5000;
    assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 16 }));
    assert.ok(place(session.board, { kind: "belt", turn: 1, x: 14, y: 17 }));

    return session;
  },
  rememberPlans = (session: Session): void => {
    session.game.weights = 3;
    assert.ok(upgrade(session, "instinct"));
    assert.ok(upgrade(session, "blueprints"));
  },
  kindsOn = ({ board }: Session): Array<string> => {
    return [...board.pieces.values()]
      .map(({ kind }) => {
        return kind;
      })
      .toSorted();
  },
  run = (session: Session, seconds: number): void => {
    for (let index = 0; index < seconds * 10; index += 1) {
      advance(session, 0.1);
    }
  };

it("should trade the factory for weights, and leave the core alone on the island", () => {
  const session = factory();

  assert.equal(retrainFactory(session), 1);
  assert.deepEqual(kindsOn(session), ["core"]);
  assert.equal(session.game.weights, 1);
  assert.equal(session.game.tokens, 0);
  assert.equal(session.income, 0);
});

it("should change nothing when no weight waits", () => {
  const session = factory();

  session.game.lifetime = 10;

  assert.equal(retrainFactory(session), 0);
  assert.deepEqual(kindsOn(session), ["belt", "core", "modem"]);
  assert.equal(session.game.retrains, 0);
});

it("should forget the old factory without the memory of the plans", () => {
  const session = factory();

  retrainFactory(session);

  assert.deepEqual(session.ghosts, []);
});

it("should rebuild the old factory piece by piece, the cheapest first, as tokens come", () => {
  const session = factory();

  rememberPlans(session);
  retrainFactory(session);

  assert.equal(session.ghosts.length, 2);

  session.game.tokens = 5;
  run(session, 1);

  assert.deepEqual(kindsOn(session), ["belt", "core"], "the modem is still too dear");

  session.game.tokens = 15;
  run(session, 1);

  assert.deepEqual(kindsOn(session), ["belt", "core", "modem"]);
  assert.equal(pieceAt(session.board, 12, 16)?.turn, 1);
  assert.deepEqual(session.ghosts, []);
});

it("should keep a ghost that waits for its research or for a bigger island", () => {
  const session = factory();

  assert.ok(place(session.board, { kind: "computer", turn: 0, x: 20, y: 12 }));
  rememberPlans(session);
  retrainFactory(session);
  session.game.tokens = 1e6;
  run(session, 1);

  assert.deepEqual(
    session.ghosts.map(({ kind }) => {
      return kind;
    }),
    ["computer"],
  );

  research(session, "fingers");
  research(session, "computer");
  run(session, 1);

  assert.equal(pieceAt(session.board, 20, 12)?.kind, "computer");
});

it("should drop the ghost whose place the player took", () => {
  const session = factory();

  rememberPlans(session);
  retrainFactory(session);
  assert.ok(place(session.board, { kind: "modem", turn: 0, x: 13, y: 17 }));
  session.game.tokens = 1e6;
  run(session, 1);

  assert.deepEqual(session.ghosts, []);
  assert.deepEqual(kindsOn(session), ["core", "modem"]);
});

it("should keep the pieces that still wait when the player retrains again", () => {
  const session = factory();

  rememberPlans(session);
  retrainFactory(session);
  session.game.tokens = 5;
  run(session, 1);
  assert.deepEqual(kindsOn(session), ["belt", "core"], "the modem still waits");

  session.game.lifetime = 2e9;
  assert.ok(retrainFactory(session) > 0);
  session.game.tokens = 1e6;
  run(session, 1);

  assert.deepEqual(kindsOn(session), ["belt", "core", "modem"]);
});

it("should keep the choice of a rebuilt filter", () => {
  const session = factory(),
    filter = place(session.board, { kind: "filter", turn: 0, x: 20, y: 12 });

  assert.ok(filter?.kind === "filter");
  filter.keep = "false";
  rememberPlans(session);
  retrainFactory(session);
  session.effects = { ...session.effects, unlocked: new Set(["belt", "filter", "modem"]) };
  session.game.tokens = 1e6;
  run(session, 1);

  const rebuilt = pieceAt(session.board, 20, 12);

  assert.equal(rebuilt?.kind === "filter" && rebuilt.keep, "false");
});

it("should raise the cheap levels alone once the accountant is there", () => {
  const session = newSession();

  session.game.tokens = 599;
  run(session, 1);
  assert.equal(session.game.levels.modem, 0);

  session.effects = { ...session.effects, buysLevels: true };
  run(session, 1);
  assert.equal(session.game.levels.modem, 0, "a level stays under a tenth of the purse");

  session.game.tokens = 601;
  run(session, 1);
  assert.equal(session.game.levels.modem, 1);
  assert.equal(session.game.tokens, 541);
});

it("should pay what the factory made while the player was away, up to eight hours", () => {
  const session = newSession();

  session.income = 2;

  assert.equal(comeBack(session, 30), 0, "a short absence says nothing");
  assert.equal(comeBack(session, HOUR), 2 * HOUR);
  assert.equal(session.game.tokens, 2 * HOUR);
  assert.equal(comeBack(session, 100 * HOUR), 16 * HOUR);
});

it("should pay a full day once the factory sleeps deeply", () => {
  const session = newSession();

  session.game.weights = 100;

  for (const id of ["instinct", "muscle", "suitcase", "deepSleep"] as const) {
    assert.ok(upgrade(session, id));
  }

  session.income = 1;

  assert.equal(comeBack(session, 100 * HOUR), 24 * HOUR);
});

it("should ask the last question once the eye ate four hundred worlds, and only once", () => {
  const session = newSession();

  session.game.worlds = 399;
  assert.equal(isEndingDue(session), false);

  session.game.worlds = 400;
  assert.equal(isEndingDue(session), true);

  finish(session, "watched");
  assert.equal(isEndingDue(session), false);
  assert.equal(session.game.ending, "watched");
});

it("should take the eye away when the player unplugs it, and only then", () => {
  const watched = newSession(),
    unplugged = newSession();

  for (const session of [watched, unplugged]) {
    assert.ok(place(session.board, { kind: "eye", turn: 0, x: 20, y: 12 }));
  }

  finish(watched, "watched");
  finish(unplugged, "unplugged");

  assert.deepEqual(kindsOn(watched), ["core", "eye"]);
  assert.deepEqual(kindsOn(unplugged), ["core"]);
});
