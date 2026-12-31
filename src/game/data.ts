// Toutes les valeurs et tous les textes du jeu. Le moteur, l'économie, l'affichage et la partie
// simulée lisent ce seul fichier.

export const TICK = 1 / 20;

export type ItemKind =
  | "action"
  | "answer"
  | "bit"
  | "chunk"
  | "sample"
  | "thought"
  | "vector"
  | "world";

const MACHINE_KINDS = [
  "modem",
  "computer",
  "chip",
  "lavaLamp",
  "gpu",
  "agent",
  "worldServer",
  "eye",
] as const;
const FLOW_KINDS = ["belt", "splitter", "bridge", "filter", "crane"] as const;

export type MachineKind = (typeof MACHINE_KINDS)[number];
export type FlowKind = (typeof FLOW_KINDS)[number];
export type LogicKind = "hub" | "inverter" | "memory" | "transistor";
export type FixedKind = "battery" | "core" | "judge";
export type PricedKind = FlowKind | MachineKind;
// Ce que le joueur peut poser. Une pièce de logique ne vit que dans une épreuve : elle est gratuite.
export type BuildKind = LogicKind | PricedKind;
export type PieceKind = FixedKind | LogicKind | PricedKind;

// L'ordre suit la chaîne : l'objet d'un maillon profite de la qualité de tous les maillons d'avant.
export const CHAIN = [
  "modem",
  "computer",
  "chip",
  "lavaLamp",
  "gpu",
  "agent",
  "worldServer",
] as const;
export type ChainKind = (typeof CHAIN)[number];

const BASE_KINDS: ReadonlyArray<MachineKind> = ["modem", "computer", "chip", "lavaLamp"],
  UPPER_KINDS: ReadonlyArray<MachineKind> = ["gpu", "agent"];

export interface ItemSpec {
  name: string;
  value: number;
}

export const ITEMS: Record<ItemKind, ItemSpec> = {
  action: { name: "Action", value: 8000 },
  answer: { name: "Réponse", value: 700 },
  bit: { name: "Bit", value: 0 },
  chunk: { name: "Jeton", value: 2 },
  sample: { name: "Donnée", value: 1 },
  thought: { name: "Idée", value: 120 },
  vector: { name: "Vecteur", value: 12 },
  world: { name: "Monde", value: 120_000 },
};

export interface Batch {
  count: number;
  kind: ItemKind;
}

// « fact » dit ce que la pièce représente vraiment. L'affichage la place après « En vrai : ».
export interface PieceSpec {
  fact?: string;
  name: string;
  purpose: string;
  size: number;
}

// Chaque pièce posée coûte « growth » fois plus que la précédente.
export interface PricedSpec extends PieceSpec {
  growth: number;
  price: number;
}

// Le Grand Œil n'a ni niveau ni produit : il est hors de la chaîne.
export interface MachineSpec extends PricedSpec {
  input: ReadonlyArray<Batch>;
  output?: Batch;
  seconds: number;
}

export const MACHINES: Record<ChainKind, MachineSpec & { levelPrice: number }> &
  Record<"eye", MachineSpec> = {
  agent: {
    fact: "Un agent boucle : il lit, il décide, il agit, il recommence.",
    growth: 1.5,
    input: [
      { count: 2, kind: "answer" },
      { count: 1, kind: "vector" },
    ],
    levelPrice: 6.7e7,
    name: "Agent",
    output: { count: 1, kind: "action" },
    price: 6.1e7,
    purpose: "Lit deux réponses et un vecteur, puis agit.",
    seconds: 4,
    size: 2,
  },
  chip: {
    fact: "Un embedding donne à chaque mot une direction. Deux mots proches pointent du même côté.",
    growth: 1.32,
    input: [{ count: 2, kind: "chunk" }],
    levelPrice: 6600,
    name: "Puce à vecteurs",
    output: { count: 1, kind: "vector" },
    price: 4900,
    purpose: "Change deux jetons en un vecteur.",
    seconds: 1,
    size: 2,
  },
  computer: {
    fact: "Un vrai tokeniseur découpe un texte en tokens.",
    growth: 1.28,
    input: [{ count: 1, kind: "sample" }],
    levelPrice: 250,
    name: "Petit PC",
    output: { count: 2, kind: "chunk" },
    price: 120,
    purpose: "Coupe une donnée en deux jetons.",
    seconds: 1,
    size: 2,
  },
  eye: {
    growth: 1e6,
    input: [{ count: 1, kind: "world" }],
    name: "Grand Œil",
    price: 2.9e24,
    purpose: "Avale des mondes. Il veut tout voir.",
    seconds: 1,
    size: 3,
  },
  gpu: {
    fact: "Un LLM écrit la suite la plus probable. Probable ne veut pas dire vrai.",
    growth: 1.42,
    input: [
      { count: 1, kind: "thought" },
      { count: 2, kind: "chunk" },
    ],
    levelPrice: 630_000,
    name: "Carte graphique",
    output: { count: 1, kind: "answer" },
    price: 540_000,
    purpose: "Fait tourner le LLM : une idée et deux jetons. Répond, et se trompe parfois.",
    seconds: 2,
    size: 2,
  },
  lavaLamp: {
    fact: "L'attention mélange les mots qui comptent les uns pour les autres.",
    growth: 1.36,
    input: [{ count: 3, kind: "vector" }],
    levelPrice: 17_000,
    name: "Lampe à lave",
    output: { count: 1, kind: "thought" },
    price: 13_000,
    purpose: "Chauffe trois vecteurs et en tire une idée.",
    seconds: 3,
    size: 2,
  },
  modem: {
    growth: 1.22,
    input: [],
    levelPrice: 60,
    name: "Box internet",
    output: { count: 1, kind: "sample" },
    price: 15,
    purpose: "Télécharge une donnée brute.",
    seconds: 2,
    size: 2,
  },
  worldServer: {
    fact: "Un world model prédit ce qui arrive après une action.",
    growth: 1.6,
    input: [
      { count: 2, kind: "action" },
      { count: 1, kind: "thought" },
    ],
    levelPrice: 1.8e12,
    name: "Serveur-monde",
    output: { count: 1, kind: "world" },
    price: 2e12,
    purpose: "Rejoue deux actions et une idée dans un petit monde.",
    seconds: 8,
    size: 2,
  },
};

const FLOW: Record<FlowKind, PricedSpec> = {
    belt: { growth: 1, name: "Tapis", price: 2, purpose: "Avance les objets d'une case.", size: 1 },
    bridge: {
      growth: 1.08,
      name: "Pont",
      price: 60,
      purpose: "Laisse deux tapis se croiser.",
      size: 1,
    },
    crane: {
      growth: 1.35,
      name: "Grue",
      price: 80_000,
      purpose: "Porte les objets six cases plus loin, au-dessus de tout.",
      size: 2,
    },
    filter: {
      growth: 1.12,
      name: "Pare-feu",
      price: 5000,
      purpose: "Laisse passer ce que tu choisis. Le reste part sur les côtés.",
      size: 1,
    },
    splitter: {
      growth: 1.08,
      name: "Switch",
      price: 40,
      purpose: "Envoie un objet devant, un à gauche, un à droite.",
      size: 1,
    },
  },
  LOGIC: Record<LogicKind, PieceSpec> = {
    hub: { name: "Hub USB", purpose: "Donne le même bit à toutes ses sorties.", size: 1 },
    inverter: { name: "Inverseur", purpose: "Change vrai en faux, et faux en vrai.", size: 1 },
    memory: {
      name: "Barrette mémoire",
      purpose: "Garde un bit et le rend au tour suivant. Commence par faux.",
      size: 1,
    },
    transistor: {
      fact: "Quelques transistors font une porte NAND. Avec elle seule, on construit n'importe quel calcul.",
      name: "Transistor",
      purpose: "Dit faux si ses deux entrées sont vraies. Sinon, dit vrai.",
      size: 1,
    },
  },
  FIXED: Record<FixedKind, PieceSpec> = {
    battery: { name: "Pile", purpose: "Donne les bits de l'épreuve.", size: 1 },
    core: {
      name: "Le Modèle",
      purpose: "Il mange tout. Chaque bouchée donne des tokens.",
      size: 3,
    },
    judge: { name: "Juge", purpose: "Compare chaque bit au résultat attendu.", size: 1 },
  };

export const PRICED: Record<PricedKind, PricedSpec> = { ...MACHINES, ...FLOW };
export const PIECES: Record<PieceKind, PieceSpec> = { ...PRICED, ...LOGIC, ...FIXED };

export const CRANE_REACH = 6;
// Une Carte graphique neuve se trompe une fois sur trois.
export const FIRST_ERROR_EVERY = 3;

// Le côté du plateau de l'île, et ses agrandissements : côté constructible, puis prix.
export const BOARD_SIDE = 35;
export const ISLANDS: ReadonlyArray<{ price: number; side: number }> = [
  { price: 0, side: 15 },
  { price: 1700, side: 19 },
  { price: 360_000, side: 23 },
  { price: 1.1e8, side: 29 },
  { price: 1.3e13, side: 35 },
];

export const RESEARCH_IDS = [
  "fingers",
  "splitter",
  "computer",
  "annotators",
  "chip",
  "soapyBelt",
  "wholeWeb",
  "lavaLamp",
  "filter",
  "taste",
  "crane",
  "hiddenLayers",
  "gpu",
  "review",
  "helper",
  "flyingBelt",
  "parameters",
  "agent",
  "accountant",
  "sources",
  "reasoning",
  "swarm",
  "worldServer",
  "dreams",
  "everything",
  "eye",
] as const;
export const UPGRADE_IDS = [
  "instinct",
  "blueprints",
  "muscle",
  "suitcase",
  "haggler",
  "firmGround",
  "learned",
  "reflexes",
  "doubt",
  "wisdom",
  "longMemory",
  "deepSleep",
] as const;
export const TRIAL_IDS = ["not", "and", "or", "xor", "memory", "parity", "rule110"] as const;
export type ResearchId = (typeof RESEARCH_IDS)[number];
export type UpgradeId = (typeof UPGRADE_IDS)[number];
export type TrialId = (typeof TRIAL_IDS)[number];

// Un nœud d'un des deux arbres : ce qu'il coûte, ce qui vient avant lui, et ses effets.
export interface TreeNode<Id extends string> {
  after: ReadonlyArray<Id>;
  autoClicks?: number;
  belt?: number;
  buysLevels?: boolean;
  click?: number;
  clickShare?: number;
  column: number;
  dreams?: boolean;
  errorEvery?: number;
  growth?: number;
  hoursAway?: number;
  keptIslands?: number;
  keptRows?: number;
  name: string;
  price: number;
  rebuilds?: boolean;
  row: number;
  speed?: { factor: number; kinds: ReadonlyArray<MachineKind> };
  start?: number;
  steadiness?: number;
  text: string;
  trial?: TrialId;
  trust?: number;
  unlocks?: ReadonlyArray<PricedKind>;
  value?: number;
  year?: string;
}

// Perdu à chaque réentraînement.
export const RESEARCHES: Record<ResearchId, TreeNode<ResearchId>> = {
  accountant: {
    after: ["helper", "parameters"],
    buysLevels: true,
    column: 2,
    name: "Agent comptable",
    price: 1.6e10,
    row: 7,
    text: "Il achète les niveaux rentables tout seul.",
  },
  agent: {
    after: ["gpu"],
    column: 0,
    name: "Des mains au cerveau",
    price: 5.9e7,
    row: 7,
    text: "Débloque l'Agent.",
    trial: "memory",
    unlocks: ["agent"],
    year: "2025",
  },
  annotators: {
    after: ["fingers"],
    clickShare: 0.04,
    column: 2,
    name: "Petites mains",
    price: 3900,
    row: 1,
    text: "Le clic gagne aussi 4 % de ta production.",
    year: "2009",
  },
  chip: {
    after: ["computer"],
    column: 0,
    name: "Des mots en flèches",
    price: 3000,
    row: 2,
    text: "Débloque la Puce à vecteurs.",
    unlocks: ["chip"],
    year: "2013",
  },
  computer: {
    after: ["fingers"],
    column: 0,
    name: "Couper les mots",
    price: 260,
    row: 1,
    text: "Débloque le Petit PC.",
    unlocks: ["computer"],
    year: "2015",
  },
  crane: {
    after: ["filter"],
    column: -3,
    name: "La grande grue",
    price: 110_000,
    row: 4,
    text: "Débloque la Grue.",
    unlocks: ["crane"],
  },
  dreams: {
    after: ["swarm"],
    column: -2,
    dreams: true,
    name: "Rêver ses données",
    price: 1.5e22,
    row: 9,
    text: "Un petit PC qui avale un monde va 4 fois plus vite pendant 60 s.",
  },
  everything: {
    after: ["worldServer"],
    column: 1,
    name: "Tout est lié",
    price: 2.4e22,
    row: 10,
    text: "Tout vaut 5 fois plus.",
    value: 5,
  },
  eye: {
    after: ["worldServer", "everything"],
    column: 0,
    name: "Il te regarde",
    price: 2.7e24,
    row: 11,
    text: "Débloque le Grand Œil.",
    unlocks: ["eye"],
  },
  filter: {
    after: ["soapyBelt"],
    column: -2,
    name: "Vrai ou faux",
    price: 18_000,
    row: 3,
    text: "Débloque le Pare-feu.",
    unlocks: ["filter"],
  },
  fingers: {
    after: [],
    click: 3,
    column: 0,
    name: "Dix doigts",
    price: 30,
    row: 0,
    text: "Le clic donne 3 fois plus.",
  },
  flyingBelt: {
    after: ["crane"],
    belt: 2,
    column: -3,
    name: "Tapis volant",
    price: 1.2e7,
    row: 5,
    text: "Tapis et grues encore 2 fois plus rapides.",
  },
  gpu: {
    after: ["lavaLamp"],
    column: 0,
    name: "Le grand mélange",
    price: 360_000,
    row: 5,
    text: "Débloque la Carte graphique.",
    trial: "xor",
    unlocks: ["gpu"],
    year: "2022",
  },
  helper: {
    after: ["hiddenLayers"],
    autoClicks: 4,
    column: 2,
    name: "Petit agent",
    price: 2.2e6,
    row: 5,
    text: "Il clique 4 fois par seconde à ta place.",
  },
  hiddenLayers: {
    after: ["lavaLamp", "taste"],
    column: 1,
    name: "Couches cachées",
    price: 220_000,
    row: 4,
    speed: { factor: 1.5, kinds: BASE_KINDS },
    text: "Machines de base 1,5 fois plus rapides.",
    year: "2012",
  },
  lavaLamp: {
    after: ["chip"],
    column: 0,
    name: "Faire attention",
    price: 8300,
    row: 3,
    text: "Débloque la Lampe à lave.",
    unlocks: ["lavaLamp"],
    year: "2017",
  },
  parameters: {
    after: ["gpu"],
    column: 1,
    name: "Plus de paramètres",
    price: 1.4e7,
    row: 6,
    text: "Tout vaut 3 fois plus.",
    value: 3,
  },
  reasoning: {
    after: ["agent"],
    column: 1,
    name: "Raisonner avant",
    price: 6.1e11,
    row: 8,
    text: "Tout vaut 4 fois plus.",
    value: 4,
  },
  review: {
    after: ["gpu"],
    column: -1,
    errorEvery: 5,
    name: "Relecture humaine",
    price: 9e6,
    row: 6,
    text: "Les cartes graphiques se trompent 1 fois sur 5.",
    year: "2022",
  },
  soapyBelt: {
    after: ["splitter"],
    belt: 2,
    column: -2,
    name: "Tapis savonné",
    price: 3300,
    row: 2,
    text: "Tapis et ponts 2 fois plus rapides.",
  },
  sources: {
    after: ["review"],
    column: -2,
    name: "Citer ses sources",
    price: 1.3e11,
    row: 7,
    text: "La confiance pèse 2 fois plus.",
    trust: 2,
  },
  splitter: {
    after: ["fingers"],
    column: -2,
    name: "Partager",
    price: 660,
    row: 1,
    text: "Débloque le Switch et le Pont.",
    unlocks: ["splitter", "bridge"],
  },
  swarm: {
    after: ["agent"],
    column: -1,
    name: "L'essaim",
    price: 8.4e11,
    row: 8,
    speed: { factor: 2, kinds: UPPER_KINDS },
    text: "Cartes graphiques et agents 2 fois plus rapides.",
  },
  taste: {
    after: ["wholeWeb"],
    column: 2,
    name: "Bon goût",
    price: 54_000,
    row: 3,
    text: "Tout vaut 2 fois plus.",
    value: 2,
  },
  wholeWeb: {
    after: ["annotators"],
    column: 2,
    name: "Tout le web",
    price: 5000,
    row: 2,
    speed: { factor: 2, kinds: ["modem"] },
    text: "Les box vont 2 fois plus vite.",
  },
  worldServer: {
    after: ["agent"],
    column: 0,
    name: "Jouer au monde",
    price: 4.2e11,
    row: 9,
    text: "Débloque le Serveur-monde.",
    unlocks: ["worldServer"],
  },
};

// Gardé pour toujours, et payé en poids.
export const UPGRADES: Record<UpgradeId, TreeNode<UpgradeId>> = {
  blueprints: {
    after: ["instinct"],
    column: -1,
    name: "Souvenir des plans",
    price: 2,
    rebuilds: true,
    row: 1,
    text: "Ton usine revient en fantôme et se rebâtit seule.",
  },
  deepSleep: {
    after: ["suitcase"],
    column: 2,
    hoursAway: 24,
    name: "Sommeil profond",
    price: 30,
    row: 4,
    text: "L'usine tourne 24 h sans toi, au lieu de 8 h.",
  },
  doubt: {
    after: ["firmGround", "learned"],
    column: -1,
    name: "Le doute",
    price: 40,
    row: 4,
    steadiness: 2,
    text: "Les cartes graphiques se trompent 2 fois moins.",
  },
  firmGround: {
    after: ["blueprints"],
    column: -1,
    keptIslands: 2,
    name: "Terre ferme",
    price: 8,
    row: 3,
    text: "L'île garde deux agrandissements.",
  },
  haggler: {
    after: ["blueprints"],
    column: -2,
    growth: 0.9,
    name: "Bon négociant",
    price: 6,
    row: 2,
    text: "Les prix montent moins vite.",
  },
  instinct: {
    after: [],
    column: 0,
    name: "Instinct",
    price: 1,
    row: 0,
    text: "Tout vaut 2 fois plus, pour toujours.",
    value: 2,
  },
  learned: {
    after: ["instinct"],
    column: 0,
    keptRows: 3,
    name: "Déjà appris",
    price: 12,
    row: 3,
    text: "Tu gardes les recherches jusqu'à la Lampe à lave.",
  },
  longMemory: {
    after: ["wisdom", "reflexes"],
    column: 1,
    keptRows: 7,
    name: "Longue mémoire",
    price: 150,
    row: 5,
    text: "Tu gardes les recherches jusqu'à l'Agent.",
  },
  muscle: {
    after: ["instinct"],
    click: 10,
    column: 1,
    name: "Mémoire du geste",
    price: 2,
    row: 1,
    text: "Le clic donne 10 fois plus.",
  },
  reflexes: {
    after: ["muscle"],
    column: 1,
    name: "Réflexes",
    price: 20,
    row: 3,
    speed: { factor: 1.5, kinds: MACHINE_KINDS },
    text: "Toutes les machines 1,5 fois plus rapides.",
  },
  suitcase: {
    after: ["muscle"],
    column: 2,
    name: "Valise",
    price: 3,
    row: 2,
    start: 5000,
    text: "Tu repars avec 5 000 tokens.",
  },
  wisdom: {
    after: ["learned"],
    column: 0,
    name: "Sagesse",
    price: 60,
    row: 4,
    text: "Tout vaut 5 fois plus, pour toujours.",
    value: 5,
  },
};

export const WORLDS_TO_FINISH = 400;

export type TrialPart = LogicKind | "belt" | "bridge";

// « rule » ouvre une règle neuve, avec sa mémoire à elle. La règle lit un bit par entrée.
export interface TrialSpec {
  gain: number;
  inputs: ReadonlyArray<string>;
  name: string;
  pieces: ReadonlyArray<TrialPart>;
  rule: () => (a: boolean, b: boolean) => boolean;
  size: readonly [number, number];
  text: string;
}

const LOGIC_PARTS: ReadonlyArray<TrialPart> = [
  "belt",
  "bridge",
  "hub",
  "inverter",
  "transistor",
  "memory",
];

export const TRIALS: Record<TrialId, TrialSpec> = {
  and: {
    gain: 1.1,
    inputs: ["A", "B"],
    name: "Les deux",
    pieces: ["belt", "transistor", "inverter"],
    rule: () => {
      return (a, b) => {
        return a && b;
      };
    },
    size: [13, 9],
    text: "Dis vrai seulement si A et B sont vrais.",
  },
  memory: {
    gain: 1.25,
    inputs: ["A"],
    name: "Se souvenir",
    pieces: LOGIC_PARTS,
    rule: () => {
      let previous = false;

      return (a) => {
        const changed = a !== previous;

        previous = a;

        return changed;
      };
    },
    size: [13, 9],
    text: "Dis vrai si A a changé depuis le tour d'avant.",
  },
  not: {
    gain: 1.1,
    inputs: ["A"],
    name: "Le contraire",
    pieces: ["belt", "transistor", "hub"],
    rule: () => {
      return (a) => {
        return !a;
      };
    },
    size: [13, 9],
    text: "Rends l'inverse de ce que tu reçois.",
  },
  or: {
    gain: 1.15,
    inputs: ["A", "B"],
    name: "Au moins un",
    pieces: ["belt", "transistor", "inverter"],
    rule: () => {
      return (a, b) => {
        return a || b;
      };
    },
    size: [13, 9],
    text: "Dis vrai si A ou B est vrai.",
  },
  parity: {
    gain: 1.4,
    inputs: ["A"],
    name: "Pair ou impair",
    pieces: LOGIC_PARTS,
    rule: () => {
      let odd = false;

      return (a) => {
        odd = odd !== a;

        return odd;
      };
    },
    size: [13, 9],
    text: "Dis vrai si tu as vu un nombre impair de vrais.",
  },
  rule110: {
    gain: 2,
    inputs: ["A"],
    name: "Règle 110",
    pieces: LOGIC_PARTS,
    rule: () => {
      let left = false,
        center = false;

      return (right) => {
        const next = (center || right) && !(left && center && right);

        left = center;
        center = right;

        return next;
      };
    },
    size: [17, 11],
    text: "Calcule la ligne suivante de la règle 110. Qui la réussit peut tout calculer.",
  },
  xor: {
    gain: 1.25,
    inputs: ["A", "B"],
    name: "L'un ou l'autre",
    pieces: ["belt", "bridge", "transistor", "inverter", "hub"],
    rule: () => {
      return (a, b) => {
        return a !== b;
      };
    },
    size: [13, 9],
    text: "Dis vrai si A et B sont différents. En 1969, un livre montre que le perceptron n'y arrive pas.",
  },
};
