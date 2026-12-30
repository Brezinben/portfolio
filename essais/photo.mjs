// node photo.mjs <sortie.png> "<paramètres de vitrine.html>" [instant] : une image de la vitrine, à un instant donné.
// À lancer depuis un clone de main, où Playwright est installé. TAILLE=1400x900 change le cadre.
import { createRequire } from "node:module";
const { chromium } = createRequire(`${process.cwd()}/package.json`)("@playwright/test");
const [sortie, params = "", instant = "0.1"] = process.argv.slice(2),
  [width, height] = (process.env.TAILLE ?? "1400x900").split("x").map(Number);
const b = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width, height } });
p.on("pageerror", (e) => console.log("ERREUR", e.message.slice(0, 600)));
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 600));
});
await p.goto(`${process.env.CROQUIS ?? "http://127.0.0.1:4491"}/jeu/vitrine.html?fige&pixels=1&${params}`);
await p.waitForFunction(() => window.pret || window.erreur, null, { timeout: 50_000 });
const erreur = await p.evaluate((t) => {
  if (window.erreur) return window.erreur;
  // L'île rebondit à son arrivée : elle doit être posée avant la photo.
  window.vitrine.image(4);
  window.vitrine.image(4);
  window.vitrine.image(t);
  return null;
}, Number(instant));
if (erreur) console.log("ERREUR", erreur);
await p.evaluate(() => document.querySelector("nav").remove());
await p.screenshot({ path: sortie });
await b.close();
