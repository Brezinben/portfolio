import { expect, test } from "@playwright/test";
import { opened, spyOpen } from "../helpers/open.ts";
import type { Page } from "@playwright/test";

// Composé plutôt qu'écrit en clair : no-script-url interdit le littéral, alors qu'il est
// ici la charge utile du test.
// Ce que le test sert à la place de content.json. La forme est celle d'un contenu
// normal : ce sont les valeurs qui sont hostiles, et c'est tout le sujet.
interface ContenuServi {
  feedback?: Record<string, string>;
  jokes?: Array<string>;
  profile?: { email: string };
  sections?: Array<unknown>;
  share?: unknown;
}

const SCRIPT = ["java", "script:"].join(""),
  HOSTILE = {
    feedback: { fallbackEmail: "a@b.c", host: "https://a.test", tool: "GoatCounter" },
    jokes: ["x"],
    profile: { email: "a@b.c" },
    sections: [
      {
        cmd: "bd whoami",
        id: "whoami",
        label: "whoami",
        lines: [{ t: "charge utile", tone: "fg);background-image:url(https://evil.example/pixel" }],
        out: {
          lines: [["k", "v", "fg2);background-image:url(https://evil.example/dl", "fg"]],
          title: "s",
        },
        sub: "s",
      },
    ],
    share: {
      targets: [
        { id: "piege", kind: "open", label: "piège", url: `${SCRIPT}globalThis.pwned = 1` },
      ],
      text: "t",
      title: "t",
      url: "https://exemple.test/",
    },
  },
  serve = (page: Page, body: ContenuServi) => {
    return page.route("**/content.json", (route) => {
      return route.fulfill({ body: JSON.stringify(body), contentType: "application/json" });
    });
  },
  boot = async (page: Page) => {
    await page.goto("/");
    await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });
  };

// Un ton venu du contenu est interpolé dans un attribut style. Sans liste blanche, il
// ferme la déclaration et fait sortir une requête vers un serveur tiers.
test("should send no request out when the content carries a hostile tone", async ({ page }) => {
  const leaked: Array<string> = [];

  page.on("request", (request) => {
    if (request.url().includes("evil.example")) {
      leaked.push(request.url());
    }
  });

  await serve(page, HOSTILE);
  await boot(page);
  await page.waitForTimeout(1500);

  expect(leaked, "the content must not be able to call a third-party server").toEqual([]);
  await expect(page.locator("[data-result]")).toContainText("charge utile");
});

// Une cible déclarée dans le contenu ne doit pas pouvoir exécuter de script.
test("should never open a share target that carries a script URL", async ({ page }) => {
  await spyOpen(page);
  await serve(page, HOSTILE);
  await boot(page);

  const cli = page.getByLabel("Commande");

  await cli.fill("share piege");
  await cli.press("Enter");

  await expect(page.locator("[data-journal]")).toContainText("cible inconnue");
  expect(await opened(page), "nothing opens").toEqual([]);
});

// Une séquence pourcent invalide ne doit pas tuer la commande.
test("should raise no exception on a badly encoded URL", async ({ page }) => {
  const errors: Array<string> = [];

  page.on("pageerror", (error) => {
    return errors.push(error.message);
  });

  await serve(page, {
    ...HOSTILE,
    share: {
      ...HOSTILE.share,
      targets: [{ id: "casse", kind: "open", label: "c", url: "https://x.test/%E0%A4%A" }],
    },
  });
  await boot(page);

  const cli = page.getByLabel("Commande");

  await cli.fill("share casse");
  await cli.press("Enter");
  await page.waitForTimeout(400);

  expect(errors).toEqual([]);
});
