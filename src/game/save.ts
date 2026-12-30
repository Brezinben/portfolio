// La partie gardée dans le navigateur, écrite en texte et relue avec méfiance.
//
// Les objets en route ne se gardent pas : l'usine se remplit de nouveau en quelques secondes.

import {
  type ChainKind,
  ISLANDS,
  ITEMS,
  PRICED,
  type PricedKind,
  RESEARCHES,
  TRIALS,
  UPGRADES,
} from "./data.ts";
import type { FilterKeep, Piece, Turn } from "./pieces.ts";
import { type Session, newSession } from "./session.ts";
import type { Game } from "./economy.ts";
import { place } from "./engine.ts";

const VERSION = 1;

export interface Settings {
  arrows: "always" | "placing";
  // De 0, aucune animation, à 1, toutes.
  motion: number;
  night: boolean;
  rich: boolean;
  sound: boolean;
  theme: string;
}

// Une pièce de l'usine, réduite à ce qui permet de la poser de nouveau.
export interface Blueprint {
  keep: FilterKeep | undefined;
  kind: PricedKind;
  turn: Turn;
  x: number;
  y: number;
}

export interface Saved {
  // En millisecondes, comme « Date.now ».
  at: number;
  session: Session;
  settings: Settings;
}

// JSON n'a pas d'ensemble : les trois ensembles de la partie s'écrivent en listes.
type Listed<Value> = Value extends Set<infer Entry> ? Array<Entry> : Value;
type SavedGame = { [Key in keyof Game]: Listed<Game[Key]> };

interface SaveFile {
  at: number;
  game: SavedGame;
  income: number;
  plan: Array<Blueprint>;
  settings: Settings;
  version: typeof VERSION;
}

type Guard<Value> = (value: unknown) => value is Value;

const isAmount = (value: unknown): value is number => {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  },
  isCount = (value: unknown): value is number => {
    return isAmount(value) && Number.isInteger(value);
  },
  isShare = (value: unknown): value is number => {
    return isAmount(value) && value <= 1;
  },
  isFlag = (value: unknown): value is boolean => {
    return typeof value === "boolean";
  },
  isText = (value: unknown): value is string => {
    return typeof value === "string";
  },
  isIsland = (value: unknown): value is number => {
    return isCount(value) && value < ISLANDS.length;
  },
  isTurn = (value: unknown): value is Turn => {
    return value === 0 || value === 1 || value === 2 || value === 3;
  },
  keyOf = <Table extends object>(table: Table): Guard<keyof Table> => {
    return (value): value is keyof Table => {
      return isText(value) && Object.hasOwn(table, value);
    };
  },
  oneOf = <Value>(...values: ReadonlyArray<Value>): Guard<Value> => {
    return (value): value is Value => {
      return values.some((known) => {
        return known === value;
      });
    };
  },
  listOf = <Value>(guard: Guard<Value>): Guard<Array<Value>> => {
    return (value): value is Array<Value> => {
      return (
        Array.isArray(value) &&
        value.every((entry) => {
          return guard(entry);
        })
      );
    };
  },
  shapeOf = <Shape extends object>(guards: {
    [Key in keyof Shape]: Guard<Shape[Key]>;
  }): Guard<Shape> => {
    return (value): value is Shape => {
      if (typeof value !== "object" || value === null) {
        return false;
      }

      const fields = new Map<string, unknown>(Object.entries(value));

      for (const key in guards) {
        if (Object.hasOwn(guards, key) && !guards[key](fields.get(key))) {
          return false;
        }
      }

      return true;
    };
  };

const isItemKind = keyOf(ITEMS),
  isKeep = (value: unknown): value is FilterKeep | undefined => {
    return value === undefined || value === "true" || value === "false" || isItemKind(value);
  },
  isLevels = shapeOf<Record<ChainKind, number>>({
    agent: isCount,
    chip: isCount,
    computer: isCount,
    gpu: isCount,
    lavaLamp: isCount,
    modem: isCount,
    worldServer: isCount,
  }),
  isResearch = keyOf(RESEARCHES),
  isTrial = keyOf(TRIALS),
  isUpgrade = keyOf(UPGRADES),
  isBlueprint = shapeOf<Blueprint>({
    keep: isKeep,
    kind: keyOf(PRICED),
    turn: isTurn,
    x: isCount,
    y: isCount,
  }),
  isSaveFile = shapeOf<SaveFile>({
    at: isAmount,
    game: shapeOf<SavedGame>({
      clicks: isCount,
      ending: oneOf<Game["ending"]>(undefined, "unplugged", "watched"),
      island: isIsland,
      levels: isLevels,
      lifetime: isAmount,
      researches: listOf(isResearch),
      retrains: isCount,
      seconds: isAmount,
      tokens: isAmount,
      trials: listOf(isTrial),
      trust: isShare,
      upgrades: listOf(isUpgrade),
      weights: isAmount,
      weightsEarned: isAmount,
      worlds: isAmount,
    }),
    income: isAmount,
    plan: listOf(isBlueprint),
    settings: shapeOf<Settings>({
      arrows: oneOf("always", "placing"),
      motion: isShare,
      night: isFlag,
      rich: isFlag,
      sound: isFlag,
      theme: isText,
    }),
    version: oneOf(VERSION),
  }),
  isPriced = (kind: string): kind is PricedKind => {
    return Object.hasOwn(PRICED, kind);
  };

const blueprintOf = (piece: Piece): Array<Blueprint> => {
  const { kind, turn, x, y } = piece,
    keep = piece.kind === "filter" ? piece.keep : undefined;

  return isPriced(kind) ? [{ keep, kind, turn, x, y }] : [];
};

const placeBlueprint = (
  session: Session,
  { keep, kind, turn, x, y }: Blueprint,
): Piece | undefined => {
  const piece = place(session.board, { kind, turn, x, y });

  if (piece?.kind === "filter" && keep) {
    piece.keep = keep;
  }

  return piece;
};

export const writeSave = ({ at, session, settings }: Saved): string => {
  const { board, game, income } = session,
    file: SaveFile = {
      at,
      game: {
        ...game,
        researches: [...game.researches],
        trials: [...game.trials],
        upgrades: [...game.upgrades],
      },
      income,
      plan: [...board.pieces.values()].flatMap((piece) => {
        return blueprintOf(piece);
      }),
      settings,
      version: VERSION,
    };

  return JSON.stringify(file);
};

const parse = (text: string): SaveFile | undefined => {
  try {
    const file: unknown = JSON.parse(text);

    return isSaveFile(file) ? file : undefined;
  } catch {
    return undefined;
  }
};

// Rend rien quand le texte est illisible, abîmé ou d'une autre version.
export const readSave = (text: string): Saved | undefined => {
  const file = parse(text);

  if (!file) {
    return undefined;
  }

  const { at, game, income, plan, settings } = file,
    session = newSession({
      ...game,
      ending: game.ending,
      researches: new Set(game.researches),
      trials: new Set(game.trials),
      upgrades: new Set(game.upgrades),
    });

  session.income = income;

  // Une pièce qui ne tient plus sur l'île se perd seule : le reste de la partie s'ouvre.
  for (const blueprint of plan) {
    placeBlueprint(session, blueprint);
  }

  return { at, session, settings };
};
