// Le dessin par lots : toutes les copies d'une même partie partent en un seul appel.

import {
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  type Scene,
  Vector3,
} from "three";
import type { Gesture, Model, Models, Part } from "./models.ts";

const FIRST_CAPACITY = 32;

export interface Pose {
  // La hauteur, puis les deux échelles : « wide » au sol, « tall » vers le haut.
  height?: number;
  // En radians.
  heading?: number;
  tall?: number;
  wide?: number;
  x: number;
  z: number;
}

// Ce que l'état du moteur impose à une partie, par-dessus son geste.
export interface Motion {
  // En radians.
  heading?: number;
  // La partie qui porte celle-ci pour cette image, et la place sur elle.
  host?: { name: string; x: number; z: number };
}

export interface Drawing {
  // Le temps écoulé dans le geste du modèle, ou rien au repos.
  gesture?: number | undefined;
  model: string;
  move?: ((part: string) => Motion | undefined) | undefined;
  pose: Pose;
  // Une teinte par partie : le poids qui s'allume prend celle de l'objet mangé.
  tint?: ((part: string) => Color | undefined) | undefined;
}

interface Paint {
  // Sans matière de verre, les vitres ne se dessinent pas.
  glass?: Material;
  material: Material;
  outline?: Material;
}

interface Lot {
  count: number;
  mesh: InstancedMesh;
  outline: InstancedMesh | undefined;
}

const WHITE = new Color("#ffffff");

export class Batches {
  // Les flèches des tapis sont une partie du modèle, montrée à la demande.
  readonly hidden = new Set<string>();
  // Les contours doublent les appels de dessin : une carte lente s'en passe.
  outlined = true;
  readonly #euler = new Euler();
  readonly #lots = new Map<Part, Lot>();
  readonly #ground = new Matrix4();
  readonly #matrices = Array.from({ length: 16 }, () => {
    return new Matrix4();
  });
  readonly #models: Models;
  readonly #paint: Paint;
  readonly #position = new Vector3();
  readonly #quaternion = new Quaternion();
  readonly #scale = new Vector3();
  readonly #scene: Scene;

  constructor(scene: Scene, models: Models, paint: Paint) {
    this.#scene = scene;
    this.#models = models;
    this.#paint = paint;
  }

  begin(): void {
    for (const lot of this.#lots.values()) {
      lot.count = 0;
    }
  }

  draw({ gesture, model, move, pose, tint }: Drawing): void {
    const known = this.#models.all.get(model);

    if (!known) {
      return;
    }

    this.#compose(pose);

    for (const [index, part] of known.parts.entries()) {
      const matrix = this.#matrices[index];

      if (matrix) {
        this.#rest(part);
        this.#play(known.gesture, part.name, gesture);
        this.#place(matrix, { known, motion: move?.(part.name), part });

        if (!this.hidden.has(part.name) && (!part.glass || this.#paint.glass)) {
          this.#add(part, matrix, tint?.(part.name) ?? WHITE);
        }
      }
    }
  }

  end(): void {
    for (const [{ geometry }, { count, mesh, outline }] of this.#lots) {
      // Une finesse meilleure a pu arriver depuis la dernière image.
      mesh.geometry = geometry;
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }

      if (outline) {
        outline.geometry = geometry;
        outline.count = count;
        outline.visible = this.outlined && count > 0;
      }
    }
  }

  #compose({ heading = 0, height = 0, tall = 1, wide = 1, x, z }: Pose): void {
    this.#ground.compose(
      this.#position.set(x, height, z),
      this.#quaternion.setFromEuler(this.#euler.set(0, heading, 0)),
      this.#scale.set(wide, tall, wide),
    );
  }

  #rest({ position }: Part): void {
    this.#position.copy(position);
    this.#quaternion.identity();
    this.#scale.set(1, 1, 1);
  }

  #play(gesture: Gesture | undefined, part: string, time: number | undefined): void {
    const track = gesture?.tracks.get(part);

    if (!track || time === undefined) {
      return;
    }

    if (track.position) {
      this.#position.fromArray(track.position(time));
    }

    if (track.quaternion) {
      this.#quaternion.fromArray(track.quaternion(time)).normalize();
    }

    if (track.scale) {
      this.#scale.fromArray(track.scale(time));
    }
  }

  #place(
    matrix: Matrix4,
    { known, motion, part }: { known: Model; motion: Motion | undefined; part: Part },
  ): void {
    let { parent } = part;

    if (motion?.heading !== undefined) {
      this.#quaternion.setFromEuler(this.#euler.set(0, motion.heading, 0));
    }

    if (motion?.host) {
      const { name, x, z } = motion.host;

      this.#position.set(x, 0, z);
      parent = known.parts.findIndex((other) => {
        return other.name === name;
      });
    }

    matrix
      .compose(this.#position, this.#quaternion, this.#scale)
      .premultiply((parent === undefined ? undefined : this.#matrices[parent]) ?? this.#ground);
  }

  #add(part: Part, matrix: Matrix4, tint: Color): void {
    let lot = this.#lots.get(part) ?? this.#create(part, FIRST_CAPACITY);

    if (lot.count >= lot.mesh.instanceMatrix.count) {
      lot = this.#grow(part, lot);
    }

    lot.mesh.setMatrixAt(lot.count, matrix);
    lot.mesh.setColorAt(lot.count, tint);
    lot.count += 1;
  }

  #create(part: Part, capacity: number): Lot {
    const { glass, material, outline: edge } = this.#paint,
      surface = part.glass && glass ? glass : material,
      mesh = new InstancedMesh(part.geometry, surface, capacity);

    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, WHITE);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    mesh.castShadow = !surface.transparent;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.#scene.add(mesh);

    let outline: InstancedMesh | undefined = undefined;

    if (edge) {
      outline = new InstancedMesh(part.geometry, edge, 1);
      outline.instanceMatrix = mesh.instanceMatrix;
      outline.frustumCulled = false;
      this.#scene.add(outline);
    }

    const lot = { count: 0, mesh, outline };

    this.#lots.set(part, lot);

    return lot;
  }

  #grow(part: Part, old: Lot): Lot {
    const lot = this.#create(part, old.count * 2);

    lot.count = old.count;
    lot.mesh.instanceMatrix.array.set(old.mesh.instanceMatrix.array);

    if (lot.mesh.instanceColor && old.mesh.instanceColor) {
      lot.mesh.instanceColor.array.set(old.mesh.instanceColor.array);
    }

    for (const mesh of [old.mesh, old.outline]) {
      if (mesh) {
        this.#scene.remove(mesh);
        mesh.dispose();
      }
    }

    return lot;
  }
}
