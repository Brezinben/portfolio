// Les matières. Une seule matière peint toutes les machines : la couleur vient d'une palette, lue
// par sommet, et la lumière propre aussi.

import {
  BackSide,
  Color,
  type Material,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from "three";
import type { Paint } from "./models.ts";

const OUTLINE_COLOR = "#0a1040",
  OUTLINE_WIDTH = 0.026;

export interface Look {
  // De 0, le jour, à 1, la nuit.
  night: { value: number };
  // Une couleur et sa lumière propre par peinture.
  paints: { value: Array<Vector4> };
}

export const createLook = (paints: ReadonlyArray<Paint>): Look => {
  return {
    night: { value: 0 },
    paints: {
      value: paints.map(({ color: { b, g, r }, glow }) => {
        return new Vector4(r, g, b, glow);
      }),
    },
  };
};

// Le Monde est l'objet le plus rare : sa lueur va et vient entre son vert et ce turquoise.
const TURQUOISE = new Color("#12b8e6"),
  SWAY_SECONDS = 9;

export const swayPaint = (look: Look, { color, index }: SwayingPaint, now: number): void => {
  const part = (1 - Math.cos((now * 2 * Math.PI) / SWAY_SECONDS)) / 2,
    { b, g, r } = color.clone().lerp(TURQUOISE, part);

  look.paints.value[index]?.setX(r).setY(g).setZ(b);
};

export interface SwayingPaint {
  color: Color;
  index: number;
}

export const findPaint = (
  paints: ReadonlyArray<Paint>,
  wanted: string,
): SwayingPaint | undefined => {
  const index = paints.findIndex(({ name }) => {
      return name === wanted;
    }),
    paint = paints[index];

  return paint && { color: paint.color, index };
};

const VERTEX_HEAD = `
attribute float aPaint;
attribute float aShade;
varying vec3 vPaint;
varying float vGlow;`,
  // Un creux s'assombrit vers le bleu, jamais vers le gris.
  VERTEX_BODY = `
vec4 paint = paints[int(aPaint + .5)];
vPaint = paint.rgb * mix(vec3(.50, .52, .80), vec3(1.), smoothstep(.0, .92, aShade));
vGlow = paint.a;`,
  FRAGMENT_HEAD = `
uniform float night;
varying vec3 vPaint;
varying float vGlow;`,
  FRAGMENT_LIGHT = `
{
  float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
  vec3 rimColor = mix(vec3(1., .95, .85), vec3(.45, .6, 1.), night);
  totalEmissiveRadiance += diffuseColor.rgb * rimColor * rim * mix(.16, .3, night);
  totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(.3, 1.15, night);
}`;

const after = (source: string, anchor: string, added: string): string => {
    return source.replace(anchor, `${anchor}\n${added}`);
  },
  painted = <Painted extends Material>(material: Painted, look: Look): Painted => {
    const head = `uniform vec4 paints[${look.paints.value.length}];${VERTEX_HEAD}`;

    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, look);
      shader.vertexShader = after(
        after(shader.vertexShader, "#include <common>", head),
        "#include <begin_vertex>",
        VERTEX_BODY,
      );
      shader.fragmentShader = after(
        after(
          after(shader.fragmentShader, "#include <common>", FRAGMENT_HEAD),
          "#include <color_fragment>",
          "diffuseColor.rgb *= vPaint;",
        ),
        "#include <emissivemap_fragment>",
        FRAGMENT_LIGHT,
      );
    };

    return material;
  };

export const bodyMaterial = (look: Look): Material => {
  return painted(
    new MeshPhysicalMaterial({ clearcoat: 0.8, clearcoatRoughness: 0.25, roughness: 0.3 }),
    look,
  );
};

export const ghostMaterial = (look: Look, color: Color): Material => {
  return painted(
    new MeshStandardMaterial({
      emissive: color,
      emissiveIntensity: 0.6,
      opacity: 0.7,
      roughness: 0.8,
      transparent: true,
    }),
    look,
  );
};

// Le contour, vu par l'intérieur, donne au verre son fond sombre. Le verre n'ajoute qu'un reflet et une
// teinte.
export const glassMaterial = (paints: ReadonlyArray<Paint>): Material => {
  const tint = paints.find(({ name }) => {
    return name === "verre";
  });

  return new MeshPhysicalMaterial({
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    color: tint?.color ?? new Color("#ffffff"),
    depthWrite: false,
    opacity: 0.2,
    roughness: 0.08,
    transparent: true,
  });
};

// Le contour est la même pièce, gonflée et vue par l'intérieur : il sépare deux machines qui se
// touchent.
export const outlineMaterial = (): Material => {
  const material = new MeshBasicMaterial({
    color: OUTLINE_COLOR,
    side: BackSide,
    toneMapped: false,
  });

  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = after(
      shader.vertexShader,
      "#include <begin_vertex>",
      `transformed += normal * ${OUTLINE_WIDTH};`,
    );
  };

  return material;
};
