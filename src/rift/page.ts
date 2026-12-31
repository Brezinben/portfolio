// La page, redessinée sur un canvas : les zones réelles, leurs bords, leurs mots et leurs images.
// Les éclats du verre portent ce dessin. Les icônes et les effets de lueur manquent : un éclat tombe vite.

type Pen = CanvasRenderingContext2D;

const SIDES = ["Top", "Right", "Bottom", "Left"] as const,
  WORD = /\S+/gu,
  onScreen = ({ bottom, height, left, right, top, width }: DOMRect): boolean => {
    return (
      width > 0 &&
      height > 0 &&
      bottom > 0 &&
      right > 0 &&
      top < globalThis.innerHeight &&
      left < globalThis.innerWidth
    );
  },
  drawBox = (pen: Pen, box: DOMRect, style: CSSStyleDeclaration): void => {
    pen.fillStyle = style.backgroundColor;
    pen.beginPath();
    pen.roundRect(
      box.x,
      box.y,
      box.width,
      box.height,
      Number.parseFloat(style.borderTopLeftRadius),
    );
    pen.fill();

    for (const side of SIDES) {
      const width = Number.parseFloat(style[`border${side}Width`]),
        isAcross = side === "Top" || side === "Bottom";

      if (width > 0) {
        pen.fillStyle = style[`border${side}Color`];
        pen.fillRect(
          side === "Right" ? box.right - width : box.x,
          side === "Bottom" ? box.bottom - width : box.y,
          isAcross ? box.width : width,
          isAcross ? width : box.height,
        );
      }
    }
  },
  takeInk = (pen: Pen, style: CSSStyleDeclaration): void => {
    pen.fillStyle = style.color;
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  },
  // Un mot à la fois : le navigateur a déjà choisi où la ligne se coupe.
  drawText = (pen: Pen, node: Text, style: CSSStyleDeclaration): void => {
    const range = document.createRange();

    takeInk(pen, style);

    for (const { 0: word, index } of node.data.matchAll(WORD)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);

      const box = range.getBoundingClientRect();

      if (onScreen(box)) {
        const text = style.textTransform === "uppercase" ? word.toUpperCase() : word;

        pen.fillText(text, box.x, box.y + pen.measureText(text).fontBoundingBoxAscent);
      }
    }
  },
  drawField = (pen: Pen, field: HTMLInputElement, box: DOMRect): void => {
    pen.textBaseline = "middle";
    pen.fillText(field.value || field.placeholder, box.x, box.y + box.height / 2);
    pen.textBaseline = "alphabetic";
  },
  // L'élément sans ses enfants : son fond, puis son image ou sa saisie.
  drawSelf = (pen: Pen, node: Element, style: CSSStyleDeclaration): void => {
    const box = node.getBoundingClientRect();

    pen.globalAlpha *= Number(style.opacity);

    if (onScreen(box)) {
      drawBox(pen, box, style);
    }

    if (style.overflowX !== "visible" || style.overflowY !== "visible") {
      pen.beginPath();
      pen.rect(box.x, box.y, box.width, box.height);
      pen.clip();
    }

    if (node instanceof HTMLImageElement && node.naturalWidth > 0) {
      pen.drawImage(node, box.x, box.y, box.width, box.height);
    } else if (node instanceof HTMLInputElement && node.type !== "checkbox") {
      takeInk(pen, style);
      drawField(pen, node, box);
    }
  },
  drawNode = (pen: Pen, node: Element): void => {
    const style = getComputedStyle(node);

    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return;
    }

    pen.save();
    drawSelf(pen, node, style);

    for (const child of node.childNodes) {
      if (child instanceof Text) {
        drawText(pen, child, style);
      } else if (child instanceof HTMLElement) {
        drawNode(pen, child);
      }
    }

    pen.restore();
  };

export const drawPage = (ratio: number, ground: string): HTMLCanvasElement => {
  const canvas = document.createElement("canvas"),
    pen = canvas.getContext("2d");

  canvas.width = Math.round(globalThis.innerWidth * ratio);
  canvas.height = Math.round(globalThis.innerHeight * ratio);

  if (pen) {
    pen.scale(ratio, ratio);
    pen.fillStyle = ground;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    drawNode(pen, document.body);
  }

  return canvas;
};
