// L'entrée du jeu à l'écran : la coquille lui donne un élément, il s'y installe et s'en va.

import { type Settings, readSave } from "../save.ts";
import { Stage } from "./scene/stage.ts";
import { Table } from "./table.ts";
import { Voice } from "./voice.ts";
import { actionButton } from "./buttons.ts";
import { el } from "./elements.ts";
import { newSession } from "../session.ts";

const SAVE_KEY = "un-token-a-la-fois";

// Trois finesses du même fichier 3D.
interface ModelUrls {
  fine: string;
  light: string;
  medium: string;
}

export interface GameNeeds {
  // Les adresses des fichiers : la construction y pose l'empreinte, dans la page.
  assets: { font: string; models: ModelUrls; styles: string };
  calm: boolean;
  leave: () => void;
  theme: string;
}

export interface OpenedGame {
  canvas: HTMLCanvasElement;
  close: () => void;
  // Vrai : le visiteur retrouve une partie gardée.
  known: boolean;
  // Montre le jeu et lance son horloge. Un second appel ne change rien.
  start: () => void;
}

const get = async (url: string): Promise<Response> => {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`${url} : ${response.status}`);
    }

    return response;
  },
  loadFont = async (url: string): Promise<void> => {
    const font = new FontFace("Outfit", `url("${url}")`, { weight: "300 800" });

    try {
      document.fonts.add(await font.load());
    } catch {
      // La police du système prend sa place.
    }
  },
  loadStyles = async (root: ShadowRoot, url: string): Promise<void> => {
    const sheet = new CSSStyleSheet(),
      response = await get(url);

    root.adoptedStyleSheets = [await sheet.replace(await response.text())];
  },
  readStored = (): string | undefined => {
    try {
      return globalThis.localStorage.getItem(SAVE_KEY) ?? undefined;
    } catch {
      // Stockage refusé : la partie vit le temps de la visite.
      return undefined;
    }
  },
  store = (text: string, key = SAVE_KEY): void => {
    try {
      globalThis.localStorage.setItem(key, text);
    } catch {
      // Stockage plein ou refusé : la partie continue en mémoire.
    }
  },
  firstSettings = ({ calm, theme }: GameNeeds): Settings => {
    return {
      arrows: "placing",
      motion: calm ? 0 : 1,
      night: true,
      rich: true,
      sound: false,
      theme,
    };
  };

// Un téléphone garde les modèles légers : son écran ne montre pas la différence.
const PHONE = "(pointer: coarse) and (max-width: 760px)";

export const openGame = async (host: HTMLElement, needs: GameNeeds): Promise<OpenedGame> => {
  const { assets, leave } = needs,
    root = host.attachShadow({ mode: "open" }),
    canvas = el("canvas", {
      "aria-label": "L'île. Les flèches visent une case, Entrée agit, Espace nourrit le Modèle.",
      role: "application",
      tabindex: "0",
    }),
    isPhone = globalThis.matchMedia(PHONE).matches,
    waiting = el(
      "div",
      { class: "waiting" },
      el("p", { role: "status" }, "L'île s'allume…"),
      actionButton({ label: "Revenir au terminal", press: leave }),
    ),
    voice = new Voice(),
    // Un clic sur un panneau garde le focus dans le jeu, donc les touches aussi.
    frame = el(
      "main",
      { "aria-label": "Un token à la fois", class: "game", tabindex: "-1" },
      canvas,
      voice.flights,
    );

  await loadStyles(root, assets.styles);
  root.append(frame, waiting);

  const [stage] = await Promise.all([
      Stage.open(canvas, isPhone ? assets.models.light : assets.models.medium),
      loadFont(assets.font),
    ]),
    text = readStored(),
    saved = text === undefined ? undefined : readSave(text),
    table = new Table({
      away: saved ? (Date.now() - saved.at) / 1000 : 0,
      canvas,
      fineModels: isPhone ? undefined : assets.models.fine,
      frame,
      leave,
      root,
      session: saved?.session ?? newSession(),
      settings: saved?.settings ?? firstSettings(needs),
      stage,
      store,
      voice,
    });

  if (text !== undefined && !saved) {
    // La nouvelle partie écrase l'ancienne : une copie la garde réparable.
    store(text, `${SAVE_KEY}-illisible`);
    voice.say("Ta partie gardée est illisible. Une nouvelle partie commence.", 9);
  }

  waiting.remove();

  let isStarted = false;

  return {
    canvas,
    close: () => {
      table.close();
    },
    known: saved !== undefined,
    start: () => {
      if (!isStarted) {
        isStarted = true;
        host.style.removeProperty("visibility");
        canvas.focus({ preventScroll: true });
        table.start();
      }
    },
  };
};
