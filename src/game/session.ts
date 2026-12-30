// La partie en cours : l'argent, l'île, et le temps qui les fait avancer ensemble.

import {
  BOARD_SIDE,
  CHAIN,
  PIECES,
  PRICED,
  type ResearchId,
  TICK,
  type TrialId,
  type UpgradeId,
  WORLDS_TO_FINISH,
} from "./data.ts";
import { type Blueprint, blueprintOf } from "./blueprint.ts";
import { type Board, canPlace, createBoard, drain, place, remove, step } from "./engine.ts";
import {
  type Effects,
  type Game,
  buy,
  clickValue,
  earn,
  effectsOf,
  feed,
  levelPrice,
  newGame,
  pendingWeights,
  raiseLevel,
  retrain,
  takeResearch,
  takeUpgrade,
  tune,
} from "./economy.ts";
import type { Item } from "./pieces.ts";

// Un onglet endormi rend une longue absence d'un coup : la partie n'en rejoue que ce bout.
const LONGEST_FRAME = 0.4,
  INCOME_SECONDS = 12,
  // Au départ, une fenêtre trop courte gonflerait le revenu affiché.
  SHORTEST_INCOME = 2,
  // Un rechargement de la page n'est pas une absence.
  SHORTEST_ABSENCE = 60,
  HOUR = 3600,
  WARM_UP = 60,
  // L'Agent comptable laisse au joueur de quoi bâtir : il ne dépense qu'un dixième de la bourse.
  ACCOUNTANT_SHARE = 0.1,
  CORE_AT = (BOARD_SIDE - PIECES.core.size) / 2;

export interface Session {
  autoClicks: number;
  board: Board;
  effects: Effects;
  gains: Array<{ at: number; tokens: number }>;
  game: Game;
  // Les pièces de l'ancienne usine qui attendent leurs tokens pour revenir.
  ghosts: Array<Blueprint>;
  income: number;
  // Le temps reçu qui ne remplit pas encore un pas.
  leftover: number;
  // La cadence d'avant la fermeture. Elle vaut le temps que les tapis vides se remplissent.
  remembered: { income: number; until: number };
}

export interface Meal {
  gain: number;
  item: Item;
  type: "fed";
}

export const newSession = (game: Game = newGame()): Session => {
  const board = createBoard(BOARD_SIDE);

  place(board, { kind: "core", turn: 0, x: CORE_AT, y: CORE_AT });
  tune(board, game);

  return {
    autoClicks: 0,
    board,
    effects: effectsOf(game),
    gains: [],
    game,
    ghosts: [],
    income: 0,
    leftover: 0,
    remembered: { income: 0, until: 0 },
  };
};

const isAshore = (board: Board, { kind, x, y }: Blueprint): boolean => {
    const last = PIECES[kind].size - 1;

    return board.buildable(x, y) && board.buildable(x + last, y + last);
  },
  retune = (session: Session): void => {
    session.effects = effectsOf(session.game);
    tune(session.board, session.game);
  },
  measureIncome = (session: Session): void => {
    const { gains, game, remembered } = session,
      since = game.seconds - INCOME_SECONDS;

    while ((gains[0]?.at ?? Infinity) < since) {
      gains.shift();
    }

    const total = gains.reduce((sum, { tokens }) => {
      return sum + tokens;
    }, 0);

    const measured = total / Math.min(INCOME_SECONDS, Math.max(SHORTEST_INCOME, game.seconds));

    session.income =
      game.seconds < remembered.until ? Math.max(remembered.income, measured) : measured;
  },
  clickAlone = (session: Session): void => {
    session.autoClicks += TICK * session.effects.autoClicks;

    const clicks = Math.floor(session.autoClicks);

    session.autoClicks -= clicks;
    earn(session.game, clicks * clickValue(session.effects, session.income));
  },
  // Une pièce par pas : le joueur voit son usine revenir.
  rebuild = (session: Session): void => {
    const { board, effects, game, ghosts } = session;

    for (const [index, ghost] of ghosts.entries()) {
      const { keep, kind } = ghost,
        piece = effects.unlocked.has(kind) ? buy(game, board, ghost) : undefined;

      if (piece?.kind === "filter" && keep) {
        piece.keep = keep;
      }

      // Une île plus grande lèvera un refus dû au rivage, jamais une place prise.
      if (piece || (isAshore(board, ghost) && !canPlace(board, ghost))) {
        ghosts.splice(index, 1);

        return;
      }
    }
  },
  countAlone = ({ effects, game }: Session): void => {
    if (!effects.buysLevels) {
      return;
    }

    for (const kind of CHAIN) {
      if (effects.unlocked.has(kind) && levelPrice(game, kind) < game.tokens * ACCOUNTANT_SHARE) {
        raiseLevel(game, kind);
      }
    }
  },
  digest = (session: Session): Array<Meal> => {
    return drain(session.board).flatMap((event) => {
      if (event.type !== "fed") {
        return [];
      }

      const gain = feed(session.game, session.effects, event.item);

      session.gains.push({ at: session.game.seconds, tokens: gain });

      return [{ gain, item: event.item, type: "fed" }];
    });
  };

// Rend ce que le Modèle a mangé pendant ce temps.
export const advance = (session: Session, seconds: number): Array<Meal> => {
  const meals: Array<Meal> = [];

  session.leftover = Math.min(session.leftover + seconds, LONGEST_FRAME);

  while (session.leftover >= TICK) {
    session.leftover -= TICK;
    session.game.seconds += TICK;
    step(session.board);
    clickAlone(session);
    rebuild(session);
    countAlone(session);
    meals.push(...digest(session));
  }

  measureIncome(session);

  return meals;
};

export const clickCore = (session: Session): number => {
  const gain = clickValue(session.effects, session.income);

  session.game.clicks += 1;
  earn(session.game, gain);

  return gain;
};

export const research = (session: Session, id: ResearchId): boolean => {
  const taken = takeResearch(session.game, id);

  if (taken) {
    retune(session);
  }

  return taken;
};

export const upgrade = (session: Session, id: UpgradeId): boolean => {
  const taken = takeUpgrade(session.game, id);

  if (taken) {
    retune(session);
  }

  return taken;
};

// Rend faux quand l'épreuve était déjà réussie.
export const passTrial = (session: Session, id: TrialId): boolean => {
  const { trials } = session.game;

  if (trials.has(id)) {
    return false;
  }

  trials.add(id);
  retune(session);

  return true;
};

// Rend l'usine contre des poids. Sans poids à gagner, rien ne change.
export const retrainFactory = (session: Session): number => {
  if (pendingWeights(session.game) === 0) {
    return 0;
  }

  const ghosts = session.effects.rebuilds
      ? [...session.board.pieces.values()]
          .flatMap((piece) => {
            return blueprintOf(piece);
          })
          .toSorted((one, other) => {
            return PRICED[one.kind].price - PRICED[other.kind].price;
          })
      : [],
    gain = retrain(session.game);

  Object.assign(session, newSession(session.game), { ghosts });

  return gain;
};

// Les pièces à venir qui ont leur place sur l'île d'aujourd'hui. Les autres attendent une île plus grande.
export const ghostsAshore = ({ board, ghosts }: Session): Array<Blueprint> => {
  return ghosts.filter((ghost) => {
    return isAshore(board, ghost);
  });
};

// Une partie rouverte garde sa cadence : la fermer aussitôt ne doit rien coûter.
export const rememberIncome = (session: Session, income: number): void => {
  session.income = income;
  session.remembered = { income, until: session.game.seconds + WARM_UP };
};

// Paie ce que l'usine a produit sans le joueur. Le sommeil de l'usine borne l'absence.
export const comeBack = (session: Session, seconds: number): number => {
  if (seconds < SHORTEST_ABSENCE) {
    return 0;
  }

  const gain = Math.min(seconds, session.effects.hoursAway * HOUR) * session.income;

  earn(session.game, gain);

  return gain;
};

export const isEndingDue = ({ game }: Session): boolean => {
  return game.ending === undefined && game.worlds >= WORLDS_TO_FINISH;
};

export const finish = (session: Session, ending: NonNullable<Game["ending"]>): void => {
  session.game.ending = ending;

  if (ending === "watched") {
    return;
  }

  for (const piece of session.board.pieces.values()) {
    if (piece.kind === "eye") {
      remove(session.board, piece);
    }
  }
};
