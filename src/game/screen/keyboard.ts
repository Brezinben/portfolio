// Le clavier : un curseur de case, et les mêmes gestes que la souris.

import type { Cell, Piece } from "../pieces.ts";
import type { Play } from "./play.ts";

// Chaque flèche suit un bord de l'île, tel que la vue isométrique le montre.
const ARROWS: ReadonlyMap<string, Cell> = new Map([
  ["ArrowDown", { x: 0, y: 1 }],
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
]);

export interface KeyboardHooks {
  openSheet: (piece: Piece) => void;
}

const middleOf = ({ x, y }: Cell): Cell => {
  return { x: x + 0.5, y: y + 0.5 };
};

export const linkFrom = (play: Play, from: Cell): void => {
  play.pull(from);
  play.aim(middleOf(from));
  play.cursorShown = true;
  play.voice.say("Va jusqu'à une entrée avec les flèches, puis Entrée. Échap annule.", 6);
};

export const listenToKeys = (
  canvas: HTMLCanvasElement,
  play: Play,
  { openSheet }: KeyboardHooks,
): void => {
  const { session, stage, voice } = play,
    move = ({ x, y }: Cell): void => {
      const last = session.board.side - 1,
        { cursor } = play;

      // La première flèche montre le curseur là où il est.
      if (play.cursorShown) {
        play.cursor = {
          x: Math.min(last, Math.max(0, cursor.x + x)),
          y: Math.min(last, Math.max(0, cursor.y + y)),
        };
      }

      play.cursorShown = true;
      play.aim(middleOf(play.cursor));
      stage.view.reveal(play.cursor);
      voice.announce(play.describe(play.cursor));
    },
    enter = (): void => {
      const piece = play.pieceAt(play.cursor);

      play.aim(middleOf(play.cursor));

      if (play.busy) {
        play.act();
      } else if (!piece || piece.kind === "core") {
        play.startFeeding(play.aboveCore());
      } else {
        openSheet(piece);
      }
    },
    commands: ReadonlyMap<string, () => void> = new Map([
      [
        " ",
        () => {
          play.startFeeding(play.aboveCore());
        },
      ],
      [
        "Delete",
        () => {
          const piece = play.pieceAt(play.cursor);

          if (piece) {
            play.sell(piece);
          }
        },
      ],
      ["Enter", enter],
      [
        "l",
        () => {
          linkFrom(play, play.cursor);
        },
      ],
    ]);

  canvas.addEventListener("keydown", (event) => {
    const { altKey, ctrlKey, key, metaKey, repeat } = event,
      arrow = ARROWS.get(key),
      command = commands.get(key.length > 1 ? key : key.toLowerCase());

    if (altKey || ctrlKey || metaKey || (!arrow && !command)) {
      return;
    }

    event.preventDefault();

    if (arrow) {
      move(arrow);
    } else if (!repeat) {
      command?.();
    }
  });

  for (const type of ["blur", "keyup"] as const) {
    canvas.addEventListener(type, () => {
      play.stopFeeding();
    });
  }
};
