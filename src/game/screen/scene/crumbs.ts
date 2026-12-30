// Les miettes : de petites billes qui sautent quand le joueur pose, retire ou nourrit.

import {
  Color,
  type ColorRepresentation,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type Scene,
} from "three";

const MOST = 400,
  GRAVITY = 9.5,
  FLOOR = 0.06;

interface Crumb {
  age: number;
  color: Color;
  life: number;
  size: number;
  vx: number;
  vy: number;
  vz: number;
  x: number;
  y: number;
  z: number;
}

export interface Burst {
  color: ColorRepresentation;
  count: number;
  force?: number;
  x: number;
  y: number;
  z: number;
}

export class Crumbs {
  // La part de mouvement que le joueur accepte, de 0 à 1.
  motion = 1;
  #crumbs: Array<Crumb> = [];
  readonly #matrix = new Matrix4();
  readonly #mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 2),
    new MeshStandardMaterial({ roughness: 0.7 }),
    MOST,
  );

  constructor(scene: Scene) {
    this.#mesh.castShadow = true;
    this.#mesh.frustumCulled = false;
    this.#mesh.count = 0;
    this.#mesh.setColorAt(0, new Color());
    scene.add(this.#mesh);
  }

  burst({ color, count, force = 1, x, y, z }: Burst): void {
    const shade = new Color(color),
      room = MOST - this.#crumbs.length;

    for (let index = 0; index < Math.min(room, count * this.motion); index += 1) {
      const angle = Math.random() * Math.PI * 2,
        speed = (0.6 + Math.random() * 1.6) * force;

      this.#crumbs.push({
        age: 0,
        color: shade,
        life: 0.5 + Math.random() * 0.5,
        size: 0.05 + Math.random() * 0.08,
        vx: Math.cos(angle) * speed,
        vy: (1.8 + Math.random() * 2.6) * force,
        vz: Math.sin(angle) * speed,
        x,
        y,
        z,
      });
    }
  }

  draw(seconds: number): void {
    this.#crumbs = this.#crumbs.filter((crumb) => {
      crumb.age += seconds;

      return crumb.age < crumb.life;
    });

    for (const [index, crumb] of this.#crumbs.entries()) {
      this.#fall(crumb, seconds);

      const size = crumb.size * (1 - (crumb.age / crumb.life) ** 3);

      this.#matrix.makeScale(size, size, size).setPosition(crumb.x, crumb.y, crumb.z);
      this.#mesh.setMatrixAt(index, this.#matrix);
      this.#mesh.setColorAt(index, crumb.color);
    }

    this.#mesh.count = this.#crumbs.length;
    this.#mesh.instanceMatrix.needsUpdate = true;

    if (this.#mesh.instanceColor) {
      this.#mesh.instanceColor.needsUpdate = true;
    }
  }

  #fall(crumb: Crumb, seconds: number): void {
    crumb.vy -= GRAVITY * seconds;
    crumb.x += crumb.vx * seconds;
    crumb.y += crumb.vy * seconds;
    crumb.z += crumb.vz * seconds;

    if (crumb.y < FLOOR) {
      crumb.y = FLOOR;
      crumb.vx *= 0.6;
      crumb.vy *= -0.35;
      crumb.vz *= 0.6;
    }
  }
}
