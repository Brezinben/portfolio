import { assert as check, integer, property } from "fast-check";
import {
  TRIAL_IDS,
  type TrialId,
  advanceTrial,
  aimAt,
  confirm,
  isTrialOpen,
  newGame,
  newHand,
  newSession,
  openTrial,
  passTrial,
  pick,
  pieceAt,
  place,
  readTrial,
  showSolution,
  startTrial,
  step,
  stopTrial,
  worksiteOf,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

type Trial = ReturnType<typeof openTrial>;

const STEP_LIMIT = 8000,
  bits = (text: string): Array<boolean> => {
    return Array.from(text, (sign) => {
      return sign === "V";
    });
  },
  // Joue jusqu'au dernier bit. « beforeStep » dérègle la vitesse du circuit.
  play = (trial: Trial, beforeStep?: (index: number) => void): ReturnType<typeof readTrial> => {
    startTrial(trial);

    for (let index = 0; index < STEP_LIMIT; index += 1) {
      if (readTrial(trial).received.length >= trial.expected.length) {
        break;
      }

      beforeStep?.(index);
      step(trial.board);
    }

    return readTrial(trial);
  },
  solved = (id: TrialId, options?: Parameters<typeof openTrial>[1]): Trial => {
    const trial = openTrial(id, options);

    showSolution(trial);

    return trial;
  };

// Les tables de vérité, écrites à la main. « V » est vrai, « F » est faux.
const TABLES: ReadonlyArray<[TrialId, string, string, string]> = [
  ["not", "VFVV", "", "FVFF"],
  ["and", "VVFF", "VFVF", "VFFF"],
  ["or", "VVFF", "VFVF", "VVVF"],
  ["xor", "VVFF", "VFVF", "FVVF"],
  // Vrai quand A change, et A vaut faux avant le premier bit.
  ["memory", "VVFVFF", "", "VFVVVF"],
  ["parity", "VVFVFF", "", "VFFVVV"],
  // Règle 110, voisins lus de gauche à droite : 111 → 0, 110 → 1, 101 → 1, 011 → 1, 001 → 1.
  ["rule110", "FVVFVVVF", "", "FVVVVVFV"],
];

for (const [id, a, b, answer] of TABLES) {
  it(`should expect the right answer to the ${id} trial`, () => {
    const trial = openTrial(id, { streams: b ? [bits(a), bits(b)] : [bits(a)] });

    assert.deepEqual(trial.expected, bits(answer));
  });
}

for (const id of TRIAL_IDS) {
  it(`should solve the ${id} trial over forty bits`, () => {
    assert.equal(play(solved(id, { length: 40, seed: 91 })).solved, true);
  });
}

it("should keep the pieces of the trial on its board", () => {
  const trial = openTrial("rule110");

  assert.equal(trial.board.side, 17);
  assert.equal(
    place(trial.board, { kind: "belt", turn: 0, x: 5, y: 11 }),
    undefined,
    "row 11 is out",
  );
  assert.ok(place(trial.board, { kind: "belt", turn: 0, x: 5, y: 10 }));
});

it("should point at the first wrong bit", () => {
  const trial = openTrial("not", { streams: [[true, false, true]] });

  // Un simple tapis rend le bit tel quel : tout est faux dès le premier.
  for (let x = 1; x < 12; x += 1) {
    place(trial.board, { kind: "belt", turn: 1, x, y: 4 });
  }

  const result = play(trial);

  assert.equal(result.solved, false);
  assert.equal(result.wrongAt, 0);
});

it("should empty the circuit when the run stops", () => {
  const trial = solved("xor");

  play(trial);
  stopTrial(trial);
  assert.deepEqual(readTrial(trial), { received: [], solved: false, wrongAt: undefined });
});

// Un réseau de Kahn : la suite reçue dépend de l'ordre des bits, jamais de leur vitesse.
it("should receive the same bits however slow a source is", () => {
  const unhurried = property(
    integer({ max: 1_000_000, min: 0 }),
    integer({ max: 40, min: 1 }),
    integer({ max: 8, min: 1 }),
    (seed, pause, speed) => {
      const trial = solved("xor", { length: 12, seed }),
        [slow] = trial.batteries,
        supply = trial.streams[0] ?? [];

      assert.ok(slow);
      trial.board.beltSpeed = speed / 2;

      const { received } = play(trial, (index) => {
        slow.bits = supply.slice(0, Math.floor(index / pause));
      });

      assert.deepEqual(received, trial.expected);
    },
  );

  check(unhurried, { numRuns: 60 });
});

it("should run on its own clock, then stop by itself after the last bit", () => {
  const trial = solved("not");

  advanceTrial(trial, 1);
  assert.equal(readTrial(trial).received.length, 0, "nothing runs before the start");

  startTrial(trial);
  assert.equal(trial.running, true);

  for (let index = 0; trial.running && index < 4000; index += 1) {
    advanceTrial(trial, 0.1);
  }

  assert.equal(trial.running, false);
  assert.equal(readTrial(trial).solved, true, "the result stays on show");
});

it("should build for free with the parts of the trial, and take them back", () => {
  const trial = openTrial("and"),
    site = worksiteOf(trial),
    hand = newHand();

  pick(site, hand, "transistor");
  aimAt(hand, { x: 5.5, y: 4.5 });
  assert.equal(confirm(site, hand).type, "placed");
  assert.equal(pieceAt(trial.board, 5, 4)?.kind, "transistor");

  pick(site, hand, "belt");
  aimAt(hand, { x: 6.5, y: 4.5 });
  assert.equal(confirm(site, hand).type, "placed");

  pick(site, hand, "erase");
  aimAt(hand, { x: 5.5, y: 4.5 });
  assert.equal(confirm(site, hand).type, "sold");
  assert.equal(pieceAt(trial.board, 5, 4), undefined);
  assert.equal(pieceAt(trial.board, 6, 4)?.kind, "belt");
});

it("should never take a battery nor the judge away", () => {
  const trial = openTrial("not"),
    hand = newHand();

  pick(worksiteOf(trial), hand, "erase");
  aimAt(hand, { x: trial.judge.x + 0.5, y: trial.judge.y + 0.5 });

  assert.equal(confirm(worksiteOf(trial), hand).type, "nothing");
});

it("should open the first four trials at once, then one after the other", () => {
  const game = newGame(),
    open = () => {
      return TRIAL_IDS.filter((id) => {
        return isTrialOpen(game, id);
      });
    };

  assert.deepEqual(open(), ["not", "and", "or", "xor"]);
  game.researches.add("gpu");
  assert.deepEqual(open(), ["not", "and", "or", "xor", "memory"]);
  game.trials.add("memory");
  assert.deepEqual(open(), ["not", "and", "or", "xor", "memory", "parity"]);
  game.trials.add("parity");
  assert.equal(isTrialOpen(game, "rule110"), true);
});

it("should raise the gains once for each trial passed", () => {
  const session = newSession();

  assert.equal(passTrial(session, "not"), true);
  assert.equal(session.effects.value, 1.1);
  assert.equal(passTrial(session, "not"), false);
  assert.equal(session.effects.value, 1.1);
});
