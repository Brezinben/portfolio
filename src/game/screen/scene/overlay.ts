// Ce qui se montre pendant un geste : les fantômes, les ports et le curseur du clavier.

import { Color, Mesh, MeshStandardMaterial, RingGeometry, type Scene } from "three";
import type { Preview, ShownPort } from "../../hand.ts";
import { Batches } from "./batches.ts";
import type { Cell } from "../../pieces.ts";
import { MODELS } from "./palette.ts";
import type { Models } from "./models.ts";
import { PIECES } from "../../data.ts";
import { type Look, ghostMaterial } from "./materials.ts";

const SMALL_SIGN = 0.75,
  STEPS = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const,
  SIGNS = { input: "port-entree", output: "port-sortie", reject: "port-rejet" } as const;

interface OverlayPaint {
  look: Look;
  // Les signes de port ont la matière des machines : ils partent avec leurs lots.
  signs: Batches;
}

export class Overlay {
  readonly #cursor: Mesh;
  readonly #models: Models;
  readonly #no: Batches;
  readonly #signs: Batches;
  readonly #yes: Batches;

  constructor(scene: Scene, models: Models, { look, signs }: OverlayPaint) {
    this.#models = models;
    this.#signs = signs;
    this.#yes = new Batches(scene, models, {
      material: ghostMaterial(look, new Color("#1fae7a")),
    });
    this.#no = new Batches(scene, models, { material: ghostMaterial(look, new Color("#ff2d1f")) });
    // Un anneau à quatre côtés est un cadre carré.
    this.#cursor = new Mesh(
      new RingGeometry(0.6, 0.72, 4, 1, Math.PI / 4),
      new MeshStandardMaterial({ color: "#f3f6ff", emissive: "#f3f6ff", emissiveIntensity: 0.6 }),
    );
    this.#cursor.rotation.x = -Math.PI / 2;
    scene.add(this.#cursor);
  }

  draw({ ghosts, ports }: Preview, cursor: Cell | undefined, time: number): void {
    this.#drawGhosts(ghosts);
    this.#drawPorts(ports, time);
    this.#cursor.visible = cursor !== undefined;

    if (cursor) {
      this.#cursor.position.set(cursor.x + 0.5, 0.06, cursor.y + 0.5);
    }
  }

  #drawGhosts(ghosts: Preview["ghosts"]): void {
    this.#yes.begin();
    this.#no.begin();

    for (const { kind, ok, turn, x, y } of ghosts) {
      const { size } = PIECES[kind],
        pose = { heading: (turn * Math.PI) / 2, height: 0.04, x: x + size / 2, z: y + size / 2 };

      (ok ? this.#yes : this.#no).draw({ model: MODELS[kind], pose });

      // La couleur n'est jamais le seul signe : une croix marque le refus.
      if (!ok) {
        this.#no.draw({
          model: "faux",
          pose: { ...pose, heading: Math.PI / 4, height: size > 1 ? size : 0.5 },
        });
      }
    }

    this.#yes.end();
    this.#no.end();
  }

  // Un signe se colle au bord de la machine, face à l'objet qui arrive ou qui part.
  #drawPorts(ports: ReadonlyArray<ShownPort>, time: number): void {
    for (const { open, role, small, turn, x, y } of ports) {
      const model = open ? SIGNS[role] : "port-ferme",
        seconds = this.#models.all.get(model)?.gesture?.seconds ?? 1,
        size = small ? SMALL_SIGN : 1,
        [dx, dy] = STEPS[turn],
        inward = role === "input" ? 0.5 : -0.5;

      this.#signs.draw({
        gesture: open ? time % seconds : 0,
        model,
        pose: {
          heading: ((role === "input" ? turn + 2 : turn) * Math.PI) / 2,
          tall: size,
          wide: size,
          x: x + 0.5 + dx * inward,
          z: y + 0.5 + dy * inward,
        },
      });
    }
  }
}
