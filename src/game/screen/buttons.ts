// Les quatre sortes de boutons du jeu. Aucun écran n'en invente une cinquième.

import { caption, el, write } from "./elements.ts";
import { short } from "../economy.ts";

export interface Action {
  label: string;
  press: () => void;
  // « danger » détruit quelque chose : rien d'autre n'est corail.
  tone?: "danger" | "main" | "plain";
}

export const actionButton = ({ label, press, tone = "plain" }: Action): HTMLButtonElement => {
  const button = el("button", { class: `action ${tone}`, type: "button" }, label);

  button.addEventListener("click", press);

  return button;
};

export const closeButton = (label: string, press: () => void): HTMLButtonElement => {
  const button = el("button", { "aria-label": label, class: "action plain close", type: "button" });

  button.append("✕");
  button.addEventListener("click", press);

  return button;
};

export interface Choice<Value> {
  choose: (value: Value) => void;
  label: string;
  options: ReadonlyArray<readonly [Value, string]>;
  value: Value;
}

export const choiceGroup = <Value>({
  choose,
  label,
  options,
  value,
}: Choice<Value>): HTMLElement => {
  const buttons = options.map(([option, name]) => {
    const button = el(
      "button",
      { "aria-pressed": String(option === value), class: "action choice", type: "button" },
      name,
    );

    button.addEventListener("click", () => {
      for (const other of buttons) {
        other.setAttribute("aria-pressed", String(other === button));
      }

      choose(option);
    });

    return button;
  });

  return el(
    "div",
    { "aria-label": label, class: "setting", role: "group" },
    el("span", {}, label),
    el("div", { class: "choices" }, ...buttons),
  );
};

export interface Offer {
  // Combien de choses attendent le joueur derrière ce bouton.
  badge?: number;
  level?: number;
  name: string;
  pressed?: boolean;
  price?: number;
  // Ce que dit un lecteur d'écran. Un prix nu ne dirait pas ce que le bouton fait.
  spoken: string;
  // Écrit à la place du prix.
  status?: string;
  tokens: number;
}

export interface OfferButton {
  element: HTMLButtonElement;
  show: (offer: Offer) => void;
}

// Une ligne d'achat : une image, un nom, un prix. Trop chère, elle garde son texte lisible, et une
// barre montre ce que le joueur a déjà.
export const offerButton = (
  image: Element,
  press: () => void,
  shape: "row" | "upright" = "row",
): OfferButton => {
  const name = el("b"),
    price = el("small"),
    level = el("span", { class: "level" }),
    badge = el("span", { class: "badge", hidden: "" }),
    saved = el("i", { class: "saved" }),
    element = el(
      "button",
      { class: `offer ${shape}`, type: "button" },
      el("span", { class: "disc" }, image),
      el("span", { class: "words" }, name, price),
      level,
      badge,
      saved,
    );

  element.addEventListener("click", press);

  return {
    element,
    show: (offer) => {
      const cost = offer.price ?? 0,
        waiting = offer.badge ?? 0,
        dear = cost > offer.tokens;

      write(name, offer.name);
      caption(price, offer.status ?? (offer.price === undefined ? "" : short(cost)));
      caption(level, offer.level === undefined ? "" : String(offer.level));
      caption(badge, short(waiting));
      badge.hidden = waiting === 0;
      element.toggleAttribute("data-dear", dear);
      saved.style.setProperty("--part", String(dear ? offer.tokens / cost : 0));
      element.setAttribute(
        "aria-label",
        dear ? `${offer.spoken}, il manque ${short(Math.ceil(cost - offer.tokens))}` : offer.spoken,
      );

      if (offer.pressed !== undefined) {
        element.setAttribute("aria-pressed", String(offer.pressed));
      }
    },
  };
};
