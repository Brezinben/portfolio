import {
  type Item,
  RESEARCHES,
  RESEARCH_IDS,
  type ResearchId,
  UPGRADES,
  UPGRADE_IDS,
  type UpgradeId,
  buy,
  buyRoute,
  clickValue,
  createBoard,
  effectsOf,
  feed,
  growIsland,
  levelPrice,
  newGame,
  pendingWeights,
  piecePrice,
  place,
  planRoute,
  purseOf,
  raiseLevel,
  researchState,
  retrain,
  sell,
  short,
  speedOf,
  takeResearch,
  takeUpgrade,
  tune,
  upgradeState,
  valueOf,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";
import { simulate } from "../helpers/simulate.ts";

type Game = ReturnType<typeof newGame>;

const TRUE_ANSWER: Item = { kind: "answer", truth: true },
  FALSE_ANSWER: Item = { kind: "answer", truth: false },
  rich = (tokens = 1e30): Game => {
    return Object.assign(newGame(), { tokens, weights: 1e6 });
  },
  learn = (game: Game, ...ids: ReadonlyArray<ResearchId>): void => {
    for (const id of ids) {
      assert.equal(takeResearch(game, id), true, id);
    }
  },
  improve = (game: Game, ...ids: ReadonlyArray<UpgradeId>): void => {
    for (const id of ids) {
      assert.equal(takeUpgrade(game, id), true, id);
    }
  };

it("should give one token for the first click, then three with ten fingers", () => {
  const game = rich();

  assert.equal(clickValue(effectsOf(game), 0), 1);
  learn(game, "fingers");
  assert.equal(clickValue(effectsOf(game), 0), 3);
  learn(game, "annotators");
  assert.equal(clickValue(effectsOf(game), 100), 7, "the click also takes 4 % of the income");
});

it("should raise the price of each new machine", () => {
  const effects = effectsOf(newGame());

  assert.deepEqual(
    [0, 1, 2].map((placed) => {
      return piecePrice(effects, "modem", placed);
    }),
    [15, 19, 23],
  );
  assert.equal(piecePrice(effects, "belt", 500), 2, "belts keep their price");
});

it("should give back the price of the last machine when it is sold", () => {
  const game = rich(100),
    board = createBoard(9);

  buy(game, board, { kind: "modem", turn: 0, x: 0, y: 0 });
  assert.equal(game.tokens, 85);

  const second = buy(game, board, { kind: "modem", turn: 0, x: 3, y: 0 });

  assert.ok(second);
  assert.equal(game.tokens, 66);
  assert.equal(sell(game, board, second), 19);
  assert.equal(game.tokens, 85);
  assert.equal(board.pieces.size, 1);
});

it("should never sell a fixed piece", () => {
  const game = newGame(),
    board = createBoard(9),
    core = place(board, { kind: "core", turn: 0, x: 3, y: 3 });

  assert.ok(core);
  assert.equal(sell(game, board, core), 0);
  assert.equal(board.pieces.size, 1);
});

it("should buy nothing on a taken cell or without the tokens", () => {
  const game = rich(20),
    board = createBoard(9);

  assert.ok(buy(game, board, { kind: "modem", turn: 0, x: 0, y: 0 }));
  assert.equal(buy(game, board, { kind: "modem", turn: 0, x: 4, y: 4 }), undefined);
  assert.equal(buy(game, board, { kind: "belt", turn: 0, x: 0, y: 0 }), undefined);
  assert.equal(game.tokens, 5);
});

it("should sell a single Great Eye", () => {
  const game = rich(),
    board = createBoard(9);

  assert.ok(buy(game, board, { kind: "eye", turn: 0, x: 0, y: 0 }));
  assert.equal(buy(game, board, { kind: "eye", turn: 0, x: 4, y: 4 }), undefined);
});

it("should pay the whole route at once", () => {
  const game = rich(10),
    board = createBoard(9),
    route = (length: number): ReturnType<typeof planRoute> => {
      return planRoute(
        board,
        { from: { x: 0, y: 0 }, to: { x: length - 1, y: 0 }, turn: 1 },
        purseOf(game),
      );
    };

  assert.equal(buyRoute(game, board, route(6)), false);
  assert.equal(game.tokens, 10);
  assert.equal(buyRoute(game, board, route(4)), true);
  assert.equal(game.tokens, 2);
});

it("should lock bridges until they are researched", () => {
  const game = rich();

  assert.equal(purseOf(game).canBridge, false);
  learn(game, "fingers", "splitter");
  assert.equal(purseOf(game).canBridge, true);
});

it("should value an answer far above a sample", () => {
  const game = newGame(),
    effects = effectsOf(game);

  // La confiance de départ vaut 1, et la valeur est multipliée par 0,5 + confiance.
  assert.equal(valueOf(game, effects, "sample"), 1.5);
  assert.equal(valueOf(game, effects, "answer"), 1050);
});

it("should make a level profit to everything built after it", () => {
  const game = newGame(),
    effects = effectsOf(game),
    before = [valueOf(game, effects, "sample"), valueOf(game, effects, "vector")];

  game.levels.computer = 10;
  assert.equal(valueOf(game, effects, "sample"), before[0]);
  // Dix niveaux : 1,03 à la puissance 10, puis un palier de 1,25.
  assert.ok(Math.abs(valueOf(game, effects, "vector") / (before[1] ?? 0) - 1.6799) < 1e-4);
});

it("should earn nothing from a false answer, and lose trust", () => {
  const game = newGame(),
    effects = effectsOf(game);

  assert.equal(feed(game, effects, FALSE_ANSWER), 0);
  assert.equal(game.tokens, 0);
  assert.equal(game.trust, 0.96);

  const gain = feed(game, effects, TRUE_ANSWER);

  assert.ok(gain > 0 && gain < 1050, "less trust, smaller gain");
  assert.equal(game.tokens, gain);
  assert.equal(game.lifetime, gain);
  assert.ok(game.trust > 0.96);
});

it("should raise a level only when it is paid", () => {
  const game = rich(200);

  assert.equal(levelPrice(game, "modem"), 60);
  assert.equal(raiseLevel(game, "modem"), true);
  assert.equal(game.levels.modem, 1);
  assert.equal(levelPrice(game, "modem"), 105);
  assert.equal(raiseLevel(game, "modem"), true);
  assert.equal(raiseLevel(game, "modem"), false);
  assert.equal(game.tokens, 35);
});

it("should say what stands between the player and a research", () => {
  const game = rich(20);

  assert.equal(researchState(game, "fingers"), "dear");
  assert.equal(researchState(game, "computer"), "hidden");
  assert.equal(takeResearch(game, "computer"), false);
  game.tokens = 1e9;
  assert.equal(researchState(game, "fingers"), "ready");
  learn(game, "fingers", "computer", "chip", "lavaLamp");
  assert.equal(researchState(game, "fingers"), "taken");
  assert.equal(researchState(game, "gpu"), "trial");
  game.trials.add("xor");
  assert.equal(researchState(game, "gpu"), "ready");
});

it("should unlock the machine of a research", () => {
  const game = rich();

  assert.equal(effectsOf(game).unlocked.has("computer"), false);
  learn(game, "fingers", "computer");
  assert.equal(effectsOf(game).unlocked.has("computer"), true);
});

it("should speed up only the machines a research names", () => {
  const game = rich();

  learn(game, "fingers", "annotators", "wholeWeb");

  const effects = effectsOf(game);

  assert.equal(speedOf(effects, "modem"), 2);
  assert.equal(speedOf(effects, "computer"), 1);
});

it("should multiply gains forever with a solved trial", () => {
  const game = newGame();

  game.trials.add("xor").add("rule110");
  assert.equal(effectsOf(game).value, 2.5);
});

it("should make errors rarer with a review, then with doubt", () => {
  const game = rich();

  assert.equal(effectsOf(game).errorEvery, 3);
  game.researches.add("review");
  assert.equal(effectsOf(game).errorEvery, 5);
  game.upgrades.add("doubt");
  assert.equal(effectsOf(game).errorEvery, 10);
});

it("should grow the island up to its last size", () => {
  const game = rich(),
    board = createBoard(35);

  tune(board, game);
  assert.equal(board.buildable(10, 17), true);
  assert.equal(board.buildable(9, 17), false);
  assert.equal(growIsland(game), true);
  tune(board, game);
  assert.equal(board.buildable(8, 17), true);

  for (const expected of [true, true, true, false]) {
    assert.equal(growIsland(game), expected);
  }

  tune(board, game);
  assert.equal(board.buildable(0, 0), true);
  assert.equal(growIsland(newGame()), false, "a new game cannot pay");
});

it("should give the rules of the game to the board", () => {
  const game = rich(),
    board = createBoard(35);

  learn(game, "fingers", "splitter", "soapyBelt", "annotators", "wholeWeb");
  tune(board, game);
  assert.equal(board.beltSpeed, 2);
  assert.equal(board.speed("modem"), 2);
  assert.equal(board.errorEvery, 3);
  assert.equal(board.dreams, false);
});

it("should trade the factory for weights that stay", () => {
  const game = rich();

  learn(game, "fingers", "computer");
  game.trials.add("not");
  game.weights = 0;
  game.levels.modem = 4;
  game.lifetime = 2e6;
  assert.equal(pendingWeights(game), 1);
  assert.equal(retrain(game), 1);
  assert.equal(game.weights, 1);
  assert.equal(game.tokens, 0);
  assert.equal(game.levels.modem, 0);
  assert.equal(game.researches.size, 0);
  assert.equal(game.trials.has("not"), true);
  assert.equal(pendingWeights(game), 0, "the same tokens never pay twice");
  assert.ok(effectsOf(game).value > 1);
  improve(game, "instinct");
  assert.equal(game.weights, 0);
  assert.equal(upgradeState(game, "blueprints"), "dear");
  assert.equal(upgradeState(game, "suitcase"), "hidden");
});

it("should keep what the upgrades promise through a retrain", () => {
  const game = rich();

  improve(game, "instinct", "blueprints", "muscle", "suitcase", "firmGround", "learned");
  learn(game, "fingers", "computer", "chip", "lavaLamp");
  game.trials.add("xor");
  learn(game, "gpu");
  game.island = 4;
  retrain(game);
  assert.equal(game.tokens, 5000);
  assert.equal(game.island, 2);
  assert.deepEqual([...game.researches], ["fingers", "computer", "chip", "lavaLamp"]);
});

it("should slow the rise of prices with a good trader", () => {
  const game = rich();

  improve(game, "instinct", "blueprints", "haggler");
  // 15 × (1 + 0,22 × 0,9), arrondi au-dessus.
  assert.equal(piecePrice(effectsOf(game), "modem", 1), 18);
});

it("should write big numbers in short", () => {
  assert.deepEqual(
    [0, 2.5, 12.7, 999, 1234, 56_789, 999_999, 2.7e7, 4.6e22].map((value) => {
      return short(value);
    }),
    ["0", "2,5", "12", "999", "1,2\u00A0k", "56,7\u00A0k", "999\u00A0k", "27\u00A0M", "46\u00A0Td"],
  );
});

it("should reach every node of both trees from its root", () => {
  for (const id of RESEARCH_IDS) {
    for (const parent of RESEARCHES[id].after) {
      assert.ok(RESEARCHES[parent].row < RESEARCHES[id].row, `${parent} is above ${id}`);
    }
  }

  for (const id of UPGRADE_IDS) {
    for (const parent of UPGRADES[id].after) {
      assert.ok(UPGRADES[parent].row < UPGRADES[id].row, `${parent} is above ${id}`);
    }
  }
});

for (const [player, pace] of Object.entries({
  calm: { clicks: 2, secondsPerPiece: 7 },
  expert: { clicks: 7, secondsPerPiece: 2 },
  usual: { clicks: 4, secondsPerPiece: 4 },
})) {
  it(`should finish the simulated game of a ${player} player in about ten hours, without a long wait`, () => {
    const { finished, hours, longestWait } = simulate(pace);

    assert.equal(finished, true);
    assert.ok(hours > 9.5 && hours < 11.5, `${hours} hours`);
    assert.ok(longestWait < 30, `${longestWait} minutes without anything new`);
  });
}
