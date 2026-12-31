// Le fichier 3D, relu en parties simples : une géométrie par nœud, avec sa peinture par sommet.
// Le contrat du fichier : des nœuds « <modèle>-<partie> », et une animation par modèle, du même nom.

import {
  type AnimationClip,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type KeyframeTrack,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const GLASS = "verre",
  // Le poids allumé prend la teinte de l'objet mangé : sa propre peinture est blanche.
  LIT_CUBE = "coeur-poids",
  WHITE = { color: new Color("#ffffff"), glow: 0.9, name: "white" };

export interface Paint {
  color: Color;
  // La force de la lumière propre. Elle monte avec la rareté de l'objet.
  glow: number;
  name: string;
}

export interface Part {
  geometry: BufferGeometry;
  glass: boolean;
  name: string;
  // Le rang de la partie qui porte celle-ci, ou rien pour une partie posée au sol.
  parent: number | undefined;
  position: Vector3;
}

type Channel = (time: number) => ArrayLike<number>;

// La pose d'une partie au fil du geste. Une voie absente garde la valeur de repos.
export interface Track {
  position?: Channel;
  quaternion?: Channel;
  scale?: Channel;
}

export interface Gesture {
  seconds: number;
  tracks: ReadonlyMap<string, Track>;
}

export interface Model {
  gesture: Gesture | undefined;
  parts: ReadonlyArray<Part>;
}

export interface Models {
  all: ReadonlyMap<string, Model>;
  paints: ReadonlyArray<Paint>;
}

// Le chargeur renomme les nœuds en double. « userData.name » garde le nom du fichier, et seul un
// nœud du fichier le porte : les morceaux d'un nœud à plusieurs matières n'en ont pas.
const nodeName = (node: Object3D): string | undefined => {
    const name: unknown = node.userData.name;

    return typeof name === "string" ? name : undefined;
  },
  isMesh = (node: Object3D): node is Mesh<BufferGeometry, Material> => {
    return node instanceof Mesh && node.geometry instanceof BufferGeometry;
  },
  meshesOf = (node: Object3D): Array<Mesh<BufferGeometry, Material>> => {
    return isMesh(node)
      ? [node]
      : node.children.filter(isMesh).filter((child) => {
          return nodeName(child) === undefined;
        });
  },
  paintOf = (material: Material): Paint => {
    const glow: unknown = material.userData.lueur;

    return {
      color: material instanceof MeshStandardMaterial ? material.color : WHITE.color,
      glow: typeof glow === "number" ? glow : 0,
      name: material.name,
    };
  };

interface Melted {
  indices: Array<number>;
  normals: Array<number>;
  paints: Array<number>;
  positions: Array<number>;
  shades: Array<number>;
}

class Reader {
  readonly paints: Array<Paint>;

  constructor(known: ReadonlyArray<Paint>) {
    this.paints = [...known];
  }

  partsOf(root: Object3D): Array<Part> {
    const parts: Array<Part> = [],
      start = (nodeName(root) ?? "").length + 1,
      visit = (node: Object3D, parent: number | undefined): void => {
        const geometry = this.#geometryOf(node);
        let here = parent;

        if (geometry) {
          here = parts.length;
          parts.push({
            geometry,
            glass: meshesOf(node).some(({ material }) => {
              return material.name === GLASS;
            }),
            name: (nodeName(node) ?? "").slice(start),
            parent,
            position: node === root ? new Vector3() : node.position.clone(),
          });
        }

        for (const child of node.children) {
          if (nodeName(child) !== undefined) {
            visit(child, here);
          }
        }
      };

    visit(root, undefined);

    return parts;
  }

  #geometryOf(node: Object3D): BufferGeometry | undefined {
    const into: Melted = { indices: [], normals: [], paints: [], positions: [], shades: [] };

    for (const { geometry, material } of meshesOf(node)) {
      this.#melt(into, geometry, nodeName(node) === LIT_CUBE ? WHITE : paintOf(material));
    }

    if (into.indices.length === 0) {
      return undefined;
    }

    const geometry = new BufferGeometry();

    geometry.setAttribute("position", new Float32BufferAttribute(into.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(into.normals, 3));
    geometry.setAttribute("aPaint", new Float32BufferAttribute(into.paints, 1));
    geometry.setAttribute("aShade", new Float32BufferAttribute(into.shades, 1));
    geometry.setIndex(into.indices);

    return geometry;
  }

  #melt(into: Melted, geometry: BufferGeometry, paint: Paint): void {
    const { color, normal, position } = geometry.attributes,
      first = into.positions.length / 3,
      rank = this.#rankOf(paint);

    if (!normal || !position) {
      return;
    }

    for (let index = 0; index < position.count; index += 1) {
      into.positions.push(position.getX(index), position.getY(index), position.getZ(index));
      into.normals.push(normal.getX(index), normal.getY(index), normal.getZ(index));
      into.paints.push(rank);
      into.shades.push(color ? color.getX(index) : 1);
    }

    for (const index of geometry.index?.array ?? []) {
      into.indices.push(index + first);
    }
  }

  #rankOf(paint: Paint): number {
    const known = this.paints.findIndex(({ name }) => {
      return name === paint.name;
    });

    return known === -1 ? this.paints.push(paint) - 1 : known;
  }
}

const channelOf = (track: KeyframeTrack): Channel => {
    const interpolant = track.createInterpolant();

    return (time) => {
      const values: unknown = interpolant.evaluate(time);

      return values instanceof Float32Array ? values : track.values;
    };
  },
  gestureOf = (root: Object3D, clip: AnimationClip): Gesture => {
    const tracks = new Map<string, Track>(),
      start = clip.name.length + 1;

    for (const track of clip.tracks) {
      const [target = "", channel = ""] = track.name.split("."),
        node = root.getObjectByName(target),
        part = (node && nodeName(node))?.slice(start);

      if (part !== undefined) {
        tracks.set(part, { ...tracks.get(part), [channel]: channelOf(track) });
      }
    }

    return { seconds: clip.duration, tracks };
  };

// Une seconde finesse reprend les peintures de la première : leur rang est écrit dans chaque sommet.
export const loadModels = async (
  url: string,
  known: ReadonlyArray<Paint> = [WHITE],
): Promise<Models> => {
  const { animations, scene } = await new GLTFLoader().loadAsync(url),
    reader = new Reader(known),
    all = new Map(
      scene.children.map((root) => {
        const name = nodeName(root) ?? "",
          clip = animations.find((animation) => {
            return animation.name === name;
          });

        return [
          name,
          { gesture: clip && gestureOf(root, clip), parts: reader.partsOf(root) },
        ] as const;
      }),
    );

  return { all, paints: reader.paints };
};

// Les finesses ont les mêmes parties dans le même ordre : seules les géométries changent.
export const refineModels = ({ all }: Models, finer: Models): void => {
  for (const [name, { parts }] of all) {
    const fine = finer.all.get(name)?.parts ?? [];

    for (const [index, part] of parts.entries()) {
      const next = fine[index];

      if (next) {
        part.geometry.dispose();
        part.geometry = next.geometry;
      }
    }
  }
};
