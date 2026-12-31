// De quoi jouer sur l'île dans un test : ouvrir une partie, viser une case, lire l'écran.

import {
  type Game,
  type PricedKind,
  type Session,
  isEndingDue,
  newGame,
  newSession,
  place,
  writeSave,
} from "../../src/game.ts";
import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

interface Spot {
  x: number;
  y: number;
}

const BOARD_CENTER = 17.5,
  FIRST_ISLAND_VIEW = 24,
  // La vue isométrique écrase la profondeur de ce rapport.
  TILT = Math.sin(Math.atan2(62, 60 * Math.SQRT2)),
  SAVE_KEY = "un-token-a-la-fois";

export interface Placed {
  kind: PricedKind;
  turn: 0 | 1 | 2 | 3;
  x: number;
  y: number;
}

export const sessionWith = (change: Partial<Game>, pieces: ReadonlyArray<Placed> = []): Session => {
  const session = newSession(Object.assign(newGame(), change));

  for (const piece of pieces) {
    expect(place(session.board, piece), `${piece.kind} fits`).toBeDefined();
  }

  return session;
};

// Le rendu logiciel est lent, et aucun geste ne lit l'image : le dessin 3D est coupé.
export const quietPage = async (page: Page): Promise<void> => {
  // La page attend ce script avant de démarrer, et un domaine injoignable la retient.
  await page.route("**/analytics.brezinben.dpdns.org/**", (route) => {
    return route.abort();
  });
  await page.addInitScript(() => {
    const context = WebGL2RenderingContext.prototype;

    for (const name of ["drawArrays", "drawArraysInstanced", "drawElements"] as const) {
      context[name] = () => {
        // Rien à dessiner.
      };
    }

    context.drawElementsInstanced = () => {
      // Rien à dessiner.
    };
    // Rien n'est dessiné : la lecture des portraits n'a rien à attendre.
    context.clientWaitSync = () => {
      return WebGL2RenderingContext.CONDITION_SATISFIED;
    };
  });
};

export const openIsland = async (
  page: Page,
  session?: Session,
  savedAt = Date.now(),
): Promise<Locator> => {
  await quietPage(page);

  if (session) {
    const text = writeSave({
      at: savedAt,
      session,
      settings: {
        arrows: "placing",
        motion: 1,
        night: true,
        rich: false,
        sound: false,
        theme: "dark",
      },
    });

    await page.addInitScript(
      ([key, saved]) => {
        // Une partie déjà gardée par le jeu l'emporte : un rechargement la relit.
        if (key !== undefined && saved !== undefined && localStorage.getItem(key) === null) {
          localStorage.setItem(key, saved);
        }
      },
      [SAVE_KEY, text],
    );
  }

  await page.goto("/#jeu");

  const island = page.getByRole("application", { name: /^L'île/u });

  // La dernière question s'ouvre d'elle-même et prend le focus de l'île.
  await expect(session && isEndingDue(session) ? page.getByRole("dialog") : island).toBeVisible({
    timeout: 20_000,
  });

  if (!session || !isEndingDue(session)) {
    await expect(island).toBeFocused({ timeout: 20_000 });
  }

  // Le démarrage du terminal finit derrière le jeu, et axe lit toute la page.
  await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });

  return island;
};

// Le milieu d'une case à l'écran, tant que la vue montre la première île en entier.
export const spotOf = (page: Page, column: number, row: number): Spot => {
  const { height, width } = page.viewportSize() ?? { height: 0, width: 0 },
    pixels = width / (FIRST_ISLAND_VIEW * Math.min(1.9, width / height)),
    across = column + 0.5 - BOARD_CENTER,
    along = row + 0.5 - BOARD_CENTER;

  return {
    x: width / 2 + ((across - along) / Math.SQRT2) * pixels,
    y: height / 2 + ((across + along) / Math.SQRT2) * TILT * pixels,
  };
};

export const tokensOf = async (page: Page): Promise<number> => {
  const shown = await page
    .getByRole("region", { name: "Réserve" })
    .getByRole("strong")
    .textContent();

  return Number(shown?.replace(",", "."));
};
