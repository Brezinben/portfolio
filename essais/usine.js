// Place et relie une usine complète sur l'île, puis mesure son débit réel dans le moteur.
import { writeFileSync } from "node:fs";
import { COTE, MACHINES } from "../jeu/donnees.js";
import { SENS, avancerPas, creer, ports, poser } from "../jeu/moteur.js";

const CHAINES = {
  boussole: {
    noeuds: { P1: "puits", P2: "puits", D1: "decoupeur", B1: "boussole" },
    liens: [
      ["P1", "D1"],
      ["P2", "D1"],
      ["D1", "B1"],
      ["B1", "coeur"],
    ],
  },
  projecteur: {
    noeuds: {
      P1: "puits",
      P2: "puits",
      P3: "puits",
      P4: "puits",
      D1: "decoupeur",
      D2: "decoupeur",
      B1: "boussole",
      B2: "boussole",
      J1: "projecteur",
      J2: "projecteur",
    },
    liens: [
      ["P1", "D1"],
      ["P2", "D1"],
      ["P3", "D2"],
      ["P4", "D2"],
      ["D1", "B1"],
      ["D2", "B2"],
      ["B1", "J1"],
      ["B2", "J2"],
      ["J1", "coeur"],
      ["J2", "coeur"],
    ],
  },
  cerveau: {
    noeuds: {
      P1: "puits",
      P2: "puits",
      P3: "puits",
      P4: "puits",
      P5: "puits",
      D1: "decoupeur",
      D2: "decoupeur",
      D3: "decoupeur",
      B1: "boussole",
      B2: "boussole",
      J1: "projecteur",
      J2: "projecteur",
      C: "cerveau",
    },
    liens: [
      ["P1", "D1"],
      ["P2", "D1"],
      ["P3", "D2"],
      ["P4", "D2"],
      ["P5", "D3"],
      ["D1", "B1"],
      ["D2", "B2"],
      ["B1", "J1"],
      ["B2", "J2"],
      ["J1", "C"],
      ["J2", "C"],
      ["D3", "C"],
      ["C", "coeur"],
    ],
  },
  maquette: {
    noeuds: {
      P1: "puits",
      P2: "puits",
      P3: "puits",
      P4: "puits",
      P5: "puits",
      P6: "puits",
      D1: "decoupeur",
      D2: "decoupeur",
      D3: "decoupeur",
      S3: "separateur",
      B1: "boussole",
      B2: "boussole",
      B3: "boussole",
      J1: "projecteur",
      J2: "projecteur",
      S2: "separateur",
      C: "cerveau",
      T: "trieur",
      A: "agent",
      M: "maquette",
    },
    liens: [
      ["P1", "D1"],
      ["P2", "D1"],
      ["P3", "D2"],
      ["P4", "D2"],
      ["P5", "D3"],
      ["P6", "D3"],
      ["D1", "B1"],
      ["D2", "B2"],
      ["D3", "S3"],
      ["S3", "C"],
      ["S3", "B3"],
      ["B1", "J1"],
      ["B2", "J2"],
      ["B3", "A"],
      ["J1", "C"],
      ["J2", "S2"],
      ["S2", "C"],
      ["S2", "M"],
      ["C", "T"],
      ["T", "A"],
      ["T", "D3", "cote"],
      ["A", "M"],
      ["M", "coeur"],
    ],
  },
};
CHAINES.agent = structuredClone(CHAINES.maquette);
delete CHAINES.agent.noeuds.M;
delete CHAINES.agent.noeuds.S2;
CHAINES.agent.liens = CHAINES.agent.liens
  .filter((l) => !l.includes("M") && !l.includes("S2"))
  .concat([
    ["J2", "C"],
    ["A", "coeur"],
  ]);
// Avec deux prises par machine, un petit atelier à part pour les vecteurs de l'agent évite un séparateur.
if (process.env.SIMPLE) {
  const c = CHAINES.maquette;
  delete c.noeuds.S3;
  Object.assign(c.noeuds, { P7: "puits", D4: "decoupeur" });
  c.liens = c.liens
    .filter((l) => !l.includes("S3"))
    .concat([
      ["D3", "C"],
      ["P7", "D4"],
      ["D4", "B3"],
    ]);
}

const taille = (sorte) => MACHINES[sorte].n;

const tenter = (nom, rnd, marge) => {
  const { noeuds, liens } = CHAINES[nom],
    g = new Map(),
    k = (x, y) => y * COTE + x,
    places = new Map(),
    milieu = (COTE - 3) / 2;
  const dans = (x, y) => x >= marge && y >= marge && x < COTE - marge && y < COTE - marge;
  const remplir = (id, sorte, x, y, r) => {
    const m = { id, sorte, x, y, r, n: taille(sorte) };
    places.set(id, m);
    for (let j = 0; j < m.n; j++)
      for (let i = 0; i < m.n; i++) g.set(k(x + i, y + j), { machine: m });
  };
  remplir("coeur", "coeur", milieu, milieu, 0);
  // Chaque machine se pose près de ses voisines déjà posées : on part du coeur et on remonte la chaîne.
  const suivant = (id) => liens.filter((l) => l[0] === id && l[2] !== "cote").map((l) => l[1]);
  const reste = new Set(Object.keys(noeuds));
  while (reste.size) {
    const id = [...reste].find((n) => suivant(n).every((s) => places.has(s)));
    const n = taille(noeuds[id]),
      but = suivant(id).map((s) => places.get(s));
    const cx = but.reduce((s, m) => s + m.x, 0) / but.length,
      cy = but.reduce((s, m) => s + m.y, 0) / but.length;
    let ok = false;
    for (let e = 0; e < 60 && !ok; e++) {
      const portee = Number(process.env.ECART ?? 4) + e * 0.14,
        a = rnd() * 6.283,
        x = Math.round(cx + Math.cos(a) * portee),
        y = Math.round(cy + Math.sin(a) * portee);
      let vide = dans(x - 1, y - 1) && dans(x + n, y + n);
      for (let j = -1; j <= n && vide; j++)
        for (let i = -1; i <= n && vide; i++) vide = !g.has(k(x + i, y + j));
      if (!vide) continue;
      const dx = cx - x,
        dy = cy - y,
        r = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 0 : 2;
      remplir(id, noeuds[id], x, y, rnd() < 0.7 ? r : Math.floor(rnd() * 4));
      ok = true;
    }
    if (!ok) return null;
    reste.delete(id);
  }
  // Un lien qui échoue passe en premier à l'essai suivant : les plus difficiles prennent les places libres.
  const ordre = [...liens].sort(() => rnd() - 0.5);
  for (let essai = 0; essai < 40; essai++) {
    const r = relierTout(new Map([...g].map(([c, v]) => [c, v])), places, ordre, dans, k);
    if (Array.isArray(r)) return r;
    ordre.unshift(...ordre.splice(r, 1));
  }
  return null;
};

const relierTout = (g, places, ordre, dans, k) => {
  const prises = new Set();
  for (const [rang, [de, vers, cote]] of ordre.entries()) {
    const m = places.get(de),
      but = places.get(vers),
      departs = [];
    const matiere =
      m.sorte === "trieur"
        ? cote
          ? "donnee"
          : "reponse"
        : m.sorte === "separateur"
          ? { S2: "idee", S3: "morceau" }[de]
          : MACHINES[m.sorte].sort[0];
    for (const { x, y, r, rejet } of ports(m).sorties) {
      if ((m.sorte !== "trieur" || Boolean(rejet) === Boolean(cote)) && !prises.has(k(x, y)))
        departs.push([x, y, r, null]);
    }
    const file = departs,
      venu = new Set();
    let chemin = null;
    while (file.length && !chemin) {
      const noeud = file.shift(),
        [x, y, r] = noeud,
        p = g.get(k(x, y));
      if (p?.machine) {
        if (p.machine !== but || !noeud[3] || (but.sorte !== "coeur" && r !== but.r)) continue;
        chemin = [];
        for (let q = noeud; q; q = q[3]) chemin.unshift(q);
        break;
      }
      // Deux tapis de même matière et de même but se rejoignent : une machine n'a que deux prises.
      if (
        p?.sorte === "tapis" &&
        noeud[3] &&
        p.vers === vers &&
        p.matiere === matiere &&
        r !== (p.r + 2) % 4
      ) {
        chemin = [];
        for (let q = noeud; q; q = q[3]) chemin.unshift(q);
        p.droit = false;
        break;
      }
      if (!dans(x, y) || venu.has(k(x, y) * 4 + r)) continue;
      venu.add(k(x, y) * 4 + r);
      if (!p) {
        for (const s of [0, 1, 2, 3])
          if (s !== (r + 2) % 4) file.push([x + SENS[s][0], y + SENS[s][1], s, noeud]);
      } else if (p.sorte === "tapis" && p.droit && p.r % 2 !== r % 2 && noeud[3])
        file.push([x + SENS[r][0], y + SENS[r][1], r, noeud]);
    }
    if (!chemin) return rang;
    prises.add(k(chemin[0][0], chemin[0][1]));
    for (let i = 0; i < chemin.length - 1; i++) {
      const [x, y, r] = chemin[i],
        s = chemin[i + 1][2],
        p = g.get(k(x, y));
      if (p) p.sorte = "pont";
      else g.set(k(x, y), { sorte: "tapis", x, y, r: s, droit: r === s, vers, matiere });
    }
  }
  const pieces = [...g.values()]
    .filter((p) => p.sorte)
    .map(({ sorte, x, y, r }) => ({ sorte, x, y, r }));
  return [...places.values()]
    .filter((m) => m.id !== "coeur")
    .map(({ sorte, x, y, r }) => ({ sorte, x, y, r }))
    .concat(pieces);
};

export const batir = (plan, options) => {
  const b = creer(COTE, options),
    m = (COTE - 3) / 2;
  poser(b, "coeur", m, m);
  for (const p of plan)
    if (!poser(b, p.sorte, p.x, p.y, p.r))
      throw new Error(`place prise : ${p.sorte} ${p.x},${p.y}`);
  return b;
};

export const debit = (plan, objet, options, secondes = 240) => {
  const b = batir(plan, options);
  let n = 0;
  for (let i = 0; i < 120 * 20; i++) avancerPas(b);
  b.evenements.length = 0;
  for (let i = 0; i < secondes * 20; i++) {
    avancerPas(b);
    for (const e of b.evenements) if (e.type === "mange" && e.o.t === objet && e.o.v) n++;
    b.evenements.length = 0;
  }
  return n / secondes;
};

const THEORIE = { boussole: 1, projecteur: 2 / 3, cerveau: 1 / 3, agent: 1 / 4, maquette: 1 / 8 };
const SORTIE = {
  boussole: "vecteur",
  projecteur: "idee",
  cerveau: "reponse",
  agent: "action",
  maquette: "monde",
};
const MARGE = { boussole: 10, projecteur: 7, cerveau: 6, agent: 3, maquette: 3 };

if (process.argv[1]?.endsWith("usine.js")) {
  const noms = process.argv[2] ? [process.argv[2]] : Object.keys(THEORIE);
  for (const nom of noms) {
    let s = Number(process.env.GRAINE ?? 77);
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    const fin = performance.now() + Number(process.env.DUREE ?? 25_000);
    let mieux = null,
      note = 0,
      taux = 0,
      essais = 0,
      relies = 0;
    while (performance.now() < fin) {
      const plan = tenter(nom, rnd, MARGE[nom]);
      essais++;
      if (!plan) continue;
      relies++;
      const d = debit(plan, SORTIE[nom], {}, 80),
        v = d / THEORIE[nom] - plan.length / 2000;
      if (v > note) {
        mieux = plan;
        note = v;
        taux = d;
      }
    }
    if (process.env.GRAINE && mieux) {
      writeFileSync(`/tmp/plan-${nom}-${process.env.GRAINE}.json`, JSON.stringify(mieux));
    } else if (mieux) {
      taux = debit(mieux, SORTIE[nom], {}, 400);
      writeFileSync(new URL(`./plan-${nom}.json`, import.meta.url).pathname, JSON.stringify(mieux));
    }
    console.log(
      nom,
      `${essais} essais, ${relies} reliés`,
      mieux
        ? `${mieux.length} pièces, ${((taux / THEORIE[nom]) * 100).toFixed(0)} % du débit théorique`
        : "ÉCHEC",
    );
  }
}
