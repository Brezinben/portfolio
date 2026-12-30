// Usine complète dessinée à la main, du routeur au monde. Vérifie sa pose et son débit dans le moteur.
import { writeFileSync } from "node:fs";
import { debit } from "./usine.js";

const plan = [],
  m = (sorte, x, y, r) => plan.push({ sorte, x, y, r });
// Suite de tapis : départ, puis « sens×longueur ». Le dernier tapis garde le dernier sens.
const t = (x, y, ...bouts) => {
  const D = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  for (const [r, n] of bouts)
    for (let k = 0; k < n; k++) {
      m("tapis", x, y, r);
      x += D[r][0];
      y += D[r][1];
    }
};

const paire = (y) => {
  m("puits", 3, y, 1);
  m("puits", 3, y + 2, 1);
  t(5, y + 1, [1, 2]);
  t(5, y + 3, [2, 1], [1, 2]);
  m("decoupeur", 7, y + 1, 1);
};
const idees = (y) => {
  paire(y);
  m("tapis", 9, y + 2, 1);
  m("boussole", 10, y + 1, 1);
  m("tapis", 12, y + 2, 1);
  m("projecteur", 13, y + 1, 1);
};

paire(3);
t(9, 5, [1, 10]);
idees(7);
t(15, 9, [1, 1]);
idees(12);
m("separateur", 15, 14, 1);
t(16, 14, [2, 8], [1, 3]);
m("cerveau", 19, 5, 1);
m("trieur", 21, 6, 1);
t(21, 5, [2, 3], [3, 15], [0, 2]);
m("tapis", 22, 6, 1);
m("agent", 23, 5, 1);
m("puits", 30, 1, 3);
m("tapis", 29, 1, 3);
m("decoupeur", 27, 1, 3);
m("tapis", 26, 1, 3);
m("boussole", 24, 1, 3);
t(23, 1, [3, 1], [0, 4], [1, 1]);
t(25, 6, [0, 11], [3, 2]);
t(15, 15, [0, 5], [1, 10], [2, 2], [3, 2]);
m("maquette", 22, 17, 3);
t(21, 17, [3, 3]);

console.log(
  plan.length,
  "pièces,",
  ((debit(plan, "monde", {}, 600) / 0.125) * 100).toFixed(0),
  "% du débit théorique",
);
writeFileSync(`${import.meta.dirname}/plan-maquette.json`, JSON.stringify(plan));
