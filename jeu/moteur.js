// Moteur du plateau : pur, à pas fixes, sans DOM ni hasard. Le même état donne toujours la même suite.
import { FAUX_DEPART, MACHINES, PORTEE_GRUE, TICK } from "./donnees.js";

// Sens 0 = +Z, puis quart de tour vers +X : la rotation Y du rendu vaut sens × 90°.
export const SENS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const VITESSE_TAPIS = 2; // cases par seconde
const CHARGE_GRUE = 4;

export const creer = (cote, options = {}) => ({
  cote,
  cases: Array(cote * cote).fill(null),
  choses: new Map(),
  suivant: 1,
  pas: 0,
  evenements: [],
  libre: () => true,
  vite: () => 1,
  tapis: 1,
  faux: FAUX_DEPART,
  reve: false,
  ...options,
});

const lire = (b, x, y) =>
  x < 0 || y < 0 || x >= b.cote || y >= b.cote ? undefined : b.cases[y * b.cote + x];
export const chercher = (b, x, y) => lire(b, x, y) ?? null;

export const cases = (sorte, x, y) => {
  const { n } = MACHINES[sorte],
    liste = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) liste.push([x + i, y + j]);
  return liste;
};

export const possible = (b, sorte, x, y) =>
  cases(sorte, x, y).every(([i, j]) => lire(b, i, j) === null && b.libre(i, j));

export const poser = (b, sorte, x, y, r = 0, reglages = {}) => {
  if (!possible(b, sorte, x, y)) return null;
  const c = { id: b.suivant++, sorte, x, y, r, n: MACHINES[sorte].n, ...vide(sorte), ...reglages };
  b.choses.set(c.id, c);
  for (const [i, j] of cases(sorte, x, y)) b.cases[j * b.cote + i] = c;
  return c;
};

export const retirer = (b, c) => {
  b.choses.delete(c.id);
  for (const [i, j] of cases(c.sorte, c.x, c.y)) b.cases[j * b.cote + i] = null;
};

// Pose de nouveau une pièce soulevée, avec ce qu'elle contient.
export const reposer = (b, c, x, y) => {
  if (!possible(b, c.sorte, x, y)) return false;
  c.x = x;
  c.y = y;
  b.choses.set(c.id, c);
  for (const [i, j] of cases(c.sorte, x, y)) b.cases[j * b.cote + i] = c;
  return true;
};
export const remettre = (c) => Object.assign(c, vide(c.sorte), { reste: null });
export const tourner = (c) => {
  c.r = (c.r + 1) % 4;
  Object.assign(c, vide(c.sorte));
};

const vide = (sorte) => {
  switch (sorte) {
    case "tapis":
    case "separateur":
    case "trieur":
    case "copieur":
    case "non":
      return { objet: null, p: 0, de: 0, tour: 0 };
    case "memoire":
      return { objet: { t: "bit", v: false }, p: 0, de: 0, tour: 0, attente: null };
    case "pont":
      return { voies: [null, null] };
    case "nand":
      return { gauche: [], droite: [], objet: null, p: 0 };
    case "grue":
      return { sac: [], charge: [], phase: 0 };
    case "source":
      return { suite: [], rang: 0, objet: null, p: 0 };
    case "cible":
      return { recus: [] };
    case "coeur":
      return { recus: 0 };
    default:
      return { stock: {}, avance: 0, enCours: null, sortie: [], faits: 0, elan: 0, etat: "attend" };
  }
};

// Une machine 2×2 sort toujours par la même case de sa façade : le bec dessiné sur le modèle.
const BEC = [0, 1, 1, 0];
const bord = (c, r) => {
  const [dx, dy] = SENS[r],
    liste = [];
  for (let k = 0; k < c.n; k++) {
    if (dx) liste.push([dx > 0 ? c.x + c.n : c.x - 1, c.y + k]);
    else liste.push([c.x + k, dy > 0 ? c.y + c.n : c.y - 1]);
  }
  return liste;
};
const devant = (c, r = c.r) => (c.n === 2 ? [bord(c, r)[BEC[r]]] : bord(c, r));

// Cases voisines où brancher un tapis. `r` : sens du déplacement de l'objet sur cette case.
export const ports = (c) => {
  const { sorte, r } = c,
    g = (r + 1) % 4,
    d = (r + 3) % 4,
    ar = (r + 2) % 4;
  const entrer = (cote) => bord(c, cote).map(([x, y]) => ({ x, y, r: (cote + 2) % 4 })),
    sortir = (cote, rejet) => devant(c, cote).map(([x, y]) => ({ x, y, r: cote, rejet }));
  if (sorte === "tapis" || sorte === "pont") return { entrees: [], sorties: [] };
  const entrees =
    sorte === "coeur"
      ? [0, 1, 2, 3].flatMap(entrer)
      : sorte === "nand"
        ? [g, d].flatMap(entrer)
        : sorte === "puits" || sorte === "source"
          ? []
          : entrer(ar);
  const sorties = ["coeur", "oeil", "cible", "grue"].includes(sorte)
    ? []
    : ["separateur", "copieur", "trieur"].includes(sorte)
      ? [sortir(r), sortir(g, sorte === "trieur"), sortir(d, sorte === "trieur")].flat()
      : sortir(r);
  return { entrees, sorties };
};

export const cibleGrue = (c) => {
  const [x, y] = devant(c)[0],
    [dx, dy] = SENS[c.r];
  return [x + dx * (PORTEE_GRUE - 2), y + dy * (PORTEE_GRUE - 2)];
};

// `r` : sens du déplacement de l'objet quand il entre.
const accepte = (b, c, o, r) => {
  if (!c) return false;
  const oppose = (c.r + 2) % 4;
  switch (c.sorte) {
    case "tapis":
      return !c.objet && r !== oppose;
    case "separateur":
    case "trieur":
      return !c.objet && r === c.r;
    case "copieur":
    case "non":
      return o.t === "bit" && !c.objet && r === c.r;
    case "memoire":
      return o.t === "bit" && !c.attente && r === c.r;
    case "pont":
      return !c.voies[r % 2];
    case "nand":
      return (
        o.t === "bit" &&
        (r === (c.r + 3) % 4 ? c.gauche.length < 2 : r === (c.r + 1) % 4 && c.droite.length < 2)
      );
    case "grue":
      return r === c.r && c.sac.length < CHARGE_GRUE;
    case "source":
      return false;
    case "cible":
      return o.t === "bit" && r === c.r;
    case "coeur":
      return o.t !== "bit";
    case "decoupeur":
      if (r !== c.r) return false;
      if (o.t === "monde") return b.reve && o.v && c.elan <= 0;
      if (!o.v && o.t !== "bit") return (c.stock.donnee?.length ?? 0) < 2;
    // falls through
    default: {
      const besoin = MACHINES[c.sorte].entre[o.t];
      if (r !== c.r || !besoin || (c.sorte === "oeil" && !o.v)) return false;
      return (c.stock[o.t]?.length ?? 0) < besoin * 2;
    }
  }
};

const donner = (b, c, o, r, p) => {
  switch (c.sorte) {
    case "tapis":
    case "separateur":
    case "trieur":
    case "copieur":
      c.objet = o;
      c.p = p;
      c.de = r;
      return;
    case "non":
      c.objet = { ...o, v: !o.v };
      c.p = p;
      c.de = r;
      return;
    case "memoire":
      c.attente = o;
      return;
    case "pont":
      c.voies[r % 2] = { o, p, r };
      return;
    case "nand":
      (r === (c.r + 3) % 4 ? c.gauche : c.droite).push(o);
      return;
    case "grue":
      c.sac.push(o);
      return;
    case "cible":
      c.recus.push(o.v);
      b.evenements.push({ type: "bit", c, o });
      return;
    case "coeur":
      c.recus++;
      b.evenements.push({ type: "mange", c, o, r });
      return;
    default: {
      if (c.sorte === "decoupeur" && o.t === "monde") {
        c.elan = 60;
        b.evenements.push({ type: "reve", c });
        return;
      }
      // Une erreur recoupée redevient de la matière propre.
      const recycle = c.sorte === "decoupeur" && !o.v;
      (c.stock[recycle ? "donnee" : o.t] ??= []).push(recycle ? { t: "donnee", v: true } : o);
      b.evenements.push({ type: "avale", c, o });
    }
  }
};

// L'objet quitte `c` avant l'appel : une boucle pleine tourne donc sans se bloquer.
const pousserVers = (b, x, y, o, r, p) => {
  const c = lire(b, x, y);
  if (!c) return false;
  if (!accepte(b, c, o, r) && !c.vu) avancer(b, c);
  if (!accepte(b, c, o, r)) return false;
  donner(b, c, o, r, p);
  return true;
};

const pousserDevant = (b, c, o, r, p) => {
  const places = devant(c, r);
  for (let k = 0; k < places.length; k++) {
    const [x, y] = places[(k + (c.faits ?? 0)) % places.length];
    if (pousserVers(b, x, y, o, r, p)) return true;
  }
  return false;
};

const essayer = (b, c, sorties) => {
  const o = c.objet,
    p = c.p;
  c.objet = null;
  for (const r of sorties) if (pousserDevant(b, c, o, r, p - 1)) return r;
  // Un appel plus profond ne remplit `c` que si toute la chaîne a avancé.
  c.objet = o;
  c.p = 1;
  return -1;
};

const branche = (b, c, r) => {
  const [x, y] = devant(c, r)[0],
    v = lire(b, x, y);
  if (!v) return false;
  if (v.sorte === "nand") return r === (v.r + 1) % 4 || r === (v.r + 3) % 4;
  if (v.sorte === "tapis") return r !== (v.r + 2) % 4;
  return v.sorte === "pont" || v.sorte === "cible" || v.r === r;
};

export const passe = (c, o) =>
  (c.filtre ?? "vrai") === "vrai" ? o.v : c.filtre === "faux" ? !o.v : c.filtre === o.t;

const avancer = (b, c) => {
  if (c.vu) return;
  c.vu = true;
  const g = (c.r + 1) % 4,
    d = (c.r + 3) % 4;
  switch (c.sorte) {
    case "tapis":
    case "non":
      if (c.objet && c.p >= 1) essayer(b, c, [c.r]);
      break;
    case "separateur":
      if (c.objet && c.p >= 1) {
        const ordre = [c.r, g, d],
          sorties = [0, 1, 2].map((k) => ordre[(c.tour + k) % 3]),
          r = essayer(b, c, sorties);
        if (r >= 0) c.tour = (ordre.indexOf(r) + 1) % 3;
      }
      break;
    case "trieur":
      if (c.objet && c.p >= 1) {
        const r = essayer(b, c, passe(c, c.objet) ? [c.r] : c.tour ? [d, g] : [g, d]);
        if (r === g || r === d) c.tour = r === g ? 1 : 0;
      }
      break;
    case "copieur":
      if (c.objet && c.p >= 1) {
        c.reste ??= [c.r, g, d].filter((r) => branche(b, c, r));
        if (!c.reste.length) {
          c.reste = null;
          break;
        }
        const o = c.objet,
          p = c.p;
        c.reste = c.reste.filter((r) => !pousserDevant(b, c, { ...o }, r, p - 1));
        if (c.reste.length) c.p = 1;
        else {
          c.objet = null;
          c.reste = null;
        }
      }
      break;
    case "memoire":
      if (c.objet && c.p >= 1) essayer(b, c, [c.r]);
      if (!c.objet && c.attente) {
        c.objet = c.attente;
        c.attente = null;
        c.p = 0;
        c.de = c.r;
      }
      break;
    case "pont":
      for (const k of [0, 1]) {
        const v = c.voies[k];
        if (!v || v.p < 1) continue;
        c.voies[k] = null;
        if (!pousserDevant(b, c, v.o, v.r, v.p - 1)) {
          v.p = 1;
          c.voies[k] = v;
        }
      }
      break;
    case "nand":
    case "source":
      if (c.objet && c.p >= 1) essayer(b, c, [c.r]);
      break;
    case "grue":
      if (c.phase >= 0.5 && c.charge.length) {
        const [x, y] = cibleGrue(c);
        if (pousserVers(b, x, y, c.charge[0], c.r, 0.5)) {
          b.evenements.push({ type: "depose", c, o: c.charge.shift() });
        }
      }
      break;
    default:
      if (c.sortie?.length && pousserDevant(b, c, c.sortie[0], c.r, 0)) {
        b.evenements.push({ type: "sort", c, o: c.sortie.shift() });
      }
  }
};

const travailler = (b, c, tapis) => {
  const m = MACHINES[c.sorte];
  switch (c.sorte) {
    case "tapis":
    case "separateur":
    case "trieur":
    case "copieur":
    case "non":
    case "memoire":
      if (c.objet) c.p = Math.min(c.p + tapis, 1.999);
      return;
    case "pont":
      for (const v of c.voies) if (v) v.p = Math.min(v.p + tapis, 1.999);
      return;
    case "nand":
      if (c.objet) c.p = Math.min(c.p + tapis, 1.999);
      else if (c.gauche.length && c.droite.length) {
        const a = c.gauche.shift(),
          z = c.droite.shift();
        c.objet = { t: "bit", v: !(a.v && z.v) };
        c.p = 0;
      }
      return;
    case "source":
      if (c.objet) c.p = Math.min(c.p + tapis, 1.999);
      else if (c.suite.length && c.rang < c.suite.length) {
        c.objet = { t: "bit", v: c.suite[c.rang++] };
        c.p = 0;
      }
      return;
    case "grue": {
      // Phase 0 : charge. 0 → 0,5 : aller. 0,5 : dépose. 0,5 → 1 : retour.
      const pas = tapis * 0.35;
      if (c.phase === 0) {
        if (c.sac.length) {
          c.charge = c.sac.splice(0);
          c.phase = 1e-6;
        }
      } else if (c.phase < 0.5) c.phase = Math.min(0.5, c.phase + pas);
      else if (!c.charge.length) {
        c.phase += pas;
        if (c.phase >= 1) c.phase = 0;
      }
      return;
    }
    case "cible":
    case "coeur":
      return;
  }
  if (c.elan > 0) c.elan -= TICK;
  if (!c.enCours) {
    if (m.sort && c.sortie.length >= m.sort[1] * 2) {
      c.etat = "bloque";
      c.avance = 0;
      return;
    }
    const besoins = Object.entries(m.entre);
    if (besoins.some(([t, q]) => (c.stock[t]?.length ?? 0) < q)) {
      c.etat = "attend";
      c.avance = 0;
      return;
    }
    c.enCours = { v: true };
    for (const [t, q] of besoins) for (const o of c.stock[t].splice(0, q)) c.enCours.v &&= o.v;
  }
  c.etat = "travaille";
  c.avance += (TICK * b.vite(c.sorte) * (c.elan > 0 ? 4 : 1)) / m.duree;
  if (c.avance < 1) return;
  c.faits++;
  if (m.sort) {
    const rate = c.sorte === "cerveau" && c.faits % b.faux === 0;
    for (let k = 0; k < m.sort[1]; k++) c.sortie.push({ t: m.sort[0], v: c.enCours.v && !rate });
  } else b.evenements.push({ type: "vu", c });
  // Le reste de l'avance compte pour l'objet suivant : le débit réel suit la fiche.
  c.avance -= 1;
  c.enCours = null;
};

export const avancerPas = (b) => {
  b.pas++;
  const tapis = VITESSE_TAPIS * b.tapis * TICK,
    liste = [...b.choses.values()];
  for (const c of liste) {
    c.vu = false;
    travailler(b, c, tapis);
  }
  // L'ordre change à chaque pas : à une jonction, chaque côté passe à son tour.
  if (b.pas % 2) liste.reverse();
  for (const c of liste) avancer(b, c);
};

export const graine = (n, longueur) => {
  const suite = [];
  for (let k = 0, s = n * 2654435761 + 12345; k < longueur; k++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    suite.push((s >>> 17) % 2 === 1);
  }
  return suite;
};

export const attendu = (epreuve, suites) => {
  const etat = epreuve.etat?.();
  return suites[0].map((_, k) =>
    epreuve.f(
      suites.map((s) => s[k]),
      etat,
    ),
  );
};
