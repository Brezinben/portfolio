// La scène 3D assemblée. Elle lit la partie, la dessine, et ne la modifie jamais.

import {
  HalfFloatType,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PMREMGenerator,
  Scene,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { type Burst, Crumbs } from "./crumbs.ts";
import type { Item, Piece } from "../../pieces.ts";
import { type Fineness, finenessOf } from "./fineness.ts";
import { Ground, type Land } from "./ground.ts";
import {
  type Look,
  type SwayingPaint,
  bodyMaterial,
  createLook,
  findPaint,
  glassMaterial,
  outlineMaterial,
  swayPaint,
} from "./materials.ts";
import { ITEM_PAINTS } from "./palette.ts";
import { type Models, loadModels, refineModels } from "./models.ts";
import { Actors } from "./actors.ts";
import { Batches } from "./batches.ts";
import type { Board } from "../../engine.ts";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Overlay, type OverlayFrame } from "./overlay.ts";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { View } from "./view.ts";
import { takePortraits } from "./portraits.ts";

const ARROWS = "fleches",
  // Au-delà, l'œil ne voit plus la différence, et la carte la paie.
  SHARPEST = 1.75,
  HALO = { radius: 0.35, strength: 0.5, threshold: 0.92 };

export interface Frame extends OverlayFrame {
  arrows: boolean;
  board: Board;
  grid: boolean;
  // Le temps écoulé depuis le dernier pas du moteur.
  lead: number;
  // Le temps écoulé depuis la dernière image.
  seconds: number;
}

export interface StageStyle {
  // De 0, aucun mouvement, à 1, tous.
  motion: number;
  night: boolean;
  theme: string;
}

export class Stage {
  fineness: Fineness = finenessOf(0);
  portraits: ReadonlyMap<string, string> = new Map();
  readonly view: View;
  readonly #actors: Actors;
  readonly #batches: Batches;
  readonly #canvas: HTMLCanvasElement;
  readonly #composer: EffectComposer;
  readonly #crumbs: Crumbs;
  readonly #ground: Ground;
  readonly #halo: UnrealBloomPass;
  readonly #look: Look;
  readonly #models: Models;
  #frames = 0;
  #now = 0;
  readonly #overlay: Overlay;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  #size = "";
  readonly #world: SwayingPaint | undefined;
  #style: StageStyle = { motion: 1, night: true, theme: "dark" };

  private constructor(canvas: HTMLCanvasElement, renderer: WebGLRenderer, models: Models) {
    this.#canvas = canvas;
    this.#renderer = renderer;
    this.#look = createLook(models.paints);
    this.#models = models;
    this.#world = findPaint(models.paints, ITEM_PAINTS.world);
    this.view = new View(canvas);
    this.#batches = new Batches(this.#scene, models, {
      glass: glassMaterial(models.paints),
      material: bodyMaterial(this.#look),
      outline: outlineMaterial(),
    });
    this.#actors = new Actors(this.#batches, models);
    this.#crumbs = new Crumbs(this.#scene);
    this.#ground = new Ground(this.#scene, models);
    this.#overlay = new Overlay(this.#scene, models, { look: this.#look, signs: this.#batches });
    this.#scene.environment = new PMREMGenerator(renderer).fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.#scene.environmentIntensity = 0.25;
    this.#composer = new EffectComposer(
      renderer,
      new WebGLRenderTarget(4, 4, { samples: 4, type: HalfFloatType }),
    );
    this.#halo = new UnrealBloomPass(new Vector2(4, 4), HALO.strength, HALO.radius, HALO.threshold);
    this.#composer.addPass(new RenderPass(this.#scene, this.view.camera));
    this.#composer.addPass(this.#halo);
    this.#composer.addPass(new OutputPass());
  }

  static async open(canvas: HTMLCanvasElement, modelsUrl: string): Promise<Stage> {
    // Les modèles d'abord : leur échec ne laisse aucun contexte WebGL ouvert.
    const models = await loadModels(modelsUrl),
      renderer = new WebGLRenderer({
        antialias: true,
        canvas,
        powerPreference: "high-performance",
      });

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.toneMapping = NeutralToneMapping;

    const stage = new Stage(canvas, renderer, models);

    stage.portraits = await takePortraits(models, {
      body: bodyMaterial(createLook(models.paints)),
      glass: glassMaterial(models.paints),
      outline: outlineMaterial(),
      renderer,
    });

    return stage;
  }

  dress(style: StageStyle): void {
    this.#style = style;
    this.#actors.motion = style.motion;
    this.#crumbs.motion = style.motion;
    this.#ground.paint(style.theme);
  }

  shape(land: Land): void {
    this.#ground.reshape(land, this.#now);
  }

  burst(burst: Burst): void {
    this.#crumbs.burst(burst);
  }

  bump(piece: Piece): void {
    this.#actors.bump(piece);
  }

  taste(item: Item): void {
    this.#actors.taste(item);
  }

  draw({ arrows, board, cursor, grid, lead, past, preview, seconds }: Frame): void {
    const { motion } = this.#style,
      { outlines } = this.fineness;

    this.#pass(seconds);
    this.#resize();
    this.#moveView(seconds);
    this.#dusk(seconds);
    this.#ground.followView(this.view);
    this.#ground.showGrid(grid ? 1 : 0);

    if (arrows) {
      this.#batches.hidden.delete(ARROWS);
    } else {
      this.#batches.hidden.add(ARROWS);
    }

    this.#batches.outlined = outlines;
    this.#batches.begin();
    this.#ground.draw(this.#batches, this.#now, motion);
    this.#actors.draw(board, this.#now, motion > 0 ? lead : 0);
    this.#overlay.draw({ cursor, past, preview }, motion > 0 ? this.#now : 0);
    this.#batches.end();
    this.#crumbs.draw(seconds);
    this.#render(seconds);
  }

  #render(seconds: number): void {
    const { halo, shadowEvery } = this.fineness,
      { shadowMap } = this.#renderer;

    // Une ombre rare suit encore les objets : figée, elle resterait sur un tapis vide.
    this.#frames += 1;
    shadowMap.autoUpdate = shadowEvery === 1;
    shadowMap.needsUpdate = this.#frames % shadowEvery === 0;

    if (halo && this.#look.night.value > 0.02) {
      this.#halo.strength = HALO.strength * this.#look.night.value;
      this.#composer.render(seconds);
    } else {
      this.#renderer.render(this.#scene, this.view.camera);
    }
  }

  // Une finesse meilleure remplace les géométries en pleine partie.
  async refine(modelsUrl: string): Promise<void> {
    refineModels(this.#models, await loadModels(modelsUrl, this.#models.paints));
  }

  dispose(): void {
    this.#composer.dispose();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
  }

  // La vue glisse vers son but, sauf quand le joueur refuse le mouvement.
  #moveView(seconds: number): void {
    if (this.#style.motion > 0) {
      this.view.follow(seconds);
    } else {
      this.view.settle();
    }
  }

  #pass(seconds: number): void {
    this.#now += seconds;

    if (this.#world) {
      swayPaint(this.#look, this.#world, this.#style.motion > 0 ? this.#now : 0);
    }
  }

  // La nuit tombe en douceur, sauf quand le joueur refuse le mouvement.
  #dusk(seconds: number): void {
    const { motion, night } = this.#style,
      goal = night ? 1 : 0,
      now = this.#look.night.value,
      next = motion > 0 ? now + (goal - now) * (1 - Math.exp(-seconds * 3)) : goal;

    this.#look.night.value = Math.abs(goal - next) < 0.004 ? goal : next;
    this.#ground.light(this.#renderer, this.#look.night.value);
  }

  #resize(): void {
    const { clientHeight, clientWidth } = this.#canvas,
      ratio = Math.min(devicePixelRatio, SHARPEST) * this.fineness.pixels,
      size = `${clientWidth} ${clientHeight} ${ratio}`;

    if (size === this.#size) {
      return;
    }

    this.#size = size;
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(clientWidth, clientHeight, false);
    this.#composer.setPixelRatio(ratio);
    this.#composer.setSize(clientWidth, clientHeight);
  }
}
