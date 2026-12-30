// Essaie des prix : garder 10 h ou plus, réduire la plus longue attente.
import { RECHERCHES } from "../jeu/donnees.js";
import { simuler } from "./simulateur.js";
const dit = (o) => {
  const r = simuler({ ...o, limite: 60 });
  return `${r.heures.toFixed(1)} h / ${r.creux.toFixed(0)} min${r.fini ? "" : " PAS FINI"}`;
};
for (const v2 of [12e6, 16e6])
  for (const agent of [40e6, 55e6])
    for (const v4 of [3e22, 3.8e22]) {
      RECHERCHES.valeur2.prix = v2;
      RECHERCHES.agent.prix = agent;
      RECHERCHES.valeur4.prix = v4;
      console.log(
        v2,
        agent,
        v4,
        "|",
        dit({}),
        "|",
        dit({ clics: 7, secondesPiece: 2 }),
        "|",
        dit({ clics: 2, secondesPiece: 7 }),
      );
    }
