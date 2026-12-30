// Les règles du jeu « Un token à la fois ».
//
// La façade : l'affichage et les tests passent par cette porte, jamais par un module de
// « game/ ». Elle n'expose que ce qui a un consommateur.
export {
  type ChainKind,
  ISLANDS,
  type ItemKind,
  MACHINES,
  type PieceKind,
  RESEARCHES,
  RESEARCH_IDS,
  type ResearchId,
  TRIAL_IDS,
  type TrialId,
  UPGRADES,
  UPGRADE_IDS,
  type UpgradeId,
  WORLDS_TO_FINISH,
} from "./game/data.ts";
export { type Item, type Piece, portsOf } from "./game/pieces.ts";
export {
  type BoardEvent,
  canPlace,
  createBoard,
  drain,
  pieceAt,
  place,
  putBack,
  remove,
  rotate,
  step,
} from "./game/engine.ts";
export { type Purse, layRoute, planRoute } from "./game/route.ts";
export { buildPlan } from "./game/plan.ts";
export { openTrial, readTrial, showSolution, startTrial, stopTrial } from "./game/trials.ts";
export {
  type Effects,
  type Game,
  buy,
  buyRoute,
  clickValue,
  earn,
  effectsOf,
  feed,
  growIsland,
  levelPrice,
  newGame,
  pendingWeights,
  piecePrice,
  purseOf,
  qualityAt,
  raiseLevel,
  researchState,
  retrain,
  sell,
  short,
  speedOf,
  takeResearch,
  takeUpgrade,
  tune,
  upgradeState,
  valueOf,
} from "./game/economy.ts";
