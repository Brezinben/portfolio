// La table de jeu : l'île, ce qui l'entoure, et l'horloge qui fait avancer le tout.

import { BOARD_SIDE, ISLANDS } from "../data.ts";
import { Hud, type PanelName } from "./hud.ts";
import { Play, type PlayNeeds } from "./play.ts";
import { openOptions, openResearch } from "./panels.ts";
import { Sheet } from "./sheet.ts";
import { advice } from "../advice.ts";
import { listenToKeys } from "./keyboard.ts";
import { listenToPointer } from "./gestures.ts";
import { previewOf } from "../hand.ts";
import { tune } from "../economy.ts";
import { writeSave } from "../save.ts";

const SAVE_EVERY = 10,
  HUD_EVERY = 0.12,
  LONGEST_FRAME = 0.1,
  BEACH = 3.2,
  // La vue montre l'île et un peu de mer.
  VIEW_MARGIN = 1.6,
  WIDEST_VIEW = 46,
  // La carte graphique montre sa vitesse sur ces images, une fois l'île arrivée.
  TRIAL_FRAMES = 240,
  FAST_FRAME = 1 / 50;

export interface TableNeeds extends PlayNeeds {
  canvas: HTMLCanvasElement;
  // La meilleure finesse, à charger si la carte graphique suit.
  fineModels: string | undefined;
  // L'élément qui porte l'île et tout ce qui l'entoure.
  frame: HTMLElement;
  leave: () => void;
  root: ShadowRoot;
  store: (text: string) => void;
}

export class Table {
  readonly #hud: Hud;
  #last = performance.now();
  readonly #needs: TableNeeds;
  readonly #play: Play;
  readonly #sheet: Sheet;
  #sinceHud = HUD_EVERY;
  #sinceSave = 0;
  readonly #trial = { frames: 0, seconds: 0 };
  readonly #stopping = new AbortController();

  constructor(needs: TableNeeds) {
    const { canvas, frame, stage, voice } = needs;

    this.#needs = needs;
    this.#play = new Play(needs);
    this.#sheet = new Sheet(canvas, this.#play);
    this.#hud = new Hud(this.#play, stage.portraits, {
      islandGrew: () => {
        tune(needs.session.board, needs.session.game);
        this.#frameIsland();
      },
      open: (panel) => {
        this.#open(panel);
      },
    });
    frame.append(...this.#hud.elements, voice.advice, this.#sheet.element, voice.status);
    this.#dress();
    this.#frameIsland();
    stage.view.settle();
    this.#listen();
  }

  start(): void {
    requestAnimationFrame((now) => {
      this.#frame(now);
    });
  }

  close(): void {
    this.#save();
    this.#stopping.abort();
    this.#needs.stage.dispose();
  }

  #save(): void {
    const { session, settings, store } = this.#needs;

    store(writeSave({ at: Date.now(), session, settings }));
  }

  #dress(): void {
    const { frame, settings, stage, voice } = this.#needs;

    stage.dress(settings);
    voice.motion = settings.motion;
    frame.toggleAttribute("data-still", settings.motion === 0);
  }

  #frameIsland(): void {
    const { canvas, session, stage } = this.#needs,
      side = ISLANDS[session.game.island]?.side ?? BOARD_SIDE,
      low = (BOARD_SIDE - side) / 2,
      // Un écran haut coupe les côtés de l'île : la vue recule d'autant.
      ratio = Math.min(1, canvas.clientWidth / canvas.clientHeight);

    stage.shape({ beach: BEACH, x0: low, x1: low + side, y0: low, y1: low + side });
    stage.view.frame(
      { x: BOARD_SIDE / 2, y: BOARD_SIDE / 2 },
      Math.min(WIDEST_VIEW, (side * VIEW_MARGIN) / ratio),
    );
  }

  #open(panel: PanelName): void {
    const { leave, root, stage } = this.#needs,
      common = {
        closed: () => {
          this.#hud.refresh();
        },
        play: this.#play,
        portraits: stage.portraits,
        root,
      };

    this.#play.chosen = undefined;
    this.#play.letGo();

    if (panel === "research") {
      openResearch(common);
    } else {
      openOptions({
        ...common,
        changed: () => {
          this.#dress();
        },
        leave,
      });
    }
  }

  #listen(): void {
    const { canvas, root } = this.#needs,
      { signal } = this.#stopping,
      hooks = { openSheet: this.#sheet.open.bind(this.#sheet) },
      save = this.#save.bind(this);

    listenToPointer(canvas, this.#play, hooks);
    listenToKeys(canvas, this.#play, hooks);
    globalThis.addEventListener("pagehide", save, { signal });
    document.addEventListener("visibilitychange", save, { signal });
    root.addEventListener("keydown", (event) => {
      if (event instanceof KeyboardEvent) {
        this.#press(event);
      }
    });
  }

  // Ces deux touches agissent aussi quand le focus est sur un bouton.
  #press({ altKey, ctrlKey, key, metaKey }: KeyboardEvent): void {
    if (altKey || ctrlKey || metaKey) {
      return;
    }

    if (key === "Escape") {
      this.#play.letGo();
      this.#sheet.refresh();
    } else if (key.toLowerCase() === "r") {
      this.#play.turn();
    }
  }

  // La finesse la plus riche arrive en fond, sur une carte graphique qui tient déjà 50 images par seconde.
  async #tryFineModels(seconds: number): Promise<void> {
    const { fineModels, settings, stage } = this.#needs,
      trial = this.#trial;

    if (trial.frames === TRIAL_FRAMES || fineModels === undefined || !settings.rich) {
      return;
    }

    trial.frames += 1;
    trial.seconds += seconds;

    if (trial.frames === TRIAL_FRAMES && trial.seconds < TRIAL_FRAMES * FAST_FRAME) {
      try {
        await stage.refine(fineModels);
      } catch {
        // La finesse moyenne reste en place : rien ne manque au jeu.
      }
    }
  }

  #frame(now: number): void {
    if (this.#stopping.signal.aborted) {
      return;
    }

    const { session, settings, stage, voice } = this.#needs,
      { busy, cursor, cursorShown, hand } = this.#play,
      seconds = Math.min(LONGEST_FRAME, (now - this.#last) / 1000),
      preview = previewOf(session, hand);

    this.#last = now;
    this.#sinceHud += seconds;
    this.#sinceSave += seconds;
    this.#play.advance(seconds);
    this.#sheet.refresh();
    void this.#tryFineModels(seconds);
    this.#needs.canvas.toggleAttribute("data-placing", busy);

    if (this.#sinceHud >= HUD_EVERY) {
      voice.advise(preview.reason ?? advice(session), this.#sinceHud);
      this.#hud.refresh();
      this.#sinceHud = 0;
    }

    if (this.#sinceSave >= SAVE_EVERY) {
      this.#save();
      this.#sinceSave = 0;
    }

    stage.draw({
      arrows: busy || settings.arrows === "always",
      board: session.board,
      cursor: cursorShown ? cursor : undefined,
      grid: busy || cursorShown,
      lead: session.leftover,
      preview,
      seconds,
    });
    this.start();
  }
}
