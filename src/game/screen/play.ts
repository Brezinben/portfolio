// Ce que le joueur fait, sans savoir comment il le fait : la souris, le doigt, le clavier et les
// boutons appellent ces mêmes actions.

import { type Cell, type Piece, isFixed, isMachine } from "../pieces.ts";
import {
  type Hand,
  type Outcome,
  type Tool,
  type Worksite,
  aimAt,
  cancel,
  confirm,
  lift,
  newHand,
  pick,
  pull,
  turnHand,
} from "../hand.ts";
import { type Meal, type Session, advance, clickCore } from "../session.ts";
import { type BuildKind, PIECES } from "../data.ts";
import { countOf, pieceAt, rotate } from "../engine.ts";
import { isPriced, piecePrice, sell, short } from "../economy.ts";
import { type Trial, advanceTrial, worksiteOf } from "../trials.ts";
import type { Settings } from "../save.ts";
import { Sound } from "./sound.ts";
import { lackText } from "../advice.ts";
import type { Stage } from "./scene/stage.ts";
import type { Voice } from "./voice.ts";

const FIRST_REPEAT = 0.35,
  REPEAT = 0.2,
  // Un gain affiché à chaque bouchée ferait un mur de chiffres.
  FLIGHT_EVERY = 0.5,
  STATES = {
    blocked: "Bloquée : sa sortie est pleine.",
    waiting: "Attend sa matière.",
    working: "Travaille.",
  } as const;

export const stateOf = (piece: Piece): string => {
  return isMachine(piece) ? STATES[piece.status] : "";
};

export interface PlayNeeds {
  session: Session;
  settings: Settings;
  stage: Stage;
  voice: Voice;
}

export class Play {
  // La pièce dont la fiche est ouverte.
  chosen: Piece | undefined;
  // La case visée au clavier. Elle ne se montre qu'après une première flèche.
  cursor: Cell;
  cursorShown = false;
  readonly hand: Hand = newHand();
  readonly session: Session;
  readonly settings: Settings;
  readonly sound: Sound;
  readonly stage: Stage;
  // L'épreuve ouverte dans l'atelier. L'île continue de travailler derrière elle.
  trial: Trial | undefined;
  readonly voice: Voice;
  #feedingAt: Cell | undefined;
  #sinceFlight = 0;
  #untilRepeat = 0;

  constructor({ session, settings, stage, voice }: PlayNeeds) {
    this.session = session;
    this.settings = settings;
    this.sound = new Sound(settings);
    this.stage = stage;
    this.voice = voice;
    this.cursor = this.#coreCenter();
  }

  // Le plateau où agit la main.
  get site(): Worksite {
    return this.trial ? worksiteOf(this.trial) : this.session;
  }

  get core(): Piece | undefined {
    return [...this.site.board.pieces.values()].find((piece) => {
      return piece.kind === "core";
    });
  }

  pieceAt({ x, y }: Cell): Piece | undefined {
    return pieceAt(this.site.board, Math.floor(x), Math.floor(y));
  }

  describe({ x, y }: Cell): string {
    const piece = this.pieceAt({ x, y }),
      place = `Colonne ${Math.floor(x) + 1}, ligne ${Math.floor(y) + 1}`;

    if (piece) {
      return `${place} : ${PIECES[piece.kind].name}. ${stateOf(piece)}`.trim();
    }

    return `${place} : ${this.site.board.buildable(Math.floor(x), Math.floor(y)) ? "libre" : "la mer"}.`;
  }

  // Le maintien nourrit le Modèle, au même rythme à la souris et au clavier.
  startFeeding(at: Cell): void {
    if (this.trial) {
      return;
    }

    this.#feedingAt = at;
    this.#untilRepeat = FIRST_REPEAT;
    this.#feed(at);
  }

  stopFeeding(): void {
    this.#feedingAt = undefined;
  }

  // La main tient une pièce, un outil ou le bout d'un tapis.
  get busy(): boolean {
    const { carried, pulled, tool } = this.hand;

    return Boolean(carried ?? pulled ?? tool);
  }

  get feeding(): boolean {
    return this.#feedingAt !== undefined;
  }

  priceOf(kind: BuildKind): number {
    const { board, effects } = this.site;

    return isPriced(kind) && !this.trial ? piecePrice(effects, kind, countOf(board, kind)) : 0;
  }

  pick(tool: Tool | undefined): void {
    const missing = tool && tool !== "erase" ? this.priceOf(tool) - this.site.game.tokens : 0;

    this.chosen = undefined;

    if (tool && missing > 0) {
      this.lack(missing);

      return;
    }

    pick(this.site, this.hand, this.hand.tool === tool ? undefined : tool);

    if (this.hand.tool && this.hand.tool !== "erase") {
      this.voice.announce(`${PIECES[this.hand.tool].name} en main.`);
    }
  }

  lack(missing: number): void {
    this.voice.say(lackText(missing));
  }

  aim(at: Cell | undefined): void {
    aimAt(this.hand, at);
  }

  lift(piece: Piece): void {
    if (lift(this.site, this.hand, piece)) {
      this.chosen = undefined;
    }
  }

  pull(from: Cell): void {
    this.chosen = undefined;
    pull(this.hand, from);
  }

  // Rend faux quand il n'y avait rien à lâcher.
  letGo(): boolean {
    if (this.chosen) {
      this.chosen = undefined;

      return true;
    }

    this.voice.hush();

    return cancel(this.site, this.hand);
  }

  turn(): void {
    const { chosen, hand } = this;

    if (!hand.carried && !hand.tool && chosen) {
      this.turnPiece(chosen);

      return;
    }

    turnHand(hand);
  }

  turnPiece(piece: Piece): void {
    rotate(piece);
    this.stage.bump(piece);
    this.voice.announce(`${PIECES[piece.kind].name} : tournée.`);
  }

  sell(piece: Piece): void {
    if (!isFixed(piece.kind)) {
      this.chosen = undefined;
      this.#show({
        piece,
        price: sell(this.site.game, this.site.board, piece),
        type: "sold",
      });
    }
  }

  act(): Outcome {
    const outcome = confirm(this.site, this.hand);

    this.#show(outcome);

    return outcome;
  }

  advance(seconds: number): void {
    this.#sinceFlight += seconds;

    if (this.trial) {
      advanceTrial(this.trial, seconds);
    }

    for (const meal of advance(this.session, seconds)) {
      this.#swallow(meal);
    }

    if (this.#feedingAt) {
      this.#untilRepeat -= seconds;

      if (this.#untilRepeat <= 0) {
        this.#untilRepeat = REPEAT;
        this.#feed(this.#feedingAt);
      }
    }
  }

  // Le point de l'écran au-dessus du Modèle.
  aboveCore(): Cell {
    return this.stage.view.toScreen(this.#coreCenter(), 2.6);
  }

  #coreCenter(): Cell {
    const { side } = this.site.board;

    return { x: Math.floor(side / 2), y: Math.floor(side / 2) };
  }

  #feed(at: Cell): void {
    const { core, session, stage, voice } = this,
      gain = clickCore(session);

    voice.fly(`+${short(gain)}`, at);
    this.sound.plop({ pitch: 260, seconds: 0.07, volume: 0.06 });

    if (core) {
      stage.bump(core);
      stage.burst({ color: "#ffb01f", count: 5, x: core.x + 1.5, y: 1.6, z: core.y + 1.5 });
    }
  }

  #swallow({ gain, item }: Meal): void {
    const { core, stage, voice } = this;

    stage.taste(item);

    if (core && this.#sinceFlight > FLIGHT_EVERY) {
      this.#sinceFlight = 0;
      stage.bump(core);
      voice.fly(item.truth ? `+${short(gain)}` : "Faux !", this.aboveCore());
    }
  }

  #show(outcome: Outcome): void {
    const { stage, voice } = this;

    if (outcome.type === "refused") {
      voice.say(outcome.reason);
    } else if (outcome.type === "sold") {
      this.sound.plop({ pitch: 180, seconds: 0.16 });
      const { kind, size, x, y } = outcome.piece;

      stage.burst({ color: "#7fa8ff", count: 8 * size, x: x + size / 2, y: 0.4, z: y + size / 2 });
      voice.announce(
        this.trial
          ? `${PIECES[kind].name} : retiré.`
          : `${PIECES[kind].name} : revendu, ${short(outcome.price)} tokens.`,
      );
    } else if (outcome.type === "placed") {
      this.sound.plop();

      for (const { x, y } of outcome.cells) {
        const piece = this.pieceAt({ x, y }),
          size = piece?.size ?? 1;

        stage.burst({
          color: "#7fa8ff",
          count: outcome.cells.length > 1 ? 2 : 6 * size,
          x: x + size / 2,
          y: 0.15,
          z: y + size / 2,
        });
      }

      const [first] = outcome.cells,
        piece = first && this.pieceAt(first);

      voice.announce(piece ? `${PIECES[piece.kind].name} : posé.` : "Posé.");
    }
  }
}
