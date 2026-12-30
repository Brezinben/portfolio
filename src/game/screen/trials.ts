// Le panneau des épreuves : lesquelles sont réussies, ouvertes ou encore cachées.

import { TRIALS, TRIAL_IDS, type TrialId } from "../data.ts";
import type { PanelNeeds } from "./panels.ts";
import { actionButton } from "./buttons.ts";
import { el } from "./elements.ts";
import { isTrialOpen } from "../trials.ts";
import { openPanel } from "./panel.ts";

const times = (gain: number): string => {
  return `Gains ×${String(gain).replace(".", ",")}`;
};

export const openTrials = ({ closed, play, root, tryTrial }: PanelNeeds): void => {
  const panel = openPanel(root, "Épreuves", closed),
    { game } = play.session,
    card = (id: TrialId): HTMLElement => {
      const { gain, name, text } = TRIALS[id];

      if (!isTrialOpen(game, id)) {
        const wait =
          id === "memory" ? "Débloque d'abord la Carte graphique." : "Réussis l'épreuve d'avant.";

        return el("li", {}, el("h3", {}, "Encore cachée"), el("p", {}, wait));
      }

      const passed = game.trials.has(id),
        action = actionButton({
          label: passed ? "Refaire" : "Essayer",
          press: () => {
            panel.close();
            tryTrial(id);
          },
        }),
        gains = `${passed ? "Réussie. " : ""}${times(gain)}`,
        foot = el("div", { class: "foot" }, el("small", {}, gains), action);

      action.setAttribute("aria-label", `${passed ? "Refaire" : "Essayer"} : ${name}`);

      return el(
        "li",
        { "data-state": passed ? "taken" : "trial" },
        el("h3", {}, name),
        el("p", {}, text),
        foot,
      );
    },
    cards = TRIAL_IDS.map((id) => {
      return card(id);
    });

  panel.fill(
    el(
      "p",
      {},
      "Construis un circuit avec des transistors. Chaque réussite multiplie tes gains pour toujours.",
    ),
    el("ul", { class: "cards" }, ...cards),
  );
};
