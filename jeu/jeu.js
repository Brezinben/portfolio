import {
  COTE,
  EPREUVES,
  FLUX,
  ILES,
  LONGUEUR_EPREUVE,
  MACHINES,
  MONDES_FIN,
  OBJETS,
  POIDS,
  PRODUCTION,
  RECHERCHES,
  TAILLE_EPREUVE,
  TICK,
} from "./donnees.js";
import {
  SENS,
  attendu,
  avancerPas,
  chercher,
  creer,
  graine,
  ports,
  poser,
  possible,
  remettre,
  reposer,
  retirer,
  tourner,
} from "./moteur.js";
import * as eco from "./economie.js";
import { TERRES, creerRendu } from "./rendu.js";
import { SOLUTIONS } from "./solutions.js";

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { court } = eco,
  params = new URLSearchParams(location.search),
  CLE = "un-token-a-la-fois";
const toile = $("#toile"),
  MILIEU = (COTE - 3) / 2;
const el = (tag, classe, html = "") => {
  const e = document.createElement(tag);
  e.className = classe;
  e.innerHTML = html;
  return e;
};
// Le mot « reduce » du système donne le réglage de départ. Le joueur garde le dernier mot dans les options.
const reglages = {
  mouvement: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1,
  nuit: true,
  fleches: false,
  son: false,
  belle: true,
  theme: params.get("theme") ?? "dark",
};

let S = eco.partie(),
  e = eco.effets(S),
  ile,
  fantomes = [],
  epreuve = null,
  outil = null,
  sens = 1,
  trace = null,
  choisie = null,
  souris = [0, 0],
  revenu = 0,
  fenetre = [],
  prix10 = 1,
  portraits = {},
  pause = false;

// ─ Île et règles ─
const dansIle = (x, y) => {
  const m = (COTE - ILES[S.ile].cote) / 2;
  return x >= m && y >= m && x < COTE - m && y < COTE - m;
};
const nouvelleIle = () => {
  ile = creer(COTE, { libre: dansIle });
  poser(ile, "coeur", MILIEU, MILIEU, 0);
  brancher();
};
const brancher = () => {
  e = eco.effets(S);
  ile.vite = (s) => eco.vitesse(e, s);
  ile.tapis = e.tapis;
  ile.faux = e.faux;
  ile.reve = e.reve;
};
const plateau = () => epreuve?.b ?? ile;
const posees = (sorte) => {
  let n = 0;
  for (const c of ile.choses.values()) if (c.sorte === sorte) n++;
  return n;
};
const prixDe = (sorte) => (epreuve ? 0 : eco.prixMachine(e, sorte, posees(sorte)));
const ouvertes = () =>
  epreuve ? EPREUVES[epreuve.id].pieces : [...PRODUCTION, ...FLUX].filter((m) => e.ouvert.has(m));

const gagner = (n) => {
  S.tokens += n;
  S.cumul += n;
  S.total += n;
};
const garder = () => {
  if (params.has("fixe")) return;
  const plan = [...ile.choses.values()]
    .filter((c) => c.sorte !== "coeur")
    .map((c) => [c.sorte, c.x, c.y, c.r, c.filtre]);
  localStorage.setItem(
    CLE,
    JSON.stringify({ S, plan, fantomes, reglages, quand: Date.now(), revenu }),
  );
};
const reprendre = () => {
  let lu = null;
  try {
    lu = params.has("fixe") ? null : JSON.parse(localStorage.getItem(CLE));
  } catch {
    localStorage.removeItem(CLE);
  }
  if (lu) {
    S = { ...S, ...lu.S };
    Object.assign(reglages, lu.reglages);
  }
  nouvelleIle();
  if (!lu) return;
  for (const [sorte, x, y, r, filtre] of lu.plan)
    if (MACHINES[sorte]) poser(ile, sorte, x, y, r, filtre ? { filtre } : {});
  fantomes = lu.fantomes ?? [];
  const absent = Math.min((Date.now() - lu.quand) / 1000, e.sieste * 3600),
    gain = absent * (lu.revenu ?? 0);
  if (absent > 60 && gain > 0) {
    gagner(gain);
    dire(`Pendant ton absence, l'usine a gagné ${court(gain)} tokens.`, 9);
  }
};

// ─ Sons : chaque « plop » suit un geste ou une naissance. Coupés au départ. ─
let audio = null;
const plop = (h = 320, d = 0.11, v = 0.12) => {
  if (!reglages.son) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.frequency.setValueAtTime(h * (0.94 + Math.random() * 0.12), t);
  o.frequency.exponentialRampToValueAtTime(h * 2.1, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + d);
};

const rendu = await creerRendu(toile, `modeles.glb`);
portraits = rendu.portraits(Object.keys(rendu.modeles));

const envoler = (texte, x, y) => {
  const z = $("#envols");
  if (z.childElementCount > 5 || reglages.mouvement === 0) return;
  const n = el("b", "envol", texte);
  n.style.left = `${x}px`;
  n.style.top = `${y}px`;
  n.addEventListener("animationend", () => n.remove());
  z.append(n);
};

// ─ Conseils du petit agent ─
let parole = 0;
const dire = (texte, duree = 0) => {
  const p = $("#conseil p");
  if (duree) parole = duree;
  if (p.innerHTML === texte) return;
  p.innerHTML = texte;
};
const relie = (sorte) => [...ile.choses.values()].some((c) => c.sorte === sorte && c.faits > 0);
const objectif = () => {
  if (fantomes.length) return `Ton usine se rebâtit. Encore ${fantomes.length} pièces.`;
  if (S.clics < 15 && !posees("puits"))
    return "Clique sur le Modèle, le grand cube. Chaque clic te donne un token.";
  if (!posees("puits")) return "Achète une <b>Box internet</b>, à gauche. Pose-la sur l'île.";
  if (!ile.recu) return "Tire depuis le bec orange de la box, jusqu'au Modèle.";
  const suite = [
    [
      "decoupeur",
      "Le <b>Petit PC</b> coupe tes données en jetons. Entrée : anneau vert. Sortie : bec orange.",
    ],
    ["boussole", "Change les jetons en vecteurs avec la <b>Puce</b>."],
    ["projecteur", "La <b>Lampe à lave</b> tire une idée de trois vecteurs."],
    ["cerveau", "La <b>Carte graphique</b> répond. Attention, elle invente parfois."],
    ["agent", "L'<b>Agent</b> transforme deux réponses en action."],
    ["maquette", "Le <b>Serveur-monde</b> rejoue tes actions dans un petit monde."],
    ["oeil", "Le <b>Grand Œil</b> attend tes mondes…"],
  ];
  for (const [m, texte] of suite) {
    if (e.ouvert.has(m)) {
      if (!relie(m)) return texte;
      continue;
    }
    const r = Object.values(RECHERCHES).find((v) => v.ouvre?.includes(m));
    if (r.epreuve && !S.epreuves[r.epreuve])
      return `Réussis l'épreuve « ${EPREUVES[r.epreuve].nom} » pour débloquer : ${MACHINES[m].nom}.`;
    return `Prochaine recherche : <b>${r.nom}</b>, ${court(r.prix)} tokens.`;
  }
  return "Nourris l'Œil. Ou pas.";
};

// ─ Tiroirs ─
const COULEURS = {
  puits: "bleu",
  decoupeur: "vert",
  boussole: "jaune",
  projecteur: "violet",
  cerveau: "rouge",
  agent: "bleu",
  maquette: "vert",
  oeil: "violet",
};
const boutonsPieces = new Map(),
  boutonsNiveaux = new Map();
const refaireBoutique = () => {
  const l = $("#boutique .liste");
  l.innerHTML = "";
  boutonsPieces.clear();
  const groupes = epreuve
    ? [["Pièces", ouvertes()]]
    : [
        ["Machines", PRODUCTION.filter((m) => e.ouvert.has(m))],
        ["Flux", FLUX.filter((m) => e.ouvert.has(m))],
      ];
  for (const [titre, liste] of groupes) {
    l.append(el("h3", "", titre));
    for (const m of liste) {
      const b = el(
        "button",
        "piece",
        `<span class="rondelle coupe ${COULEURS[m] ?? "trait"}"><img alt="" src="${portraits[m]}"></span><span><b>${MACHINES[m].nom}</b><small></small></span>`,
      );
      b.title = MACHINES[m].verbe;
      b.addEventListener("click", () => prendre(outil === m ? null : m, b));
      boutonsPieces.set(m, b);
      l.append(b);
    }
  }
  const g = el(
    "button",
    "piece",
    `<span class="rondelle coupe trait"><img alt="" src="${portraits.faux}"></span><span><b>Retirer</b><small>${epreuve ? "Libère la case" : "Rend tous les tokens"}</small></span>`,
  );
  g.addEventListener("click", () => prendre(outil === "retirer" ? null : "retirer", g));
  boutonsPieces.set("retirer", g);
  l.append(g);
};
const refaireNiveaux = () => {
  const l = $("#niveaux .liste");
  l.innerHTML = "";
  boutonsNiveaux.clear();
  for (const m of PRODUCTION)
    if (e.ouvert.has(m) && MACHINES[m].niveau) {
      const b = el(
        "button",
        "piece",
        `<span class="rondelle coupe ${COULEURS[m]}"><img alt="" src="${portraits[MACHINES[m].sort[0]]}"></span><span><b>${OBJETS[MACHINES[m].sort[0]].nom}</b><small></small></span><span class="niv"></span>`,
      );
      b.addEventListener("click", () => {
        if (monterNiveau(m)) plop(420);
      });
      boutonsNiveaux.set(m, b);
      l.append(b);
    }
};
const monterNiveau = (m) => {
  const p = eco.prixNiveau(S, m);
  if (S.tokens < p) return false;
  S.tokens -= p;
  S.niveaux[m]++;
  return true;
};
const prendre = (m, bouton) => {
  outil = m;
  trace = null;
  fermerFiche();
  rendu.grille(m ? 1 : 0);
  toile.classList.toggle("pose", Boolean(m));
  rendu.montrerPose([]);
  for (const [k, b] of boutonsPieces) b.classList.toggle("choisie", k === m);
  if (m && bouton) plop(300);
};

const majAffichage = () => {
  $("#total").textContent = court(S.tokens);
  $("#debit").textContent = `${court(revenu)} par seconde`;
  const c = $("#confiance");
  c.hidden = !e.ouvert.has("cerveau");
  $("i", c).style.setProperty("--v", S.confiance);
  $("b", c).textContent = `${Math.round(S.confiance * 100)} % vrai`;
  for (const [m, b] of boutonsPieces) {
    if (m === "retirer") continue;
    const p = prixDe(m);
    $("small", b).textContent = epreuve
      ? "Gratuit"
      : m === "oeil" && posees("oeil")
        ? "Déjà là"
        : court(p);
    b.classList.toggle("cher", !epreuve && S.tokens < p);
  }
  for (const [m, b] of boutonsNiveaux) {
    const p = eco.prixNiveau(S, m);
    $("small", b).textContent = court(p);
    $(".niv", b).textContent = S.niveaux[m];
    b.classList.toggle("cher", S.tokens < p);
  }
  const pret = Object.keys(RECHERCHES).filter((id) => eco.etatRecherche(S, id) === "prete").length,
    neuf = Object.keys(EPREUVES).filter((id) => epreuveOuverte(id) && !S.epreuves[id]).length;
  pastille("recherche", pret);
  pastille("epreuves", neuf && S.total > 500 ? neuf : 0);
  pastille("poids", eco.prochainPoids(S));
  const suite = ILES[S.ile + 1],
    a = $("#agrandir");
  a.hidden = !suite || S.total < 800;
  if (suite) {
    $("small", a).textContent = court(suite.prix);
    a.style.opacity = S.tokens < suite.prix ? 0.45 : 1;
  }
  $('[data-panneau="epreuves"]').hidden = S.total < 500;
  $('[data-panneau="poids"]').hidden = !eco.prochainPoids(S) && !S.poidsTotal;
  if (parole <= 0) dire(objectif());
};
const pastille = (p, n) => {
  const b = $(`[data-panneau="${p}"]`);
  let k = $(".pastille", b);
  if (!n) return k?.remove();
  if (!k) b.append((k = el("i", "pastille")));
  k.style.fontStyle = "normal";
  k.textContent = court(n);
};

// ─ Poser, retirer, tirer un tapis ─
const caseDe = (px, py, n = 1) => {
  const p = rendu.caseSous(px, py);
  return p && [Math.floor(p[0] - (n - 1) / 2), Math.floor(p[1] - (n - 1) / 2)];
};
const couleurMiettes = (s) =>
  ["tapis", "separateur", "pont", "trieur"].includes(s) ? "bleu" : rendu.couleurDe(s);
const acheter = (sorte, x, y, r, reg = {}) => {
  const p = prixDe(sorte);
  if (!epreuve && (S.tokens < p || (sorte === "oeil" && posees("oeil")))) return null;
  const c = poser(plateau(), sorte, x, y, r, reg);
  if (!c) return null;
  if (!epreuve) S.tokens -= p;
  rendu.eclater(x + c.n / 2, 0.15, y + c.n / 2, couleurMiettes(sorte), c.n * 6, 0.7 + c.n * 0.2);
  plop(c.n > 1 ? 180 : 360);
  if (c.n > 1) rendu.vue.secousse = 0.08;
  arreterEssai();
  return c;
};
const vendre = (c) => {
  if (MACHINES[c.sorte].fixe) return;
  retirer(plateau(), c);
  if (!epreuve) S.tokens += prixDe(c.sorte);
  rendu.eclater(c.x + c.n / 2, 0.4, c.y + c.n / 2, couleurMiettes(c.sorte), 8 * c.n);
  plop(520, 0.08);
  fermerFiche();
  arreterEssai();
};
const cheminTapis = ([ax, ay], [bx, by]) => {
  // Lâcher sur une machine vise sa prise libre la plus proche.
  const sur = chercher(plateau(), bx, by);
  if (sur && !estTapis(sur) && !(ax === bx && ay === by)) {
    const e2 = ports(sur)
      .entrees.filter((q) => !chercher(plateau(), q.x, q.y))
      .sort(
        (p, q) => Math.abs(p.x - ax) + Math.abs(p.y - ay) - Math.abs(q.x - ax) - Math.abs(q.y - ay),
      )[0];
    if (e2) [bx, by] = [e2.x, e2.y];
  }
  const l = [],
    dx = Math.sign(bx - ax),
    dy = Math.sign(by - ay),
    dabordX = (trace.axe ??= Math.abs(bx - ax) >= Math.abs(by - ay) ? "x" : "y");
  let x = ax,
    y = ay;
  l.push([x, y]);
  const allerX = () => {
      while (x !== bx) l.push([(x += dx), y]);
    },
    allerY = () => {
      while (y !== by) l.push([x, (y += dy)]);
    };
  if (dabordX === "x") {
    allerX();
    allerY();
  } else {
    allerY();
    allerX();
  }
  const c = l.map(([i, j], k) => {
    const [u, v] = l[k + 1] ?? [],
      [p, q] = l[k - 1] ?? [],
      d = u === undefined ? (p === undefined ? null : [i - p, j - q]) : [u - i, v - j];
    return [
      i,
      j,
      d ? SENS.findIndex((s) => s[0] === d[0] && s[1] === d[1]) : (becIci([i, j])?.r ?? sens),
    ];
  });
  // Le dernier tapis se tourne seul vers la prise qu'il touche.
  const fin = c.at(-1),
    prise = [...plateau().choses.values()]
      .flatMap((m) => ports(m).entrees)
      .find((q) => q.x === fin[0] && q.y === fin[1] && q.r !== (fin[2] + 2) % 4);
  if (prise) fin[2] = prise.r;
  return c;
};
const croise = (c, r) => c?.sorte === "tapis" && c.r % 2 !== r % 2 && ouvertes().includes("pont");
const branche = (q, entree) => {
  const c = chercher(plateau(), q.x, q.y);
  return (
    c &&
    (c.sorte === "pont" ||
      (entree
        ? c.r === q.r || (!estTapis(c) && ports(c).sorties.some((s) => s.r === q.r))
        : !estTapis(c) || c.r !== (q.r + 2) % 4))
  );
};
// Un port libre se montre quand on pose, et tout le temps s'il bloque une machine.
const portsLibres = () => {
  const l = [],
    pose = Boolean((outil && outil !== "retirer") || trace || porte);
  for (const c of plateau().choses.values()) {
    if (estTapis(c)) continue;
    const { entrees, sorties } = ports(c),
      e1 = entrees.filter((q) => !branche(q, true)),
      s1 = sorties.filter((q) => !branche(q, false));
    if (pose || (c.sorte !== "coeur" && e1.length === entrees.length))
      for (const q of e1) l.push({ ...q, entree: true });
    if (pose || s1.length === sorties.length) for (const q of s1) l.push(q);
  }
  return l;
};
const apercu = () => {
  montrerSens();
  rendu.montrerPorts(ouvert ? [] : portsLibres());
  if (porte) {
    const { c } = porte,
      p = caseDe(...souris, c.n);
    return (
      p &&
      rendu.montrerPose([
        {
          modele: c.sorte,
          x: p[0],
          y: p[1],
          r: c.r,
          n: c.n,
          ok: possible(plateau(), c.sorte, ...p),
        },
      ])
    );
  }
  if (trace && !outil) {
    const p = caseDe(...souris);
    return (
      p &&
      rendu.montrerPose(
        cheminTapis(trace.de, p).map(([x, y, r]) => {
          const c = chercher(plateau(), x, y);
          return {
            modele: croise(c, r) ? "pont" : "tapis",
            x,
            y,
            r,
            n: 1,
            ok: possible(plateau(), "tapis", x, y) || croise(c, r),
          };
        }),
      )
    );
  }
  if (!outil || outil === "retirer") {
    const p = outil && caseDe(...souris),
      c = p && chercher(plateau(), ...p);
    return rendu.montrerPose(
      c && !MACHINES[c.sorte].fixe
        ? [{ modele: c.sorte, x: c.x, y: c.y, r: c.r, n: c.n, ok: false }]
        : p
          ? [{ modele: "faux", x: p[0], y: p[1], r: 0, n: 1, ok: false }]
          : [],
    );
  }
  const n = MACHINES[outil].n,
    p = caseDe(...souris, n);
  if (!p) return;
  if (trace)
    return rendu.montrerPose(
      cheminTapis(trace.de, p).map(([x, y, r]) => {
        const c = chercher(plateau(), x, y);
        return {
          modele: croise(c, r) ? "pont" : "tapis",
          x,
          y,
          r,
          n: 1,
          ok: possible(plateau(), "tapis", x, y) || croise(c, r),
        };
      }),
    );
  rendu.montrerPose([
    {
      modele: outil,
      x: p[0],
      y: p[1],
      r: sens,
      n,
      ok: possible(plateau(), outil, ...p) && S.tokens >= prixDe(outil),
    },
  ]);
};
const finirTapis = () => {
  const l = cheminTapis(trace.de, caseDe(...souris) ?? trace.de);
  trace = null;
  for (const [x, y, r] of l) {
    const c = chercher(plateau(), x, y);
    if (croise(c, r) && l.length > 1) {
      vendre(c);
      acheter("pont", x, y, r);
    } else if (c?.sorte === "tapis") {
      if (l.length === 1) c.r = r;
    } else acheter("tapis", x, y, r);
  }
  if (l.length > 1) sens = l.at(-1)[2];
};

const cliquer = (x, y) => {
  const gain = eco.valeurClic(S, e, revenu),
    c = ile.choses.get(1);
  S.clics++;
  gagner(gain);
  rendu.secouer(c);
  envoler(`+${court(gain)}`, x, y);
  rendu.eclater(MILIEU + 1.5, 1.6, MILIEU + 1.5, ["ambre", "corail", "menthe"][S.clics % 3], 5);
  plop(240 + (S.clics % 5) * 40);
};
let glisse = null,
  porte = null,
  maintien = null;
const doigts = new Map();
const sousPointeur = (x, y) => {
  const p = caseDe(x, y);
  return (p && chercher(plateau(), ...p)) ?? devantCoeur(x, y);
};
const estTapis = (c) => c.sorte === "tapis" || c.sorte === "pont";
const becIci = ([x, y]) => {
  for (const c of plateau().choses.values())
    for (const s of ports(c).sorties) if (s.x === x && s.y === y) return s;
  return null;
};
const debutTapis = (p) => {
  const c = chercher(plateau(), ...p);
  if (!c || estTapis(c)) return p;
  const s = ports(c).sorties.find((q) => !chercher(plateau(), q.x, q.y));
  return s ? [s.x, s.y] : p;
};
const soulever = (c) => {
  porte = { c, x: c.x, y: c.y, r: c.r };
  retirer(plateau(), c);
  arreterEssai();
  rendu.grille(1);
  toile.classList.add("pose");
  plop(480, 0.08);
};
const reposerPorte = (annuler) => {
  const { c, x, y, r } = porte,
    p = !annuler && caseDe(...souris, c.n);
  porte = null;
  rendu.grille(0);
  toile.classList.remove("pose");
  rendu.montrerPose([]);
  if (!p || !reposer(plateau(), c, ...p)) {
    c.r = r;
    reposer(plateau(), c, x, y);
    if (!annuler) dire("La place est prise. La pièce revient chez elle.", 3);
  }
  rendu.eclater(c.x + c.n / 2, 0.15, c.y + c.n / 2, couleurMiettes(c.sorte), 5 * c.n, 0.9);
  rendu.secouer(c);
  plop(180);
};
const effacerIci = () => {
  const c = chercher(plateau(), ...(caseDe(...souris) ?? [-1, -1]));
  if (c) vendre(c);
};
toile.addEventListener("pointerdown", (ev) => {
  toile.setPointerCapture(ev.pointerId);
  doigts.set(ev.pointerId, [ev.clientX, ev.clientY]);
  souris = [ev.clientX, ev.clientY];
  fermerFiche();
  if (doigts.size > 1) {
    trace = maintien = null;
    if (porte) reposerPorte(true);
    return;
  }
  if (ev.button === 2) {
    if (porte) reposerPorte(true);
    else if (outil) prendre(null);
    else effacerIci();
    return;
  }
  if (ev.button) return;
  const p = caseDe(...souris);
  if (outil === "tapis") {
    if (p) trace = { de: debutTapis(p) };
    return;
  }
  if (outil === "retirer") {
    effacerIci();
    glisse = { efface: true };
    return;
  }
  const c = !outil && sousPointeur(...souris);
  if (c?.sorte === "coeur") {
    cliquer(...souris);
    maintien = 0.35;
    return;
  }
  // Tirer depuis un bec libre pose un tapis, sans passer par la boutique.
  if (!outil && !c && p && becIci(p)) {
    trace = { de: p };
    rendu.grille(1);
    return;
  }
  glisse = {
    x: ev.clientX,
    y: ev.clientY,
    vx: rendu.vue.vx,
    vz: rendu.vue.vz,
    bouge: false,
    c: c && !MACHINES[c.sorte].fixe && !estTapis(c) ? c : null,
  };
});
toile.addEventListener("pointermove", (ev) => {
  const avant = doigts.get(ev.pointerId);
  souris = [ev.clientX, ev.clientY];
  if (doigts.size === 2 && avant) {
    const autre = [...doigts].find(([id]) => id !== ev.pointerId)[1],
      d0 = Math.hypot(avant[0] - autre[0], avant[1] - autre[1]),
      d1 = Math.hypot(ev.clientX - autre[0], ev.clientY - autre[1]);
    zoomer(d0 / Math.max(1, d1));
    if (glisse) glisse.bouge = true;
  }
  if (avant) doigts.set(ev.pointerId, souris);
  if (glisse && doigts.size === 1) {
    if (glisse.efface) return effacerIci();
    const dx = ev.clientX - glisse.x,
      dy = ev.clientY - glisse.y;
    if (Math.hypot(dx, dy) > 7) glisse.bouge = true;
    if (glisse.bouge && glisse.c && !porte) soulever(glisse.c);
    if (glisse.bouge && !glisse.c && !outil) {
      const u = (rendu.vue.large * Math.min(1.9, innerWidth / innerHeight)) / innerWidth,
        a = (dx * u) / Math.SQRT2,
        b = (dy * u) / Math.SQRT2 / Math.sin(0.63),
        m = COTE;
      rendu.vue.vx = Math.min(m, Math.max(0, glisse.vx - a - b));
      rendu.vue.vz = Math.min(m, Math.max(0, glisse.vz + a - b));
    }
  }
  if (!outil && !porte) {
    const c = sousPointeur(...souris),
      p = caseDe(...souris);
    toile.classList.toggle("clic", Boolean(c) && !estTapis(c));
    toile.classList.toggle("tire", !c && Boolean(p && becIci(p)));
  }
});
const lacher = (ev) => {
  doigts.delete(ev.pointerId);
  maintien = null;
  if (trace) {
    finirTapis();
    if (!outil) rendu.grille(0);
    return;
  }
  if (porte) {
    glisse = null;
    return reposerPorte(false);
  }
  if (!glisse) return;
  const g = glisse;
  glisse = null;
  if (g.efface || (g.bouge && !outil)) return;
  if (outil) {
    const p = caseDe(ev.clientX, ev.clientY, MACHINES[outil].n);
    if (p && acheter(outil, ...p, sens) && outil === "oeil") prendre(null);
    return;
  }
  const c = sousPointeur(ev.clientX, ev.clientY);
  if (c) ouvrirFiche(c);
};
// Le Modèle est haut : son corps couvre à l'écran des cases placées derrière lui.
const devantCoeur = (x, y) => {
  if (epreuve) return null;
  const [a, b] = rendu.ecran(MILIEU + 1.5, 1.3, MILIEU + 1.5),
    [c, d] = rendu.ecran(MILIEU + 3, 1.3, MILIEU);
  return Math.hypot(x - a, y - b) < Math.hypot(c - a, d - b) * 0.8 ? ile.choses.get(1) : null;
};
toile.addEventListener("pointerup", lacher);
toile.addEventListener("pointercancel", (ev) => {
  doigts.delete(ev.pointerId);
  if (porte) reposerPorte(true);
  trace = glisse = maintien = null;
});
toile.addEventListener("contextmenu", (ev) => ev.preventDefault());
const zoomer = (k) => {
  rendu.vue.vl = Math.min(46, Math.max(9, rendu.vue.vl * k));
};
toile.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    zoomer(ev.deltaY > 0 ? 1.12 : 0.89);
  },
  { passive: false },
);
addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    if (!$("#voile").hidden) fermer();
    else if (porte) {
      reposerPorte(true);
      glisse = null;
    } else if (outil) prendre(null);
    else fermerFiche();
  }
  if (ev.key.toLowerCase() === "r" && !ev.ctrlKey && !ev.metaKey) {
    if (porte) porte.c.r = (porte.c.r + 1) % 4;
    else if (outil) sens = (sens + 1) % 4;
    else if (choisie) {
      tourner(choisie);
      plop(400);
    }
  }
  if ((ev.key === " " || ev.key === "Enter") && document.activeElement === toile && !outil) {
    ev.preventDefault();
    if (!ev.repeat) cliquer(...rendu.ecran(MILIEU + 1.5, 2, MILIEU + 1.5));
  }
});

// ─ Fiche d'une machine ─
const ETATS = {
  attend: "Attend sa matière.",
  travaille: "Travaille.",
  bloque: "Bloquée : sa sortie est pleine.",
};
const ouvrirFiche = (c) => {
  choisie = c;
  const m = MACHINES[c.sorte],
    f = $("#fiche"),
    recette = m.sort
      ? `${
          Object.entries(m.entre)
            .map(([t, q]) => `${q} ${OBJETS[t].nom.toLowerCase()}${q > 1 ? "s" : ""}`)
            .join(" + ") || "rien"
        } → ${m.sort[1]} ${OBJETS[m.sort[0]].nom.toLowerCase()}${m.sort[1] > 1 ? "s" : ""}, en ${m.duree} s`
      : "";
  f.innerHTML = `<h3>${m.nom}</h3><p>${m.verbe}</p>${recette ? `<p><b>${recette}</b></p><p>${ETATS[c.etat] ?? ""}</p>` : ""}${m.vrai ? `<p class="vrai"><b>En vrai :</b> ${m.vrai}</p>` : ""}`;
  if (c.sorte === "trieur") {
    const z = el("div", "boutons");
    for (const [k, n] of [
      ["vrai", "Vrai"],
      ["faux", "Faux"],
      ...Object.keys(OBJETS)
        .filter((t) => t !== "bit")
        .map((t) => [t, OBJETS[t].nom]),
    ]) {
      const b = el("button", `coupe ${(c.filtre ?? "vrai") === k ? "noir" : "trait"}`, n);
      b.onclick = () => {
        c.filtre = k;
        ouvrirFiche(c);
        plop();
      };
      z.append(b);
    }
    f.append(z);
  }
  if (!m.fixe) {
    const z = el("div", "boutons"),
      t = el("button", "coupe jaune", "Tourner"),
      v = el("button", "coupe rouge", epreuve ? "Retirer" : "Revendre");
    t.onclick = () => {
      tourner(c);
      rendu.secouer(c);
      arreterEssai();
      plop(400);
    };
    v.onclick = () => vendre(c);
    z.append(t, v);
    f.append(z);
  }
  f.hidden = false;
  const [x, y] = rendu.ecran(c.x + c.n / 2, c.n * 0.9, c.y + c.n / 2),
    r = f.getBoundingClientRect();
  f.style.left = `${Math.min(innerWidth - r.width - 12, Math.max(12, x - r.width / 2))}px`;
  f.style.top = `${y - r.height - 24 > 8 ? y - r.height - 24 : Math.min(innerHeight - r.height - 12, y + 70)}px`;
  rendu.secouer(c);
  plop();
};
const fermerFiche = () => {
  choisie = null;
  $("#fiche").hidden = true;
};

// ─ Panneaux ─
let ouvert = null,
  retour = null;
const ouvrir = (nom) => {
  ouvert = nom;
  retour = document.activeElement;
  prendre(null);
  $("#voile").hidden = false;
  const p = $("#panneau");
  p.style.animation = "none";
  void p.offsetWidth;
  p.style.animation = "";
  PANNEAUX[nom](p);
  p.focus();
  plop(200, 0.2);
};
const fermer = () => {
  const v = $("#voile");
  if (v.hidden) return;
  ouvert = null;
  plop(420, 0.08);
  v.hidden = true;
  retour?.focus?.();
};
$("#voile").addEventListener("click", (ev) => {
  if (ev.target.id === "voile") fermer();
});
const entete = (p, titre, texte) => {
  p.innerHTML = `<h2>${titre}</h2><p>${texte}</p>`;
  p.setAttribute("aria-label", titre);
  const f = el("button", "coupe trait fermer", "✕");
  f.setAttribute("aria-label", "Fermer");
  f.onclick = fermer;
  p.append(f);
};

const ICONES = {
  doigts: "coeur",
  annoteurs: "vrai",
  tapis2: "tapis",
  puits2: "puits",
  valeur1: "vecteur",
  couches: "decoupeur",
  relecture: "trieur",
  stagiaire: "slime",
  tapis3: "grue",
  valeur2: "idee",
  comptable: "agent",
  confiance: "reponse",
  valeur3: "cerveau",
  essaim: "agent",
  reve: "nuage",
  valeur4: "monde",
  instinct: "coeur",
  plans: "memoire",
  muscle: "decoupeur",
  depart: "donnee",
  rabais: "copieur",
  ile: "arbre",
  acquis: "boussole",
  vitesse: "velo",
  doute: "faux",
  valeur: "idee",
  acquis2: "cerveau",
  sieste: "nuage",
};
const TEINTE = {
  prise: "vert",
  prete: "jaune",
  chere: "trait",
  epreuve: "violet",
  cachee: "trait",
};
const arbre = (p, table, vise, achat) => {
  const ids = Object.keys(table),
    xs = ids.map((k) => table[k].x),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    PX = 158,
    PY = 138,
    z = el("div", "defile"),
    a = el("div", "arbre");
  const cx = (r) => (r.x - x0) * PX + 90,
    cy = (r) => r.y * PY + 82;
  a.style.width = `${(x1 - x0) * PX + 180}px`;
  a.style.height = `${Math.max(...ids.map((k) => table[k].y)) * PY + 160}px`;
  let traits = "";
  for (const id of ids)
    for (const de of table[id].apres ?? []) {
      // Un trait cassé en deux points, comme tracé sans règle.
      const A = table[de],
        B = table[id],
        ax = cx(A),
        ay = cy(A) + 6,
        bx = cx(B),
        by = cy(B) - 6,
        i = (traits.length % 7) - 3;
      traits += `<path class="lien ${eco.etatRecherche(S, id, table)}" d="M${ax} ${ay}L${ax + (bx - ax) * 0.28 + i * 2} ${ay + (by - ay) * 0.46}L${ax + (bx - ax) * 0.72 - i * 2} ${ay + (by - ay) * 0.6}L${bx} ${by}"/>`;
    }
  a.innerHTML = `<svg aria-hidden="true">${traits}</svg>`;
  for (const id of ids) {
    const r = table[id],
      etat = eco.etatRecherche(S, id, table),
      b = el(
        "button",
        `noeud ${etat} ${id === vise ? "vise" : ""}`,
        `<span class="rondelle coupe ${TEINTE[etat]}">${etat === "cachee" ? "?" : `<img alt="" src="${portraits[ICONES[id] ?? id]}">`}</span>${etat === "cachee" ? "" : `<b>${r.nom}</b>`}<small>${etat === "prise" ? "Acquis" : etat === "epreuve" ? "Épreuve" : etat === "cachee" ? "" : court(r.prix)}</small>`,
      );
    b.style.left = `${cx(r)}px`;
    b.style.top = `${cy(r)}px`;
    if (etat === "cachee") b.setAttribute("aria-label", "Recherche cachée");
    b.onclick = () => {
      if (id === vise && etat === "prete") achat(id, b);
      else {
        const h = z.scrollTop;
        redessiner(id);
        $(".defile", p).scrollTop = h;
      }
    };
    a.append(b);
  }
  const redessiner = (v) => PANNEAUX[ouvert](p, v);
  z.append(a);
  p.append(z);
  const r = table[vise],
    etat = r && eco.etatRecherche(S, vise, table),
    d = el(
      "div",
      "detail",
      r
        ? `<div><b>${etat === "cachee" ? "Encore cachée" : r.nom}${r.an && etat !== "cachee" ? `, ${r.an}` : ""}</b><p>${etat === "cachee" ? "Prends d'abord la recherche du dessus." : r.texte}${etat === "epreuve" ? ` Demande l'épreuve « ${EPREUVES[r.epreuve].nom} ».` : ""}</p></div>`
        : "<div><b>Choisis un rond.</b><p>Un trait montre ce qui vient avant.</p></div>",
    );
  if (r && etat !== "cachee" && etat !== "prise") {
    const b = el(
      "button",
      `coupe ${etat === "prete" ? "jaune" : etat === "epreuve" ? "violet" : "trait"}`,
      etat === "epreuve" ? "Y aller" : `${court(r.prix)}`,
    );
    b.disabled = etat === "chere";
    b.onclick = () => (etat === "epreuve" ? entrerEpreuve(r.epreuve) : achat(vise, b));
    d.append(b);
  }
  p.append(d);
  const v = $(".vise", a) ?? $(".prete", a) ?? $$(".chere, .epreuve", a)[0];
  if (v) z.scrollTop = v.offsetTop - z.clientHeight / 2;
  z.scrollLeft = (a.offsetWidth - z.clientWidth) / 2;
};
const chercherRecherche = (id) => {
  if (eco.etatRecherche(S, id) !== "prete") return;
  S.tokens -= RECHERCHES[id].prix;
  S.recherches[id] = 1;
  brancher();
  refaireBoutique();
  refaireNiveaux();
  plop(500, 0.25);
};
const epreuveOuverte = (id) => {
  const l = Object.keys(EPREUVES),
    i = l.indexOf(id);
  return i < 4 || (id === "memoire" ? e.ouvert.has("cerveau") : Boolean(S.epreuves[l[i - 1]]));
};

const PANNEAUX = {
  recherche: (p, vise) => {
    entete(p, "Recherche", `Tu as ${court(S.tokens)} tokens. Chaque rond change ton usine.`);
    arbre(p, RECHERCHES, vise, (id, b) => {
      chercherRecherche(id);
      PANNEAUX.recherche(p, id);
    });
  },
  poids: (p, vise) => {
    const n = eco.prochainPoids(S);
    entete(
      p,
      "Réentraîner",
      "Tu replies l'usine. Le Modèle repart de zéro, mais il garde ses poids pour toujours.",
    );
    const b = el(
        "div",
        "bilan",
        `<strong>+${court(n)}</strong><div>poids à gagner maintenant.<br>Tu en as ${court(S.poidsTotal)}, dont ${court(S.poids)} à dépenser.<br>Tes gains : ×${eco
          .effets({ ...S, recherches: {}, epreuves: {}, permanents: {} })
          .valeur.toFixed(1)
          .replace(".", ",")} grâce aux poids.</div>`,
      ),
      g = el("button", "coupe rouge grand", "Tout replier");
    g.disabled = !n;
    g.onclick = () => {
      reentrainer();
      PANNEAUX.poids(p);
    };
    b.append(g);
    p.append(b);
    arbre(p, POIDS, vise, (id) => {
      S.poids -= POIDS[id].prix;
      S.permanents[id] = 1;
      brancher();
      plop(560, 0.25);
      PANNEAUX.poids(p, id);
    });
  },
  epreuves: (p) => {
    entete(
      p,
      "Épreuves",
      "Construis un circuit avec des transistors. Chaque réussite multiplie tes gains pour toujours.",
    );
    const z = el("div", "defile"),
      c = el("div", "cartes");
    for (const [id, v] of Object.entries(EPREUVES)) {
      const ok = epreuveOuverte(id),
        fait = S.epreuves[id],
        b = el(
          "button",
          `coupe carte ${fait ? "vert" : ok ? "violet" : "trait"}`,
          `<b>${ok ? v.nom : "?"}</b><span>${ok ? v.texte : "Réussis l'épreuve d'avant."}</span><em>${fait ? "Réussie" : `Gains ×${String(v.gain).replace(".", ",")}`}</em>`,
        );
      b.disabled = !ok;
      b.onclick = () => entrerEpreuve(id);
      c.append(b);
    }
    z.append(c);
    p.append(z);
  },
  options: (p) => {
    entete(p, "Options", "Le jeu se sauvegarde tout seul dans ton navigateur.");
    const z = el("div", "defile"),
      r = el("div", "reglages");
    const choix = (nom, liste, lu, pose) => {
      const l = el("div", "reglage", `<span>${nom}</span>`),
        c = el("div", "choix");
      for (const [v, t] of liste) {
        const b = el("button", `coupe ${lu() === v ? "noir" : "trait"}`, t);
        b.setAttribute("aria-pressed", lu() === v);
        b.onclick = () => {
          pose(v);
          appliquer();
          PANNEAUX.options(p);
          plop();
        };
        c.append(b);
      }
      l.append(c);
      r.append(l);
    };
    choix(
      "Animations",
      [
        [1, "Toutes"],
        [0.35, "Douces"],
        [0, "Aucune"],
      ],
      () => reglages.mouvement,
      (v) => (reglages.mouvement = v),
    );
    choix(
      "Lumière",
      [
        [false, "Jour"],
        [true, "Nuit"],
      ],
      () => reglages.nuit,
      (v) => (reglages.nuit = v),
    );
    choix(
      "Flèches des tapis",
      [
        [true, "Toujours"],
        [false, "Quand je pose"],
      ],
      () => reglages.fleches,
      (v) => (reglages.fleches = v),
    );
    choix(
      "Sons",
      [
        [true, "Oui"],
        [false, "Non"],
      ],
      () => reglages.son,
      (v) => (reglages.son = v),
    );
    choix(
      "Image",
      [
        [true, "Belle"],
        [false, "Légère"],
      ],
      () => reglages.belle,
      (v) => (reglages.belle = v),
    );
    choix(
      "Plein écran",
      [
        [true, "Oui"],
        [false, "Non"],
      ],
      () => Boolean(document.fullscreenElement),
      (v) =>
        (v ? document.documentElement.requestFullscreen() : document.exitFullscreen()).then(
          () => ouvert === "options" && PANNEAUX.options(p),
          () => dire("Ton navigateur refuse le plein écran.", 5),
        ),
    );
    const t = el("label", "reglage", "<span>Couleur de l'île</span>"),
      s = el("select", "");
    for (const k of Object.keys(TERRES))
      s.append(
        new Option(k === "dark" ? "dark (thème du terminal)" : k, k, false, k === reglages.theme),
      );
    s.onchange = () => {
      reglages.theme = s.value;
      appliquer();
    };
    t.append(s);
    r.append(t);
    const b = el("div", "boutons"),
      q = el("a", "coupe bleu grand", "Revenir au portfolio"),
      x = el("button", "coupe rouge", "Effacer ma partie");
    q.href = "/";
    q.style.textDecoration = "none";
    x.onclick = () => {
      if (x.dataset.sur) {
        localStorage.removeItem(CLE);
        params.set("fixe", 1);
        location.reload();
      }
      x.dataset.sur = 1;
      x.textContent = "Sûr ? Clique encore";
    };
    b.append(q, x);
    r.append(b);
    z.append(r);
    p.append(z);
  },
  fin: (p) => {
    entete(
      p,
      "Il voit tout.",
      `Le Grand Œil a mangé ${MONDES_FIN} mondes. Il sait ce que tu vas cliquer. Tu fais quoi ?`,
    );
    const b = el("div", "boutons");
    for (const [k, t, c, d] of [
      [
        "debranche",
        "Je le débranche",
        "vert",
        "L'œil se ferme. L'île respire. Tu gardes tes machines, et tes choix.",
      ],
      [
        "regarde",
        "Je le laisse regarder",
        "violet",
        "Il cligne. Il a déjà rangé ton choix dans un dossier.",
      ],
    ]) {
      const q = el("button", `coupe grand ${c}`, t);
      q.onclick = () => {
        S.fin = k;
        entete(p, k === "regarde" ? "Il savait." : "Bonne nuit, l'Œil.", d);
        if (k === "debranche") {
          const o = [...ile.choses.values()].find((v) => v.sorte === "oeil");
          if (o) {
            rendu.eclater(o.x + 1.5, 2, o.y + 1.5, "violet", 90, 2.2);
            retirer(ile, o);
          }
        }
        garder();
      };
      b.append(q);
    }
    p.append(b);
  },
};
$$("#barre [data-panneau]").forEach((b) =>
  b.addEventListener("click", () => ouvrir(b.dataset.panneau)),
);
$("#agrandir").addEventListener("click", () => {
  const i = ILES[S.ile + 1];
  if (!i || S.tokens < i.prix) return dire(`Il faut ${court(i.prix)} tokens pour étirer l'île.`, 4);
  S.tokens -= i.prix;
  S.ile++;
  poserIle();
  rendu.vue.secousse = 0.35;
  plop(120, 0.4);
});

const reentrainer = () => {
  if (S.permanents.plans)
    fantomes = [...ile.choses.values()]
      .filter((c) => c.sorte !== "coeur")
      .map((c) => [c.sorte, c.x, c.y, c.r, c.filtre])
      .sort((a, b) => MACHINES[a[0]].prix - MACHINES[b[0]].prix);
  else fantomes = [];
  for (const c of ile.choses.values())
    if (c.sorte !== "coeur")
      rendu.eclater(c.x + c.n / 2, 0.4, c.y + c.n / 2, couleurMiettes(c.sorte), 5 * c.n, 1.3);
  eco.reentrainer(S);
  revenu = 0;
  fenetre = [];
  nouvelleIle();
  poserIle();
  refaireBoutique();
  refaireNiveaux();
  plop(90, 0.6);
};
const rebatir = () => {
  for (let k = 0, n = 0; k < fantomes.length && n < 3; k++) {
    const [sorte, x, y, r, filtre] = fantomes[k];
    if (!e.ouvert.has(sorte) || S.tokens < prixDe(sorte)) continue;
    const c = acheter(sorte, x, y, r, filtre ? { filtre } : {});
    if (c || !possible(ile, sorte, x, y)) {
      if (c || dansIle(x, y)) {
        fantomes.splice(k--, 1);
        n++;
      }
    }
  }
};

// ─ Épreuves ─
const entrerEpreuve = (id) => {
  const v = EPREUVES[id],
    [L, H] = v.taille ?? TAILLE_EPREUVE,
    b = creer(L, { libre: (_, y) => y < H, tapis: 2.5 });
  fermer();
  prendre(null);
  epreuve = { id, b, L, H, marche: false };
  v.entrees.forEach((_, i) =>
    poser(b, "source", 0, v.entrees.length === 1 ? H >> 1 : i ? H - 3 : 2, 1),
  );
  poser(b, "cible", L - 1, H >> 1, 1);
  document.body.classList.add("enAtelier");
  $("#atelier").hidden = false;
  rendu.terrain({ cadre: [0, 0, L, H], marge: 0.6 });
  Object.assign(rendu.vue, { vx: L / 2, vz: H / 2, vl: L * 1.12 });
  if (H < L) ((rendu.vue.vz += 1.4), (rendu.vue.vx += 1.4));
  refaireBoutique();
  majAtelier();
};
const sortirEpreuve = () => {
  epreuve = null;
  prendre(null);
  document.body.classList.remove("enAtelier");
  $("#atelier").hidden = true;
  poserIle();
  refaireBoutique();
};
const suites = (n) =>
  EPREUVES[epreuve.id].entrees.map((_, i) => graine(7 + n + i, LONGUEUR_EPREUVE));
const arreterEssai = () => {
  if (!epreuve?.marche) return;
  epreuve.marche = false;
  for (const c of epreuve.b.choses.values()) {
    remettre(c);
  }
  majAtelier();
};
const lancerEssai = () => {
  arreterEssai();
  let i = 0;
  const s = suites(0);
  for (const c of epreuve.b.choses.values()) {
    remettre(c);
    if (c.sorte === "source") c.suite = s[i++];
  }
  epreuve.marche = true;
  epreuve.vus = -1;
  majAtelier();
};
const cibleEpreuve = () => [...epreuve.b.choses.values()].find((c) => c.sorte === "cible");
const majAtelier = () => {
  const v = EPREUVES[epreuve.id],
    s = suites(0),
    voulu = attendu(v, s),
    recus = cibleEpreuve().recus,
    a = $("#atelier"),
    n = recus.length;
  if (epreuve.vus === n && epreuve.marche) return;
  epreuve.vus = n;
  const faux = recus.findIndex((r, i) => i < LONGUEUR_EPREUVE && r !== voulu[i]),
    gagne = faux < 0 && n >= LONGUEUR_EPREUVE,
    ligne = (nom, l, f = () => "") =>
      `<div><span>${nom}</span>${Array.from({ length: LONGUEUR_EPREUVE }, (_, i) => `<i class="${l[i] === undefined ? "" : l[i] ? "v" : "f"} ${f(i)}">${l[i] === undefined ? "" : l[i] ? "V" : "F"}</i>`).join("")}</div>`;
  a.innerHTML = `<h3>${v.nom}</h3><p>${gagne ? "Réussi ! Tes gains montent pour toujours." : faux >= 0 ? "Pas encore : regarde le premier bit qui diffère." : v.texte}</p><div class="bits">${v.entrees.map((k, i) => ligne(`Entrée ${k}`, s[i])).join("")}${ligne("Attendu", voulu)}${ligne("Reçu", recus, (i) => (i === faux ? "rate" : ""))}</div>`;
  const z = el("div", "boutons");
  for (const [t, c, f] of [
    [
      epreuve.marche ? "Arrêter" : "Lancer",
      "vert",
      () => (epreuve.marche ? arreterEssai() : lancerEssai()),
    ],
    ["Montrer une solution", "trait", montrerSolution],
    ["Revenir à l'île", "trait", sortirEpreuve],
  ]) {
    const b = el("button", `coupe ${c}`, t);
    b.onclick = f;
    z.append(b);
  }
  a.append(z);
  if (gagne && !S.epreuves[epreuve.id]) {
    S.epreuves[epreuve.id] = 1;
    brancher();
    const c = cibleEpreuve();
    rendu.eclater(c.x + 0.5, 0.9, c.y + 0.5, "menthe", 60, 1.6);
    plop(600, 0.4);
  }
};
const montrerSolution = () => {
  arreterEssai();
  for (const c of [...epreuve.b.choses.values()])
    if (!MACHINES[c.sorte].fixe) retirer(epreuve.b, c);
  for (const p of SOLUTIONS[epreuve.id])
    if (!MACHINES[p.sorte].fixe) poser(epreuve.b, p.sorte, p.x, p.y, p.r);
  epreuve.vus = -1;
  majAtelier();
};

const poserIle = () => {
  const c = ILES[S.ile].cote,
    m = (COTE - c) / 2;
  rendu.terrain({ cadre: [m, m, COTE - m, COTE - m], marge: 2.9 });
  Object.assign(rendu.vue, { vx: COTE / 2, vz: COTE / 2, vl: Math.min(26, 11 + c * 0.7) });
};
// Les flèches gênent la lecture de l'usine, mais il en faut pour poser un tapis dans le bon sens.
const montrerSens = () => {
  rendu.fleches = reglages.fleches || Boolean(trace || (outil && FLUX.includes(outil)));
};
const appliquer = () => {
  document.body.dataset.mouvement = reglages.mouvement;
  document.body.classList.toggle("nuit", reglages.nuit);
  rendu.nuit(reglages.nuit, params.has("fixe"));
  rendu.mouvement(reglages.mouvement);
  rendu.teinter(reglages.theme);
  rendu.finesse = reglages.belle ? 1.75 : 1;
  rendu.lueur = reglages.belle;
  montrerSens();
  document.body.style.background = TERRES[reglages.theme]?.[0];
};

// ─ Boucle ─
const lireEvenements = () => {
  for (const v of ile.evenements) {
    if (v.type === "mange") {
      const vrai = v.o.v,
        gain = vrai ? eco.valeur(S, e, v.o.t) : 0;
      S.confiance += ((vrai ? 1 : 0) - S.confiance) * 0.04;
      gagner(gain);
      fenetre.push([S.temps, gain]);
      ile.recu = true;
      if (!epreuve && S.temps - affiche > 0.5) {
        affiche = S.temps;
        rendu.secouer(v.c);
        const p = rendu.ecran(MILIEU + 1.5, 3, MILIEU + 1.5);
        envoler(vrai ? `+${court(gain)}` : "Faux !", ...p);
      }
    } else if (v.type === "vu") {
      S.mondes++;
      if (S.mondes >= MONDES_FIN && !S.fin && !ouvert) {
        S.fin = "vu";
        ouvrir("fin");
      }
    }
  }
  ile.evenements.length = 0;
  if (epreuve) epreuve.b.evenements.length = 0;
};
let affiche = -1,
  reste = 0,
  avant = performance.now(),
  lent = 0,
  secondes = 0,
  auto = 0;
const pasDeJeu = () => {
  S.temps += TICK;
  avancerPas(ile);
  if (epreuve?.marche) avancerPas(epreuve.b);
};
const calculs = (dt) => {
  reste = Math.min(reste + dt, 0.4);
  while (reste >= TICK) {
    pasDeJeu();
    reste -= TICK;
  }
  lireEvenements();
  if (maintien !== null && (maintien -= dt) <= 0) {
    maintien = 0.2;
    cliquer(...souris);
  }
  if (e.auto) {
    auto += dt * e.auto;
    const n = Math.floor(auto);
    auto -= n;
    if (n) gagner(n * eco.valeurClic(S, e, revenu));
  }
  lent += dt;
  if (lent < 0.12) return;
  parole -= lent;
  secondes += lent;
  lent = 0;
  while (fenetre.length && fenetre[0][0] < S.temps - 12) fenetre.shift();
  revenu = fenetre.reduce((s, f) => s + f[1], 0) / Math.min(12, Math.max(2, S.temps));
  if (fantomes.length) rebatir();
  if (e.achete)
    for (const m of PRODUCTION)
      if (MACHINES[m].niveau && e.ouvert.has(m)) {
        const p = eco.prixNiveau(S, m);
        if (p < S.tokens * 0.1) monterNiveau(m);
      }
  majAffichage();
  if (epreuve) majAtelier();
  if (secondes > 10) {
    secondes = 0;
    garder();
  }
};
const boucle = (t) => {
  const dt = Math.min(0.1, (t - avant) / 1000);
  avant = t;
  if (!pause) {
    calculs(dt);
    apercu();
    rendu.image(plateau(), dt);
  }
  requestAnimationFrame(boucle);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    garder();
    S.parti = Date.now();
  } else if (S.parti) {
    const s = Math.min((Date.now() - S.parti) / 1000, e.sieste * 3600);
    gagner(s * revenu);
    S.parti = 0;
    avant = performance.now();
  }
});

for (const [p, m] of [
  ["recherche", "idee"],
  ["epreuves", "nand"],
  ["poids", "cerveau"],
  ["options", "non"],
])
  $(`[data-panneau="${p}"] img`).src = portraits[m];
$("#agrandir img").src = portraits.arbre;

reprendre();
appliquer();
poserIle();
refaireBoutique();
refaireNiveaux();
majAffichage();
$("#attente").classList.add("fini");
requestAnimationFrame(boucle);

// Entrée des essais automatiques : poser un état, avancer le temps, mesurer.
window.jeu = {
  get S() {
    return S;
  },
  get ile() {
    return ile;
  },
  get epreuve() {
    return epreuve;
  },
  rendu,
  reglages,
  appliquer,
  ouvrir,
  fermer,
  entrerEpreuve,
  sortirEpreuve,
  montrerSolution,
  lancerEssai,
  prendre,
  ouvrirFiche,
  poserIle,
  reentrainer,
  court,
  charger: (etat, plan) => {
    Object.assign(S, etat);
    nouvelleIle();
    poserIle();
    brancher();
    for (const p of plan) poser(ile, p.sorte, p.x, p.y, p.r);
    refaireBoutique();
    refaireNiveaux();
  },
  avancer: (s) => {
    for (let k = 0; k < s / TICK; k++) {
      pasDeJeu();
      if (k % 20 === 0) lireEvenements();
    }
    lireEvenements();
    lent = 1;
    calculs(0);
  },
  pause: (v) => (pause = v),
  image: (dt) => {
    apercu();
    rendu.image(plateau(), dt);
  },
  viser: (x, y) => (souris = [x, y]),
};
if (params.has("scene")) (await import("./scenes.js")).installer(window.jeu, params.get("scene"));
window.jeuPret = "ok";
