// node film.mjs <dossier> <modèle>… : joue le geste de chaque modèle et range ses images en planche.
// À lancer depuis un clone de main, où Playwright est installé. IPS=12 par défaut, FINESSE=fin.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(`${process.cwd()}/package.json`)("@playwright/test");
const [dossier, ...modeles] = process.argv.slice(2),
  ips = Number(process.env.IPS ?? 12),
  cote = Number(process.env.COTE ?? 300);
mkdirSync(dossier, { recursive: true });
const b = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: cote, height: cote } });
p.on("pageerror", (e) => console.log("ERREUR", e.message.slice(0, 600)));
await p.goto(
  `${process.env.CROQUIS ?? "http://127.0.0.1:4491"}/jeu/vitrine.html?fige&pixels=1&finesse=${process.env.FINESSE ?? "fin"}`,
);
await p.waitForFunction(() => window.pret || window.erreur, null, { timeout: 50_000 });
for (const nom of modeles) {
  const images = await p.evaluate(
    ({ nom, ips }) => {
      const { rendu, b, image } = window.vitrine;
      const c = [...b.choses.values()].find((q) => q.sorte === nom);
      Object.assign(rendu.vue, { vl: c.n + 1.6, vx: c.x + c.n / 2 - 0.35, vz: c.y + c.n / 2 - 0.35 });
      Object.assign(rendu.vue, { x: rendu.vue.vx, z: rendu.vue.vz, large: rendu.vue.vl });
      document.querySelector("nav").hidden = true;
      const duree = rendu.dureeGeste(nom),
        toile = document.querySelector("#toile"),
        sorties = [];
      image(4); // la pièce naît ici, puis finit de rebondir
      image(4);
      for (let t = 0; t <= duree + 0.001; t += 1 / ips) {
        rendu.forcer(c.id, Math.min(t, duree));
        image(0);
        sorties.push(toile.toDataURL("image/png"));
      }
      rendu.forcer(null);
      return sorties;
    },
    { nom, ips },
  );
  for (const [i, u] of images.entries())
    writeFileSync(`${dossier}/${nom}-${String(i).padStart(3, "0")}.png`, Buffer.from(u.split(",")[1], "base64"));
  console.log(nom, images.length, "images");
}
await b.close();
