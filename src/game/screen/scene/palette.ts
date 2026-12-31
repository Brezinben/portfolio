// Ce que le code sait du fichier 3D : les noms des modèles. Le sol et la mer suivent le thème.

import type { ItemKind, PieceKind } from "../../data.ts";

// Le nom de chaque modèle dans le fichier 3D.
export const MODELS: Record<PieceKind, string> = {
  agent: "agent",
  battery: "source",
  belt: "tapis",
  bridge: "pont",
  chip: "boussole",
  computer: "decoupeur",
  core: "coeur",
  crane: "grue",
  eye: "oeil",
  filter: "trieur",
  gpu: "cerveau",
  hub: "copieur",
  inverter: "non",
  judge: "cible",
  lavaLamp: "projecteur",
  memory: "memoire",
  modem: "puits",
  splitter: "separateur",
  transistor: "nand",
  worldServer: "maquette",
};

export const ITEM_MODELS: Record<Exclude<ItemKind, "bit">, string> = {
  action: "action",
  answer: "reponse",
  chunk: "morceau",
  sample: "donnee",
  thought: "idee",
  vector: "vecteur",
  world: "monde",
};

// La peinture qui donne sa teinte à chaque objet, dans le fichier 3D.
export const ITEM_PAINTS: Record<Exclude<ItemKind, "bit">, string> = {
  action: "lueur-action",
  answer: "lueur-reponse",
  chunk: "lueur-jeton",
  sample: "lueur-donnee",
  thought: "lueur-idee",
  vector: "lueur-vecteur",
  world: "lueur-monde",
};

// La mer, puis l'île.
const LANDS = {
  azureus: ["#1a7cc2", "#7fcdf8"],
  bordo: ["#a63c66", "#f3a2bb"],
  dark: ["#2c4fd0", "#5f86ea"],
  hibernus: ["#58a9c8", "#e6f5f9"],
  light: ["#6fa0f2", "#c4daff"],
  lux: ["#2d9a98", "#f3e2b2"],
  noctis: ["#0d8a86", "#6be0c0"],
  uva: ["#6450d6", "#b6a8ff"],
} as const;

const isLand = (theme: string): theme is keyof typeof LANDS => {
  return Object.hasOwn(LANDS, theme);
};

export const landOf = (theme: string): readonly [string, string] => {
  return LANDS[isLand(theme) ? theme : "dark"];
};

export const LAND_NAMES: ReadonlyArray<string> = Object.keys(LANDS);
