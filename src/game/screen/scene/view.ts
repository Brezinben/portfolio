// La vue isométrique : où elle regarde, et le passage entre une case et un point de l'écran.

import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { BOARD_SIDE } from "../../data.ts";
import type { Cell } from "../../pieces.ts";

const DISTANCE = 60,
  HEIGHT = 62,
  // Au-delà de ce rapport, un écran large montre plus de haut et non plus de côtés.
  WIDEST = 1.9,
  NEAREST = 9,
  FARTHEST = 46,
  EASE = 9,
  // La vue penchée écrase la profondeur de ce rapport.
  TILT = Math.sin(Math.atan2(HEIGHT, DISTANCE * Math.SQRT2));

// La place libre à l'écran, en pixels. « side » est prise de chaque côté.
export interface Room {
  bottom: number;
  side: number;
  top: number;
}

const clamp = (value: number, low: number, high: number): number => {
  return Math.min(high, Math.max(low, value));
};

export class View {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 220);
  shake = 0;
  readonly #canvas: HTMLCanvasElement;
  readonly #floor = new Plane(new Vector3(0, 1, 0), 0);
  readonly #goal = { wide: 24, x: BOARD_SIDE / 2, z: BOARD_SIDE / 2 };
  readonly #now = { wide: 24, x: BOARD_SIDE / 2, z: BOARD_SIDE / 2 };
  readonly #point = new Vector3();
  readonly #ray = new Raycaster();

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
  }

  get center(): Cell {
    return { x: this.#now.x, y: this.#now.z };
  }

  get wide(): number {
    return this.#now.wide;
  }

  frame(center: Cell, wide: number): void {
    Object.assign(this.#goal, { wide, x: center.x, z: center.y });
  }

  // Cadre un plateau entier, au milieu de la place libre.
  fit({ height, width }: { height: number; width: number }, { bottom, side, top }: Room): void {
    const { clientHeight, clientWidth } = this.#canvas,
      across = (width + height) / Math.SQRT2 + 2,
      pixels = Math.min((clientWidth - side * 2) / across, (bottom - top) / (across * TILT + 1.5)),
      wide = clientWidth / (pixels * Math.min(WIDEST, clientWidth / clientHeight)),
      lift = (clientHeight - bottom - top) / 2 / (pixels * TILT * Math.SQRT2);

    this.frame({ x: width / 2 + lift, y: height / 2 + lift }, wide);
  }

  zoom(factor: number): void {
    this.#goal.wide = clamp(this.#goal.wide * factor, NEAREST, FARTHEST);
  }

  // Déplace la vue de ce nombre de pixels.
  slide(dx: number, dy: number): void {
    const { clientHeight, clientWidth } = this.#canvas,
      unit = (this.#now.wide * Math.min(WIDEST, clientWidth / clientHeight)) / clientWidth,
      across = (dx * unit) / Math.SQRT2,
      along = (dy * unit) / Math.SQRT2 / TILT;

    this.#goal.x = clamp(this.#goal.x - across - along, 0, BOARD_SIDE);
    this.#goal.z = clamp(this.#goal.z + across - along, 0, BOARD_SIDE);
  }

  // Garde la case visée au clavier loin du bord de l'écran.
  reveal({ x, y }: Cell): void {
    const { height, width } = this.#canvas.getBoundingClientRect(),
      point = this.toScreen({ x, y }, 0),
      margin = 0.25;

    if (
      point.x < width * margin ||
      point.x > width * (1 - margin) ||
      point.y < height * margin ||
      point.y > height * (1 - margin)
    ) {
      Object.assign(this.#goal, { x, z: y });
    }
  }

  follow(seconds: number, jolt: number): void {
    const ease = 1 - Math.exp(-seconds * EASE);

    for (const key of ["wide", "x", "z"] as const) {
      this.#now[key] += (this.#goal[key] - this.#now[key]) * ease;
    }

    this.shake *= Math.exp(-seconds * 8);
    this.#aim(jolt * this.shake);
  }

  // Va tout de suite au but, sans glisser.
  settle(): void {
    Object.assign(this.#now, this.#goal);
    this.#aim(0);
  }

  // Le point du sol sous ce point de l'écran.
  toBoard(clientX: number, clientY: number): Cell | undefined {
    const { height, left, top, width } = this.#canvas.getBoundingClientRect();

    this.#ray.setFromCamera(
      new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2),
      this.camera,
    );

    const hit = this.#ray.ray.intersectPlane(this.#floor, this.#point);

    return hit ? { x: hit.x, y: hit.z } : undefined;
  }

  toScreen({ x, y }: Cell, height: number): Cell {
    const box = this.#canvas.getBoundingClientRect(),
      point = this.#point.set(x, height, y).project(this.camera);

    return {
      x: box.left + ((point.x + 1) / 2) * box.width,
      y: box.top + ((1 - point.y) / 2) * box.height,
    };
  }

  #aim(jolt: number): void {
    const { camera } = this,
      { clientHeight, clientWidth } = this.#canvas,
      ratio = Math.max(0.2, (clientWidth || 1) / (clientHeight || 1)),
      { wide, x, z } = this.#now,
      turn = performance.now() / 14,
      shiftX = Math.sin(turn) * jolt,
      shiftZ = Math.cos(turn * 1.17) * jolt;

    camera.right = (wide * Math.min(ratio, WIDEST)) / 2;
    camera.left = -camera.right;
    camera.top = camera.right / ratio;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.position.set(x + DISTANCE + shiftX, HEIGHT, z + DISTANCE + shiftZ);
    camera.lookAt(x + shiftX, 0, z + shiftZ);
    camera.updateMatrixWorld();
  }
}
