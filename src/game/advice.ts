// Ce que le jeu dit au joueur : la prochaine étape, et la raison d'un refus.

import { type Board, countOf, pieceAt } from "./engine.ts";
import {
  CHAIN,
  type ChainKind,
  MACHINES,
  type MachineKind,
  RESEARCHES,
  RESEARCH_IDS,
  type ResearchId,
  TRIALS,
} from "./data.ts";
import type { Refusal, Route } from "./route.ts";
import { isMachine, portsOf } from "./pieces.ts";
import type { Session } from "./session.ts";
import { short } from "./economy.ts";

const REASONS: Record<Exclude<Refusal, "tooDear">, string> = {
    bridgeBend: "Un Pont se traverse tout droit.",
    bridgeLocked: "Il faut un Pont pour croiser ce tapis. Une recherche le débloque.",
    diverted: "Ce tapis part déjà d'un autre côté.",
    facing: "Ces deux tapis se font face.",
    occupied: "Une machine bloque le passage.",
    outside: "L'île s'arrête ici.",
    wrongSide: "L'entrée est de l'autre côté.",
  },
  USES: Record<Exclude<MachineKind, "modem">, string> = {
    agent: "L'Agent transforme deux réponses et un vecteur en action.",
    chip: "Change les jetons en vecteurs avec la Puce à vecteurs.",
    computer:
      "Le Petit PC coupe tes données en jetons. Relie une Box à son entrée, puis sa sortie au Modèle.",
    eye: "Le Grand Œil attend tes mondes…",
    gpu: "La Carte graphique répond. Attention, elle se trompe parfois.",
    lavaLamp: "La Lampe à lave tire une idée de trois vecteurs.",
    worldServer: "Le Serveur-monde rejoue tes actions dans un petit monde.",
  },
  AFTER_MODEM: ReadonlyArray<Exclude<ChainKind, "modem"> | "eye"> = [
    ...CHAIN.filter((kind) => {
      return kind !== "modem";
    }),
    "eye",
  ];

export const lackText = (missing: number): string => {
  return `Il te manque ${short(Math.ceil(missing))} token${missing > 1 ? "s" : ""}.`;
};

export const refusalText = (board: Board, { cells, missing, refusal }: Route): string => {
  if (!refusal) {
    return "";
  }

  if (refusal === "tooDear") {
    return lackText(missing);
  }

  const cell = cells.find((candidate) => {
      return candidate.refusal;
    }),
    piece = cell && pieceAt(board, cell.x, cell.y);

  if (refusal === "wrongSide" && piece && portsOf(piece).inputs.length === 0) {
    return "Cette machine ne reçoit rien.";
  }

  return REASONS[refusal];
};

const works = ({ board }: Session, kind: MachineKind): boolean => {
    return [...board.pieces.values()].some((piece) => {
      return piece.kind === kind && isMachine(piece) && piece.made > 0;
    });
  },
  // La première recherche encore à prendre sur le chemin de celle que le joueur vise.
  firstMissing = ({ game }: Pick<Session, "game">, id: ResearchId): ResearchId => {
    const parent = RESEARCHES[id].after.find((candidate) => {
      return !game.researches.has(candidate);
    });

    return parent ? firstMissing({ game }, parent) : id;
  },
  toUnlock = (session: Session, kind: MachineKind): string => {
    const goal = RESEARCH_IDS.find((id) => {
      return RESEARCHES[id].unlocks?.includes(kind);
    });

    if (!goal) {
      return "";
    }

    const { name, price, trial } = RESEARCHES[firstMissing(session, goal)];

    return trial && !session.game.trials.has(trial)
      ? `Réussis l'épreuve « ${TRIALS[trial].name} » pour débloquer : ${MACHINES[kind].name}.`
      : `Prochaine recherche : ${name}, ${short(price)} tokens.`;
  };

// La prochaine étape. Il y en a toujours une.
export const advice = (session: Session): string => {
  const { board, effects, game, ghosts } = session;

  if (ghosts.length > 0) {
    return `Ton usine se rebâtit. Encore ${ghosts.length} pièce${ghosts.length > 1 ? "s" : ""}.`;
  }

  if (countOf(board, "modem") === 0) {
    return game.tokens < MACHINES.modem.price
      ? "Clique sur le Modèle, le grand cube. Chaque clic te donne un token."
      : "Achète une Box internet, puis pose-la sur l'île.";
  }

  if (session.gains.length === 0 && game.researches.size === 0) {
    return "Tire un tapis depuis la sortie de la Box, jusqu'au Modèle.";
  }

  for (const kind of AFTER_MODEM) {
    if (!effects.unlocked.has(kind)) {
      return toUnlock(session, kind);
    }

    if (!works(session, kind)) {
      return USES[kind];
    }
  }

  return "Nourris l'Œil. Ou pas.";
};
