// La souris et le doigt, traduits en gestes du jeu.

import { type Cell, type Piece, isFixed } from "../pieces.ts";
import type { Play } from "./play.ts";
import { isOutlet } from "../hand.ts";

// Sous cette distance en pixels, un appui reste un clic.
const STILL = 7,
  ZOOM_STEP = 1.12;

interface Press {
  erasing: boolean;
  from: Cell;
  last: Cell;
  moved: boolean;
  piece: Piece | undefined;
}

export interface GestureHooks {
  openSheet: (piece: Piece) => void;
}

const pointOf = ({ clientX, clientY }: MouseEvent): Cell => {
    return { x: clientX, y: clientY };
  },
  isRoad = ({ kind }: Piece): boolean => {
    return kind === "belt" || kind === "bridge";
  },
  distance = (one: Cell, other: Cell): number => {
    return Math.hypot(one.x - other.x, one.y - other.y);
  };

export const listenToPointer = (
  canvas: HTMLCanvasElement,
  play: Play,
  { openSheet }: GestureHooks,
): void => {
  const { hand, stage } = play,
    { view } = stage,
    fingers = new Map<number, Cell>();
  let press: Press | undefined = undefined;

  const aim = (event: MouseEvent): Cell | undefined => {
      const at = view.toBoard(event.clientX, event.clientY);

      play.aim(at);

      return at;
    },
    // Le Modèle est haut : à l'écran, son corps couvre des cases placées derrière lui.
    under = (event: MouseEvent): Piece | undefined => {
      const { core } = play,
        at = view.toBoard(event.clientX, event.clientY),
        piece = at && play.pieceAt(at);

      if (piece || !core) {
        return piece;
      }

      const middle = view.toScreen({ x: core.x + 1.5, y: core.y + 1.5 }, 1.3),
        edge = view.toScreen({ x: core.x + 3, y: core.y }, 1.3);

      return distance(pointOf(event), middle) < distance(edge, middle) * 0.8 ? core : undefined;
    },
    dropAll = (): void => {
      press = undefined;
      play.stopFeeding();

      if (hand.carried ?? hand.pulled) {
        play.letGo();
      }
    },
    pressRight = (event: PointerEvent): void => {
      const piece = under(event);

      if (!play.letGo() && piece) {
        play.sell(piece);
      }
    },
    pressLeft = (event: PointerEvent, at: Cell | undefined): void => {
      const piece = under(event),
        from = pointOf(event);

      if (hand.tool === "belt" && at) {
        play.pull(at);
      } else if (hand.tool === "erase") {
        play.act();
      } else if (!hand.tool && piece?.kind === "core") {
        play.startFeeding(from);
      } else if (!hand.tool && at && isOutlet(play.session, at)) {
        play.pull(at);
      }

      press = { erasing: hand.tool === "erase", from, last: from, moved: false, piece };
    },
    drag = (event: PointerEvent, held: Press): void => {
      const now = pointOf(event),
        { last, piece } = held;

      held.moved ||= distance(now, held.from) > STILL;
      held.last = now;

      if (held.erasing) {
        play.act();
      } else if (held.moved && !hand.tool && !hand.pulled && !hand.carried && !play.feeding) {
        if (piece && !isFixed(piece.kind) && !isRoad(piece)) {
          play.lift(piece);
        } else {
          view.slide(now.x - last.x, now.y - last.y);
        }
      }
    },
    pinch = (event: PointerEvent, before: Cell): void => {
      const other = [...fingers].find(([id]) => {
        return id !== event.pointerId;
      })?.[1];

      if (other) {
        const apart = distance(pointOf(event), other);

        view.zoom(distance(before, other) / Math.max(1, apart));
      }
    },
    release = (event: PointerEvent, held: Press): void => {
      const fed = play.feeding;

      play.stopFeeding();

      if (hand.pulled ?? hand.carried) {
        play.act();
      } else if (hand.tool) {
        if (!held.erasing) {
          play.act();
        }
      } else if (!held.moved && !fed && held.piece) {
        openSheet(held.piece);
      }

      // Un doigt levé ne vise plus rien.
      if (event.pointerType === "touch") {
        play.aim(undefined);
      }
    };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, pointOf(event));
    play.cursorShown = false;

    if (fingers.size > 1) {
      dropAll();

      return;
    }

    const at = aim(event);

    if (event.button === 2) {
      pressRight(event);
    } else if (event.button === 0) {
      play.chosen = undefined;
      pressLeft(event, at);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const before = fingers.get(event.pointerId);

    play.cursorShown = false;

    aim(event);

    if (before && fingers.size === 2) {
      pinch(event, before);
    } else if (before && press) {
      drag(event, press);
    } else if (!before) {
      const at = hand.aim,
        pulls = !hand.tool && at && isOutlet(play.session, at);

      canvas.dataset.over = pulls ? "outlet" : (under(event)?.kind ?? "");
    }

    if (before) {
      fingers.set(event.pointerId, pointOf(event));
    }
  });

  canvas.addEventListener("pointerup", (event) => {
    fingers.delete(event.pointerId);

    if (press) {
      aim(event);
      release(event, press);
      press = undefined;
    }
  });

  canvas.addEventListener("pointercancel", (event) => {
    fingers.delete(event.pointerId);
    dropAll();
  });

  canvas.addEventListener("pointerleave", () => {
    if (!press) {
      play.aim(undefined);
    }
  });

  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      view.zoom(event.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    },
    { passive: false },
  );
};
