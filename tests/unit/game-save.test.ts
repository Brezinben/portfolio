import {
  type Game,
  RESEARCH_IDS,
  type Session,
  type Settings,
  TRIAL_IDS,
  UPGRADE_IDS,
  advance,
  aimAt,
  buildPlan,
  lift,
  newGame,
  newHand,
  newSession,
  pieceAt,
  place,
  readSave,
  turnHand,
  writeSave,
} from "../../src/game.ts";
import { array, constantFrom, assert as holds, integer, property, record } from "fast-check";
import { FULL_FACTORY } from "../helpers/plans.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

const SETTINGS: Settings = {
    arrows: "placing",
    motion: 1,
    night: true,
    rich: true,
    sound: false,
    theme: "dark",
  },
  save = (session: Session): string => {
    return writeSave({ at: 1000, session, settings: SETTINGS });
  },
  gameWith = (change: Partial<Game>): Game => {
    return Object.assign(newGame(), change);
  };

const spot = integer({ max: 34, min: 0 }),
  kind = constantFrom("belt", "modem", "computer", "filter", "crane"),
  turn = constantFrom(0, 1, 2, 3),
  pieces = array(record({ kind, turn, x: spot, y: spot }), { maxLength: 40 }),
  research = constantFrom(...RESEARCH_IDS),
  trial = constantFrom(...TRIAL_IDS),
  upgrade = constantFrom(...UPGRADE_IDS),
  tokens = integer({ max: 1e15, min: 0 }),
  island = integer({ max: 4, min: 0 }),
  visit = record({
    island,
    pieces,
    researches: array(research),
    tokens,
    trials: array(trial),
    upgrades: array(upgrade),
  });

it("should give the same game back, whatever the player did", () => {
  const roundTrip = property(visit, (played) => {
    const session = newSession(
      gameWith({
        island: played.island,
        researches: new Set(played.researches),
        tokens: played.tokens,
        trials: new Set(played.trials),
        upgrades: new Set(played.upgrades),
      }),
    );

    for (const piece of played.pieces) {
      place(session.board, piece);
    }

    const text = save(session),
      read = readSave(text);

    assert.ok(read);
    assert.equal(save(read.session), text);
    assert.deepEqual(read.session.game, session.game);
    assert.deepEqual(read.settings, SETTINGS);
  });

  holds(roundTrip);
});

it("should keep the setting of each filter", () => {
  const session = newSession(gameWith({ island: 4 }));

  buildPlan(session.board, FULL_FACTORY);

  for (const piece of session.board.pieces.values()) {
    if (piece.kind === "filter") {
      piece.keep = "answer";
    }
  }

  const read = readSave(save(session));

  assert.ok(read);

  const kept = [...read.session.board.pieces.values()].flatMap((piece) => {
    return piece.kind === "filter" ? [piece.keep] : [];
  });

  assert.ok(kept.length > 0);
  assert.deepEqual(new Set(kept), new Set(["answer"]));
});

const TEXT = save(newSession()),
  // Le même fichier, avec un seul morceau abîmé.
  damaged = (good: string, bad: string): string => {
    assert.ok(TEXT.includes(good), `${good} is in the save`);

    return TEXT.replace(good, bad);
  };

it("should drop only the piece that no longer fits on the island", () => {
  const plan = `"plan":[{"kind":"belt","turn":0,"x":99,"y":12},{"kind":"belt","turn":0,"x":12,"y":12}]`,
    read = readSave(damaged(`"plan":[]`, plan));

  assert.equal(read?.session.board.pieces.size, 2, "the core and one belt");
});

const DAMAGED = [
  ["is not JSON", "{"],
  ["is not an object", "[]"],
  ["has another version", damaged(`"version":1`, `"version":2`)],
  ["has a negative purse", damaged(`"tokens":0`, `"tokens":-1`)],
  ["has no game", damaged(`"game":`, `"gone":`)],
  ["has an unknown research", damaged(`"researches":[]`, `"researches":["alchemy"]`)],
  ["has an unknown island", damaged(`"island":0`, `"island":9`)],
  ["has half a level", damaged(`"modem":0`, `"modem":0.5`)],
  [
    "has an unknown piece",
    damaged(`"plan":[]`, `"plan":[{"kind":"castle","turn":0,"x":12,"y":12}]`),
  ],
  ["has a broken turn", damaged(`"plan":[]`, `"plan":[{"kind":"belt","turn":7,"x":12,"y":12}]`)],
  ["has unreadable settings", damaged(`"motion":1`, `"motion":"fast"`)],
  ["has no date", damaged(`"at":1000`, `"at":"yesterday"`)],
] as const;

for (const [reason, text] of DAMAGED) {
  it(`should refuse a save that ${reason}`, () => {
    assert.equal(readSave(text), undefined);
  });
}

it("should not forget the income of a factory closed as soon as it was opened", () => {
  const session = newSession();

  session.income = 40;

  const once = readSave(save(session));

  assert.ok(once);
  advance(once.session, 0.4);
  assert.equal(once.session.income, 40);

  for (let index = 0; index < 700; index += 1) {
    advance(once.session, 0.1);
  }

  assert.equal(once.session.income, 0, "an empty factory stops earning after a minute");
});

it("should keep the pieces that wait to come back, filter setting included", () => {
  const session = newSession();

  session.ghosts = [{ keep: "false", kind: "filter", turn: 2, x: 20, y: 12 }];

  assert.deepEqual(readSave(save(session))?.session.ghosts, session.ghosts);
});

it("should keep the piece that the player is moving, where it stood", () => {
  const session = newSession(),
    hand = newHand(),
    modem = place(session.board, { kind: "modem", turn: 1, x: 12, y: 16 });

  assert.ok(modem);
  assert.ok(lift(session, hand, modem));
  aimAt(hand, { x: 20, y: 20 });
  turnHand(hand);

  const read = readSave(
      writeSave({ at: 1000, carried: hand.carried, session, settings: SETTINGS }),
    ),
    kept = read && pieceAt(read.session.board, 12, 16);

  assert.equal(kept?.kind, "modem");
  assert.equal(kept.turn, 1);
});
