// Le dessin de la faille. Il reçoit un instant et le peint : il ne connaît ni l'horloge ni le jeu.

import { CELLS, FINAL, SCENE } from "./shaders.ts";
import { Pass, fillTexture, makeTexture } from "./surface.ts";
import { drawGlyphs } from "./glyphs.ts";
import { drawPage } from "./page.ts";
import { Target } from "./target.ts";
import { type Paints, readPaints } from "./paints.ts";

// L'île se montre de nuit : ses caractères ont besoin de plus de lumière que ceux du tunnel.
const NIGHT_GAIN = 2.2,
  // Un écran étroit coupe les côtés : le tunnel s'y montre de plus loin.
  NARROWEST = 0.6,
  NARROW = 1.3,
  // Le lancer de rayons coûte cher : au-delà de ce nombre de pixels, il ne se voit plus mieux.
  SCENE_PIXELS = 640 * 360,
  // Au-dessous, les objets du tunnel ne se reconnaissent plus.
  FEWEST_PIXELS = SCENE_PIXELS / 16,
  SHARPEST = 1.5,
  CELL_WIDTH = 6,
  COLUMNS = { max: 200, min: 64 };

export interface Moment {
  // La part du verre fissurée : au-delà de 1, les éclats tombent.
  crack: number;
  flash: number;
  // La part de l'image en caractères.
  letters: number;
  // L'écart des couleurs sur les bords. Le jeu se montre sans cet écart.
  lens: number;
  time: number;
  // Le temps dans la boucle. Absent : l'image vient du jeu.
  tunnel?: { at: number; zoom: number } | undefined;
}

export class Painter {
  readonly #canvas: HTMLCanvasElement;
  readonly #cells: Target;
  #pixels = SCENE_PIXELS;
  readonly #gl: WebGL2RenderingContext;
  #grid: [number, number] = [1, 1];
  readonly #impact: [number, number];
  readonly #paints: Paints;
  readonly #passes: { cells: Pass; final: Pass; scene: Pass };
  readonly #scene: Target;
  #sceneSize: [number, number] = [1, 1];
  readonly #still: { atlas: WebGLTexture; page: WebGLTexture };

  constructor(canvas: HTMLCanvasElement, origin: HTMLElement) {
    const gl = canvas.getContext("webgl2", { antialias: false }),
      box = origin.getBoundingClientRect();

    if (!gl) {
      throw new Error("Ce navigateur ne donne pas de contexte WebGL 2.");
    }

    const smooth = { far: gl.LINEAR_MIPMAP_LINEAR, near: gl.LINEAR },
      glyphs = drawGlyphs();

    this.#canvas = canvas;
    this.#gl = gl;
    this.#impact = [
      (box.x + Math.min(box.width / 2, 90)) / globalThis.innerWidth,
      1 - (box.y + box.height / 2) / globalThis.innerHeight,
    ];
    this.#paints = readPaints(origin);
    this.#passes = {
      cells: new Pass(gl, CELLS),
      final: new Pass(gl, FINAL),
      scene: new Pass(gl, SCENE),
    };
    this.#scene = new Target(gl, makeTexture(gl, smooth));
    this.#cells = new Target(gl, makeTexture(gl, { far: gl.NEAREST, near: gl.NEAREST }));
    this.#still = {
      atlas: makeTexture(gl, smooth),
      page: makeTexture(gl, { far: gl.LINEAR, near: gl.LINEAR }),
    };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    fillTexture(gl, this.#still.atlas, glyphs.atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    fillTexture(gl, this.#still.page, drawPage(this.#ratio, this.#paints.ground));
    this.#passes.cells.use();
    gl.uniform4fv(this.#passes.cells.place("ga"), glyphs.low);
    gl.uniform4fv(this.#passes.cells.place("gb"), glyphs.high);
    this.fit();
  }

  get #ratio(): number {
    return Math.min(devicePixelRatio, SHARPEST);
  }

  fit(): void {
    const { innerHeight: height, innerWidth: width } = globalThis,
      scale = Math.min(1, Math.sqrt(this.#pixels / (width * height))),
      columns = Math.min(COLUMNS.max, Math.max(COLUMNS.min, Math.round(width / CELL_WIDTH)));

    this.#canvas.width = Math.round(width * this.#ratio);
    this.#canvas.height = Math.round(height * this.#ratio);
    this.#grid = [columns, Math.max(1, Math.round(((height / width) * columns) / 2))];
    this.#sceneSize = [Math.round(width * scale), Math.round(height * scale)];
  }

  // Moins de rayons, pour une carte graphique lente.
  ease(): void {
    this.#pixels = Math.max(FEWEST_PIXELS, this.#pixels / 4);
  }

  // Le jeu donne son image : la faille la passe en caractères, comme le tunnel.
  take(picture: HTMLCanvasElement): void {
    fillTexture(this.#gl, this.#scene.texture, picture);
    this.#scene.width = picture.width;
    this.#scene.height = picture.height;
  }

  paint(moment: Moment): void {
    if (moment.tunnel) {
      this.#paintScene(moment.tunnel, moment.letters);
    }

    this.#paintCells(moment);
    this.#paintFinal(moment);
  }

  dispose(): void {
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  #paintScene({ at, zoom }: { at: number; zoom: number }, letters: number): void {
    const { accent, body, dusk, other } = this.#paints,
      [columns, rows] = this.#grid,
      [wide, high] = this.#sceneSize,
      // Une image toute en caractères ne lit que huit points par cellule.
      width = letters === 1 ? Math.min(wide, columns * 2) : wide,
      height = letters === 1 ? Math.min(high, rows * 4) : high,
      reach = Math.min(1, Math.max(NARROWEST, (wide / high) * NARROW)),
      pass = this.#passes.scene;

    this.#scene.aim(width, height);
    pass.use();
    pass.set({
      cA: accent,
      cB: other,
      cBg: dusk,
      cF: body,
      res: [width, height],
      t: at,
      zoom: zoom * reach,
    });
    this.#gl.drawArrays(this.#gl.TRIANGLES, 0, 3);
  }

  #paintCells({ time, tunnel }: Moment): void {
    const gl = this.#gl,
      [columns, rows] = this.#grid,
      pass = this.#passes.cells;

    this.#cells.aim(columns, rows);
    pass.use();
    pass.read({ src: this.#scene.texture });
    gl.generateMipmap(gl.TEXTURE_2D);
    pass.set({
      contrast: 1.7,
      gain: tunnel ? 1.3 : NIGHT_GAIN,
      grid: this.#grid,
      lod: Math.max(0, Math.log2(this.#scene.width / columns / 2)),
      time,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #paintFinal({ crack, flash, lens, letters }: Moment): void {
    const gl = this.#gl,
      { height, width } = this.#canvas,
      pass = this.#passes.final;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    pass.use();
    pass.read({
      atlas: this.#still.atlas,
      cells: this.#cells.texture,
      scene: this.#scene.texture,
      term: this.#still.page,
    });
    pass.set({
      asc: letters,
      cA: this.#paints.accent,
      cBg: this.#paints.dusk,
      crack,
      flash,
      grid: this.#grid,
      impact: this.#impact,
      lens,
      res: [width, height],
      show: crack > 4.2 ? 1 : 0,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
