// Joue les vrais gestes de souris et vérifie leur effet sur la partie.
import { createRequire } from "node:module";
const { chromium } = createRequire(`${process.cwd()}/package.json`)("@playwright/test");
const b = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
p.setDefaultTimeout(20000);
p.on("pageerror", (e) => console.log("ERREUR", e.message.slice(0, 400)));
await p.goto(`${process.env.CROQUIS ?? "http://127.0.0.1:4491"}/jeu/index.html?fixe`);
await p.waitForFunction(() => window.jeuPret, null, { timeout: 40000 });
// Le rendu logiciel est lent : la partie garde sa boucle, mais sans dessiner la 3D.
await p.evaluate(() => {
  const j = window.jeu;
  j.reglages.belle = false;
  j.appliquer();
  j.S.tokens = 5000;
  j.image(3);
  j.rendu.moteur.render = () => {};
  j.rendu.moteur.shadowMap.enabled = false;
});
const lieu = (x, y) => p.evaluate(([x, y]) => window.jeu.rendu.ecran(x + 0.5, 0, y + 0.5), [x, y]);
const etat = () =>
  p.evaluate(() => ({
    clics: window.jeu.S.clics,
    choses: [...window.jeu.ile.choses.values()]
      .filter((c) => c.sorte !== "coeur")
      .map((c) => `${c.sorte}@${c.x},${c.y}r${c.r}`),
  }));
const glisser = async (de, vers) => {
  await p.mouse.move(...(await lieu(...de)));
  await p.mouse.down();
  await p.mouse.move(...(await lieu(...vers)), { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(60);
};
const dire = (nom, ok, e) => console.log(ok ? "ok   " : "RATÉ ", nom, ok ? "" : JSON.stringify(e));
let e = await etat();
await p.mouse.move(...(await p.evaluate(() => window.jeu.rendu.ecran(17.5, 1.2, 17.5))));
await p.mouse.down();
await p.waitForTimeout(1600);
await p.mouse.up();
let f = await etat();
dire(
  `maintenir le clic nourrit le Modèle en continu (${f.clics - e.clics} bouchées)`,
  f.clics - e.clics >= 4,
  f,
);
await p.evaluate(() => window.jeu.prendre("puits"));
await p.keyboard.press("r").catch(() => {});
await p.evaluate(() => window.jeu.prendre("puits"));
await p.mouse.move(...(await lieu(12.5, 20.5)));
await p.mouse.down();
await p.mouse.up();
await p.waitForTimeout(60);
f = await etat();
dire("poser un routeur d'un clic", f.choses.length === 1, f);
await p.keyboard.press("Escape");
const c = await p.evaluate(() => {
  const c = [...window.jeu.ile.choses.values()].find((c) => c.sorte === "puits");
  return { x: c.x, y: c.y, r: c.r };
});
const bec = [
  [c.x, c.y + 2],
  [c.x + 2, c.y + 1],
  [c.x + 1, c.y - 1],
  [c.x - 1, c.y],
][c.r];
await glisser(bec, [17, 17]);
f = await etat();
dire(
  "tirer depuis le bec pose un tapis jusqu'au Modèle",
  f.choses.some((s) => s.startsWith("tapis")),
  f,
);
await p.evaluate(() => window.jeu.avancer(20));
dire(
  "les données arrivent au Modèle",
  await p.evaluate(() => window.jeu.ile.choses.get(1).recus > 0),
  f,
);
await glisser([c.x, c.y], [11, 13]);
f = await etat();
dire(
  "tirer une machine la déplace",
  f.choses.some((s) => s.startsWith("puits")) &&
    !f.choses.some((s) => s.startsWith(`puits@${c.x},${c.y}r`)),
  f,
);
const n = f.choses.length;
await p.evaluate(() => window.jeu.prendre("retirer"));
const tp = f.choses
  .filter((s) => s.startsWith("tapis"))
  .map((s) =>
    s
      .match(/@(\d+),(\d+)/)
      .slice(1)
      .map(Number),
  );
if (tp.length > 1) {
  await glisser(tp[0], tp.at(-1));
  f = await etat();
  dire(`retirer en glissant (${n - f.choses.length} pièces)`, f.choses.length < n, f);
}
await p.evaluate(() => window.jeu.prendre("puits"));
await p.keyboard.press("Escape");
const porte = (await etat()).choses.length;
await p.mouse.move(...(await lieu(22.5, 24.5)));
await p.mouse.down();
await p.mouse.up();
await p.waitForTimeout(60);
dire("Échap repose la pièce en main", (await etat()).choses.length === porte, porte);
await b.close();
