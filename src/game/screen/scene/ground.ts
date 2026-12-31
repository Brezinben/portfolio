// Le sol : la mer, l'île et ses rives, le décor, les lampadaires, et la lumière qui les suit.

import {
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  type Scene,
  Shape,
  Vector2,
  Vector4,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from "three";
import type { Batches } from "./batches.ts";
import type { Models } from "./models.ts";
import { type Performer, Rhythm } from "./rhythm.ts";
import type { View } from "./view.ts";
import { landOf } from "./palette.ts";

// Le bord de l'île : du plan de la case (x0, y0) à la case (x1, y1), et la plage autour.
export interface Land {
  beach: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

interface Prop {
  heading: number;
  model: string;
  size: number;
  x: number;
  z: number;
}

const SEA_LEVEL = -1.5,
  SHORES = 2,
  LAMPS = 4,
  // Le décor bouge moins que les machines : deux gestes à la fois au plus.
  DECOR_RHYTHM = { most: 2, rest: [8, 20] } as const,
  WHITE = new Color("#ffffff"),
  SUN_DAY = new Color("#ffe9c4"),
  SUN_NIGHT = new Color("#86a4ff"),
  SKY_NIGHT = new Color("#8f9cff"),
  // Un hasard toujours le même : le décor ne bouge pas d'une visite à l'autre.
  chance = (seed: number): number => {
    const wave = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;

    return wave - Math.floor(wave);
  },
  springUp = (time: number): number => {
    return time <= 0 ? 0 : 1 - Math.exp(-7 * time) * Math.cos(9 * time);
  };

interface Pebble {
  bumps: number;
  depth: number;
  height: number;
  top: number;
  width: number;
}

// Un galet : un rectangle aux coins très ronds, un peu bosselé.
const pebble = ({ bumps, depth, height, top, width }: Pebble): BufferGeometry => {
    const bevel = Math.min(0.35, depth / 3),
      points = Array.from({ length: 96 }, (_, index) => {
        const angle = (index / 96) * Math.PI * 2,
          bump = 1 + bumps * (Math.sin(angle * 3 + 1) + Math.sin(angle * 5 + 2)) * 0.5,
          round = (value: number, size: number): number => {
            return Math.sign(value) * Math.abs(value) ** 0.32 * (size / 2) * bump;
          };

        return new Vector2(round(Math.cos(angle), width), round(Math.sin(angle), height));
      }),
      shape = new ExtrudeGeometry(new Shape(points), {
        bevelEnabled: true,
        bevelSegments: 6,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 4,
        depth,
      });

    shape.rotateX(-Math.PI / 2);
    shape.translate(0, top - depth - bevel, 0);

    return shape;
  },
  plantOf = (dice: number, tallest: "arbre" | "fleur"): string => {
    if (dice < 0.3) {
      return tallest;
    }

    if (dice < 0.52) {
      return "buisson";
    }

    return dice < 0.66 ? "rocher" : "fleur";
  },
  plantAt = (land: Land, index: number): Prop => {
    const side = index % 4,
      wide = land.x1 - land.x0,
      deep = land.y1 - land.y0,
      dice = chance(index + 1),
      along = MathUtils.lerp(-0.4, (side < 2 ? wide : deep) + 0.4, chance(index * 3 + 2)),
      out = 0.7 + dice * (land.beach - 1.6),
      spots = [
        { x: along, z: -out },
        { x: along, z: deep + out },
        { x: -out, z: along },
        { x: wide + out, z: along },
      ],
      spot = spots[side] ?? { x: 0, z: 0 };

    return {
      heading: chance(index + 40) * Math.PI * 2,
      // Rien ne doit cacher une case : du côté de la caméra, aucun arbre ne pousse.
      model: plantOf(chance(index * 7 + 5), side % 2 === 1 ? "fleur" : "arbre"),
      size: 0.85 + dice * 0.4,
      x: land.x0 + spot.x,
      z: land.y0 + spot.z,
    };
  },
  lampsOf = ({ x0, x1, y0, y1 }: Land): Array<Prop> => {
    return [
      { x: x0 - 1.1, z: y0 - 1.1 },
      { x: x1 + 1.2, z: y0 - 1 },
      { x: x0 - 1, z: y1 + 1.2 },
      { x: x1 + 1, z: y1 + 1 },
    ].map(({ x, z }) => {
      return { heading: 0.8, model: "lampadaire", size: 1.15, x, z };
    });
  },
  far = (props: ReadonlyArray<Prop>, spot: Prop, distance: number): boolean => {
    return props.every((prop) => {
      return Math.hypot(prop.x - spot.x, prop.z - spot.z) >= distance;
    });
  },
  decorOf = (land: Land): Array<Prop> => {
    const lamps = lampsOf(land),
      bike: Prop = {
        heading: 2.2,
        model: "velo",
        size: 1.5,
        x: land.x0 - 1.4,
        z: (land.y0 + land.y1) / 2,
      },
      plants: Array<Prop> = [];

    for (let index = 0; index < Math.round((land.x1 - land.x0) * 2.6); index += 1) {
      const plant = plantAt(land, index);

      if (far(plants, plant, 1.15) && far([...lamps, bike], plant, 1.5)) {
        plants.push(plant);
      }
    }

    return [...plants, ...lamps, bike];
  };

const GROUND_VERTEX = `
varying vec3 vWorld;`,
  // Un damier très pâle, et des cases arrondies quand le joueur pose.
  GROUND_FRAGMENT = `
if (vWorld.y > -.05) {
  vec2 p = vWorld.xz;
  bool inside = p.x > area.x && p.y > area.y && p.x < area.z && p.y < area.w;
  if (inside) {
    vec2 cell = floor(p), q = abs(fract(p) - .5);
    diffuseColor.rgb *= 1. + (mod(cell.x + cell.y, 2.) - .5) * .05;
    diffuseColor.rgb *= 1. - grid * .16 * smoothstep(.13, .17, length(max(q - .3, 0.)));
  } else {
    diffuseColor.rgb *= .93;
  }
}`;

export class Ground {
  readonly #area = { value: new Vector4() };
  #born = 0;
  readonly #colors: Array<{ day: Color; material: MeshStandardMaterial }>;
  #decor: Array<Prop> = [];
  readonly #glows = Array.from({ length: LAMPS + 1 }, () => {
    return new PointLight("#ffc266", 0, 11, 1.6);
  });
  readonly #grid = { value: 0 };
  readonly #island: Mesh<BufferGeometry, MeshStandardMaterial>;
  #land: Land = { beach: 0, x0: 0, x1: 1, y0: 0, y1: 1 };
  readonly #models: Models;
  readonly #rhythm = new Rhythm(DECOR_RHYTHM);
  readonly #scene: Scene;
  readonly #sea: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly #shores: Array<Mesh<BufferGeometry, MeshStandardMaterial>>;
  readonly #sky = new HemisphereLight("#ffffff", "#8888ff", 1.2);
  readonly #sun = new DirectionalLight("#ffffff", 3);

  constructor(scene: Scene, models: Models) {
    this.#models = models;
    this.#scene = scene;
    this.#sea = new Mesh(new PlaneGeometry(400, 400), new MeshStandardMaterial({ roughness: 0.7 }));
    this.#sea.rotation.x = -Math.PI / 2;
    this.#sea.position.y = SEA_LEVEL;
    this.#island = new Mesh(new BufferGeometry(), this.#groundMaterial());
    this.#shores = Array.from({ length: SHORES }, () => {
      return new Mesh(new BufferGeometry(), new MeshStandardMaterial({ roughness: 0.9 }));
    });
    this.#colors = [this.#sea, this.#island, ...this.#shores].map(({ material }) => {
      return { day: new Color(), material };
    });
    this.#island.castShadow = true;

    for (const mesh of [this.#sea, this.#island, ...this.#shores]) {
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    this.#castShadows();
    scene.add(this.#sky, this.#sun, this.#sun.target, ...this.#glows);
  }

  paint(theme: string): void {
    const [sea, island] = landOf(theme).map((color) => {
      return new Color(color);
    });

    if (!sea || !island) {
      return;
    }

    for (const [index, { day }] of this.#colors.entries()) {
      // La mer, l'île, puis chaque rive, de plus en plus près de la mer.
      day.copy(index === 0 ? sea : island);

      if (index > 1) {
        day.lerp(sea, 0.5 + (index - 2) * 0.28);
      }
    }

    this.#sky.groundColor.copy(island);
  }

  showGrid(strength: number): void {
    this.#grid.value = strength;
  }

  reshape(land: Land, now: number): void {
    const { beach, x0, x1, y0, y1 } = land,
      width = x1 - x0,
      height = y1 - y0,
      bumps = beach > 1 ? 0.03 : 0.004;

    this.#land = land;
    this.#born = now;
    this.#replace(this.#island, {
      bumps,
      depth: 1.1,
      height: height + beach * 2,
      top: 0,
      width: width + beach * 2,
    });

    for (const [index, shore] of this.#shores.entries()) {
      const out = (beach + 1.2 + index * 1.7) * 2;

      this.#replace(shore, {
        bumps: 0.03,
        depth: 0.12,
        height: height + out,
        top: -1.24 - index * 0.12,
        width: width + out,
      });
    }

    this.#area.value.set(x0, y0, x1, y1);
    this.#decor = beach > 2 ? decorOf(land) : [];
    this.#placeGlows();
  }

  draw(batches: Batches, now: number, motion: number): void {
    const grown = motion > 0 ? springUp((now - this.#born) * 0.9 + 0.1) : 1;

    this.#island.scale.set(
      MathUtils.lerp(0.86, 1, grown),
      MathUtils.lerp(1.5, 1, grown),
      MathUtils.lerp(0.86, 1, grown),
    );

    const gestures = this.#rhythm.at(motion > 0 ? this.#performers() : [], now);

    for (const [id, { heading, model, size, x, z }] of this.#decor.entries()) {
      batches.draw({
        gesture: gestures.get(id),
        model,
        pose: { heading, tall: size, wide: size, x, z },
      });
    }
  }

  #performers(): Array<Performer> {
    return this.#decor.flatMap(({ model, x, z }, id) => {
      const seconds = this.#models.all.get(model)?.gesture?.seconds;

      return seconds === undefined ? [] : [{ id, idle: false, seconds, size: 1, x, y: z }];
    });
  }

  // « night » va de 0 à 1.
  light(renderer: WebGLRenderer, night: number): void {
    for (const { day, material } of this.#colors) {
      material.color.copy(day).multiplyScalar(MathUtils.lerp(1, 0.5, night));
    }

    this.#scene.background = this.#sea.material.color;
    this.#sun.color.copy(SUN_DAY).lerp(SUN_NIGHT, night);
    this.#sun.intensity = MathUtils.lerp(2.9, 1.5, night);
    this.#sky.color.copy(WHITE).lerp(SKY_NIGHT, night);
    this.#sky.intensity = MathUtils.lerp(1.15, 1.25, night);
    renderer.toneMappingExposure = MathUtils.lerp(0.98, 1.05, night);

    for (const [index, glow] of this.#glows.entries()) {
      glow.intensity = this.#decor.length > 0 ? night * (index < LAMPS ? 9 : 5) : 0;
    }
  }

  // L'ombre ne couvre que ce que la vue montre.
  followView({ center, wide }: View): void {
    const reach = Math.min(26, wide * 0.72),
      { camera } = this.#sun.shadow;

    this.#sun.position.set(center.x - 14, 34, center.y + 16);
    this.#sun.target.position.set(center.x, 0, center.y);

    if (camera.right !== reach) {
      camera.left = -reach;
      camera.bottom = -reach;
      camera.right = reach;
      camera.top = reach;
      camera.updateProjectionMatrix();
    }
  }

  #castShadows(): void {
    const { shadow } = this.#sun;

    this.#sun.castShadow = true;
    shadow.mapSize.set(2048, 2048);
    shadow.bias = -0.0004;
    shadow.normalBias = 0.03;
    shadow.radius = 3;
    shadow.camera.near = 1;
    shadow.camera.far = 90;
  }

  #replace(mesh: Mesh<BufferGeometry, MeshStandardMaterial>, shape: Pebble): void {
    const { x0, x1, y0, y1 } = this.#land;

    mesh.geometry.dispose();
    mesh.geometry = pebble(shape);
    mesh.position.set((x0 + x1) / 2, 0, (y0 + y1) / 2);
  }

  #placeGlows(): void {
    const { x0, x1, y0, y1 } = this.#land,
      lamps = lampsOf(this.#land);

    for (const [index, glow] of this.#glows.entries()) {
      const lamp = lamps[index];

      if (lamp) {
        glow.position.set(lamp.x + 0.3, 2.2, lamp.z + 0.3);
      } else {
        glow.position.set((x0 + x1) / 2 + 2, 3.4, (y0 + y1) / 2 + 2);
      }
    }
  }

  #groundMaterial(): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ roughness: 0.85 });

    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, { area: this.#area, grid: this.#grid });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${GROUND_VERTEX}`)
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nuniform vec4 area;\nuniform float grid;${GROUND_VERTEX}`,
        )
        .replace("#include <color_fragment>", `#include <color_fragment>\n${GROUND_FRAGMENT}`);
    };

    return material;
  }
}
