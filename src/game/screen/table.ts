// La table de jeu : l'île, ce qui l'entoure, et l'horloge qui fait avancer le tout.

import { BOARD_SIDE, ISLANDS, TRIALS, type TrialId } from "../data.ts";
import { FinenessWatch, LIGHT_LEVEL, finenessOf } from "./scene/fineness.ts";
import { Hud, type PanelName } from "./hud.ts";
import { Play, type PlayNeeds } from "./play.ts";
import type { Room } from "./scene/view.ts";
import { Sheet } from "./sheet.ts";
import { type Trial, openTrial, stopTrial } from "../trials.ts";
import { Workshop } from "./workshop.ts";
import { openTrials } from "./trials.ts";
import { comeBack, ghostsAshore, isEndingDue, newSession } from "../session.ts";
import { openEnding, openResearch, openRetrain } from "./panels.ts";
import { openOptions } from "./options.ts";
import { advice } from "../advice.ts";
import { listenToKeys } from "./keyboard.ts";
import { listenToPointer } from "./gestures.ts";
import { previewOf } from "../hand.ts";
import { short, tune } from "../economy.ts";
import { writeSave } from "../save.ts";

const SAVE_EVERY = 10,
  HUD_EVERY = 0.12,
  LONGEST_FRAME = 0.1,
  BEACH = 3.2,
  // La vue montre l'île et un peu de mer.
  VIEW_MARGIN = 1.6,
  WIDEST_VIEW = 46,
  TRIAL_ADVICE = "Relie chaque Pile au Juge, à travers tes pièces. Ici, tout est gratuit.";

export interface TableNeeds extends PlayNeeds {
  // Le temps passé loin de la partie avant cette visite, en secondes.
  away: number;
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
  // La dernière question se pose une fois par visite : le joueur peut fermer et réfléchir.
  #endingAsked = false;
  readonly #hud: Hud;
  #isRefined = false;
  #isStarted = false;
  #last = performance.now();
  readonly #needs: TableNeeds;
  readonly #play: Play;
  readonly #sheet: Sheet;
  #sinceHud = HUD_EVERY;
  #sinceSave = 0;
  readonly #watch = new FinenessWatch();
  readonly #stopping = new AbortController();
  // Un circuit commencé reste là quand le joueur sort de l'atelier et y revient.
  readonly #trials = new Map<TrialId, Trial>();
  readonly #workshop: Workshop;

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
    this.#workshop = new Workshop(this.#play, {
      leave: () => {
        this.#leaveTrial();
      },
    });
    frame.append(
      ...this.#hud.elements,
      this.#workshop.element,
      voice.advice,
      this.#sheet.element,
      voice.status,
    );
    this.#dress();
    this.#frameIsland();
    stage.view.settle();
    this.#listen();
  }

  start(): void {
    this.#last = performance.now();
    this.#welcomeBack(this.#needs.away);
    this.#isStarted = true;
    this.#tick();
  }

  #tick(): void {
    requestAnimationFrame((now) => {
      this.#frame(now);
    });
  }

  close(): void {
    this.#save();
    this.#stopping.abort();
    void this.#play.sound.close();
    this.#needs.stage.dispose();
  }

  #welcomeBack(seconds: number): void {
    const { session, voice } = this.#needs,
      gain = comeBack(session, seconds);

    if (gain >= 1) {
      voice.say(`Pendant ton absence, l'usine a gagné ${short(gain)} tokens.`, 9);
    }
  }

  // L'usine a changé d'un coup : l'île reprend sa taille, les tiroirs leur contenu.
  #reset(): void {
    this.#play.letGo();
    this.#frameIsland();
    this.#hud.refresh();
    this.#save();
  }

  #save(): void {
    // Avant le départ, l'absence n'est pas payée : une sauvegarde la perdrait.
    if (!this.#isStarted) {
      return;
    }

    const { session, settings, store } = this.#needs,
      { hand, trial } = this.#play,
      carried = trial ? undefined : hand.carried;

    store(writeSave({ at: Date.now(), carried, session, settings }));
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

  #enterTrial(id: TrialId): void {
    const { canvas, frame, stage } = this.#needs,
      trial = this.#trials.get(id) ?? openTrial(id),
      [width, height] = TRIALS[id].size;

    this.#trials.set(id, trial);
    this.#play.letGo();
    this.#play.trial = trial;
    this.#play.cursor = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
    this.#play.cursorShown = false;
    frame.toggleAttribute("data-workshop", true);
    this.#hud.refresh();
    this.#workshop.refresh();
    stage.shape({ beach: 0.6, x0: 0, x1: width, y0: 0, y1: height });
    stage.view.fit({ height, width }, this.#freeRoom());
    canvas.focus({ preventScroll: true });
  }

  // La part de l'écran que rien ne couvre pendant une épreuve.
  #freeRoom(): Room {
    const { canvas, frame } = this.#needs,
      panel = this.#workshop.element.getBoundingClientRect(),
      drawer = frame.querySelector(".shop")?.getBoundingClientRect(),
      isNarrow = panel.top < canvas.clientHeight / 2;

    return isNarrow
      ? { bottom: drawer?.top ?? canvas.clientHeight, side: 0, top: panel.bottom }
      : { bottom: panel.top, side: drawer?.right ?? 0, top: 0 };
  }

  #leaveTrial(): void {
    const { canvas, frame } = this.#needs,
      { trial } = this.#play;

    if (trial) {
      stopTrial(trial);
    }

    this.#play.letGo();
    this.#play.chosen = undefined;
    this.#play.trial = undefined;
    this.#play.cursorShown = false;
    frame.toggleAttribute("data-workshop", false);
    this.#workshop.refresh();
    this.#frameIsland();
    this.#hud.refresh();
    this.#save();
    canvas.focus({ preventScroll: true });
  }

  #open(panel: PanelName | "ending"): void {
    const { leave, root, stage } = this.#needs,
      common = {
        closed: () => {
          this.#hud.refresh();
        },
        play: this.#play,
        portraits: stage.portraits,
        root,
        tryTrial: (id: TrialId) => {
          this.#enterTrial(id);
        },
      };

    this.#play.chosen = undefined;
    this.#play.letGo();

    if (panel === "research") {
      openResearch(common);
    } else if (panel === "retrain") {
      openRetrain({
        ...common,
        retrained: () => {
          this.#reset();
        },
      });
    } else if (panel === "trials") {
      openTrials(common);
    } else if (panel === "ending") {
      openEnding(common);
    } else {
      openOptions({
        ...common,
        changed: () => {
          this.#dress();
        },
        erase: () => {
          Object.assign(this.#needs.session, newSession());
          this.#endingAsked = false;
          this.#reset();
        },
        leave,
        remeasure: () => {
          this.#watch.reset();
        },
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

  // « Légère » plafonne la finesse. « Belle » laisse la carte graphique dire ce qu'elle tient.
  #measure(seconds: number): void {
    const { settings, stage } = this.#needs;

    this.#watch.feed(seconds);
    stage.fineness = finenessOf(
      settings.rich ? this.#watch.level : Math.max(LIGHT_LEVEL, this.#watch.level),
    );

    if (this.#watch.isProven && settings.rich && !this.#isRefined) {
      this.#isRefined = true;
      void this.#refine();
    }
  }

  // Les modèles les plus fins arrivent en fond, sur une carte graphique qui a montré sa vitesse.
  async #refine(): Promise<void> {
    const { fineModels, stage } = this.#needs;

    if (fineModels === undefined) {
      return;
    }

    try {
      await stage.refine(fineModels);
    } catch {
      // La finesse moyenne reste en place : rien ne manque au jeu.
    }
  }

  // Ce qui revient de temps en temps : la dernière question et la sauvegarde.
  #keepUp(): void {
    if (isEndingDue(this.#needs.session) && !this.#endingAsked && !this.#play.trial) {
      this.#endingAsked = true;
      this.#open("ending");
    }

    if (this.#sinceSave >= SAVE_EVERY) {
      this.#save();
      this.#sinceSave = 0;
    }
  }

  #frame(now: number): void {
    if (this.#stopping.signal.aborted) {
      return;
    }

    const { session, settings, stage, voice } = this.#needs,
      { busy, cursor, cursorShown, hand, site, trial } = this.#play,
      elapsed = (now - this.#last) / 1000,
      seconds = Math.min(LONGEST_FRAME, elapsed),
      preview = previewOf(site, hand);

    this.#last = now;
    this.#sinceHud += seconds;
    this.#sinceSave += seconds;
    // Un onglet caché ne reçoit plus d'image : son absence se paie au retour.
    this.#welcomeBack(elapsed);
    this.#play.advance(seconds);
    this.#sheet.refresh();
    this.#measure(elapsed);
    this.#needs.canvas.toggleAttribute("data-placing", busy);

    if (this.#sinceHud >= HUD_EVERY) {
      voice.advise(preview.reason ?? (trial ? TRIAL_ADVICE : advice(session)), this.#sinceHud);
      this.#workshop.refresh();
      this.#hud.refresh();
      this.#sinceHud = 0;
    }

    this.#keepUp();

    stage.draw({
      arrows: busy || settings.arrows === "always",
      board: site.board,
      cursor: cursorShown ? cursor : undefined,
      grid: busy || cursorShown,
      lead: trial ? trial.leftover : session.leftover,
      past: trial ? [] : ghostsAshore(session),
      preview,
      seconds,
    });
    this.#tick();
  }
}
