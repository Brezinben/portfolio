import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { opened, spyOpen } from "../helpers/open.ts";

const boot = async (page: Page) => {
    await page.goto("/");
    await expect(page.locator("[data-boot]")).toHaveCount(0, { timeout: 10_000 });

    return page.getByLabel("Commande");
  },
  run = async (cli: Locator, command: string) => {
    await cli.fill(command);
    await cli.press("Enter");
  };

test("should list the targets declared in the content when share runs alone", async ({ page }) => {
  const cli = await boot(page);

  await run(cli, "share");

  await expect(page.locator("[data-journal]")).toContainText("linkedin");
  await expect(page.locator("[data-journal]")).toContainText("github");
});

test("should copy the address on share link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  const cli = await boot(page);

  await run(cli, "share link");

  await expect(page.locator("[data-journal]")).toContainText("partage vers");

  // L'adresse partagée est celle d'où la page vient, pas celle que content.json annonce :
  // le lien copié depuis une préproduction doit ramener à cette préproduction.
  const here = await page.evaluate(() => {
    return globalThis.location.origin + globalThis.location.pathname;
  });

  expect(
    await page.evaluate(() => {
      return navigator.clipboard.readText();
    }),
  ).toContain(here);
});

test("should say the copy failed when the clipboard is missing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });

  const cli = await boot(page);

  await run(cli, "share link");

  await expect(page.locator("[data-journal]")).toContainText("copie refusée");
  await expect(page.locator("[data-journal]")).not.toContainText("copié");
});

test("should say so without opening anything on an unknown target", async ({ page }) => {
  const cli = await boot(page);

  await run(cli, "share nexistepas");

  await expect(page.locator("[data-journal]")).toContainText("cible inconnue");
});

// Consentement en deux temps : rien ne part avant un oui.
test("should announce what leaves and wait for the confirmation on propose", async ({ page }) => {
  const cli = await boot(page);

  await run(cli, "/propose ajouter une section veille");

  const journal = page.locator("[data-journal]");

  await expect(journal).toContainText("ajouter une section veille");
  await expect(journal).toContainText("analytics.brezinben.dpdns.org");
  await expect(journal).toContainText("Votre texte, et rien d'autre");
  await expect(journal).toContainText("Aucune adresse IP");
  await expect(journal).toContainText("oui ou non");
});

// La réponse attendue est déjà écrite : valider tient en une touche.
test("should prefill the command line with « oui » on propose", async ({ page }) => {
  const cli = await boot(page);

  await run(cli, "/propose une idée");

  await expect(cli).toHaveValue("oui");
});

// -y vaut consentement : le drapeau a été tapé avec l'idée.
test("should wait for no confirmation on propose -y", async ({ page }) => {
  const cli = await boot(page);

  await run(cli, "/propose -y une idée pressée");

  const journal = page.locator("[data-journal]");

  await expect(journal).toContainText("une idée pressée");
  await expect(journal).not.toContainText("oui ou non");
  await expect(cli, "the command line stays free").toHaveValue("");
});

test("should set no cookie", async ({ page, context }) => {
  const cli = await boot(page);

  await run(cli, "help");
  await run(cli, "/joke");

  expect(await context.cookies()).toEqual([]);
});

// GoatCounter bloqué ou absent ne doit rien casser : le helper est silencieux.
test("should not break the page when the audience measurement is blocked", async ({ page }) => {
  await page.route("**/analytics.brezinben.dpdns.org/**", (route) => {
    return route.abort();
  });

  const cli = await boot(page);

  await run(cli, "/sudo");

  await expect(page.locator("[data-journal]")).toContainText("sudoers");
  await expect(page.locator('[data-pane="main"]')).toBeVisible();
});

// L'adresse copiée est le premier geste d'un recruteur.
test("should copy the address on email", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  const cli = await boot(page);

  await run(cli, "email");

  await expect(page.locator("[data-journal]")).toContainText("copié");
  expect(
    await page.evaluate(() => {
      return navigator.clipboard.readText();
    }),
  ).toMatch(/^[^@\s]+@[^@\s]+$/u);
});

test("should open the mail client on send-mail", async ({ page }) => {
  await spyOpen(page);

  const cli = await boot(page);

  await run(cli, "send-mail");

  await expect
    .poll(() => {
      return opened(page);
    })
    .toEqual([expect.stringMatching(/^mailto:[^@]+%40|^mailto:[^@]+@/u)]);
});

for (const target of ["linkedin", "github"]) {
  test(`should open the ${target} target in a new tab`, async ({ page }) => {
    await spyOpen(page);

    const cli = await boot(page);

    await run(cli, `share ${target}`);

    await expect
      .poll(() => {
        return opened(page);
      })
      .toEqual([expect.stringContaining(target)]);
  });
}

// Le consentement se vérifie sur le réseau. Après « non », aucune requête ne part. Après « oui »,
// une requête part.
for (const [answer, sent] of [
  ["non", 0],
  ["oui", 1],
] as const) {
  test(`should send ${sent} request on « ${answer} »`, async ({ page }) => {
    const counted: Array<string> = [];

    await page.route("**/count.js", (route) => {
      return route.abort();
    });
    await page.route("**/count?**", (route) => {
      counted.push(route.request().url());

      return route.fulfill({ status: 200 });
    });

    const cli = await boot(page);

    await run(cli, "/propose une idée");
    await run(cli, answer);

    await expect(page.locator("[data-journal]")).toContainText(
      sent === 0 ? "rien n'a été envoyé" : "idée envoyée",
    );
    expect(counted).toHaveLength(sent);
  });
}
