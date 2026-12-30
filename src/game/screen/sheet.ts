// La fiche d'une pièce : ce qu'elle fait, son état, et ce que le joueur peut en faire.

import { ITEMS, type ItemKind, MACHINES, type MachineKind, PIECES } from "../data.ts";
import { type FilterKeep, type Piece, isFixed, isMachine, portsOf } from "../pieces.ts";
import { type Play, stateOf } from "./play.ts";
import { actionButton, choiceGroup, closeButton } from "./buttons.ts";
import { el, write } from "./elements.ts";
import { linkFrom } from "./keyboard.ts";

const EDGE = 12,
  // Un nombre ne se sépare jamais de son unité.
  NARROW = "\u00A0",
  isMachineKind = (kind: string): kind is MachineKind => {
    return Object.hasOwn(MACHINES, kind);
  },
  amount = ({ count, kind }: { count: number; kind: ItemKind }): string => {
    return `${count}${NARROW}${ITEMS[kind].name.toLowerCase()}${count > 1 ? "s" : ""}`;
  },
  recipeOf = (kind: MachineKind): string => {
    const { input, output, seconds } = MACHINES[kind],
      inputs = input.map((batch) => {
        return amount(batch);
      });

    return output
      ? `${inputs.join(" + ") || "rien"} → ${amount(output)}, en ${seconds}${NARROW}s`
      : inputs.join(" + ");
  };

export class Sheet {
  readonly element = el("section", { class: "glass sheet", hidden: "", role: "dialog" });
  readonly #canvas: HTMLCanvasElement;
  readonly #play: Play;
  #shown: Piece | undefined;
  readonly #state = el("p");

  constructor(canvas: HTMLCanvasElement, play: Play) {
    this.#canvas = canvas;
    this.#play = play;
  }

  open(piece: Piece): void {
    this.#play.chosen = piece;
    this.#play.stage.bump(piece);
    this.refresh();
    (
      this.element.querySelector<HTMLElement>(".actions button") ??
      this.element.querySelector("button")
    )?.focus({ preventScroll: true });
  }

  // La fiche suit la pièce choisie : elle se ferme quand le jeu la lâche.
  refresh(): void {
    const { chosen } = this.#play;

    if (chosen) {
      write(this.#state, stateOf(chosen));
    }

    if (chosen === this.#shown) {
      return;
    }

    const focused = this.#holdsFocus();

    this.#shown = chosen;
    this.element.hidden = !chosen;

    if (chosen) {
      this.#fill(chosen);
      this.#place(chosen);
    } else if (focused) {
      this.#canvas.focus({ preventScroll: true });
    }
  }

  #holdsFocus(): boolean {
    const root = this.element.getRootNode();

    return root instanceof ShadowRoot && this.element.contains(root.activeElement);
  }

  #fill(piece: Piece): void {
    const { fact, name, purpose } = PIECES[piece.kind],
      close = closeButton("Fermer la fiche", () => {
        this.#play.chosen = undefined;
        this.refresh();
      });

    this.element.setAttribute("aria-label", name);
    this.element.replaceChildren(close, el("h2", {}, name), el("p", {}, purpose));

    if (isMachineKind(piece.kind)) {
      const recipe = el("strong", {}, recipeOf(piece.kind));

      this.element.append(el("p", {}, recipe));
    }

    if (isMachine(piece)) {
      this.element.append(this.#state);
    }

    if (fact) {
      this.element.append(el("p", { class: "fact" }, el("strong", {}, "En vrai : "), fact));
    }

    if (piece.kind === "filter") {
      this.element.append(
        choiceGroup({
          choose: (keep: FilterKeep) => {
            piece.keep = keep;
          },
          label: "Laisse passer",
          options: [
            ["true", "Vrai"],
            ["false", "Faux"],
            ["sample", ITEMS.sample.name],
            ["chunk", ITEMS.chunk.name],
            ["vector", ITEMS.vector.name],
            ["thought", ITEMS.thought.name],
            ["answer", ITEMS.answer.name],
            ["action", ITEMS.action.name],
            ["world", ITEMS.world.name],
          ],
          value: piece.keep,
        }),
      );
    }

    if (!isFixed(piece.kind)) {
      this.element.append(this.#actions(piece));
    }
  }

  #actions(piece: Piece): HTMLElement {
    const play = this.#play,
      focusIsland = (): void => {
        this.refresh();
        this.#canvas.focus({ preventScroll: true });
      },
      buttons = [
        actionButton({
          label: "Tourner",
          press: () => {
            play.turnPiece(piece);
          },
        }),
        actionButton({
          label: "Déplacer",
          press: () => {
            play.cursor = { x: piece.x, y: piece.y };
            play.lift(piece);
            play.aim({ x: piece.x + piece.size / 2, y: piece.y + piece.size / 2 });
            play.voice.say("Vise une case, puis pose. Échap annule.", 6);
            focusIsland();
          },
        }),
        actionButton({
          label: play.trial ? "Retirer" : "Revendre",
          press: () => {
            play.sell(piece);
            focusIsland();
          },
          tone: "danger",
        }),
      ];

    if (portsOf(piece).outputs.length > 0) {
      buttons.unshift(
        actionButton({
          label: "Relier",
          press: () => {
            play.cursor = { x: piece.x, y: piece.y };
            linkFrom(play, play.cursor);
            focusIsland();
          },
        }),
      );
    }

    return el("div", { class: "actions" }, ...buttons);
  }

  // Au-dessus de la pièce quand la place existe, sinon au-dessous. Jamais hors de l'écran.
  #place({ size, x, y }: Piece): void {
    const point = this.#play.stage.view.toScreen({ x: x + size / 2, y: y + size / 2 }, size * 0.9),
      { height, width } = this.element.getBoundingClientRect(),
      above = point.y - height - 24,
      top = above > EDGE ? above : Math.min(innerHeight - height - EDGE, point.y + 70),
      left = Math.min(innerWidth - width - EDGE, Math.max(EDGE, point.x - width / 2));

    this.element.style.left = `${left}px`;
    this.element.style.top = `${Math.max(EDGE, top)}px`;
  }
}
