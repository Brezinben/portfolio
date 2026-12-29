import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import content from "../../src/content.json" with { type: "json" };
import { join } from "node:path";
import { settled } from "../helpers/settled.ts";

const SCREENS = {
  desktop: { viewport: { height: 720, width: 1280 } },
  mobile: { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } },
};

// Les captures finales servent la revue des montées majeures de Dependabot.
for (const [screen, options] of Object.entries(SCREENS)) {
  test.describe(screen, () => {
    test.use(options);

    for (const [rank, { cmd, id }] of content.sections.entries()) {
      test(`should open the ${id} section cleanly on ${screen}`, async ({ page }, testInfo) => {
        const errors: Array<string> = [];

        page.on("pageerror", (error) => {
          return errors.push(error.message);
        });

        try {
          await page.goto(`/#${id}`);
          await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });
          await expect(page.locator('[data-pane="main"]')).toContainText(cmd);
          await settled(page);

          const { violations } = await new AxeBuilder({ page }).analyze();

          expect(
            violations.map((entry) => {
              return `${entry.id}: ${entry.nodes.length}`;
            }),
          ).toEqual([]);
          expect(errors, "no uncaught exception").toEqual([]);
        } finally {
          // Une capture prise après l'échec montre au relecteur ce qui a cassé.
          await page.screenshot({
            fullPage: true,
            path: join(
              testInfo.project.outputDir,
              "screenshots",
              `${rank + 1}-${id}-${screen}.png`,
            ),
          });
        }
      });
    }
  });
}
