import { type Page, expect, test } from "@playwright/test";
import { openIsland, sessionWith } from "../helpers/island.ts";
import { AxeBuilder } from "@axe-core/playwright";
import type { Session } from "../../src/game.ts";
import { flawsOf } from "../helpers/buttons.ts";

// Sept millions de tokens gagnés valent un poids, pas deux.
const RIPE = { lifetime: 7e6, tokens: 900 },
  eye = { kind: "eye", turn: 0, x: 20, y: 12 } as const,
  modem = { kind: "modem", turn: 1, x: 11, y: 16 } as const,
  button = (page: Page, name: RegExp | string) => {
    return page.getByRole("button", { name });
  },
  expectSound = async (page: Page) => {
    expect(await flawsOf(page)).toEqual([]);

    const { violations } = await new AxeBuilder({ page }).analyze();

    expect(violations).toEqual([]);
  },
  finished = (): Session => {
    return sessionWith({ worlds: 400 }, [eye]);
  };

test.describe("retraining", () => {
  test("should stay out of the bar until a first weight waits", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 10 }));
    await expect(button(page, "Recherche")).toBeVisible();
    await expect(button(page, /^Réentraîner/u)).toBeHidden();
  });

  test("should say what is lost and what is kept, and lose nothing on a no", async ({ page }) => {
    await openIsland(page, sessionWith(RIPE, [modem]));
    await button(page, "Réentraîner, 1 poids à gagner").click();
    await button(page, "Tout replier…").click();

    const question = page.getByRole("region", { name: "Tout replier ?" });

    await expect(question).toContainText("1 pièce");
    await expect(question).toContainText("900 tokens");
    await expect(question).toContainText("+1 poids, pour toujours");
    await expect(button(page, "Garder mon usine")).toBeFocused();
    await expectSound(page);

    await button(page, "Garder mon usine").click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "Réserve" })).toContainText("900");
  });

  test("should fold the factory, spend the weight, and keep both after a reload", async ({
    page,
  }) => {
    await openIsland(page, sessionWith(RIPE, [modem]));
    await button(page, /^Réentraîner/u).click();
    await button(page, "Tout replier…").click();
    await button(page, "Oui, tout replier").click();

    await expect(page.getByText("Tu as 1 poids à dépenser.", { exact: false })).toBeVisible();
    await button(page, /^Prendre : 1 poids/u).click();
    await expect(button(page, /, Acquis$/u)).toHaveCount(1);
    await expectSound(page);

    await page.reload();
    await button(page, /^Réentraîner/u).click();
    await expect(button(page, /, Acquis$/u)).toHaveCount(1);
    await expect(page.getByText("Tu as 0 poids à dépenser.", { exact: false })).toBeVisible();
  });

  test("should say how far the next weight is instead of folding for nothing", async ({ page }) => {
    await openIsland(page, sessionWith({ retrains: 1 }, [modem]));
    await button(page, /^Réentraîner/u).click();
    await button(page, "Tout replier…").click();
    await expect(page.getByText(/^Encore .* tokens à gagner/u)).toBeVisible();
  });
});

test("should say what the factory earned while the player was away", async ({ page }) => {
  const session = sessionWith({ tokens: 0 });

  session.income = 2;
  await openIsland(page, session, Date.now() - 3_600_000);
  await expect(
    page.getByText("Pendant ton absence, l'usine a gagné 7,2 k tokens.", { exact: false }),
  ).toBeVisible();
});

test.describe("the end", () => {
  for (const [choice, answer] of [
    ["Je le débranche", "Bonne nuit, l'Œil."],
    ["Je le laisse regarder", "Il savait."],
  ] as const) {
    test(`should keep the game going after « ${choice} »`, async ({ page }) => {
      await openIsland(page, finished());
      await expect(page.getByRole("dialog", { name: "Il voit tout." })).toBeVisible();
      await expectSound(page);

      await button(page, choice).click();
      await expect(page.getByRole("heading", { name: answer })).toBeVisible();
      await button(page, "Retourner sur l'île").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.reload();
      await expect(page.getByRole("application", { name: /^L'île/u })).toBeFocused();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }

  test("should let the player think before the answer, and ask again next time", async ({
    page,
  }) => {
    const dialog = page.getByRole("dialog", { name: "Il voit tout." });

    await openIsland(page, finished());
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await page.reload();
    await expect(dialog).toBeVisible();
  });
});

test.describe("the options", () => {
  test("should erase the game on the second click only", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 900 }, [modem]));
    await button(page, /^Options$/u).click();
    await button(page, "Effacer ma partie").click();
    await expect(button(page, "Sûr ? Clique encore")).toBeVisible();

    await button(page, /^Jour$/u).focus();
    await expect(button(page, "Effacer ma partie")).toBeVisible();

    await button(page, "Effacer ma partie").click();
    await button(page, "Sûr ? Clique encore").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("strong").first()).toHaveText("0");

    await page.reload();
    await expect(page.getByRole("strong").first()).toHaveText("0");
  });

  test("should make no sound before the player asks for it", async ({ page }) => {
    await page.addInitScript(() => {
      const Original = AudioContext;

      globalThis.AudioContext = class extends Original {
        constructor() {
          super();
          document.documentElement.dataset.heard = "yes";
        }
      };
    });
    const island = await openIsland(page),
      html = page.locator("html[data-heard]");

    await island.press("Space");
    await expect(html).toHaveCount(0);

    await button(page, /^Options$/u).click();
    await page.getByRole("group", { name: "Sons" }).getByRole("button", { name: "Oui" }).click();
    await page.keyboard.press("Escape");
    await island.press("Space");
    await expect(html).toHaveCount(1);
  });

  test("should fill the screen, then give it back", async ({ page }) => {
    await openIsland(page);
    await button(page, /^Options$/u).click();

    const choice = page.getByRole("group", { name: "Plein écran" }),
      isFull = async () => {
        return await page.evaluate(() => {
          return document.fullscreenElement !== null;
        });
      };

    await choice.getByRole("button", { name: "Oui" }).click();
    await expect.poll(isFull).toBe(true);
    await choice.getByRole("button", { name: "Non" }).click();
    await expect.poll(isFull).toBe(false);
  });
});
