// De quoi écrire l'écran du jeu sans bibliothèque.

const SVG = "http://www.w3.org/2000/svg";

export type Portraits = ReadonlyMap<string, string>;

type Attributes = Readonly<Partial<Record<string, string>>>;

const dress = (node: Element, attributes: Attributes): void => {
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined) {
      node.setAttribute(name, value);
    }
  }
};

export const el = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: ReadonlyArray<Node | string>
): HTMLElementTagNameMap[Tag] => {
  const node = document.createElement(tag);

  dress(node, attributes);
  node.append(...children);

  return node;
};

export const svg = <Tag extends keyof SVGElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: ReadonlyArray<Node>
): SVGElementTagNameMap[Tag] => {
  const node = document.createElementNS(SVG, tag);

  dress(node, attributes);
  node.append(...children);

  return node;
};

// Une région live répète tout texte réécrit, même identique.
export const write = (node: Element, text: string): void => {
  if (node.textContent !== text) {
    node.textContent = text;
  }
};

// Un chiffre montré à côté du nom d'un bouton. La feuille de style l'écrit : le texte du bouton reste
// son nom, et le nom lu à voix haute dit la phrase entière.
export const caption = (node: HTMLElement, text: string): void => {
  if (node.dataset.text !== text) {
    node.dataset.text = text;
  }
};

export const picture = (portraits: Portraits, model: string): HTMLElement => {
  return el("img", { alt: "", src: portraits.get(model) ?? "" });
};

const drawn = (...strokes: ReadonlyArray<Node>): SVGSVGElement => {
  return svg("svg", { "aria-hidden": "true", class: "icon", viewBox: "0 0 24 24" }, ...strokes);
};

export const gear = (): SVGSVGElement => {
  return drawn(
    svg("circle", { cx: "12", cy: "12", r: "6" }),
    // Les huit dents sont les tirets d'un second cercle.
    svg("circle", { class: "teeth", cx: "12", cy: "12", r: "8.6" }),
    svg("circle", { cx: "12", cy: "12", r: "2.2" }),
  );
};

// Une flèche qui fait le tour : l'usine repart du début.
export const renewal = (): SVGSVGElement => {
  return drawn(
    svg("path", { d: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3" }),
    svg("path", { d: "M19.8 3.2v4.4h-4.4" }),
  );
};
