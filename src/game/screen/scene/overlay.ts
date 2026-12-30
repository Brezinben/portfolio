// Ce qui se montre pendant un geste : les fantômes, les ports et le curseur du clavier.

import { Color, Mesh, MeshStandardMaterial, RingGeometry, type Scene } from "three";
import type { Ghost, Preview, ShownPort } from "../../hand.ts";
import { Batches, type Pose } from "./batches.ts";
import type { Blueprint } from "../../blueprint.ts";
import type { Cell } from "../../pieces.ts";
import { MODELS } from "./palette.ts";
import type { Models } from "./models.ts";
import { PIECES } from "../../data.ts";
import { type Look, ghostMaterial } from "./materials.ts";

const SMALL_SIGN = 0.75,
  poseOf = ({ kind, turn, x, y }: Pick<Ghost, "kind" | "turn" | "x" | "y">): Pose => {
    const { size } = PIECES[kind];

    return { heading: (turn * Math.PI) / 2, height: 0.04, x: x + size / 2, z: y + size / 2 };
  },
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

export interface OverlayFrame {
  cursor: Cell | undefined;
  // L'ancienne usine, tant qu'elle se rebâtit.
  past: ReadonlyArray<Blueprint>;
  preview: Preview;
}

export class Overlay {
  readonly #cursor: Mesh;
  readonly #models: Models;
  readonly #no: Batches;
  readonly #past: Batches;
  readonly #signs: Batches;
  readonly #yes: Batches;

  constructor(scene: Scene, models: Models, { look, signs }: OverlayPaint) {
    this.#models = models;
    this.#signs = signs;
    this.#yes = new Batches(scene, models, {
      material: ghostMaterial(look, new Color("#1fae7a")),
    });
    this.#no = new Batches(scene, models, { material: ghostMaterial(look, new Color("#ff2d1f")) });
    // Bleu : l'ancienne usine attend ses tokens. Vert et rouge répondent à un geste.
    this.#past = new Batches(scene, models, {
      material: ghostMaterial(look, new Color("#4c7dff")),
    });
    // Un anneau à quatre côtés est un cadre carré.
    this.#cursor = new Mesh(
      new RingGeometry(0.6, 0.72, 4, 1, Math.PI / 4),
      new MeshStandardMaterial({ color: "#f3f6ff", emissive: "#f3f6ff", emissiveIntensity: 0.6 }),
    );
    this.#cursor.rotation.x = -Math.PI / 2;
    scene.add(this.#cursor);
  }

  draw({ cursor, past, preview }: OverlayFrame, time: number): void {
    this.#drawPast(past);
    this.#drawGhosts(preview.ghosts);
    this.#drawPorts(preview.ports, time);
    this.#cursor.visible = cursor !== undefined;

    if (cursor) {
      this.#cursor.position.set(cursor.x + 0.5, 0.06, cursor.y + 0.5);
    }
  }

  #drawPast(blueprints: ReadonlyArray<Blueprint>): void {
    this.#past.begin();

    for (const blueprint of blueprints) {
      this.#past.draw({ model: MODELS[blueprint.kind], pose: poseOf(blueprint) });
    }

    this.#past.end();
  }

  #drawGhosts(ghosts: Preview["ghosts"]): void {
    this.#yes.begin();
    this.#no.begin();

    for (const ghost of ghosts) {
      const { kind, ok } = ghost,
        { size } = PIECES[kind],
        pose = poseOf(ghost);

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
