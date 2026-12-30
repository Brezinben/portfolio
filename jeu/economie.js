// Règles d'argent du jeu : pures, partagées par le jeu et par le simulateur d'équilibrage.
import {
  EPREUVES,
  FAUX_DEPART,
  ILES,
  MACHINES,
  OBJETS,
  POIDS,
  PRODUCTION,
  RECHERCHES,
  bonusPoids,
  poidsGagnes,
} from "./donnees.js";

export const partie = () => ({
  tokens: 0,
  cumul: 0,
  total: 0,
  clics: 0,
  ile: 0,
  confiance: 1,
  mondes: 0,
  tours: 0,
  temps: 0,
  fin: null,
  niveaux: Object.fromEntries(PRODUCTION.map((m) => [m, 0])),
  recherches: {},
  poids: 0,
  poidsTotal: 0,
  permanents: {},
  epreuves: {},
});

const BASE = new Set(["puits", "decoupeur", "boussole", "projecteur"]),
  HAUT = new Set(["cerveau", "agent"]);

export const effets = (S) => {
  const e = {
    clic: 1,
    part: 0,
    valeur: bonusPoids(S.poidsTotal),
    tapis: 1,
    faux: FAUX_DEPART,
    auto: 0,
    confiance: 1,
    achete: false,
    reve: false,
    plans: false,
    depart: 0,
    hausse: 1,
    ileGardee: 0,
    garde: 0,
    sieste: 8,
    machines: { tout: 1, base: 1, haut: 1 },
    ouvert: new Set(["tapis", "puits"]),
  };
  for (const [arbre, pris] of [
    [RECHERCHES, S.recherches],
    [POIDS, S.permanents],
  ])
    for (const id of Object.keys(pris)) {
      const r = arbre[id];
      if (r.clic) e.clic *= r.clic;
      if (r.part) e.part += r.part;
      if (r.valeur) e.valeur *= r.valeur;
      if (r.tapis) e.tapis *= r.tapis;
      if (r.faux) e.faux = r.faux;
      if (r.auto) e.auto += r.auto;
      if (r.confiance) e.confiance = r.confiance;
      if (r.vite) e.machines[r.vite[0]] = (e.machines[r.vite[0]] ?? 1) * r.vite[1];
      if (r.rabais) e.hausse = r.rabais;
      if (r.depart) e.depart = r.depart;
      if (r.ile) e.ileGardee = r.ile;
      if (r.garde) e.garde = Math.max(e.garde, r.garde);
      if (r.sieste) e.sieste = r.sieste;
      for (const cle of ["achete", "reve", "plans"]) if (r[cle]) e[cle] = true;
      for (const m of r.ouvre ?? []) e.ouvert.add(m);
    }
  for (const id of Object.keys(S.epreuves)) e.valeur *= EPREUVES[id].gain;
  if (S.permanents.doute) e.faux *= 2;
  return e;
};

export const vitesse = (e, sorte) =>
  e.machines.tout *
  (e.machines[sorte] ?? 1) *
  (BASE.has(sorte) ? e.machines.base : HAUT.has(sorte) ? e.machines.haut : 1);

// La qualité d'une machine profite à tout ce que l'on fabrique ensuite avec son objet.
export const qualite = (niveau) => 1.03 ** niveau * 1.25 ** Math.floor(niveau / 10);
const FABRIQUE = { donnee: 0, morceau: 1, vecteur: 2, idee: 3, reponse: 4, action: 5, monde: 6 };

export const valeur = (S, e, objet) => {
  let v = OBJETS[objet].valeur * e.valeur * (0.5 + S.confiance) ** e.confiance;
  for (let k = 0; k <= FABRIQUE[objet]; k++) v *= qualite(S.niveaux[PRODUCTION[k]]);
  return v;
};

export const valeurClic = (S, e, revenu) => e.clic * e.valeur + e.part * revenu;
export const prixMachine = (e, sorte, posees) =>
  Math.ceil(MACHINES[sorte].prix * (1 + (MACHINES[sorte].hausse - 1) * e.hausse) ** posees);
export const prixNiveau = (S, sorte, plus = 0) =>
  Math.ceil(MACHINES[sorte].niveau * 1.75 ** (S.niveaux[sorte] + plus));

export const etatRecherche = (S, id, arbre = RECHERCHES) => {
  const pris = arbre === RECHERCHES ? S.recherches : S.permanents,
    r = arbre[id];
  if (pris[id]) return "prise";
  if (r.apres?.some((a) => !pris[a])) return "cachee";
  if (r.epreuve && !S.epreuves[r.epreuve]) return "epreuve";
  return (arbre === RECHERCHES ? S.tokens : S.poids) >= r.prix ? "prete" : "chere";
};

export const prochainPoids = (S) => Math.max(0, poidsGagnes(S.total) - S.poidsTotal);

export const reentrainer = (S) => {
  const gain = prochainPoids(S);
  S.poids += gain;
  S.poidsTotal += gain;
  S.tours++;
  repartir(S);
  return gain;
};

export const repartir = (S) => {
  const e = effets(S);
  S.tokens = e.depart;
  S.cumul = 0;
  S.confiance = 1;
  S.mondes = 0;
  S.ile = Math.min(ILES.length - 1, e.ileGardee);
  for (const m of PRODUCTION) S.niveaux[m] = 0;
  S.recherches = Object.fromEntries(
    Object.keys(S.recherches)
      .filter((id) => RECHERCHES[id].y <= e.garde && e.garde)
      .map((id) => [id, 1]),
  );
};

const UNITES = ["", "k", "M", "Md", "B", "Bd", "T", "Td", "Q", "Qd"];
export const court = (n) => {
  if (n < 1_000) return n < 10 && n % 1 ? n.toFixed(1).replace(".", ",") : String(Math.floor(n));
  let k = 0;
  while (n >= 1_000 && k < UNITES.length - 1) {
    n /= 1_000;
    k++;
  }
  return `${n >= 100 ? Math.floor(n) : (Math.floor(n * 10) / 10).toString().replace(".", ",")} ${UNITES[k]}`;
};
