// Joue une partie entière avec les règles du jeu et des débits mesurés dans le moteur (usine.js).
import { ILES, MACHINES, MONDES_FIN, POIDS, PRODUCTION, RECHERCHES } from "../jeu/donnees.js";
import * as eco from "../jeu/economie.js";

// Une ligne = l'usine de référence d'une étape : machines, débit mesuré, cases, pièces à poser.
const LIGNES = [
  { objet: "donnee", exige: "puits", machines: { puits: 1 }, debit: 0.5, cases: 7, pieces: 4 },
  {
    objet: "morceau",
    exige: "decoupeur",
    machines: { puits: 2, decoupeur: 1 },
    debit: 1.8,
    cases: 18,
    pieces: 9,
  },
  {
    objet: "vecteur",
    exige: "boussole",
    machines: { puits: 2, decoupeur: 1, boussole: 1 },
    debit: 0.9,
    cases: 22,
    pieces: 10,
  },
  {
    objet: "idee",
    exige: "projecteur",
    machines: { puits: 4, decoupeur: 2, boussole: 2, projecteur: 2 },
    debit: 0.61,
    cases: 85,
    pieces: 48,
  },
  {
    objet: "reponse",
    exige: "cerveau",
    machines: { puits: 5, decoupeur: 3, boussole: 2, projecteur: 2, cerveau: 1 },
    debit: 0.5,
    cases: 100,
    pieces: 56,
  },
  {
    objet: "action",
    exige: "agent",
    machines: { puits: 6, decoupeur: 3, boussole: 3, projecteur: 2, cerveau: 1, agent: 1 },
    debit: 0.25,
    cases: 150,
    pieces: 103,
  },
  {
    objet: "monde",
    exige: "maquette",
    machines: {
      puits: 6,
      decoupeur: 3,
      boussole: 3,
      projecteur: 2,
      cerveau: 1,
      agent: 1,
      maquette: 1,
    },
    debit: 0.125,
    cases: 190,
    pieces: 126,
  },
];

export const simuler = ({ clics = 4, secondesPiece = 4, journal = false, limite = 60 } = {}) => {
  const S = eco.partie();
  let t = 0,
    occupe = 0,
    ligne = -1,
    lignes = 0,
    tour = 0,
    connues = new Set(),
    attente = 0;
  const jalons = [],
    attentes = [];
  const noter = (quoi) => {
    attentes.push(t - attente);
    attente = t;
    jalons.push([t / 3600, quoi]);
    if (journal)
      console.log(
        `${String(Math.floor(t / 3600)).padStart(3)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}  ${quoi}`,
      );
  };
  while (t < limite * 3600) {
    t += 1;
    const e = eco.effets(S),
      l = LIGNES[ligne];
    const rapide = l
      ? Math.min(...Object.keys(l.machines).map((m) => eco.vitesse(e, m)), e.tapis * 2.5)
      : 0;
    const vraies = l && ["reponse", "action", "monde"].includes(l.objet) ? 1 - 1 / e.faux : 1;
    const revenu = l ? lignes * l.debit * rapide * vraies * eco.valeur(S, e, l.objet) : 0;
    const cadence = (t < 900 || ligne < 2 ? clics : 0.3) + e.auto,
      gain = revenu + cadence * eco.valeurClic(S, e, revenu);
    S.tokens += gain;
    S.cumul += gain;
    S.total += gain;
    if (e.ouvert.has("oeil") && ligne === 6 && !S.oeil && S.tokens >= MACHINES.oeil.prix) {
      S.tokens -= MACHINES.oeil.prix;
      S.oeil = true;
    }
    if (S.oeil) {
      S.mondes += lignes * l.debit * rapide * vraies;
      if (S.mondes >= MONDES_FIN) {
        noter("FIN : le Grand Œil est nourri");
        break;
      }
    }
    if (occupe > 0) {
      occupe -= 1;
      continue;
    }

    // 1. Le joueur bâtit la meilleure ligne possible, ou en ajoute une.
    const cote = ILES[S.ile].cote,
      place = (n) => Math.floor(((cote * cote - 9) * 0.5) / LIGNES[n].cases);
    const prixLigne = (n, deja) =>
      Object.entries(LIGNES[n].machines).reduce((s, [m, q]) => {
        for (let k = 0; k < q; k++) s += eco.prixMachine(e, m, deja * q + k);
        return s;
      }, LIGNES[n].pieces * 2);
    let agi = false;
    for (let n = LIGNES.length - 1; n > ligne; n--) {
      if (!e.ouvert.has(LIGNES[n].exige) || place(n) < 1) continue;
      const prix = prixLigne(n, 0) * (ligne >= 0 ? 0.6 : 1); // les machines déjà posées se revendent au prix d'achat
      const apres =
          LIGNES[n].debit * eco.valeur(S, e, LIGNES[n].objet) * (n >= 4 ? 1 - 1 / e.faux : 1),
        avant = l ? lignes * l.debit * eco.valeur(S, e, l.objet) * vraies : 0;
      if (S.tokens < prix || apres < avant) continue;
      S.tokens -= prix;
      ligne = n;
      lignes = 1;
      agi = true;
      occupe =
        e.plans && connues.has(n)
          ? 5
          : LIGNES[n].pieces * secondesPiece * (connues.has(n) ? 0.5 : 1);
      if (!connues.has(n)) noter(`première ligne : ${LIGNES[n].objet}`);
      connues.add(n);
      break;
    }
    if (agi) continue;
    if (ligne >= 0 && lignes < place(ligne)) {
      const prix = prixLigne(ligne, lignes),
        plus = revenu / lignes;
      if (S.tokens >= prix && prix / plus < 1_200) {
        S.tokens -= prix;
        lignes++;
        occupe = e.plans ? 3 : LIGNES[ligne].pieces * secondesPiece * 0.4;
        continue;
      }
    }
    // 2. Recherches et épreuves.
    for (const id of Object.keys(RECHERCHES).sort(
      (a, b) => RECHERCHES[a].prix - RECHERCHES[b].prix,
    )) {
      let etat = eco.etatRecherche(S, id);
      if (etat === "epreuve" && S.tokens >= RECHERCHES[id].prix) {
        S.epreuves[RECHERCHES[id].epreuve] = 1;
        occupe = 480;
        noter(`épreuve ${RECHERCHES[id].epreuve}`);
        agi = true;
        break;
      }
      if (etat !== "prete") continue;
      S.tokens -= RECHERCHES[id].prix;
      S.recherches[id] = 1;
      agi = true;
      if (tour === 0 || !S[`vu_${id}`]) noter(`recherche ${RECHERCHES[id].nom}`);
      S[`vu_${id}`] = 1;
      break;
    }
    if (agi) continue;
    // 3. L'île.
    const ile = ILES[S.ile + 1];
    if (ile && S.tokens >= ile.prix) {
      S.tokens -= ile.prix;
      S.ile++;
      noter(`île ${ile.cote}`);
      continue;
    }
    // 4. Les niveaux qui se remboursent en moins de cinq minutes.
    if (l)
      for (const m of Object.keys(l.machines)) {
        const prix = eco.prixNiveau(S, m),
          plus = revenu * (eco.qualite(S.niveaux[m] + 1) / eco.qualite(S.niveaux[m]) - 1);
        if (prix <= S.tokens && prix / plus < 300) {
          S.tokens -= prix;
          S.niveaux[m]++;
          agi = true;
        }
      }
    if (agi) continue;
    // 5. Réentraîner quand le gain compte et que la partie ralentit.
    const poids = eco.prochainPoids(S);
    if (poids >= Math.max(3, S.poidsTotal * 0.5) && t - attente > 600) {
      eco.reentrainer(S);
      tour++;
      for (let encore = true; encore;) {
        encore = false;
        for (const id of Object.keys(POIDS).sort((a, b) => POIDS[a].prix - POIDS[b].prix))
          if (eco.etatRecherche(S, id, POIDS) === "prete") {
            S.poids -= POIDS[id].prix;
            S.permanents[id] = 1;
            encore = true;
          }
      }
      ligne = -1;
      lignes = 0;
      occupe = 60;
      S.oeil = false;
      noter(`réentraînement ${tour} : +${poids} poids (${S.poidsTotal} en tout)`);
    }
  }
  return {
    heures: t / 3600,
    tours: tour,
    jalons,
    creux: Math.max(...attentes) / 60,
    fini: S.mondes >= MONDES_FIN,
    S,
  };
};

if (process.argv[1]?.endsWith("simulateur.js")) {
  const r = simuler({ journal: true });
  console.log({ heures: r.heures, tours: r.tours, creuxMinutes: r.creux, fini: r.fini });
  for (const [nom, o] of Object.entries({
    expert: { clics: 7, secondesPiece: 2 },
    tranquille: { clics: 2, secondesPiece: 7 },
  })) {
    const q = simuler(o);
    console.log(nom, q.heures.toFixed(1), "h", q.tours, "tours", q.fini);
  }
}
