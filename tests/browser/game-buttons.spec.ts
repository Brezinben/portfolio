import { expect, test } from "@playwright/test";
import { openIsland, sessionWith } from "../helpers/island.ts";
import { AxeBuilder } from "@axe-core/playwright";
import { flawsOf } from "../helpers/buttons.ts";

const WIDTHS = [
    { height: 800, width: 1280 },
    { height: 700, width: 900 },
    { height: 844, width: 390 },
  ],
  SCREENS = [
    { name: "the island", open: undefined },
    { name: "the levels", open: "Améliorer" },
    { name: "the research tree", open: "Recherche" },
    { name: "the retraining", open: "Réentraîner" },
    { name: "the options", open: "Options" },
  ] as const;

for (const viewport of WIDTHS) {
  test.describe(`at ${viewport.width} pixels wide`, () => {
    test.use({ hasTouch: true, viewport });

    for (const { name, open } of SCREENS) {
      test(`should keep each button of ${name} readable and within reach`, async ({ page }) => {
        await openIsland(
          page,
          sessionWith({ lifetime: 7e6, researches: new Set(["fingers"]), tokens: 300 }),
        );

        if (open) {
          const button = page.getByRole("button", { name: new RegExp(`^${open}(?:,|$)`, "u") });

          // L'onglet n'existe qu'en étroit : ailleurs, le tiroir est toujours là.
          if (open !== "Améliorer" || viewport.width <= 760) {
            await button.last().click();
          }
        }

        await expect(page.getByRole("button").first()).toBeVisible();
        expect(await flawsOf(page)).toEqual([]);

        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();

        expect(violations).toEqual([]);
      });
    }

    test("should keep the sheet of a machine readable and within reach", async ({ page }) => {
      const island = await openIsland(
        page,
        sessionWith({ tokens: 0 }, [{ kind: "modem", turn: 1, x: 17, y: 12 }]),
      );

      await island.press("ArrowUp");

      for (let row = 17; row > 13; row -= 1) {
        await island.press("ArrowUp");
      }

      await island.press("Enter");
      await expect(page.getByRole("dialog", { name: "Box internet" })).toBeVisible();
      expect(await flawsOf(page)).toEqual([]);

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect(violations).toEqual([]);
    });
  });
}

test("should answer how much is missing on each button that costs too much", async ({ page }) => {
  await openIsland(page, sessionWith({ tokens: 1 }));

  const missing = page.getByText(/^Il te manque .* tokens?\.$/u);

  for (const [name, answer] of [
    [/^Box internet/u, "Il te manque 14 tokens."],
    [/^Tapis/u, "Il te manque 1 token."],
    [/^Donnée, niveau 0/u, "Il te manque 59 tokens."],
    [/^Agrandir l'île/u, "Il te manque 1,6 k tokens."],
  ] as const) {
    await page.getByRole("button", { name }).click();
    await expect(missing).toHaveText(answer);
  }
});
