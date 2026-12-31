// Joue une partie entière avec les règles d'argent, seconde par seconde. Le plateau n'est pas
// simulé : chaque étape emploie le débit d'une usine de référence.

import {
  type ChainKind,
  type Effects,
  type Game,
  ISLANDS,
  type ItemKind,
  MACHINES,
  RESEARCHES,
  RESEARCH_IDS,
  UPGRADES,
  UPGRADE_IDS,
  WORLDS_TO_FINISH,
  clickValue,
  earn,
  effectsOf,
  growIsland,
  levelPrice,
  newGame,
  pendingWeights,
  piecePrice,
  qualityAt,
  raiseLevel,
  researchState,
  retrain,
  speedOf,
  takeResearch,
  takeUpgrade,
  valueOf,
} from "../../src/game.ts";

export interface Pace {
  clicks: number;
  secondsPerPiece: number;
}

interface Factory {
  cells: number;
  item: ItemKind;
  machines: ReadonlyArray<[ChainKind, number]>;
  // Objets par seconde, mesurés dans le moteur.
  output: number;
  pieces: number;
}

const HOUR = 3600,
  LIMIT = 20 * HOUR,
  TRIAL_SECONDS = 480,
  WRONG_ITEMS: ReadonlySet<ItemKind> = new Set(["answer", "action", "world"]),
  FACTORIES: ReadonlyArray<Factory> = [
    { cells: 7, item: "sample", machines: [["modem", 1]], output: 0.5, pieces: 4 },
    {
      cells: 18,
      item: "chunk",
      machines: [
        ["modem", 2],
        ["computer", 1],
      ],
      output: 1.8,
      pieces: 9,
    },
    {
      cells: 22,
      item: "vector",
      machines: [
        ["modem", 2],
        ["computer", 1],
        ["chip", 1],
      ],
      output: 0.9,
      pieces: 10,
    },
    {
      cells: 85,
      item: "thought",
      machines: [
        ["modem", 4],
        ["computer", 2],
        ["chip", 2],
        ["lavaLamp", 2],
      ],
      output: 0.61,
      pieces: 48,
    },
    {
      cells: 100,
      item: "answer",
      machines: [
        ["modem", 5],
        ["computer", 3],
        ["chip", 2],
        ["lavaLamp", 2],
        ["gpu", 1],
      ],
      output: 0.5,
      pieces: 56,
    },
    {
      cells: 150,
      item: "action",
      machines: [
        ["modem", 6],
        ["computer", 3],
        ["chip", 3],
        ["lavaLamp", 2],
        ["gpu", 1],
        ["agent", 1],
      ],
      output: 0.25,
      pieces: 103,
    },
    {
      cells: 190,
      item: "world",
      machines: [
        ["modem", 6],
        ["computer", 3],
        ["chip", 3],
        ["lavaLamp", 2],
        ["gpu", 1],
        ["agent", 1],
        ["worldServer", 1],
      ],
      output: 0.125,
      pieces: 126,
    },
  ],
  byPrice = <Id extends string>(
    ids: ReadonlyArray<Id>,
    nodes: Record<Id, { price: number }>,
  ): Array<Id> => {
    return ids.toSorted((one, other) => {
      return nodes[one].price - nodes[other].price;
    });
  },
  RESEARCH_ORDER = byPrice(RESEARCH_IDS, RESEARCHES),
  UPGRADE_ORDER = byPrice(UPGRADE_IDS, UPGRADES);

// Un joueur qui bâtit la meilleure usine possible, puis attend.
class Player {
  busy = 0;
  copies = 0;
  effects: Effects;
  eye = false;
  readonly game: Game = newGame();
  idleSince = 0;
  readonly known = new Set<number>();
  readonly pace: Pace;
  rank = -1;
  time = 0;

  constructor(pace: Pace) {
    this.pace = pace;
    this.effects = effectsOf(this.game);
  }

  // La part des objets vrais, une fois les erreurs triées.
  truth(factory: Factory): number {
    return WRONG_ITEMS.has(factory.item) ? 1 - 1 / this.effects.errorEvery : 1;
  }

  itemsPerSecond(factory: Factory): number {
    const slowest = Math.min(
      this.effects.beltSpeed * 2.5,
      ...factory.machines.map(([kind]) => {
        return speedOf(this.effects, kind);
      }),
    );

    return this.copies * factory.output * slowest * this.truth(factory);
  }

  room(factory: Factory): number {
    const side = ISLANDS[this.game.island]?.side ?? 0;

    return Math.floor(((side * side - 9) * 0.5) / factory.cells);
  }

  priceOf(factory: Factory, copies: number): number {
    let price = factory.pieces * 2;

    for (const [kind, count] of factory.machines) {
      for (let index = 0; index < count; index += 1) {
        price += piecePrice(this.effects, kind, copies * count + index);
      }
    }

    return price;
  }

  build(income: number): boolean {
    const { game, rank } = this,
      current = FACTORIES[rank];

    for (let next = FACTORIES.length - 1; next > rank; next -= 1) {
      const factory = FACTORIES[next],
        last = factory?.machines.at(-1)?.[0];

      if (factory && last && this.effects.unlocked.has(last) && this.room(factory) >= 1) {
        // Les machines déjà posées se revendent au prix d'achat.
        const price = this.priceOf(factory, 0) * (rank >= 0 ? 0.6 : 1),
          value = valueOf(game, this.effects, factory.item),
          after = factory.output * value * this.truth(factory),
          before = current
            ? this.copies *
              current.output *
              valueOf(game, this.effects, current.item) *
              this.truth(current)
            : 0;

        if (game.tokens >= price && after >= before) {
          game.tokens -= price;
          this.settle(factory, next);

          return true;
        }
      }
    }

    return current !== undefined && this.copy(current, income);
  }

  settle(factory: Factory, rank: number): void {
    const again = this.known.has(rank);

    this.rank = rank;
    this.copies = 1;
    this.busy =
      this.effects.rebuilds && again
        ? 5
        : factory.pieces * this.pace.secondsPerPiece * (again ? 0.5 : 1);

    if (!again) {
      this.idleSince = this.time;
    }

    this.known.add(rank);
  }

  copy(factory: Factory, income: number): boolean {
    const price = this.priceOf(factory, this.copies);

    if (
      this.copies >= this.room(factory) ||
      this.game.tokens < price ||
      price / (income / this.copies) >= 1200
    ) {
      return false;
    }

    this.game.tokens -= price;
    this.copies += 1;
    this.busy = this.effects.rebuilds ? 3 : factory.pieces * this.pace.secondsPerPiece * 0.4;

    return true;
  }

  readonly learnt = new Set<string>();

  study(): boolean {
    const { game } = this,
      next = RESEARCH_ORDER.find((id) => {
        const state = researchState(game, id);

        return state === "ready" || (state === "trial" && game.tokens >= RESEARCHES[id].price);
      });

    if (!next) {
      return false;
    }

    const { trial } = RESEARCHES[next];

    if (trial && !game.trials.has(trial)) {
      game.trials.add(trial);
      this.busy = TRIAL_SECONDS;
      this.idleSince = this.time;

      return true;
    }

    takeResearch(game, next);

    if (game.retrains === 0 || !this.learnt.has(next)) {
      this.idleSince = this.time;
    }

    this.learnt.add(next);

    return true;
  }

  stretch(): boolean {
    if (!growIsland(this.game)) {
      return false;
    }

    this.idleSince = this.time;

    return true;
  }

  // Les niveaux qui se remboursent en moins de cinq minutes.
  level(income: number): boolean {
    let raised = false;

    for (const [kind] of FACTORIES[this.rank]?.machines ?? []) {
      const level = this.game.levels[kind],
        gain = income * (qualityAt(level + 1) / qualityAt(level) - 1);

      if (levelPrice(this.game, kind) / gain < 300 && raiseLevel(this.game, kind)) {
        raised = true;
      }
    }

    return raised;
  }

  restart(): void {
    const weights = pendingWeights(this.game);

    if (weights < Math.max(3, this.game.weightsEarned * 0.5) || this.time - this.idleSince <= 600) {
      return;
    }

    retrain(this.game);

    // Prendre une amélioration en découvre d'autres : on relit la liste jusqu'au bout.
    while (
      UPGRADE_ORDER.some((id) => {
        return takeUpgrade(this.game, id);
      })
    ) {
      this.busy = 0;
    }

    this.rank = -1;
    this.copies = 0;
    this.busy = 60;
    this.eye = false;
    this.idleSince = this.time;
  }

  // Rend vrai quand le Grand Œil a mangé ses mondes.
  second(): boolean {
    const { game } = this,
      factory = FACTORIES[this.rank];

    this.time += 1;
    this.effects = effectsOf(game);

    const items = factory ? this.itemsPerSecond(factory) : 0,
      income = factory ? items * valueOf(game, this.effects, factory.item) : 0,
      clicks = this.time < 900 || this.rank < 2 ? this.pace.clicks : 0.3;

    earn(game, income + (clicks + this.effects.autoClicks) * clickValue(this.effects, income));

    if (
      !this.eye &&
      factory?.item === "world" &&
      this.effects.unlocked.has("eye") &&
      game.tokens >= MACHINES.eye.price
    ) {
      game.tokens -= MACHINES.eye.price;
      this.eye = true;
    }

    if (this.eye) {
      game.worlds += items;
    }

    if (this.busy > 0) {
      this.busy -= 1;
    } else if (!(this.build(income) || this.study() || this.stretch() || this.level(income))) {
      this.restart();
    }

    return game.worlds >= WORLDS_TO_FINISH;
  }
}

export interface Report {
  finished: boolean;
  hours: number;
  // La plus longue attente sans usine, recherche, épreuve, île ni réentraînement, en minutes.
  longestWait: number;
  retrains: number;
}

export const simulate = (pace: Pace): Report => {
  const player = new Player(pace);
  let finished = false,
    longest = 0;

  while (!finished && player.time < LIMIT) {
    const since = player.idleSince;

    finished = player.second();
    longest = Math.max(longest, player.idleSince - since);
  }

  return {
    finished,
    hours: player.time / HOUR,
    longestWait: longest / 60,
    retrains: player.game.retrains,
  };
};
