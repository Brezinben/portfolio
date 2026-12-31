// L'entrée de la faille : la coquille lui donne la promesse du jeu, elle voyage jusqu'à lui.

import { LEAD, LOOP, type Trip, endOf, eraAt, isLate } from "./trip.ts";
import { type Moment, Painter } from "./painter.ts";
import { MONO } from "./glyphs.ts";

export interface Arrival {
  canvas: HTMLCanvasElement;
  // Vrai : le visiteur retrouve une partie gardée.
  known: boolean;
  start: () => void;
}

export interface RiftNeeds {
  arrival: Promise<Arrival>;
  leave: () => void;
  // La ligne de commande : les fissures en partent.
  origin: HTMLElement;
}

export interface Rift {
  close: () => void;
  // Tenue à la fin du voyage, ou à la fermeture.
  readonly done: Promise<undefined>;
}

const CRACK_AT = 0.15,
  BREAK_AT = 1.2,
  // Le verre a fini de tomber.
  FALLEN = 9,
  // Le terminal reste lisible au début de la chute : la légende attend qu'il soit tombé.
  LEGEND_AT = 0.5,
  LETTERS_OUT = 1.4,
  FADE_AT = 3,
  FADE = 0.3,
  LONGEST_FRAME = 0.25,
  // Trois images lentes de suite : la carte graphique ne suit pas, le tunnel perd en finesse.
  SLOW_FRAME = 0.045,
  SLOW_FRAMES = 3,
  SKIP_KEYS = new Set(["Enter", "Escape"]),
  STYLES = `
:host { position: fixed; inset: 0; z-index: 61; font: 400 16px/1.4 ${MONO}; color: #fff }
div, canvas { position: absolute; inset: 0; width: 100%; height: 100%; outline: none }
p { margin: 0 }
.legend { position: absolute; left: 0; right: 0; bottom: 0; padding: 48px 24px 24px; background: linear-gradient(transparent, rgb(8 10 24 / 0.8)); text-shadow: 0 0 3px #000, 0 0 10px #000, 0 0 20px #000 }
.legend b { display: block; font-size: clamp(28px, 4vw, 48px); line-height: 1.1 }
.said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
button { position: absolute; top: 24px; right: 24px; min-height: 44px; padding: 0 18px; font: inherit; color: #fff; background: rgb(12 14 28 / 0.86); border: 1.5px solid var(--acc); border-radius: 8px; cursor: pointer }
button:hover { background: #0c0e1c }
button:focus-visible { outline: 3px solid #fff; outline-offset: 3px }
[hidden] { display: none }`,
  smooth = (from: number, to: number, value: number): number => {
    const part = Math.max(0, Math.min(1, (value - from) / (to - from)));

    return part * part * (3 - 2 * part);
  },
  part = <Tag extends keyof HTMLElementTagNameMap>(
    tag: Tag,
    attributes: Readonly<Record<string, string>> = {},
  ): HTMLElementTagNameMap[Tag] => {
    const node = document.createElement(tag);

    for (const [name, value] of Object.entries(attributes)) {
      node.setAttribute(name, value);
    }

    return node;
  };

class Voyage implements Rift {
  readonly #arrived = Promise.withResolvers<undefined>();
  #fadeAt = FADE_AT;
  #game: Arrival | undefined;
  readonly #host: HTMLElement;
  #landedAt: number | undefined;
  #last = performance.now();
  readonly #needs: RiftNeeds;
  readonly #painter: Painter;
  readonly #parts = {
    button: part("button", { hidden: "", type: "button" }),
    canvas: part("canvas", { "aria-hidden": "true" }),
    frame: part("div", {
      "aria-label": "Voyage vers l'île",
      "aria-modal": "true",
      role: "dialog",
      tabindex: "-1",
    }),
    legend: part("p", { "aria-hidden": "true", class: "legend" }),
    status: part("p", { class: "said", role: "status" }),
    text: part("span"),
    year: part("b"),
  };
  readonly #stopping = new AbortController();
  #slow = 0;
  #time = 0;
  readonly #trip: Trip = { known: false };

  constructor(host: HTMLElement, needs: RiftNeeds) {
    const { button, canvas, frame, legend, status, text, year } = this.#parts,
      style = part("style");

    this.#host = host;
    this.#needs = needs;
    this.#painter = new Painter(canvas, needs.origin);
    style.textContent = STYLES;
    legend.append(year, text);
    frame.append(canvas, legend, status, button);
    host.style.setProperty("--acc", getComputedStyle(needs.origin).getPropertyValue("--acc"));
    host.attachShadow({ mode: "open" }).append(style, frame);
    frame.focus({ preventScroll: true });
    this.#listen();
    void this.#await();
    this.#tick();
  }

  close(): void {
    if (!this.#stopping.signal.aborted) {
      this.#stopping.abort();
      this.#painter.dispose();
      this.#host.remove();
      this.#arrived.resolve(undefined);
    }
  }

  get done(): Promise<undefined> {
    return this.#arrived.promise;
  }

  get #run(): number {
    return this.#time - BREAK_AT;
  }

  async #await(): Promise<void> {
    try {
      this.#game = await this.#needs.arrival;
      this.#trip.known = this.#game.known;
      this.#trip.ready = this.#run;
    } catch {
      // La coquille attend la même promesse : elle ferme la faille et dit pourquoi.
    }
  }

  #listen(): void {
    const { signal } = this.#stopping;

    globalThis.addEventListener(
      "keydown",
      (event) => {
        // Une touche tenue depuis la commande ne compte pas.
        if (!event.repeat && (SKIP_KEYS.has(event.key) || this.#landedAt !== undefined)) {
          this.#skip(event.key === "Escape");
        }
      },
      { capture: true, signal },
    );
    globalThis.addEventListener(
      "click",
      (event) => {
        this.#skip(event.composedPath().includes(this.#parts.button));
      },
      { capture: true, signal },
    );
  }

  // Seuls Échap et le bouton quittent un jeu qui n'arrive pas.
  #skip(isLeaving: boolean): void {
    if (this.#landedAt !== undefined) {
      this.#fadeAt = Math.min(this.#fadeAt, this.#time - this.#landedAt);
    } else if (isLeaving && isLate(this.#trip, this.#run)) {
      this.#needs.leave();
    } else {
      this.#trip.skip ??= this.#run;
    }
  }

  #tick(): void {
    requestAnimationFrame((now) => {
      if (this.#stopping.signal.aborted) {
        return;
      }

      const seconds = (now - this.#last) / 1000;

      this.#time += Math.min(LONGEST_FRAME, seconds);
      this.#last = now;
      this.#ease(seconds);
      this.#frame();
      this.#tick();
    });
  }

  #ease(seconds: number): void {
    this.#slow = seconds > SLOW_FRAME ? this.#slow + 1 : 0;

    if (this.#slow === SLOW_FRAMES) {
      this.#painter.ease();
      this.#slow = 0;
    }
  }

  #frame(): void {
    const end = endOf(this.#trip);

    this.#painter.fit();

    if (this.#landedAt === undefined && end !== undefined && this.#run >= end) {
      this.#land();
    } else if (this.#landedAt === undefined) {
      this.#painter.paint(this.#travel(end));
      this.#tell();
    } else {
      this.#arrive(this.#time - this.#landedAt);
    }
  }

  #travel(end = Infinity): Moment {
    const run = this.#run;

    return {
      crack: Math.max(0, (this.#time - CRACK_AT) / (BREAK_AT - CRACK_AT)),
      flash: smooth(end - LEAD / 2, end, run),
      lens: 1,
      letters: smooth(1.3, 2.6, run),
      time: this.#time,
      tunnel: {
        at: Math.max(0, run) % LOOP,
        zoom: 0.62 + 0.55 * smooth(0, 1.6, run) - 0.5 * smooth(end - LEAD, end, run),
      },
    };
  }

  // Le jeu démarre sous la faille. Son image se demande avant celle de la faille : elle est donc
  // déjà peinte, dans la même image du navigateur, quand la faille la copie.
  #land(): void {
    const { button, frame, legend, status } = this.#parts;

    this.#landedAt = this.#time;
    button.hidden = true;
    legend.hidden = true;
    frame.removeAttribute("aria-modal");
    frame.setAttribute("role", "presentation");
    status.textContent = "Arrivée sur l'île.";
    this.#host.inert = true;
    this.#game?.start();
  }

  #arrive(land: number): void {
    const letters = 1 - smooth(LETTERS_OUT, FADE_AT, land);

    if (this.#game) {
      this.#painter.take(this.#game.canvas);
    }

    this.#painter.paint({
      crack: FALLEN,
      flash: 1 - smooth(0, LEAD, land),
      lens: letters,
      letters,
      time: this.#time,
    });
    this.#host.style.opacity = String(1 - smooth(this.#fadeAt, this.#fadeAt + FADE, land));

    if (land >= this.#fadeAt + FADE) {
      this.close();
    }
  }

  #tell(): void {
    const { button, legend, status, text, year } = this.#parts,
      isWaiting = isLate(this.#trip, this.#run),
      isEarly = this.#run < LEGEND_AT,
      era = eraAt(this.#run),
      said = isWaiting
        ? "Le jeu tarde à charger. Échap ramène au terminal."
        : "Voyage dans l'histoire de l'IA.";

    legend.hidden = isEarly;
    year.textContent = isWaiting ? "Le jeu tarde à charger" : (era?.year ?? "");
    text.textContent = isWaiting ? "Échap ramène au terminal." : (era?.text ?? "");
    button.hidden = !isWaiting && this.#trip.ready === undefined;
    button.textContent = isWaiting ? "Revenir au terminal" : "Passer";

    if (status.textContent !== said) {
      status.textContent = said;
    }
  }
}

export const openRift = (host: HTMLElement, needs: RiftNeeds): Rift => {
  return new Voyage(host, needs);
};
