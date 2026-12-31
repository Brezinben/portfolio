import { type Page, expect, test } from "@playwright/test";
import { quietPage, sessionWith } from "../helpers/island.ts";
import { AxeBuilder } from "@axe-core/playwright";
import { readSave, writeSave } from "../../src/game.ts";

const RIFT_KO = 12,
  MODELS = /\/assets\/game\/models-/u,
  SAVE_KEY = "un-token-a-la-fois",
  // Le voyage suit l'horloge du navigateur : une boucle, le verre et l'arrivée.
  LONG = { timeout: 20_000 },
  savedGame = (at: number): string => {
    return writeSave({
      at,
      session: sessionWith({ lifetime: 700, tokens: 700 }),
      settings: {
        arrows: "placing",
        motion: 1,
        night: true,
        rich: true,
        sound: false,
        theme: "dark",
      },
    });
  },
  ask = async (page: Page) => {
    await page.goto("/");
    await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });

    const cli = page.getByLabel("Commande");

    await cli.fill("/surprise-me");
    await cli.press("Enter");

    return cli;
  },
  rift = (page: Page) => {
    return page.getByRole("dialog", { name: "Voyage vers l'île" });
  },
  island = (page: Page) => {
    return page.getByRole("application", { name: /^L'île/u });
  },
  // Le jeu attend cette porte : le test choisit l'instant où il devient prêt.
  holdGame = async (page: Page) => {
    const gate = Promise.withResolvers<null>();

    await page.route(MODELS, async (route) => {
      await gate.promise;
      await route.continue();
    });

    return () => {
      gate.resolve(null);
    };
  };

test.beforeEach(async ({ page }) => {
  await quietPage(page);
});

test("should travel through the rift, then hand over to the island", async ({ page }) => {
  await ask(page);

  await expect(rift(page)).toBeFocused();
  await expect(rift(page).getByRole("status")).toHaveText("Voyage dans l'histoire de l'IA.");
  await expect(rift(page).getByText("1958")).toBeVisible(LONG);
  await expect(rift(page).getByText("2022")).toBeVisible(LONG);
  await expect(island(page)).toBeFocused(LONG);
  await expect(rift(page)).toHaveCount(0);
});

for (const key of ["Escape", "Enter"]) {
  test(`should end the trip on ${key} once the game is ready`, async ({ page }) => {
    const release = await holdGame(page);

    await ask(page);
    await expect(rift(page).getByText("1958")).toBeVisible(LONG);
    await page.keyboard.press(key);
    await expect(rift(page).getByText("1997")).toBeVisible(LONG);
    release();

    await expect(island(page)).toBeFocused(LONG);
  });
}

test("should offer to skip the trip once the game is ready", async ({ page }) => {
  await ask(page);
  await rift(page).getByRole("button", { name: "Passer" }).click(LONG);

  await expect(island(page)).toBeFocused(LONG);
});

test("should bring the visitor back when the game does not come", async ({ page }) => {
  test.slow();

  await holdGame(page);

  const cli = await ask(page),
    back = rift(page).getByRole("button", { name: "Revenir au terminal" });

  await expect(back).toBeVisible({ timeout: 60_000 });
  await expect(rift(page).getByRole("status")).toHaveText(/Échap ramène au terminal/u);

  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations).toEqual([]);
  await page.keyboard.press("Escape");

  await expect(rift(page)).toHaveCount(0);
  await expect(cli).toBeFocused();
  await expect(page).toHaveURL(/#whoami$/u);
});

test("should close the rift on the back button of the browser", async ({ page }) => {
  await holdGame(page);

  const cli = await ask(page);

  await expect(rift(page)).toBeFocused();
  await page.goBack();

  await expect(rift(page)).toHaveCount(0);
  await expect(cli).toBeFocused();
});

test("should close the rift and explain itself when the game fails", async ({ page }) => {
  await page.route(MODELS, async (route) => {
    await route.abort();
  });
  await ask(page);

  await expect(page.getByText(/Le jeu ne répond pas/u)).toBeVisible(LONG);
  await expect(rift(page)).toHaveCount(0);
});

test("should open the game without its trip when the rift fails", async ({ page }) => {
  await page.route(/\/rift\.[^/]*js$/u, async (route) => {
    await route.abort();
  });
  await ask(page);

  await expect(island(page)).toBeFocused(LONG);
});

test("should open the game without a trip for a visitor who wants less motion", async ({
  page,
}) => {
  const asked: Array<string> = [];

  page.on("request", (request) => {
    asked.push(new URL(request.url()).pathname);
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ask(page);

  await expect(island(page)).toBeFocused(LONG);
  expect(
    asked.filter((path) => {
      return path.startsWith("/rift");
    }),
  ).toEqual([]);
});

test("should give a returning player their game back after the trip", async ({ page }) => {
  await page.addInitScript(
    ([key, text]) => {
      localStorage.setItem(key, text);
    },
    [SAVE_KEY, savedGame(Date.now())] as const,
  );
  await ask(page);
  await expect(rift(page).getByText("1958")).toBeVisible(LONG);
  await expect(island(page)).toBeFocused(LONG);
  await expect(page.getByRole("button", { name: "Épreuves" })).toBeVisible();
});

test("should keep the rift inside its own weight budget", async ({ page }) => {
  await ask(page);
  await expect(rift(page)).toBeFocused();

  const weight = await page.evaluate(() => {
    return performance.getEntriesByType("resource").reduce((sum, entry) => {
      return entry instanceof PerformanceResourceTiming &&
        new URL(entry.name).pathname.startsWith("/rift.")
        ? sum + entry.transferSize / 1024
        : sum;
    }, 0);
  });

  expect(weight).toBeGreaterThan(0);
  expect(weight).toBeLessThanOrEqual(RIFT_KO);
});

test("should not count the absence as paid when the visitor turns back on the way", async ({
  page,
}) => {
  const savedAt = Date.now() - 7_200_000;

  await page.addInitScript(
    ([key, text]) => {
      localStorage.setItem(key, text);
    },
    [SAVE_KEY, savedGame(savedAt)] as const,
  );
  await ask(page);
  await expect(rift(page).getByRole("button", { name: "Passer" })).toBeVisible(LONG);
  await page.goBack();
  await expect(rift(page)).toHaveCount(0);

  const text = await page.evaluate((key) => {
    return localStorage.getItem(key);
  }, SAVE_KEY);

  expect(readSave(text ?? "")?.at).toBe(savedAt);
});

test("should show that the game loads when the rift fails", async ({ page }) => {
  await holdGame(page);
  await page.route(/\/rift\.[^/]*js$/u, async (route) => {
    await route.abort();
  });
  await ask(page);

  await expect(page.getByText("L'île s'allume…")).toBeVisible();
});
