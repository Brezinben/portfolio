// Le panneau des options : les réglages, le retour au portfolio, et l'effacement de la partie.

import { actionButton, choiceGroup } from "./buttons.ts";
import { LAND_NAMES } from "./scene/palette.ts";
import type { PanelNeeds } from "./panels.ts";
import type { Settings } from "../save.ts";
import type { Voice } from "./voice.ts";
import { el } from "./elements.ts";
import { openPanel } from "./panel.ts";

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
  erase: () => void;
  leave: () => void;
  // L'image demandée change : la carte graphique a de nouveau sa chance.
  remeasure: () => void;
}

const landSetting = (settings: Settings, changed: () => void): HTMLElement => {
    const lands = LAND_NAMES.map((name) => {
        return el("option", { value: name }, name);
      }),
      land = el("select", { "aria-label": "Couleur de l'île", class: "action choice" }, ...lands);

    land.value = settings.theme;
    land.addEventListener("change", () => {
      settings.theme = land.value;
      changed();
    });

    return el("div", { class: "setting" }, el("span", {}, "Couleur de l'île"), land);
  },
  toggleFullScreen = async (voice: Voice): Promise<void> => {
    try {
      await (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen());
    } catch {
      voice.say("Ton navigateur refuse le plein écran.");
    }
  },
  // Le navigateur garde ce réglage, pas la partie. Un iPhone ne le connaît pas.
  fullScreenSetting = (voice: Voice): Array<HTMLElement> => {
    if (!document.fullscreenEnabled) {
      return [];
    }

    return [
      choiceGroup({
        choose: (full) => {
          if (full !== (document.fullscreenElement !== null)) {
            void toggleFullScreen(voice);
          }
        },
        label: "Plein écran",
        options: [
          [true, "Oui"],
          [false, "Non"],
        ],
        value: document.fullscreenElement !== null,
      }),
    ];
  },
  settingsOf = (settings: Settings, { changed, remeasure }: OptionsNeeds): Array<HTMLElement> => {
    const set = <Key extends keyof Settings>(key: Key) => {
      return (value: Settings[Key]): void => {
        settings[key] = value;
        changed();
      };
    };

    return [
      choiceGroup({
        choose: set("motion"),
        label: "Animations",
        options: [
          [1, "Toutes"],
          [0.35, "Douces"],
          [0, "Aucune"],
        ],
        value: settings.motion,
      }),
      choiceGroup({
        choose: set("night"),
        label: "Lumière",
        options: [
          [false, "Jour"],
          [true, "Nuit"],
        ],
        value: settings.night,
      }),
      choiceGroup<Settings["arrows"]>({
        choose: set("arrows"),
        label: "Flèches des tapis",
        options: [
          ["always", "Toujours"],
          ["placing", "Quand je pose"],
        ],
        value: settings.arrows,
      }),
      choiceGroup({
        choose: set("sound"),
        label: "Sons",
        options: [
          [true, "Oui"],
          [false, "Non"],
        ],
        value: settings.sound,
      }),
      choiceGroup({
        choose: (rich) => {
          remeasure();
          set("rich")(rich);
        },
        label: "Image",
        options: [
          [true, "Belle"],
          [false, "Légère"],
        ],
        value: settings.rich,
      }),
    ];
  },
  // Loin du bouton que tout le monde cherche, et en deux clics.
  eraser = (erase: () => void): HTMLElement => {
    let sure = false;
    const button = actionButton({
      label: "Effacer ma partie",
      press: () => {
        if (sure) {
          erase();
        }

        sure = true;
        button.textContent = "Sûr ? Clique encore";
      },
      tone: "danger",
    });

    button.addEventListener("blur", () => {
      sure = false;
      button.textContent = "Effacer ma partie";
    });

    return el(
      "section",
      { "aria-label": "Repartir de zéro", class: "eraser" },
      el("p", {}, "Tu perds ton usine, tes poids et tes épreuves. Tes réglages restent."),
      button,
    );
  };

export const openOptions = (needs: OptionsNeeds): void => {
  const { changed, closed, erase, leave, play, root } = needs,
    panel = openPanel(root, "Options", closed);

  panel.fill(
    el("p", {}, "Le jeu se sauvegarde tout seul dans ton navigateur."),
    el(
      "div",
      { class: "settings" },
      ...settingsOf(play.settings, needs),
      ...fullScreenSetting(play.voice),
      landSetting(play.settings, changed),
    ),
    el(
      "div",
      { class: "actions" },
      actionButton({ label: "Revenir au portfolio", press: leave, tone: "main" }),
    ),
    keysHelp(),
    eraser(() => {
      erase();
      panel.close();
    }),
  );
};
