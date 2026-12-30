// La partie en cours : l'argent, l'île, et le temps qui les fait avancer ensemble.

import { BOARD_SIDE, PIECES, type ResearchId, TICK } from "./data.ts";
import { type Board, createBoard, drain, place, step } from "./engine.ts";
import {
  type Effects,
  type Game,
  clickValue,
  earn,
  effectsOf,
  feed,
  newGame,
  takeResearch,
  tune,
} from "./economy.ts";
import type { Item } from "./pieces.ts";

// Un onglet endormi rend une longue absence d'un coup : la partie n'en rejoue que ce bout.
const LONGEST_FRAME = 0.4,
  INCOME_SECONDS = 12,
  // Au départ, une fenêtre trop courte gonflerait le revenu affiché.
  SHORTEST_INCOME = 2;

const CORE_AT = (BOARD_SIDE - PIECES.core.size) / 2;

export interface Session {
  autoClicks: number;
  board: Board;
  effects: Effects;
  gains: Array<{ at: number; tokens: number }>;
  game: Game;
  income: number;
  // Le temps reçu qui ne remplit pas encore un pas.
  leftover: number;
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
    income: 0,
    leftover: 0,
  };
};

const retune = (session: Session): void => {
    session.effects = effectsOf(session.game);
    tune(session.board, session.game);
  },
  measureIncome = (session: Session): void => {
    const { gains, game } = session,
      since = game.seconds - INCOME_SECONDS;

    while ((gains[0]?.at ?? Infinity) < since) {
      gains.shift();
    }

    const total = gains.reduce((sum, { tokens }) => {
      return sum + tokens;
    }, 0);

    session.income = total / Math.min(INCOME_SECONDS, Math.max(SHORTEST_INCOME, game.seconds));
  },
  clickAlone = (session: Session): void => {
    session.autoClicks += TICK * session.effects.autoClicks;

    const clicks = Math.floor(session.autoClicks);

    session.autoClicks -= clicks;
    earn(session.game, clicks * clickValue(session.effects, session.income));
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
