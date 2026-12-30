// Écrit jeu/scenes.js : les états de partie que l'on ouvre avec ?scene=<nom>.
import { readFileSync, writeFileSync } from "node:fs";
const ici = import.meta.dirname,
  plan = (n) => JSON.parse(readFileSync(`${ici}/plan-${n}.json`));
const R = (...ids) => Object.fromEntries(ids.map((i) => [i, 1]));
const DEBUT = ["doigts", "decoupeur", "separateur", "annoteurs", "boussole", "tapis2", "puits2"],
  MI = [...DEBUT, "projecteur", "trieur", "valeur1", "grue", "couches", "cerveau"],
  TOUT = [
    ...MI,
    "relecture",
    "stagiaire",
    "tapis3",
    "valeur2",
    "agent",
    "comptable",
    "confiance",
    "valeur3",
    "essaim",
    "maquette",
  ];
const niv = (n) => ({
  puits: n,
  decoupeur: n - 1,
  boussole: n - 2,
  projecteur: Math.max(0, n - 4),
  cerveau: Math.max(0, n - 7),
  agent: Math.max(0, n - 10),
  maquette: Math.max(0, n - 12),
  oeil: 0,
});
const SCENES = {
  debut: { etat: { tokens: 19, total: 19, clics: 16 }, plan: null, s: 1 },
  milieu: {
    etat: {
      tokens: 21_400,
      total: 2e5,
      clics: 400,
      ile: 1,
      recherches: R(...DEBUT, "projecteur", "trieur"),
      niveaux: niv(9),
    },
    plan: "projecteur",
    s: 60,
  },
  usine: {
    zoom: 21,
    etat: {
      tokens: 8.2e11,
      total: 4e12,
      clics: 900,
      ile: 4,
      poidsTotal: 41,
      poids: 6,
      permanents: R("instinct", "plans", "muscle"),
      recherches: R(...TOUT),
      epreuves: R("non", "et", "ou", "xor", "memoire"),
      niveaux: niv(22),
    },
    plan: "maquette",
    s: 150,
  },
  jour: { de: "usine", nuit: false },
  fleches: { de: "usine", fleches: true },
  pres: { de: "usine", nuit: true, zoom: 13 },
  recherche: { de: "milieu", panneau: "recherche" },
  poids: { de: "usine", panneau: "poids", nuit: true },
  epreuves: { de: "usine", panneau: "epreuves" },
  options: { de: "milieu", panneau: "options" },
  circuit: { de: "usine", epreuve: "xor" },
  regle110: { de: "usine", epreuve: "regle110", nuit: true },
  poser: { de: "milieu", outil: "grue" },
  fiche: { de: "usine", fiche: "cerveau" },
};
const plans = Object.fromEntries(["projecteur", "cerveau", "maquette"].map((n) => [n, plan(n)]));
const resolues = Object.fromEntries(
  Object.entries(SCENES).map(([k, v]) => {
    const { de, ...r } = { ...SCENES[v.de], ...v };
    return [k, r];
  }),
);
writeFileSync(
  `${ici}/../jeu/scenes.js`,
  `const PLANS = ${JSON.stringify(plans)};
const SCENES = ${JSON.stringify(resolues)};
export const installer = (j, nom) => {
  const v = SCENES[nom]; if (!v) return;
  j.reglages.nuit = v.nuit ?? true; j.reglages.fleches = Boolean(v.fleches); j.appliquer(); j.charger(v.etat, PLANS[v.plan] ?? []); j.avancer(v.s);
  if (v.epreuve) { j.entrerEpreuve(v.epreuve); j.montrerSolution(); j.lancerEssai(); j.avancer(v.epreuve === "xor" ? 9 : 16); }
  if (v.zoom) j.rendu.vue.vl = v.zoom;
  if (v.outil) { j.prendre(v.outil); j.viser(innerWidth * 0.4, innerHeight * 0.7); }
  if (v.panneau) j.ouvrir(v.panneau);
  if (v.fiche) setTimeout(() => j.ouvrirFiche([...j.ile.choses.values()].find((c) => c.sorte === v.fiche)), 900);
};
`,
);
