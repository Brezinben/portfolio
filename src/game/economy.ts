// Les règles d'argent : prix, gains, recherches, réentraînement. Pures, elles aussi.

import {
  type BuildKind,
  BOARD_SIDE,
  CHAIN,
  type ChainKind,
  FIRST_ERROR_EVERY,
  ISLANDS,
  ITEMS,
  type ItemKind,
  MACHINES,
  type MachineKind,
  PRICED,
  type PieceKind,
  type PricedKind,
  RESEARCHES,
  type ResearchId,
  TRIALS,
  type TreeNode,
  type TrialId,
  UPGRADES,
  type UpgradeId,
} from "./data.ts";
import { type Board, canPlace, countOf, place, remove } from "./engine.ts";
import { type Item, type Piece, type Placement, isFixed } from "./pieces.ts";
import { type Purse, type Route, layRoute } from "./route.ts";

const HOURS_AWAY = 8,
  LEVEL_GROWTH = 1.75,
  // La confiance suit les dernières bouchées : chacune pèse 4 %.
  TRUST_PACE = 0.04,
  TOKENS_PER_WEIGHT = 2e6,
  WEIGHT_CURVE = 0.27;

export interface Game {
  clicks: number;
  ending: "unplugged" | "watched" | undefined;
  // Le rang de la taille d'île dans « ISLANDS ».
  island: number;
  levels: Record<ChainKind, number>;
  // Tous les tokens gagnés depuis la première partie. Les poids en dépendent.
  lifetime: number;
  researches: Set<ResearchId>;
  retrains: number;
  seconds: number;
  tokens: number;
  trials: Set<TrialId>;
  trust: number;
  upgrades: Set<UpgradeId>;
  // Les poids à dépenser, puis tous ceux déjà gagnés.
  weights: number;
  weightsEarned: number;
  worlds: number;
}

const noLevels = (): Record<ChainKind, number> => {
  return { agent: 0, chip: 0, computer: 0, gpu: 0, lavaLamp: 0, modem: 0, worldServer: 0 };
};

export const newGame = (): Game => {
  return {
    clicks: 0,
    ending: undefined,
    island: 0,
    levels: noLevels(),
    lifetime: 0,
    researches: new Set(),
    retrains: 0,
    seconds: 0,
    tokens: 0,
    trials: new Set(),
    trust: 1,
    upgrades: new Set(),
    weights: 0,
    weightsEarned: 0,
    worlds: 0,
  };
};

// Ce que les recherches, les améliorations, les épreuves et les poids changent aux règles.
export interface Effects {
  autoClicks: number;
  beltSpeed: number;
  buysLevels: boolean;
  click: number;
  clickShare: number;
  dreams: boolean;
  errorEvery: number;
  growth: number;
  hoursAway: number;
  keptIslands: number;
  keptRows: number;
  rebuilds: boolean;
  speeds: ReadonlyArray<{ factor: number; kinds: ReadonlyArray<MachineKind> }>;
  start: number;
  trust: number;
  unlocked: ReadonlySet<PricedKind>;
  value: number;
}

type Node = TreeNode<string>;
type NumberKey = {
  [Key in keyof Node]-?: NonNullable<Node[Key]> extends number ? Key : never;
}[keyof Node];

const collect = (nodes: ReadonlyArray<Node>, key: NumberKey): Array<number> => {
    return nodes.flatMap((node) => {
      return node[key] ?? [];
    });
  },
  product = (values: ReadonlyArray<number>): number => {
    return values.reduce((total, value) => {
      return total * value;
    }, 1);
  },
  sum = (values: ReadonlyArray<number>): number => {
    return values.reduce((total, value) => {
      return total + value;
    }, 0);
  };

// La racine freine la boucle « poids, tokens, poids ». Sans elle, la fin arrive en cinq heures.
export const weightBonus = (earned: number): number => {
  return Math.sqrt(1 + earned);
};

export const effectsOf = (game: Game): Effects => {
  const nodes: ReadonlyArray<Node> = [
      ...[...game.researches].map((id) => {
        return RESEARCHES[id];
      }),
      ...[...game.upgrades].map((id) => {
        return UPGRADES[id];
      }),
    ],
    gains = [...game.trials].map((id) => {
      return TRIALS[id].gain;
    }),
    has = (key: "buysLevels" | "dreams" | "rebuilds"): boolean => {
      return nodes.some((node) => {
        return node[key];
      });
    };

  return {
    autoClicks: sum(collect(nodes, "autoClicks")),
    beltSpeed: product(collect(nodes, "belt")),
    buysLevels: has("buysLevels"),
    click: product(collect(nodes, "click")),
    clickShare: sum(collect(nodes, "clickShare")),
    dreams: has("dreams"),
    errorEvery:
      Math.max(FIRST_ERROR_EVERY, ...collect(nodes, "errorEvery")) *
      product(collect(nodes, "steadiness")),
    growth: product(collect(nodes, "growth")),
    hoursAway: Math.max(HOURS_AWAY, ...collect(nodes, "hoursAway")),
    keptIslands: Math.max(0, ...collect(nodes, "keptIslands")),
    keptRows: Math.max(0, ...collect(nodes, "keptRows")),
    rebuilds: has("rebuilds"),
    speeds: nodes.flatMap((node) => {
      return node.speed ?? [];
    }),
    start: sum(collect(nodes, "start")),
    trust: product(collect(nodes, "trust")),
    unlocked: new Set<PricedKind>([
      "belt",
      "modem",
      ...nodes.flatMap((node) => {
        return node.unlocks ?? [];
      }),
    ]),
    value: weightBonus(game.weightsEarned) * product(collect(nodes, "value")) * product(gains),
  };
};

export const speedOf = (effects: Effects, kind: MachineKind): number => {
  return product(
    effects.speeds
      .filter((speed) => {
        return speed.kinds.includes(kind);
      })
      .map((speed) => {
        return speed.factor;
      }),
  );
};

// Chaque niveau ajoute 3 %, et chaque dizaine de niveaux 25 % de plus.
export const qualityAt = (level: number): number => {
  return 1.03 ** level * 1.25 ** Math.floor(level / 10);
};

// La qualité d'un maillon profite à tout ce que la chaîne fabrique après lui.
export const valueOf = (game: Game, effects: Effects, kind: ItemKind): number => {
  const link = CHAIN.findIndex((machine) => {
      return MACHINES[machine].output?.kind === kind;
    }),
    quality = product(
      CHAIN.slice(0, link + 1).map((machine) => {
        return qualityAt(game.levels[machine]);
      }),
    );

  return ITEMS[kind].value * effects.value * (0.5 + game.trust) ** effects.trust * quality;
};

export const clickValue = (effects: Effects, income: number): number => {
  return effects.click * effects.value + effects.clickShare * income;
};

export const earn = (game: Game, tokens: number): void => {
  game.tokens += tokens;
  game.lifetime += tokens;
};

// Le Modèle mange un objet. Rend les tokens gagnés.
export const feed = (game: Game, effects: Effects, { kind, truth }: Item): number => {
  const gain = truth ? valueOf(game, effects, kind) : 0;

  game.trust += ((truth ? 1 : 0) - game.trust) * TRUST_PACE;
  earn(game, gain);

  return gain;
};

const pay = (game: Game, price: number): boolean => {
  if (game.tokens < price) {
    return false;
  }

  game.tokens -= price;

  return true;
};

// « placed » compte les pièces de cette sorte déjà posées.
export const piecePrice = (effects: Effects, kind: PricedKind, placed: number): number => {
  const { growth, price } = PRICED[kind];

  return Math.ceil(price * (1 + (growth - 1) * effects.growth) ** placed);
};

export const isPriced = (kind: PieceKind): kind is PricedKind => {
  return Object.hasOwn(PRICED, kind);
};

export const buy = (
  game: Game,
  board: Board,
  placement: Placement & { kind: BuildKind },
): Piece | undefined => {
  const { kind } = placement,
    placed = countOf(board, kind);

  if (
    (kind === "eye" && placed > 0) ||
    !canPlace(board, placement) ||
    !pay(game, isPriced(kind) ? piecePrice(effectsOf(game), kind, placed) : 0)
  ) {
    return undefined;
  }

  return place(board, placement);
};

// Rend le prix payé pour la dernière pièce de cette sorte. Essayer ne coûte donc rien.
export const sell = (game: Game, board: Board, piece: Piece): number => {
  const { kind } = piece;

  if (isFixed(kind)) {
    return 0;
  }

  remove(board, piece);

  if (!isPriced(kind)) {
    return 0;
  }

  const price = piecePrice(effectsOf(game), kind, countOf(board, kind));

  game.tokens += price;

  return price;
};

export const purseOf = (game: Game): Purse => {
  const effects = effectsOf(game);

  return {
    canBridge: effects.unlocked.has("bridge"),
    price: (kind, placed) => {
      return piecePrice(effects, kind, placed);
    },
    tokens: game.tokens,
  };
};

export const buyRoute = (game: Game, board: Board, route: Route): boolean => {
  return !route.refusal && pay(game, route.cost) && layRoute(board, route);
};

export const levelPrice = (game: Game, kind: ChainKind): number => {
  return Math.ceil(MACHINES[kind].levelPrice * LEVEL_GROWTH ** game.levels[kind]);
};

export const raiseLevel = (game: Game, kind: ChainKind): boolean => {
  if (!pay(game, levelPrice(game, kind))) {
    return false;
  }

  game.levels[kind] += 1;

  return true;
};

// « trial » attend une épreuve, « dear » attend des tokens ou des poids.
export type NodeState = "dear" | "hidden" | "ready" | "taken" | "trial";

export const researchState = (game: Game, id: ResearchId): NodeState => {
  const { after, price, trial } = RESEARCHES[id];

  if (game.researches.has(id)) {
    return "taken";
  }

  if (
    !after.every((parent) => {
      return game.researches.has(parent);
    })
  ) {
    return "hidden";
  }

  if (trial && !game.trials.has(trial)) {
    return "trial";
  }

  return game.tokens >= price ? "ready" : "dear";
};

export const upgradeState = (game: Game, id: UpgradeId): Exclude<NodeState, "trial"> => {
  const { after, price } = UPGRADES[id];

  if (game.upgrades.has(id)) {
    return "taken";
  }

  if (
    !after.every((parent) => {
      return game.upgrades.has(parent);
    })
  ) {
    return "hidden";
  }

  return game.weights >= price ? "ready" : "dear";
};

export const takeResearch = (game: Game, id: ResearchId): boolean => {
  if (researchState(game, id) !== "ready") {
    return false;
  }

  game.tokens -= RESEARCHES[id].price;
  game.researches.add(id);

  return true;
};

export const takeUpgrade = (game: Game, id: UpgradeId): boolean => {
  if (upgradeState(game, id) !== "ready") {
    return false;
  }

  game.weights -= UPGRADES[id].price;
  game.upgrades.add(id);

  return true;
};

export const growIsland = (game: Game): boolean => {
  const next = ISLANDS[game.island + 1];

  if (!next || !pay(game, next.price)) {
    return false;
  }

  game.island += 1;

  return true;
};

// Donne au plateau de l'île les règles du moment.
export const tune = (board: Board, game: Game): void => {
  const effects = effectsOf(game),
    margin = (BOARD_SIDE - (ISLANDS[game.island]?.side ?? 0)) / 2;

  board.beltSpeed = effects.beltSpeed;
  board.dreams = effects.dreams;
  board.errorEvery = effects.errorEvery;
  board.speed = (kind) => {
    return speedOf(effects, kind);
  };
  board.buildable = (x, y) => {
    return Math.min(x, y) >= margin && Math.max(x, y) < BOARD_SIDE - margin;
  };
};

export const pendingWeights = (game: Game): number => {
  const earned = Math.floor((game.lifetime / TOKENS_PER_WEIGHT) ** WEIGHT_CURVE);

  return Math.max(0, earned - game.weightsEarned);
};

// Ce qu'il reste à gagner avant un poids de plus.
export const tokensToNextWeight = (game: Game): number => {
  const next = game.weightsEarned + pendingWeights(game) + 1;

  return TOKENS_PER_WEIGHT * next ** (1 / WEIGHT_CURVE) - game.lifetime;
};

// Les recherches qui survivent à un réentraînement.
export const keptResearches = (game: Game): Array<ResearchId> => {
  const { keptRows } = effectsOf(game);

  return [...game.researches].filter((id) => {
    return keptRows > 0 && RESEARCHES[id].row <= keptRows;
  });
};

// Rend les poids gagnés. Le plateau se vide à part.
export const retrain = (game: Game): number => {
  const gain = pendingWeights(game),
    kept = keptResearches(game),
    { keptIslands, start } = effectsOf(game);

  Object.assign(game, {
    island: Math.min(ISLANDS.length - 1, keptIslands),
    levels: noLevels(),
    researches: new Set(kept),
    retrains: game.retrains + 1,
    tokens: start,
    trust: 1,
    weights: game.weights + gain,
    weightsEarned: game.weightsEarned + gain,
    worlds: 0,
  } satisfies Partial<Game>);

  return gain;
};

const UNITS = ["k", "M", "Md", "B", "Bd", "T", "Td", "Q", "Qd"];

// Un nombre lisible d'un coup d'œil, tronqué. L'espace insécable garde l'unité sur la ligne.
export const short = (value: number): string => {
  if (value < 1000) {
    return value < 10 && value % 1 > 0
      ? value.toFixed(1).replace(".", ",")
      : String(Math.floor(value));
  }

  const rank = Math.min(UNITS.length, Math.floor(Math.log10(value) / 3)),
    scaled = value / 1000 ** rank,
    text = scaled >= 100 ? Math.floor(scaled) : Math.floor(scaled * 10) / 10;

  return `${String(text).replace(".", ",")}\u00A0${UNITS[rank - 1] ?? ""}`;
};
