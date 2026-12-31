// Les épreuves : un plateau, des Piles qui donnent des bits, un Juge qui compare la suite reçue à la
// suite attendue. L'ordre des bits compte, leur vitesse ne compte pas.

import { type Battery, type Judge, isFixed } from "./pieces.ts";
import { type Board, createBoard, drain, place, remove, reset, step } from "./engine.ts";
import { RESEARCH_IDS, TICK, TRIALS, TRIAL_IDS, type TrialId, type TrialSpec } from "./data.ts";
import { type Game, effectsOf, newGame } from "./economy.ts";
import type { Worksite } from "./hand.ts";
import { SOLUTIONS } from "./solutions.ts";
import { readPlan } from "./plan.ts";

const LENGTH = 16,
  SEED = 7,
  BELT_FACTOR = 2.5,
  FREE_TRIALS = 4,
  LONGEST_FRAME = 0.4;

type Bits = ReadonlyArray<boolean>;

export interface Trial {
  batteries: ReadonlyArray<Battery>;
  board: Board;
  expected: Bits;
  id: TrialId;
  judge: Judge;
  // Le temps reçu qui ne remplit pas encore un pas.
  leftover: number;
  running: boolean;
  streams: ReadonlyArray<Bits>;
}

export interface TrialOptions {
  length?: number;
  seed?: number;
  // Les bits de chaque entrée. Sans eux, la graine les tire.
  streams?: ReadonlyArray<Bits>;
}

export interface TrialResult {
  received: Bits;
  solved: boolean;
  wrongAt: number | undefined;
}

// Une suite tirée d'un nombre : la même épreuve donne toujours les mêmes bits.
const drawBits = (seed: number, length: number): Bits => {
    let state = seed * 2_654_435_761 + 12_345;

    return Array.from({ length }, () => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;

      return (state >>> 17) % 2 === 1;
    });
  },
  expect = (spec: TrialSpec, streams: ReadonlyArray<Bits>): Bits => {
    const rule = spec.rule(),
      [a = [], b = []] = streams;

    return a.map((bit, index) => {
      return rule(bit, b[index] ?? false);
    });
  },
  // Une entrée seule est au milieu. Deux entrées se partagent la hauteur.
  batteryRows = (count: number, height: number): ReadonlyArray<number> => {
    return count === 1 ? [Math.floor(height / 2)] : [2, height - 3];
  };

export const openTrial = (id: TrialId, options: TrialOptions = {}): Trial => {
  const spec = TRIALS[id],
    [width, height] = spec.size,
    { length = LENGTH, seed = SEED } = options,
    streams =
      options.streams ??
      spec.inputs.map((_, index) => {
        return drawBits(seed + index, length);
      }),
    board = createBoard(width, {
      beltSpeed: BELT_FACTOR,
      buildable: (_, y) => {
        return y < height;
      },
    }),
    batteries = batteryRows(spec.inputs.length, height).flatMap((y) => {
      const battery = place(board, { kind: "battery", turn: 1, x: 0, y });

      return battery?.kind === "battery" ? [battery] : [];
    }),
    judge = place(board, { kind: "judge", turn: 1, x: width - 1, y: Math.floor(height / 2) });

  if (judge?.kind !== "judge") {
    throw new TypeError(`No room for the judge of ${id}`);
  }

  return {
    batteries,
    board,
    expected: expect(spec, streams),
    id,
    judge,
    leftover: 0,
    running: false,
    streams,
  };
};

export const stopTrial = (trial: Trial): void => {
  trial.running = false;
  trial.leftover = 0;

  for (const piece of trial.board.pieces.values()) {
    reset(piece);
  }
};

export const startTrial = (trial: Trial): void => {
  stopTrial(trial);

  for (const [index, battery] of trial.batteries.entries()) {
    battery.bits = trial.streams[index] ?? [];
  }

  trial.running = true;
};

export const readTrial = ({ expected, judge }: Trial): TrialResult => {
  const received = judge.received.slice(0, expected.length),
    wrong = received.findIndex((bit, index) => {
      return bit !== expected[index];
    });

  return {
    received,
    solved: wrong === -1 && received.length === expected.length,
    wrongAt: wrong === -1 ? undefined : wrong,
  };
};

// L'essai s'arrête de lui-même au dernier bit, et son résultat reste affiché.
export const advanceTrial = (trial: Trial, seconds: number): void => {
  if (!trial.running) {
    return;
  }

  trial.leftover = Math.min(trial.leftover + seconds, LONGEST_FRAME);

  while (trial.leftover >= TICK) {
    trial.leftover -= TICK;
    step(trial.board);
  }

  drain(trial.board);
  trial.running = readTrial(trial).received.length < trial.expected.length;
};

// Le chantier d'une épreuve : les mêmes actions que sur l'île, avec une réserve sans fond.
export const worksiteOf = ({ board, id }: Trial): Worksite => {
  const game = newGame();

  game.tokens = Infinity;

  if (TRIALS[id].pieces.includes("bridge")) {
    game.researches = new Set(RESEARCH_IDS);
  }

  return { board, effects: effectsOf(game), game };
};

// Les quatre premières s'ouvrent d'emblée. La mémoire attend la Carte graphique, puis chacune attend
// la précédente.
export const isTrialOpen = (game: Game, id: TrialId): boolean => {
  const rank = TRIAL_IDS.indexOf(id),
    before = TRIAL_IDS[rank - 1];

  if (id === "memory") {
    return effectsOf(game).unlocked.has("gpu");
  }

  return rank < FREE_TRIALS || (before !== undefined && game.trials.has(before));
};

// Remplace le circuit du joueur par la solution.
export const showSolution = (trial: Trial): void => {
  stopTrial(trial);

  for (const piece of trial.board.pieces.values()) {
    if (!isFixed(piece.kind)) {
      remove(trial.board, piece);
    }
  }

  for (const placement of readPlan(SOLUTIONS[trial.id])) {
    if (!isFixed(placement.kind)) {
      place(trial.board, placement);
    }
  }
};
