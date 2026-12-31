// Les caractères du tunnel, et la forme de chacun en huit densités : deux colonnes, quatre rangées.

const SHAPES = " .'`,:;-_~=+*^\"!|/\\()<>[]{}?irclvtzxsaeno7JLTYUVXCZOQ0#%&@$MWB8N",
  TOKENS = "0123456789abcdef+=<>{}[]",
  ALL = `${SHAPES}${TOKENS}`,
  WIDTH = 24,
  HEIGHT = 48,
  // Une densité se mesure sur un carré de ce côté.
  PATCH = 12,
  // La largeur d'un caractère à chasse fixe, rapportée à la taille de la police.
  ADVANCE = 0.602,
  DENSITIES = 8;

export const GLYPH_COUNT = ALL.length,
  SHAPE_COUNT = SHAPES.length,
  TOKEN_COUNT = TOKENS.length,
  MONO =
    'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

export interface Glyphs {
  atlas: HTMLCanvasElement;
  // Les quatre densités du haut, puis celles du bas, par caractère.
  high: Float32Array;
  low: Float32Array;
}

const density = (pixels: ImageData, glyph: number, part: number): number => {
    const left = glyph * WIDTH + (part % 2) * PATCH,
      top = (3 - Math.floor(part / 2)) * PATCH;
    let sum = 0;

    for (let index = 0; index < PATCH * PATCH; index += 1) {
      const x = left + (index % PATCH),
        y = top + Math.floor(index / PATCH);

      sum += pixels.data[(y * pixels.width + x) * 4] ?? 0;
    }

    return sum;
  },
  // Chaque densité se compare à la plus forte de sa place : un caractère léger garde ainsi sa forme.
  level = (raw: ReadonlyArray<number>): Array<number> => {
    const tops = Array.from({ length: DENSITIES }, (_, part) => {
      return Math.max(
        1,
        ...raw.filter((__, index) => {
          return index % DENSITIES === part;
        }),
      );
    });

    return raw.map((value, index) => {
      return value / (tops[index % DENSITIES] ?? 1);
    });
  },
  half = (levels: ReadonlyArray<number>, from: number): Float32Array => {
    return Float32Array.from(
      levels.filter((_, index) => {
        return Math.floor((index % DENSITIES) / 4) === from;
      }),
    );
  };

export const drawGlyphs = (): Glyphs => {
  const atlas = document.createElement("canvas"),
    pen = atlas.getContext("2d", { willReadFrequently: true });

  atlas.width = WIDTH * GLYPH_COUNT;
  atlas.height = HEIGHT;

  if (!pen) {
    throw new Error("Ce navigateur ne donne pas de canvas 2D.");
  }

  pen.fillRect(0, 0, atlas.width, HEIGHT);
  pen.fillStyle = "#fff";
  pen.font = `600 ${WIDTH / ADVANCE}px ${MONO}`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";

  for (const [index, glyph] of [...ALL].entries()) {
    pen.fillText(glyph, (index + 0.5) * WIDTH, HEIGHT * 0.53);
  }

  const pixels = pen.getImageData(0, 0, atlas.width, HEIGHT),
    levels = level(
      Array.from({ length: SHAPE_COUNT * DENSITIES }, (_, index) => {
        return density(pixels, Math.floor(index / DENSITIES), index % DENSITIES);
      }),
    );

  return { atlas, high: half(levels, 1), low: half(levels, 0) };
};
