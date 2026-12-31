// L'atelier : la consigne d'une épreuve, les bits attendus et reçus, et les boutons de l'essai.

import { type Trial, readTrial, showSolution, startTrial, stopTrial } from "../trials.ts";
import { type Action, actionButton } from "./buttons.ts";
import { el, write } from "./elements.ts";
import type { Play } from "./play.ts";
import { TRIALS } from "../data.ts";
import { passTrial } from "../session.ts";

type Bits = ReadonlyArray<boolean>;

export interface WorkshopHooks {
  leave: () => void;
}

const NAMES = { false: "F", true: "V" } as const,
  nameOf = (bit: boolean | undefined): string => {
    return bit === undefined ? "" : NAMES[`${bit}`];
  },
  toneOf = (button: HTMLElement, tone: NonNullable<Action["tone"]>): void => {
    button.className = `action ${tone}`;
  },
  // Une rangée garde ses cases vides : le tableau ne bouge pas pendant l'essai.
  rowOf = (name: string, bits: Bits, { length, wrongAt }: { length: number; wrongAt?: number }) => {
    const cells = Array.from({ length }, (_, index) => {
      const bit = bits[index],
        cell = el("td", bit === undefined ? {} : { "data-bit": nameOf(bit) }, nameOf(bit));

      if (index === wrongAt) {
        cell.dataset.wrong = "";
        cell.append(el("span", { class: "unseen" }, ", premier bit faux"));
      }

      return cell;
    });

    return el("tr", {}, el("th", { scope: "row" }, name), ...cells);
  };

export class Workshop {
  readonly element = el("section", { class: "glass workshop", hidden: "" });
  readonly #bits = el("tbody");
  readonly #hooks: WorkshopHooks;
  readonly #leave: HTMLButtonElement;
  readonly #play: Play;
  readonly #run: HTMLButtonElement;
  #shown = "";
  readonly #title = el("h2");
  readonly #words = el("p", { "aria-live": "polite" });

  constructor(play: Play, hooks: WorkshopHooks) {
    this.#play = play;
    this.#hooks = hooks;
    this.#run = actionButton({
      label: "Lancer",
      press: () => {
        this.#toggle();
      },
      tone: "main",
    });
    this.#leave = actionButton({
      label: "Revenir à l'île",
      press: () => {
        this.#hooks.leave();
      },
    });

    const solution = actionButton({
      label: "Montrer une solution",
      press: () => {
        if (this.#play.trial) {
          showSolution(this.#play.trial);
          this.#play.letGo();
          this.refresh();
        }
      },
    });

    this.element.append(
      this.#title,
      this.#words,
      el("table", { "aria-label": "Les bits de l'épreuve" }, this.#bits),
      el("div", { class: "actions" }, this.#run, solution, this.#leave),
    );
  }

  refresh(): void {
    const { trial } = this.#play;

    this.element.hidden = !trial;

    if (!trial) {
      this.#shown = "";

      return;
    }

    const { received } = readTrial(trial),
      shown = `${trial.id} ${trial.running} ${received.length}`;

    if (shown !== this.#shown) {
      this.#shown = shown;
      this.#show(trial);
    }
  }

  #toggle(): void {
    const { trial } = this.#play;

    if (trial?.running) {
      stopTrial(trial);
    } else if (trial) {
      startTrial(trial);
    }

    this.refresh();
  }

  #show(trial: Trial): void {
    const { inputs, name, text } = TRIALS[trial.id],
      { received, solved, wrongAt } = readTrial(trial),
      { length } = trial.expected,
      failed = wrongAt !== undefined;

    if (solved) {
      this.#celebrate(trial);
    }

    this.element.setAttribute("aria-label", `Atelier : ${name}`);
    write(this.#title, name);
    write(this.#words, text);

    if (solved) {
      write(this.#words, "Réussi ! Tes gains montent pour toujours.");
    } else if (failed) {
      write(this.#words, "Pas encore : regarde le premier bit qui diffère.");
    }

    this.#bits.replaceChildren(
      ...inputs.map((input, index) => {
        return rowOf(`Entrée ${input}`, trial.streams[index] ?? [], { length });
      }),
      rowOf("Attendu", trial.expected, { length }),
      rowOf("Reçu", received, failed ? { length, wrongAt } : { length }),
    );
    write(this.#run, trial.running ? "Arrêter" : "Lancer");
    toneOf(this.#run, trial.running || solved ? "plain" : "main");
    toneOf(this.#leave, solved ? "main" : "plain");
  }

  #celebrate({ id, judge }: Trial): void {
    const { session, sound, stage } = this.#play;

    if (passTrial(session, id)) {
      sound.plop({ pitch: 600, seconds: 0.4 });
      stage.burst({ color: "#1fae7a", count: 60, x: judge.x + 0.5, y: 0.9, z: judge.y + 0.5 });
    }
  }
}
