// Le portrait de chaque modèle, pour les boutons : la pièce de la boutique est celle de l'île.

import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  OrthographicCamera,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { Models, Part } from "./models.ts";

const SIDE = 160,
  COLUMNS = 8,
  GAMMA = 1 / 2.2;

interface Studio {
  body: Material;
  glass: Material;
  outline: Material;
  renderer: WebGLRenderer;
}

interface Tile {
  x: number;
  y: number;
}

interface Sheet {
  pixels: Uint8Array;
  width: number;
}

const pose = (
    model: string,
    parts: ReadonlyArray<Part>,
    { body, glass, outline }: Studio,
  ): Group => {
    const group = new Group(),
      meshes: Array<Mesh> = [];

    for (const { geometry, glass: isGlass, name, parent, position } of parts) {
      const mesh = new Mesh(geometry, isGlass ? glass : body);

      mesh.add(new Mesh(geometry, outline));
      mesh.position.copy(position);
      mesh.rotation.y = name === "fleche" ? -0.4 : 0;
      meshes.push(mesh);
      (parent === undefined ? group : (meshes[parent] ?? group)).add(mesh);
    }

    group.rotation.y = model === "vecteur" ? 1.9 : 0;

    return group;
  },
  // Pose un modèle dans son carreau, un carré de deux unités vu par la caméra.
  pin = (group: Group, camera: OrthographicCamera, tile: Tile): void => {
    const box = new Box3().setFromObject(group),
      { x, y, z } = box.getSize(new Vector3()),
      reach = Math.max((x + z) * 0.72, y * 0.82 + (x + z) * 0.41) * 0.53;

    group.scale.setScalar(1 / reach);
    group.position
      .copy(box.getCenter(new Vector3()))
      .multiplyScalar(-1 / reach)
      .addScaledVector(new Vector3(1, 0, 0).applyQuaternion(camera.quaternion), tile.x)
      .addScaledVector(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion), tile.y);
  },
  // La planche se lit de bas en haut, en lumière linéaire.
  cutOut = (sheet: Sheet, rank: number): ImageData => {
    const image = new ImageData(SIDE, SIDE),
      left = (rank % COLUMNS) * SIDE,
      bottom = Math.floor(rank / COLUMNS) * SIDE;

    for (let index = 0; index < image.data.length; index += 1) {
      const row = bottom + SIDE - 1 - Math.floor(index / (SIDE * 4)),
        source = sheet.pixels[(row * sheet.width + left) * 4 + (index % (SIDE * 4))] ?? 0;

      image.data[index] =
        index % 4 === 3 ? source : 255 * Math.min(1, (source / 255) * 1.08) ** GAMMA;
    }

    return image;
  };

// Une seule image pour tous les portraits : chaque image et chaque lecture coûtent une attente.
const photograph = async (all: Models["all"], studio: Studio): Promise<Sheet> => {
  const { renderer } = studio,
    rows = Math.ceil(all.size / COLUMNS),
    [width, height] = [COLUMNS * SIDE, rows * SIDE],
    target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace, samples: 4 }),
    scene = new Scene(),
    camera = new OrthographicCamera(-COLUMNS, COLUMNS, rows, -rows, 0.1, 80),
    key = new DirectionalLight("#fff4e2", 3.4),
    pixels = new Uint8Array(width * height * 4);

  camera.position.set(20, 17, 20);
  camera.lookAt(0, 0, 0);
  key.position.set(-3, 8, 6);
  scene.add(key, new HemisphereLight("#ffffff", "#9db8ff", 1.9));

  for (const [rank, [model, { parts }]] of [...all].entries()) {
    const group = pose(model, parts, studio);

    pin(group, camera, {
      x: (rank % COLUMNS) * 2 + 1 - COLUMNS,
      y: Math.floor(rank / COLUMNS) * 2 + 1 - rows,
    });
    scene.add(group);
  }

  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
  renderer.setRenderTarget(null);
  target.dispose();

  return { pixels, width };
};

export const takePortraits = async (
  { all }: Models,
  studio: Studio,
): Promise<ReadonlyMap<string, string>> => {
  const sheet = await photograph(all, studio),
    canvas = document.createElement("canvas"),
    urls = new Map<string, string>();

  canvas.width = SIDE;
  canvas.height = SIDE;

  for (const [rank, model] of [...all.keys()].entries()) {
    canvas.getContext("2d")?.putImageData(cutOut(sheet, rank), 0, 0);
    urls.set(model, canvas.toDataURL());
  }

  return urls;
};
