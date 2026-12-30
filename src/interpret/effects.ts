// Le contrat interpréteur vers coquille : ce que l'interpréteur décrit, et que la coquille
// applique. Il ne touche jamais au DOM.

import type { ContentLine } from "./content.ts";
import type { Line } from "./lines.ts";

export type TrackValue = boolean | number | string;

// Ce que « shutdown » et « reboot » demandent à la coquille.
export type PowerMode = "reboot" | "shutdown";
// Les trois gestes qui corrompent l'affichage. « shift » vient du clavier, jamais d'un effet.
export type GlitchMode = "matrix" | "shift" | "sudo";

export type Expression = "alert" | "happy" | "idle" | "laugh" | "sad" | "scared" | "sleep";

// Ce que la coquille doit faire. L'interpréteur ne touche jamais au DOM : il décrit, elle
// applique. Cette union est le contrat entre l'interpréteur et la coquille.
export type Effect =
  | { type: "activity"; name: string }
  // « lexical » n'est rempli que si un modèle doit choisir avant d'afficher. La coquille
  // le garde sous la main : il sort si le modèle échoue ou dépasse son délai.
  | { candidates: Array<string>; query: string; type: "ask"; lexical?: Array<Line> }
  | { type: "blowUp" }
  | { type: "clear" }
  | { type: "cv" }
  | { type: "drop" }
  | { type: "email" }
  | { type: "emote"; expression: Expression }
  | { type: "usage" }
  | { type: "evolve" }
  | { type: "glitch"; mode: Exclude<GlitchMode, "shift"> }
  | { type: "options" }
  | { type: "pending"; answer?: string; payload: string }
  | { type: "power"; mode: PowerMode }
  | { type: "radio" }
  | { type: "replay" }
  | { type: "say"; expression: Expression; text: string }
  | { type: "send"; payload: string }
  | { type: "sendMail" }
  | { type: "share"; kind: string; url: string }
  | { type: "shareMenu" }
  | { type: "state"; patch: { jokeIndex?: number; pending?: undefined } }
  | { type: "surprise" }
  | { type: "theme"; name: string }
  | { type: "track"; event: string; props: Record<string, TrackValue> }
  | { type: "navigate"; id: string };

export interface Outcome {
  effects: Array<Effect>;
  lines: Array<Line>;
  // Une commande peut réclamer le résultat au lieu du journal. Le journal garde l'écho, le
  // corps de la réponse va dans le volet central, où la place existe.
  result?: Array<ContentLine>;
}

export const track = (event: string, props: Record<string, TrackValue>): Effect => {
  return {
    event,
    props,
    type: "track",
  };
};

export const say = (text: string, expression: Expression): Effect => {
  return {
    expression,
    text,
    type: "say",
  };
};
