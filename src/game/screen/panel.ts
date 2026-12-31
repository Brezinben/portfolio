// Un panneau : une vraie boîte modale du navigateur, qui retient le focus et le rend.

import { closeButton } from "./buttons.ts";
import { el } from "./elements.ts";

export interface Panel {
  close: () => void;
  // Remplace tout ce qui suit le titre.
  fill: (...content: ReadonlyArray<Node>) => void;
  // Reprend le focus quand le bouton qui l'avait a disparu avec l'ancien contenu.
  focus: () => void;
}

export const openPanel = (root: ParentNode, title: string, onClose: () => void): Panel => {
  const body = el("div", { class: "content" }),
    dialog = el("dialog", { "aria-label": title, class: "panel", tabindex: "-1" }),
    close = (): void => {
      dialog.close();
    };

  dialog.append(el("h2", {}, title), closeButton("Fermer", close), body);
  dialog.addEventListener("close", () => {
    dialog.remove();
    onClose();
  });
  // Le voile est la boîte elle-même : un clic sur son contenu a une autre cible.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
    }
  });
  root.append(dialog);
  dialog.showModal();

  return {
    close,
    fill: (...content) => {
      body.replaceChildren(...content);
    },
    focus: () => {
      dialog.focus();
    },
  };
};
