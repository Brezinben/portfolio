import { type Page, expect, test } from "@playwright/test";
import { openIsland, sessionWith } from "../helpers/island.ts";
import { AxeBuilder } from "@axe-core/playwright";
import { flawsOf } from "../helpers/buttons.ts";

const button = (page: Page, name: RegExp | string) => {
    return page.getByRole("button", { name });
  },
  enter = async (page: Page, trial: string) => {
    await button(page, /^Épreuves/u).click();
    await button(page, `Essayer : ${trial}`).click();

    return page.getByRole("region", { name: `Atelier : ${trial}` });
  },
  press = async (page: Page, key: string, times = 1) => {
    for (let index = 0; index < times; index += 1) {
      await page.keyboard.press(key);
    }
  },
  expectSound = async (page: Page) => {
    expect(await flawsOf(page)).toEqual([]);

    const { violations } = await new AxeBuilder({ page }).analyze();

    expect(violations).toEqual([]);
  };

test("should keep the trials out of the bar until a first factory runs", async ({ page }) => {
  await openIsland(page, sessionWith({ lifetime: 499 }));
  await expect(button(page, /^Recherche/u)).toBeVisible();
  await expect(button(page, /^Épreuves/u)).toBeHidden();
});

for (const viewport of [
  { height: 800, width: 1280 },
  { height: 700, width: 900 },
  { height: 844, width: 390 },
]) {
  test.describe(`at ${viewport.width} pixels wide`, () => {
    test.use({ hasTouch: true, viewport });

    test("should keep each button of the trials readable and within reach", async ({ page }) => {
      await openIsland(page, sessionWith({ lifetime: 1000, trials: new Set(["not"]) }));
      await button(page, "Épreuves, 3 à essayer").click();
      await expect(button(page, "Refaire : Le contraire")).toBeVisible();
      await expectSound(page);

      await button(page, "Essayer : L'un ou l'autre").click();
      await expect(page.getByRole("region", { name: /^Atelier/u })).toBeVisible();
      await expectSound(page);
    });
  });
}

test("should solve a trial by hand with the keyboard, and raise the gains", async ({ page }) => {
  await openIsland(page, sessionWith({ lifetime: 1000 }));

  const workshop = await enter(page, "Le contraire"),
    island = page.getByRole("application", { name: /^L'île/u });

  await expect(island).toBeFocused();
  // La Pile est en (0, 4), le Juge en (12, 4), le curseur part de (6, 4).
  await button(page, "Hub USB, gratuit").click();
  await island.focus();
  await press(page, "ArrowRight");
  await press(page, "ArrowLeft", 3);
  await press(page, "r", 0);
  await press(page, "Enter");
  await expect(page.getByRole("status").last()).toHaveText("Hub USB : posé.");
  await press(page, "Escape");

  await button(page, "Montrer une solution").click();
  await button(page, "Lancer").click();
  await expect(button(page, "Arrêter")).toBeVisible();
  await expect(workshop.getByText("Réussi ! Tes gains montent pour toujours.")).toBeVisible({
    timeout: 60_000,
  });
  await expectSound(page);

  await button(page, "Revenir à l'île").click();
  await expect(workshop).toBeHidden();
  await button(page, /^Épreuves, 3/u).click();
  await expect(button(page, "Refaire : Le contraire")).toBeVisible();
});

test("should show the first wrong bit of a circuit that only passes the bits on", async ({
  page,
}) => {
  await openIsland(page, sessionWith({ lifetime: 1000 }));

  const workshop = await enter(page, "Le contraire"),
    island = page.getByRole("application", { name: /^L'île/u });

  // Un tapis tout droit, de la Pile au Juge, ne change aucun bit.
  await press(page, "ArrowRight");
  await press(page, "ArrowLeft", 5);
  await press(page, "l");
  await press(page, "ArrowRight", 11);
  await press(page, "Enter");
  await expect(island).toBeFocused();
  await button(page, "Lancer").click();
  await expect(workshop.getByText("Pas encore : regarde le premier bit qui diffère.")).toBeVisible({
    timeout: 30_000,
  });
  await expect(workshop.getByRole("cell", { name: /premier bit faux$/u })).toHaveCount(1);
});

test("should keep a circuit when the player leaves the workshop and comes back", async ({
  page,
}) => {
  await openIsland(page, sessionWith({ lifetime: 1000 }));
  await enter(page, "Le contraire");
  await button(page, "Montrer une solution").click();
  await button(page, "Revenir à l'île").click();
  await expect(page.getByRole("application", { name: /^L'île/u })).toBeFocused();

  const workshop = await enter(page, "Le contraire");

  await button(page, "Lancer").click();
  await expect(workshop.getByText("Réussi ! Tes gains montent pour toujours.")).toBeVisible({
    timeout: 60_000,
  });
});

test("should lead from a locked research to its trial", async ({ page }) => {
  await openIsland(
    page,
    sessionWith({
      lifetime: 1e6,
      researches: new Set(["fingers", "computer", "chip", "lavaLamp"]),
      tokens: 1e6,
    }),
  );
  await button(page, /^Recherche/u).click();
  await button(page, /^Le grand mélange, Épreuve$/u).click();
  await button(page, "Aller à l'épreuve").click();
  await expect(page.getByRole("region", { name: "Atelier : L'un ou l'autre" })).toBeVisible();
});
