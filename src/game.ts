// Les règles du jeu « Un token à la fois ».
//
// La façade : la page et les tests passent par cette porte. Elle n'expose que ce qui a un
// consommateur. L'écran du jeu, dans « game/screen/ », a sa propre porte : « open.ts ».
export {
  type ChainKind,
  ISLANDS,
  type ItemKind,
  MACHINES,
  type PieceKind,
  type PricedKind,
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
export {
  type Session,
  advance,
  clickCore,
  comeBack,
  finish,
  ghostsAshore,
  isEndingDue,
  newSession,
  passTrial,
  research,
  retrainFactory,
  upgrade,
} from "./game/session.ts";
export {
  aimAt,
  cancel,
  confirm,
  isOutlet,
  lift,
  newHand,
  pick,
  previewOf,
  pull,
  turnHand,
} from "./game/hand.ts";
export { advice, lackText } from "./game/advice.ts";
export { type Settings, readSave, writeSave } from "./game/save.ts";
export { buildPlan } from "./game/plan.ts";
export {
  advanceTrial,
  isTrialOpen,
  openTrial,
  readTrial,
  showSolution,
  startTrial,
  stopTrial,
  worksiteOf,
} from "./game/trials.ts";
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
