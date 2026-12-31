// Les panneaux qui font durer le jeu : la recherche, le réentraînement et la fin.

import { type Panel, openPanel } from "./panel.ts";
import { type Portraits, el, picture } from "./elements.ts";
import {
  RESEARCHES,
  RESEARCH_IDS,
  type ResearchId,
  TRIALS,
  type TrialId,
  UPGRADES,
  UPGRADE_IDS,
  type UpgradeId,
  WORLDS_TO_FINISH,
} from "../data.ts";
import { type Tree, type TreeEntry, treeOf } from "./tree.ts";
import { finish, research, retrainFactory, upgrade } from "../session.ts";
import {
  keptResearches,
  pendingWeights,
  researchState,
  short,
  tokensToNextWeight,
  upgradeState,
  weightBonus,
} from "../economy.ts";
import { MODELS } from "./scene/palette.ts";
import type { Play } from "./play.ts";
import { actionButton } from "./buttons.ts";
import { lackText } from "../advice.ts";

// Une recherche qui débloque une pièce montre cette pièce. Les autres nœuds montrent leur sujet.
const RESEARCH_IMAGES: Partial<Record<ResearchId, string>> = {
    accountant: "agent",
    annotators: "vrai",
    dreams: "nuage",
    everything: "monde",
    fingers: "coeur",
    flyingBelt: "grue",
    helper: "slime",
    hiddenLayers: "decoupeur",
    parameters: "idee",
    reasoning: "cerveau",
    review: "trieur",
    soapyBelt: "tapis",
    sources: "reponse",
    swarm: "agent",
    taste: "vecteur",
    wholeWeb: "puits",
  },
  UPGRADE_IMAGES: Record<UpgradeId, string> = {
    blueprints: "memoire",
    deepSleep: "nuage",
    doubt: "faux",
    firmGround: "arbre",
    haggler: "copieur",
    instinct: "coeur",
    learned: "boussole",
    longMemory: "cerveau",
    muscle: "decoupeur",
    reflexes: "velo",
    suitcase: "donnee",
    wisdom: "idee",
  },
  imageOf = (id: ResearchId): string => {
    const [piece] = RESEARCHES[id].unlocks ?? [];

    return RESEARCH_IMAGES[id] ?? (piece ? MODELS[piece] : MODELS.core);
  };

export interface PanelNeeds {
  closed: () => void;
  play: Play;
  portraits: Portraits;
  root: ParentNode;
  tryTrial: (id: TrialId) => void;
}

export interface RetrainNeeds extends PanelNeeds {
  // L'usine vient d'être rendue : l'île change sous le panneau.
  retrained: () => void;
}

// Montre le nœud que le joueur regardait, sinon le premier qu'il peut viser.
const selectNext = <Id extends string>(
  tree: Tree<Id>,
  entries: ReadonlyArray<TreeEntry<Id>>,
  chosen: Id | undefined,
): void => {
  const next = entries.find(({ state }) => {
      return state === "ready" || state === "dear";
    }),
    id = chosen ?? next?.id ?? entries[0]?.id;

  if (id) {
    tree.select(id);
  }
};

const fillResearch = (panel: Panel, needs: PanelNeeds, chosen?: ResearchId): void => {
  const { play, portraits } = needs,
    { game } = play.session,
    entries = RESEARCH_IDS.map((id) => {
      const { after, column, name, price, row, text, trial, year = "" } = RESEARCHES[id];

      return {
        after,
        column,
        id,
        image: picture(portraits, imageOf(id)),
        name,
        price,
        row,
        state: researchState(game, id),
        text,
        wait: trial ? `Demande l'épreuve « ${TRIALS[trial].name} ».` : "",
        year,
      };
    }),
    tree = treeOf({
      entries,
      take: ({ id, name, price }) => {
        if (research(play.session, id)) {
          play.sound.plop({ pitch: 500, seconds: 0.25 });
          play.voice.say(`${name} : acquis.`);
          fillResearch(panel, needs, id);
        } else {
          tree.answer(lackText(price - game.tokens));
        }
      },
      unit: "tokens",
      visit: ({ id }) => {
        const { trial } = RESEARCHES[id];

        if (trial) {
          panel.close();
          needs.tryTrial(trial);
        }
      },
    });

  panel.fill(
    el("p", {}, `Tu as ${short(game.tokens)} tokens. Chaque rond change ton usine.`),
    tree.element,
  );
  selectNext(tree, entries, chosen);
};

export const openResearch = (needs: PanelNeeds): void => {
  fillResearch(openPanel(needs.root, "Recherche", needs.closed), needs);
};

const plural = (count: number, word: string): string => {
    return `${short(count)} ${word}${count > 1 ? "s" : ""}`;
  },
  listOf = (title: string, lines: ReadonlyArray<string>): HTMLElement => {
    const entries = lines.map((line) => {
      return el("li", {}, line);
    });

    return el("div", {}, el("h3", {}, title), el("ul", {}, ...entries));
  },
  times = (earned: number): string => {
    return `×${weightBonus(earned).toFixed(1).replace(".", ",")}`;
  },
  losses = ({ session }: Play): Array<string> => {
    const { board, game } = session,
      // Le Modèle reste : il n'est pas à perdre.
      pieces = board.pieces.size - 1,
      lost = game.researches.size - keptResearches(game).length;

    return [
      plural(pieces, "pièce"),
      plural(Math.floor(game.tokens), "token"),
      "tous les niveaux",
      ...(lost > 0 ? [plural(lost, "recherche")] : []),
    ];
  },
  gains = ({ session }: Play): Array<string> => {
    const { effects, game } = session,
      gain = pendingWeights(game);

    return [
      `+${short(gain)} poids, pour toujours`,
      `des gains ${times(game.weightsEarned + gain)}, au lieu de ${times(game.weightsEarned)}`,
      "tes améliorations et tes épreuves",
      ...(effects.rebuilds ? ["les plans : ton usine se rebâtit seule"] : []),
    ];
  };

interface Answers {
  cancel: () => void;
  confirm: () => void;
}

// La question qui précède la perte : ce qui part, ce qui reste, et la réponse sûre en premier.
const askRetrain = (play: Play, { cancel, confirm }: Answers): HTMLElement => {
    return el(
      "section",
      { "aria-label": "Tout replier ?", class: "balance" },
      listOf("Tu perds", losses(play)),
      listOf("Tu gardes", gains(play)),
      el(
        "div",
        { class: "actions" },
        actionButton({ label: "Garder mon usine", press: cancel }),
        actionButton({ label: "Oui, tout replier", press: confirm, tone: "danger" }),
      ),
    );
  },
  // Le pied de l'arbre des améliorations, et le bouton qui rend l'usine.
  harvestOf = ({ session }: Play, ask: () => void): HTMLElement => {
    const { game } = session,
      gain = pendingWeights(game),
      words = el(
        "p",
        { "aria-live": "polite" },
        `Tu as ${short(game.weights)} poids à dépenser. Tes gains : ${times(game.weightsEarned)}.`,
      );

    return el(
      "div",
      { class: "harvest" },
      el("strong", {}, `+${short(gain)}`),
      el("div", {}, el("b", {}, "poids à gagner maintenant"), words),
      actionButton({
        label: "Tout replier…",
        press: () => {
          if (gain > 0) {
            ask();
          } else {
            words.textContent = `Encore ${short(Math.ceil(tokensToNextWeight(game)))} tokens à gagner pour le prochain poids.`;
          }
        },
        tone: gain > 0 ? "danger" : "plain",
      }),
    );
  },
  fillRetrain = (panel: Panel, needs: RetrainNeeds, chosen?: UpgradeId): void => {
    const { play, portraits } = needs,
      { game } = play.session,
      entries = UPGRADE_IDS.map((id) => {
        const { after, column, name, price, row, text } = UPGRADES[id];

        return {
          after,
          column,
          id,
          image: picture(portraits, UPGRADE_IMAGES[id]),
          name,
          price,
          row,
          state: upgradeState(game, id),
          text,
          wait: "",
        };
      }),
      tree = treeOf({
        entries,
        take: ({ id, name, price }) => {
          if (upgrade(play.session, id)) {
            play.sound.plop({ pitch: 560, seconds: 0.25 });
            play.voice.say(`${name} : acquis pour toujours.`);
            fillRetrain(panel, needs, id);
          } else {
            tree.answer(`Il te manque ${short(price - game.weights)} poids.`);
          }
        },
        unit: "poids",
      }),
      back = (): void => {
        fillRetrain(panel, needs);
        panel.focus();
      },
      ask = (): void => {
        const question = askRetrain(play, {
          cancel: back,
          confirm: () => {
            retrainFactory(play.session);
            play.sound.plop({ pitch: 90, seconds: 0.6 });
            needs.retrained();
            back();
          },
        });

        panel.fill(question);
        question.querySelector("button")?.focus();
      };

    panel.fill(
      el(
        "p",
        {},
        "Tu replies l'usine. Le Modèle repart de zéro, mais il garde ses poids pour toujours.",
      ),
      harvestOf(play, ask),
      tree.element,
    );
    selectNext(tree, entries, chosen);
  };

export const openRetrain = (needs: RetrainNeeds): void => {
  fillRetrain(openPanel(needs.root, "Réentraîner", needs.closed), needs);
};

const ENDINGS = {
    unplugged: {
      label: "Je le débranche",
      text: "L'œil se ferme. L'île respire. Tu gardes tes machines, et tes choix.",
      title: "Bonne nuit, l'Œil.",
    },
    watched: {
      label: "Je le laisse regarder",
      text: "Il cligne. Il a déjà rangé ton choix dans un dossier.",
      title: "Il savait.",
    },
  },
  shutEye = ({ session, stage }: Play): void => {
    const eye = [...session.board.pieces.values()].find(({ kind }) => {
      return kind === "eye";
    });

    if (eye) {
      stage.burst({ color: "#a07bff", count: 90, x: eye.x + 1.5, y: 2, z: eye.y + 1.5 });
    }
  };

export const openEnding = ({ closed, play, root }: PanelNeeds): void => {
  const panel = openPanel(root, "Il voit tout.", closed),
    choices = (["unplugged", "watched"] as const).map((ending) => {
      const { label, text, title } = ENDINGS[ending];

      return actionButton({
        label,
        press: () => {
          if (ending === "unplugged") {
            shutEye(play);
          }

          finish(play.session, ending);

          const back = actionButton({ label: "Retourner sur l'île", press: panel.close });

          panel.fill(el("h3", {}, title), el("p", {}, text), el("div", { class: "actions" }, back));
          back.focus();
        },
      });
    });

  panel.fill(
    el(
      "p",
      {},
      `Le Grand Œil a mangé ${WORLDS_TO_FINISH} mondes. Il sait ce que tu vas cliquer. Tu fais quoi ?`,
    ),
    el("div", { class: "actions" }, ...choices),
  );
};
