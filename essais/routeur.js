// Place et relie un circuit logique sur la grille du jeu. Sert aux solutions montrées et aux preuves.
import { EPREUVES, LONGUEUR_EPREUVE, TAILLE_EPREUVE } from "../jeu/donnees.js";
import { SENS, attendu, avancerPas, creer, graine, poser } from "../jeu/moteur.js";

// Une ligne = [nom, porte, entrées…]. `sortie` nomme le signal que le juge lit.
export const CIRCUITS = {
  non: { portes: [["x", "nand", "A", "A"]], sortie: "x" },
  et: {
    portes: [
      ["x", "nand", "A", "B"],
      ["y", "non", "x"],
    ],
    sortie: "y",
  },
  ou: {
    portes: [
      ["a", "non", "A"],
      ["b", "non", "B"],
      ["x", "nand", "a", "b"],
    ],
    sortie: "x",
  },
  xor: {
    portes: [
      ["n", "nand", "A", "B"],
      ["p", "nand", "A", "n"],
      ["q", "nand", "n", "B"],
      ["x", "nand", "p", "q"],
    ],
    sortie: "x",
  },
  memoire: {
    portes: [
      ["m", "memoire", "A"],
      ["n", "nand", "A", "m"],
      ["p", "nand", "A", "n"],
      ["q", "nand", "n", "m"],
      ["x", "nand", "p", "q"],
    ],
    sortie: "x",
  },
  parite: {
    portes: [
      ["m", "memoire", "x"],
      ["n", "nand", "A", "m"],
      ["p", "nand", "A", "n"],
      ["q", "nand", "n", "m"],
      ["x", "nand", "p", "q"],
    ],
    sortie: "x",
  },
  regle110: {
    portes: [
      ["c", "memoire", "A"],
      ["g", "memoire", "c"],
      ["nd", "non", "A"],
      ["nc", "non", "c"],
      ["o", "nand", "nd", "nc"],
      ["a", "nand", "A", "c"],
      ["na", "non", "a"],
      ["b", "nand", "na", "g"],
      ["z", "nand", "o", "b"],
      ["x", "non", "z"],
    ],
    sortie: "x",
  },
};

const hasard = (s) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 2 ** 24;

const relier = (pieces, L, H, depart, but) => {
  // depart : { x, y, r } case devant la sortie et sens d'arrivée ; but : { x, y, r[] } pièce visée et sens d'entrée permis.
  const cle = (x, y, r) => (y * L + x) * 4 + r,
    venu = new Map(),
    file = [[depart.x, depart.y, depart.r, null]];
  while (file.length) {
    const noeud = file.shift(),
      [x, y, r] = noeud;
    if (x === but.x && y === but.y) {
      if (!but.r.includes(r)) continue;
      const chemin = [];
      for (let n = noeud[3]; n; n = n[3]) chemin.unshift(n);
      chemin.push(noeud);
      return chemin;
    }
    if (x < 0 || y < 0 || x >= L || y >= H || venu.has(cle(x, y, r))) continue;
    venu.set(cle(x, y, r), 1);
    const p = pieces.get(y * L + x);
    if (!p) {
      for (const s of [0, 1, 2, 3])
        if (s !== (r + 2) % 4) file.push([x + SENS[s][0], y + SENS[s][1], s, noeud]);
    } else if (p.sorte === "tapis" && p.droit && p.r % 2 !== r % 2)
      file.push([x + SENS[r][0], y + SENS[r][1], r, noeud]);
  }
  return null;
};

export const tenter = (nom, rnd) => {
  const e = EPREUVES[nom],
    { portes, sortie } = CIRCUITS[nom],
    [L, H] = e.taille ?? TAILLE_EPREUVE;
  const pieces = new Map(),
    lieux = new Map(),
    mettre = (x, y, p) => pieces.set(y * L + x, { x, y, ...p });
  e.entrees.forEach((s, i) => {
    const y = e.entrees.length === 1 ? H >> 1 : i ? H - 3 : 2;
    mettre(0, y, { sorte: "source", r: 1, fixe: true });
    lieux.set(s, { x: 0, y, r: 1 });
  });
  mettre(L - 1, H >> 1, { sorte: "cible", r: 1, fixe: true });
  const usages = new Map();
  const usage = (s, u) => usages.set(s, [...(usages.get(s) ?? []), u]);
  const libre = (x, y) => {
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) if (pieces.has((y + j) * L + x + i)) return false;
    return true;
  };
  portes.forEach(([id, sorte, ...entrees], k) => {
    let x,
      y,
      n = 0;
    do {
      x = Math.min(
        L - 3,
        Math.max(2, Math.round(2 + ((L - 5) * (k + 0.7)) / portes.length + (rnd() - 0.5) * 5)),
      );
      y = 1 + Math.floor(rnd() * (H - 2));
    } while (!libre(x, y) && n++ < 40);
    const r = [1, 1, 1, 0, 2][Math.floor(rnd() * 5)];
    mettre(x, y, { sorte, r });
    lieux.set(id, { x, y, r });
    if (sorte === "nand") {
      const [i, j] = rnd() < 0.5 ? entrees : [entrees[1], entrees[0]];
      usage(i, { x, y, r: [(r + 3) % 4] });
      usage(j, { x, y, r: [(r + 1) % 4] });
    } else usage(entrees[0], { x, y, r: [r] });
  });
  usage(sortie, { x: L - 1, y: H >> 1, r: [1] });
  const liens = [];
  for (const [s, buts] of usages) {
    const { x, y, r } = lieux.get(s),
      dx = SENS[r][0],
      dy = SENS[r][1];
    if (buts.length === 1) {
      liens.push([{ x: x + dx, y: y + dy, r }, buts[0]]);
      continue;
    }
    if (pieces.has((y + dy) * L + x + dx)) return null;
    mettre(x + dx, y + dy, { sorte: "copieur", r });
    const sens = [r, (r + 1) % 4, (r + 3) % 4].sort(() => rnd() - 0.5);
    buts.forEach((b, i) => {
      const q = sens[i];
      liens.push([{ x: x + dx + SENS[q][0], y: y + dy + SENS[q][1], r: q }, b]);
    });
  }
  liens.sort(() => rnd() - 0.5);
  for (const [depart, but] of liens) {
    const chemin = relier(pieces, L, H, depart, but);
    if (!chemin) return null;
    for (let i = 0; i < chemin.length - 1; i++) {
      const [x, y, r] = chemin[i],
        s = chemin[i + 1][2],
        p = pieces.get(y * L + x);
      if (p) p.sorte = "pont";
      else mettre(x, y, { sorte: "tapis", r: s, droit: r === s });
    }
  }
  return [...pieces.values()].map(({ sorte, x, y, r }) => ({ sorte, x, y, r }));
};

export const jouer = (nom, plan, longueur = LONGUEUR_EPREUVE, n = 7) => {
  const e = EPREUVES[nom],
    [L, H] = e.taille ?? TAILLE_EPREUVE,
    b = creer(L, { libre: (_, y) => y < H, tapis: 4 });
  const suites = e.entrees.map((_, i) => graine(n + i, longueur));
  const sources = plan.filter((p) => p.sorte === "source").sort((p, q) => p.y - q.y);
  let cible;
  for (const p of plan) {
    const c = poser(
      b,
      p.sorte,
      p.x,
      p.y,
      p.r,
      p.sorte === "source" ? { suite: suites[sources.indexOf(p)] } : {},
    );
    if (!c) return { ok: false };
    if (p.sorte === "cible") cible = c;
  }
  const voulu = attendu(e, suites);
  // Un juge sans nouveau bit pendant 400 pas signale un circuit bloqué.
  for (let vus = 0, dernier = 0; cible.recus.length < longueur && b.pas - dernier < 400;) {
    avancerPas(b);
    if (cible.recus.length > vus) {
      if (cible.recus[vus] !== voulu[vus]) break;
      vus++;
      dernier = b.pas;
    }
  }
  return {
    ok: cible.recus.length >= longueur && voulu.every((v, i) => v === cible.recus[i]),
    recus: cible.recus,
    voulu,
    pas: b.pas,
  };
};

export const resoudre = (nom, duree = 6_000) => {
  const rnd = hasard(nom.length * 7919 + 17),
    fin = performance.now() + duree;
  let mieux = null,
    essais = 0,
    relies = 0;
  while (performance.now() < fin) {
    const plan = tenter(nom, rnd);
    essais++;
    if (plan) relies++;
    if (
      !plan ||
      (mieux && plan.length >= mieux.length) ||
      !jouer(nom, plan).ok ||
      !jouer(nom, plan, 40, 91).ok
    )
      continue;
    mieux = plan;
  }
  console.log(
    nom,
    `${essais} essais, ${relies} reliés,`,
    mieux ? `${mieux.length} pièces` : "ÉCHEC",
  );
  return mieux;
};

if (import.meta.main) {
  const solutions = {};
  for (const nom of Object.keys(CIRCUITS))
    solutions[nom] = resoudre(nom, nom === "regle110" ? 25_000 : 5_000);
  await Bun.write(
    new URL("../jeu/solutions.js", import.meta.url).pathname,
    `// Écrit par essais/routeur.js : chaque plan a passé son épreuve dans le moteur.\nexport const SOLUTIONS = ${JSON.stringify(solutions)};\n`,
  );
}
