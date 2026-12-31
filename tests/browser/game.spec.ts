import { type Page, expect, test } from "@playwright/test";
import { openIsland, sessionWith, quietPage, spotOf, tokensOf } from "../helpers/island.ts";
import { settled } from "../helpers/settled.ts";
import { AxeBuilder } from "@axe-core/playwright";

const SAVE_KEY = "un-token-a-la-fois",
  boot = async (page: Page) => {
    await page.goto("/");
    await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });

    return page.getByLabel("Commande");
  },
  ask = async (page: Page) => {
    const cli = await boot(page);

    await cli.fill("/surprise-me");
    await cli.press("Enter");

    return cli;
  },
  island = (page: Page) => {
    return page.getByRole("application", { name: /^L'île/u });
  },
  press = async (page: Page, key: string, times = 1) => {
    for (let index = 0; index < times; index += 1) {
      await page.keyboard.press(key);
    }
  },
  said = (page: Page) => {
    return page.getByRole("status").last();
  },
  leave = async (page: Page) => {
    await page.getByRole("button", { exact: true, name: "Options" }).click();
    await page.getByRole("button", { name: "Revenir au portfolio" }).click();
  },
  // Une Box qui pousse vers le Modèle, sans tapis entre les deux.
  modem = { kind: "modem", turn: 1, x: 11, y: 16 } as const,
  belts = [13, 14, 15].map((x) => {
    return { kind: "belt", turn: 1, x, y: 17 } as const;
  });

test("should open the game on the command, then give the terminal its focus back", async ({
  page,
}) => {
  await quietPage(page);

  const cli = await ask(page);

  await expect(island(page)).toBeFocused({ timeout: 20_000 });
  await expect(page).toHaveURL(/#jeu$/u);

  await leave(page);

  await expect(island(page)).toHaveCount(0);
  await expect(cli).toBeFocused();
  await expect(page).toHaveURL(/#whoami$/u);
});

test("should close the game on the back button of the browser", async ({ page }) => {
  await quietPage(page);
  await ask(page);
  await expect(island(page)).toBeFocused({ timeout: 20_000 });

  await page.goBack();

  await expect(island(page)).toHaveCount(0);
  await expect(page.getByLabel("Commande")).toBeFocused();
});

test("should pull neither the game nor its models on the first load", async ({ page }) => {
  const asked: Array<string> = [];

  page.on("request", (request) => {
    asked.push(new URL(request.url()).pathname);
  });
  await boot(page);

  expect(
    asked.filter((path) => {
      return /game|outfit|\.glb$/u.test(path);
    }),
  ).toEqual([]);
});

test("should explain itself in the log without WebGL 2", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => {
      return null;
    };
  });
  const cli = await ask(page);

  await expect(page.getByText(/il lui faut WebGL 2/u)).toBeVisible();
  await cli.fill("/coffee");
  await cli.press("Enter");
  await expect(page.getByText("418")).toBeVisible();
});

test("should explain itself in the log when the game does not arrive", async ({ page }) => {
  await quietPage(page);
  await page.route(/\.glb$/u, async (route) => {
    await route.abort();
  });
  const cli = await ask(page);

  await expect(page.getByText(/Le jeu ne répond pas/u)).toBeVisible({ timeout: 20_000 });
  await expect(cli).toBeFocused();
  await expect(page).toHaveURL(/#whoami$/u);
});

test("should start without animation when the visitor asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openIsland(page);
  await page.getByRole("button", { exact: true, name: "Options" }).click();

  await expect(page.getByRole("button", { name: "Aucune" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("should keep the game from one visit to the next", async ({ page }) => {
  await openIsland(page, sessionWith({ tokens: 500 }, [modem]));
  await page.getByRole("button", { name: /^Donnée, niveau 0/u }).click();
  await expect(page.getByRole("button", { name: /^Donnée, niveau 1/u })).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: /^Donnée, niveau 1/u })).toBeVisible({
    timeout: 20_000,
  });
});

test("should keep a copy of a game it cannot read", async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, "{");
  }, SAVE_KEY);
  await openIsland(page);

  await expect(page.getByText(/partie gardée est illisible/u)).toBeVisible();
  expect(
    await page.evaluate((key) => {
      return localStorage.getItem(`${key}-illisible`);
    }, SAVE_KEY),
  ).toBe("{");
});

test("should open the game without its font", async ({ page }) => {
  await page.route(/outfit[^/]*\.woff2$/u, async (route) => {
    await route.abort();
  });

  await openIsland(page);
});

test("should offer a way out while the game loads", async ({ page }) => {
  await quietPage(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/\.glb$/u, async () => {
    // Un réseau qui ne répond jamais.
  });

  const cli = await ask(page);

  await expect(page.getByText("L'île s'allume…")).toBeVisible();
  await settled(page);

  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations).toEqual([]);
  await page.getByRole("button", { name: "Revenir au terminal" }).press("Enter");

  await expect(cli).toBeFocused();
  await expect(page).toHaveURL(/#whoami$/u);
});

test.describe("with the mouse", () => {
  test("should feed the core as long as the button is held", async ({ page }) => {
    await openIsland(page);

    const core = spotOf(page, 17, 17);

    await page.mouse.move(core.x, core.y);
    await page.mouse.down();
    await expect
      .poll(() => {
        return tokensOf(page);
      })
      .toBeGreaterThan(1);
    await page.mouse.up();
  });

  test("should buy a machine and put it on the island", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 100 }));

    const spot = spotOf(page, 12, 12);

    await page.getByRole("button", { name: /^Box internet/u }).click();
    await page.mouse.click(spot.x, spot.y);

    await expect(said(page)).toHaveText("Box internet : posé.");
    await expect(page.getByRole("button", { name: /^Box internet, 19 tokens/u })).toBeVisible();
  });

  test("should pull a belt from the outlet, and the core should eat", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 100 }, [modem]));

    const from = spotOf(page, 13, 17),
      to = spotOf(page, 15, 17);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();

    await expect(said(page)).toHaveText("Tapis : posé.");
    await expect(page.getByText(/^0,\d par seconde$|^[1-9].* par seconde$/u)).toBeVisible({
      timeout: 15_000,
    });
  });

  test("should move a machine by dragging it", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 0 }, [modem]));

    const from = spotOf(page, 11, 16),
      to = spotOf(page, 13, 21),
      inside = spotOf(page, 13, 21);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
    await expect(said(page)).toHaveText("Box internet : posé.");

    await page.mouse.click(inside.x, inside.y);
    await expect(page.getByRole("dialog", { name: "Box internet" })).toBeVisible();
  });

  test("should give the price back on a right click", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 0 }, [modem]));

    const spot = spotOf(page, 11, 16);

    await page.mouse.click(spot.x, spot.y, { button: "right" });

    await expect(said(page)).toHaveText("Box internet : revendu, 15 tokens.");
    await expect
      .poll(() => {
        return tokensOf(page);
      })
      .toBe(15);
  });

  test("should build nothing when the player lets go with Escape", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 100 }, [modem]));

    const from = spotOf(page, 13, 17),
      to = spotOf(page, 15, 20);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.keyboard.press("Escape");
    await page.mouse.up();

    expect(await tokensOf(page)).toBe(100);
  });

  test("should say why a belt cannot pass, and build nothing", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 100 }, [modem]));

    const from = spotOf(page, 13, 17),
      sea = spotOf(page, 13, 26);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(sea.x, sea.y, { steps: 4 });
    await expect(page.getByText("L'île s'arrête ici.")).toBeVisible();
    await page.mouse.up();

    expect(await tokensOf(page)).toBe(100);
  });
});

test.describe("with the keyboard alone", () => {
  test("should feed the core with the space bar", async ({ page }) => {
    await openIsland(page);
    await press(page, "Space", 3);

    await expect
      .poll(() => {
        return tokensOf(page);
      })
      .toBe(3);
  });

  test("should buy, place, link, and see the core eat", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 100 }));
    await page.getByRole("button", { name: /^Box internet/u }).focus();
    await press(page, "Enter");
    await page.keyboard.press("R");
    await page.keyboard.press("R");
    await page.keyboard.press("R");
    await page.keyboard.press("R");
    await island(page).focus();
    // La première flèche montre le curseur, les suivantes le déplacent.
    await press(page, "ArrowLeft", 7);
    await press(page, "ArrowUp");
    await expect(said(page)).toHaveText("Colonne 12, ligne 17 : libre.");
    await press(page, "Enter");
    await expect(said(page)).toHaveText("Box internet : posé.");
    await press(page, "Escape");

    await press(page, "l");
    await press(page, "ArrowRight", 4);
    await press(page, "ArrowDown");
    await press(page, "Enter");
    await expect(said(page)).toHaveText("Tapis : posé.");
    await expect(page.getByText(/^0,\d par seconde$|^[1-9].* par seconde$/u)).toBeVisible({
      timeout: 15_000,
    });
  });

  test("should open the sheet of a machine, turn it, move it and sell it", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 0 }, [modem]));
    await press(page, "ArrowLeft", 7);
    await press(page, "ArrowUp");
    await press(page, "Enter");

    const sheet = page.getByRole("dialog", { name: "Box internet" });

    await sheet.getByRole("button", { name: "Tourner" }).press("Enter");
    await expect(said(page)).toHaveText("Box internet : tournée.");

    await sheet.getByRole("button", { name: "Déplacer" }).press("Enter");
    await expect(island(page)).toBeFocused();
    await press(page, "ArrowDown", 4);
    await press(page, "Enter");
    await expect(said(page)).toHaveText("Box internet : posé.");

    await press(page, "Delete");
    await expect(said(page)).toHaveText("Box internet : revendu, 15 tokens.");
  });

  test("should keep the machine in the hand when the page closes", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 0 }, [modem]));
    await press(page, "ArrowLeft", 7);
    await press(page, "ArrowUp");
    await press(page, "Enter");
    await page.getByRole("button", { name: "Déplacer" }).press("Enter");
    await expect(island(page)).toBeFocused();

    await page.reload();
    await expect(island(page)).toBeFocused({ timeout: 20_000 });
    await press(page, "ArrowLeft", 7);
    await press(page, "ArrowUp");

    await expect(said(page)).toHaveText(/: Box internet/u);
  });

  test("should close the sheet on Escape and give the island its focus back", async ({ page }) => {
    await openIsland(page, sessionWith({ tokens: 0 }, [modem, ...belts]));
    await press(page, "ArrowLeft", 7);
    await press(page, "ArrowUp");
    await press(page, "Enter");
    await expect(page.getByRole("dialog", { name: "Box internet" })).toBeVisible();

    await press(page, "Escape");

    await expect(page.getByRole("dialog", { name: "Box internet" })).toBeHidden();
    await expect(island(page)).toBeFocused();
  });

  test("should take a research and unlock its machine", async ({ page }) => {
    await openIsland(page, sessionWith({ researches: new Set(["fingers"]), tokens: 300 }));
    await page.getByRole("button", { name: /^Recherche/u }).press("Enter");
    await page.getByRole("button", { name: /^Couper les mots/u }).press("Enter");
    await page.getByRole("button", { name: /^Prendre/u }).press("Enter");
    await expect(page.getByRole("button", { name: "Couper les mots, Acquis" })).toBeVisible();

    await press(page, "Escape");

    await expect(page.getByRole("button", { name: /^Petit PC/u })).toBeVisible();
  });
});
