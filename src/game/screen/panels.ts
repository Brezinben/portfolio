// Le contenu des panneaux : la recherche et les options.

import { type Portraits, el, picture } from "./elements.ts";
import { type Panel, openPanel } from "./panel.ts";
import { RESEARCHES, RESEARCH_IDS, type ResearchId, TRIALS } from "../data.ts";
import { LAND_NAMES, MODELS } from "./scene/palette.ts";
import { actionButton, choiceGroup } from "./buttons.ts";
import { researchState, short } from "../economy.ts";
import type { Play } from "./play.ts";
import type { Settings } from "../save.ts";
import { lackText } from "../advice.ts";
import { research } from "../session.ts";
import { treeOf } from "./tree.ts";

// Une recherche qui débloque une pièce montre cette pièce. Les autres montrent leur sujet.
const IMAGES: Partial<Record<ResearchId, string>> = {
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
  imageOf = (id: ResearchId): string => {
    const [piece] = RESEARCHES[id].unlocks ?? [];

    return IMAGES[id] ?? (piece ? MODELS[piece] : MODELS.core);
  };

export interface PanelNeeds {
  closed: () => void;
  play: Play;
  portraits: Portraits;
  root: ParentNode;
}

const fillResearch = (panel: Panel, needs: PanelNeeds, chosen: ResearchId | undefined): void => {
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
          play.voice.say(`${name} : acquis.`);
          fillResearch(panel, needs, id);
        } else {
          tree.answer(lackText(price - game.tokens));
        }
      },
      unit: "tokens",
    }),
    next = entries.find(({ state }) => {
      return state === "ready" || state === "dear";
    });

  panel.fill(
    el("p", {}, `Tu as ${short(game.tokens)} tokens. Chaque rond change ton usine.`),
    tree.element,
  );
  tree.select(chosen ?? next?.id ?? "fingers");
};

export const openResearch = (needs: PanelNeeds): void => {
  fillResearch(openPanel(needs.root, "Recherche", needs.closed), needs, undefined);
};

const KEYS = [
    ["Flèches", "visent une case"],
    ["Entrée", "pose, ou ouvre la fiche"],
    ["Espace", "nourrit le Modèle"],
    ["L", "relie depuis cette case"],
    ["R", "tourne"],
    ["Suppr", "revend"],
    ["Échap", "lâche ou ferme"],
  ] as const,
  keysHelp = (): HTMLElement => {
    return el(
      "dl",
      { "aria-label": "Au clavier", class: "keys" },
      ...KEYS.map(([key, effect]) => {
        const term = el("dt", {}, el("kbd", {}, key));

        return el("div", {}, term, el("dd", {}, effect));
      }),
    );
  };

export interface OptionsNeeds extends PanelNeeds {
  changed: () => void;
  leave: () => void;
}

const settingsOf = (settings: Settings, changed: () => void): Array<HTMLElement> => {
  const set = <Key extends keyof Settings>(key: Key) => {
      return (value: Settings[Key]): void => {
        settings[key] = value;
        changed();
      };
    },
    motion = choiceGroup({
      choose: set("motion"),
      label: "Animations",
      options: [
        [1, "Toutes"],
        [0.35, "Douces"],
        [0, "Aucune"],
      ],
      value: settings.motion,
    }),
    night = choiceGroup({
      choose: set("night"),
      label: "Lumière",
      options: [
        [false, "Jour"],
        [true, "Nuit"],
      ],
      value: settings.night,
    }),
    arrows = choiceGroup<Settings["arrows"]>({
      choose: set("arrows"),
      label: "Flèches des tapis",
      options: [
        ["always", "Toujours"],
        ["placing", "Quand je pose"],
      ],
      value: settings.arrows,
    }),
    rich = choiceGroup({
      choose: set("rich"),
      label: "Image",
      options: [
        [true, "Belle"],
        [false, "Légère"],
      ],
      value: settings.rich,
    }),
    lands = LAND_NAMES.map((name) => {
      return el("option", { value: name }, name);
    }),
    land = el("select", { "aria-label": "Couleur de l'île", class: "action choice" }, ...lands),
    title = el("span", {}, "Couleur de l'île");

  land.value = settings.theme;
  land.addEventListener("change", () => {
    set("theme")(land.value);
  });

  return [motion, night, arrows, rich, el("div", { class: "setting" }, title, land)];
};

export const openOptions = ({ changed, closed, leave, play, root }: OptionsNeeds): void => {
  const panel = openPanel(root, "Options", closed),
    back = actionButton({ label: "Revenir au portfolio", press: leave, tone: "main" });

  panel.fill(
    el("p", {}, "Le jeu se sauvegarde tout seul dans ton navigateur."),
    el("div", { class: "settings" }, ...settingsOf(play.settings, changed)),
    el("div", { class: "actions" }, back),
    keysHelp(),
  );
};
