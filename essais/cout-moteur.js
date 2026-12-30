// Coût d'un pas du moteur, pour l'usine complète puis pour une île pleine de tapis.
import { readFileSync } from "node:fs";
import { avancerPas, creer, poser } from "../jeu/moteur.js";
import { batir } from "./usine.js";
const mesurer = (nom, b) => {
  for (let k = 0; k < 4000; k++) {
    avancerPas(b);
    b.evenements.length = 0;
  }
  const t = [];
  for (let k = 0; k < 6000; k++) {
    const a = performance.now();
    avancerPas(b);
    t.push(performance.now() - a);
    b.evenements.length = 0;
  }
  t.sort((x, y) => x - y);
  console.log(
    nom,
    `${b.choses.size} pièces, médiane ${(t[3000] * 1000).toFixed(0)} µs, p95 ${(t[5700] * 1000).toFixed(0)} µs`,
  );
};
mesurer(
  "usine complète :",
  batir(JSON.parse(readFileSync(`${import.meta.dirname}/plan-maquette.json`))),
);
const plein = creer(35);
for (let y = 0; y < 34; y += 2) {
  for (let x = 0; x < 34; x++) {
    poser(plein, "tapis", x, y, 1);
    poser(plein, "tapis", x + 1, y + 1, 3);
  }
  poser(plein, "tapis", 34, y, 0);
  poser(plein, "tapis", 0, y + 1, 2);
}
let n = 0;
for (const c of plein.choses.values()) if (n++ % 2) c.objet = { t: "donnee", v: true };
mesurer("île pleine :", plein);
