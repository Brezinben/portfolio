// Cherche, étape par étape, l'échelle de prix qui place chaque déblocage à l'heure voulue.
import { writeFileSync } from "node:fs";
import { ILES, MACHINES, RECHERCHES } from "../jeu/donnees.js";
import { simuler } from "./simulateur.js";

const GROUPES = [
  {
    but: 0.12,
    jalon: "recherche Des mots en flèches",
    r: ["decoupeur", "separateur", "annoteurs", "boussole"],
    m: ["boussole"],
    i: [],
  },
  {
    but: 0.5,
    jalon: "recherche Faire attention",
    r: ["tapis2", "puits2", "projecteur"],
    m: ["projecteur"],
    i: [1],
  },
  {
    but: 1.3,
    jalon: "recherche Le grand mélange",
    r: ["trieur", "valeur1", "grue", "couches", "cerveau"],
    m: ["cerveau"],
    i: [2],
  },
  {
    but: 3.2,
    jalon: "recherche Des mains au cerveau",
    r: ["relecture", "stagiaire", "tapis3", "valeur2", "agent"],
    m: ["agent"],
    i: [3],
  },
  {
    but: 6,
    jalon: "recherche Jouer au monde",
    r: ["comptable", "confiance", "valeur3", "essaim", "maquette"],
    m: ["maquette"],
    i: [4],
  },
  {
    but: 9.6,
    jalon: "recherche Il te regarde",
    r: ["reve", "valeur4", "oeil"],
    m: ["oeil"],
    i: [],
  },
];
const base = GROUPES.map((g) => ({
  r: g.r.map((k) => RECHERCHES[k].prix),
  m: g.m.map((k) => [MACHINES[k].prix, MACHINES[k].niveau]),
  i: g.i.map((k) => ILES[k].prix),
}));
const rond = (n) => {
  const p = 10 ** Math.floor(Math.log10(n) - 1);
  return Math.round(n / p) * p;
};
const appliquer = (n, f) => {
  const g = GROUPES[n],
    b = base[n];
  g.r.forEach((k, j) => (RECHERCHES[k].prix = rond(b.r[j] * f)));
  g.m.forEach((k, j) => {
    MACHINES[k].prix = rond(b.m[j][0] * f);
    if (b.m[j][1]) MACHINES[k].niveau = rond(b.m[j][1] * f);
  });
  g.i.forEach((k, j) => (ILES[k].prix = rond(b.i[j] * f)));
};
const heure = (jalon, limite) => simuler({ limite }).jalons.find((j) => j[1] === jalon)?.[0] ?? 99;

for (let n = 0; n < GROUPES.length; n++) {
  let bas = -3,
    haut = 15;
  for (let k = 0; k < 9; k++) {
    const milieu = (bas + haut) / 2;
    appliquer(n, 10 ** milieu);
    if (heure(GROUPES[n].jalon, GROUPES[n].but * 1.5) < GROUPES[n].but) bas = milieu;
    else haut = milieu;
  }
  appliquer(n, 10 ** bas);
  console.log(
    GROUPES[n].jalon,
    `×${(10 ** bas).toPrecision(3)}`,
    `${heure(GROUPES[n].jalon, 20).toFixed(2)} h`,
  );
}
simuler({ journal: true, limite: 30 });
for (const o of [{}, { clics: 7, secondesPiece: 2 }, { clics: 2, secondesPiece: 7 }]) {
  const r = simuler({ ...o, limite: 60 });
  console.log(
    JSON.stringify(o),
    r.heures.toFixed(1),
    "h, tours",
    r.tours,
    "creux",
    r.creux.toFixed(0),
    "min, fini",
    r.fini,
  );
}
writeFileSync(
  new URL("./prix.json", import.meta.url).pathname,
  JSON.stringify(
    {
      r: Object.fromEntries(Object.entries(RECHERCHES).map(([k, v]) => [k, v.prix])),
      m: Object.fromEntries(
        Object.entries(MACHINES)
          .filter(([, v]) => v.niveau || v.unique)
          .map(([k, v]) => [k, [v.prix, v.niveau]]),
      ),
      i: ILES.map((v) => v.prix),
    },
    null,
    1,
  ),
);
