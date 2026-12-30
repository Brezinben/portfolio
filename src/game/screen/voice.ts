// Ce que le jeu dit : le conseil, les annonces du clavier, et les gains qui s'envolent.

import type { Cell } from "../pieces.ts";
import { el, write } from "./elements.ts";

const MOST_FLYING = 6;

export class Voice {
  readonly advice = el("p", { "aria-live": "polite", class: "glass advice" });
  readonly flights = el("div", { "aria-hidden": "true", class: "flights" });
  motion = 1;
  // Dit la case visée au clavier. Elle ne se voit pas : le curseur se voit déjà sur l'île.
  readonly status = el("p", { class: "unseen", role: "status" });
  #left = 0;

  // Passe devant le conseil pendant ce nombre de secondes.
  say(text: string, seconds = 4): void {
    this.#left = seconds;
    write(this.advice, text);
  }

  // Rend la place au conseil : ce que le jeu disait ne vaut plus.
  hush(): void {
    this.#left = 0;
  }

  announce(text: string): void {
    write(this.status, text);
  }

  // « text » est la prochaine étape, ou la raison d'un refus en cours.
  advise(text: string, seconds: number): void {
    this.#left -= seconds;

    if (this.#left <= 0) {
      write(this.advice, text);
    }
  }

  fly(text: string, { x, y }: Cell): void {
    if (this.motion === 0 || this.flights.childElementCount >= MOST_FLYING) {
      return;
    }

    const flight = el("b", { style: `left:${x}px;top:${y}px` }, text);

    flight.addEventListener("animationend", () => {
      flight.remove();
    });
    this.flights.append(flight);
  }
}
