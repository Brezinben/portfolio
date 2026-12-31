// Les couleurs du thème actif, lues sur un élément du terminal.

export type Paint = [number, number, number];

export interface Paints {
  accent: Paint;
  // Les objets du tunnel.
  body: Paint;
  // Le fond du tunnel : un thème clair garde un tunnel sombre.
  dusk: Paint;
  // Le fond de la page, tel que la feuille l'écrit.
  ground: string;
  other: Paint;
}

const DUSK: Paint = [0.106, 0.11, 0.165],
  PALE: Paint = [1, 0.965, 0.965],
  MIDDLE = 0.5;

export const readPaints = (themed: HTMLElement): Paints => {
  const style = getComputedStyle(themed),
    pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true }),
    read = (name: string): Paint => {
      if (!pen) {
        return PALE;
      }

      pen.fillStyle = style.getPropertyValue(name);
      pen.fillRect(0, 0, 1, 1);

      const [red = 0, green = 0, blue = 0] = pen.getImageData(0, 0, 1, 1).data;

      return [red / 255, green / 255, blue / 255];
    },
    ground = read("--bg"),
    isPale = ground[1] > MIDDLE;

  return {
    accent: read("--acc"),
    body: isPale ? PALE : read("--fg"),
    dusk: isPale ? DUSK : ground,
    ground: style.getPropertyValue("--bg"),
    other: read("--ok"),
  };
};
